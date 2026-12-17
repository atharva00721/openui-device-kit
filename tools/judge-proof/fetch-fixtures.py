#!/usr/bin/env python3
"""Fetch exactly the MIT-licensed upstream fixtures at the named immutable revision."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha1
import json
from pathlib import Path, PurePosixPath
import sys
from subprocess import check_output

REPO = "thesysdev/openui"
REV = "59610d094a9075381c594b40d3d3753655df537e"
BASE = "spec/fixtures/1.0/"
dest = Path(sys.argv[1] if len(sys.argv) == 2 else ".proof-fixtures")
if len(sys.argv) not in (1, 2):
    raise SystemExit("Usage: python3 tools/judge-proof/fetch-fixtures.py [cache-directory]")

def get(url):
    return check_output(["curl", "-fLsS", "--max-time", "25", url])

tree_url = f"https://api.github.com/repos/{REPO}/git/trees/{REV}?recursive=1"
data = json.loads(get(tree_url))
if data["truncated"]:
    raise SystemExit("GitHub tree listing was truncated; cannot inventory the upstream suite")
blobs = {x["path"]: x["sha"] for x in data["tree"]
         if x["type"] == "blob" and (x["path"].startswith(BASE) or x["path"] == "LICENSE")}

def write(entry):
    path, expected = entry
    parts = PurePosixPath(path).parts
    if not parts or any(x in ("", ".", "..", "/") for x in parts):
        raise ValueError(f"Invalid source path: {path}")
    output = dest.joinpath(*parts)
    def blob_sha(b):
        return sha1(f"blob {len(b)}\0".encode() + b).hexdigest()
    if output.is_file() and blob_sha(output.read_bytes()) == expected:
        return
    b = get(f"https://raw.githubusercontent.com/{REPO}/{REV}/{path}")
    if blob_sha(b) != expected:
        raise ValueError(f"Git blob verification failed: {path}")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(b)

with ThreadPoolExecutor(max_workers=12) as t:
    list(t.map(write, sorted(blobs.items())))
dest.mkdir(parents=True, exist_ok=True)
(dest / "pin.json").write_text(json.dumps({"repository": REPO, "revision": REV,
                                          "files": dict(sorted(blobs.items()))}, indent=2) + "\n")
print(f"Verified and saved {len(blobs)} upstream blobs from {REPO}@{REV}")
