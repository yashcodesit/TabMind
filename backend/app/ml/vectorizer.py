"""Fit sparse TF-IDF features for one request and optionally preview them."""

from dataclasses import dataclass

from scipy.sparse import csr_matrix
from sklearn.feature_extraction.text import TfidfVectorizer

from ..config import MAX_FEATURES, PREVIEW_TERMS
from ..schemas import ProcessedTab, TabVector, VectorPreview, WeightedTerm


@dataclass(frozen=True)
class VectorBatch:
    ids: tuple[int, ...]
    terms: tuple[str, ...]
    matrix: csr_matrix


def vectorize(documents: list[ProcessedTab]) -> VectorBatch:
    ids = tuple(doc.id for doc in documents)
    texts = [doc.text for doc in documents]
    usable = [text for text in texts if text.strip()]
    if not usable:
        return VectorBatch(ids, (), csr_matrix((len(ids), 0)))

    # Phase 5 already chose token boundaries, including C++, C# and Node.js.
    model = TfidfVectorizer(
        tokenizer=str.split, token_pattern=None, lowercase=False,
        ngram_range=(1, 2), max_features=MAX_FEATURES,
        smooth_idf=True, sublinear_tf=False, norm="l2",
    )
    # Empty documents shouldn't alter IDF. Transform all rows to retain tab order.
    model.fit(usable)
    matrix = csr_matrix(model.transform(texts))
    return VectorBatch(ids, tuple(model.get_feature_names_out().tolist()), matrix)


def preview(batch: VectorBatch) -> VectorPreview:
    matrix = batch.matrix
    # Rows are unit length or zero. Their dot products give cosine similarities.
    scores = (matrix @ matrix.T).tocsr()
    scores.setdiag(0)
    scores.eliminate_zeros()
    rows = []
    for i, tab_id in enumerate(batch.ids):
        row = matrix.getrow(i)
        ranked = sorted(zip(row.indices, row.data), key=lambda item: (-item[1], item[0]))
        terms = [
            WeightedTerm(term=batch.terms[j], weight=round(float(weight), 6))
            for j, weight in ranked[:PREVIEW_TERMS]
        ]
        matches = scores.getrow(i)
        # Break equal scores by input order. Never suggest a zero-score neighbor.
        score, index = max(
            zip(matches.data, matches.indices), key=lambda item: (item[0], -item[1]),
            default=(0.0, None),
        )
        rows.append(TabVector(
            id=tab_id, top_terms=terms,
            closest_id=batch.ids[index] if index is not None else None,
            similarity=round(float(score), 6),
        ))
    return VectorPreview(feature_count=matrix.shape[1], tabs=rows)
