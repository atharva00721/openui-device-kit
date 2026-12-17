# OpenUI Device Kit · Native LVGL renderer

## Run the Renderer entry from source

From the repository root on Linux, use Node.js 22+, npm, Git, GNU Make, a C compiler, and a C++17 compiler. The desktop build and both local demos also build and run on macOS with Xcode Command Line Tools. Install needs network access; both demos run locally without a model, account, or API key.

```sh
npm ci --ignore-scripts
make deps && make -j4
npm start -- examples/ship-it.oui
```

Leave the server running and open the URL printed in your terminal (by default [127.0.0.1:4173](http://127.0.0.1:4173/)). The first native build compiles LVGL and may take a few minutes. This streams the [Renderer track’s starter document](https://www.burnthechat.com/#renderer) unchanged into LVGL: the **All green** heading, **Tests / 188** stat, and the native **Ship it** button. The button is disabled because the source declares no action.

Stop the first server with Ctrl+C, then run the interruptible control example on the same local URL:

```sh
npm start -- --fault-demo
```

1. Click **Start stream**. Move the native slider from **42%** to **70%** while the UI is arriving.
2. Click **Cut stream** before the chart appears. The response closes before its final marker; **Apply** stays locked and nothing is committed.
3. Click **Retry stream**. The same control arrives with a new **15%** default, but your **70%** edit survives.
4. Click **Apply** on the LVGL display once after completion (or focus the canvas and press Enter). The process prints `APPLIED 70` for that local event. No API or hardware command is sent.

## What it does

Stream OpenUI Lang into native LVGL widgets. This independent renderer uses the official OpenUI streaming parser, a C++17 LVGL 9.4 renderer, and a browser viewer for the native RGB565 framebuffer. The browser forwards input; it does not mirror the widgets in HTML.

## What renders natively

| Supported OpenUI input | LVGL output and scope |
| --- | --- |
| `Stack`, `Card`, `CardHeader`, `Text`, `TextContent` | Flex containers and labels. Supports row/column layout, bounded nesting, and a subset of styles. `Card` also works as the root in the starter sample. |
| `Stat`, `Metric`, `Readout` | Native label-based numeric readouts; `Stat` accepts finite numbers or numeric strings. |
| `ListBlock`, `ListItem` | Native groups and labels; numbered text entries with optional subtitles, no images or actions. |
| `Table`, `Col` | Native groups and labels for a bounded scalar table, not an LVGL table widget. Complete validated tables only. |
| `History` | Native bar chart for 1–18 samples. |
| `Divider` | Native thin horizontal rule inside the current group or panel. |
| `Badge` | Small read-only pill label (`neutral`, `success`, `warning`, or `danger`; label max 32 bytes). |
| `Tag`, `TagBlock` | Read-only LVGL pills. Fixture `Tag(text, color?)` uses gray/green/red; React-style `Tag(text, null, size?, variant?)` omits icons. `TagBlock([text, ...], size?)` allows 1–5 labels of up to 32 ASCII bytes each. |
| `Callout` | Static LVGL banner: `Callout(variant, title, description)`, variant info/warning/error/success/neutral, title up to 48 ASCII bytes, description up to 64. Plain text; no reactive visibility or Markdown. |
| `CodeBlock` | Read-only LVGL source panel: `CodeBlock(language, codeString)`, language up to 20 ASCII bytes, 1–5 lines of up to 48 printable ASCII bytes each. No syntax highlighting or execution. |
| `Progress` | Read-only labeled LVGL bar (`lv_bar`) clamped to `0..max` (default `max` 100); no input. |
| `Image` | Bounded inline PNG (`data:image/png;base64,...` only; no URLs or files), max 3000 decoded bytes (4000 base64 bytes) and 240×240 px; decoded via LVGL LodePNG into panel-owned memory with `alt` label fallback on decode failure. |
| `Level`, `Buttons`, `Button`, `Apply` | One native slider and a single local Apply action per document. A canonical button with no action is visibly disabled. Only the supported local `@ApplyLevel()` action can commit. |

## Use it in your project

From the repository root, after `npm ci --ignore-scripts`, run the bundled CLI directly:

```sh
node ./bin/openui-lvgl.mjs validate examples/ship-it.oui
node ./bin/openui-lvgl.mjs frame examples/ship-it.oui
node ./bin/openui-lvgl.mjs preview examples/ship-it.oui --port 4173
node ./bin/openui-lvgl.mjs fault-demo --port 4173
```

`validate` and `frame` accept `-` for stdin and require no native build. `preview` and `fault-demo` use the native LVGL binary built with `make deps && make -j4`. If 4173 is occupied, set `--port 4175` (or `PORT=4175 npm start -- examples/ship-it.oui`). For usage, run `npm start -- --help` or `node ./bin/openui-lvgl.mjs --help`.

To embed the C++17 LVGL renderer (`spectre_panel` / `Spectre::Panel`) directly in your own CMake application, see [docs/embed.md](docs/embed.md) and the minimal example in [sdk/examples/embed/](sdk/examples/embed/).

Five runnable examples: [station status](examples/station-status.oui), [release checklist](examples/release-checklist.oui), [fan settings](examples/fan-settings.oui), [incident summary](examples/incident-summary.oui), and [service handoff](examples/service-handoff.oui). Run one with `npm start -- examples/fan-settings.oui` or select it in a locally rebuilt Playground.

## Limits

This is a **bounded OpenUI subset**, not a general renderer for all stock components. It does not support arbitrary forms, reactive state, queries, mutations, external tool actions, or full styling. The demo uses one 480 × 360 software display with printable ASCII; no connected screen, sensor, physical ESP32 execution, or on-device latency is claimed.

## Reproduce the evidence from source

The npm tarball contains the CLI, the C++ SDK and selected renderer examples. The verification tools and test commands below require the full source checkout.

The [native subset audit](tools/judge-proof/) is pinned to an upstream OpenUI fixture revision. It matches **6 unchanged upstream programs** and explicitly excludes **53 of the 59** inventory cases; it does **not** claim the 12 Level 2 interaction fixtures or full conformance. The contest’s starter document is separate: it produced **5 native snapshots** in each of the three chunking modes, with **0 callbacks** on the disabled button. It is not an extra upstream pass. The audit compares the actual native widget tree, state, and framebuffer across whole, irregular, and one-character input for the covered examples.

```sh
npm test
node native-smoke.mjs
node native-live.mjs
```

On a clean stream, the official parser progressively supplies supported snapshots; the C++ host mounts LVGL objects as data arrives. During a drag the renderer queues the latest layout until release. A dropped stream cannot unlock Apply. A retry preserves an edited value only for the same document and control ID in this process. Each deliberate click after a successful stream is a separate local event, not a general exactly-once action guarantee.

## Embed, explore, and build on it

- **[Install the C++ SDK](sdk/)** · **[Public API and frame contract](sdk/CONTRACT.md)**. Your host supplies display, input, and ticks; link `Spectre::Panel`. The C++ library draws validated frames and does not require Node.js, the browser, or a model itself.
- **[Compose your own layout](COMPOSITION.md)** (source checkout) or pass a supported file to `npm start -- path/to/layout.oui`. The supported desktop live provider mode is opt-in: `npm start -- --live "Make a greenhouse humidity panel"` with explicitly configured `SPECTRE_BASE_URL`, `SPECTRE_MODEL`, and any required `SPECTRE_API_KEY`. It uses OpenAI-compatible text SSE, can make billable calls, and is not used by either demo. The integration check uses a mock provider.
- **[Browser playground](https://spectre-panel.vercel.app/playground/)** · **[Rebuild the WASM simulator from source](web/README.md#rebuild)**. The hosted playground may lag this source.

Experimental device tooling (sensor recipes, USB installer, headless ESP32-S3 firmware) is documented in the source checkout’s [LABS.md](LABS.md). It is not part of the renderer and has not been tested on a physical display.
