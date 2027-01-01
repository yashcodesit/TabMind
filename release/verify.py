"""Check the staged public folder before handing it to the publisher."""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

out = Path(__file__).resolve().parents[1] / "dist/public"
charts = {"quality.png", "performance.png"}
media = {'walkthrough.mp4', 'short.mp4', 'poster.jpg', 'portrait.jpg', 'short.vtt', 'walkthrough.vtt'}
for name in media:
    data = (out / name).read_bytes()
    if name.endswith(".mp4") and (data[4:8] != b"ftyp" or b"moov" not in data[:1024]):
        raise ValueError(f"Missing or unstreamable video: {name}")
    if name.endswith(".vtt") and not (data.startswith(b"WEBVTT") and b"-->" in data):
        raise ValueError(f"Invalid captions: {name}")
    if name.endswith(".jpg") and not data.startswith(bytes.fromhex("ffd8ff")):
        raise ValueError(f"Invalid poster: {name}")
expected = media | {"index.html", "style.css", "demo.js", "engine.js", "icon.png", "TabMind.zip", "robots.txt", "sitemap.xml"} | charts
if {p.name for p in out.iterdir()} != expected or not all((out / p).is_file() for p in expected):
    raise ValueError("Unexpected or missing public files")

with ZipFile(out / "TabMind.zip") as archive:
    files = set(archive.namelist())
    if archive.testzip() or len(files) != len(archive.namelist()):
        raise ValueError("Damaged ZIP or duplicate entries")
    manifest = json.loads(archive.read("manifest.json"))
    if (set(manifest["permissions"]) != {"storage", "tabs", "tabGroups", "scripting", "alarms"}
            or set(manifest["optional_host_permissions"]) != {"http://*/*", "https://*/*"}
            or manifest.get("host_permissions") or manifest.get("content_scripts")
            or manifest.get("optional_permissions")):
        raise ValueError("Unexpected access in the standalone package")
    config = (out.parents[1] / "backend/app/config.py").read_text(encoding="utf-8")
    if f'VERSION = "{manifest["version"]}"' not in config.splitlines():
        raise ValueError("Backend and Chrome versions disagree")
    html = (out / "index.html").read_text(encoding="utf-8")
    home = "https://tabmind-by-yash.vercel.app/"
    robots = (out / "robots.txt").read_text(encoding="utf-8")
    sitemap = ET.parse(out / "sitemap.xml")
    if ([node.text for node in sitemap.findall(".//{*}loc")] != [home]
            or f"Sitemap: {home}sitemap.xml" not in robots or "Disallow: /" in robots
            or f'<link rel="canonical" href="{home}">' not in html or "noindex" in html.lower()):
        raise ValueError("Check the sitemap, robots rules and canonical URL")
    metadata = json.loads(html.split('<script type="application/ld+json">')[1].split("</script>")[0])
    app = next(item for item in metadata["@graph"] if item["@type"] == "SoftwareApplication")
    if app["softwareVersion"] != manifest["version"] or app["downloadUrl"] != home + "TabMind.zip":
        raise ValueError("Search metadata does not match the extension download")
    if any(f'"{name}"' not in html for name in media):
        raise ValueError("Video files must be linked from the landing page")
    for chart in charts:
        if f'href="{chart}"' not in html or not (out / chart).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError(f"Missing or invalid evaluation chart: {chart}")
    if f'v{manifest["version"]}' not in html or 'href="TabMind.zip"' not in html:
        raise ValueError("Download version or link is missing")
    required = {manifest["background"]["service_worker"], manifest["action"]["default_popup"],
                manifest["options_page"], "content/content.js", *manifest["icons"].values()}
    for name in files:
        path = PurePosixPath(name)
        if path.is_absolute() or ".." in path.parts or "\\" in name:
            raise ValueError(f"Unsafe archive path {name}")
        if path.suffix in {".html", ".js"}:
            text = archive.read(name).decode()
            for ref in re.findall(r'(?:import\s+|from\s+|src=|href=)["\x27]([^"\x27]+)["\x27]', text):
                import posixpath
                required.add(posixpath.normpath(str(path.parent / ref)))
    if required - files:
        raise ValueError(f"Broken extension references: {required - files}")
    source = (out.parents[1] / "extension/services/engine.js").read_text(encoding="utf-8").encode()
    if archive.read("services/engine.js") != source or (out / "engine.js").read_bytes() != source:
        raise ValueError("The source, ZIP and demo must share the JavaScript engine")
    if archive.read("services/optionalEngine.js").strip() != b"export const optionalEngine = null;":
        raise ValueError("The public ZIP must exclude the Python client")
    print(f'Validated TabMind {manifest["version"]} with {len(files)} ZIP entries')
