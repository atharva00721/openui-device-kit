# Browser playground

[Try the OpenUI Device Kit playground](https://spectre-panel.vercel.app/) · [Watch the 58-second recovery walkthrough](https://spectre-panel.vercel.app/demo.mp4)

The WebAssembly simulator compiles the reusable C++ SDK and paints its 480 × 360 RGB565 framebuffer from LVGL 9.4. JavaScript forwards input and provides keyboard alternatives using the real widgets' coordinates. The chart, slider, panels and buttons on the display are LVGL objects.

## Try the display

- **Spectre Desk:** **Next event** advances a synthetic CI run from running to failed; **Retry checks** simulates success. Each event streams a different LVGL screen. The first screen's local alert-level controls are interactive. This is not connected to a real GitHub workflow.
- **OpenUI playground:** **Edit OpenUI** opens the source editor. Choose a starter, change a label, value or the layout, then **Render OpenUI**. Focus controls uses grouped cards and a live slider and Apply button. Two-column overview uses a different, read-only layout. Invalid or unsupported source fails closed and reports a diagnostic.
- **Needs me:** The [attention-queue example](ATTENTION.md) uses the same SDK to display decisions, CI blockers and recent finishes, with read-only jumps to exact source context.
- **Stream recovery:** Choose **Try stream recovery**. Move the slider, cut the local SSE stream, verify Apply stays locked, then retry. The retry suggests 15%, but a touched value is preserved. Only the final Apply changes simulator state.

The supported subset is a `Panel` or `Stack` root with `Card`, `TextContent`, `Buttons`, `Button`, `Readout`, `History`, one `Level`, and one local Apply action. A `Panel` uses `Apply("Label")`; a `Stack` can use `Button("Label", @ApplyLevel(), "primary")`. Starters show the positional argument syntax. External actions, bindings/state, queries and mutations are not supported. It makes no model calls and does not control hardware.

## Rebuild

Tested on Linux with Node 22+, npm, Git, GNU Make, Python 3 and pip. From the repository root:

```sh
make deps
bash web/build.sh
python3 -m http.server -b 127.0.0.1 -d web/site 4174
```

Open http://127.0.0.1:4174 for the display or http://127.0.0.1:4174/attention/ for Needs me. The build installs a pinned Zig compiler under `web/.toolchain` only. Its WASI target is single-threaded; `guard.py` excludes Zig 0.13's thread-only libc++ files. The native WASI ABI is implemented in `sdk/hosts/wasm.cpp`, linked to the same SDK as the desktop runner. `adapt.py` only changes the shared SSE transport's byte counter to a browser-compatible `TextEncoder`; it does not rewrite any C++.

The build runs the recovery, custom-playground and attention-policy smoke tests. Re-run with `cd web && npm test`. The build never fetches video from the deployed site. If you want to include a local walkthrough in a static bundle, supply it explicitly: `bash web/build.sh path/to/demo.mp4`. This copies it to `web/site/demo.mp4`; the recovery page links to the separate hosted walkthrough.

Deploy **only** `web/site` as a static project. The site config requests no indexing but does not restrict access.
