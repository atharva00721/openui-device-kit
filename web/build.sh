#!/usr/bin/env bash
# Run from the repository root: bash web/build.sh [path/to/the/desktop-demo.mp4]
set -euo pipefail
if (( $# > 1 )); then
  echo "Usage: bash web/build.sh [path/to/the/desktop-demo.mp4]" >&2
  exit 2
fi
# Resolve an optional asset from the caller's directory before changing directories.
video="${1-}"
if [[ -n "$video" && "$video" != /* ]]; then
  video="$PWD/$video"
fi
if [[ $# -eq 1 && ( ! -f "$video" || ! -s "$video" ) ]]; then
  echo "Optional walkthrough is not a non-empty file: ${1-}" >&2
  exit 2
fi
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
bash bundle.sh
npm test
bash notices.sh
# A clean source build does not depend on an already-deployed website.
if [[ -n "$video" && ! "$video" -ef site/demo.mp4 ]]; then
  cp "$video" site/demo.mp4
fi
echo 'Static files ready in web/site. From the repo root: python3 -m http.server -b 127.0.0.1 -d web/site 4174'
