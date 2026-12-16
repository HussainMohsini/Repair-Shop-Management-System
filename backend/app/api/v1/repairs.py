"""Repair order management (SRS 13, workflows C.1/C.2)."""
from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import bad_request, not_found, unprocessable
from app.dependencies.auth import Ctx, require, require_any
from app.repositories.memory import store, utcnow
from app.schemas.common import ListParams, date_filter, paginate, search_filter
from app.schemas.repairs import (AssignIn, DeliverIn, NoteIn, RepairOrderIn,
                                 RepairOrderUpdateIn, RepairPartIn,
                                 RepairServiceIn, StatusChangeIn)
from app.services.customfields import attach_values, validate_and_store
from app.services.helpers import doc_number, get_owned, get_settings
from app.services.inventory import add_movement, stock_of
from app.services.notifications import notify_business
from app.services.finance import line_total, q
from app.services.repairs import change_status, enrich, status_by_code

router = APIRouter(prefix="/repair-orders", tags=["repairs"])


def _resolve_customer(ctx: Ctx, body: RepairOrderIn) -> int:
    if body.customer_id:
        return get_owned(ctx, "customers", body.customer_id, "Customer")["id"]
    if body.new_customer:
        nc = body.new_customer
        c = store.insert("customers", {
            "business_id": ctx.business_id, "name": nc.name, "phone": nc.phone,
            "alt_phone": nc.alt_phone, "email": nc.email,
            "reference_code": nc.reference_code, "notes": nc.notes,
            "is_archived": False, "created_at": utcnow(),
            "created_by": ctx.user_id})
        return c["id"]
    raise unprocessable("Either customer_id or new_customer is required.",
                        [{"field": "customer_id",
                          "message": "Select or create a customer."}])


def _resolve_device(ctx: Ctx, body: RepairOrderIn, customer_id: int) -> int:
    if body.device_id:
        d = get_owned(ctx, "devices", body.device_id, "Device")
        if d["customer_id"] != customer_id:
            raise unprocessable("Device does not belong to this customer.",
                                [{"field": "device_id",
                                  "message": "Device/customer mismatch."}])
        return d["id"]
    if body.new_device:
        nd = body.new_device
        if nd.model_id:
            model = get_owned(ctx, "device_models", nd.model_id, "Device model")
            if nd.brand_id and model.get("parent_id") != nd.brand_id:
                raise unprocessable("Model does not belong to the brand.")
        d = store.insert("devices", {
            "business_id": ctx.business_id, "customer_id": customer_id,
            "category_id": nd.category_id, "brand_id": nd.brand_id,
            "model_id": nd.model_id, "serial_number": nd.serial_number,
            "imei": nd.imei, "color": nd.color, "condition": nd.condition,
            "accessories": nd.accessories, "description": nd.description,
            "notes": nd.notes, "is_archived": False,
            "created_at": utcnow(), "created_by": ctx.user_id})
        return d["id"]
    raise unprocessable("Either device_id or new_device is required.",
                        [{"field": "device_id",
                          "message": "Select or register a device."}])


@router.get("")
def list_orders(params: ListParams = Depends(), customer_id: int | None = None,
                technician_id: int | None = None,
                ctx: Ctx = Depends(require("repairs.view"))):
    rows = store.find("repair_orders", business_id=ctx.business_id)
    if params.status:
        st = store.find_one("repair_statuses", business_id=ctx.business_id,
                            code=params.status)
        rows = [r for r in rows if r["status_id"] == (st or {}).get("id",
                                                                   -1)]
    if customer_id:
        rows = [r for r in rows if r["customer_id"] == customer_id]
    if technician_id:
        rows = [r for r in rows if r.get("assigned_to") == technician_id]
    rows = date_filter(rows, "created_at", params.date_from, params.date_to)
    rows = search_filter(rows, params.search, ["order_number", "reported_problem"])
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by or "created_at", params.sort_order or "desc",
                    {"id", "created_at", "order_number"})
    page["items"] = [_list_view(ctx, o) for o in page["items"]]
    return page


def _list_view(ctx: Ctx, o: dict) -> dict:
    out = dict(o)
    out["status"] = store.get("repair_statuses", o["status_id"])
    c = store.get("customers", o["customer_id"])
    out["customer_name"] = c["name"] if c else "?"
    d = store.get("devices", o["device_id"])
    if d:
        brand = store.get("device_brands", d.get("brand_id") or -1)
        model = store.get("device_models", d.get("model_id") or -1)
        out["device_label"] = " ".join(x for x in [
            (brand or {}).get("label_en"), (model or {}).get("label_en"),
            d.get("color")] if x)
    if o.get("assigned_to"):
        m = store.get("business_users", o["assigned_to"])
        u = store.get("users", m["user_id"]) if m else None
        out["assignee"] = {"member_id": (m or {}).get("id"),
                           "name": u["full_name"] if u else "?"}
    return out


@router.post("", status_code=201)
def create_order(body: RepairOrderIn,
                 ctx: Ctx = Depends(require("repairs.create"))):
    """Full intake workflow C.1 — customer, device, problem, initial status."""
    if body.assigned_to:
        m = store.get("business_users", body.assigned_to)
        if not m or m.get("business_id") != ctx.business_id \
                or m.get("status") != "active":
            raise bad_request("Assignee is not an active member of this business.")

    def tx():
        cid = _resolve_customer(ctx, body)
        did = _resolve_device(ctx, body, cid)
        initial = status_by_code(ctx.business_id, "received") or \
            store.find("repair_statuses", business_id=ctx.business_id)[0]
        order = store.insert("repair_orders", {
            "business_id": ctx.business_id,
            "order_number": doc_number(ctx, "repair"),
            "customer_id": cid, "device_id": did,
            "reported_problem": body.reported_problem,
            "intake_condition": body.intake_condition,
            "accessories": body.accessories,
            "intake_notes": body.intake_notes,
            "diagnosis": None, "technical_notes": None,
            "work_performed": None, "testing_result": None,
            "warranty_note": None,
            "status_id": initial["id"],
            "assigned_to": body.assigned_to,
            "created_by_member": ctx.member["id"],
            "expected_completion": (str(body.expected_completion)
                                    if body.expected_completion else None),
            "estimated_cost": str(body.estimated_cost) if body.estimated_cost else None,
            "estimate_currency": body.estimate_currency,
            "estimate_approved": None,
            "received_at": utcnow(), "created_at": utcnow(),
            "updated_at": utcnow()})
        store.insert("repair_status_history", {
            "business_id": ctx.business_id, "repair_order_id": order["id"],
            "from_status_id": None, "to_status_id": initial["id"],
            "actor_id": ctx.user_id, "note": "Order created",
            "created_at": utcnow()})
        if body.assigned_to:
            store.insert("repair_assignments", {
                "business_id": ctx.business_id,
                "repair_order_id": order["id"],
                "member_id": body.assigned_to, "assigned_by": ctx.user_id,
                "note": None, "created_at": utcnow()})
        if body.custom_fields:
            validate_and_store(ctx.business_id, "repair_order", order["id"],
                               body.custom_fields)
        return order
    order = store.transaction(tx)
    notify_business(ctx.business_id, "repair_created",
                    f"New repair order {order['order_number']}",
                    body.reported_problem[:200],
                    "repair_order", order["id"])
    audit(ctx.user_id, ctx.business_id, "repair.create", "repair_orders",
          order["id"], {"order_number": order["order_number"]})
    return enrich(ctx, order)


@router.get("/{order_id}")
def get_order(order_id: int, ctx: Ctx = Depends(require("repairs.view"))):
    order = get_owned(ctx, "repair_orders", order_id, "Repair order")
    return attach_values(enrich(ctx, order), ctx.business_id, "repair_order")


@router.put("/{order_id}")
def update_order(order_id: int, body: RepairOrderUpdateIn,
                 ctx: Ctx = Depends(require("repairs.update"))):
    order = get_owned(ctx, "repair_orders", order_id, "Repair order")
    status = store.get("repair_statuses", order["status_id"])
    if (status or {}).get("code") in ("delivered", "cancelled"):
        raise bad_request("Delivered or cancelled orders cannot be edited.")
    patch = {k: (str(v) if k in ("estimated_cost", "expected_completion")
                 and v is not None else v)
             for k, v in body.model_dump().items()
             if v is not None and k != "custom_fields"}
    patch["updated_at"] = utcnow()

    def tx():
        out = store.update("repair_orders", order_id, patch)
        if body.custom_fields is not None:
            validate_and_store(ctx.business_id, "repair_order", order_id,
                               body.custom_fields)
        return out
    order = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "repair.update", "repair_orders",
          order_id, patch)
    return enrich(ctx, order)


@router.post("/{order_id}/status")
def set_status(order_id: int, body: StatusChangeIn,
               ctx: Ctx = Depends(require("repairs.change_status"))):
    order = change_status(ctx, order_id, body.status_id, body.note)
    st = store.get("repair_statuses", body.status_id)
    notify_business(ctx.business_id, "repair_status",
                    f"Repair {order['order_number']} → "
                    f"{(st or {}).get('label_en')}",
                    body.note or "", "repair_order", order_id)
    audit(ctx.user_id, ctx.business_id, "repair.status", "repair_orders",
          order_id, {"to": (st or {}).get("code")})
    return enrich(ctx, order)


@router.post("/{order_id}/assign")
def assign(order_id: int, body: AssignIn,
           ctx: Ctx = Depends(require("repairs.assign"))):
    order = get_owned(ctx, "repair_orders", order_id, "Repair order")
    m = store.get("business_users", body.member_id)
    if not m or m.get("business_id") != ctx.business_id \
            or m.get("status") != "active":
        raise bad_request("Assignee is not an active member of this business.")

    def tx():
        store.update("repair_orders", order_id,
                     {"assigned_to": body.member_id, "updated_at": utcnow()})
        store.insert("repair_assignments", {
            "business_id": ctx.business_id, "repair_order_id": order_id,
            "member_id": body.member_id, "assigned_by": ctx.user_id,
            "note": body.note, "created_at": utcnow()})
    store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "repair.assign", "repair_orders",
          order_id, {"member_id": body.member_id})
    return enrich(ctx, get_owned(ctx, "repair_orders", order_id))


@router.post("/{order_id}/notes")
def add_note(order_id: int, body: NoteIn,
             ctx: Ctx = Depends(require("repairs.add_notes"))):
    get_owned(ctx, "repair_orders", order_id, "Repair order")
    n = store.insert("repair_notes", {
        "business_id": ctx.business_id, "repair_order_id": order_id,
        "author_id": ctx.user_id, "note": body.note, "created_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "repair.note", "repair_orders", order_id)
    return n


@router.post("/{order_id}/services", status_code=201)
def add_service(order_id: int, body: RepairServiceIn,
                ctx: Ctx = Depends(require("repairs.update"))):
    """Snapshot price at add-time — catalog changes never rewrite history."""
    get_owned(ctx, "repair_orders", order_id, "Repair order")
    service = None
    description = body.description
    if body.service_id:
        service = get_owned(ctx, "services", body.service_id, "Service")
        if not service.get("is_active", True):
            raise bad_request("Service is inactive.")
        description = description or service["name"]
    if not description:
        raise unprocessable("description is required.",
                            [{"field": "description",
                              "message": "Required."}])
    qty = Decimal(str(body.quantity))
    unit = Decimal(str(body.unit_price))
    disc = Decimal(str(body.discount))
    tax_pct = Decimal(str(body.tax_percent))
    if disc > qty * unit:
        raise unprocessable("Discount cannot exceed the line gross.",
                            [{"field": "discount",
                              "message": f"Maximum is {q(qty * unit)}."}])
    lt = line_total({"quantity": qty, "unit_price": unit, "discount": disc,
                     "tax_percent": tax_pct})
    line = store.insert("repair_order_services", {
        "business_id": ctx.business_id, "repair_order_id": order_id,
        "service_id": body.service_id, "description": description,
        "quantity": str(qty), "unit_price": str(unit), "discount": str(disc),
        "tax_percent": str(tax_pct),
        "line_total": str(lt["line_total"]),
        "created_by": ctx.user_id, "created_at": utcnow()})
    audit(ctx.user_id, ctx.business_id, "repair.service_add",
          "repair_orders", order_id, {"description": description})
    return line


@router.delete("/{order_id}/services/{line_id}")
def remove_service(order_id: int, line_id: int,
                   ctx: Ctx = Depends(require("repairs.update"))):
    line = store.get("repair_order_services", line_id)
    if not line or line.get("repair_order_id") != order_id \
            or line.get("business_id") != ctx.business_id:
        raise not_found("Line not found.")
    store.delete("repair_order_services", line_id)
    return {"ok": True}


@router.post("/{order_id}/parts", status_code=201)
def add_part(order_id: int, body: RepairPartIn,
             ctx: Ctx = Depends(require_any("repairs.update", "inventory.manage"))):
    """Workflow C.2 — verify, then in ONE transaction create usage + movement."""
    order = get_owned(ctx, "repair_orders", order_id, "Repair order")
    status = store.get("repair_statuses", order["status_id"])
    if (status or {}).get("code") in ("delivered", "cancelled"):
        raise bad_request("Cannot add parts to a delivered/cancelled order.")
    idem = body.idempotency_key
    product = get_owned(ctx, "products", body.product_id, "Product")
    if not product.get("is_active", True):
        raise bad_request("Product is inactive.")
    unit_price = body.unit_price if body.unit_price is not None \
        else Decimal(str(product.get("selling_price", 0)))

    def tx():
        # idempotency check inside the lock — no double consumption race
        if idem:
            existing = store.idem_get(ctx.business_id, "repair_part", idem)
            if existing:
                return existing
        movement = add_movement(ctx, body.product_id, -body.quantity,
                                "repair_consumption",
                                ref_type="repair_order", ref_id=order_id,
                                reason=f"Repair {order['order_number']}",
                                idempotency_key=idem)
        line = store.insert("repair_order_parts", {
            "business_id": ctx.business_id, "repair_order_id": order_id,
            "product_id": body.product_id, "quantity": body.quantity,
            "unit_price": str(unit_price),
            "line_total": str(Decimal(str(unit_price)) * body.quantity),
            "movement_id": movement["id"],
            "created_by": ctx.user_id, "created_at": utcnow()})
        if idem:
            store.idem_put(ctx.business_id, "repair_part", idem, line)
        return line
    line = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "repair.part_add", "repair_orders",
          order_id, {"product_id": body.product_id, "qty": body.quantity})
    return line


@router.delete("/{order_id}/parts/{line_id}")
def remove_part(order_id: int, line_id: int,
                ctx: Ctx = Depends(require_any("repairs.update",
                                             "inventory.manage"))):
    """Removing a part reverses its consumption movement."""
    line = store.get("repair_order_parts", line_id)
    if not line or line.get("repair_order_id") != order_id \
            or line.get("business_id") != ctx.business_id:
        raise not_found("Part line not found.")
    from app.services.inventory import reverse_movement
    def tx():
        if line.get("movement_id"):
            reverse_movement(ctx, line["movement_id"],
                             "Part removed from repair order")
        store.delete("repair_order_parts", line_id)
    store.transaction(tx)
    return {"ok": True}


@router.post("/{order_id}/deliver")
def deliver(order_id: int, body: DeliverIn,
            ctx: Ctx = Depends(require("repairs.deliver"))):
    """Delivery requires the completed state (SRS 13.6)."""
    order = get_owned(ctx, "repair_orders", order_id, "Repair order")
    status = store.get("repair_statuses", order["status_id"])
    if (status or {}).get("code") != "completed":
        raise unprocessable("Only a completed repair order can be delivered.")
    delivered = status_by_code(ctx.business_id, "delivered")
    if not delivered:
        raise bad_request("No 'delivered' status is configured for this "
                          "business.")
    order = change_status(ctx, order_id, delivered["id"],
                          body.note or f"Delivered to {body.delivered_to or 'customer'}")
    audit(ctx.user_id, ctx.business_id, "repair.deliver", "repair_orders",
          order_id)
    return enrich(ctx, order)


@router.post("/{order_id}/cancel")
def cancel(order_id: int, body: NoteIn,
           ctx: Ctx = Depends(require("repairs.change_status"))):
    """Controlled cancellation — consumed stock is returned via reversals."""
    order = get_owned(ctx, "repair_orders", order_id, "Repair order")
    status = store.get("repair_statuses", order["status_id"])
    if (status or {}).get("code") == "delivered":
        raise bad_request("A delivered order cannot be cancelled.")
    cancelled = status_by_code(ctx.business_id, "cancelled")
    if not cancelled:
        raise bad_request("No 'cancelled' status is configured for this "
                          "business.")
    from app.services.inventory import reverse_movement

    def tx():
        for line in store.find("repair_order_parts", repair_order_id=order_id):
            if line.get("movement_id"):
                # any failure aborts the whole cancel — stock is never left
                # half-returned (transaction rolls back)
                reverse_movement(ctx, line["movement_id"],
                                 f"Order cancelled: {body.note}")
        return change_status(ctx, order_id, cancelled["id"], body.note)
    order = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "repair.cancel", "repair_orders",
          order_id)
    return enrich(ctx, order)
