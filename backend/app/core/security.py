"""Password hashing and token handling (SRS 7.1/7.2/25).

* bcrypt hashing for passwords — never plaintext.
* Opaque access + refresh tokens held server-side so refresh sessions can be
  revoked and rotated on logout / password change / account disable.
* Single-use, time-limited password reset tokens.
* Tokens never appear in URLs or logs.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt

from app.core.config import settings
from app.repositories.memory import store


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _hash_token(token: str) -> str:
    """Store refresh/reset tokens hashed (revocation-safe)."""
    return hashlib.sha256(token.encode()).hexdigest()


# --------------------------------------------------------------------- tokens
def issue_tokens(user_id: int) -> dict:
    access = secrets.token_urlsafe(32)
    refresh = secrets.token_urlsafe(48)
    store.insert("access_tokens", {
        "token": access, "user_id": user_id,
        "expires_at": (_now() + timedelta(seconds=settings.access_token_ttl)).isoformat(),
    })
    store.insert("refresh_tokens", {
        "token_hash": _hash_token(refresh), "user_id": user_id,
        "revoked": False,
        "expires_at": (_now() + timedelta(seconds=settings.refresh_token_ttl)).isoformat(),
        "created_at": _now().isoformat(),
    })
    return {"access_token": access, "refresh_token": refresh,
            "token_type": "bearer", "expires_in": settings.access_token_ttl}


def resolve_access_token(token: str) -> int | None:
    for row in store.table("access_tokens").values():
        if hmac.compare_digest(row["token"], token):
            if datetime.fromisoformat(row["expires_at"]) < _now():
                return None
            return row["user_id"]
    return None


def rotate_refresh_token(refresh_token: str) -> dict | None:
    """Validate + rotate a refresh token. Returns new token pair or None."""
    th = _hash_token(refresh_token)
    for row in store.table("refresh_tokens").values():
        if hmac.compare_digest(row["token_hash"], th):
            if row["revoked"] or datetime.fromisoformat(row["expires_at"]) < _now():
                return None
            store.update("refresh_tokens", row["id"], {"revoked": True,
                                                       "revoked_at": _now().isoformat()})
            return issue_tokens(row["user_id"])
    return None


def revoke_access_token(token: str) -> None:
    for row in store.table("access_tokens").values():
        if hmac.compare_digest(row["token"], token):
            store.delete("access_tokens", row["id"])


def revoke_refresh_token(refresh_token: str) -> None:
    th = _hash_token(refresh_token)
    for row in store.table("refresh_tokens").values():
        if hmac.compare_digest(row["token_hash"], th):
            store.update("refresh_tokens", row["id"], {"revoked": True,
                                                       "revoked_at": _now().isoformat()})


def revoke_all_user_tokens(user_id: int) -> None:
    for row in store.find("refresh_tokens", user_id=user_id, revoked=False):
        store.update("refresh_tokens", row["id"], {"revoked": True,
                                                   "revoked_at": _now().isoformat()})
    for row in store.find("access_tokens", user_id=user_id):
        store.delete("access_tokens", row["id"])


# ---------------------------------------------------------------- reset tokens
def issue_reset_token(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    store.insert("password_reset_tokens", {
        "token_hash": _hash_token(token), "user_id": user_id, "used": False,
        "expires_at": (_now() + timedelta(seconds=settings.reset_token_ttl)).isoformat(),
    })
    return token


def consume_reset_token(token: str) -> int | None:
    th = _hash_token(token)
    for row in store.table("password_reset_tokens").values():
        if hmac.compare_digest(row["token_hash"], th):
            if row["used"] or datetime.fromisoformat(row["expires_at"]) < _now():
                return None
            store.update("password_reset_tokens", row["id"], {"used": True})
            return row["user_id"]
    return None
