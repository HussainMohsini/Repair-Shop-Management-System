"""Dynamic custom fields (SRS 20).

Definitions + options are business-managed. Values are validated on the
backend against the definition: type, required, min/max/length, and select
options must belong to the correct field definition in the same business.
"""
from __future__ import annotations

import math
import re
from datetime import date

from app.core.errors import unprocessable
from app.repositories.memory import store

ENTITY_TABLES = {
    "customer": "customers",
    "device": "devices",
    "repair_order": "repair_orders",
    "product": "products",
}


def active_definitions(business_id: int, entity_type: str) -> list[dict]:
    defs = [d for d in store.find("custom_field_definitions",
                                  business_id=business_id,
                                  entity_type=entity_type)
            if d.get("is_active", True)]
    for d in defs:
        d["options"] = [o for o in store.find("custom_field_options",
                                             field_id=d["id"])
                        if o.get("is_active", True)]
    return sorted(defs, key=lambda d: d.get("sort_order", 0))


def get_values(business_id: int, entity_type: str, entity_id: int) -> dict:
    out = {}
    for v in store.find("custom_field_values", business_id=business_id,
                        entity_type=entity_type, entity_id=entity_id):
        f = store.get("custom_field_definitions", v["field_id"])
        if f:
            out[f["field_key"]] = {"value": v["value"], "field_id": f["id"],
                                   "label": f["label"], "type": f["field_type"]}
    return out


def _err(details):
    raise unprocessable("One or more custom fields are invalid.", details)


def validate_and_store(business_id: int, entity_type: str, entity_id: int,
                       submitted: dict | None) -> None:
    """Validate submitted {field_key: value} and persist. Backend enforces the
    definition, option ownership and entity ownership (SRS 20.4/20.5)."""
    defs = {d["field_key"]: d
            for d in active_definitions(business_id, entity_type)}
    errors = []
    normalized: list[tuple[int, object]] = []

    for key, value in (submitted or {}).items():
        d = defs.get(key)
        if not d:
            errors.append({"field": f"custom_fields.{key}",
                           "message": "Unknown or inactive custom field."})
            continue
        if value is None or value == "":
            if d["required"]:
                errors.append({"field": f"custom_fields.{key}",
                               "message": "This field is required."})
            continue
        ft = d["field_type"]
        val_cfg = d.get("validation") or {}
        if ft in ("text", "textarea"):
            if not isinstance(value, str):
                errors.append({"field": f"custom_fields.{key}",
                               "message": "Must be text."})
                continue
            max_len = val_cfg.get("max_length", 2000 if ft == "textarea" else 500)
            if len(value) > max_len:
                errors.append({"field": f"custom_fields.{key}",
                               "message": f"Maximum length is {max_len}."})
            pattern = val_cfg.get("pattern")
            if pattern and not re.match(pattern, value):
                errors.append({"field": f"custom_fields.{key}",
                               "message": "Invalid format."})
        elif ft == "number":
            try:
                n = float(value)
            except (TypeError, ValueError):
                errors.append({"field": f"custom_fields.{key}",
                               "message": "Must be a number."})
                continue
            if not math.isfinite(n):
                errors.append({"field": f"custom_fields.{key}",
                               "message": "Must be a finite number."})
                continue
            if "min" in val_cfg and n < val_cfg["min"]:
                errors.append({"field": f"custom_fields.{key}",
                               "message": f"Minimum is {val_cfg['min']}."})
            if "max" in val_cfg and n > val_cfg["max"]:
                errors.append({"field": f"custom_fields.{key}",
                               "message": f"Maximum is {val_cfg['max']}."})
            value = n
        elif ft == "date":
            try:
                date.fromisoformat(str(value)[:10])
            except ValueError:
                errors.append({"field": f"custom_fields.{key}",
                               "message": "Must be a date (YYYY-MM-DD)."})
                continue
        elif ft == "boolean":
            if not isinstance(value, bool):
                errors.append({"field": f"custom_fields.{key}",
                               "message": "Must be true or false."})
                continue
        elif ft == "select":
            opts = {o["id"] for o in store.find("custom_field_options",
                                                field_id=d["id"],
                                                is_active=True)}
            try:
                oid = int(value)
            except (TypeError, ValueError):
                oid = -1
            if oid not in opts:
                errors.append({"field": f"custom_fields.{key}",
                               "message": "Invalid option for this field."})
                continue
            value = oid
        normalized.append((d["id"], value))

    # required fields missing entirely
    for d in defs.values():
        if d["required"] and (not submitted or d["field_key"] not in submitted):
            existing = store.find_one("custom_field_values",
                                      business_id=business_id,
                                      entity_type=entity_type,
                                      entity_id=entity_id, field_id=d["id"])
            if not existing:
                errors.append({"field": f"custom_fields.{d['field_key']}",
                               "message": "This field is required."})
    if errors:
        _err(errors)
    # All-or-nothing: nothing is persisted unless every field is valid.
    for field_id, value in normalized:
        _upsert_value(business_id, entity_type, entity_id, field_id, value)


def _upsert_value(business_id: int, entity_type: str, entity_id: int,
                  field_id: int, value) -> None:
    row = store.find_one("custom_field_values", business_id=business_id,
                         entity_type=entity_type, entity_id=entity_id,
                         field_id=field_id)
    if row:
        store.update("custom_field_values", row["id"], {"value": value})
    else:
        store.insert("custom_field_values", {
            "business_id": business_id, "entity_type": entity_type,
            "entity_id": entity_id, "field_id": field_id, "value": value})


def field_has_values(business_id: int, field_id: int) -> bool:
    return bool(store.find("custom_field_values", business_id=business_id,
                           field_id=field_id))


def attach_values(row: dict, business_id: int, entity_type: str) -> dict:
    row["custom_fields"] = get_values(business_id, entity_type, row["id"])
    return row
