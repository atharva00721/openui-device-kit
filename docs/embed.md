# Embedding the C++ LVGL renderer

`spectre::Panel` (`#include <spectre/panel.hpp>`) is a C++17 static library that mounts native LVGL 9.4 widgets from validated **Spectre Frame V1** snapshots. It does not embed Node.js, a browser, networking, or display drivers. Your application owns LVGL initialization, the display flush callback, input devices, and `lv_tick_inc` / `lv_timer_handler`.

For wire-format bounds and guarantees, see [`sdk/CONTRACT.md`](../sdk/CONTRACT.md). For a complete runnable example, see [`sdk/examples/embed/`](../sdk/examples/embed/).

## 1. Link with CMake

Define your `lvgl::lvgl` target first, then add this repository with `add_subdirectory` and link `spectre_panel` (or its alias `Spectre::Panel`):

```cmake
# Ensure lvgl::lvgl is configured first (your own LVGL 9.4 build or installed package).
add_subdirectory(path/to/spectre-panel)

add_executable(my-app main.cpp)
target_link_libraries(my-app PRIVATE Spectre::Panel lvgl::lvgl)
```

With a custom `lv_conf.h`, enable `LV_USE_FLEX`, `LV_USE_LABEL`,
`LV_USE_BUTTON`, `LV_USE_SLIDER`, `LV_USE_CHART`, `LV_USE_BAR`, and
`LV_USE_IMAGE`. Enable `LV_USE_LODEPNG` to decode the supported inline PNG
images; without it the renderer displays their alt labels. Montserrat 18 and
28 are optional; the renderer falls back to the default font. See this
checkout's [LVGL configuration](../lv_conf.h) for the desktop defaults.

To build and run the display-free example from the repository root, use
CMake 3.18+, Git, Make, and C/C++17 compilers:

```sh
make deps
cmake -S sdk/examples/embed -B build-embed -DCMAKE_BUILD_TYPE=Release
cmake --build build-embed --parallel 4
./build-embed/embed-example
```

It should print `Rendered ship-it frame` with a generation number and a
nonzero flush count. The flush callback does not drive a physical display.

To generate V1 frame text from the source checkout (after `npm ci --ignore-scripts`):

```sh
node ./bin/openui-lvgl.mjs frame examples/ship-it.oui
```

## 2. Attach and detach

Create a `spectre::Panel` and attach it to an LVGL parent object (typically `lv_display_get_screen_active(display)`). Always call `detach()` before deleting the parent or tearing down LVGL.

```cpp
#include <spectre/panel.hpp>
#include "lvgl.h"

spectre::Panel panel;

// Default 480x360 surface:
spectre::Result r = panel.attach(lv_display_get_screen_active(display));

// Or use the overload with a viewport on a sufficiently large LVGL display:
// auto r = panel.attach(lv_display_get_screen_active(display), {320, 240});

if (!r) {
  // Report r.code, r.detail, and r.line.
  return;
}

// ... render loop ...

panel.detach();
```

## 3. Streaming with `begin`, `submit`, and `interrupt`

Use `begin()` to open a document generation, feed zero or more partial snapshots (`END|0`) with `submit()`, and finish with one final snapshot (`END|1`). If the upstream transport drops before completion, call `interrupt(token)` so `Apply` remains locked. To retry the same document while preserving an in-session slider edit, call `begin()` again with `spectre::Start::Retry`.

```cpp
spectre::Generation token = 0;
if (auto r = panel.begin("workbench-air", spectre::Start::Fresh, token); !r) {
  return;
}

// Partial snapshot (END|0): Apply stays disabled.
if (auto r = panel.submit(token, spectre::FrameV1{
      "BEGIN|WORKBENCH AIR\n"
      "READOUT|AIRFLOW|42|%\n"
      "LEVEL|control|Target airflow|42\n"
      "APPLY|Apply to simulator\n"
      "END|0\n"
    }); !r) {
  // Report r.detail and r.line. The invalid submission interrupted the stream.
  return;
}

// If transport drops before completion:
if (auto r = panel.interrupt(token); !r) {
  return;
}

// Retry the same document and Level ID to preserve a local edit.
if (auto r = panel.begin("workbench-air", spectre::Start::Retry, token); !r) {
  return;
}
if (auto r = panel.submit(token, spectre::FrameV1{
      "BEGIN|WORKBENCH AIR\n"
      "READOUT|AIRFLOW|42|%\n"
      "LEVEL|control|Target airflow|15\n"
      "APPLY|Apply to simulator\n"
      "HISTORY|RECENT READINGS|17|26|32|28|48|56\n"
      "END|1\n"
    }); !r) {
  // Report r.detail and r.line.
  return;
}
```

## 4. One-shot read-only replacement (`replace_read_only`)

For complete read-only layouts (`END|1`, no `LEVEL` or `APPLY` records), `replace_read_only()` validates the frame before touching the active widget tree or state:

```cpp
spectre::Generation token = 0;
spectre::Result r = panel.replace_read_only("ship-it", spectre::FrameV1{
  "BEGIN|OPENUI CARD\n"
  "COMPOSE\n"
  "GROUP|Stack|column|0|\n"
  "GROUP|Card|column|8|\n"
  "TEXT|All green|1\n"
  "READOUT|Tests|188|\n"
  "INERT|Ship it\n"
  "CLOSE\n"
  "CLOSE\n"
  "END|1\n"
}, token);
```

If validation fails, the previous tree remains intact. If a pointer drag or active stream is in progress, `replace_read_only()` returns `spectre::Error::Busy`.

## 5. Handling `Level` and `Apply` callbacks

Register a synchronous callback with `on_action()`. The callback fires only after a stream completes (`END|1`) and the user activates the native `Apply` button. Keep the callback's context alive while it is registered. String views inside `spectre::Action` are valid only for the duration of the callback. Do not re-enter `Panel` from the callback.

```cpp
struct AppContext {
  int last_level = -1;
};

void handle_action(void* ctx, const spectre::Action& action) {
  auto* app = static_cast<AppContext*>(ctx);
  // action.generation, action.document_id, action.control_id, action.action_id, action.value
  app->last_level = action.value;
}

AppContext app;
panel.on_action(handle_action, &app);
```

When dispatching pointer input, bracket presses and releases with `pointer_active()` so incoming layout updates defer until the drag finishes:

```cpp
if (pressed) panel.pointer_active(true);
lv_indev_read(input_dev);
if (!pressed) panel.pointer_active(false);
```

Keep all `Panel` and LVGL calls serialized on a single UI thread.
