# Composing a layout in OpenUI Device Kit

The toolkit renders **one active native LVGL screen** at a time. Each screen is an
OpenUI Lang document. Switch documents to load another widget tree; this is not
multiple physical displays or persistent navigation state.

## Start from real layouts

In the [browser lab](https://spectre-panel.vercel.app/), use the sample documents
to learn the syntax, then edit the source and stream it again. They are inputs
to the same parser and renderer, not hard-coded pictures.

From a desktop checkout with the renderer built:

```sh
node --input-type=module -e 'import {layoutPrograms} from "./renderer.mjs"; console.log(layoutPrograms.focus)' > focus.openui
npm start -- focus.openui
```

Replace `focus` with `overview` to load the two-column, read-only example.
Edit the title, reorder the cards, or change the readout values and replay the
file. Rows and columns are native LVGL flex layouts.

### More composed examples

Choose these by name in the local Playground picker or preview an exact source
document from the repository. For example, run `npm start -- examples/audio-booth.oui`.

| Example | What it demonstrates |
| --- | --- |
| [Warehouse dispatch handoff](examples/dispatch-handoff.oui) | Readouts and progress side by side, a sample shift notice, and a read-only manifest table. |
| [Podcast booth monitor](examples/audio-booth.oui) | A local slider and two separately named buttons. Apply updates the simulator; Save preset is visibly disabled. |
| [Print proof station](examples/print-proof.oui) | Color-coded plate checks beside a bleed readout and a monospace job ticket. |
| [Museum visit planner](examples/museum-visit.oui) | A numbered itinerary in one column, timing in the other, and two disabled navigation placeholders. |
| [Greenhouse light plan](examples/greenhouse-light.oui) | An interactive light setting beside a static sample schedule. No hardware is connected. |
| [Chess endgame study](examples/chess-study.oui) | A fixed-width diagram shows the occupied ranks, alongside the piece coordinates. White to move and mate in one (solution: Qg7#). This is a study card, not a chess engine. |
| [Tide field notebook](examples/tide-notebook.oui) | Six fixed sample water heights shown as a chart, with the latest reading and sampling interval. Not a live feed or tide prediction. |
| [Repair cafe bench card](examples/repair-cafe.oui) | Test results for a sample pocket radio are separate from the next diagnostic step. No claim that the fault was confirmed. |

## Supported syntax

- `root = Panel(title, widgets)` is the original compact panel. It fits at
  most **five** rows: three Readouts, one Level, and one Apply.
- `root = Stack(children, direction?, gap?, title?)` supports nested `Stack` and
  `Card(children, variant?, direction?, gap?)`. Use `"row"` or `"column"`
  layouts and `"none"`, `"xs"`, `"s"`, `"m"`, `"l"`, or `"xl"` gaps.
  Card variants in this renderer are default, `"outline"`, and `"ghost"`.
- `TextContent(text, size?)` renders native labels. Small, medium, and large
  sizes can use the `-heavy` token; this subset uses built-in font sizes, not
  font-weight switching.
- `Readout(label, value, unit)` and `History(label, values)` work inside
  either root. History plots 1–18 samples.
- `Level(label, initial)`, `Apply(label)`, and
  `Buttons(buttons, direction?)` support one slider and one commit control.
  `Button(label, @ApplyLevel())` is the same local commit expressed through
  OpenUI's action syntax. Buttons without an action are disabled. Other
  actions are unsupported. The browser lab can render a touched Level before
  completion but never permits a commit until the stream finishes cleanly.
- The fourth root-only Stack argument is an optional, static display title.
  Existing untitled Stack documents keep the default title.
- A Stack tree can contain up to **30 nodes**, including the root and groups,
  with up to five levels below the root. It scrolls vertically when needed
  within the **480×360** canvas. Use short ASCII labels. This subset does not
  implement general actions, reactive variables, queries, mutations, arbitrary
  CSS, or every optional default-library property.

Scoped retry preserves a touched Level in the current session if its component
ID matches. Restart and switching documents clear the current draft. The
browser lab's fixtures are local, keyless simulated streams.

## Native hardware acceptance checklist (not yet verified)

Before listing a board as supported, record its exact SKU and memory, the
display and touch controller ICs, resolution and orientation, bus/clock,
voltage and wiring table, firmware revision, and chosen LVGL drivers. Verify
actual pin capabilities against both official datasheets; this project does
not specify universal GPIO pins.

Bench-test boot, visible pixels, color/rotation, touch mapping and cancel,
all shipped layouts plus an edited document, and interruption/retry while
dragging. Repeat navigation and reconnects while measuring high-water RAM,
frame time and touch-to-frame latency. The simulator's full RGB565 framebuffer
uses 345,600 bytes and its 24-row draw buffer uses 23,040 bytes; the desktop
PPM/PNG preview path is not a firmware memory measurement.

```sh
npm test
node native-smoke.mjs
node native-live.mjs
node native-layout.mjs
```
