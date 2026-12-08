"""Fetch a pinned static index release and verify the complete archive."""
import hashlib
import pathlib
import re
import sys
import urllib.request
import urllib.error

release,output=sys.argv[1],pathlib.Path(sys.argv[2])
if not re.fullmatch(r"corpus-mb-\d{8}-\d{6}",release):
    raise ValueError("invalid release tag")
base="https://github.com/cheeseonamonkey/MusicAtlas/releases/download/"+release+"/"
def download(name):
    request=urllib.request.Request(base+name,headers={"User-Agent":"MusicAtlas-Pages"})
    with urllib.request.urlopen(request,timeout=120) as r,(output/name).open("wb") as f:
        while chunk:=r.read(1024*1024):f.write(chunk)
    return output/name
expected=download("web-atlas-index.sha256").read_text().split()[0]
path=download("web-atlas-index.tar")
with path.open("rb") as f:digest=hashlib.file_digest(f,"sha256").hexdigest()
if digest!=expected:raise ValueError("static index checksum mismatch")
print("verified",path.name,path.stat().st_size,flush=True)

# The overlay is built separately and pinned to this exact base archive.
if "--base-only" in sys.argv[3:]:
    sys.exit(0)
try:
    sidecar = download("profile-overlay.sha256")
except urllib.error.HTTPError as e:
    if e.code != 404:
        raise
else:
    overlay = download("profile-overlay.tar")
    with overlay.open("rb") as f:
        actual = hashlib.file_digest(f, "sha256").hexdigest()
    if actual != sidecar.read_text().split()[0]:
        raise ValueError("profile overlay checksum mismatch")
    print("verified", overlay.name, overlay.stat().st_size, flush=True)
