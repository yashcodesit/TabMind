"""Local server defaults and request limits shared by the API and schemas."""

import hashlib
import os
import re
from pathlib import Path


def extension_origin() -> str:
    # Chrome derives unpacked IDs from the native bytes of the absolute directory.
    override = os.getenv("TABMIND_EXTENSION_ID")
    if override:
        if not re.fullmatch("[a-p]{32}", override):
            raise ValueError("Invalid TABMIND_EXTENSION_ID")
        return "chrome-extension://" + override
    directory = str(Path(__file__).resolve().parents[2] / "extension")
    raw = directory.encode("utf-16le") if os.name == "nt" else os.fsencode(directory)
    digest = hashlib.sha256(raw).digest()[:16].hex()
    return "chrome-extension://" + digest.translate(str.maketrans("0123456789abcdef", "abcdefghijklmnop"))


EXTENSION_ORIGIN = extension_origin()
VERSION = "0.13.0"
MAX_GROUP_NAME = 32
HOST = "127.0.0.1"
PORT = 8000
MAX_TABS = 500
MAX_TITLE = 200
MAX_DESCRIPTION = 320
MAX_HEADINGS = 6
MAX_HEADING = 120
MAX_FEATURES = 10_000
PREVIEW_TERMS = 5
MAX_CLUSTERS = 10
KMEANS_SEED = 42
KMEANS_STARTS = 10
