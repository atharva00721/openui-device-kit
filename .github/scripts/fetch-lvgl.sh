#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
lvgl=.deps/lvgl
revision=c016f72d4c125098287be5e83c0f1abed4706ee5
if [[ ! -e "$lvgl" ]]; then
  mkdir -p "$lvgl"
  git -C "$lvgl" init -q
  git -C "$lvgl" remote add origin https://github.com/lvgl/lvgl.git
  git -C "$lvgl" fetch --no-tags --depth=1 origin "$revision"
  git -C "$lvgl" checkout --detach FETCH_HEAD
fi
if [[ ! -d "$lvgl/.git" || "$(git -C "$lvgl" rev-parse HEAD)" != "$revision" ]] ||
   ! git -C "$lvgl" diff --exit-code --quiet "$revision" -- ||
   [[ -n "$(git -C "$lvgl" ls-files --others --exclude-standard)" ]]; then
  echo "Expected an unmodified LVGL checkout at $revision; existing files left untouched." >&2
  exit 1
fi
git -C "$lvgl" rev-parse HEAD
