"""Notifications, audit logs and protected file attachments (SRS 22/25)."""
from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse

from app.core.config import settings
from app.core.errors import bad_request, forbidden, not_found, unprocessable
from app.dependencies.auth import Ctx, require, require_business
from app.repositories.memory import store, utcnow
from app.schemas.common import ListParams, date_filter, paginate
from app.services.helpers import get_owned

notifications_router = APIRouter(prefix="/notifications", tags=["notifications"])
audit_router = APIRouter(prefix="/audit-logs", tags=["audit"])
files_router = APIRouter(prefix="/files", tags=["files"])

MIME_BY_EXT = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
               ".webp": "image/webp", ".pdf": "application/pdf"}
MAGIC = {b"\x89PNG": ".png", b"\xff\xd8\xff": ".jpg", b"%PDF": ".pdf",
         b"RIFF": ".webp"}
ATTACHABLE = {"repair_order": "repair_orders", "device": "devices",
              "customer": "customers", "expense": "expenses"}
# entity-scoped permissions required to upload/download attachments
ATTACH_WRITE_PERM = {"repair_order": "repairs.update", "device": "devices.update",
                     "customer": "customers.update", "expense": "expenses.update"}
ATTACH_READ_PERM = {"repair_order": "repairs.view", "device": "devices.view",
                    "customer": "customers.view", "expense": "expenses.view"}


@notifications_router.get("")
def list_notifications(unread_only: bool = False,
                       ctx: Ctx = Depends(require_business)):
    rows = [n for n in store.find("notifications", business_id=ctx.business_id,
                                  member_id=ctx.member["id"])]
    if unread_only:
        rows = [n for n in rows if not n["is_read"]]
    rows.sort(key=lambda n: n["created_at"], reverse=True)
    return {"items": rows[:100],
            "unread_count": sum(1 for n in rows if not n["is_read"])}


@notifications_router.post("/{nid}/read")
def mark_read(nid: int, ctx: Ctx = Depends(require_business)):
    n = store.get("notifications", nid)
    if not n or n.get("business_id") != ctx.business_id \
            or n.get("member_id") != ctx.member["id"]:
        raise not_found("Notification not found.")
    return store.update("notifications", nid, {"is_read": True})


@notifications_router.post("/read-all")
def mark_all_read(ctx: Ctx = Depends(require_business)):
    for n in store.find("notifications", business_id=ctx.business_id,
                        member_id=ctx.member["id"], is_read=False):
        store.update("notifications", n["id"], {"is_read": True})
    return {"ok": True}


@audit_router.get("")
def list_audit(params: ListParams = Depends(), entity_type: str | None = None,
               action: str | None = None,
               ctx: Ctx = Depends(require("audit_logs.view"))):
    rows = store.find("audit_logs", business_id=ctx.business_id)
    if entity_type:
        rows = [r for r in rows if r["entity_type"] == entity_type]
    if action:
        rows = [r for r in rows if action in r["action"]]
    rows = date_filter(rows, "created_at", params.date_from, params.date_to)
    page = paginate(rows, params.page, params.page_size,
                    "created_at", "desc", {"id", "created_at"})
    for r in page["items"]:
        u = store.get("users", r.get("actor_user_id") or -1)
        r["actor_name"] = u["full_name"] if u else "system"
    return page


# ------------------------------------------------------------------ files
def _sniff_ext(head: bytes) -> str | None:
    for magic, ext in MAGIC.items():
        if head.startswith(magic):
            return ext
    return None


@files_router.post("/upload", status_code=201)
async def upload(entity_type: str = Form(...), entity_id: int = Form(...),
                 file: UploadFile = File(...),
                 ctx: Ctx = Depends(require_business)):
    if entity_type not in ATTACHABLE:
        raise bad_request(f"Cannot attach files to {entity_type}.")
    # entity-scoped permission — generic business membership is not enough
    if not ctx.has(ATTACH_WRITE_PERM[entity_type]):
        raise forbidden(f"Missing permission: "
                        f"{ATTACH_WRITE_PERM[entity_type]}")
    get_owned(ctx, ATTACHABLE[entity_type], entity_id, "Entity")

    data = await file.read()
    if len(data) > settings.upload_max_bytes:
        raise unprocessable("File exceeds the maximum allowed size.")
    ext = Path(file.filename or "").suffix.lower()
    if ext not in settings.allowed_upload_exts():
        raise unprocessable("File type is not allowed.")
    sniffed = _sniff_ext(data[:16])
    if sniffed is None:
        raise unprocessable("File content is not a supported image/PDF.")
    # the saved file always carries the sniffed type — a PDF renamed to .png
    # is never stored or served as an image (SRS 22.3)
    ext = sniffed

    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest_dir = Path(settings.upload_dir) / str(ctx.business_id)
    dest_dir.mkdir(parents=True, exist_ok=True)
    (dest_dir / safe_name).write_bytes(data)

    rec = store.insert("file_attachments", {
        "business_id": ctx.business_id, "entity_type": entity_type,
        "entity_id": entity_id, "stored_name": safe_name,
        "original_name": re.sub(r"[^\w.\- ]", "_", file.filename or "file")[:200],
        "mime_type": MIME_BY_EXT.get(ext, "application/octet-stream"),
        "size": len(data), "uploaded_by": ctx.user_id,
        "created_at": utcnow()})
    return {k: v for k, v in rec.items() if k != "stored_name"} | \
        {"download_url": f"/api/v1/files/{rec['id']}"}


@files_router.get("/{fid}")
def download(fid: int, ctx: Ctx = Depends(require_business)):
    """Authenticated file serving — no public guessable URLs (SRS 22.3)."""
    rec = store.get("file_attachments", fid)
    if not rec or rec.get("business_id") != ctx.business_id:
        raise not_found("File not found.")
    perm = ATTACH_READ_PERM.get(rec.get("entity_type"), "reports.view")
    if not ctx.has(perm):
        raise forbidden(f"Missing permission: {perm}")
    path = Path(settings.upload_dir) / str(ctx.business_id) / rec["stored_name"]
    if not path.exists():
        raise not_found("File content is missing.")
    return FileResponse(path, media_type=rec["mime_type"],
                        filename=rec["original_name"])
