"""Repair order lifecycle (SRS 13).

Status transitions are validated against the business-managed status records —
each status's `extra.next` lists the codes it may transition to. Managers can
add custom statuses; the backend enforces whatever graph is configured, so a
client cannot jump to an arbitrary state.
"""
from __future__ import annotations

from app.core.errors import bad_request, not_found, unprocessable
from app.dependencies.auth import Ctx
from app.repositories.memory import store, utcnow
from app.services.helpers import get_owned


def status_by_code(business_id: int, code: str) -> dict | None:
    return store.find_one("repair_statuses", business_id=business_id, code=code)


def get_status(business_id: int, status_id: int) -> dict:
    s = store.get("repair_statuses", status_id)
    if not s or s.get("business_id") != business_id:
        raise not_found("Repair status not found.")
    return s


def change_status(ctx: Ctx, order_id: int, new_status_id: int,
                  note: str | None, permission_ok: bool = True) -> dict:
    order = get_owned(ctx, "repair_orders", order_id, "Repair order")
    current = get_status(ctx.business_id, order["status_id"])
    target = get_status(ctx.business_id, new_status_id)
    if not target.get("is_active", True):
        raise bad_request("Target status is inactive.")

    allowed = (current.get("extra") or {}).get("next", [])
    if current["code"] != target["code"] and target["code"] not in allowed:
        raise unprocessable(
            f"Cannot change status from '{current['label_en']}' to "
            f"'{target['label_en']}'. Allowed: {allowed or 'none'}.")

    def tx():
        updated = store.update("repair_orders", order_id, {
            "status_id": new_status_id, "updated_at": utcnow(),
            **({"completed_at": utcnow()} if target["code"] == "completed" else {}),
            **({"delivered_at": utcnow()} if target["code"] == "delivered" else {}),
        })
        store.insert("repair_status_history", {
            "business_id": ctx.business_id, "repair_order_id": order_id,
            "from_status_id": current["id"], "to_status_id": new_status_id,
            "actor_id": ctx.user_id, "note": note, "created_at": utcnow()})
        return updated
    return store.transaction(tx)


def enrich(ctx: Ctx, order: dict) -> dict:
    o = dict(order)
    status = store.get("repair_statuses", order["status_id"])
    o["status"] = status
    cust = store.get("customers", order["customer_id"])
    o["customer"] = {"id": cust["id"], "name": cust["name"],
                     "phone": cust.get("phone")} if cust else None
    dev = store.get("devices", order["device_id"])
    if dev:
        d = dict(dev)
        for key, table in (("category", "device_categories"),
                           ("brand", "device_brands"),
                           ("model", "device_models")):
            row = store.get(table, dev.get(f"{key}_id") or -1)
            d[key] = row
        o["device"] = d
    if order.get("assigned_to"):
        m = store.get("business_users", order["assigned_to"])
        if m:
            u = store.get("users", m["user_id"])
            o["assignee"] = {"member_id": m["id"],
                             "name": u["full_name"] if u else "?"}
    o["services"] = store.find("repair_order_services",
                               repair_order_id=order["id"])
    o["parts"] = store.find("repair_order_parts",
                            repair_order_id=order["id"])
    for p in o["parts"]:
        prod = store.get("products", p["product_id"])
        p["product_name"] = prod["name"] if prod else "?"
    o["history"] = sorted(
        store.find("repair_status_history", repair_order_id=order["id"]),
        key=lambda h: h["created_at"])
    for h in o["history"]:
        h["from_status"] = store.get("repair_statuses", h.get("from_status_id") or -1)
        h["to_status"] = store.get("repair_statuses", h["to_status_id"])
        u = store.get("users", h["actor_id"])
        h["actor_name"] = u["full_name"] if u else "?"
    o["notes"] = store.find("repair_notes", repair_order_id=order["id"])
    o["invoices"] = [i for i in store.find("invoices",
                                          business_id=ctx.business_id,
                                          repair_order_id=order["id"])]
    o["attachments"] = store.find("file_attachments",
                                  business_id=ctx.business_id,
                                  entity_type="repair_order",
                                  entity_id=order["id"])
    return o
