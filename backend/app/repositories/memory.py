"""In-memory mock repository backing store.

SRS 4.2: until the project owner approves the MySQL schema, the application
runs against mock repositories that implement the same interfaces the real
MySQL repositories will use. Mock data must never be represented as
production data — every response is real runtime state, but nothing persists
across restarts.

The store emulates the behaviours the SQL layer must guarantee:
  * per-business auto-increment ids
  * unique constraint enforcement helpers
  * an idempotency-key registry (unique per business + scope)
  * atomic multi-write "transactions" via a process-wide lock
"""
from __future__ import annotations

import threading
from copy import deepcopy
from datetime import datetime, timezone
from typing import Any, Callable


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


class Store:
    """Naive table store: table -> {id: row}. Rows are plain dicts."""

    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.tables: dict[str, dict[int, dict[str, Any]]] = {}
        self.counters: dict[str, int] = {}
        # idempotency: (business_id, scope, key) -> response payload marker
        self.idempotency: dict[tuple, Any] = {}
        self.reset()

    def reset(self) -> None:
        with self.lock:
            self.tables = {}
            self.counters = {}
            self.idempotency = {}

    # ------------------------------------------------------------------ ids
    def next_id(self, table: str) -> int:
        with self.lock:
            self.counters[table] = self.counters.get(table, 0) + 1
            return self.counters[table]

    def sequence(self, name: str) -> int:
        """Separate named sequence (repair/invoice/purchase numbering)."""
        return self.next_id(f"seq:{name}")

    # ------------------------------------------------------------------ CRUD
    def table(self, name: str) -> dict[int, dict[str, Any]]:
        return self.tables.setdefault(name, {})

    def insert(self, table: str, row: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            row = deepcopy(row)
            row.setdefault("id", self.next_id(table))
            self.table(table)[row["id"]] = row
            return deepcopy(row)

    def get(self, table: str, row_id: int) -> dict[str, Any] | None:
        row = self.table(table).get(row_id)
        return deepcopy(row) if row else None

    def update(self, table: str, row_id: int, patch: dict[str, Any]) -> dict[str, Any] | None:
        with self.lock:
            row = self.table(table).get(row_id)
            if row is None:
                return None
            row.update(deepcopy(patch))
            return deepcopy(row)

    def delete(self, table: str, row_id: int) -> bool:
        with self.lock:
            return self.table(table).pop(row_id, None) is not None

    def all(self, table: str) -> list[dict[str, Any]]:
        return [deepcopy(r) for r in self.table(table).values()]

    def find(self, table: str, **filters) -> list[dict[str, Any]]:
        """Return rows where row[k] == v for every filter. None = no filter."""
        rows = []
        for r in self.table(table).values():
            if all(r.get(k) == v for k, v in filters.items()):
                rows.append(deepcopy(r))
        return rows

    def find_one(self, table: str, **filters) -> dict[str, Any] | None:
        rows = self.find(table, **filters)
        return rows[0] if rows else None

    def exists_unique(self, table: str, business_id: int, field: str,
                      value: Any, exclude_id: int | None = None,
                      extra: dict | None = None) -> bool:
        """Tenant-scoped uniqueness check (emulates composite unique key)."""
        for r in self.table(table).values():
            if r.get("business_id") != business_id:
                continue
            if exclude_id is not None and r.get("id") == exclude_id:
                continue
            if r.get(field) != value:
                continue
            if extra and any(r.get(k) != v for k, v in extra.items()):
                continue
            return True
        return False

    # ----------------------------------------------------------- idempotency
    def idem_get(self, business_id: int, scope: str, key: str):
        return self.idempotency.get((business_id, scope, key))

    def idem_put(self, business_id: int, scope: str, key: str, value) -> None:
        self.idempotency[(business_id, scope, key)] = value

    # ----------------------------------------------------------- transaction
    def transaction(self, fn: Callable[[], Any]) -> Any:
        """Serialize a multi-step mutation and roll back on failure.
        Real MySQL repo maps this onto START TRANSACTION / COMMIT / ROLLBACK
        with row locking; the mock snapshots state and restores it if the
        callable raises, so partial writes can never persist."""
        with self.lock:
            snapshot = (deepcopy(self.tables), dict(self.counters),
                        dict(self.idempotency))
            try:
                result = fn()
            except Exception:
                self.tables, self.counters, self.idempotency = snapshot
                raise
            return result


store = Store()
