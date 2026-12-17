#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
src="$PWD"
jobs="${CI_JOBS:-2}"
scratch="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/spectre-native.XXXXXXXX")"
trap 'rm -rf -- "$scratch"' EXIT
lvgl="$scratch/lvgl-install"
installed="$scratch/spectre-install"

echo "::group::Toolchain and npm dependencies"
node --version
npm --version
"${CXX:-c++}" --version
cmake --version
pkg-config --version
npm ci --ignore-scripts --no-audit --no-fund
echo "::endgroup::"

echo "::group::Build LVGL once and install the SDK"
bash .github/scripts/fetch-lvgl.sh
cmake -S .deps/lvgl -B "$scratch/lvgl-build" -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_INSTALL_PREFIX="$lvgl" -DCMAKE_INSTALL_LIBDIR=lib -DLV_BUILD_CONF_PATH="$src/lv_conf.h" \
  -DCONFIG_LV_BUILD_DEMOS=OFF -DCONFIG_LV_BUILD_EXAMPLES=OFF -DCONFIG_LV_USE_THORVG_INTERNAL=OFF
cmake --build "$scratch/lvgl-build" --parallel "$jobs"
cmake --install "$scratch/lvgl-build"
export PKG_CONFIG_LIBDIR="$lvgl/share/pkgconfig:$lvgl/lib/pkgconfig"
unset PKG_CONFIG_PATH
test "$(pkg-config --modversion lvgl)" = 9.4.0
cmake -S . -B "$scratch/sdk-build" -DCMAKE_BUILD_TYPE=Release -DSPECTRE_BUILD_TESTS=ON \
  -DCMAKE_INSTALL_PREFIX="$installed" -DCMAKE_INSTALL_LIBDIR=lib
cmake --build "$scratch/sdk-build" --parallel "$jobs"
ctest --test-dir "$scratch/sdk-build" --no-tests=error --output-on-failure
cmake --install "$scratch/sdk-build"
echo "::endgroup::"

echo "::group::Downstream install proof and real serial receiver"
cp -R sdk/examples/sensor "$scratch/sensor-source"
cmake -S "$scratch/sensor-source" -B "$scratch/sensor-build" \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH="$installed"
cmake --build "$scratch/sensor-build" --parallel "$jobs"
"$scratch/sensor-build/sensor-example" "$scratch/sensor.ppm"
test "$(wc -c < "$scratch/sensor.ppm")" -eq 518415
cmake -S firmware/tests -B "$scratch/serial-build" \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH="$installed"
cmake --build "$scratch/serial-build" --parallel "$jobs"
ctest --test-dir "$scratch/serial-build" --no-tests=error --output-on-failure
echo "::endgroup::"

echo "::group::Desktop and Node USB native smoke"
mkdir -p .build
common=(-std=c++17 -O2 -I"$lvgl/include/lvgl" -I"$installed/include")
archives=("$installed/lib/libspectre_panel.a" "$lvgl/lib/liblvgl.a")
"${CXX:-c++}" "${common[@]}" panel.cpp "${archives[@]}" -pthread -lm -o .build/panel
# Run Node tests only after linking the real HTTP preview and fault demo host.
# The USB tests use fake peers and require no OS serial binding.
SPECTRE_REQUIRE_NATIVE_TESTS=1 npm test
node native-smoke.mjs
node native-layout.mjs
node native-live.mjs
"${CXX:-c++}" "${common[@]}" -Isdk/hosts -Ifirmware/esp32s3/main \
  tools/spectre-usb/native-peer.cpp firmware/esp32s3/main/serial_v1.cpp \
  "${archives[@]}" -lm -o "$scratch/usb-peer"
node tools/spectre-usb/native-check.mjs "$scratch/usb-peer"
node tools/spectre-setup/native-check.mjs "$scratch/usb-peer"
node tools/spectre-setup/preview-check.mjs
echo "::endgroup::"
