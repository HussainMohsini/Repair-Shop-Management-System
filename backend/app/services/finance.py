"""Financial calculations (SRS 17/18/19).

Decimal arithmetic everywhere; never float. Backend recalculates and validates
all totals before issue. Discounts are applied line-level first, then
invoice-level discount on the discounted subtotal, then tax on each line's
discounted amount (documented order of operations).
"""
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

from app.repositories.memory import store

TWOPLACES = Decimal("0.01")


def q(amount) -> Decimal:
    """Round money to 2dp with explicit rounding rule."""
    return Decimal(str(amount)).quantize(TWOPLACES, rounding=ROUND_HALF_UP)


def line_total(item: dict) -> dict:
    """Compute a line snapshot: qty*price - line discount, then tax on net."""
    qty = Decimal(str(item["quantity"]))
    unit = Decimal(str(item["unit_price"]))
    discount = Decimal(str(item.get("discount", 0)))
    tax_pct = Decimal(str(item.get("tax_percent", 0)))
    gross = qty * unit
    net = gross - discount
    if net < 0:
        net = Decimal("0")
    tax = q(net * tax_pct / 100)
    return {**item, "gross": q(gross), "discount": q(discount),
            "tax_amount": tax, "line_total": q(net + tax)}


def invoice_totals(items: list[dict], invoice_discount) -> dict:
    lines = [line_total(i) for i in items]
    subtotal = q(sum(l["gross"] for l in lines))
    line_discounts = q(sum(l["discount"] for l in lines))
    inv_discount = q(invoice_discount)
    tax_total = q(sum(l["tax_amount"] for l in lines))
    grand = q(sum(l["line_total"] for l in lines) - inv_discount)
    if grand < 0:
        grand = Decimal("0")
    return {"items": lines, "subtotal": subtotal,
            "line_discount_total": line_discounts,
            "invoice_discount": inv_discount, "tax_total": tax_total,
            "grand_total": grand}


def payments_for(business_id: int, invoice_id: int) -> list[dict]:
    return [p for p in store.find("payments", business_id=business_id,
                                  invoice_id=invoice_id)
            if p.get("status") == "posted"]


def invoice_balance(business_id: int, invoice: dict) -> Decimal:
    paid = sum(Decimal(str(p["amount"])) for p
               in payments_for(business_id, invoice["id"]))
    return q(Decimal(str(invoice["grand_total"])) - paid)


def enrich_invoice(business_id: int, inv: dict) -> dict:
    inv = dict(inv)
    for k in ("subtotal", "invoice_discount", "tax_total", "grand_total"):
        inv[k] = str(inv[k])
    inv["amount_paid"] = str(sum(Decimal(str(p["amount"]))
                                for p in payments_for(business_id, inv["id"])))
    inv["balance_due"] = str(invoice_balance(business_id, inv))
    return inv
