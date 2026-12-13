"""Repair Shop Management System — FastAPI entrypoint.

Architecture per SRS 4: versioned REST API under /api/v1, backend is the
authority for permissions/calculations, repository layer is mock (memory)
until the owner approves the MySQL schema (SRS 4.2).
"""
from __future__ import annotations

import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import register_error_handlers
from app.api.v1 import (auth, businesses, catalog, custom_fields, customers,
                        devices, finance, master_data, members, misc,
                        purchases, repairs, reports, suppliers)


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, version="1.0.0",
                  docs_url="/api/docs", openapi_url="/api/openapi.json")

    @app.middleware("http")
    async def request_id_middleware(request: Request, call_next):
        # Correlation/request id on every request (SRS 4.3, 23.4).
        request.state.request_id = request.headers.get(
            "X-Request-Id", uuid.uuid4().hex[:16])
        response = await call_next(request)
        response.headers["X-Request-Id"] = request.state.request_id
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list(),  # approved origins only
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*", "X-Business-Id", "X-Request-Id"],
    )

    register_error_handlers(app)

    p = settings.api_prefix
    for r in (auth.router, businesses.router, members.router,
              master_data.router, customers.router, devices.router,
              repairs.router, catalog.services_router, catalog.products_router,
              suppliers.router, purchases.purchases_router,
              purchases.inventory_router, finance.invoices_router,
              finance.payments_router, finance.expenses_router,
              custom_fields.router, reports.router,
              misc.notifications_router, misc.audit_router, misc.files_router):
        app.include_router(r, prefix=p)

    @app.get("/api/health", tags=["meta"])
    def health():
        # Health without secrets or internals (SRS 4.3).
        return {"status": "ok", "environment": settings.environment,
                "repository": settings.repository_backend,
                "mock_data": settings.repository_backend == "memory"}

    return app


app = create_app()
