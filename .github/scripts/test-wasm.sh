#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
jobs="${CI_JOBS:-2}"
scratch="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/spectre-wasi.XXXXXXXX")"
trap 'rm -rf -- "$scratch"' EXIT

test "$(uname -m)" = x86_64
test "$(uname -s)" = Linux
node --version
npm --version
python3 --version
bash .github/scripts/fetch-lvgl.sh
# PyPI's Linux x86-64 wheel; install only the pinned binary.
printf '%s\n' 'ziglang==0.13.0 --hash=sha256:3ce0c9f16547e5d61b32e0d226926e9a2552ef4b91fccf7ab5ea1a623a77824b' > "$scratch/zig.lock"
python3 -m pip --isolated install --disable-pip-version-check \
  --require-hashes --only-binary=:all: --no-deps --target "$scratch/toolchain" \
  --requirement "$scratch/zig.lock"

cd web
# The demo build can download a hosted MP4; verification never does.
test ! -e .toolchain
ln -s "$scratch/toolchain" .toolchain
trap 'rm -f .toolchain; rm -rf -- "$scratch"' EXIT
test "$(./.toolchain/ziglang/zig version)" = 0.13.0
export ZIG_GLOBAL_CACHE_DIR="$scratch/zig-cache"
python3 guard.py
cp ../{renderer.mjs,lv_conf.h} .
python3 adapt.py
make -s -j"$jobs"
npm ci --ignore-scripts --no-audit --no-fund
node_modules/.bin/esbuild app.mjs --bundle --minify --platform=browser --format=esm --outfile=site/app.js
node_modules/.bin/esbuild attention/browser.mjs --bundle --minify --platform=browser --format=esm --outfile=site/attention/app.js
npm test
test -s site/panel.wasm
test -s site/app.js
test -s site/attention/app.js
