"""Consistent API error format, per SRS section 23.4.

{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "...",
    "details": [{"field": "phone", "message": "..."}],
    "request_id": "..."
  }
}
"""
from __future__ import annotations

from typing import Any

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str,
                 details: list[dict[str, Any]] | None = None):
        self.status = status
        self.code = code
        self.message = message
        self.details = details or []


def err(status: int, code: str, message: str,
        details: list[dict[str, Any]] | None = None) -> ApiError:
    return ApiError(status, code, message, details)


def bad_request(message: str, details=None, code: str = "BAD_REQUEST") -> ApiError:
    return err(400, code, message, details)


def unauthorized(message: str = "Authentication required.") -> ApiError:
    return err(401, "UNAUTHENTICATED", message)


def forbidden(message: str = "You do not have permission to perform this action.") -> ApiError:
    return err(403, "FORBIDDEN", message)


def not_found(message: str = "Resource not found.") -> ApiError:
    return err(404, "NOT_FOUND", message)


def conflict(message: str, details=None) -> ApiError:
    return err(409, "CONFLICT", message, details)


def unprocessable(message: str, details=None) -> ApiError:
    return err(422, "VALIDATION_ERROR", message, details)


def too_many(message: str = "Too many requests. Please try again later.") -> ApiError:
    return err(429, "RATE_LIMITED", message)


def _body(code: str, message: str, details, request_id: str) -> dict:
    return {"error": {"code": code, "message": message,
                      "details": details or [], "request_id": request_id}}


def register_error_handlers(app) -> None:
    @app.exception_handler(ApiError)
    async def api_error_handler(request: Request, exc: ApiError):
        rid = getattr(request.state, "request_id", "")
        return JSONResponse(status_code=exc.status,
                            content=_body(exc.code, exc.message, exc.details, rid))

    @app.exception_handler(RequestValidationError)
    async def validation_handler(request: Request, exc: RequestValidationError):
        rid = getattr(request.state, "request_id", "")
        details = [{"field": ".".join(str(p) for p in e.get("loc", [])[1:]),
                    "message": e.get("msg", "Invalid value.")} for e in exc.errors()]
        return JSONResponse(status_code=422,
                            content=_body("VALIDATION_ERROR",
                                          "One or more fields are invalid.",
                                          details, rid))

    @app.exception_handler(Exception)
    async def unhandled_handler(request: Request, exc: Exception):
        # Never expose stack traces, file paths or internals (SRS 23.4 / 25).
        rid = getattr(request.state, "request_id", "")
        return JSONResponse(status_code=500,
                            content=_body("INTERNAL_ERROR",
                                          "An unexpected error occurred.", [], rid))
