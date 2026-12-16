"""Shared schema helpers: pagination, sorting allowlists (SRS 23.1/23.3)."""
from __future__ import annotations

from typing import Any

from fastapi import Query
from pydantic import BaseModel


class Page(BaseModel):
    items: list[Any]
    total: int
    page: int
    page_size: int


def paginate(rows: list[dict], page: int, page_size: int,
             sort_by: str | None, sort_order: str,
             allowed_sorts: set[str],
             numeric_sorts: set[str] | None = None) -> dict:
    # Only allow-listed sort fields; never arbitrary input (SRS 23.3).
    if sort_by and sort_by in allowed_sorts:
        numeric = numeric_sorts and sort_by in numeric_sorts
        if numeric:
            from decimal import Decimal, InvalidOperation
            def key(r):
                v = r.get(sort_by)
                if v is None:
                    return (1, Decimal(0))
                try:
                    return (0, Decimal(str(v)))
                except InvalidOperation:
                    return (0, Decimal(0))
            rows = sorted(rows, key=key, reverse=(sort_order == "desc"))
        else:
            rows = sorted(
                rows, key=lambda r: (r.get(sort_by) is None, r.get(sort_by)),
                reverse=(sort_order == "desc"))
    total = len(rows)
    start = (page - 1) * page_size
    return {"items": rows[start:start + page_size], "total": total,
            "page": page, "page_size": page_size}


def search_filter(rows: list[dict], search: str | None, fields: list[str]) -> list[dict]:
    if not search:
        return rows
    q = search.lower()
    return [r for r in rows
            if any(q in str(r.get(f) or "").lower() for f in fields)]


def date_filter(rows: list[dict], field: str,
                date_from: str | None, date_to: str | None) -> list[dict]:
    if date_from:
        rows = [r for r in rows if str(r.get(field) or "")[:10] >= date_from[:10]]
    if date_to:
        rows = [r for r in rows if str(r.get(field) or "")[:10] <= date_to[:10]]
    return rows


class ListParams:
    """Reusable query params for list endpoints."""
    def __init__(self,
                 page: int = Query(1, ge=1),
                 page_size: int = Query(20, ge=1, le=200),
                 search: str | None = None,
                 sort_by: str | None = None,
                 sort_order: str = Query("asc", pattern="^(asc|desc)$"),
                 date_from: str | None = None,
                 date_to: str | None = None,
                 status: str | None = None):
        self.page, self.page_size = page, page_size
        self.search = search
        self.sort_by, self.sort_order = sort_by, sort_order
        self.date_from, self.date_to = date_from, date_to
        self.status = status
