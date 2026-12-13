"""Suppliers (SRS 16.1)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.dependencies.auth import Ctx, require
from app.repositories.memory import store, utcnow
from app.schemas.catalog import SupplierIn, SupplierUpdateIn
from app.schemas.common import ListParams, paginate, search_filter
from app.services.helpers import get_owned, list_owned

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


def _view(ctx: Ctx, s: dict) -> dict:
    out = dict(s)
    out["purchases"] = store.find("purchases", business_id=ctx.business_id,
                                  supplier_id=s["id"])
    return out


@router.get("")
def list_suppliers(params: ListParams = Depends(), include_inactive: bool = False,
                   ctx: Ctx = Depends(require("suppliers.view"))):
    rows = list_owned(ctx, "suppliers")
    if not include_inactive:
        rows = [r for r in rows if r.get("is_active", True)]
    rows = search_filter(rows, params.search,
                         ["name", "phone", "email", "reference_code"])
    return paginate(rows, params.page, params.page_size,
                    params.sort_by, params.sort_order, {"id", "name", "created_at"})


@router.post("", status_code=201)
def create_supplier(body: SupplierIn,
                    ctx: Ctx = Depends(require("suppliers.manage"))):
    s = store.insert("suppliers", {**body.model_dump(),
                                   "business_id": ctx.business_id,
                                   "is_active": True, "created_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "supplier.create", "suppliers", s["id"])
    return s


@router.get("/{sid}")
def get_supplier(sid: int, ctx: Ctx = Depends(require("suppliers.view"))):
    return _view(ctx, get_owned(ctx, "suppliers", sid, "Supplier"))


@router.put("/{sid}")
def update_supplier(sid: int, body: SupplierUpdateIn,
                    ctx: Ctx = Depends(require("suppliers.manage"))):
    get_owned(ctx, "suppliers", sid, "Supplier")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    s = store.update("suppliers", sid, patch)
    audit(ctx.user_id, ctx.business_id, "supplier.update", "suppliers", sid)
    return s


@router.post("/{sid}/deactivate")
def deactivate_supplier(sid: int,
                        ctx: Ctx = Depends(require("suppliers.manage"))):
    get_owned(ctx, "suppliers", sid, "Supplier")
    return store.update("suppliers", sid, {"is_active": False})
