"""MySQL connection management — prepared for post-approval use (SRS 24/30).

Uses mysql-connector-python with parameterized SQL only. Not active until the
owner approves the schema (RMS_REPOSITORY_BACKEND=mysql + approved DDL in
database/design/). The application account must be least-privilege — no
schema-administration rights in production (SRS 25).
"""
from __future__ import annotations

from contextlib import contextmanager

from app.core.config import settings


def get_connection():
    """Return a mysql-connector connection. Imported lazily so the mock
    repository does not require the driver to be installed."""
    import mysql.connector  # noqa: F401  (driver, used after approval)
    return mysql.connector.connect(
        host=settings.mysql_host, port=settings.mysql_port,
        user=settings.mysql_user, password=settings.mysql_password,
        database=settings.mysql_database, autocommit=False)


@contextmanager
def transaction():
    """Transaction boundary: commit on success, rollback on failure."""
    conn = get_connection()
    try:
        conn.start_transaction()
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
