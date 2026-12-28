from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlparse
import json, re, subprocess

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text()
sw = (root / "sw.js").read_text()
version = re.search(r"const VERSION = '([^']+)'", sw).group(1)
assert f'id="appVersion">{version}<' in html
assert f'<title>MiWatchList {version} ' in html
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if "id" in d:
            assert d["id"] not in self.ids, d["id"]
            self.ids.add(d["id"])
        if tag == "script" and "src" in d:
            url = urlparse(d["src"])
            if not url.scheme and url.path != "site-config.js":
                assert (root / url.path).is_file(), url.path
                assert url.query == f"v={version}", d["src"]
Page().feed(html)
for name in re.findall(r"'([^']+)'", sw.split("const files = [", 1)[1].split("].map(url)", 1)[0].split("// Les visuels")[0]):
    if name != "site-config.js":
        assert (root / name).is_file(), name
# Vérifier aussi les affiches précachées après les commentaires.
for name in re.findall(r"'(assets/[^']+)'", sw):
    assert (root / name).is_file(), name
manifest = json.loads((root / "manifest.webmanifest").read_text())
assert manifest["id"] == "/MiWatchList/"
assert manifest["scope"] == manifest["start_url"] == "./"
for icon in manifest["icons"]:
    assert (root / icon["src"]).is_file(), icon
for path in root.glob("*.js"):
    if path.name != "site-config.js":
        subprocess.run(["node", "--check", str(path)], check=True)
print("Syntaxe, version, références et manifeste OK.")
