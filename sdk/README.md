# C++ SDK · OpenUI Device Kit 0.1.0

A C++17 LVGL renderer library for progressively delivered, declarative UI.
It consumes bounded **Spectre Frame V1** snapshots. It does not parse OpenUI
Lang or SSE itself; the existing official OpenUI JS adapter parses and lowers
them into the records used by this library. The Linux and WebAssembly hosts
both use this exact core. Neither a JS engine nor a browser is required to
embed or test the C++ core.

[Embed guide and minimal example](../docs/embed.md) · [API, wire format, and guarantees](CONTRACT.md) · [Installed-package pump bench example](examples/sensor/)

## Install and link

Start with CMake 3.18+ and an LVGL 9.4 development install. Enable
`LV_USE_FLEX`, `LV_USE_LABEL`, `LV_USE_BUTTON`, `LV_USE_SLIDER`,
`LV_USE_CHART`, `LV_USE_BAR`, and `LV_USE_IMAGE` in your LVGL config.
Enable `LV_USE_LODEPNG` to render the supported inline PNGs instead of
their alt labels. Montserrat 18/28 are optional.
The package uses your chosen LVGL build, not a bundled second copy.
For a source integration, create the `lvgl::lvgl` target first and add this
repo with `add_subdirectory`. A standalone SDK build can find that target
in an LVGL CMake package or use upstream LVGL's installed `lvgl.pc`.

Example with a locally installed LVGL:

```sh
# Run from the repository root. Skip if lvgl.pc is already on pkg-config's path.
export PKG_CONFIG_PATH="/path/to/lvgl/share/pkgconfig${PKG_CONFIG_PATH:+:$PKG_CONFIG_PATH}"
cmake -S . -B build-sdk -DSPECTRE_BUILD_TESTS=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build-sdk -j4
ctest --test-dir build-sdk --output-on-failure
cmake --install build-sdk --prefix "$PWD/stage-sdk"

# This consumer uses only installed headers and the linked library.
cmake -S sdk/examples/sensor -B build-sensor -DCMAKE_PREFIX_PATH="$PWD/stage-sdk"
cmake --build build-sensor
./build-sensor/sensor-example /tmp/sensor.ppm
```

The existing Desk simulator is a second consumer: `make deps && make -j4`,
then `npm ci --ignore-scripts && npm start`. Its Makefile builds the same
library sources and the UI host owns the native memory framebuffer. The
independent pump example supplies a different display callback and renders
its own read-only document without Desk, JavaScript, or browser files.

### Compatibility

| Surface | v0.1 status |
|---|---|
| Linux, GNU C++17, upstream LVGL 9.4.0 | SDK source build, installed CMake package, isolated downstream linking/runtime and desktop integration |
| WebAssembly WASI, Zig 0.13, LVGL 9.4.0 | Browser uses the same core and a small explicit host, no rewriting of C++ before compilation |
| ESP32-S3 Xtensa object build | Core `panel.o` and `bridge.o` compile with Espressif GCC 14.2.0 (`esp-14.2.0_20260121`). This check does not link firmware, run on hardware, or measure RAM/performance. The separate [headless firmware lab](../LABS.md) does not drive a physical display. |
| Widget subset | See [What renders natively](../README.md#what-renders-natively) for the current component list and limits. |
| Screen and interaction | One active host-sized child surface per Panel. Defaults to 480×360, with offscreen LVGL pixels, scrolling and actual pointer tests at 320×240 and 240×240. Host supplies display, input, and tick |
| Not supported | General OpenUI actions/reactivity, queries, mutations, arbitrary widgets, hardware I/O, persistence, or parallel thread calls |

To repeat the ESP32-S3 **compile-only** check, install Espressif's toolchain,
obtain the pinned LVGL headers with `make deps`, then run:

```sh
XTENSA_GXX=/path/to/xtensa-esp32s3-elf-g++ bash sdk/tools/compile-esp32s3.sh
```

The C++ API is versioned separately from the byte format. This is a source and
CMake-level compatibility contract, not an ABI promise across toolchains.
The host must serialize LVGL access, verify source authority, and avoid
routing library callbacks to unsafe or unreviewed hardware commands.
