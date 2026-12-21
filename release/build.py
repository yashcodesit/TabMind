"""Build a self-contained download. Publish only files in dist/public."""
from pathlib import Path
from shutil import copyfile
from subprocess import check_output
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
out = root / "dist/public"
out.mkdir(parents=True, exist_ok=True)
site = root / "release/site"
for filename in ["index.html", "style.css", "demo.js", "engine.js"]:
    copyfile(site / filename, out / filename)
copyfile(root / "extension/assets/icons/icon128.png", out / "icon.png")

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
files.add("extension/services/engine.js")
with ZipFile(out / "TabMind.zip", "w", compression=ZIP_DEFLATED) as archive:
    for file in sorted(files):
        path = root / file
        if path.suffix not in {".html", ".js", ".css", ".json", ".svg", ".png"}:
            continue
        name = path.relative_to(root / "extension").as_posix()
        if name == "services/engine.js":
            path = site / "engine.js"
        data = path.read_bytes()
        for old, new in changes.items():
            data = data.replace(old.encode(), new.encode())
        if b"127.0.0.1" in data or b"fetch(" in data:
            raise RuntimeError(f"Unexpected network dependency in {name}")
        archive.writestr(name, data)
print(out / "TabMind.zip")
