"""Expose health, versioned region packs, and reference assessment endpoints."""

from __future__ import annotations

import json
import logging
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from fundi_engine import FundiError, assess

from .config import get_settings
from .models import AssessBody, ProblemDetails
from .packs import PackStore

settings = get_settings()
logging.basicConfig(level=settings.log_level, format="%(message)s")
logger = logging.getLogger("fundi.api")
store = PackStore(settings.regions_dir, settings.schema_path)
app = FastAPI(title="Fundi API", version="1.0.0", docs_url="/docs")
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "If-None-Match"],
)


def problem(status: int, code: str, instance: str | None = None) -> JSONResponse:
    """Build an RFC 7807 response without returning internal exception details."""
    payload = ProblemDetails(
        type="about:blank", title="Fundi request failed", status=status,
        detail=code, instance=instance,
    )
    return JSONResponse(
        status_code=status,
        content=payload.model_dump(exclude_none=True),
        media_type="application/problem+json",
    )


@app.exception_handler(FundiError)
async def fundi_error_handler(request: Request, exc: FundiError) -> JSONResponse:
    logger.warning(json.dumps({"event": "fundi_error", "path": request.url.path, "code": exc.code}))
    status = 404 if exc.code == "region_not_found" else 422
    return problem(status, exc.code, request.url.path)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, _: RequestValidationError) -> JSONResponse:
    logger.warning(json.dumps({"event": "request_validation_failed", "path": request.url.path}))
    return problem(422, "request_validation_failed", request.url.path)


@app.get("/health")
async def health() -> dict[str, str]:
    """Report process health without exposing host or deployment internals."""
    return {"status": "ok", "service": "fundi-api", "version": "1.0.0"}


@app.get("/v1/regions")
async def regions() -> dict[str, list[dict[str, Any]]]:
    """List region-pack metadata; the pack remains the source of local rules."""
    return {"regions": store.list_regions()}


@app.get("/v1/regions/{code}/pack")
async def region_pack(code: str, request: Request) -> Response:
    """Serve a validated pack with ETag-based cache revalidation."""
    pack, etag, raw = store.load(code.upper())
    headers = {"ETag": etag, "Cache-Control": "public, max-age=300, stale-while-revalidate=86400"}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=headers)
    return Response(content=raw, media_type="application/json", headers=headers)


@app.post("/v1/assess")
async def assess_reference(body: AssessBody) -> dict[str, object]:
    """Run the pure Python reference engine for integration and parity checks."""
    pack, _, _ = store.load(body.region.upper())
    request_data = body.request.model_dump(mode="json")
    result = assess(request_data, pack)
    if "error" in result:
        raise FundiError(str(result["error"]))
    return result
