"""Numerical selection checks and tab identity invariants."""

from math import log, sqrt

import pytest

from backend.app.config import MAX_CLUSTERS
from backend.app.ml.clustering import cluster_tabs
from backend.app.ml.vectorizer import vectorize
from backend.app.schemas import ProcessedTab


def run(*texts):
    return cluster_tabs(vectorize([
        ProcessedTab(id=1000 - i, text=text) for i, text in enumerate(texts)
    ]))


def test_three_balanced_topics_match_hand_calculation():
    result = run("react hooks tutorial", "running shoes sale", "python internship listings",
                 "react hooks examples", "running shoes reviews", "python internship applications")
    shared = 1 + log(7 / 3)
    unique = 1 + log(7 / 2)
    cosine = 3 * shared**2 / (3 * shared**2 + 2 * unique**2)
    # Equal topic hints add 1.5² to the dot product before normalization.
    cosine = (cosine + 1.5**2) / (1 + 1.5**2)
    expected = 1 - sqrt(2 - 2 * cosine) / sqrt(2)
    assert result.selected_k == 3
    assert result.silhouette_score == pytest.approx(expected, abs=1e-6)
    assert [candidate.k for candidate in result.candidate_scores] == [2, 3, 4, 5]
    assert result.silhouette_score == max(candidate.score for candidate in result.candidate_scores)
    assert [group.tab_ids for group in result.groups] == [[1000, 997], [999, 996], [998, 995]]


def test_preferred_projects_override_cross_project_activities():
    titles = dict(enumerate(["OrbitLab GitHub", "North Bay GitHub", "OrbitLab shopping", "North Bay shopping"]))
    batch = vectorize([ProcessedTab(id=i, text=t.lower()) for i, t in titles.items()])
    result = cluster_tabs(batch, titles=titles, project_names=["OrbitLab", "North-Bay"])
    assert [(g.name, g.tab_ids) for g in result.groups] == [
        ("OrbitLab", [0, 2]), ("North-Bay", [1, 3])]


@pytest.mark.parametrize("texts", [("react",), ("react", "shoes"), ("react",) * 5])
def test_no_valid_silhouette_keeps_one_group(texts):
    result = run(*texts)
    assert result.selected_k == 1
    assert result.silhouette_score is None
    assert result.candidate_scores == []
    assert len(result.groups[0].tab_ids) == len(texts)


def test_all_empty():
    result = run("", "")
    assert result.selected_k == 0
    assert result.groups == []
    assert result.ungrouped_tab_ids == [1000, 999]
    assert result.silhouette_score is None


def test_duplicate_rows_and_empty_tabs_preserve_ids():
    result = run("react", "", "shoes", "react", "shoes", "")
    assert result.selected_k == 2
    assert result.silhouette_score == 1
    assert len(result.candidate_scores) == 1
    assert [g.tab_ids for g in result.groups] == [[1000, 997], [998, 996]]
    assert result.ungrouped_tab_ids == [999, 995]


def test_no_overlap_does_not_force_arbitrary_split():
    result = run("react", "coffee", "shoes", "camera")
    assert result.selected_k == 1
    assert result.silhouette_score is None
    assert all(abs(candidate.score) < 1e-6 for candidate in result.candidate_scores)


def test_candidate_cap_and_full_coverage():
    result = run(*(f"topic{i % 4} guide{i}" for i in range(200)))
    assert max(item.k for item in result.candidate_scores) == MAX_CLUSTERS
    assert result.selected_k == 4
    assert sorted(i for group in result.groups for i in group.tab_ids) == list(range(801, 1001))


def test_disjoint_travel_and_cooking_titles_share_activity_coordinates():
    result = run("flight alerts", "recipe ideas", "hotel booking", "baking basics")
    assert [(g.name, g.tab_ids) for g in result.groups] == [
        ("Travel", [1000, 998]), ("Cooking", [999, 997])]


def test_ties_and_single_activity_preserve_plain_vectors():
    from backend.app.ml.hints import activity_hints, enriched

    batch = vectorize([ProcessedTab(id=i, text=t) for i, t in enumerate(
        ["flight recipe", "hotel", "airport", "recipe", "unrecognized"], 1)])
    cues = activity_hints(batch)
    assert cues == [None, "Travel", "Travel", "Cooking", None]
    assert enriched(batch.matrix, cues) is batch.matrix


def test_small_relative_improvement_keeps_simpler_partition(monkeypatch):
    scores = iter([0.50, 0.51])
    monkeypatch.setattr("backend.app.ml.cluster_selection.silhouette_score",
                        lambda *args, **kwargs: next(scores))
    result = run("alpha", "alpha", "beta", "gamma")
    assert result.selected_k == 2
    assert [item.score for item in result.candidate_scores] == [0.50, 0.51]
