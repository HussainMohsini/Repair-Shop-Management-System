"""Purchases + receiving (SRS 16, workflow C.3) and inventory endpoints (SRS 15)."""
from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import bad_request, unprocessable
from app.dependencies.auth import Ctx, require
from app.repositories.memory import store, utcnow
from app.schemas.common import ListParams, date_filter, paginate
from app.schemas.inventory import (AdjustmentIn, PurchaseIn, PurchaseUpdateIn,
                                   ReceiveIn, ReversalIn)
from app.services.helpers import doc_number, get_owned
from app.services.inventory import (add_movement, reverse_movement,
                                    stock_map)
from app.services.notifications import notify_business

purchases_router = APIRouter(prefix="/purchases", tags=["purchases"])
inventory_router = APIRouter(prefix="/inventory", tags=["inventory"])


def _totals(items: list[dict], other_charges, discount) -> dict:
    subtotal = Decimal("0")
    for it in items:
        gross = Decimal(str(it["quantity"])) * Decimal(str(it["unit_cost"]))
        disc = Decimal(str(it.get("discount", 0)))
        if disc > gross:
            raise unprocessable(
                "Line discount cannot exceed the line gross.",
                [{"field": "discount",
                  "message": f"Maximum is {gross} for "
                             f"product {it['product_id']}."}])
        it["line_total"] = str(gross - disc)
        subtotal += Decimal(it["line_total"])
    grand = subtotal + Decimal(str(other_charges)) - Decimal(str(discount))
    if grand < 0:
        raise unprocessable("Purchase total cannot be negative.",
                            [{"field": "discount",
                              "message": "Discount exceeds the subtotal."}])
    return {"items": items, "subtotal": str(subtotal),
            "grand_total": str(grand)}


def _view(ctx: Ctx, p: dict) -> dict:
    out = dict(p)
    sup = store.get("suppliers", p["supplier_id"])
    out["supplier_name"] = sup["name"] if sup else "?"
    out["items"] = store.find("purchase_items", purchase_id=p["id"])
    for it in out["items"]:
        prod = store.get("products", it["product_id"])
        it["product_name"] = prod["name"] if prod else "?"
    return out


@purchases_router.get("")
def list_purchases(params: ListParams = Depends(),
                   ctx: Ctx = Depends(require("purchases.view"))):
    rows = store.find("purchases", business_id=ctx.business_id)
    if params.status:
        rows = [r for r in rows if r["status"] == params.status]
    rows = date_filter(rows, "purchase_date", params.date_from, params.date_to)
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by or "created_at",
                    params.sort_order or "desc",
                    {"id", "created_at", "purchase_number"})
    page["items"] = [_view(ctx, p) for p in page["items"]]
    return page


@purchases_router.post("", status_code=201)
def create_purchase(body: PurchaseIn,
                    ctx: Ctx = Depends(require("purchases.create"))):
    get_owned(ctx, "suppliers", body.supplier_id, "Supplier")
    items = []
    for it in body.items:
        get_owned(ctx, "products", it.product_id, "Product")
        items.append({"product_id": it.product_id, "quantity": it.quantity,
                      "unit_cost": str(it.unit_cost),
                      "discount": str(it.discount)})
    t = _totals(items, body.other_charges, body.discount)

    def tx():
        p = store.insert("purchases", {
            "business_id": ctx.business_id,
            "purchase_number": doc_number(ctx, "purchase"),
            "supplier_id": body.supplier_id,
            "purchase_date": (str(body.purchase_date)
                              if body.purchase_date else utcnow()[:10]),
            "currency": body.currency.upper(), "status": "draft",
            "other_charges": str(body.other_charges),
            "discount": str(body.discount),
            "subtotal": t["subtotal"], "grand_total": t["grand_total"],
            "notes": body.notes, "created_by": ctx.user_id,
            "created_at": utcnow()})
        for it in t["items"]:
            store.insert("purchase_items", {"business_id": ctx.business_id,
                                            "purchase_id": p["id"], **it})
        return p
    p = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "purchase.create", "purchases", p["id"],
          {"purchase_number": p["purchase_number"]})
    return _view(ctx, p)


@purchases_router.get("/{pid}")
def get_purchase(pid: int, ctx: Ctx = Depends(require("purchases.view"))):
    return _view(ctx, get_owned(ctx, "purchases", pid, "Purchase"))


@purchases_router.put("/{pid}")
def update_purchase(pid: int, body: PurchaseUpdateIn,
                    ctx: Ctx = Depends(require("purchases.create"))):
    p = get_owned(ctx, "purchases", pid, "Purchase")
    if p["status"] != "draft":
        raise bad_request("Only draft purchases can be edited.")
    patch = {k: v for k, v in body.model_dump().items()
             if v is not None and k != "items"}
    if patch.get("supplier_id"):
        get_owned(ctx, "suppliers", patch["supplier_id"], "Supplier")
    if "currency" in patch and patch["currency"]:
        patch["currency"] = patch["currency"].upper()
    if "purchase_date" in patch:
        patch["purchase_date"] = str(patch["purchase_date"])
    if body.items is not None:
        items = []
        for it in body.items:
            get_owned(ctx, "products", it.product_id, "Product")
            items.append({"product_id": it.product_id, "quantity": it.quantity,
                          "unit_cost": str(it.unit_cost),
                          "discount": str(it.discount)})
        t = _totals(items, patch.get("other_charges", p["other_charges"]),
                    patch.get("discount", p["discount"]))

        def tx():
            for row in store.find("purchase_items", purchase_id=pid):
                store.delete("purchase_items", row["id"])
            for it in t["items"]:
                store.insert("purchase_items",
                             {"business_id": ctx.business_id,
                              "purchase_id": pid, **it})
            p2 = dict(patch)
            p2.update({"subtotal": t["subtotal"],
                       "grand_total": t["grand_total"]})
            for k in ("other_charges", "discount"):
                if k in p2:
                    p2[k] = str(p2[k])
            return store.update("purchases", pid, p2)
        p = store.transaction(tx)
        audit(ctx.user_id, ctx.business_id, "purchase.update", "purchases", pid)
        return _view(ctx, p)
    for k in ("other_charges", "discount"):
        if k in patch:
            patch[k] = str(patch[k])
    p = store.update("purchases", pid, patch)
    audit(ctx.user_id, ctx.business_id, "purchase.update", "purchases", pid)
    return _view(ctx, p)


@purchases_router.post("/{pid}/receive")
def receive_purchase(pid: int, body: ReceiveIn,
                     ctx: Ctx = Depends(require("purchases.receive"))):
    """Workflow C.3 — atomic + idempotent all-at-once receiving."""
    idem = body.idempotency_key
    p = get_owned(ctx, "purchases", pid, "Purchase")
    if p["status"] == "cancelled":
        raise bad_request("A cancelled purchase cannot be received.")

    def tx():
        # idempotency check inside the lock — no double-receive race
        if idem:
            existing = store.idem_get(ctx.business_id, "purchase_receive", idem)
            if existing:
                return existing, False
        cur = store.get("purchases", pid)
        if cur["status"] == "received":
            return cur, False   # repeated receive is a no-op
        items = store.find("purchase_items", purchase_id=pid)
        if not items:
            raise unprocessable("Purchase has no line items.")
        for it in items:
            add_movement(ctx, it["product_id"], it["quantity"],
                         "purchase_receipt",
                         ref_type="purchase", ref_id=pid,
                         reason=f"Purchase {p['purchase_number']}")
        return store.update("purchases", pid, {
            "status": "received", "received_at": utcnow(),
            "received_by": ctx.user_id}), True
    p, did_receive = store.transaction(tx)
    if did_receive:
        notify_business(ctx.business_id, "purchase_received",
                        f"Purchase {p['purchase_number']} received",
                        body.note or "", "purchase", pid)
        audit(ctx.user_id, ctx.business_id, "purchase.receive", "purchases", pid)
    result = _view(ctx, p)
    if idem:
        store.idem_put(ctx.business_id, "purchase_receive", idem, result)
    return result


@purchases_router.post("/{pid}/cancel")
def cancel_purchase(pid: int, body: ReversalIn,
                    ctx: Ctx = Depends(require("purchases.cancel"))):
    """Controlled cancel; a received purchase is reversed via compensating
    movements — posted movements are never deleted (SRS 16.3)."""
    p = get_owned(ctx, "purchases", pid, "Purchase")
    if p["status"] == "cancelled":
        raise bad_request("Purchase is already cancelled.")

    def tx():
        if p["status"] == "received":
            for m in store.find("inventory_movements",
                                business_id=ctx.business_id,
                                ref_type="purchase", ref_id=pid,
                                movement_type="purchase_receipt"):
                if not store.find("inventory_movements",
                                  business_id=ctx.business_id,
                                  reversed_movement_id=m["id"]):
                    reverse_movement(ctx, m["id"],
                                     f"Purchase {p['purchase_number']} cancelled: {body.reason}")
        return store.update("purchases", pid, {"status": "cancelled",
                                               "cancel_reason": body.reason})
    p = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "purchase.cancel", "purchases", pid,
          {"reason": body.reason})
    return _view(ctx, p)


# --------------------------------------------------------------- inventory
@inventory_router.get("")
def stock_levels(ctx: Ctx = Depends(require("inventory.view"))):
    stocks = stock_map(ctx.business_id)
    items = []
    for p in store.find("products", business_id=ctx.business_id):
        stock = stocks.get(p["id"], 0)
        items.append({"product_id": p["id"], "name": p["name"],
                      "sku": p.get("sku"), "unit": p.get("unit", "piece"),
                      "stock": stock, "min_stock": p.get("min_stock", 0),
                      "low_stock": stock <= p.get("min_stock", 0),
                      "is_active": p.get("is_active", True),
                      "currency": p.get("currency"),
                      "selling_price": p.get("selling_price")})
    return {"items": items}


@inventory_router.get("/movements")
def movements(params: ListParams = Depends(), product_id: int | None = None,
              movement_type: str | None = None,
              ctx: Ctx = Depends(require("inventory.view"))):
    rows = store.find("inventory_movements", business_id=ctx.business_id)
    if product_id:
        rows = [r for r in rows if r["product_id"] == product_id]
    if movement_type:
        rows = [r for r in rows if r["movement_type"] == movement_type]
    rows = date_filter(rows, "created_at", params.date_from, params.date_to)
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by or "created_at", "desc",
                    {"id", "created_at"})
    for m in page["items"]:
        prod = store.get("products", m["product_id"])
        m["product_name"] = prod["name"] if prod else "?"
        u = store.get("users", m["actor_id"])
        m["actor_name"] = u["full_name"] if u else "?"
    return page


@inventory_router.post("/adjustments", status_code=201)
def adjust(body: AdjustmentIn,
           ctx: Ctx = Depends(require("inventory.adjust"))):
    idem = body.idempotency_key
    get_owned(ctx, "products", body.product_id, "Product")

    def tx():
        if idem:
            existing = store.idem_get(ctx.business_id, "adjustment", idem)
            if existing:
                return existing
        m = add_movement(ctx, body.product_id, body.quantity, "adjustment",
                         reason=body.reason, idempotency_key=idem)
        if idem:
            store.idem_put(ctx.business_id, "adjustment", idem, m)
        return m
    m = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "inventory.adjust",
          "inventory_movements", m["id"],
          {"product_id": body.product_id, "qty": body.quantity,
           "reason": body.reason})
    return m


@inventory_router.post("/movements/{mid}/reverse")
def reverse(mid: int, body: ReversalIn,
            ctx: Ctx = Depends(require("inventory.manage"))):
    m = reverse_movement(ctx, mid, body.reason)
    audit(ctx.user_id, ctx.business_id, "inventory.reverse",
          "inventory_movements", mid, {"reason": body.reason})
    return m
