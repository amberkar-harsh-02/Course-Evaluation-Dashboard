"""Merged Course Eval app: accounts and approval (Phase 1), credits (Phase 2), analyses and reports (Phase 3).

Run:  python app.py   (or: uvicorn app:app --port 8010)
"""
from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import case, func, select, update
from sqlalchemy.orm import Session

import config
from database import get_db, init_db
import analysis
from compare import build_comparison, summarize_report
from credits import can_switch_funding, credit_status, effective_cap, lab_spend_this_year, credit_year_start, plan_run
from limits import BodyLimitMiddleware
import model_options
from keyvault import KEY_HINTS, KeyVaultError, encrypt_key, is_valid_key
from models import CreditMode, Report, Role, Status, Upload, UsageLog, User
from security import (
    as_utc,
    check_password_strength,
    create_access_token,
    get_current_user,
    hash_password,
    require_admin,
    verify_password,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("courseeval")

if len(config.JWT_SECRET_KEY) < config.MIN_JWT_SECRET_CHARS:
    raise RuntimeError(f"JWT_SECRET_KEY is missing or shorter than {config.MIN_JWT_SECRET_CHARS} characters. "
                       "Set a long random value in .env, for example: python -c \"import secrets; print(secrets.token_urlsafe(48))\"")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="CourseLens API", lifespan=lifespan,
              docs_url="/docs" if config.API_DOCS else None,
              redoc_url="/redoc" if config.API_DOCS else None,
              openapi_url="/openapi.json" if config.API_DOCS else None)
app.add_middleware(BodyLimitMiddleware)  # added first so CORS wraps its refusals
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


# --- Schemas -----------------------------------------------------------------------
class RegisterRequest(BaseModel):
    email: EmailStr
    name: str = Field(min_length=2, max_length=200)
    department: str | None = Field(default=None, max_length=200)
    password: str = Field(max_length=200)

    _strong = field_validator("password")(check_password_strength)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(max_length=200)
    new_password: str = Field(max_length=200)

    _strong = field_validator("new_password")(check_password_strength)


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    department: str | None
    role: str
    status: str
    created_at: datetime
    reviewed_at: datetime | None
    last_login_at: datetime | None
    guide_seen_at: datetime | None = None
    credit_mode: str
    yearly_cap_usd: float | None
    has_own_key: bool
    api_key_last4: str | None
    api_provider: str | None = None
    report_count: int | None = None

    @classmethod
    def of(cls, user: User) -> "UserOut":
        return cls(
            id=user.id, email=user.email, name=user.name, department=user.department, role=user.role,
            status=user.status, created_at=user.created_at, reviewed_at=user.reviewed_at,
            last_login_at=user.last_login_at, guide_seen_at=user.guide_seen_at, credit_mode=user.credit_mode, yearly_cap_usd=effective_cap(user),
            has_own_key=bool(user.encrypted_api_key), api_key_last4=user.api_key_last4,
            api_provider=(user.api_provider or "openai") if user.encrypted_api_key else None,
        )


class RoleUpdate(BaseModel):
    role: str

    @field_validator("role")
    @classmethod
    def valid_role(cls, value: str) -> str:
        if value not in Role.ALL:
            raise ValueError(f"role must be one of {Role.ALL}")
        return value


class ApiKeyRequest(BaseModel):
    api_key: str = Field(max_length=300)
    provider: str = Field(default="openai", max_length=20)
    model: str | None = Field(default=None, max_length=100)
    name: str | None = Field(default=None, max_length=60)  # optional nickname, e.g. "Work OpenAI"


class ApiKeyNameRequest(BaseModel):
    name: str | None = Field(default=None, max_length=60)


class FundingRequest(BaseModel):
    use: str = Field(pattern="^(lab|own)$")


def _clean_key_name(name: str | None) -> str | None:
    return " ".join((name or "").split())[:60] or None


class ApiModelRequest(BaseModel):
    provider: str = Field(max_length=20)
    model: str = Field(max_length=100)


class CreditUpdate(BaseModel):
    credit_mode: str
    yearly_cap_usd: float | None = Field(default=None, ge=0, le=100000)

    @field_validator("credit_mode")
    @classmethod
    def valid_mode(cls, value: str) -> str:
        if value not in CreditMode.ALL:
            raise ValueError(f"credit_mode must be one of {CreditMode.ALL}")
        return value


def normalize_email(email: str) -> str:
    return email.strip().lower()


# --- Auth --------------------------------------------------------------------------
@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    email = normalize_email(req.email)
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
    user = User(
        email=email, name=req.name.strip(), department=(req.department or "").strip() or None,
        password_hash=hash_password(req.password), role=Role.PROFESSOR, status=Status.PENDING,
    )
    db.add(user)
    db.commit()
    logger.info("New registration waiting for approval: user %s", user.id)
    return {"message": "Registration received. You can sign in after an administrator approves your account."}


def _lock_account(db: Session, user_id: int, now: datetime) -> None:
    db.execute(update(User).where(User.id == user_id)
               .values(locked_until=now + timedelta(minutes=config.LOCKOUT_MINUTES)))
    db.commit()


@app.post("/api/auth/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    email = normalize_email(req.email)
    user = db.scalar(select(User).where(User.email == email))
    now = datetime.now(timezone.utc)

    locked_until = as_utc(user.locked_until) if user else None
    if locked_until and locked_until > now:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                            detail="Too many failed attempts. Try again in a few minutes.")

    if locked_until and user is not None:
        # The lockout has passed: start counting again. Matching the exact expired value makes this happen once
        # even when several requests arrive together (only the first still sees that value).
        db.execute(update(User).where(User.id == user.id, User.locked_until == user.locked_until)
                   .values(failed_logins=0, locked_until=None).execution_options(synchronize_session=False))
        db.commit()

    if user is None:
        verify_password(req.password, None)  # same slow work as a real check, so timing does not reveal accounts
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")

    # Count the attempt in one atomic database step *before* the slow password check, so attempts sent at the
    # same moment each get their own number and at most MAX_FAILED_LOGINS guesses are checked per lockout window.
    attempt = db.execute(update(User).where(User.id == user.id)
                         .values(failed_logins=User.failed_logins + 1).returning(User.failed_logins)).scalar_one()
    db.commit()
    if attempt > config.MAX_FAILED_LOGINS:
        _lock_account(db, user.id, now)
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                            detail="Too many failed attempts. Try again in a few minutes.")

    if not verify_password(req.password, user.password_hash):
        if attempt >= config.MAX_FAILED_LOGINS:
            _lock_account(db, user.id, now)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")

    db.execute(update(User).where(User.id == user.id).values(failed_logins=0, locked_until=None))
    db.commit()
    db.refresh(user)
    if user.status == Status.PENDING:
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account is waiting for administrator approval")
    if user.status in (Status.REJECTED, Status.DISABLED):
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account does not have access")

    user.last_login_at = now
    db.commit()
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": UserOut.of(user)}


@app.get("/api/auth/me")
def me(user: User = Depends(get_current_user)):
    return UserOut.of(user)


@app.post("/api/auth/guide-seen")
def guide_seen(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Record that the user has seen the Guide, so it no longer opens on its own."""
    if user.guide_seen_at is None:
        user.guide_seen_at = datetime.now(timezone.utc)
        db.commit()
    return UserOut.of(user)


@app.post("/api/auth/change-password")
def change_password(req: ChangePasswordRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(req.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    user.password_hash = hash_password(req.new_password)
    user.token_version += 1  # sign out other sessions
    db.commit()
    return {"message": "Password changed. Please sign in again.", "access_token": create_access_token(user)}


# --- My credits and own API key --------------------------------------------------------
@app.get("/api/me/credits")
def my_credits(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return credit_status(db, user)


@app.get("/api/models")
def available_models(user: User = Depends(get_current_user)):
    """Providers and models a professor can use with their own key."""
    return model_options.catalog()


def _chosen_model(provider: str, model_id: str | None) -> dict:
    if provider not in model_options.providers():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown AI provider")
    model = model_options.find(provider, model_id) if model_id else model_options.default_model(provider)
    if model is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="That model is not available for this provider")
    return model


@app.put("/api/me/api-key")
def save_api_key(req: ApiKeyRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    model = _chosen_model(req.provider, req.model)
    key = req.api_key.strip()
    if not is_valid_key(req.provider, key):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"That does not look like {KEY_HINTS[req.provider]}")
    try:
        user.encrypted_api_key = encrypt_key(key)
    except KeyVaultError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    user.api_key_last4 = key[-4:]
    user.api_provider = req.provider
    user.api_model = model["model_id"]
    user.api_key_name = _clean_key_name(req.name)
    db.commit()
    logger.info("User %s saved an own %s API key", user.id, req.provider)
    return credit_status(db, user)


@app.put("/api/me/api-model")
def change_api_model(req: ApiModelRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Switch to another model of the same provider without entering the key again."""
    if not user.encrypted_api_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Add an API key first")
    current_provider, _ = model_options.resolve(user.api_provider, user.api_model)
    if req.provider != current_provider:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Your saved key is for another provider. Enter a key for the new provider instead.")
    model = _chosen_model(req.provider, req.model)
    user.api_provider = req.provider
    user.api_model = model["model_id"]
    db.commit()
    return credit_status(db, user)


@app.put("/api/me/api-key-name")
def rename_api_key(req: ApiKeyNameRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Give the saved key a nickname (or clear it) without entering the key again."""
    if not user.encrypted_api_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Add an API key first")
    user.api_key_name = _clean_key_name(req.name)
    db.commit()
    return credit_status(db, user)


@app.put("/api/me/funding")
def choose_funding(req: FundingRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Choose whether lab credit or the professor's own key pays for their analyses."""
    if not can_switch_funding(user):
        detail = ("Add your own API key on the Account page first" if not user.encrypted_api_key
                  else "Your account is set to use your own API key. Ask the administrator about lab credit.")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)
    user.prefer_own_key = req.use == "own"
    db.commit()
    return credit_status(db, user)


@app.delete("/api/me/api-key")
def delete_api_key(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.encrypted_api_key = None
    user.api_key_last4 = None
    user.api_provider = None
    user.api_model = None
    user.api_key_name = None
    user.prefer_own_key = False
    db.commit()
    return credit_status(db, user)


# --- Admin -------------------------------------------------------------------------
def _target(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


def _set_status(db: Session, admin: User, user_id: int, new_status: str, allowed_from: tuple[str, ...]) -> User:
    user = _target(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot change your own account status")
    if user.status not in allowed_from:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Cannot change a {user.status} account to {new_status}")
    user.status = new_status
    user.reviewed_at = datetime.now(timezone.utc)
    user.reviewed_by = admin.id
    if new_status != Status.APPROVED:
        user.token_version += 1  # end any open sessions
    db.commit()
    logger.info("Admin %s set user %s to %s", admin.id, user.id, new_status)
    return user


@app.get("/api/admin/users")
def list_users(
    status_filter: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = select(User).order_by(User.created_at.desc())
    if status_filter:
        if status_filter not in Status.ALL:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"status must be one of {Status.ALL}")
        query = query.where(User.status == status_filter)
    counts = dict(db.execute(select(Report.owner_id, func.count()).group_by(Report.owner_id)).all())
    users = []
    for u in db.scalars(query):
        row = UserOut.of(u)
        row.report_count = counts.get(u.id, 0)  # number only; report contents stay private
        users.append(row)
    return users


@app.get("/api/admin/summary")
def admin_summary(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    counts = dict(db.execute(select(User.status, func.count()).group_by(User.status)).all())
    return {s: counts.get(s, 0) for s in Status.ALL}


@app.post("/api/admin/users/{user_id}/approve")
def approve(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserOut.of(_set_status(db, admin, user_id, Status.APPROVED, (Status.PENDING, Status.REJECTED)))


@app.post("/api/admin/users/{user_id}/reject")
def reject(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserOut.of(_set_status(db, admin, user_id, Status.REJECTED, (Status.PENDING,)))


@app.post("/api/admin/users/{user_id}/disable")
def disable(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserOut.of(_set_status(db, admin, user_id, Status.DISABLED, (Status.APPROVED,)))


@app.post("/api/admin/users/{user_id}/enable")
def enable(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserOut.of(_set_status(db, admin, user_id, Status.APPROVED, (Status.DISABLED,)))


@app.patch("/api/admin/users/{user_id}/role")
def set_role(user_id: int, req: RoleUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = _target(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot change your own role")
    user.role = req.role
    user.token_version += 1
    db.commit()
    return UserOut.of(user)


@app.patch("/api/admin/users/{user_id}/credits")
def set_credits(user_id: int, req: CreditUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = _target(db, user_id)
    user.credit_mode = req.credit_mode
    if req.credit_mode == CreditMode.OUR_KEY_CAPPED:
        user.yearly_cap_usd = req.yearly_cap_usd  # empty = follow the default cap
    db.commit()
    logger.info("Admin %s set credits for user %s: %s %s", admin.id, user.id, user.credit_mode, user.yearly_cap_usd)
    return {"user": UserOut.of(user), "credits": credit_status(db, user)}


@app.get("/api/admin/usage")
def usage_overview(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Lab-credit spend this credit year: total, budget and per professor."""
    start = credit_year_start()
    rows = db.execute(
        select(
            UsageLog.user_id,
            func.count(UsageLog.id),
            func.coalesce(func.sum(case((UsageLog.used_own_key.is_(False), UsageLog.cost_usd), else_=0.0)), 0.0),
            func.coalesce(func.sum(UsageLog.input_tokens), 0),
            func.coalesce(func.sum(UsageLog.output_tokens), 0),
        ).where(UsageLog.created_at >= start).group_by(UsageLog.user_id)
    ).all()
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_([r[0] for r in rows])))} if rows else {}
    per_user = [{
        "user_id": user_id,
        "email": users[user_id].email if user_id in users else None,
        "credit_mode": users[user_id].credit_mode if user_id in users else None,
        "yearly_cap_usd": effective_cap(users[user_id]) if user_id in users else None,
        "runs": runs,
        "lab_cost_usd": round(float(cost), 4),
        "input_tokens": int(tokens_in),
        "output_tokens": int(tokens_out),
    } for user_id, runs, cost, tokens_in, tokens_out in rows]
    total = lab_spend_this_year(db)
    budget = config.TOTAL_CREDIT_BUDGET_USD or None
    return {
        "credit_year_start": start.date().isoformat(),
        "lab_spend_usd": total,
        "budget_usd": budget,
        "budget_remaining_usd": round(budget - total, 4) if budget else None,
        "per_user": sorted(per_user, key=lambda row: row["lab_cost_usd"], reverse=True),
    }


# --- Analyses and reports (Phase 3) ----------------------------------------------------
class ReportSummary(BaseModel):
    id: int
    course: str
    term: str | None
    model: str | None
    overall_score: float | None
    created_at: datetime
    original_filename: str | None


def _own_report(db: Session, user: User, report_id: int) -> Report:
    report = db.get(Report, report_id)
    # Reports are private to their owner (admins included), so a missing and a foreign report look the same
    if report is None or report.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    return report


@app.post("/api/analyses", status_code=status.HTTP_202_ACCEPTED)
def start_analysis(
    file: UploadFile = File(...),
    model_choice: str = Form("openai"),
    course: str | None = Form(default=None, max_length=200),
    term: str | None = Form(default=None, max_length=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    original_name = analysis.safe_filename(file.filename or "upload")
    if Path(original_name).suffix.lower() not in config.ALLOWED_UPLOAD_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"Upload a {', '.join(config.ALLOWED_UPLOAD_TYPES)} file")
    content = file.file.read(config.MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(content) > config.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=f"Files are limited to {config.MAX_UPLOAD_MB} MB")
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The file is empty")

    plan = plan_run(db, user, model_choice)  # refuses with a clear reason (cap reached, no own key, ...)
    course_name = (course or "").strip() or Path(original_name).stem
    term_name = (term or "").strip() or None
    try:
        job_id = analysis.reserve(user, plan, original_name, course_name, term_name)
    except analysis.JobLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc))
    try:
        upload = analysis.store_upload(db, user, original_name, content)
    except analysis.StorageQuotaError as exc:
        analysis.release(job_id)
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=str(exc))
    except Exception:
        analysis.release(job_id)
        raise
    analysis.submit(job_id, user, upload, plan, course_name, term_name)
    return {"job_id": job_id, "status": "queued"}


@app.get("/api/analyses")
def my_analyses(user: User = Depends(get_current_user)):
    return analysis.list_jobs(user.id)


@app.get("/api/analyses/{job_id}")
def analysis_status(job_id: str, user: User = Depends(get_current_user)):
    job = analysis.get_job(job_id, user.id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis not found")
    return job


@app.get("/api/reports")
def my_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Report, Upload.original_filename)
        .outerjoin(Upload, Upload.id == Report.upload_id)
        .where(Report.owner_id == user.id)
        .order_by(Report.created_at.desc())
    ).all()
    return [ReportSummary(id=r.id, course=r.course, term=r.term, model=r.model, overall_score=r.overall_score,
                          created_at=r.created_at, original_filename=name) for r, name in rows]


@app.get("/api/reports/{report_id}")
def get_report(report_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = _own_report(db, user, report_id)
    return {"id": report.id, "course": report.course, "term": report.term, "created_at": report.created_at,
            "report": report.report_json}


class ReportUpdate(BaseModel):
    report: dict


# Limits for a report saved from the browser. Real reports are far smaller; these stop a stored report from
# growing so large that opening or comparing it ties up the server.
MAX_REPORT_BYTES = 5_000_000
MAX_REPORT_CATEGORIES = 200
MAX_REPORT_COMMENTS = 20_000
MAX_REPORT_TABLES = 200


def _check_report_shape(data: dict) -> None:
    def bad(detail: str):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    categories = data.get("categories")
    if not isinstance(categories, list) or not all(isinstance(c, dict) for c in categories):
        bad("This does not look like a course report")
    if len(categories) > MAX_REPORT_CATEGORIES:
        bad("This report has too many topics to save")
    comments = 0
    for category in categories:
        topic = category.get("topic")
        if topic is not None and not isinstance(topic, str):
            bad("This does not look like a course report")
        listed = category.get("comments", [])
        if not isinstance(listed, list):
            bad("This does not look like a course report")
        comments += len(listed)
    if comments > MAX_REPORT_COMMENTS:
        bad("This report has too many comments to save")
    tables = data.get("quantitative", [])
    if tables is not None and (not isinstance(tables, list) or len(tables) > MAX_REPORT_TABLES):
        bad("This report has too many rating tables to save")
    try:
        size = len(json.dumps(data, allow_nan=False).encode("utf-8"))  # also rejects NaN and Infinity
    except ValueError:
        bad("This report contains a number that is not valid")
    if size > MAX_REPORT_BYTES:
        bad("This report is too large to save")


@app.put("/api/reports/{report_id}")
def save_report(report_id: int, req: ReportUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Save a report the professor edited in the browser (for example ignored comments and recalculated scores)."""
    report = _own_report(db, user, report_id)
    _check_report_shape(req.report)
    report.report_json = req.report
    score = req.report.get("overall_score")
    report.overall_score = float(score) if isinstance(score, (int, float)) else None
    db.commit()
    return {"id": report.id, "overall_score": report.overall_score}


@app.delete("/api/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_report(report_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Delete a report and, when no other report uses it, the uploaded file it came from."""
    report = _own_report(db, user, report_id)
    upload = db.get(Upload, report.upload_id) if report.upload_id else None
    for entry in db.scalars(select(UsageLog).where(UsageLog.report_id == report.id)):
        entry.report_id = None  # keep the spending record
    db.delete(report)
    db.flush()
    if upload is not None and not db.scalar(select(func.count()).select_from(Report).where(Report.upload_id == upload.id)):
        Path(upload.stored_path).unlink(missing_ok=True)
        db.delete(upload)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


MAX_COMPARE = 8


@app.get("/api/compare")
def compare_reports(ids: str = Query(..., description="Comma-separated report ids, e.g. 3,7,9"),
                    user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Compare two or more of the signed-in user's reports (summary numbers only)."""
    try:
        report_ids = list(dict.fromkeys(int(part) for part in ids.split(",") if part.strip()))
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="ids must be a comma-separated list of report numbers")
    if not 2 <= len(report_ids) <= MAX_COMPARE:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Choose between 2 and {MAX_COMPARE} reports to compare")
    reports = [_own_report(db, user, report_id) for report_id in report_ids]
    summaries = [summarize_report(r.id, r.course, r.term, r.created_at, r.report_json or {}) for r in reports]
    return build_comparison(summaries)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=config.API_HOST, port=config.API_PORT)
