import pytest
from fastapi.testclient import TestClient

from app.core import ratelimit
from app.main import create_app
from app.repositories.memory import store


@pytest.fixture(autouse=True)
def fresh_store():
    store.reset()
    ratelimit.reset()
    yield


@pytest.fixture
def client():
    return TestClient(create_app())


def register(client, email="owner@a.com", name="Owner"):
    r = client.post("/api/v1/auth/register",
                    json={"email": email, "password": "password123",
                          "full_name": name})
    assert r.status_code == 201, r.text
    return r.json()["access_token"]


def make_business(client, token, name="Shop A"):
    r = client.post("/api/v1/businesses", json={"name": name},
                    headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 201, r.text
    return r.json()["id"]


@pytest.fixture
def ctx(client):
    """Owner token + business A context."""
    tok = register(client)
    bid = make_business(client, tok)
    return {"token": tok, "bid": bid,
            "h": {"Authorization": f"Bearer {tok}", "X-Business-Id": str(bid)}}


@pytest.fixture
def two_businesses(client):
    ta = register(client, "a@a.com")
    tb = register(client, "b@b.com")
    ba = make_business(client, ta, "Biz A")
    bb = make_business(client, tb, "Biz B")
    return {
        "ha": {"Authorization": f"Bearer {ta}", "X-Business-Id": str(ba)},
        "hb": {"Authorization": f"Bearer {tb}", "X-Business-Id": str(bb)},
        "ba": ba, "bb": bb,
    }
