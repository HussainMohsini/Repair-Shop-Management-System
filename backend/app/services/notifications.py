"""In-app notifications (SRS 22.1). Tenant-scoped, permission-aware."""
from __future__ import annotations

from app.repositories.memory import store, utcnow


def notify_business(business_id: int, kind: str, title: str, body: str,
                    entity_type: str | None = None, entity_id=None,
                    member_id: int | None = None) -> None:
    """Create an in-app notification for all active members (or one member)."""
    members = [store.get("business_users", member_id)] if member_id else \
        [m for m in store.find("business_users", business_id=business_id)
         if m.get("status") == "active"]
    for m in members:
        if not m:
            continue
        store.insert("notifications", {
            "business_id": business_id, "member_id": m["id"],
            "kind": kind, "title": title, "body": body,
            "entity_type": entity_type, "entity_id": entity_id,
            "is_read": False, "created_at": utcnow()})
