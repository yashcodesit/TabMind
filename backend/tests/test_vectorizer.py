"""Check the numerical pipeline independently of Swagger and the Chrome UI."""

from math import log, sqrt

import numpy as np
import pytest
from scipy.sparse import isspmatrix_csr

from backend.app.ml import vectorizer
from backend.app.ml.vectorizer import preview, vectorize
from backend.app.schemas import ProcessedTab


def batch(*texts):
    return vectorize([ProcessedTab(id=101 + i, text=text) for i, text in enumerate(texts)])


def test_worked_example_matches_smoothed_idf_and_cosine():
    result = batch("react hooks", "react state", "running shoes")
    assert isspmatrix_csr(result.matrix)
    assert result.matrix.shape == (3, 8)
    common, rare = 1 + log(4 / 3), 1 + log(4 / 2)
    length = sqrt(common**2 + 2 * rare**2)
    row = result.matrix.getrow(0)
    assert row[0, result.terms.index("react")] == pytest.approx(common / length)
    assert row[0, result.terms.index("react hooks")] == pytest.approx(rare / length)
    np.testing.assert_allclose(result.matrix.multiply(result.matrix).sum(axis=1), np.ones((3, 1)))
    rows = preview(result).tabs
    assert rows[0].similarity == round((common / length)**2, 6)
    assert [r.closest_id for r in rows] == [102, 101, None]
    assert rows[2].similarity == 0


def test_raw_term_counts_and_no_self_match():
    result = batch("react react hooks")
    row = result.matrix
    assert row[0, result.terms.index("react")] == pytest.approx(2 / sqrt(7))
    assert preview(result).tabs[0].closest_id is None


def test_technical_terms_and_bigram_boundaries():
    result = batch("c c++ c# .net node.js r हिंदी")
    assert {"c", "c++", "c#", ".net", "node.js", "r", "हिंदी", "c++ c#"} <= set(result.terms)
    assert len(preview(result).tabs[0].top_terms) == 5


@pytest.mark.parametrize("texts", [[], [""], ["", ""]])
def test_empty_vocabulary(texts):
    result = batch(*texts)
    assert result.matrix.shape == (len(texts), 0)
    assert all(not row.top_terms and row.closest_id is None for row in preview(result).tabs)


def test_empty_row_preserves_id_and_does_not_distort_weights():
    result = batch("react hooks", "", "react state")
    clean = batch("react hooks", "react state")
    assert result.ids == (101, 102, 103)
    assert result.matrix.getrow(1).nnz == 0
    assert (result.matrix[[0, 2]] != clean.matrix).nnz == 0


def test_identical_documents_break_ties_in_input_order():
    rows = preview(batch("react", "react", "react")).tabs
    assert [r.closest_id for r in rows] == [102, 101, 101]
    assert all(r.similarity == 1 for r in rows)


def test_vocabulary_cap_and_request_isolation(monkeypatch):
    monkeypatch.setattr(vectorizer, "MAX_FEATURES", 1)
    result = batch("alpha alpha", "beta")
    assert result.terms == ("alpha",)
    assert result.matrix.getrow(1).nnz == 0
    assert batch("gamma").terms == ("gamma",)
