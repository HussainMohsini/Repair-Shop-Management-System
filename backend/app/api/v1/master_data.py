"""Master data / dynamic dropdown endpoints (SRS 9)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import conflict, not_found
from app.dependencies.auth import Ctx, require, require_business
from app.repositories.memory import store, utcnow
from app.schemas.catalog import MasterDataIn, MasterDataUpdateIn
from app.services.master_data import (delete_option, resource_table,
                                      validate_parent)

router = APIRouter(prefix="/master-data", tags=["master-data"])


@router.get("/{resource}")
def list_options(resource: str, include_inactive: bool = False,
                 ctx: Ctx = Depends(require_business)):
    table, _ = resource_table(resource)
    rows = store.find(table, business_id=ctx.business_id)
    if not include_inactive:
        rows = [r for r in rows if r.get("is_active", True)]
    return {"items": sorted(rows, key=lambda r: (r.get("sort_order", 0), r["id"]))}


@router.post("/{resource}", status_code=201)
def create_option(resource: str, body: MasterDataIn,
                  ctx: Ctx = Depends(require("master_data.manage"))):
    table, _ = resource_table(resource)
    validate_parent(ctx.business_id, resource, body.parent_id)
    code = body.code or body.label_en.lower().replace(" ", "_")[:50]
    if store.exists_unique(table, ctx.business_id, "code", code):
        raise conflict("An option with this code already exists.")
    row = store.insert(table, {
        "business_id": ctx.business_id, "code": code,
        "label_en": body.label_en, "label_fa": body.label_fa,
        "sort_order": body.sort_order, "parent_id": body.parent_id,
        "extra": body.extra or {}, "is_active": True, "created_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "master_data.create", table, row["id"],
          {"code": code})
    return row


@router.put("/{resource}/{row_id}")
def update_option(resource: str, row_id: int, body: MasterDataUpdateIn,
                  ctx: Ctx = Depends(require("master_data.manage"))):
    table, _ = resource_table(resource)
    row = store.get(table, row_id)
    if not row or row.get("business_id") != ctx.business_id:
        raise not_found("Option not found.")
    if body.parent_id is not None:
        validate_parent(ctx.business_id, resource, body.parent_id)
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    row = store.update(table, row_id, patch)
    audit(ctx.user_id, ctx.business_id, "master_data.update", table, row_id,
          patch)
    return row


@router.post("/{resource}/{row_id}/deactivate")
def deactivate_option(resource: str, row_id: int,
                      ctx: Ctx = Depends(require("master_data.manage"))):
    table, _ = resource_table(resource)
    row = store.get(table, row_id)
    if not row or row.get("business_id") != ctx.business_id:
        raise not_found("Option not found.")
    row = store.update(table, row_id, {"is_active": False})
    audit(ctx.user_id, ctx.business_id, "master_data.deactivate", table, row_id)
    return row


@router.post("/{resource}/{row_id}/activate")
def activate_option(resource: str, row_id: int,
                    ctx: Ctx = Depends(require("master_data.manage"))):
    table, _ = resource_table(resource)
    row = store.get(table, row_id)
    if not row or row.get("business_id") != ctx.business_id:
        raise not_found("Option not found.")
    return store.update(table, row_id, {"is_active": True})


@router.delete("/{resource}/{row_id}")
def remove_option(resource: str, row_id: int,
                  ctx: Ctx = Depends(require("master_data.manage"))):
    table, _ = resource_table(resource)
    delete_option(table, ctx.business_id, row_id)
    audit(ctx.user_id, ctx.business_id, "master_data.delete", table, row_id)
    return {"ok": True}
