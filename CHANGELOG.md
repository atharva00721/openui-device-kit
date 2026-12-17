# Changelog

## 0.1.0

- **OpenUI Lang -> LVGL V1 decoder (`renderer.mjs`)**: Streaming adapter built on `@openuidev/lang-core` supporting a bounded widget subset (`Panel`, `Stack`, `Card`, `CardHeader`, `Text`, `TextContent`, `Readout`, `Stat`, `Metric`, `ListBlock`, `ListItem`, `Table`, `Col`, `History`, `Level`, `Buttons`, `Button`, `Apply`).
- **`openui-lvgl` CLI (`bin/openui-lvgl.mjs`)**: `validate`, `frame`, `preview`, and `fault-demo` subcommands with stdin (`-`) support, 64 KiB regular-file input bounds, `--port`, `--help`, and `--version`.
- **C++17 LVGL 9.4 renderer library (`sdk/`, `CMakeLists.txt`)**: `spectre_panel` / `Spectre::Panel` static library target supporting `add_subdirectory` embedding and installed CMake packages, streaming `begin`/`submit`/`interrupt`, atomic `replace_read_only`, synchronous `on_action` callbacks, host-selected `Theme`, compact viewports, and a 128×64 monochrome preview profile.
- **Embed example and documentation**: Minimal CMake + LVGL example in `sdk/examples/embed/` and C++ integration guide in `docs/embed.md`.
- **Local browser framebuffer preview (`demo.mjs`, `tools/renderer-judge/desktop.mjs`)**: Serves native RGB565 LVGL framebuffer previews (`GET` and `HEAD /`) and the local interruptible control fault-demo without external services or hardware dependencies.
