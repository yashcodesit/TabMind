"""Public JSON contract. Only the fields used by the future ML pipeline belong here."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .config import MAX_CLUSTERS, MAX_DESCRIPTION, MAX_GROUP_NAME, MAX_HEADING, MAX_HEADINGS, MAX_TABS, MAX_TITLE


class ApiModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


class Tab(ApiModel):
    id: int = Field(ge=0, le=2_147_483_647)
    title: str = Field(min_length=1, max_length=MAX_TITLE)
    description: str = Field(default="", max_length=MAX_DESCRIPTION)
    headings: list[Annotated[str, Field(min_length=1, max_length=MAX_HEADING)]] = Field(
        default_factory=list, max_length=MAX_HEADINGS
    )


class ClusterRequest(ApiModel):
    tabs: list[Tab] = Field(min_length=1, max_length=MAX_TABS)

    @field_validator("tabs")
    @classmethod
    def unique_ids(cls, tabs: list[Tab]) -> list[Tab]:
        if len({tab.id for tab in tabs}) != len(tabs):
            raise ValueError("Tab IDs must be unique.")
        return tabs


ProjectName = Annotated[str, Field(
    min_length=1, max_length=MAX_GROUP_NAME,
    pattern=r"^\p{L}[\p{L}\p{M}\p{N}]*(?:[ -]\p{L}[\p{L}\p{M}\p{N}]*)?$",
)]


class NamingRequest(ClusterRequest):
    max_groups: int = Field(default=MAX_CLUSTERS, ge=2, le=MAX_CLUSTERS)
    project_names: list[ProjectName] = Field(
        default_factory=list, max_length=50, description="Preferred one or two word project names",
    )


class ProcessedTab(ApiModel):
    id: int
    text: str


class WeightedTerm(ApiModel):
    term: str
    weight: float


class TabVector(ApiModel):
    id: int
    top_terms: list[WeightedTerm]
    closest_id: int | None
    similarity: float


class VectorPreview(ApiModel):
    feature_count: int
    tabs: list[TabVector]


class HealthResponse(ApiModel):
    status: Literal["ok"] = "ok"
    version: str
    clustering_ready: bool = True


class Group(ApiModel):
    name: str = Field(min_length=1, max_length=MAX_GROUP_NAME)
    tab_ids: list[int]


class CandidateScore(ApiModel):
    k: int
    score: float


class ClusterResponse(ApiModel):
    status: Literal["clustered"] = "clustered"
    tab_count: int
    usable_count: int
    selected_k: int
    silhouette_score: float | None
    candidate_scores: list[CandidateScore]
    groups: list[Group]
    ungrouped_tab_ids: list[int]


class ValidationIssue(ApiModel):
    field: str
    reason: str


class ValidationFailure(ApiModel):
    detail: list[ValidationIssue]
