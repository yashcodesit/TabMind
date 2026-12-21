"""Text transformations and alignment between tabs and ML documents."""

import pytest

from backend.app.ml.preprocessing import normalize, preprocess_tab, preprocess_tabs
from backend.app.schemas import Tab


@pytest.mark.parametrize(("source", "expected"), [
    ("React Hooks Tutorial 2026 🔥 | Complete Guide - YouTube", "react hooks tutorial complete guide"),
    ("  ＲＥＡＣＴ\t&amp;   CSS!  ", "react css"),
    ("C++17, C++, C#, F#, .NET, Node.js, Next.js", "c++17 c++ c# f# .net node.js next.js"),
    ("C and R for 3D design with HTML5", "c r 3d design html5"),
    ("Python 3.12 & S3", "python s3"),
    ("GitHub Actions | GitHub", "github actions"),
    ("React - State Management", "react state management"),
    ("YouTube", "youtube"),
    ("Résumé और हिंदी", "résumé और हिंदी"),
    ("example@site.test [redacted] https://example.org/token?x=123 Guide", "guide"),
    ("the and 2026 !!!", ""),
    ("", ""),
])
def test_normalize_title(source, expected):
    assert normalize(source, title=True) == expected


def test_suffix_cleanup_is_title_only():
    assert normalize("Tutorial | YouTube") == "tutorial youtube"


def test_deduplicate_whole_fields_without_losing_repeated_terms():
    tab = Tab(id=1, title="React Hooks | YouTube", description="REACT hooks!",
              headings=["React state", "React state!", "State updates"])
    assert preprocess_tab(tab).text == "react hooks react state state updates"
    assert tab.title == "React Hooks | YouTube"


def test_blank_title_after_cleanup_can_use_headings():
    tab = Tab(id=3, title="🔥🔥", headings=["Linear Algebra"])
    assert preprocess_tab(tab).text == "linear algebra"


def test_same_text_different_ids_and_empty_documents_stay_in_order():
    tabs = [Tab(id=9, title="C++"), Tab(id=6, title="2026"), Tab(id=2, title="C++")]
    assert [(doc.id, doc.text) for doc in preprocess_tabs(tabs)] == [
        (9, "c++"), (6, ""), (2, "c++")
    ]
