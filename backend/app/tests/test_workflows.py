"""End-to-end workflow tests: repair intake→delivery, stock, billing (SRS 28.2)."""
import pytest


def _customer(client, h, name="Cust", phone="0700"):
    r = client.post("/api/v1/customers", json={"name": name, "phone": phone},
                    headers=h)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _status_id(client, h, code):
    items = client.get("/api/v1/master-data/repair-statuses",
                       headers=h).json()["items"]
    return next(s["id"] for s in items if s["code"] == code)


def _order(client, h):
    r = client.post("/api/v1/repair-orders", json={
        "new_customer": {"name": "Walk In", "phone": "0799"},
        "new_device": {"customer_id": 0, "color": "black"},
        "reported_problem": "Screen broken"}, headers=h)
    assert r.status_code == 201, r.text
    return r.json()


def test_repair_lifecycle(client, ctx):
    h = ctx["h"]
    o = _order(client, h)
    assert o["order_number"].startswith("REP-")
    assert o["status"]["code"] == "received"

    # invalid jump: received -> completed is not allowed
    r = client.post(f"/api/v1/repair-orders/{o['id']}/status",
                    json={"status_id": _status_id(client, h, "completed")}, headers=h)
    assert r.status_code == 422

    for code in ("waiting_diagnosis", "diagnosing", "in_progress", "testing",
                 "completed"):
        r = client.post(f"/api/v1/repair-orders/{o['id']}/status",
                        json={"status_id": _status_id(client, h, code)},
                        headers=h)
        assert r.status_code == 200, (code, r.text)

    # delivery requires completed state (now ok)
    r = client.post(f"/api/v1/repair-orders/{o['id']}/deliver",
                    json={"delivered_to": "Walk In"}, headers=h)
    assert r.status_code == 200
    assert r.json()["status"]["code"] == "delivered"
    # immutable history: received→delivered chain preserved
    assert len(r.json()["history"]) == 7


def test_purchase_receive_idempotent_and_stock(client, ctx):
    h = ctx["h"]
    r = client.post("/api/v1/suppliers", json={"name": "Supp"}, headers=h)
    sid = r.json()["id"]
    r = client.post("/api/v1/products",
                    json={"name": "Screen A14", "sku": "SCR-A14",
                          "selling_price": 2500, "min_stock": 2}, headers=h)
    pid = r.json()["id"]
    r = client.post("/api/v1/purchases", json={
        "supplier_id": sid,
        "items": [{"product_id": pid, "quantity": 10, "unit_cost": 1500}]},
        headers=h)
    purchase = r.json()
    assert purchase["status"] == "draft"

    r = client.post(f"/api/v1/purchases/{purchase['id']}/receive",
                    json={"idempotency_key": "rcv-1"}, headers=h)
    assert r.json()["status"] == "received"
    # repeat receive must not double stock (SRS 16.3)
    r = client.post(f"/api/v1/purchases/{purchase['id']}/receive",
                    json={"idempotency_key": "rcv-1"}, headers=h)
    r = client.post(f"/api/v1/purchases/{purchase['id']}/receive",
                    json={}, headers=h)
    inv = client.get("/api/v1/inventory", headers=h).json()["items"]
    assert next(i for i in inv if i["product_id"] == pid)["stock"] == 10


def test_part_consumption_and_no_negative_stock(client, ctx):
    h = ctx["h"]
    r = client.post("/api/v1/products", json={"name": "Batt", "sku": "B1"},
                    headers=h)
    pid = r.json()["id"]
    client.post("/api/v1/inventory/adjustments",
                json={"product_id": pid, "quantity": 2,
                      "reason": "opening stock"}, headers=h)
    o = _order(client, h)
    # consume 2 of 2
    r = client.post(f"/api/v1/repair-orders/{o['id']}/parts",
                    json={"product_id": pid, "quantity": 2,
                          "idempotency_key": "c1"}, headers=h)
    assert r.status_code == 201, r.text
    # idempotent replay returns same result, no extra consumption
    r = client.post(f"/api/v1/repair-orders/{o['id']}/parts",
                    json={"product_id": pid, "quantity": 2,
                          "idempotency_key": "c1"}, headers=h)
    # now stock is 0 -> third consumption rejected
    r = client.post(f"/api/v1/repair-orders/{o['id']}/parts",
                    json={"product_id": pid, "quantity": 1}, headers=h)
    assert r.status_code == 422
    inv = client.get("/api/v1/inventory", headers=h).json()["items"]
    assert next(i for i in inv if i["product_id"] == pid)["stock"] == 0


def test_invoice_payment_overpayment_reversal(client, ctx):
    h = ctx["h"]
    cid = _customer(client, h)
    r = client.post("/api/v1/invoices", json={
        "customer_id": cid, "currency": "AFN",
        "items": [{"kind": "service", "description": "Screen repair",
                   "quantity": 1, "unit_price": 1000, "tax_percent": 10}]},
        headers=h)
    inv = r.json()
    assert inv["grand_total"] == "1100.00"
    # draft: payment rejected
    r = client.post("/api/v1/payments",
                    json={"invoice_id": inv["id"], "amount": 500,
                          "currency": "AFN"}, headers=h)
    assert r.status_code == 400
    client.post(f"/api/v1/invoices/{inv['id']}/issue", headers=h)
    # partial payment
    r = client.post("/api/v1/payments",
                    json={"invoice_id": inv["id"], "amount": 400,
                          "currency": "AFN"}, headers=h)
    assert r.status_code == 201
    pay_id = r.json()["id"]
    # overpayment rejected (SRS 18)
    r = client.post("/api/v1/payments",
                    json={"invoice_id": inv["id"], "amount": 800,
                          "currency": "AFN"}, headers=h)
    assert r.status_code == 422
    # wrong currency rejected
    r = client.post("/api/v1/payments",
                    json={"invoice_id": inv["id"], "amount": 10,
                          "currency": "USD"}, headers=h)
    assert r.status_code == 422
    # reverse the payment -> balance restored
    r = client.post(f"/api/v1/payments/{pay_id}/reverse",
                    json={"reason": "mistake"}, headers=h)
    assert r.status_code == 200
    inv2 = client.get(f"/api/v1/invoices/{inv['id']}", headers=h).json()
    assert inv2["balance_due"] == "1100.00"


def test_custom_fields_validation(client, ctx):
    h = ctx["h"]
    r = client.post("/api/v1/custom-fields", json={
        "entity_type": "customer", "field_key": "vip_level",
        "label": "VIP Level", "field_type": "select",
        "options": [{"label": "Gold"}, {"label": "Silver"}]}, headers=h)
    assert r.status_code == 201, r.text
    fid = r.json()["id"]
    gold = r.json()["options"][0]["id"]
    # valid value accepted
    r = client.post("/api/v1/customers",
                    json={"name": "VIP", "phone": "100",
                          "custom_fields": {"vip_level": gold}}, headers=h)
    assert r.status_code == 201
    assert r.json()["custom_fields"]["vip_level"]["value"] == gold
    # invalid option rejected
    r = client.post("/api/v1/customers",
                    json={"name": "Bad", "phone": "200",
                          "custom_fields": {"vip_level": 9999}}, headers=h)
    assert r.status_code == 422
    # field with values cannot be deleted, only deactivated (SRS 20.4)
    r = client.delete(f"/api/v1/custom-fields/{fid}", headers=h)
    assert r.status_code == 409
    r = client.post(f"/api/v1/custom-fields/{fid}/deactivate", headers=h)
    assert r.status_code == 200


def test_dashboard_scoped(client, two_businesses):
    ha, hb = two_businesses["ha"], two_businesses["hb"]
    client.post("/api/v1/customers", json={"name": "A", "phone": "100"},
                headers=ha)
    da = client.get("/api/v1/reports/dashboard", headers=ha).json()
    db = client.get("/api/v1/reports/dashboard", headers=hb).json()
    assert da["totals"]["customers"] == 1
    assert db["totals"]["customers"] == 0


def test_device_secret_rejected(client, ctx):
    cid = _customer(client, ctx["h"])
    r = client.post("/api/v1/devices", json={
        "customer_id": cid, "notes": "pin: 1234"}, headers=ctx["h"])
    assert r.status_code == 422
