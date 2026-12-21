"""Optional activity clues, shared with the standalone browser build."""

import json
from collections import Counter
from pathlib import Path

from scipy.sparse import csr_matrix, hstack
from sklearn.preprocessing import normalize

from .vectorizer import VectorBatch

VOCABULARY = json.loads(Path(__file__).with_name("topics.json").read_bytes())
LOOKUP = {word: name for name, words in VOCABULARY.items() for word in words.split()}


def activity_hints(batch: VectorBatch) -> list[str | None]:
    result = []
    for row in batch.matrix:
        counts = Counter(LOOKUP[batch.terms[i]] for i in row.indices if batch.terms[i] in LOOKUP)
        ranked = counts.most_common(2)
        result.append(ranked[0][0] if ranked and (len(ranked) == 1 or ranked[0][1] > ranked[1][1]) else None)
    return result


def enriched(matrix: csr_matrix, hints: list[str | None]) -> csr_matrix:
    supported = [name for name, n in Counter(hints).items() if name and n >= 2]
    if len(supported) < 2:
        return matrix
    columns = {name: i for i, name in enumerate(supported)}
    rows = [i for i, name in enumerate(hints) if name in columns]
    extra = csr_matrix(([1.5] * len(rows), (rows, [columns[hints[i]] for i in rows])),
                       shape=(len(hints), len(columns)))
    return normalize(hstack([matrix, extra], format="csr"))
