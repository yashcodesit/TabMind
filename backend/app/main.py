"""Local routes for health checks, validation and text preprocessing."""

from typing import Annotated

from fastapi import Body, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi_offline import FastAPIOffline
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .config import HOST, VERSION
from .ml.preprocessing import preprocess_tabs
from .ml.vectorizer import preview, vectorize
from .schemas import (
    ClusterRequest, ClusterResponse, HealthResponse, ProcessedTab, ValidationFailure, ValidationIssue,
    VectorPreview,
)

app = FastAPIOffline(
    title="TabMind API",
    version=VERSION,
    description="Inspect cleaned text and TF-IDF similarity locally. Clustering is not yet enabled.",
    redoc_url=None,
    swagger_ui_parameters={"validatorUrl": None},
)


@app.middleware("http")
async def local_requests(request: Request, call_next):
    # Permit same-origin Swagger and local CLI clients. Extension access comes in Phase 9.
    origin = request.headers.get("origin")
    if origin and origin != str(request.base_url).rstrip("/"):
        return JSONResponse({"detail": "Cross-origin requests are disabled."}, status_code=403)
    if request.method == "POST" and request.url.path in {"/cluster", "/preprocess", "/vectorize"}:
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


ERRORS = {
    403: {"description": "Origin not allowed"},
    415: {"description": "Expected JSON"},
    422: {"model": ValidationFailure, "description": "Invalid tab data"},
}
TabBatch = Annotated[ClusterRequest, Body(examples=[{
    "tabs": [
        {"id": 101, "title": "React Hooks 2026 | YouTube",
         "description": "Managing state with React", "headings": ["React Hooks", "useState"]},
        {"id": 102, "title": "C++ and Node.js Internships"},
    ]
}])]


@app.post("/preprocess", responses=ERRORS)
def preprocess(payload: TabBatch) -> list[ProcessedTab]:
    """Return cleaned text for inspection. Use synthetic examples, as text may be private."""
    return preprocess_tabs(payload.tabs)


@app.post("/vectorize", responses=ERRORS)
def vector_preview(
    payload: Annotated[ClusterRequest, Body(examples=[{
        "tabs": [
            {"id": 101, "title": "React Hooks"},
            {"id": 102, "title": "React State"},
            {"id": 103, "title": "Running Shoes"},
        ]
    }])],
) -> VectorPreview:
    """Preview top terms and nearest positive matches. Use synthetic titles for privacy."""
    return preview(vectorize(preprocess_tabs(payload.tabs)))


@app.post("/cluster", responses=ERRORS)
def cluster(payload: TabBatch) -> ClusterResponse:
    """Count nonzero TF-IDF rows without returning terms or predicting groups."""
    batch = vectorize(preprocess_tabs(payload.tabs))
    return ClusterResponse(
        tab_count=len(batch.ids),
        usable_count=int((batch.matrix.getnnz(axis=1) > 0).sum()),
    )
