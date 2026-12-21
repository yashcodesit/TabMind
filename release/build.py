"""Build reproducible static files and a standalone extension in dist/public."""
import json
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
out = root / "dist/public"
out.mkdir(parents=True, exist_ok=True)
site = root / "release/site"
version = json.loads((root / "extension/manifest.json").read_bytes())["version"]
topics = (root / "backend/app/ml/topics.json").read_text(encoding="utf-8")
for filename in ["index.html", "style.css", "demo.js", "engine.js"]:
    text = (site / filename).read_text(encoding="utf-8")
    if filename == "engine.js":
        # Inline the shared dictionary so service workers need no JSON import or network.
        source = 'import vocabulary from "../../backend/app/ml/topics.json" with { type: "json" };'
        if text.count(source) != 1:
            raise ValueError("Expected a single topic vocabulary import")
        text = text.replace(source, "const vocabulary = " + topics.strip() + ";")
    (out / filename).write_bytes(text.replace("{{VERSION}}", version).encode())
(out / "icon.png").write_bytes((root / "extension/assets/icons/icon128.png").read_bytes())
for chart in ("quality.png", "performance.png"):
    (out / chart).write_bytes((root / "docs/evaluation/phase13" / chart).read_bytes())

changes = {
    "with the local TabMind API": "on this device",
    "Send titles and available page details to the local API.": "Group titles and available page details on this device.",
    "send eligible titles, available descriptions, headings and project names to the local API":
        "process eligible titles and available page details on this device",
    "Check the local API and try Preview groups.": "Try Preview groups.",
    "Check the TabMind API version and retry.": "Reopen TabMind and retry.",
    "Check the local API version.": "Check the group limit.",
}
files = set(check_output(["git", "ls-files", "extension"], cwd=root, text=True).splitlines())
with ZipFile(out / "TabMind.zip", "w") as archive:
    for file in sorted(files):
        path = root / file
        if path.suffix not in {".html", ".js", ".css", ".json", ".svg", ".png"}:
            continue
        name = path.relative_to(root / "extension").as_posix()
        if name == "services/engine.js":
            path = out / "engine.js"
        data = path.read_bytes() if path.suffix == ".png" else path.read_text(encoding="utf-8").encode()
        for old, new in changes.items():
            data = data.replace(old.encode(), new.encode())
        if b"127.0.0.1" in data or b"fetch(" in data:
            raise RuntimeError(f"Unexpected network dependency in {name}")
        # Stable timestamps, platform and uncompressed bytes across Windows and Linux.
        entry = ZipInfo(name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, data)
print(out / "TabMind.zip")
