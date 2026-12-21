"""Map K-Means labels back to Chrome tab IDs without losing empty rows."""

from ..config import MAX_CLUSTERS
from ..schemas import CandidateScore, ClusterResponse, Group
from .cluster_selection import select_clusters
from .hints import activity_hints, enriched, project_hints
from .naming import name_groups
from .vectorizer import VectorBatch


def cluster_tabs(batch: VectorBatch, *, titles: dict[int, str] | None = None,
                 project_names: list[str] | None = None, max_groups: int = MAX_CLUSTERS) -> ClusterResponse:
    usable = batch.matrix.getnnz(axis=1) > 0
    ids = [tab_id for tab_id, keep in zip(batch.ids, usable) if keep]
    skipped = [tab_id for tab_id, keep in zip(batch.ids, usable) if not keep]
    hints = activity_hints(batch)
    matrix = enriched(batch.matrix, project_hints(batch, titles or {}, project_names or [], hints))
    selection = select_clusters(matrix[usable], max_groups)

    # Raw label numbers are arbitrary. Order groups by first appearance.
    members: dict[int, list[int]] = {}
    for tab_id, label in zip(ids, selection.labels, strict=True):
        members.setdefault(label, []).append(tab_id)
    names = name_groups(batch, list(members.values()), titles or {}, project_names or [], hints=hints)
    groups = [Group(name=name, tab_ids=tab_ids)
              for name, tab_ids in zip(names, members.values(), strict=True)]
    scores = [
        CandidateScore(k=k, score=round(score, 6))
        for k, score in selection.scores.items()
    ]
    selected = next((item.score for item in scores if item.k == len(groups)), None)
    return ClusterResponse(
        tab_count=len(batch.ids), usable_count=len(ids), selected_k=len(groups),
        silhouette_score=selected, candidate_scores=scores,
        groups=groups, ungrouped_tab_ids=skipped,
    )
