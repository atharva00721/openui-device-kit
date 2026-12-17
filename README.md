# Spectre Panel SDK 0.1.0

A reusable C++17 renderer library for LVGL. Embed it in your own display host
with the versioned CMake target `Spectre::Panel`. The host provides input, ticks
and frame data; the library renders native widgets and emits typed local
action events. It does not require Desk, Node.js, the browser, or a model.

**[Install and embed the SDK](sdk/)** · **[Public API and V1 wire format](sdk/CONTRACT.md)** ·
**[Independent pump sensor example](sdk/examples/sensor/)**

## Spectre Desk example

**Edit a control while its UI streams in. Break the stream. Keep the edit, not the action.**

Spectre Panel renders OpenUI Lang as real LVGL 9.4 widgets in a C++ process.
The desktop browser shows the 480×360 framebuffer, relays pointer input and
lets you inspect the incoming source. Apply only updates a local simulator.

[Try it in your browser](https://spectre-panel.vercel.app/) · [Watch the 58-second demo](https://spectre-panel.vercel.app/demo.mp4) · [Rebuild the WebAssembly version](web/)

The WebAssembly playground includes a **Spectre Desk** simulated CI run, editable starter documents, and the keyless interrupted-stream drill. [See the supported composition syntax](COMPOSITION.md). It does not call a model, query a GitHub account, or control physical hardware.

## Try the failure drill (no key)

Use Node.js 22+, npm, Git, make, and a C/C++17 toolchain. Tested on Linux.

```sh
npm ci --ignore-scripts
make deps
make -j4
npm start -- --fault-demo
```

Open http://127.0.0.1:4173. The drill begins when the viewer connects.

1. Move the slider from **42%** to **70%** before the chart arrives.
2. The local SSE stream cuts out. Look for **STREAM FAILED**. Apply is locked.
3. Click **Retry locally**. Expand **OpenUI source**: the retry suggests **15%**.
   The touched slider still shows **70%** because it has the same component ID.
4. Click **Apply to simulator**. The terminal prints `APPLIED 70` once for
   that click. **Restart drill** clears local state and repeats the interruption.

The first cut is intentional. Both attempts use the same SSE decoder as live mode.
Nothing is sent to an external provider in the drill.

## Other modes

- `npm start`: deterministic, uninterrupted replay. Drag before the chart arrives.
- `npm start -- path/to/panel.openui`: replay your own OpenUI Lang file.
- `npm start -- --live "Make a greenhouse humidity panel"`: generate once
  using an explicitly configured OpenAI-compatible Chat Completions endpoint.

For live mode, set the following in your terminal. Example for
[Nebius Token Factory](https://docs.tokenfactory.nebius.com/quickstart):

```sh
export SPECTRE_BASE_URL=https://api.tokenfactory.nebius.com/v1
export SPECTRE_MODEL='your-streaming-text-model-id'
export SPECTRE_API_KEY="$NEBIUS_API_KEY"
npm start -- --live "Make a greenhouse humidity panel"
```

Choose a model available in your account, with `NEBIUS_API_KEY` already set.
For a local model, use a loopback API base URL and omit the key if not required.
Do not commit credentials. Starting live mode sends the prompt and component
instructions to your provider and may cost money. **Retry generation** sends
a new request; **Replay stream** reuses the successful result without a request.
There are no automatic retries. The browser listens only on loopback.

## Verify

```sh
npm test
node native-smoke.mjs
node native-live.mjs
```

- Parser and mock SSE tests cover invalid layouts, truncated streams, malformed
  events, token limits, unresolved references and missing stop markers.
- The native smoke test drives LVGL itself, including a drag that continues from
  70% to 90% through two incoming snapshots without lifting the pointer.
- The integration test launches the actual CLI and a mock provider on loopback.
  It clicks through the HTTP bridge, verifies no early or failed-stream commit,
  retries over a new default, confirms one local commit, and counts requests.

## How it works and limits

OpenUI Lang → official `@openuidev/lang-core` streaming parser → panel records
→ native LVGL widgets → RGB565 framebuffer. During a drag the renderer queues
the latest layout until release, so rebuilding widgets cannot steal the pointer.
On failure, Apply stays locked. A retry retains touched values by component ID
within this process; assigning a different ID starts a new control. Replay resets
edits. Each deliberate click after completion is a separate local action.

The live adapter processes complete statements as they arrive. It expects
text-only Chat Completions SSE with `finish_reason: "stop"`, then `[DONE]`,
and a valid final panel before arming Apply. Output is bounded to 8,192
characters and 90 seconds. Only mock SSE and local replay were tested, not
a hosted model.

The [composition guide](COMPOSITION.md) lists the Panel and Stack subsets,
including nested native Card layouts and a local Apply action. The SDK is not
a device driver or general OpenUI action runtime. See [platform verification](sdk/README.md#compatibility).
