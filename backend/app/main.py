"""Local routes for health checks and tab validation."""

from typing import Annotated

from fastapi import Body, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi_offline import FastAPIOffline
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .config import HOST, VERSION
from .schemas import (
    ClusterRequest, ClusterResponse, HealthResponse, ValidationFailure, ValidationIssue,
)

app = FastAPIOffline(
    title="TabMind API",
    version=VERSION,
    description="Validate tab metadata locally. Clustering is not yet enabled.",
    redoc_url=None,
    swagger_ui_parameters={"validatorUrl": None},
)


@app.middleware("http")
async def local_requests(request: Request, call_next):
    # Permit same-origin Swagger and local CLI clients. Extension access comes in Phase 9.
    origin = request.headers.get("origin")
    if origin and origin != str(request.base_url).rstrip("/"):
        return JSONResponse({"detail": "Cross-origin requests are disabled."}, status_code=403)
    if request.method == "POST" and request.url.path == "/cluster":
        media_type = request.headers.get("content-type", "").partition(";")[0]
        if media_type.strip().lower() != "application/json":
            return JSONResponse({"detail": "Use application/json."}, status_code=415)
    return await call_next(request)


app.add_middleware(TrustedHostMiddleware, allowed_hosts=[HOST, "localhost"])


@app.exception_handler(RequestValidationError)
async def validation_failure(request: Request, exc: RequestValidationError):
    # FastAPI's default errors include rejected input. Return safe paths and codes only.
    issues = []
    for error in exc.errors()[:20]:
        path = ".".join(
            str(part) if isinstance(part, int) or part in {"body", "tabs", "id", "title", "description", "headings"}
            else "unknown"
            for part in error["loc"]
        )
        reason = "duplicate_id" if error["type"] == "value_error" else error["type"]
        issues.append(ValidationIssue(field=path, reason=reason))
    return JSONResponse(ValidationFailure(detail=issues).model_dump(), status_code=422)


@app.get("/health")
async def health() -> HealthResponse:
    """Check server availability separately from ML readiness."""
    return HealthResponse(version=VERSION)


@app.post(
    "/cluster",
    responses={
        403: {"description": "Origin not allowed"},
        415: {"description": "Expected JSON"},
        422: {"model": ValidationFailure, "description": "Invalid tab data"},
    },
)
async def cluster(
    payload: Annotated[ClusterRequest, Body(examples=[{
        "tabs": [
            {"id": 101, "title": "React Hooks", "headings": ["Managing state"]},
            {"id": 102, "title": "Frontend internships"},
        ]
    }])],
) -> ClusterResponse:
    """Validate a batch without storing it. Phase 4 returns no predicted groups."""
    return ClusterResponse(tab_count=len(payload.tabs))
