"""Customer management (SRS 11)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import conflict
from app.dependencies.auth import Ctx, require
from app.repositories.memory import store, utcnow
from app.schemas.common import ListParams, date_filter, paginate, search_filter
from app.schemas.crm import CustomerIn, CustomerUpdateIn
from app.services.customfields import attach_values, validate_and_store
from app.services.finance import invoice_balance
from app.services.helpers import get_owned, list_owned

router = APIRouter(prefix="/customers", tags=["customers"])


def _save_addresses(customer_id: int, business_id: int, addresses: list) -> None:
    for a in store.find("customer_addresses", customer_id=customer_id):
        store.delete("customer_addresses", a["id"])
    for a in addresses:
        store.insert("customer_addresses", {
            "business_id": business_id, "customer_id": customer_id,
            **(a.model_dump() if hasattr(a, "model_dump") else a)})


def _duplicates(ctx: Ctx, name: str, phone: str, exclude_id=None) -> list[int]:
    """Likely-duplicate detection: warn, never auto-merge (SRS 11.2)."""
    dupes = []
    for c in store.find("customers", business_id=ctx.business_id):
        if c["id"] == exclude_id or c.get("is_archived"):
            continue
        if (phone and c.get("phone") == phone) or \
           (name and c.get("name", "").strip().lower() == name.strip().lower()):
            dupes.append(c["id"])
    return dupes


def _view(ctx: Ctx, c: dict, detail: bool = False) -> dict:
    out = dict(c)
    out["addresses"] = store.find("customer_addresses", customer_id=c["id"])
    if detail:
        out["devices"] = store.find("devices", customer_id=c["id"])
        out["repair_orders"] = store.find("repair_orders", customer_id=c["id"])
        invs = store.find("invoices", business_id=ctx.business_id,
                          customer_id=c["id"])
        for i in invs:
            i["balance_due"] = str(invoice_balance(ctx.business_id, i))
        out["invoices"] = invs
        out["payments"] = [p for p in store.find(
            "payments", business_id=ctx.business_id)
            if p.get("customer_id") == c["id"] or
            any(i["id"] == p["invoice_id"] for i in invs)]
        out["outstanding"] = {cur: str(sum(invoice_balance(ctx.business_id, i)
                                          for i in invs
                                          if i["currency"] == cur
                                          and i["status"] == "issued"))
                              for cur in {i["currency"] for i in invs}}
    return attach_values(out, ctx.business_id, "customer")


@router.get("")
def list_customers(params: ListParams = Depends(),
                   include_archived: bool = False,
                   ctx: Ctx = Depends(require("customers.view"))):
    rows = list_owned(ctx, "customers", include_archived)
    rows = search_filter(rows, params.search,
                         ["name", "phone", "alt_phone", "email", "reference_code"])
    rows = date_filter(rows, "created_at", params.date_from, params.date_to)
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by, params.sort_order,
                    {"id", "name", "phone", "created_at"})
    page["items"] = [_view(ctx, c) for c in page["items"]]
    return page


@router.post("", status_code=201)
def create_customer(body: CustomerIn,
                    ctx: Ctx = Depends(require("customers.create"))):
    warnings = []
    dupes = _duplicates(ctx, body.name, body.phone)
    if dupes:
        warnings.append({"code": "POSSIBLE_DUPLICATE",
                         "message": "A customer with the same name or phone "
                                    "already exists.",
                         "existing_ids": dupes})
    def tx():
        c = store.insert("customers", {
            "business_id": ctx.business_id, "name": body.name,
            "phone": body.phone, "alt_phone": body.alt_phone, "email": body.email,
            "reference_code": body.reference_code, "notes": body.notes,
            "is_archived": False, "created_at": utcnow(), "updated_at": utcnow(),
            "created_by": ctx.user_id})
        _save_addresses(c["id"], ctx.business_id, body.addresses)
        if body.custom_fields:
            validate_and_store(ctx.business_id, "customer", c["id"],
                               body.custom_fields)
        return c
    c = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "customer.create", "customers", c["id"],
          {"name": c["name"]})
    out = _view(ctx, c, detail=True)
    if warnings:
        out["warnings"] = warnings
    return out


@router.get("/{customer_id}")
def get_customer(customer_id: int,
                 ctx: Ctx = Depends(require("customers.view"))):
    c = get_owned(ctx, "customers", customer_id, "Customer")
    return _view(ctx, c, detail=True)


@router.put("/{customer_id}")
def update_customer(customer_id: int, body: CustomerUpdateIn,
                    ctx: Ctx = Depends(require("customers.update"))):
    c = get_owned(ctx, "customers", customer_id, "Customer")
    patch = {k: v for k, v in body.model_dump().items()
             if v is not None and k not in ("addresses", "custom_fields")}
    patch["updated_at"] = utcnow()

    def tx():
        out = store.update("customers", customer_id, patch)
        if body.addresses is not None:
            _save_addresses(customer_id, ctx.business_id, body.addresses)
        if body.custom_fields is not None:
            validate_and_store(ctx.business_id, "customer", customer_id,
                               body.custom_fields)
        return out
    c = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "customer.update", "customers",
          customer_id, patch)
    return _view(ctx, c, detail=True)


@router.post("/{customer_id}/archive")
def archive_customer(customer_id: int,
                     ctx: Ctx = Depends(require("customers.archive"))):
    get_owned(ctx, "customers", customer_id, "Customer")
    c = store.update("customers", customer_id,
                     {"is_archived": True, "updated_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "customer.archive", "customers",
          customer_id)
    return c


@router.delete("/{customer_id}")
def delete_customer(customer_id: int,
                    ctx: Ctx = Depends(require("customers.archive"))):
    """Linked customers are never deleted (SRS 11.2)."""
    get_owned(ctx, "customers", customer_id, "Customer")
    linked = (store.find("repair_orders", customer_id=customer_id) or
              store.find("invoices", business_id=ctx.business_id,
                         customer_id=customer_id) or
              store.find("devices", customer_id=customer_id))
    if linked:
        raise conflict("Customer has linked devices, repairs or invoices and "
                       "cannot be deleted. Archive instead.")
    for a in store.find("customer_addresses", customer_id=customer_id):
        store.delete("customer_addresses", a["id"])
    store.delete("customers", customer_id)
    audit(ctx.user_id, ctx.business_id, "customer.delete", "customers",
          customer_id)
    return {"ok": True}
