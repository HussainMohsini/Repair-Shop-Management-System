"""Shared tenant-scoped helpers."""
from __future__ import annotations

from app.core.errors import not_found
from app.dependencies.auth import Ctx
from app.repositories.memory import store, utcnow


def get_owned(ctx: Ctx, table: str, row_id: int, label: str = "Resource") -> dict:
    """Fetch a row and hard-check tenant ownership (SRS 5.1)."""
    row = store.get(table, row_id)
    if not row or row.get("business_id") != ctx.business_id:
        raise not_found(f"{label} not found.")
    return row


def list_owned(ctx: Ctx, table: str, include_archived: bool = False) -> list[dict]:
    rows = store.find(table, business_id=ctx.business_id)
    if not include_archived:
        rows = [r for r in rows if not r.get("is_archived")]
    return rows


def doc_number(ctx: Ctx, kind: str, settings: dict | None = None) -> str:
    """Backend-generated, tenant-unique document number (SRS 13.2/16.2/17.1).

    Safe under concurrency because the sequence is consumed inside the store
    lock. Format e.g. REP-2026-000001 — configurable prefix per business.
    """
    settings = settings or get_settings(ctx.business_id)
    prefix_key = f"{kind}_number_prefix"
    prefix = (settings.get(prefix_key) or kind.upper())[:10]
    year = utcnow()[:4]
    seq = store.sequence(f"{ctx.business_id}:{kind}:{year}")
    return f"{prefix}-{year}-{seq:06d}"


DEFAULT_SETTINGS = {
    "repair_number_prefix": "REP",
    "invoice_number_prefix": "INV",
    "purchase_number_prefix": "PUR",
    "default_tax_percent": 0,
    "default_discount_percent": 0,
    "enable_estimates": True,
    "allow_negative_stock": False,
    "enforce_unique_serial": False,
    "enforce_unique_imei": False,
    "enabled_currencies": ["AFN", "USD"],
    "notification_prefs": {},
}


def get_settings(business_id: int) -> dict:
    row = store.find_one("business_settings", business_id=business_id)
    merged = dict(DEFAULT_SETTINGS)
    if row:
        merged.update(row.get("settings") or {})
    return merged


def save_settings(business_id: int, patch: dict) -> dict:
    row = store.find_one("business_settings", business_id=business_id)
    if row:
        s = dict(row.get("settings") or {})
        s.update({k: v for k, v in patch.items() if v is not None})
        store.update("business_settings", row["id"], {"settings": s})
    else:
        s = dict(DEFAULT_SETTINGS)
        s.update({k: v for k, v in patch.items() if v is not None})
        store.insert("business_settings",
                     {"business_id": business_id, "settings": s})
    return get_settings(business_id)
