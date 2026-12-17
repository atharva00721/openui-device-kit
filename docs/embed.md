# Embedding the C++ LVGL renderer

`spectre::Panel` (`#include <spectre/panel.hpp>`) is a C++17 static library that mounts native LVGL 9.4 widgets from validated **Spectre Frame V1** snapshots. It does not embed Node.js, a browser, networking, or display drivers. Your application owns LVGL initialization, the display flush callback, input devices, and `lv_tick_inc` / `lv_timer_handler`.

For wire-format bounds and guarantees, see [`sdk/CONTRACT.md`](../sdk/CONTRACT.md). For a complete runnable example, see [`sdk/examples/embed/`](../sdk/examples/embed/).

## 1. Link with CMake

Define your `lvgl::lvgl` target first, then add this repository with `add_subdirectory` and link `spectre_panel` (or its alias `Spectre::Panel`):

```cmake
# Ensure lvgl::lvgl is configured first (your own LVGL 9.4 build or installed package).
add_subdirectory(path/to/spectre-panel)

add_executable(my-app main.cpp)
target_link_libraries(my-app PRIVATE spectre_panel lvgl::lvgl)
```

Your `lv_conf.h` should enable `LV_USE_FLEX`, `LV_USE_LABEL`, `LV_USE_BUTTON`, `LV_USE_SLIDER`, and `LV_USE_CHART`.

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

// Or specify a custom viewport (color: 200..1024 x 180..1024; mono: 128x64):
// spectre::Result r = panel.attach(parent, spectre::Viewport{320, 240});

if (!r) {
  // Inspect r.code, r.detail, r.line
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
panel.submit(token, spectre::FrameV1{
  "BEGIN|WORKBENCH AIR\n"
  "READOUT|AIRFLOW|42|%\n"
  "LEVEL|control|Target airflow|42\n"
  "APPLY|Apply to simulator\n"
  "END|0\n"
});

// If transport drops before completion:
panel.interrupt(token);

// Retry the same document (preserves a local Level edit made during the session):
if (auto r = panel.begin("workbench-air", spectre::Start::Retry, token); r) {
  panel.submit(token, spectre::FrameV1{
    "BEGIN|WORKBENCH AIR\n"
    "READOUT|AIRFLOW|42|%\n"
    "LEVEL|control|Target airflow|15\n"
    "APPLY|Apply to simulator\n"
    "HISTORY|RECENT READINGS|17|26|32|28|48|56\n"
    "END|1\n"
  });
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

Register a synchronous callback with `on_action()`. The callback fires only after a stream completes (`END|1`) and the user activates the native `Apply` button. String views inside `spectre::Action` are valid only for the duration of the callback, and the callback must not re-enter `Panel`.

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
