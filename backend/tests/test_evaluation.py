"""Keep benchmark labels separate from features and validate score interpretation."""
import pytest
from scipy.sparse import eye

from evaluation.corpus import SEEDS, SIZES, sample
from evaluation.measure import metrics, predict


@pytest.mark.parametrize("size", SIZES)
def test_paired_samples(size):
    rich = sample(size, SEEDS[0], True)
    plain = sample(size, SEEDS[0], False)
    assert len({tab["id"] for tab, _, _ in rich}) == size
    assert len({label for _, label, _ in rich}) == 5
    for (tab, label, host), (other, expected, site) in zip(rich, plain, strict=True):
        assert set(tab) <= {"id", "title", "description", "headings"}
        assert other == {"id": tab["id"], "title": tab["title"]}
        assert (label, host) == (expected, site)


def test_optimal_assignment_is_permutation_invariant_and_penalizes_splits():
    truth = ["a", "b", "a", "b"]
    matrix = eye(4, format="csr")
    result = metrics(truth, [5, 2, 5, 2], matrix)
    assert result["accuracy"] == result["ari"] == result["nmi"] == 1
    assert metrics(truth, [5, 2, 7, 2], matrix)["accuracy"] == .75
    with pytest.raises(ValueError):
        predict({"groups": [{"tab_ids": [1, 1]}], "ungrouped_tab_ids": []}, [1, 2])
