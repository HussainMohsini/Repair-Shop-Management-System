"""Business creation, profile and settings (SRS 7.3/7.4)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import forbidden, not_found
from app.dependencies.auth import Ctx, get_ctx, get_current_user, require
from app.repositories.memory import store, utcnow
from app.schemas.business import (BusinessCreateIn, BusinessUpdateIn,
                                  SettingsUpdateIn)
from app.services.helpers import get_settings, save_settings
from app.services.master_data import seed_master_data
from app.services.permissions import seed_default_roles, set_member_roles

router = APIRouter(prefix="/businesses", tags=["businesses"])


def _with_counts(b: dict) -> dict:
    out = dict(b)
    for key, table in (("customers", "customers"), ("devices", "devices"),
                       ("repair_orders", "repair_orders")):
        out[f"{key}_count"] = len(store.find(table, business_id=b["id"]))
    return out


@router.get("")
def my_businesses(user: dict = Depends(get_current_user)):
    out = []
    for m in store.find("business_users", user_id=user["id"]):
        b = store.get("businesses", m["business_id"])
        if b:
            out.append({**_with_counts(b), "member_status": m["status"],
                        "is_owner": m.get("is_owner", False)})
    return {"items": out}


@router.post("", status_code=201)
def create_business(body: BusinessCreateIn,
                    user: dict = Depends(get_current_user)):
    """Create a business; creator becomes the initial owner (SRS 7.3)."""
    biz = store.insert("businesses", {
        "name": body.name,
        "display_name": body.display_name or body.name,
        "phone": body.phone, "email": body.email, "address": body.address,
        "timezone": body.timezone, "currency": body.currency.upper(),
        "language": body.language, "logo_file_id": None,
        "created_at": utcnow(), "is_active": True})
    save_settings(biz["id"], {"enabled_currencies": [body.currency.upper()]}
                  if body.currency.upper() not in ("AFN", "USD") else {})
    role_ids = seed_default_roles(biz["id"])
    seed_master_data(biz["id"])
    member = store.insert("business_users", {
        "business_id": biz["id"], "user_id": user["id"],
        "status": "active", "is_owner": True, "joined_at": utcnow()})
    set_member_roles(member["id"], [role_ids["Owner"]], biz["id"])
    audit(user["id"], biz["id"], "business.create", "business", biz["id"],
          {"name": biz["name"]})
    return biz


@router.get("/current")
def current_business(ctx: Ctx = Depends(get_ctx)):
    if ctx.business_id is None:
        raise not_found("No active business selected.")
    b = store.get("businesses", ctx.business_id)
    return {**_with_counts(b), "settings": get_settings(ctx.business_id),
            "permissions": sorted(ctx.permissions),
            "member": {"id": ctx.member["id"],
                       "is_owner": ctx.member.get("is_owner", False)}}


@router.put("/current")
def update_business(body: BusinessUpdateIn,
                    ctx: Ctx = Depends(require("settings.manage"))):
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if "currency" in patch:
        patch["currency"] = patch["currency"].upper()
    b = store.update("businesses", ctx.business_id, patch)
    audit(ctx.user_id, ctx.business_id, "business.update", "business",
          ctx.business_id, patch)
    return b


@router.get("/current/settings")
def read_settings(ctx: Ctx = Depends(require("settings.view"))):
    return get_settings(ctx.business_id)


@router.put("/current/settings")
def update_settings(body: SettingsUpdateIn,
                    ctx: Ctx = Depends(require("settings.manage"))):
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    s = save_settings(ctx.business_id, patch)
    audit(ctx.user_id, ctx.business_id, "settings.update",
          "business_settings", ctx.business_id, patch)
    return s
