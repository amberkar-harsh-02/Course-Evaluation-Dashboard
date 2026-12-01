"""Production settings: API pages off, a long JWT secret required, and the admin reset command."""
import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]


def _python(code: str, **env) -> subprocess.CompletedProcess:
    environment = {**os.environ, **env}
    return subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=environment, capture_output=True, text=True)


def test_api_pages_are_off_in_production_and_on_for_local_development():
    production = _python("import config; print(config.API_DOCS)", DATABASE_URL="postgresql+psycopg2://u:p@localhost/db", API_DOCS="")
    local = _python("import config; print(config.API_DOCS)", DATABASE_URL="sqlite:///x.db", API_DOCS="")
    forced = _python("import config; print(config.API_DOCS)", DATABASE_URL="postgresql+psycopg2://u:p@localhost/db", API_DOCS="on")
    assert production.stdout.strip() == "False"
    assert local.stdout.strip() == "True"
    assert forced.stdout.strip() == "True"


def test_production_app_does_not_serve_api_pages():
    code = ("from fastapi.testclient import TestClient; import app; c = TestClient(app.app); "
            "print(c.get('/docs').status_code, c.get('/openapi.json').status_code, c.get('/api/health').status_code)")
    result = _python(code, DATABASE_URL="sqlite:///" + str(BACKEND / "tests" / "_hardening.db").replace("\\", "/"), API_DOCS="off")
    (BACKEND / "tests" / "_hardening.db").unlink(missing_ok=True)
    assert result.stdout.split() == ["404", "404", "200"], result.stderr[-500:]


def test_a_short_jwt_secret_is_refused():
    result = _python("import app", JWT_SECRET_KEY="too-short", DATABASE_URL="sqlite://")
    assert result.returncode != 0 and "shorter than 32" in result.stderr


def test_admin_reset_applies_the_password_rule_and_lifts_a_lockout(db_session, make_user, monkeypatch):
    from datetime import datetime, timedelta, timezone
    import manage
    from models import User
    from security import verify_password

    user_id = make_user("admin@csumb.edu")
    with db_session() as db:
        user = db.get(User, user_id)
        user.failed_logins, user.locked_until = 5, datetime.now(timezone.utc) + timedelta(minutes=15)
        db.commit()
    monkeypatch.setattr(manage, "SessionLocal", db_session)
    monkeypatch.setattr(manage, "init_db", lambda: None)
    answers = iter(["admin@csumb.edu", "Admin"])
    monkeypatch.setattr("builtins.input", lambda prompt="": next(answers))

    monkeypatch.setattr(manage.getpass, "getpass", lambda prompt="": "onlyletterspassword")
    with pytest.raises(SystemExit, match="mix letters"):
        manage.create_admin()

    answers = iter(["admin@csumb.edu", "Admin"])
    monkeypatch.setattr(manage.getpass, "getpass", lambda prompt="": "new-password-77")
    manage.create_admin()
    with db_session() as db:
        user = db.get(User, user_id)
        assert user.failed_logins == 0 and user.locked_until is None
        assert verify_password("new-password-77", user.password_hash)


def test_set_role_makes_an_approved_account_admin_and_signs_it_out(db_session, make_user, monkeypatch, capsys):
    import manage
    from models import Role, Status, User
    user_id = make_user("supervisor@csumb.edu")
    pending_id = make_user("pending@csumb.edu", status=Status.PENDING)
    monkeypatch.setattr(manage, "SessionLocal", db_session)
    monkeypatch.setattr(manage, "init_db", lambda: None)
    with db_session() as db:
        before = db.get(User, user_id).token_version
    manage.set_role("Supervisor@CSUMB.edu", "admin")
    with db_session() as db:
        user = db.get(User, user_id)
        assert user.role == Role.ADMIN and user.token_version == before + 1
    with pytest.raises(SystemExit, match="not approved"):
        manage.set_role("pending@csumb.edu", "admin")
    with pytest.raises(SystemExit, match="No account"):
        manage.set_role("nobody@csumb.edu", "admin")
    with pytest.raises(SystemExit, match="Role must be"):
        manage.set_role("supervisor@csumb.edu", "owner")
    with db_session() as db:
        assert db.get(User, pending_id).role == Role.PROFESSOR
