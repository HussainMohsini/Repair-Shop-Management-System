"""Invoices, payments, expenses (SRS 17/18/19, workflow C.4)."""
from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import bad_request, unprocessable
from app.dependencies.auth import Ctx, require
from app.repositories.memory import store, utcnow
from app.schemas.common import ListParams, date_filter, paginate, search_filter
from app.schemas.finance import (ExpenseIn, ExpenseUpdateIn, InvoiceIn,
                                 InvoiceUpdateIn, PaymentIn, ReverseIn)
from app.services.finance import (enrich_invoice, invoice_balance,
                                  invoice_totals, q)
from app.services.helpers import doc_number, get_owned, get_settings
from app.services.notifications import notify_business

invoices_router = APIRouter(prefix="/invoices", tags=["invoices"])
payments_router = APIRouter(prefix="/payments", tags=["payments"])
expenses_router = APIRouter(prefix="/expenses", tags=["expenses"])


# ------------------------------------------------------------------ invoices
def _build_invoice_rows(ctx: Ctx, body: InvoiceIn) -> dict:
    get_owned(ctx, "customers", body.customer_id, "Customer")
    if body.repair_order_id:
        ro = get_owned(ctx, "repair_orders", body.repair_order_id,
                       "Repair order")
        if ro["customer_id"] != body.customer_id:
            raise unprocessable("Repair order belongs to a different customer.")
    settings = get_settings(ctx.business_id)
    items = []
    for it in body.items:
        d = it.model_dump()
        if it.kind == "service" and it.ref_id:
            get_owned(ctx, "services", it.ref_id, "Service")
        if it.kind == "product" and it.ref_id:
            get_owned(ctx, "products", it.ref_id, "Product")
        d["quantity"] = str(d["quantity"]); d["unit_price"] = str(d["unit_price"])
        d["discount"] = str(d["discount"])
        d["tax_percent"] = str(d["tax_percent"] or
                             settings.get("default_tax_percent", 0))
        items.append(d)
    return invoice_totals(items, body.discount)


@invoices_router.get("")
def list_invoices(params: ListParams = Depends(), customer_id: int | None = None,
                  ctx: Ctx = Depends(require("invoices.view"))):
    rows = store.find("invoices", business_id=ctx.business_id)
    if params.status:
        rows = [r for r in rows if r["status"] == params.status]
    if customer_id:
        rows = [r for r in rows if r["customer_id"] == customer_id]
    rows = date_filter(rows, "created_at", params.date_from, params.date_to)
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by or "created_at",
                    params.sort_order or "desc",
                    {"id", "created_at", "invoice_number"})
    page["items"] = [_list_view(ctx, i) for i in page["items"]]
    return page


def _list_view(ctx: Ctx, inv: dict) -> dict:
    c = store.get("customers", inv["customer_id"])
    out = enrich_invoice(ctx.business_id, inv)
    out["customer_name"] = c["name"] if c else "?"
    return out


def _detail(ctx: Ctx, inv: dict) -> dict:
    out = _list_view(ctx, inv)
    out["items"] = store.find("invoice_items", invoice_id=inv["id"])
    out["payments"] = [p for p in store.find(
        "payments", business_id=ctx.business_id, invoice_id=inv["id"])]
    c = store.get("customers", inv["customer_id"])
    out["customer"] = c
    biz = store.get("businesses", ctx.business_id)
    out["business"] = biz
    ro = store.get("repair_orders", inv.get("repair_order_id") or -1)
    out["repair_order"] = ro
    return out


@invoices_router.post("", status_code=201)
def create_invoice(body: InvoiceIn,
                   ctx: Ctx = Depends(require("invoices.create"))):
    t = _build_invoice_rows(ctx, body)

    def tx():
        inv = store.insert("invoices", {
            "business_id": ctx.business_id,
            "invoice_number": doc_number(ctx, "invoice"),
            "customer_id": body.customer_id,
            "repair_order_id": body.repair_order_id,
            "currency": body.currency.upper(), "status": "draft",
            "issue_date": str(body.issue_date) if body.issue_date else None,
            "due_date": str(body.due_date) if body.due_date else None,
            "subtotal": str(t["subtotal"]),
            "invoice_discount": str(t["invoice_discount"]),
            "tax_total": str(t["tax_total"]), "grand_total": str(t["grand_total"]),
            "notes": body.notes, "created_by": ctx.user_id,
            "created_at": utcnow()})
        for it in t["items"]:
            store.insert("invoice_items", {"business_id": ctx.business_id,
                                           "invoice_id": inv["id"], **it})
        return inv
    inv = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "invoice.create", "invoices", inv["id"],
          {"invoice_number": inv["invoice_number"]})
    return _detail(ctx, inv)


@invoices_router.get("/{iid}")
def get_invoice(iid: int, ctx: Ctx = Depends(require("invoices.view"))):
    return _detail(ctx, get_owned(ctx, "invoices", iid, "Invoice"))


@invoices_router.put("/{iid}")
def update_invoice(iid: int, body: InvoiceUpdateIn,
                   ctx: Ctx = Depends(require("invoices.create"))):
    inv = get_owned(ctx, "invoices", iid, "Invoice")
    if inv["status"] != "draft":
        raise bad_request("Only draft invoices can be edited. Issued invoices "
                          "are locked (SRS 17.2).")
    patch = {k: v for k, v in body.model_dump().items()
             if v is not None and k not in ("items", "discount")}
    if body.items is not None or body.discount is not None:
        fake = InvoiceIn(customer_id=inv["customer_id"],
                         repair_order_id=inv.get("repair_order_id"),
                         currency=inv["currency"],
                         items=body.items or
                         [dict(kind=i["kind"], ref_id=i.get("ref_id"),
                               description=i["description"],
                               quantity=Decimal(i["quantity"]),
                               unit_price=Decimal(i["unit_price"]),
                               discount=Decimal(i.get("discount", 0)),
                               tax_percent=Decimal(i.get("tax_percent", 0)))
                          for i in store.find("invoice_items", invoice_id=iid)],
                         discount=body.discount
                         if body.discount is not None
                         else Decimal(inv["invoice_discount"]))
        t = _build_invoice_rows(ctx, fake)

        def tx():
            if body.items is not None:
                for r in store.find("invoice_items", invoice_id=iid):
                    store.delete("invoice_items", r["id"])
                for it in t["items"]:
                    store.insert("invoice_items",
                                 {"business_id": ctx.business_id,
                                  "invoice_id": iid, **it})
            p = dict(patch)
            p.update({"subtotal": str(t["subtotal"]),
                      "invoice_discount": str(t["invoice_discount"]),
                      "tax_total": str(t["tax_total"]),
                      "grand_total": str(t["grand_total"])})
            if "currency" in p and p["currency"]:
                p["currency"] = str(p["currency"]).upper()
            return store.update("invoices", iid, p)
        inv = store.transaction(tx)
        audit(ctx.user_id, ctx.business_id, "invoice.update", "invoices", iid)
        return _detail(ctx, inv)
    if "currency" in patch and patch["currency"]:
        patch["currency"] = str(patch["currency"]).upper()
    inv = store.update("invoices", iid, patch)
    audit(ctx.user_id, ctx.business_id, "invoice.update", "invoices", iid)
    return _detail(ctx, inv)


@invoices_router.post("/{iid}/issue")
def issue_invoice(iid: int, ctx: Ctx = Depends(require("invoices.issue"))):
    """Issue = logically locked (SRS 17.2). Totals recalculated server-side."""
    inv = get_owned(ctx, "invoices", iid, "Invoice")
    if inv["status"] == "issued":
        return _detail(ctx, inv)  # idempotent
    if inv["status"] == "cancelled":
        raise bad_request("A cancelled invoice cannot be issued.")
    items = store.find("invoice_items", invoice_id=iid)
    if not items:
        raise unprocessable("Invoice has no line items.")
    # Recalculate totals from stored snapshots before issuing.
    t = invoice_totals([{**i, "quantity": Decimal(i["quantity"]),
                         "unit_price": Decimal(i["unit_price"]),
                         "discount": Decimal(i.get("discount", 0)),
                         "tax_percent": Decimal(i.get("tax_percent", 0))}
                        for i in items],
                       Decimal(inv["invoice_discount"]))
    inv = store.update("invoices", iid, {
        "status": "issued", "issued_at": utcnow(), "issued_by": ctx.user_id,
        "issue_date": inv.get("issue_date") or utcnow()[:10],
        "subtotal": str(t["subtotal"]), "tax_total": str(t["tax_total"]),
        "grand_total": str(t["grand_total"])})
    notify_business(ctx.business_id, "invoice_issued",
                    f"Invoice {inv['invoice_number']} issued",
                    f"Total {inv['grand_total']} {inv['currency']}",
                    "invoice", iid)
    audit(ctx.user_id, ctx.business_id, "invoice.issue", "invoices", iid)
    return _detail(ctx, inv)


@invoices_router.post("/{iid}/cancel")
def cancel_invoice(iid: int, body: ReverseIn,
                   ctx: Ctx = Depends(require("invoices.cancel"))):
    inv = get_owned(ctx, "invoices", iid, "Invoice")
    if inv["status"] == "cancelled":
        raise bad_request("Invoice is already cancelled.")
    posted = [p for p in store.find("payments", business_id=ctx.business_id,
                                    invoice_id=iid)
              if p["status"] == "posted"]
    if posted:
        raise bad_request("Invoice has posted payments. Reverse them first.")
    inv = store.update("invoices", iid, {"status": "cancelled",
                                         "cancel_reason": body.reason,
                                         "cancelled_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "invoice.cancel", "invoices", iid,
          {"reason": body.reason})
    return _detail(ctx, inv)


# ------------------------------------------------------------------ payments
@payments_router.get("")
def list_payments(params: ListParams = Depends(), invoice_id: int | None = None,
                  ctx: Ctx = Depends(require("payments.view"))):
    rows = store.find("payments", business_id=ctx.business_id)
    if invoice_id:
        rows = [r for r in rows if r["invoice_id"] == invoice_id]
    rows = date_filter(rows, "created_at", params.date_from, params.date_to)
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by or "created_at",
                    params.sort_order or "desc", {"id", "created_at"})
    for p in page["items"]:
        inv = store.get("invoices", p["invoice_id"])
        p["invoice_number"] = (inv or {}).get("invoice_number")
        pm = store.get("payment_methods", p.get("payment_method_id") or -1)
        p["method"] = pm
        u = store.get("users", p.get("received_by") or -1)
        p["received_by_name"] = u["full_name"] if u else None
    return page


@payments_router.post("", status_code=201)
def create_payment(body: PaymentIn,
                   ctx: Ctx = Depends(require("payments.create"))):
    idem = body.idempotency_key
    inv = get_owned(ctx, "invoices", body.invoice_id, "Invoice")
    if inv["status"] != "issued":
        raise bad_request("Payments can only be recorded against issued invoices.")
    if body.currency.upper() != inv["currency"]:
        raise unprocessable(
            f"Payment currency ({body.currency}) does not match invoice "
            f"currency ({inv['currency']}). Multi-currency conversion is not "
            "implemented (SRS 19.2).",
            [{"field": "currency", "message": "Currency mismatch."}])
    if body.payment_method_id:
        get_owned(ctx, "payment_methods", body.payment_method_id,
                  "Payment method")

    def tx():
        # idempotency + balance checks inside the lock — no double-post race
        if idem:
            existing = store.idem_get(ctx.business_id, "payment", idem)
            if existing:
                return existing
        balance = invoice_balance(ctx.business_id, inv)
        if Decimal(str(body.amount)) > balance:
            raise unprocessable(
                f"Payment exceeds the remaining balance of {balance} "
                f"{inv['currency']}. Overpayments are rejected (SRS 18).",
                [{"field": "amount",
                  "message": f"Maximum allowed is {balance}."}])
        p = store.insert("payments", {
            "business_id": ctx.business_id, "invoice_id": body.invoice_id,
            "customer_id": inv["customer_id"],
            "amount": str(body.amount), "currency": body.currency.upper(),
            "payment_method_id": body.payment_method_id,
            "reference": body.reference, "notes": body.notes,
            "paid_at": (body.paid_at.isoformat() if body.paid_at else utcnow()),
            "status": "posted", "received_by": ctx.user_id,
            "idempotency_key": idem, "created_at": utcnow()})
        if idem:
            store.idem_put(ctx.business_id, "payment", idem, p)
        return p
    p = store.transaction(tx)
    notify_business(ctx.business_id, "payment_received",
                    f"Payment {body.amount} {body.currency.upper()} received",
                    f"Invoice {inv['invoice_number']}",
                    "invoice", inv["id"])
    audit(ctx.user_id, ctx.business_id, "payment.create", "payments", p["id"],
          {"invoice": inv["invoice_number"], "amount": str(body.amount)})
    return p


@payments_router.post("/{pid}/reverse")
def reverse_payment(pid: int, body: ReverseIn,
                    ctx: Ctx = Depends(require("payments.reverse"))):
    """Reversal record linked to the original; payments never deleted (SRS 18)."""
    p = get_owned(ctx, "payments", pid, "Payment")
    if p["status"] != "posted":
        raise bad_request("Only posted payments can be reversed.")

    def tx():
        store.insert("payment_reversals", {
            "business_id": ctx.business_id, "payment_id": pid,
            "amount": p["amount"], "currency": p["currency"],
            "reason": body.reason, "reversed_by": ctx.user_id,
            "created_at": utcnow()})
        return store.update("payments", pid, {"status": "reversed",
                                              "reversal_reason": body.reason})
    p = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "payment.reverse", "payments", pid,
          {"reason": body.reason})
    return p


# ------------------------------------------------------------------ expenses
@expenses_router.get("")
def list_expenses(params: ListParams = Depends(),
                  ctx: Ctx = Depends(require("expenses.view"))):
    rows = store.find("expenses", business_id=ctx.business_id)
    if params.status:
        rows = [r for r in rows if r["status"] == params.status]
    rows = date_filter(rows, "expense_date", params.date_from, params.date_to)
    rows = search_filter(rows, params.search, ["description", "payee", "reference"])
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by or "expense_date",
                    params.sort_order or "desc",
                    {"id", "expense_date", "amount"},
                    numeric_sorts={"amount"})
    for e in page["items"]:
        e["category"] = store.get("expense_categories",
                                  e.get("category_id") or -1)
    return page


@expenses_router.post("", status_code=201)
def create_expense(body: ExpenseIn,
                   ctx: Ctx = Depends(require("expenses.create"))):
    if body.category_id:
        get_owned(ctx, "expense_categories", body.category_id, "Category")
    if body.supplier_id:
        get_owned(ctx, "suppliers", body.supplier_id, "Supplier")
    if body.payment_method_id:
        get_owned(ctx, "payment_methods", body.payment_method_id,
                  "Payment method")
    e = store.insert("expenses", {
        **{k: (str(v) if k in ("amount", "expense_date") else v)
           for k, v in body.model_dump().items()},
        "currency": body.currency.upper(), "business_id": ctx.business_id,
        "expense_date": (str(body.expense_date)
                         if body.expense_date else utcnow()[:10]),
        "status": "posted", "created_by": ctx.user_id,
        "created_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "expense.create", "expenses", e["id"],
          {"amount": str(body.amount), "currency": body.currency.upper()})
    return e


@expenses_router.put("/{eid}")
def update_expense(eid: int, body: ExpenseUpdateIn,
                   ctx: Ctx = Depends(require("expenses.update"))):
    e = get_owned(ctx, "expenses", eid, "Expense")
    if e["status"] != "posted":
        raise bad_request("Reversed expenses cannot be edited.")
    patch = {k: (str(v) if k in ("amount", "expense_date") and v is not None
                 else v)
             for k, v in body.model_dump().items() if v is not None}
    if patch.get("category_id"):
        get_owned(ctx, "expense_categories", patch["category_id"], "Category")
    if patch.get("supplier_id"):
        get_owned(ctx, "suppliers", patch["supplier_id"], "Supplier")
    if patch.get("payment_method_id"):
        get_owned(ctx, "payment_methods", patch["payment_method_id"],
                  "Payment method")
    if "currency" in patch and patch["currency"]:
        patch["currency"] = patch["currency"].upper()
    e = store.update("expenses", eid, patch)
    audit(ctx.user_id, ctx.business_id, "expense.update", "expenses", eid)
    return e


@expenses_router.post("/{eid}/reverse")
def reverse_expense(eid: int, body: ReverseIn,
                    ctx: Ctx = Depends(require("expenses.reverse"))):
    e = get_owned(ctx, "expenses", eid, "Expense")
    if e["status"] != "posted":
        raise bad_request("Expense is already reversed.")
    e = store.update("expenses", eid, {"status": "reversed",
                                       "reversal_reason": body.reason,
                                       "reversed_by": ctx.user_id})
    audit(ctx.user_id, ctx.business_id, "expense.reverse", "expenses", eid,
          {"reason": body.reason})
    return e
