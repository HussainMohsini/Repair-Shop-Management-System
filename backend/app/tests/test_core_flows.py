"""Workflow + tenant isolation + permission tests (SRS 28)."""
from .conftest import make_business, register


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_register_login_me(client):
    tok = register(client)
    r = client.get("/api/v1/auth/me",
                   headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 200
    assert r.json()["user"]["email"] == "owner@a.com"


def test_login_wrong_password(client):
    register(client)
    r = client.post("/api/v1/auth/login",
                    json={"email": "owner@a.com", "password": "wrong"})
    assert r.status_code == 401


def test_password_reset_flow(client):
    register(client)
    r = client.post("/api/v1/auth/forgot-password",
                    json={"email": "owner@a.com"})
    token = r.json()["reset_token_dev_only"]
    r = client.post("/api/v1/auth/reset-password",
                    json={"token": token, "new_password": "newpass123"})
    assert r.status_code == 200
    # old token cannot be reused (single-use)
    r = client.post("/api/v1/auth/reset-password",
                    json={"token": token, "new_password": "another123"})
    assert r.status_code == 400
    r = client.post("/api/v1/auth/login",
                    json={"email": "owner@a.com", "password": "newpass123"})
    assert r.status_code == 200


def test_business_created_with_owner_role(ctx):
    r = client_get(ctx, "/api/v1/businesses/current")
    assert "settings.manage" in r.json()["permissions"]
    assert r.json()["member"]["is_owner"]


def test_cross_tenant_isolation(client, two_businesses):
    ha, hb = two_businesses["ha"], two_businesses["hb"]
    r = client.post("/api/v1/customers",
                    json={"name": "SecretA", "phone": "1110"}, headers=ha)
    cid = r.json()["id"]
    # B cannot read A's customer by id
    assert client.get(f"/api/v1/customers/{cid}", headers=hb).status_code == 404
    # B cannot see it in lists either
    r = client.get("/api/v1/customers", headers=hb)
    assert r.json()["total"] == 0
    # A's token with B's business id header -> no membership -> 403
    r = client.get("/api/v1/customers",
                   headers={"Authorization": ha["Authorization"],
                            "X-Business-Id": str(two_businesses["bb"])})
    assert r.status_code == 403


def test_removed_member_loses_access(client, ctx):
    h = ctx["h"]
    # create second user + invite as member
    t2 = register(client, "tech@t.com", "Tech")
    members = client.get("/api/v1/businesses/current/members", headers=h)
    r = client.post("/api/v1/businesses/current/members",
                    json={"email": "tech@t.com", "role_ids": []}, headers=h)
    assert r.status_code == 201
    mid = r.json()["id"]
    h2 = {"Authorization": f"Bearer {t2}", "X-Business-Id": str(ctx["bid"])}
    assert client.get("/api/v1/customers", headers=h2).status_code == 403  # no perms yet
    # grant receptionist role
    roles = client.get("/api/v1/roles", headers=h).json()["items"]
    rec = next(r for r in roles if r["name"] == "Receptionist")
    client.put(f"/api/v1/businesses/current/members/{mid}",
               json={"role_ids": [rec["id"]]}, headers=h)
    assert client.get("/api/v1/customers", headers=h2).status_code == 200
    # revoke membership -> immediately loses access (SRS 5.4)
    client.post(f"/api/v1/businesses/current/members/{mid}/deactivate",
                headers=h)
    assert client.get("/api/v1/customers", headers=h2).status_code == 403


def test_last_owner_cannot_be_removed(client, ctx):
    members = client.get("/api/v1/businesses/current/members",
                         headers=ctx["h"]).json()["items"]
    owner = members[0]
    r = client.post(
        f"/api/v1/businesses/current/members/{owner['id']}/deactivate",
        headers=ctx["h"])
    assert r.status_code == 409


def client_get(ctx, path):
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app).get(path, headers=ctx["h"])
