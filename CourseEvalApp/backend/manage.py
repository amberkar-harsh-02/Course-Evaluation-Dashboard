"""Admin command line for the merged app.

    python manage.py create-admin     # first admin account (prompts; nothing is hard-coded)
    python manage.py list-users
    python manage.py set-role <email> <admin|professor>   # e.g. give a supervisor admin rights
"""
from __future__ import annotations

import getpass
import sys
from datetime import datetime, timezone

from sqlalchemy import select

import config
from database import SessionLocal, init_db
from models import Role, Status, User
from security import check_password_strength, hash_password


def create_admin() -> None:
    init_db()
    email = input("Admin email: ").strip().lower()
    name = input("Full name: ").strip()
    password = getpass.getpass(f"Password (at least {config.MIN_PASSWORD_LENGTH} characters, letters and numbers or symbols): ")
    try:
        check_password_strength(password)
    except ValueError as exc:
        sys.exit(f"{exc}; nothing was changed.")
    if password != getpass.getpass("Repeat password: "):
        sys.exit("Passwords did not match; nothing was changed.")

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(email=email, name=name or email)
            db.add(user)
        user.password_hash = hash_password(password)
        user.role = Role.ADMIN
        user.status = Status.APPROVED
        user.reviewed_at = datetime.now(timezone.utc)
        user.token_version = (user.token_version or 0) + 1  # signs out old sessions
        user.failed_logins = 0      # a reset also lifts any login lockout
        user.locked_until = None
        db.commit()
        print(f"Admin account ready: {email}")


def list_users() -> None:
    init_db()
    with SessionLocal() as db:
        for user in db.scalars(select(User).order_by(User.created_at)):
            print(f"{user.id:>4}  {user.status:<9} {user.role:<9} {user.email}  ({user.name})")


def set_role(email: str, role: str) -> None:
    """Make an existing, approved account an admin (or a professor again). Their next sign-in picks it up."""
    if role not in (Role.ADMIN, Role.PROFESSOR):
        sys.exit("Role must be 'admin' or 'professor'.")
    init_db()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email.strip().lower()))
        if user is None:
            sys.exit(f"No account for {email}; nothing was changed.")
        if user.status != Status.APPROVED:
            sys.exit(f"{email} is {user.status}, not approved; approve the account first. Nothing was changed.")
        if user.role == role:
            print(f"{email} is already {role}")
            return
        user.role = role
        user.token_version = (user.token_version or 0) + 1  # sign out old sessions so the new role applies
        db.commit()
        print(f"{email} is now {role} (they need to sign in again)")


if __name__ == "__main__":
    commands = {"create-admin": create_admin, "list-users": list_users}
    if len(sys.argv) == 4 and sys.argv[1] == "set-role":
        set_role(sys.argv[2], sys.argv[3])
    elif len(sys.argv) != 2 or sys.argv[1] not in commands:
        sys.exit(__doc__)
    else:
        commands[sys.argv[1]]()
