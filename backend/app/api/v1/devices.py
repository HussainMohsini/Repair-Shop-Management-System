"""Device management (SRS 12). Never stores PINs/passwords/secrets (SRS 25.2)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.audit import audit
from app.core.errors import bad_request, conflict, unprocessable
from app.dependencies.auth import Ctx, require
from app.repositories.memory import store, utcnow
from app.schemas.common import ListParams, paginate, search_filter
from app.schemas.crm import DeviceIn, DeviceUpdateIn
from app.services.customfields import attach_values, validate_and_store
from app.services.helpers import get_owned, get_settings, list_owned

router = APIRouter(prefix="/devices", tags=["devices"])

FORBIDDEN_NOTE_PATTERNS = ("pin:", "password:", "passcode:", "unlock:")


def _guard_secrets(fields: dict) -> None:
    """SRS 25.2: device unlock secrets must never be stored."""
    for k, v in fields.items():
        if isinstance(v, str) and any(p in v.lower()
                                      for p in FORBIDDEN_NOTE_PATTERNS):
            raise unprocessable(
                "Device unlock PINs, passwords or credentials must not be "
                "stored in the system.",
                [{"field": k, "message": "Do not record device secrets."}])


def _validate_links(ctx: Ctx, data: dict,
                    exclude_id: int | None = None) -> None:
    if data.get("customer_id") is not None:
        get_owned(ctx, "customers", data["customer_id"], "Customer")
    for f, table in (("category_id", "device_categories"),
                     ("brand_id", "device_brands")):
        if data.get(f) is not None:
            get_owned(ctx, table, data[f], "Master data option")
    if data.get("model_id") is not None:
        model = get_owned(ctx, "device_models", data["model_id"], "Device model")
        # backend brand/model compatibility validation (SRS 12.2)
        if data.get("brand_id") and model.get("parent_id") != data["brand_id"]:
            raise unprocessable("Selected model does not belong to the "
                                "selected brand.",
                                [{"field": "model_id",
                                  "message": "Model does not match brand."}])
        data["brand_id"] = model.get("parent_id") or data.get("brand_id")
    settings = get_settings(ctx.business_id)
    for field, flag in (("serial_number", "enforce_unique_serial"),
                        ("imei", "enforce_unique_imei")):
        val = data.get(field)
        if val and settings.get(flag):
            if store.exists_unique("devices", ctx.business_id, field, val,
                                   exclude_id=exclude_id):
                raise conflict(f"A device with this {field} already exists.")


def _view(ctx: Ctx, d: dict) -> dict:
    out = dict(d)
    for key, table in (("category", "device_categories"),
                       ("brand", "device_brands"),
                       ("model", "device_models")):
        row = store.get(table, d.get(f"{key}_id") or -1)
        out[key] = row
    cust = store.get("customers", d["customer_id"])
    out["customer"] = {"id": cust["id"], "name": cust["name"]} if cust else None
    out["repair_orders"] = store.find("repair_orders", device_id=d["id"])
    out["attachments"] = store.find("file_attachments",
                                    business_id=ctx.business_id,
                                    entity_type="device", entity_id=d["id"])
    return attach_values(out, ctx.business_id, "device")


@router.get("")
def list_devices(params: ListParams = Depends(), customer_id: int | None = None,
                 ctx: Ctx = Depends(require("devices.view"))):
    rows = list_owned(ctx, "devices")
    if customer_id:
        rows = [r for r in rows if r["customer_id"] == customer_id]
    rows = search_filter(rows, params.search,
                         ["serial_number", "imei", "color", "description"])
    page = paginate(rows, params.page, params.page_size,
                    params.sort_by, params.sort_order, {"id", "created_at"})
    page["items"] = [_view(ctx, d) for d in page["items"]]
    return page


@router.post("", status_code=201)
def create_device(body: DeviceIn, ctx: Ctx = Depends(require("devices.create"))):
    data = body.model_dump(exclude={"custom_fields"})
    _guard_secrets(data)
    _validate_links(ctx, data)

    def tx():
        d = store.insert("devices", {
            **data, "business_id": ctx.business_id, "is_archived": False,
            "created_at": utcnow(), "created_by": ctx.user_id})
        if body.custom_fields:
            validate_and_store(ctx.business_id, "device", d["id"],
                               body.custom_fields)
        return d
    d = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "device.create", "devices", d["id"])
    return _view(ctx, d)


@router.get("/{device_id}")
def get_device(device_id: int, ctx: Ctx = Depends(require("devices.view"))):
    return _view(ctx, get_owned(ctx, "devices", device_id, "Device"))


@router.put("/{device_id}")
def update_device(device_id: int, body: DeviceUpdateIn,
                  ctx: Ctx = Depends(require("devices.update"))):
    d = get_owned(ctx, "devices", device_id, "Device")
    data = {k: v for k, v in body.model_dump().items()
            if v is not None and k != "custom_fields"}
    _guard_secrets(data)
    merged = {**d, **data}
    _validate_links(ctx, merged, exclude_id=device_id)
    # keep the model→brand fix-up from the merged view
    if merged.get("brand_id") != d.get("brand_id"):
        data["brand_id"] = merged["brand_id"]

    def tx():
        out = store.update("devices", device_id, data)
        if body.custom_fields is not None:
            validate_and_store(ctx.business_id, "device", device_id,
                               body.custom_fields)
        return out
    d = store.transaction(tx)
    audit(ctx.user_id, ctx.business_id, "device.update", "devices", device_id)
    return _view(ctx, d)


@router.post("/{device_id}/archive")
def archive_device(device_id: int,
                   ctx: Ctx = Depends(require("devices.archive"))):
    get_owned(ctx, "devices", device_id, "Device")
    d = store.update("devices", device_id, {"is_archived": True})
    audit(ctx.user_id, ctx.business_id, "device.archive", "devices", device_id)
    return d
