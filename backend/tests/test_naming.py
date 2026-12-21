"""Check naming independently of the chosen K and cluster order."""

import pytest

from backend.app.ml.naming import name_groups
from backend.app.ml.vectorizer import vectorize
from backend.app.schemas import ProcessedTab


def labels(texts, groups, preferred=None):
    batch = vectorize([ProcessedTab(id=i, text=t) for i, t in enumerate(texts)])
    return name_groups(batch, groups, {}, preferred or [])


@pytest.mark.parametrize(("texts", "expected"), [
    (["solar eclipse guide", "solar eclipse photos"], "Solar Eclipse"),
    (["comet comet orbit", "orbit comet comet"], "Comet"),
    (["coffee", "camera"], "Other Tabs"),
    (["dashboard", "dashboard"], "Other Tabs"),
    (["c++"], "C++"),
    (["assignment"], "College Assignments"),
    (["music"], "Entertainment"),
    (["संगीत"], "संगीत"),
])
def test_keywords(texts, expected):
    assert labels(texts, [list(range(len(texts)))]) == [expected]


def test_collisions_after_truncation_ignore_case_and_reserve_suffix_space():
    texts = ["a" * 32 + tail for tail in "xyz"]
    assert labels(texts, [[2], [0], [1]], ["A" * 32]) == [
        "A" + "a" * 31, "A" + "a" * 27 + " (2)", "A" + "a" * 27 + " (3)",
    ]


def test_preference_requires_a_shared_feature():
    assert labels(["react moon", "react stars"], [[0, 1]], ["Moon", "Missing"]) == [
        "React Development",
    ]
