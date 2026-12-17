#!/usr/bin/env bash
# Build the genuine USB parser + native LVGL peer; does not open a serial device.
set -euo pipefail
cd "$(dirname "$0")/../.."
make -s -j"${JOBS:-4}"
mkdir -p .build
objects=()
while IFS= read -r -d '' file; do objects+=("$file"); done < <(find .build/lvgl -name '*.o' -print0)
if [[ ${#objects[@]} -eq 0 ]]; then
  echo "Expected desktop LVGL build objects; run 'make deps' first." >&2
  exit 1
fi
"${CXX:-c++}" -std=c++17 -O2 -DLV_CONF_INCLUDE_SIMPLE -I. -I.deps/lvgl -Isdk/include \
  -Isdk/hosts -Ifirmware/esp32s3/main tools/spectre-usb/native-peer.cpp \
  firmware/esp32s3/main/serial_v1.cpp sdk/src/panel.cpp sdk/src/bridge.cpp \
  "${objects[@]}" -lm -o .build/spectre-usb-peer
node tools/spectre-usb/native-check.mjs .build/spectre-usb-peer
node tools/spectre-setup/native-check.mjs .build/spectre-usb-peer
node tools/spectre-setup/preview-check.mjs
