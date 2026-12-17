#!/usr/bin/env bash
set -eu
wasi=.toolchain/ziglang/lib/libc/wasi
{
for f in ../LICENSE ../.deps/lvgl/LICENCE.txt node_modules/@openuidev/lang-core/LICENSE \
  node_modules/zod/LICENSE node_modules/@bjorn3/browser_wasi_shim/LICENSE-MIT \
  .toolchain/ziglang/LICENSE .toolchain/ziglang/lib/libc{xx,xxabi}/LICENSE.TXT \
  "$wasi"/LICENSE* "$wasi"/libc-bottom-half/cloudlibc/LICENSE "$wasi"/libc-top-half/musl/COPYRIGHT
do
  printf '\n--- %s ---\n\n' "$f"
  cat "$f"
done
printf '\n--- WASI emmalloc ---\nCopyright 2018 The Emscripten Authors. All rights reserved.\n'
cat "$wasi/LICENSE-MIT"
} > site/licenses.txt
