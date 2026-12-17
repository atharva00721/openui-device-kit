#!/usr/bin/env bash
# Compile two Spectre core translation units with Espressif's compiler.
# This is NOT an ESP-IDF firmware link, display/touch port or hardware test.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${XTENSA_GXX:=xtensa-esp32s3-elf-g++}"
: "${SPECTRE_LVGL_DIR:=.deps/lvgl}"
: "${SPECTRE_ESP32_OBJECTS:=.build/esp32s3}"
command -v "$XTENSA_GXX" >/dev/null
test -f "$SPECTRE_LVGL_DIR/lvgl.h"
case "$("$XTENSA_GXX" -print-multi-directory)" in
  esp32s3) ;;
  *) echo 'Set XTENSA_GXX to the Espressif ESP32-S3-targeted compiler wrapper.' >&2; exit 1 ;;
esac
mkdir -p "$SPECTRE_ESP32_OBJECTS"
for name in panel bridge; do
  "$XTENSA_GXX" -std=c++17 -Os -fno-exceptions -fno-rtti -Wall -Wextra -Werror -mlongcalls \
    -DLV_CONF_INCLUDE_SIMPLE -I. -Isdk/include -I"$SPECTRE_LVGL_DIR" \
    -c "sdk/src/$name.cpp" -o "$SPECTRE_ESP32_OBJECTS/$name.o"
done
echo "Compiled Spectre core objects for ESP32-S3: $SPECTRE_ESP32_OBJECTS"
echo "No firmware link, flash or TFT/touch test performed."
