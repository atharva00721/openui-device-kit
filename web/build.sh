#!/usr/bin/env bash
# Run from the repository root: bash web/build.sh [path/to/the/desktop-demo.mp4]
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -f ../.deps/lvgl/lvgl.h ]]; then
  echo 'Run make deps at the repository root first.' >&2
  exit 1
fi
if [[ ! -f .toolchain/ziglang/zig ]]; then
  python3 -m pip install --no-cache-dir --target .toolchain ziglang==0.13.0
fi
export ZIG_GLOBAL_CACHE_DIR="$PWD/.zig"
[[ "$(.toolchain/ziglang/zig version)" == 0.13.0 ]]
python3 guard.py
cp ../{renderer.mjs,lv_conf.h} .
python3 adapt.py
make -s -j"${JOBS:-4}"
npm ci --ignore-scripts --no-fund --no-audit
node_modules/.bin/esbuild app.mjs --bundle --minify --platform=browser --format=esm --outfile=site/app.js
node_modules/.bin/esbuild attention/browser.mjs --bundle --minify --platform=browser --format=esm --outfile=site/attention/app.js
npm test
bash notices.sh
if [[ $# -gt 0 ]]; then
  cp "$1" site/demo.mp4
elif [[ ! -f site/demo.mp4 ]]; then
  curl -fsSL https://spectre-panel.vercel.app/demo.mp4 -o site/demo.mp4
  python3 -c 'import hashlib, pathlib; assert hashlib.sha256(pathlib.Path("site/demo.mp4").read_bytes()).hexdigest()=="eb43d265b7861f4426ef6dda8385921e977b6e9dcb91e9def20d1993d4d6a990", "Unexpected walkthrough hash. Supply your own MP4 explicitly."'
fi
echo 'Static files ready in web/site. From the repo root: python3 -m http.server -b 127.0.0.1 -d web/site 4174'
