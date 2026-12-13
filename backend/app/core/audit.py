"""Audit logging (SRS 25.1).

Records actor, business, action, entity, timestamp, request id and a safe
summary of changed fields. Never log secrets, tokens or passwords.
"""
from __future__ import annotations

from typing import Any

from app.repositories.memory import store, utcnow

SENSITIVE_KEYS = {"password", "password_hash", "token", "access_token",
                  "refresh_token", "pin", "secret"}


def audit(actor_id: int | None, business_id: int | None, action: str,
          entity_type: str, entity_id: Any, summary: dict | None = None,
          request_id: str | None = None) -> None:
    safe = {}
    for k, v in (summary or {}).items():
        if any(s in k.lower() for s in SENSITIVE_KEYS):
            continue
        safe[k] = v if not isinstance(v, (dict, list)) or len(str(v)) < 500 else "…"
    store.insert("audit_logs", {
        "actor_user_id": actor_id, "business_id": business_id,
        "action": action, "entity_type": entity_type, "entity_id": entity_id,
        "summary": safe, "request_id": request_id, "created_at": utcnow(),
    })
