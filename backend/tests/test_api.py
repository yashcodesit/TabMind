"""Exercise the real FastAPI routes in memory, without a server or browser history."""

import asyncio

import httpx
import pytest

from backend.app.config import EXTENSION_ORIGIN, extension_origin
from backend.app.main import app
from backend.app.security import PAIRING_CODE

ROOT = "http://127.0.0.1:8000"
TAB = {"id": 7, "title": "React hooks"}


def request(method, path, **kwargs):
    async def send():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url=ROOT, headers={"X-TabMind-Key": PAIRING_CODE}) as client:
            return await client.request(method, path, **kwargs)

    return asyncio.run(send())


def post(tabs, **kwargs):
    return request("POST", "/cluster", json={"tabs": tabs}, **kwargs)


def test_health_reports_readiness():
    response = request("GET", "/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": "1.7.3", "clustering_ready": True}


def test_group_limit_bounds_search_without_dropping_tabs():
    titles = ["React", "Python", "Shopping"] * 2
    tabs = [{"id": i, "title": title} for i, title in enumerate(titles)]
    assert post(tabs).json()["selected_k"] == 3
    data = request("POST", "/cluster", json={"tabs": tabs, "max_groups": 2}).json()
    assert [score["k"] for score in data["candidate_scores"]] == [2]
    assert sorted(i for g in data["groups"] for i in g["tab_ids"]) == list(range(6))
    for bad in (1, 11, True, "2", 2.5):
        result = request("POST", "/cluster", json={"tabs": tabs, "max_groups": bad})
        assert result.status_code == 422
        assert result.json()["detail"][0]["field"] == "body.max_groups"


def test_extension_can_only_preview():
    headers = {"Origin": EXTENSION_ORIGIN}
    preflight = {**headers, "Access-Control-Request-Method": "POST",
                 "Access-Control-Request-Headers": "content-type"}
    for response in [request("OPTIONS", "/cluster", headers=preflight), post([TAB], headers=headers)]:
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == EXTENSION_ORIGIN
    assert request("OPTIONS", "/vectorize", headers=preflight).status_code == 403
    assert request("GET", "/health", headers=headers).status_code == 403
    assert post([TAB], headers={"Origin": EXTENSION_ORIGIN + "a"}).status_code == 403
    assert request("OPTIONS", "/cluster", headers={**preflight, "Origin": "https://example.org"}).status_code == 403


def test_extension_id_override(monkeypatch):
    monkeypatch.setenv("TABMIND_EXTENSION_ID", "b" * 32)
    assert extension_origin() == "chrome-extension://" + "b" * 32
    monkeypatch.setenv("TABMIND_EXTENSION_ID", "*")
    with pytest.raises(ValueError):
        extension_origin()


def test_title_only_and_full_metadata_with_same_title():
    full = {**TAB, "id": 8, "description": "State management", "headings": ["useState"]}
    response = post([TAB, full], headers={"Origin": ROOT})
    assert response.status_code == 200
    assert response.json() == {
        "status": "clustered", "tab_count": 2, "usable_count": 2, "selected_k": 1,
        "silhouette_score": None, "candidate_scores": [], "ungrouped_tab_ids": [],
        "groups": [{"name": "React Development", "tab_ids": [7, 8]}],
    }


@pytest.mark.parametrize("count", [1, 200, 500])
def test_valid_batches(count):
    response = post([{"id": i, "title": "a" * 200, "description": "b" * 320,
                      "headings": ["c" * 120] * 6} for i in range(count)])
    assert response.status_code == 200
    assert response.json()["tab_count"] == count


@pytest.mark.parametrize("tabs", [
    [], [TAB] * 501, None, "tabs", [{}], [{"id": 1}], [{"title": "No ID"}],
    [{**TAB, "id": -1}], [{**TAB, "id": True}], [{**TAB, "id": "7"}],
    [{**TAB, "title": "   "}], [{**TAB, "title": "t" * 201}],
    [{**TAB, "description": "a" * 321}], [{**TAB, "headings": ["a"] * 7}],
    [{**TAB, "headings": ["x" * 121]}], [{**TAB, "headings": ["  "]}],
    [{**TAB, "headings": "single"}], [{**TAB, "url": "https://example.com"}],
])
def test_invalid_tabs(tabs):
    response = post(tabs)
    assert response.status_code == 422
    assert response.json()["detail"][0]["field"].startswith("body.tabs")


def test_duplicates_do_not_echo_private_input():
    private = {**TAB, "title": "sensitive example"}
    response = post([private, private])
    assert response.status_code == 422
    assert response.json() == {"detail": [{"field": "body.tabs", "reason": "duplicate_id"}]}


def test_unknown_fields_and_malformed_json_do_not_echo_input():
    for body in ['{"tabs": [], "sensitive": "private"}', '{"tabs": "private"']:
        response = request("POST", "/cluster", content=body, headers={"Content-Type": "application/json"})
        assert response.status_code == 422
        assert "private" not in response.text and "sensitive" not in response.text


def test_local_access_and_media_type():
    assert post([TAB], headers={"Origin": "https://example.org"}).status_code == 403
    assert request("GET", "/health", headers={"Host": "example.org"}).status_code == 400
    assert request("POST", "/cluster", content="{}").status_code == 415


def test_swagger_and_openapi():
    docs = request("GET", "/docs")
    assert docs.status_code == 200
    assert "/static-offline-docs/swagger-ui-bundle.js" in docs.text
    schema = request("GET", "/openapi.json").json()
    assert set(schema["paths"]) == {"/health", "/cluster", "/preprocess", "/vectorize"}
    assert "422" in schema["paths"]["/cluster"]["post"]["responses"]


def test_preview_and_cluster_agree_without_returning_full_documents():
    tabs = [{**TAB, "description": "Custom hooks", "headings": ["React hooks", "useState"]},
            {"id": 1, "title": "🔥 2026"}]
    response = request("POST", "/preprocess", json={"tabs": tabs})
    assert response.status_code == 200
    assert response.json() == [
        {"id": 7, "text": "react hooks custom hooks usestate"},
        {"id": 1, "text": ""},
    ]
    assert post(tabs).json() == {
        "status": "clustered", "tab_count": 2, "usable_count": 1, "selected_k": 1,
        "silhouette_score": None, "candidate_scores": [], "ungrouped_tab_ids": [1],
        "groups": [{"name": "React Development", "tab_ids": [7]}],
    }


@pytest.mark.parametrize("path", ["/preprocess", "/vectorize"])
def test_preview_enforces_existing_validation_and_access_rules(path):
    response = request("POST", path, json={"tabs": [TAB, TAB]})
    assert response.status_code == 422
    assert TAB["title"] not in response.text
    assert request("POST", path, content="{}").status_code == 415
    assert request("POST", path, json={"tabs": [TAB]},
                   headers={"Origin": "https://example.org"}).status_code == 403


def test_vector_preview_processes_headings_and_empty_documents():
    tabs = [{"id": 7, "title": "2026", "headings": ["C++"]},
            {"id": 1, "title": "🔥"}, {"id": 3, "title": "🔥", "description": "C++"}]
    response = request("POST", "/vectorize", json={"tabs": tabs})
    assert response.status_code == 200
    data = response.json()
    assert data["feature_count"] == 1
    assert data["tabs"][0]["top_terms"] == [{"term": "c++", "weight": 1.0}]
    assert data["tabs"][0]["closest_id"] == 3
    assert data["tabs"][1]["top_terms"] == []
    assert post(tabs).json()["usable_count"] == 2


def test_swagger_cluster_example_is_reproducible_and_omits_full_titles():
    schema = request("GET", "/openapi.json").json()
    body = schema["paths"]["/cluster"]["post"]["requestBody"]["content"]["application/json"]
    tabs = body["schema"]["examples"][0]["tabs"]
    response = post(tabs)
    assert response.status_code == 200
    data = response.json()
    assert post(tabs).json() == data
    assert data["selected_k"] == 3
    assert [group["tab_ids"] for group in data["groups"]] == [[101, 102], [201, 202], [301, 302]]
    assert [g["name"] for g in data["groups"]] == [
        "React Development", "Shopping", "Job Applications",
    ]
    assert all(tab["title"].casefold() not in response.text.casefold() for tab in tabs)


def test_project_spelling_and_preference_do_not_change_membership_or_scores():
    titles = ["FlowPilot Dashboard", "FlowPilot Settings", "Blue Harbor Docs", "Blue Harbor Guide"]
    tabs = [{"id": i, "title": title} for i, title in enumerate(titles)]
    original = post(tabs).json()
    assert original["groups"] == [
        {"name": "FlowPilot", "tab_ids": [0, 1]}, {"name": "Blue Harbor", "tab_ids": [2, 3]},
    ]
    custom = request("POST", "/cluster", json={"tabs": tabs, "project_names": ["Blue-Harbor"]})
    original["groups"][1]["name"] = "Blue-Harbor"
    assert custom.json() == original


def test_duplicate_topics_keep_separate_ids():
    titles = ["React hooks state"] * 2 + ["React router routes"] * 2
    assert post([{"id": i, "title": t} for i, t in enumerate(titles)]).json()["groups"] == [
        {"name": "React Development", "tab_ids": [0, 1]},
        {"name": "React Development (2)", "tab_ids": [2, 3]},
    ]


def test_project_case_cannot_come_from_email_or_url():
    title = "SecretName@example.org https://example.org/SecretName React"
    tabs = [{"id": i, "title": title, "description": "secretname"} for i in range(2)]
    assert post(tabs).json()["groups"][0]["name"] == "React Development"


@pytest.mark.parametrize("names", [["private@email.test"], ["x" * 33], ["one two three"], ["X"] * 51])
def test_invalid_project_names_are_rejected_without_echo(names):
    response = request("POST", "/cluster", json={"tabs": [TAB], "project_names": names})
    assert response.status_code == 422
    assert names[0] not in response.text
