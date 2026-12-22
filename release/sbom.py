"""Create a CycloneDX inventory of the standalone archive (no Python runtime)."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

archive = Path("TabMind.zip")


def hashes(data):
    return [{"alg": "SHA-256", "content": sha256(data).hexdigest()}]


with ZipFile(archive) as package:
    version = json.loads(package.read("manifest.json"))["version"]
    files = [{"type": "file", "name": name, "hashes": hashes(package.read(name))}
             for name in sorted(package.namelist())]

document = {
    "bomFormat": "CycloneDX", "specVersion": "1.5", "version": 1,
    "metadata": {"component": {"type": "application", "name": "TabMind", "version": version,
                               "hashes": hashes(archive.read_bytes())}},
    "components": files,
}
Path("TabMind.cdx.json").write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
