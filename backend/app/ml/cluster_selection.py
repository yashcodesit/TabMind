"""Select a reproducible K-Means partition of the nonzero rows."""

from dataclasses import dataclass

import numpy as np
from scipy.sparse import csr_matrix
from sklearn.cluster import KMeans
from sklearn.metrics import euclidean_distances, silhouette_score

from ..config import KMEANS_SEED, KMEANS_STARTS, MAX_CLUSTERS


@dataclass
class Selection:
    labels: list[int]
    scores: dict[int, float]


def select_clusters(matrix: csr_matrix, max_groups: int = MAX_CLUSTERS) -> Selection:
    n = matrix.shape[0]
    best = Selection([0] * n, {})
    if n < 3:
        return best

    # Equal sparse rows can have different index order. Count distinct points
    # before fitting, but keep duplicates in both training and scoring.
    matrix = matrix.sorted_indices()
    distinct = set()
    for i in range(n):
        section = slice(matrix.indptr[i], matrix.indptr[i + 1])
        distinct.add((matrix.indices[section].tobytes(), matrix.data[section].tobytes()))
        if len(distinct) >= max_groups:
            break
    upper = min(max_groups, n - 1, len(distinct))
    if upper < 2:
        return best

    # Only the pairwise distances are dense (at most 500 x 500).
    distances = euclidean_distances(matrix)
    np.fill_diagonal(distances, 0)
    best_score = 0.0
    for k in range(2, upper + 1):
        labels = KMeans(
            n_clusters=k, init="k-means++", n_init=KMEANS_STARTS,
            random_state=KMEANS_SEED, algorithm="lloyd",
        ).fit_predict(matrix)
        if len(np.unique(labels)) != k:
            continue
        score = float(silhouette_score(distances, labels, metric="precomputed"))
        best.scores[k] = score
        # Ascending K favors the smaller partition on numerical ties.
        # Relative discount preserves meaningful gains even at low silhouettes.
        adjusted = score * 0.965 ** (k - 2)
        if adjusted > best_score + 1e-9:
            best_score = adjusted
            best.labels = labels.tolist()
    return best
