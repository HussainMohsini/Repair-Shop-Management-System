"""Authentication, tenant context and permission dependencies (SRS 5/8).

The active business is derived ONLY from the authenticated user's verified
membership + the business selected via the X-Business-Id header. A business_id
in a request body or URL is never trusted as authorization (SRS 5.1).
"""
from __future__ import annotations

from dataclasses import dataclass, field

from fastapi import Depends, Header, Request

from app.core.errors import forbidden, unauthorized
from app.core.security import resolve_access_token
from app.repositories.memory import store
from app.services.permissions import member_permissions


@dataclass
class Ctx:
    user: dict
    member: dict | None = None
    business_id: int | None = None
    permissions: set[str] = field(default_factory=set)
    request_id: str = ""

    @property
    def user_id(self) -> int:
        return self.user["id"]

    def has(self, perm: str) -> bool:
        return perm in self.permissions


def get_current_user(request: Request,
                     authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise unauthorized()
    user_id = resolve_access_token(authorization[7:].strip())
    if user_id is None:
        raise unauthorized("Invalid or expired access token.")
    user = store.get("users", user_id)
    if not user or not user.get("is_active", True):
        raise unauthorized("Account is disabled.")
    return user


def get_ctx(request: Request,
            user: dict = Depends(get_current_user),
            x_business_id: int | None = Header(default=None),
            x_role_id: int | None = Header(default=None)) -> Ctx:
    ctx = Ctx(user=user, request_id=getattr(request.state, "request_id", ""))
    if x_business_id is not None:
        member = store.find_one("business_users", business_id=x_business_id,
                                user_id=user["id"])
        if not member or member.get("status") != "active":
            raise forbidden("You are not an active member of this business.")
        business = store.get("businesses", x_business_id)
        if not business:
            raise forbidden("Business not found.")
        ctx.member = member
        ctx.business_id = x_business_id
        if x_role_id is not None and member.get("custom_permissions") is None:
            # session role: the member may only act as a role they hold
            held = store.find_one("user_roles", member_id=member["id"],
                                  role_id=x_role_id)
            role = held and store.get("roles", x_role_id)
            if not role or role.get("business_id") != x_business_id:
                raise forbidden("You do not hold that role.")
            ctx.permissions = set(role.get("permissions", []))
        else:
            ctx.permissions = member_permissions(member["id"])
    return ctx


def require_business(ctx: Ctx = Depends(get_ctx)) -> Ctx:
    if ctx.business_id is None:
        raise forbidden("Select an active business first (X-Business-Id header).")
    return ctx


def require(permission: str):
    """Endpoint guard: membership + permission check (SRS 8.1)."""
    def dep(ctx: Ctx = Depends(require_business)) -> Ctx:
        if not ctx.has(permission):
            raise forbidden(f"Missing permission: {permission}")
        return ctx
    return dep


def require_any(*permissions: str):
    def dep(ctx: Ctx = Depends(require_business)) -> Ctx:
        if not any(ctx.has(p) for p in permissions):
            raise forbidden(f"Missing permission: {' or '.join(permissions)}")
        return ctx
    return dep
