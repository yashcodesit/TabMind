"""Map K-Means labels back to Chrome tab IDs without losing empty rows."""

from ..schemas import CandidateScore, ClusterResponse, Group
from .cluster_selection import select_clusters
from .vectorizer import VectorBatch


def cluster_tabs(batch: VectorBatch) -> ClusterResponse:
    usable = batch.matrix.getnnz(axis=1) > 0
    ids = [tab_id for tab_id, keep in zip(batch.ids, usable) if keep]
    skipped = [tab_id for tab_id, keep in zip(batch.ids, usable) if not keep]
    selection = select_clusters(batch.matrix[usable])

    # Raw label numbers are arbitrary. Number groups by first appearance.
    members: dict[int, list[int]] = {}
    for tab_id, label in zip(ids, selection.labels, strict=True):
        members.setdefault(label, []).append(tab_id)
    groups = [
        Group(name=f"Group {number}", tab_ids=tab_ids)
        for number, tab_ids in enumerate(members.values(), start=1)
    ]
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
