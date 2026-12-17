# Verify native rendering and streaming

This is a reproducible **subset audit**, not an OpenUI conformance claim. The
production parser reads supported documents; the separate proof host links
the installed C++ SDK and mounts real LVGL widgets. It has no Desk, browser,
model, external action handler, or physical device dependency.

## Run

Prerequisites: Node.js 22+, Python 3, curl, CMake, C++17, and an installed
LVGL 9.4 development package. Follow [SDK install instructions](../../sdk/README.md)
to put the dependency on CMake's or pkg-config's path. From the checkout root:

```sh
npm ci --ignore-scripts
npm test
cmake -S . -B build-sdk -DCMAKE_BUILD_TYPE=Release -DSPECTRE_BUILD_TESTS=ON
cmake --build build-sdk -j4
ctest --test-dir build-sdk --output-on-failure
cmake --install build-sdk --prefix "$PWD/stage-sdk"
cmake -S tools/judge-proof -B build-proof -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH="$PWD/stage-sdk"
cmake --build build-proof -j4
python3 tools/judge-proof/fetch-fixtures.py .proof-fixtures
node tools/judge-proof/verify.mjs .proof-fixtures build-proof/spectre-proof-host > judge-report.json
```

The only network required by this harness is the initial, credential-free
fetch of MIT-licensed OpenUI fixtures from [thesysdev/openui @
59610d094a9075381c594b40d3d3753655df537e](https://github.com/thesysdev/openui/tree/59610d094a9075381c594b40d3d3753655df537e/spec/fixtures/1.0).
The fetch verifies every source object's Git blob hash and stores the upstream
license. Re-running `verify.mjs` on that cache uses no network.

## What this checks

- **4 unchanged upstream inputs matched; 55 of 59 inventory cases are
  explicitly excluded.** The eligible four are root discovery, later duplicate
  definition, multiple joined fences, and a late fence. For those, the
  official parser's canonical static root matches upstream expected data.
  An independent test-only projection defines which native labels and layout
  should exist. Then the **unmodified input** is fed through the production
  adapter and its actual native LVGL tree, state, and RGB565 fingerprint must
  match the projection in all three chunking modes. Exclusions include
  actions, state/forms, editing, validation, unsupported widgets, text
  outside printable ASCII, and unsupported negative or serialization tests.
  None of the 12 upstream Level 2 interaction fixture files is claimed.
  The JSON report lists counts, paths, outcomes, and exclusion reasons.
- **Same native result under whole, irregular, and one-character input.**
  Workbench, Focus, Overview, and a new read-only Text/Card/numbered list
  show matching final Frame V1 records, native widget trees and state,
  with matching framebuffer fingerprints. The tree records widget type,
  bounds, child order, disabled state, text, slider value, and chart data; it
  isn't a signature of internal LVGL addresses or styles. The list example
  additionally checks exact ordered labels and the absence of actionable
  widgets. It is a project example, not one of the upstream four.
- **Failure leaves actions locked.** Truncating SSE before the finish
  marker never sends a final frame. Actual LVGL pointer input retains a 70%
  local edit and zero commits after interruption. A valid same-ID retry with
  a 15% default keeps 70%; one deliberate click then produces one local
  callback. Unsupported widgets and malformed read-only source reject
  separately in `npm test`.

### Safe compatibility

The production parser recognizes fixture `Text(text, "body" | "heading")`
and titled read-only `Card(title, [children...])` without rewriting source.
The original untitled Card still works. Standard Card styles `card/sunk/clear`
map to native default/outlined/clear treatments. The supported subset of
[OpenUI ListBlock/ListItem](https://github.com/thesysdev/openui/blob/59610d094a9075381c594b40d3d3753655df537e/packages/react-ui/src/genui-lib/ListBlock/index.tsx)
is a numbered static list of 1–6 titles and optional subtitles. It uses
existing native LVGL groups/labels only. An image list, item image, action
label, item action, a loose item, a reactive list/card, or a Form is not
supported. Titled Cards cannot contain active controls. These additions
do not change the wire ABI, C++ core, or local Apply policy.

### Measured desktop snapshot

Host: x86-64 Linux, AMD EPYC 7763 cloud CPU, Node 24.24.0, Release C++ build,
upstream LVGL 9.4.0. Focus input: 500 ASCII bytes, 10 accepted snapshots,
10 warm-ups + 50 measurements **per mode**. One observed run:

| Source chunks | Node SSE-to-records p50/p95 | Final native submit + RGB565 flush p50/p95 | All native submits + flushes p50/p95 |
|---|---:|---:|---:|
| Whole | 8.47 / 37.83 ms | 1.90 / 5.43 ms | 12.14 / 28.43 ms |
| Irregular | 15.69 / 45.39 ms | 1.57 / 3.52 ms | 10.17 / 14.94 ms |
| One character | 10.73 / 32.93 ms | 1.07 / 2.32 ms | 6.64 / 11.42 ms |

These are isolated phases, not UI time-to-first-pixel or provider latency.
The native measure includes validation, mounting and a forced refresh to a
memory framebuffer. It omits process startup/IPC, transport, and model
latency. CPU contention in a shared environment varies; don't infer a
relative chunking speed from this run. No ESP32 frame rate, latency, memory,
or physical-screen result is inferred.
