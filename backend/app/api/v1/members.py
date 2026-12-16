"""Membership lifecycle + roles/permissions management (SRS 7.5/8)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.core.security import hash_password
from app.dependencies.auth import Ctx, require, require_business
from app.repositories.memory import store, utcnow
from app.schemas.business import (MemberAddIn, MemberUpdateIn, RoleIn,
                                  RoleUpdateIn)
from app.services.permissions import (ALL_PERMISSIONS, PERMISSION_CATALOG,
                                      member_permissions, set_member_roles)

router = APIRouter(tags=["members"])


def _member_view(m: dict) -> dict:
    u = store.get("users", m["user_id"])
    roles = [store.get("roles", ur["role_id"])
             for ur in store.find("user_roles", member_id=m["id"])]
    return {**m, "user_email": u["email"] if u else None,
            "user_name": u["full_name"] if u else "?",
            "roles": [r for r in roles if r],
            "permissions": sorted(member_permissions(m["id"]))}


@router.get("/businesses/current/members")
def list_members(ctx: Ctx = Depends(require("employees.view"))):
    return {"items": [_member_view(m) for m in
                      store.find("business_users", business_id=ctx.business_id)]}


@router.post("/businesses/current/members", status_code=201)
def add_member(body: MemberAddIn,
               ctx: Ctx = Depends(require("employees.manage"))):
    user = store.find_one("users", email=body.email.lower())
    generated_pw = None
    if not user:
        if not body.temporary_password:
            raise bad_request("No account exists for this email. Provide "
                              "temporary_password to create one.")
        generated_pw = body.temporary_password
        user = store.insert("users", {
            "email": body.email.lower(),
            "password_hash": hash_password(generated_pw),
            "full_name": body.full_name or body.email.split("@")[0],
            "is_active": True, "is_system_admin": False,
            "must_change_password": True, "created_at": utcnow()})
    if store.find_one("business_users", business_id=ctx.business_id,
                      user_id=user["id"]):
        raise conflict("This user is already a member of the business.")
    for rid in body.role_ids:
        r = store.get("roles", rid)
        if not r or r.get("business_id") != ctx.business_id:
            raise bad_request(f"Role {rid} does not belong to this business.")
        # ordinary managers cannot grant permissions beyond their own (SRS 8.3)
        if not ctx.member.get("is_owner"):
            extra = set(r.get("permissions", [])) - ctx.permissions
            if extra:
                raise forbidden("You cannot grant a role containing permissions "
                                f"you do not hold: {sorted(extra)}")
    member = store.insert("business_users", {
        "business_id": ctx.business_id, "user_id": user["id"],
        "status": "active", "is_owner": False, "joined_at": utcnow()})
    set_member_roles(member["id"], body.role_ids, ctx.business_id)
    audit(ctx.user_id, ctx.business_id, "member.add", "business_users",
          member["id"], {"user_email": user["email"]})
    return _member_view(member)


@router.put("/businesses/current/members/{member_id}")
def update_member(member_id: int, body: MemberUpdateIn,
                  ctx: Ctx = Depends(require("employees.manage"))):
    m = store.get("business_users", member_id)
    if not m or m.get("business_id") != ctx.business_id:
        raise not_found("Member not found.")
    if body.status and m.get("is_owner"):
        owners = [x for x in store.find("business_users",
                                        business_id=ctx.business_id,
                                        is_owner=True, status="active")]
        if len(owners) <= 1:
            raise conflict("Cannot suspend the last active owner. Transfer "
                           "ownership first.")
    patch = {}
    if body.status:
        patch["status"] = body.status
    if "custom_permissions" in body.model_fields_set:
        if m.get("is_owner"):
            raise conflict("The owner's access cannot be restricted.")
        cp = body.custom_permissions
        if cp is not None:
            invalid = set(cp) - set(ALL_PERMISSIONS)
            if invalid:
                raise bad_request(f"Unknown permissions: {sorted(invalid)}")
            if not ctx.member.get("is_owner"):
                extra = set(cp) - ctx.permissions
                if extra:
                    raise forbidden("You cannot grant permissions you do not "
                                    f"hold: {sorted(extra)}")
            patch["custom_permissions"] = sorted(set(cp))
        else:
            patch["custom_permissions"] = None
    if patch:
        m = store.update("business_users", member_id, patch)
    if body.role_ids is not None:
        for rid in body.role_ids:
            r = store.get("roles", rid)
            if not r or r.get("business_id") != ctx.business_id:
                raise bad_request(f"Role {rid} does not belong to this business.")
            # ordinary managers cannot grant permissions beyond their own (SRS 8.3)
            if not ctx.member.get("is_owner"):
                extra = set(r.get("permissions", [])) - ctx.permissions
                if extra:
                    raise forbidden("You cannot grant a role containing "
                                    "permissions you do not hold: "
                                    f"{sorted(extra)}")
        set_member_roles(member_id, body.role_ids, ctx.business_id)
    audit(ctx.user_id, ctx.business_id, "member.update", "business_users",
          member_id, body.model_dump(exclude_none=True))
    return _member_view(m)


@router.post("/businesses/current/members/{member_id}/deactivate")
def deactivate_member(member_id: int,
                      ctx: Ctx = Depends(require("employees.manage"))):
    m = store.get("business_users", member_id)
    if not m or m.get("business_id") != ctx.business_id:
        raise not_found("Member not found.")
    if m.get("is_owner"):
        owners = [x for x in store.find("business_users",
                                        business_id=ctx.business_id,
                                        is_owner=True, status="active")]
        if len(owners) <= 1:
            raise conflict("Cannot remove the last active owner.")
    m = store.update("business_users", member_id, {"status": "revoked"})
    audit(ctx.user_id, ctx.business_id, "member.deactivate",
          "business_users", member_id)
    return _member_view(m)


# ---------------------------------------------------------------- roles
@router.get("/permissions")
def permission_catalog(ctx: Ctx = Depends(require("roles.manage"))):
    return {"groups": PERMISSION_CATALOG, "all": ALL_PERMISSIONS}


@router.get("/roles")
def list_roles(ctx: Ctx = Depends(require_business)):
    return {"items": store.find("roles", business_id=ctx.business_id)}


@router.post("/roles", status_code=201)
def create_role(body: RoleIn, ctx: Ctx = Depends(require("roles.manage"))):
    invalid = set(body.permissions) - set(ALL_PERMISSIONS)
    if invalid:
        raise bad_request(f"Unknown permissions: {sorted(invalid)}")
    if not ctx.member.get("is_owner"):
        extra = set(body.permissions) - ctx.permissions
        if extra:
            raise forbidden("You cannot grant permissions you do not hold: "
                            f"{sorted(extra)}")
    role = store.insert("roles", {
        "business_id": ctx.business_id, "name": body.name, "is_system": False,
        "permissions": sorted(set(body.permissions)), "created_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "role.create", "roles", role["id"],
          {"name": body.name})
    return role


@router.put("/roles/{role_id}")
def update_role(role_id: int, body: RoleUpdateIn,
                ctx: Ctx = Depends(require("roles.manage"))):
    role = store.get("roles", role_id)
    if not role or role.get("business_id") != ctx.business_id:
        raise not_found("Role not found.")
    if body.permissions is not None:
        invalid = set(body.permissions) - set(ALL_PERMISSIONS)
        if invalid:
            raise bad_request(f"Unknown permissions: {sorted(invalid)}")
        if not ctx.member.get("is_owner"):
            extra = set(body.permissions) - ctx.permissions
            if extra:
                raise forbidden("You cannot grant permissions you do not hold.")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if "permissions" in patch:
        patch["permissions"] = sorted(set(patch["permissions"]))
    role = store.update("roles", role_id, patch)
    audit(ctx.user_id, ctx.business_id, "role.update", "roles", role_id, patch)
    return role


@router.delete("/roles/{role_id}")
def delete_role(role_id: int, ctx: Ctx = Depends(require("roles.manage"))):
    role = store.get("roles", role_id)
    if not role or role.get("business_id") != ctx.business_id:
        raise not_found("Role not found.")
    if store.find("user_roles", role_id=role_id):
        raise conflict("Role is assigned to members; unassign it first.")
    store.delete("roles", role_id)
    audit(ctx.user_id, ctx.business_id, "role.delete", "roles", role_id,
          {"name": role["name"]})
    return {"ok": True}
