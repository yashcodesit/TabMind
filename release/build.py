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
for filename in ["index.html", "style.css", "demo.js", "short.vtt", "walkthrough.vtt", "robots.txt", "sitemap.xml"]:
    text = (site / filename).read_text(encoding="utf-8")
    (out / filename).write_bytes(text.replace("{{VERSION}}", version).encode())
(out / "engine.js").write_bytes((root / "extension/services/engine.js").read_text(encoding="utf-8").encode())
(out / "icon.png").write_bytes((root / "extension/assets/icons/icon128.png").read_bytes())
for media in ('walkthrough.mp4', 'short.mp4', 'poster.jpg', 'portrait.jpg'):
    (out / media).write_bytes((site / media).read_bytes())
for chart in ("quality.png", "performance.png"):
    (out / chart).write_bytes((root / "docs/evaluation/phase13" / chart).read_bytes())

files = set(check_output(["git", "ls-files", "extension"], cwd=root, text=True).splitlines())
with ZipFile(out / "TabMind.zip", "w") as archive:
    for file in sorted(files):
        path = root / file
        if path.suffix not in {".html", ".js", ".css", ".json", ".svg", ".png"}:
            continue
        name = path.relative_to(root / "extension").as_posix()
        data = path.read_bytes() if path.suffix == ".png" else path.read_text(encoding="utf-8").encode()
        if name == "services/optionalEngine.js":
            data = b"export const optionalEngine = null;\n"
        if name == "services/updates.js":
            for resource in ("release.json", "TabMind.zip"):
                endpoint = f'fetch("https://tabmind-by-yash.vercel.app/{resource}",'.encode()
                if data.count(endpoint) != 1:
                    raise RuntimeError(f"Unexpected update endpoint for {resource}")
            if data.count(b"fetch(") != 2:
                raise RuntimeError("Unexpected update request")
        if b"127.0.0.1" in data or (name != "services/updates.js" and b"fetch(" in data):
            raise RuntimeError(f"Unexpected network dependency in {name}")
        # Stable timestamps, platform and uncompressed bytes across Windows and Linux.
        entry = ZipInfo(name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, data)
print(out / "TabMind.zip")
