"""Suggest short labels from the same sparse features used by K-Means."""

import re
from collections import Counter
from unicodedata import normalize as unicode_normalize

from ..config import MAX_GROUP_NAME
from .preprocessing import clean_text, words
from .vectorizer import VectorBatch

TOPICS = {
    "React Development": {"react", "react.js", "reactjs", "jsx"},
    "Job Applications": {"job", "jobs", "internship", "internships", "careers", "resume"},
    "College Assignments": {"assignment", "assignments", "coursework", "homework"},
    "Shopping": {"shopping", "cart", "sale", "shoes", "checkout"},
    "Entertainment": {"music", "movies", "netflix", "playlist", "gaming"},
    "LeetCode": {"leetcode"},
}
GENERIC = set("home login log sign dashboard welcome page new tab docs guide overview "
              "project app settings account search tutorial examples reviews".split())
SPELLINGS = {"c++": "C++", "c#": "C#", ".net": ".NET", "node.js": "Node.js",
             "javascript": "JavaScript", "typescript": "TypeScript", "api": "API"}


def _label(batch: VectorBatch, rows: list[int], titles: dict[int, str],
           preferred: dict[str, str]) -> str:
    matrix = batch.matrix[rows]
    counts = matrix.getnnz(axis=0)
    means = matrix.mean(axis=0).A1
    # Require evidence across tabs. A singleton has only its own vocabulary.
    minimum = 1 if len(rows) == 1 else max(2, (len(rows) + 1) // 2)
    ranked = sorted(
        (i for i in counts.nonzero()[0] if counts[i] >= minimum),
        key=lambda i: (-means[i], -counts[i], -batch.terms[i].count(" "), batch.terms[i]),
    )
    terms = [batch.terms[i] for i in ranked]
    for term in terms:
        if term in preferred:
            return preferred[term]

    # Restore mixed case only from matching title words, never a raw title.
    projects = {}
    for row in rows:
        title = clean_text(titles.get(batch.ids[row], ""))
        for word in dict.fromkeys(words(title)):
            if word[0].isupper() and re.search(r"[a-z][A-Z]", word):
                projects.setdefault(word.casefold(), Counter())[word] += 1
    for term in terms:
        if term in projects:
            word, count = projects[term].most_common(1)[0]
            if count >= max(2, minimum):
                return word

    for term in terms:
        for topic, keywords in TOPICS.items():
            if term in keywords:
                return topic
    for term in terms:
        tokens = term.split()
        if len(set(tokens)) == len(tokens) and not GENERIC.intersection(tokens):
            return " ".join(SPELLINGS.get(t, t.capitalize()) for t in tokens)
    return "Other Tabs"


def name_groups(batch: VectorBatch, groups: list[list[int]], titles: dict[int, str],
                project_names: list[str], *, hints: list[str | None] | None = None) -> list[str]:
    positions = {tab_id: i for i, tab_id in enumerate(batch.ids)}
    preferred = {unicode_normalize("NFKC", name).casefold().replace("-", " "): name
                 for name in project_names}
    used = set()
    names = []
    for ids in groups:
        rows = [positions[i] for i in ids]
        base = _label(batch, rows, titles, preferred)
        if base == "Other Tabs" and hints:
            votes = Counter(hints[i] for i in rows if hints[i])
            if votes and votes.most_common(1)[0][1] > len(rows) / 2:
                base = votes.most_common(1)[0][0]
        number = 1
        while True:
            suffix = "" if number == 1 else f" ({number})"
            label = base[:MAX_GROUP_NAME - len(suffix)].rstrip() + suffix
            if label.casefold() not in used:
                break
            number += 1
        used.add(label.casefold())
        names.append(label)
    return names
