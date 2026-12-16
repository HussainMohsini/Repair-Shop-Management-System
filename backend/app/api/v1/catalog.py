"""Services catalog + Products (SRS 14/15.1)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import conflict
from app.dependencies.auth import Ctx, require
from app.repositories.memory import store, utcnow
from app.schemas.catalog import (ProductIn, ProductUpdateIn, ServiceIn,
                                 ServiceUpdateIn)
from app.schemas.common import ListParams, paginate, search_filter
from app.services.customfields import attach_values, validate_and_store
from app.services.helpers import get_owned, list_owned
from app.services.inventory import stock_map, stock_of

services_router = APIRouter(prefix="/services", tags=["services"])
products_router = APIRouter(prefix="/products", tags=["products"])


# ------------------------------------------------------------------- services
@services_router.get("")
def list_services(params: ListParams = Depends(), include_inactive: bool = False,
                  category_id: int | None = None,
                  ctx: Ctx = Depends(require("services.view"))):
    rows = list_owned(ctx, "services")
    if not include_inactive:
        rows = [r for r in rows if r.get("is_active", True)]
    if category_id:
        rows = [r for r in rows if r.get("category_id") == category_id]
    rows = search_filter(rows, params.search, ["name", "code", "description"])
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by, params.sort_order, {"id", "name", "default_price"},
                    numeric_sorts={"default_price"})
    for r in page["items"]:
        r["category"] = store.get("service_categories", r.get("category_id") or -1)
    return page


@services_router.post("", status_code=201)
def create_service(body: ServiceIn,
                   ctx: Ctx = Depends(require("services.manage"))):
    if body.category_id:
        get_owned(ctx, "service_categories", body.category_id, "Category")
    if body.code and store.exists_unique("services", ctx.business_id, "code",
                                         body.code):
        raise conflict("A service with this code already exists.")
    s = store.insert("services", {
        **{k: (str(v) if k == "default_price" else v)
           for k, v in body.model_dump().items()},
        "currency": body.currency.upper(), "business_id": ctx.business_id,
        "is_active": True, "created_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "service.create", "services", s["id"])
    return s


@services_router.put("/{sid}")
def update_service(sid: int, body: ServiceUpdateIn,
                   ctx: Ctx = Depends(require("services.manage"))):
    s = get_owned(ctx, "services", sid, "Service")
    patch = {k: (str(v) if k == "default_price" and v is not None else v)
             for k, v in body.model_dump().items() if v is not None}
    if "currency" in patch and patch["currency"]:
        patch["currency"] = str(patch["currency"]).upper()
    if "category_id" in patch:
        get_owned(ctx, "service_categories", patch["category_id"], "Category")
    if patch.get("code") and store.exists_unique("services", ctx.business_id,
                                                 "code", patch["code"],
                                                 exclude_id=sid):
        raise conflict("A service with this code already exists.")
    s = store.update("services", sid, patch)
    audit(ctx.user_id, ctx.business_id, "service.update", "services", sid)
    return s


@services_router.post("/{sid}/deactivate")
def deactivate_service(sid: int,
                       ctx: Ctx = Depends(require("services.manage"))):
    get_owned(ctx, "services", sid, "Service")
    s = store.update("services", sid, {"is_active": False})
    audit(ctx.user_id, ctx.business_id, "service.deactivate", "services", sid)
    return s


# ------------------------------------------------------------------- products
def _product_view(ctx: Ctx, p: dict, detail: bool = False) -> dict:
    out = dict(p)
    out["category"] = store.get("product_categories", p.get("category_id") or -1)
    out["stock"] = stock_of(ctx.business_id, p["id"])
    out["low_stock"] = out["stock"] <= p.get("min_stock", 0)
    if detail:
        out["movements"] = sorted(
            store.find("inventory_movements", business_id=ctx.business_id,
                       product_id=p["id"]),
            key=lambda m: m["created_at"], reverse=True)[:100]
        out["usage"] = store.find("repair_order_parts", product_id=p["id"])
        sup = store.get("suppliers", p.get("supplier_id") or -1)
        out["supplier"] = sup
    return attach_values(out, ctx.business_id, "product")


@products_router.get("")
def list_products(params: ListParams = Depends(), include_inactive: bool = False,
                  category_id: int | None = None, low_stock: bool = False,
                  ctx: Ctx = Depends(require("products.view"))):
    rows = list_owned(ctx, "products")
    if not include_inactive:
        rows = [r for r in rows if r.get("is_active", True)]
    if category_id:
        rows = [r for r in rows if r.get("category_id") == category_id]
    rows = search_filter(rows, params.search, ["name", "sku", "barcode", "brand"])
    stocks = stock_map(ctx.business_id)
    if low_stock:
        rows = [r for r in rows
                if stocks.get(r["id"], 0) <= r.get("min_stock", 0)]
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by, params.sort_order,
                    {"id", "name", "sku", "created_at"})
    for r in page["items"]:
        r["stock"] = stocks.get(r["id"], 0)
        r["low_stock"] = r["stock"] <= r.get("min_stock", 0)
        r["category"] = store.get("product_categories", r.get("category_id") or -1)
    return page


@products_router.post("", status_code=201)
def create_product(body: ProductIn,
                   ctx: Ctx = Depends(require("products.manage"))):
    if body.sku and store.exists_unique("products", ctx.business_id, "sku",
                                        body.sku):
        raise conflict("A product with this SKU already exists.")
    if body.category_id:
        get_owned(ctx, "product_categories", body.category_id, "Category")
    if body.supplier_id:
        get_owned(ctx, "suppliers", body.supplier_id, "Supplier")
    def tx():
        p = store.insert("products", {
            **{k: (str(v) if k in ("purchase_cost", "selling_price") else v)
               for k, v in body.model_dump().items() if k != "custom_fields"},
            "currency": body.currency.upper(), "business_id": ctx.business_id,
            "is_active": True, "created_at": utcnow()})
        if body.custom_fields:
            validate_and_store(ctx.business_id, "product", p["id"],
                               body.custom_fields)
        return p
    p = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "product.create", "products", p["id"],
          {"name": p["name"]})
    return _product_view(ctx, p)


@products_router.get("/{pid}")
def get_product(pid: int, ctx: Ctx = Depends(require("products.view"))):
    return _product_view(ctx, get_owned(ctx, "products", pid, "Product"),
                         detail=True)


@products_router.put("/{pid}")
def update_product(pid: int, body: ProductUpdateIn,
                   ctx: Ctx = Depends(require("products.manage"))):
    p = get_owned(ctx, "products", pid, "Product")
    patch = {k: (str(v) if k in ("purchase_cost", "selling_price") and v is not None
                 else v)
             for k, v in body.model_dump().items()
             if v is not None and k != "custom_fields"}
    if patch.get("sku") and store.exists_unique("products", ctx.business_id,
                                                "sku", patch["sku"],
                                                exclude_id=pid):
        raise conflict("A product with this SKU already exists.")
    if "category_id" in patch and patch["category_id"]:
        get_owned(ctx, "product_categories", patch["category_id"], "Category")
    if patch.get("supplier_id"):
        get_owned(ctx, "suppliers", patch["supplier_id"], "Supplier")
    if "currency" in patch and patch["currency"]:
        patch["currency"] = str(patch["currency"]).upper()

    def tx():
        out = store.update("products", pid, patch)
        if body.custom_fields is not None:
            validate_and_store(ctx.business_id, "product", pid,
                               body.custom_fields)
        return out
    p = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "product.update", "products", pid, patch)
    return _product_view(ctx, p)


@products_router.post("/{pid}/deactivate")
def deactivate_product(pid: int,
                       ctx: Ctx = Depends(require("products.manage"))):
    get_owned(ctx, "products", pid, "Product")
    return store.update("products", pid, {"is_active": False})
