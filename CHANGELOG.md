# Changelog

## Unreleased

- **Clean first run:** CLI and subcommand help work before loading files, and the local WASM build no longer needs a hosted video. The walkthrough can be bundled explicitly.
- **Diagnostics:** Name unsupported features, fields and limits in the CLI and Playground; a rejected edit leaves the existing LVGL frame in place.
- **Streaming demos:** Added three playback speeds and a bounded event timeline. The recovery fixture retries with a 15% default while preserving a touched 70% value; a successful native Apply is logged once per deliberate click.
- **Examples and checks:** Bundled five native `.oui` examples and validated them through CLI and WASM. Added deterministic parser and native frame checks; updated the downstream SDK quickstart and removed the superseded desktop simulator.
- **More read-only OpenUI components:** Render fixture/React `Tag`, `TagBlock`, static `Callout`, and bounded `CodeBlock` into native LVGL labels in flat and composed layouts. V1 adds `TAG`, `TAGS`, `CALLOUT`, and `CODE` records without raising frame or input-line limits. No icons, reactive dismissal, or code execution.
- **Static read-only components (`renderer.mjs`, `sdk/src/panel.cpp`)**: Added `Divider()`, `Badge(label, tone?)` (`neutral`, `success`, `warning`, `danger`; max 32-byte label), and `Progress(label, value, max?)` (read-only `lv_bar`, default `max` 100, clamped `0..max`) with V1 frame records `DIVIDER`, `BADGE`, and `PROGRESS`, bounds checks, tests, and `examples/components.oui`.
- **Bounded inline `Image` component (`renderer.mjs`, `sdk/src/panel.cpp`, `lv_conf.h`)**: Added read-only `Image(alt, src, width?, height?)` accepting only inline `data:image/png;base64,...` URIs (max 3000 decoded PNG bytes / 4000 base64 bytes to fit inside the 4096-byte bridge record limit and unchanged 8192-byte V1 frame limit; max 240×240 px; `alt` 1–64 bytes), V1 `IMAGE|alt|w|h|<base64>` record, LVGL LodePNG decoding into panel-owned buffers with `alt` label fallback on decode failure, `examples/image.oui`, and JS/C++ tests.

## 0.1.0

- **OpenUI Lang -> LVGL V1 decoder (`renderer.mjs`)**: Streaming adapter built on `@openuidev/lang-core` supporting a bounded widget subset (`Panel`, `Stack`, `Card`, `CardHeader`, `Text`, `TextContent`, `Readout`, `Stat`, `Metric`, `ListBlock`, `ListItem`, `Table`, `Col`, `History`, `Level`, `Buttons`, `Button`, `Apply`).
- **`openui-lvgl` CLI (`bin/openui-lvgl.mjs`)**: `validate`, `frame`, `preview`, and `fault-demo` subcommands with stdin (`-`) support, 64 KiB regular-file input bounds, `--port`, `--help`, and `--version`.
- **C++17 LVGL 9.4 renderer library (`sdk/`, `CMakeLists.txt`)**: `spectre_panel` / `Spectre::Panel` static library target supporting `add_subdirectory` embedding and installed CMake packages, streaming `begin`/`submit`/`interrupt`, atomic `replace_read_only`, synchronous `on_action` callbacks, host-selected `Theme`, compact viewports, and a 128×64 monochrome preview profile.
- **Embed example and documentation**: Minimal CMake + LVGL example in `sdk/examples/embed/` and C++ integration guide in `docs/embed.md`.
- **Local browser framebuffer preview (`demo.mjs`, `tools/renderer-judge/desktop.mjs`)**: Serves native RGB565 LVGL framebuffer previews (`GET` and `HEAD /`) and the local interruptible control fault-demo without external services or hardware dependencies.
