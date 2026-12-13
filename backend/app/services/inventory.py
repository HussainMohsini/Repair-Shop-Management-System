"""Inventory ledger (SRS 15).

Stock is derived from the movement ledger. Every stock-affecting action runs
inside a transaction; negative stock is rejected unless the business
explicitly enables it; idempotency keys prevent duplicate movements; reversals
create compensating movements — posted movements are never deleted.
"""
from __future__ import annotations

from app.core.errors import bad_request, not_found, unprocessable
from app.dependencies.auth import Ctx
from app.repositories.memory import store, utcnow
from app.services.helpers import get_settings

MOVEMENT_TYPES = {
    "purchase_receipt", "repair_consumption", "sale", "return_in",
    "return_out", "adjustment", "reversal",
}


def stock_of(business_id: int, product_id: int) -> int:
    return sum(m["quantity"] for m in store.find(
        "inventory_movements", business_id=business_id, product_id=product_id))


def stock_map(business_id: int) -> dict[int, int]:
    out: dict[int, int] = {}
    for m in store.find("inventory_movements", business_id=business_id):
        out[m["product_id"]] = out.get(m["product_id"], 0) + m["quantity"]
    return out


def add_movement(ctx: Ctx, product_id: int, quantity: int, mtype: str,
                 ref_type: str | None = None, ref_id: int | None = None,
                 reason: str | None = None,
                 idempotency_key: str | None = None,
                 reversed_movement_id: int | None = None) -> dict:
    """Create a ledger movement. Caller should run inside store.transaction."""
    if mtype not in MOVEMENT_TYPES:
        raise bad_request(f"Unknown movement type: {mtype}")
    product = store.get("products", product_id)
    if not product or product.get("business_id") != ctx.business_id:
        raise not_found("Product not found.")

    settings = get_settings(ctx.business_id)
    current = stock_of(ctx.business_id, product_id)
    if current + quantity < 0 and not settings.get("allow_negative_stock"):
        raise unprocessable(
            f"Insufficient stock for '{product['name']}': "
            f"available {current}, requested {-quantity}.",
            [{"field": "quantity",
              "message": f"Only {current} in stock."}])

    movement = store.insert("inventory_movements", {
        "business_id": ctx.business_id, "product_id": product_id,
        "movement_type": mtype, "quantity": quantity,
        "ref_type": ref_type, "ref_id": ref_id, "reason": reason,
        "reversed_movement_id": reversed_movement_id,
        "idempotency_key": idempotency_key,
        "actor_id": ctx.user_id, "created_at": utcnow(),
    })
    _check_low_stock(ctx, product_id)
    return movement


def _check_low_stock(ctx: Ctx, product_id: int) -> None:
    product = store.get("products", product_id)
    if product and stock_of(ctx.business_id, product_id) <= product.get("min_stock", 0):
        from app.services.notifications import notify_business
        notify_business(ctx.business_id, "low_stock",
                        f"Low stock: {product['name']}",
                        f"Stock level is at or below the minimum threshold "
                        f"({product.get('min_stock', 0)}).",
                        entity_type="product", entity_id=product_id)


def reverse_movement(ctx: Ctx, movement_id: int, reason: str) -> dict:
    """Compensating movement; originals are never deleted (SRS 15.3)."""
    original = store.get("inventory_movements", movement_id)
    if not original or original.get("business_id") != ctx.business_id:
        raise not_found("Movement not found.")
    if original.get("movement_type") == "reversal":
        raise bad_request("Cannot reverse a reversal movement.")
    existing = store.find("inventory_movements", business_id=ctx.business_id,
                          reversed_movement_id=movement_id)
    if existing:
        raise bad_request("This movement has already been reversed.")

    def tx():
        return add_movement(ctx, original["product_id"],
                            -original["quantity"], "reversal",
                            ref_type=original.get("ref_type"),
                            ref_id=original.get("ref_id"), reason=reason,
                            reversed_movement_id=movement_id)
    return store.transaction(tx)
