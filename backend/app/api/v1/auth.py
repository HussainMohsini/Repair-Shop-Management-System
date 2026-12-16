"""Authentication endpoints (SRS 7.1/7.2)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Request

from app.core.audit import audit
from app.core.config import settings
from app.core.errors import bad_request, unauthorized, unprocessable
from app.core.ratelimit import rate_limit
from app.core.security import (consume_reset_token, hash_password,
                               issue_reset_token, issue_tokens,
                               resolve_access_token, revoke_access_token,
                               revoke_all_user_tokens, revoke_refresh_token,
                               rotate_refresh_token, verify_password)
from app.dependencies.auth import get_current_user
from app.repositories.memory import store, utcnow
from app.schemas.auth import (ChangePasswordIn, ForgotPasswordIn, LoginIn,
                              LogoutIn, RefreshIn, RegisterIn,
                              ResetPasswordIn)

router = APIRouter(prefix="/auth", tags=["auth"])


def _public_user(u: dict) -> dict:
    return {"id": u["id"], "email": u["email"], "full_name": u["full_name"],
            "phone": u.get("phone"), "language": u.get("language", "en"),
            "is_system_admin": u.get("is_system_admin", False)}


def _memberships(user_id: int) -> list[dict]:
    out = []
    for m in store.find("business_users", user_id=user_id):
        b = store.get("businesses", m["business_id"])
        if b:
            roles = [store.get("roles", ur["role_id"])
                     for ur in store.find("user_roles", member_id=m["id"])]
            out.append({"member_id": m["id"], "business_id": b["id"],
                        "business_name": b["name"], "status": m["status"],
                        "is_owner": m.get("is_owner", False),
                        "custom_access": m.get("custom_permissions") is not None,
                        "roles": [{"id": r["id"], "name": r["name"]}
                                  for r in roles if r]})
    return out


@router.post("/register", status_code=201)
def register(body: RegisterIn, request: Request):
    rate_limit(f"register:{request.client.host if request.client else 'x'}")
    if store.find_one("users", email=body.email.lower()):
        raise unprocessable("Email is already registered.",
                            [{"field": "email",
                              "message": "Email is already registered."}])
    user = store.insert("users", {
        "email": body.email.lower(), "password_hash": hash_password(body.password),
        "full_name": body.full_name, "phone": body.phone,
        "is_active": True, "is_system_admin": False, "language": "en",
        "created_at": utcnow()})
    audit(user["id"], None, "user.register", "user", user["id"])
    return {**issue_tokens(user["id"]), "user": _public_user(user)}


@router.post("/login")
def login(body: LoginIn, request: Request):
    rate_limit(f"login:{request.client.host if request.client else 'x'}")
    user = store.find_one("users", email=body.email.lower())
    if not user or not verify_password(body.password, user["password_hash"]):
        raise unauthorized("Invalid email or password.")
    if not user.get("is_active", True):
        raise unauthorized("Account is disabled.")
    audit(user["id"], None, "user.login", "user", user["id"])
    return {**issue_tokens(user["id"]), "user": _public_user(user),
            "businesses": _memberships(user["id"])}


@router.post("/refresh")
def refresh(body: RefreshIn):
    tokens = rotate_refresh_token(body.refresh_token)
    if not tokens:
        raise unauthorized("Invalid or expired refresh token.")
    return tokens


@router.post("/logout")
def logout(body: LogoutIn,
           authorization: str | None = Header(default=None)):
    revoke_refresh_token(body.refresh_token)
    # revoke the caller's access token too — sessions must end on logout
    if authorization and authorization.lower().startswith("bearer "):
        revoke_access_token(authorization[7:].strip())
    return {"ok": True}


@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    return {"user": _public_user(user), "businesses": _memberships(user["id"])}


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordIn, request: Request):
    rate_limit(f"forgot:{request.client.host if request.client else 'x'}")
    user = store.find_one("users", email=body.email.lower())
    # Always return ok to avoid account enumeration.
    if not user:
        return {"ok": True}
    token = issue_reset_token(user["id"])
    # No email provider is configured (SRS 22.2 deferred). In development the
    # token is returned so the flow can be exercised end-to-end; in production
    # it must be delivered through an approved channel and never returned.
    out = {"ok": True}
    if settings.environment != "production":
        out["reset_token_dev_only"] = token
    return out


@router.post("/reset-password")
def reset_password(body: ResetPasswordIn):
    user_id = consume_reset_token(body.token)
    if user_id is None:
        raise bad_request("Invalid or expired reset token.")
    store.update("users", user_id,
                 {"password_hash": hash_password(body.new_password)})
    revoke_all_user_tokens(user_id)  # revoke sessions on password change
    audit(user_id, None, "user.password_reset", "user", user_id)
    return {"ok": True}


@router.post("/change-password")
def change_password(body: ChangePasswordIn,
                    user: dict = Depends(get_current_user)):
    if not verify_password(body.current_password, user["password_hash"]):
        raise unprocessable("Current password is incorrect.",
                            [{"field": "current_password",
                              "message": "Current password is incorrect."}])
    store.update("users", user["id"],
                 {"password_hash": hash_password(body.new_password)})
    revoke_all_user_tokens(user["id"])
    audit(user["id"], None, "user.password_change", "user", user["id"])
    return {"ok": True}
