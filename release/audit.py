"""Check exact lock entries against PyPI, including packages for other platforms."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
entries = set()
for filename in ("requirements.lock", "requirements-dev.lock"):
    lines = (root / "backend" / filename).read_text().splitlines()
    pins = {match.groups() for line in lines
            if (match := re.match(r"^([a-zA-Z0-9_.-]+)==([a-zA-Z0-9_.+!-]+)", line))}
    if not pins:
        raise ValueError(f"No pinned packages in {filename}")
    entries.update(pins)


def check(pin):
    name, version = pin
    with urlopen(f"https://pypi.org/pypi/{name}/{version}/json", timeout=20) as response:
        release = json.load(response)
    return [f"{name} {version} {issue['id']}" for issue in release["vulnerabilities"]
            if not issue.get("withdrawn")]


with ThreadPoolExecutor(5) as pool:
    findings = [issue for issues in pool.map(check, sorted(entries)) for issue in issues]
print(f"Checked {len(entries)} package versions")
if findings:
    raise SystemExit("\n".join(findings))
