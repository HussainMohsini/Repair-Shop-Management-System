"""MySQL repository — stub pending owner schema approval.

SRS 4.1/4.2 + 24.1: the real MySQL schema is manually designed and approved by
the project owner. No ORM and no automatic migrations may create tables. When
approved, this module will implement the `Repository` protocol from
interfaces.py using mysql-connector-python with parameterized SQL only.

The proposed DDL lives in database/design/schema.sql for owner review.
"""
from __future__ import annotations

from app.core.errors import ApiError


class MySQLRepository:
    def __init__(self, *args, **kwargs) -> None:
        raise ApiError(
            503, "DB_NOT_APPROVED",
            "The MySQL repository is not enabled. The database schema is "
            "pending owner approval; the application is running on the mock "
            "repository layer (see SRS 4.2). Proposed DDL: database/design/schema.sql")
