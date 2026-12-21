"""Build one ordered, space-separated document per validated browser tab."""

import re
import unicodedata
from html import unescape

from ..schemas import ProcessedTab, Tab

STOP_WORDS = frozenset(
    "a an and are as at be by for from in is of on or the to was were with".split()
)
SITE_SUFFIX = re.compile(
    r"\s+[-–—|·]\s+(?:youtube|github|linkedin|stack overflow|google search|reddit)\s*$"
)
NOISE = re.compile(r"(?:https?://|www\.)\S+|\S*@\S*|\[redacted\]", re.IGNORECASE)
TECH = re.compile(r"(?<!\w)(?:c\+\+(?:\d+)?|[cf]#|\.net)(?!\w)")


def words(fragment: str) -> list[str]:
    """Split punctuation while keeping marks in scripts such as Devanagari."""
    chars = []
    for index, char in enumerate(fragment):
        if char.isalnum() or unicodedata.category(char).startswith("M"):
            chars.append(char)
        elif (char == "." and 0 < index < len(fragment) - 1
              and fragment[index - 1].isalnum() and fragment[index + 1].isalnum()):
            chars.append(char)
        else:
            chars.append(" ")
    return "".join(chars).split()


def clean_text(text: str) -> str:
    return NOISE.sub(" ", unicodedata.normalize("NFKC", unescape(text)))


def normalize(text: str, *, title: bool = False) -> str:
    text = clean_text(text).casefold()
    if title:
        text = SITE_SUFFIX.sub("", text)
    tokens = []
    start = 0
    for match in TECH.finditer(text):
        tokens.extend(words(text[start:match.start()]))
        tokens.append(match.group())
        start = match.end()
    tokens.extend(words(text[start:]))
    return " ".join(
        token for token in tokens
        if token not in STOP_WORDS and any(c.isalpha() for c in token)
    )


def preprocess_tab(tab: Tab) -> ProcessedTab:
    """Deduplicate whole fields, retaining word frequency within distinct fields."""
    fields = [normalize(tab.title, title=True), normalize(tab.description)]
    fields.extend(normalize(heading) for heading in tab.headings)
    distinct = dict.fromkeys(field for field in fields if field)
    return ProcessedTab(id=tab.id, text=" ".join(distinct))


def preprocess_tabs(tabs: list[Tab]) -> list[ProcessedTab]:
    return [preprocess_tab(tab) for tab in tabs]
