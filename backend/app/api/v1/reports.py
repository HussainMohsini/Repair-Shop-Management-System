"""Dashboard + reports (SRS 10/21). All metrics backend-computed, tenant and
permission scoped. Multi-currency totals are never mixed — shown separately."""
from __future__ import annotations

from collections import defaultdict
from decimal import Decimal

from fastapi import APIRouter, Depends

from app.dependencies.auth import Ctx, require
from app.repositories.memory import store, utcnow
from app.schemas.common import date_filter
from app.services.finance import invoice_balance, payments_for
from app.services.inventory import stock_map

router = APIRouter(prefix="/reports", tags=["reports"])


def _in_range(rows, field, dfrom, dto):
    return date_filter(rows, field, dfrom, dto)


def _sum_by_currency(rows, amount_key) -> dict:
    out: dict[str, Decimal] = defaultdict(lambda: Decimal("0"))
    for r in rows:
        out[r.get("currency") or "?"] += Decimal(str(r.get(amount_key) or 0))
    return {k: str(v) for k, v in out.items()}


@router.get("/dashboard")
def dashboard(date_from: str | None = None, date_to: str | None = None,
              ctx: Ctx = Depends(require("dashboard.view"))):
    bid = ctx.business_id
    today = utcnow()[:10]
    orders = store.find("repair_orders", business_id=bid)
    statuses = {s["id"]: s for s in store.find("repair_statuses",
                                              business_id=bid)}
    open_orders = [o for o in orders
                   if not (statuses.get(o["status_id"]) or {})
                   .get("extra", {}).get("terminal")]
    by_status: dict[str, int] = defaultdict(int)
    for o in open_orders:
        by_status[(statuses.get(o["status_id"]) or {}).get("label_en", "?")] += 1

    payments = [p for p in store.find("payments", business_id=bid)
                if p["status"] == "posted"]
    pay_period = _in_range(payments, "paid_at", date_from, date_to)
    expenses = [e for e in store.find("expenses", business_id=bid)
                if e["status"] == "posted"]
    exp_period = _in_range(expenses, "expense_date", date_from, date_to)

    invoices = [i for i in store.find("invoices", business_id=bid)
                if i["status"] == "issued"]
    outstanding: dict[str, Decimal] = defaultdict(lambda: Decimal("0"))
    for i in invoices:
        bal = invoice_balance(bid, i)
        if bal > 0:
            outstanding[i["currency"]] += bal

    stocks = stock_map(bid)
    products = store.find("products", business_id=bid)
    low = [{"product_id": p["id"], "name": p["name"], "stock": stocks.get(p["id"], 0),
            "min_stock": p.get("min_stock", 0)}
           for p in products if stocks.get(p["id"], 0) <= p.get("min_stock", 0)]

    # top services / parts
    svc_count: dict[int, Decimal] = defaultdict(lambda: Decimal("0"))
    for s in store.find("repair_order_services", business_id=bid):
        svc_count[s["description"]] += Decimal(str(s["quantity"]))
    part_count: dict[int, int] = defaultdict(int)
    for pl in store.find("repair_order_parts", business_id=bid):
        part_count[pl["product_id"]] += pl["quantity"]

    # technician workload
    workload: dict[str, int] = defaultdict(int)
    for o in open_orders:
        if o.get("assigned_to"):
            m = store.get("business_users", o["assigned_to"])
            u = store.get("users", m["user_id"]) if m else None
            workload[u["full_name"] if u else "?"] += 1

    # daily revenue for the selected range (chart data)
    daily: dict[str, dict[str, str]] = defaultdict(lambda: defaultdict(lambda: Decimal("0")))
    for p in pay_period:
        day = str(p["paid_at"])[:10]
        daily[day][p["currency"]] += Decimal(str(p["amount"]))
    chart = [{"date": d, "amounts": {k: str(v) for k, v in cur.items()}}
             for d, cur in sorted(daily.items())]

    return {
        "totals": {
            "customers": len(store.find("customers", business_id=bid)),
            "devices": len(store.find("devices", business_id=bid)),
            "repair_orders": len(orders),
            "open_orders": len(open_orders),
        },
        "open_orders_by_status": dict(by_status),
        "orders_received_today": len([o for o in orders
                                      if str(o["received_at"])[:10] == today]),
        "orders_delivered_in_range": len([
            o for o in _in_range(orders, "delivered_at", date_from, date_to)
            if o.get("delivered_at")]),
        "payments_received": _sum_by_currency(pay_period, "amount"),
        "payments_received_today": _sum_by_currency(
            [p for p in payments if str(p["paid_at"])[:10] == today], "amount"),
        "outstanding_balances": {k: str(v) for k, v in outstanding.items()},
        "expenses_in_range": _sum_by_currency(exp_period, "amount"),
        "low_stock": low,
        "top_services": [{"name": k, "quantity": str(v)} for k, v in
                         sorted(svc_count.items(), key=lambda x: -x[1])[:5]],
        "top_parts": [{"product_id": k,
                       "name": (store.get("products", k) or {}).get("name", "?"),
                       "quantity": v}
                      for k, v in sorted(part_count.items(),
                                         key=lambda x: -x[1])[:5]],
        "technician_workload": dict(workload),
        "revenue_chart": chart,
        "note": "Amounts are grouped by currency; different currencies are "
                "never combined (SRS 10.2/19.2).",
    }


@router.get("/repairs")
def repairs_report(date_from: str | None = None, date_to: str | None = None,
                   ctx: Ctx = Depends(require("reports.operational"))):
    bid = ctx.business_id
    orders = _in_range(store.find("repair_orders", business_id=bid),
                       "created_at", date_from, date_to)
    statuses = {s["id"]: s for s in store.find("repair_statuses",
                                              business_id=bid)}
    by_status = defaultdict(int)
    turnaround = []
    overdue = []
    today = utcnow()[:10]
    for o in orders:
        s = statuses.get(o["status_id"]) or {}
        by_status[s.get("label_en", "?")] += 1
        if o.get("delivered_at"):
            turnaround.append((o["received_at"], o["delivered_at"]))
        elif (o.get("expected_completion") and
              o["expected_completion"] < today and
              not s.get("extra", {}).get("terminal")):
            overdue.append({"id": o["id"], "order_number": o["order_number"],
                            "expected_completion": o["expected_completion"]})
    return {"total_orders": len(orders), "by_status": dict(by_status),
            "overdue_orders": overdue,
            "completed": by_status.get("Completed", 0),
            "delivered": by_status.get("Delivered", 0)}


@router.get("/financial")
def financial_report(date_from: str | None = None, date_to: str | None = None,
                     ctx: Ctx = Depends(require("reports.financial"))):
    bid = ctx.business_id
    invoices = _in_range([i for i in store.find("invoices", business_id=bid)
                          if i["status"] == "issued"],
                         "issue_date", date_from, date_to)
    payments = _in_range([p for p in store.find("payments", business_id=bid)
                          if p["status"] == "posted"],
                         "paid_at", date_from, date_to)
    expenses = _in_range([e for e in store.find("expenses", business_id=bid)
                          if e["status"] == "posted"],
                         "expense_date", date_from, date_to)
    outstanding = defaultdict(lambda: Decimal("0"))
    for i in store.find("invoices", business_id=bid):
        if i["status"] == "issued":
            b = invoice_balance(bid, i)
            if b > 0:
                outstanding[i["currency"]] += b
    return {
        "invoiced_totals": _sum_by_currency(invoices, "grand_total"),
        "payments_received": _sum_by_currency(payments, "amount"),
        "expenses_recorded": _sum_by_currency(expenses, "amount"),
        "outstanding_balances": {k: str(v) for k, v in outstanding.items()},
        # SRS 19.3: explicitly labelled — NOT true net profit.
        "revenue_less_recorded_expenses": {
            cur: str(Decimal(_sum_by_currency(payments, "amount").get(cur, "0"))
                     - Decimal(_sum_by_currency(expenses, "amount").get(cur, "0")))
            for cur in set(list(_sum_by_currency(payments, "amount")) +
                           list(_sum_by_currency(expenses, "amount")))},
        "limitation": "This metric excludes COGS, inventory valuation and "
                      "liabilities; it is not net profit (SRS 19.3).",
    }


@router.get("/inventory")
def inventory_report(ctx: Ctx = Depends(require("reports.view"))):
    bid = ctx.business_id
    stocks = stock_map(bid)
    products = store.find("products", business_id=bid)
    movements = store.find("inventory_movements", business_id=bid)
    by_type = defaultdict(lambda: {"count": 0, "quantity": 0})
    for m in movements:
        t = by_type[m["movement_type"]]
        t["count"] += 1
        t["quantity"] += m["quantity"]
    return {
        "stock": [{"product_id": p["id"], "name": p["name"], "sku": p.get("sku"),
                   "stock": stocks.get(p["id"], 0),
                   "min_stock": p.get("min_stock", 0),
                   "low_stock": stocks.get(p["id"], 0) <= p.get("min_stock", 0)}
                  for p in products],
        "movements_by_type": {k: v for k, v in by_type.items()},
        "total_movements": len(movements),
    }


@router.get("/customers")
def customers_report(ctx: Ctx = Depends(require("reports.view"))):
    bid = ctx.business_id
    customers = store.find("customers", business_id=bid)
    orders_by_cust = defaultdict(int)
    for o in store.find("repair_orders", business_id=bid):
        orders_by_cust[o["customer_id"]] += 1
    outstanding = defaultdict(lambda: Decimal("0"))
    for i in store.find("invoices", business_id=bid):
        if i["status"] == "issued":
            b = invoice_balance(bid, i)
            if b > 0:
                outstanding[(i["customer_id"], i["currency"])] += b
    rows = []
    for c in customers:
        rows.append({"id": c["id"], "name": c["name"], "phone": c.get("phone"),
                     "orders": orders_by_cust.get(c["id"], 0),
                     "repeat": orders_by_cust.get(c["id"], 0) > 1,
                     "outstanding": {k[1]: str(v) for k, v in outstanding.items()
                                     if k[0] == c["id"]}})
    return {"items": rows, "total": len(rows),
            "repeat_customers": sum(1 for r in rows if r["repeat"])}
