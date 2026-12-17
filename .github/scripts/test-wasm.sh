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
# Verification uses only the checked-out source and pinned build dependencies.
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
bash bundle.sh
npm test
test -s site/panel.wasm
test -s site/app.js
test -s site/attention/app.js
test -s site/examples/app.js
test -s site/playground/app.js
test -s site/playground/index.html
node -e '
import("node:fs").then(async ({ readFileSync, statSync }) => {
  const { resolve, dirname } = await import("node:path");
  const siteRoot = resolve("site");
  const page = resolve(siteRoot, "playground/index.html");
  const html = readFileSync(page, "utf8");
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]);
  for (const ref of refs) {
    if (/^(?:https?:|mailto:|#)/.test(ref)) continue;
    const clean = ref.split(/[?#]/)[0];
    if (!clean || clean === "../licenses.txt") continue;
    const target = clean.startsWith("/") ? resolve(siteRoot, clean.slice(1)) : resolve(dirname(page), clean);
    const file = clean.endsWith("/") ? resolve(target, "index.html") : target;
    if (!statSync(file).isFile()) throw Error("Missing playground reference: " + ref);
  }
});
'
