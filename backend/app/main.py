"""Local routes for tab preprocessing, vectorization and clustering."""

from typing import Annotated

from fastapi import Body, Request, Security
from fastapi.security import APIKeyHeader
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi_offline import FastAPIOffline
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .security import bounded_post, challenge
from .config import EXTENSION_ORIGIN, HOST, VERSION
from .ml.clustering import cluster_tabs
from .ml.preprocessing import preprocess_tabs
from .ml.vectorizer import preview, vectorize
from .schemas import (
    ClusterRequest, ClusterResponse, HealthResponse, NamingRequest, ProcessedTab, ValidationFailure, ValidationIssue,
    VectorPreview,
)

app = FastAPIOffline(
    title="TabMind API",
    version=VERSION,
    description="Inspect cleaned text, TF-IDF similarity and K-Means groups locally.",
    redoc_url=None,
    swagger_ui_parameters={"validatorUrl": None},
)


app.add_middleware(CORSMiddleware, allow_origins=[EXTENSION_ORIGIN],
                   allow_methods=["POST", "GET"], allow_headers=["Content-Type", "X-TabMind-Proof", "X-TabMind-Ticket"])


@app.middleware("http")
async def local_requests(request: Request, call_next):
    origin = request.headers.get("origin")
    preview = (origin == EXTENSION_ORIGIN and (
        (request.url.path == "/cluster" and request.method in {"POST", "OPTIONS"}) or
        (request.url.path == "/pair" and request.method in {"GET", "OPTIONS"})))
    if origin and origin != str(request.base_url).rstrip("/") and not preview:
        return JSONResponse({"detail": "Cross-origin requests are disabled."}, status_code=403)
    if request.method == "POST":
        media_type = request.headers.get("content-type", "").partition(";")[0]
        if media_type.strip().lower() != "application/json":
            return JSONResponse({"detail": "Use application/json."}, status_code=415)
        return await bounded_post(request, call_next)
    return await call_next(request)


@app.get("/pair", include_in_schema=False)
async def pair(nonce: str = ""):
    return challenge(nonce)


app.add_middleware(TrustedHostMiddleware, allowed_hosts=[HOST, "localhost"])


@app.exception_handler(RequestValidationError)
async def validation_failure(request: Request, exc: RequestValidationError):
    # FastAPI's default errors include rejected input. Return safe paths and codes only.
    issues = []
    for error in exc.errors()[:20]:
        path = ".".join(
            str(part) if isinstance(part, int) or part in {"body", "tabs", "id", "title", "description", "headings", "project_names", "max_groups"}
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
# Expose the local authorization field in offline Swagger. The middleware
# authenticates before JSON decoding, including signed extension requests.
auth = [Security(APIKeyHeader(name="X-TabMind-Key", auto_error=False))]
TabBatch = Annotated[ClusterRequest, Body(examples=[{
    "tabs": [
        {"id": 101, "title": "React Hooks 2026 | YouTube",
         "description": "Managing state with React", "headings": ["React Hooks", "useState"]},
        {"id": 102, "title": "C++ and Node.js Internships"},
    ]
}])]


@app.post("/preprocess", responses=ERRORS, dependencies=auth)
def preprocess(payload: TabBatch) -> list[ProcessedTab]:
    """Return cleaned text for inspection. Use synthetic examples, as text may be private."""
    return preprocess_tabs(payload.tabs)


@app.post("/vectorize", responses=ERRORS, dependencies=auth)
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


@app.post("/cluster", responses=ERRORS, dependencies=auth)
def cluster(
    payload: Annotated[NamingRequest, Body(examples=[{
        "tabs": [
            {"id": 101, "title": "React Hooks Tutorial"},
            {"id": 102, "title": "React Hooks Examples"},
            {"id": 201, "title": "Running Shoes Sale"},
            {"id": 202, "title": "Running Shoes Reviews"},
            {"id": 301, "title": "Python Internship Listings"},
            {"id": 302, "title": "Python Internship Applications"},
        ]
    }])],
) -> ClusterResponse:
    """Choose K by silhouette score. Labels may reveal project names and keywords."""
    batch = vectorize(preprocess_tabs(payload.tabs))
    return cluster_tabs(batch, titles={tab.id: tab.title for tab in payload.tabs},
                        project_names=payload.project_names, max_groups=payload.max_groups)
