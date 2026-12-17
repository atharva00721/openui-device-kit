# Spectre Panel

A compact OpenUI Lang renderer for LVGL 9.4. It creates real LVGL labels,
charts, sliders, and buttons in a C++ process. The desktop browser is only a
framebuffer viewer and pointer input bridge; it does not re-render the widgets
in HTML. Nothing in this demo controls physical equipment.

## Run
Prerequisites: Node.js 22+, npm, make, a C/C++17 toolchain, and Git.
Tested on Linux. The simulator binds only to 127.0.0.1.

```sh
npm ci --ignore-scripts
make deps
make -j4
npm start
```

Open http://127.0.0.1:4173. During replay, move the slider before the chart
appears. The user-entered level persists as more OpenUI arrives. Apply is
disabled until the stream completes.

To render a different saved OpenUI Lang program, pass it as an argument:
`npm start -- path/to/panel.openui`. The supported components and their
properties are defined in `renderer.mjs`.

## Verify
```sh
npm test
node native-smoke.mjs
```

The native smoke test drives the actual LVGL pointer, changes 42% to 70%,
attempts a commit before completion, then streams a new 15% default. It
checks the level remains 70% and verifies one local commit after completion.

## Implementation
OpenUI Lang source → official `@openuidev/lang-core` streaming parser →
validated panel records → native LVGL widgets → RGB565 framebuffer.
The browser sends pointer coordinates back to the native process.
The keyless demo is a deterministic replay of a sample OpenUI program, not a
live LLM call. This prototype supports one panel and one stateful level
control, plus static readouts and charts. It does not implement general
OpenUI queries or mutations. Physical ESP32 display/touch drivers and
on-device performance have not been implemented or verified.
