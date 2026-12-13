"""Dynamic custom field definitions (SRS 20)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import bad_request, conflict, not_found, unprocessable
from app.dependencies.auth import Ctx, require, require_business
from app.repositories.memory import store, utcnow
from app.schemas.customfields import (CustomFieldIn, CustomFieldUpdateIn,
                                      FieldOptionIn)
from app.services.customfields import (active_definitions, field_has_values,
                                       get_values)

router = APIRouter(prefix="/custom-fields", tags=["custom-fields"])


def _view(f: dict) -> dict:
    f = dict(f)
    f["options"] = sorted(store.find("custom_field_options", field_id=f["id"]),
                          key=lambda o: o.get("sort_order", 0))
    return f


@router.get("")
def list_fields(entity_type: str | None = None,
                ctx: Ctx = Depends(require_business)):
    rows = store.find("custom_field_definitions", business_id=ctx.business_id)
    if entity_type:
        rows = [r for r in rows if r["entity_type"] == entity_type]
    return {"items": [_view(r) for r in
                      sorted(rows, key=lambda r: (r["entity_type"],
                                                  r.get("sort_order", 0)))]}


@router.get("/for-entity/{entity_type}")
def for_entity(entity_type: str, entity_id: int | None = None,
               ctx: Ctx = Depends(require_business)):
    """Active definitions the frontend renders; optional current values."""
    if entity_type not in ("customer", "device", "repair_order", "product"):
        raise bad_request("Unsupported entity type.")
    out = {"definitions": active_definitions(ctx.business_id, entity_type)}
    if entity_id:
        out["values"] = get_values(ctx.business_id, entity_type, entity_id)
    return out


@router.post("", status_code=201)
def create_field(body: CustomFieldIn,
                 ctx: Ctx = Depends(require("custom_fields.manage"))):
    if body.field_type == "select" and not body.options:
        raise unprocessable("Select fields require at least one option.",
                            [{"field": "options",
                              "message": "At least one option is required."}])
    if store.find_one("custom_field_definitions",
                      business_id=ctx.business_id,
                      entity_type=body.entity_type,
                      field_key=body.field_key):
        raise conflict("A field with this key already exists for this entity.")
    f = store.insert("custom_field_definitions", {
        **body.model_dump(exclude={"options"}),
        "business_id": ctx.business_id, "is_active": True,
        "created_at": utcnow()})
    for o in body.options:
        store.insert("custom_field_options", {
            "business_id": ctx.business_id, "field_id": f["id"],
            "label": o.label, "sort_order": o.sort_order, "is_active": True})
    audit(ctx.user_id, ctx.business_id, "custom_field.create",
          "custom_field_definitions", f["id"], {"key": body.field_key})
    return _view(f)


@router.put("/{fid}")
def update_field(fid: int, body: CustomFieldUpdateIn,
                 ctx: Ctx = Depends(require("custom_fields.manage"))):
    f = store.get("custom_field_definitions", fid)
    if not f or f.get("business_id") != ctx.business_id:
        raise not_found("Field not found.")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    # Type change blocked when data exists — controlled conversion only (20.4)
    if "field_type" in patch and patch["field_type"] != f["field_type"]:
        if field_has_values(ctx.business_id, fid):
            raise conflict("Cannot change the type of a field that already "
                           "contains data. Deactivate and create a new field.")
    f = store.update("custom_field_definitions", fid, patch)
    audit(ctx.user_id, ctx.business_id, "custom_field.update",
          "custom_field_definitions", fid, patch)
    return _view(f)


@router.post("/{fid}/options", status_code=201)
def add_option(fid: int, body: FieldOptionIn,
               ctx: Ctx = Depends(require("custom_fields.manage"))):
    f = store.get("custom_field_definitions", fid)
    if not f or f.get("business_id") != ctx.business_id:
        raise not_found("Field not found.")
    if f["field_type"] != "select":
        raise bad_request("Only select fields have options.")
    o = store.insert("custom_field_options", {
        "business_id": ctx.business_id, "field_id": fid, "label": body.label,
        "sort_order": body.sort_order, "is_active": True})
    return o


@router.post("/{fid}/options/{oid}/deactivate")
def deactivate_option(fid: int, oid: int,
                      ctx: Ctx = Depends(require("custom_fields.manage"))):
    o = store.get("custom_field_options", oid)
    if not o or o.get("field_id") != fid or o.get("business_id") != ctx.business_id:
        raise not_found("Option not found.")
    return store.update("custom_field_options", oid, {"is_active": False})


@router.post("/{fid}/deactivate")
def deactivate_field(fid: int,
                     ctx: Ctx = Depends(require("custom_fields.manage"))):
    f = store.get("custom_field_definitions", fid)
    if not f or f.get("business_id") != ctx.business_id:
        raise not_found("Field not found.")
    f = store.update("custom_field_definitions", fid, {"is_active": False})
    audit(ctx.user_id, ctx.business_id, "custom_field.deactivate",
          "custom_field_definitions", fid)
    return f


@router.delete("/{fid}")
def delete_field(fid: int,
                 ctx: Ctx = Depends(require("custom_fields.manage"))):
    """Definitions with stored values can never be deleted (SRS 20.4)."""
    f = store.get("custom_field_definitions", fid)
    if not f or f.get("business_id") != ctx.business_id:
        raise not_found("Field not found.")
    if field_has_values(ctx.business_id, fid):
        raise conflict("This field has stored values and cannot be deleted. "
                       "Deactivate it instead.")
    for o in store.find("custom_field_options", field_id=fid):
        store.delete("custom_field_options", o["id"])
    store.delete("custom_field_definitions", fid)
    return {"ok": True}
