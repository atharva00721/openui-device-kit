# Browser examples

Build the static site as described in the repository README, then serve
`web/site` as the document root. `bash web/bundle.sh` rebundles all browser
entry points after dependency installation and `web/adapt.py`.

- **`/examples/pump-bench/`**: three synthetic pressure scenarios. Change
  the alarm threshold as a percentage of the 160 kPa sample scale, and save it
  using a real LVGL Apply action. The last saved threshold follows the session
  across scenarios; draft edits reset when a new scenario is loaded.
- **`/examples/departures/`**: three read-only, fictional terminal boards.
  Incremental OpenUI runs through the same parser and SSE decoder as the other
  examples. The prior confirmed frame remains on screen until a complete
  replacement passes validation. No data or time comes from a real terminal.
- **`/components/`**: inspect and render the supported readout, history, layout, table and local-control examples. This is not the full OpenUI library.
- **`/attention/`**: a different, read-only queue with deduplication, stale
  items, and exact source context. The public browser only uses its sample feed.

There are no model calls, device commands, or remote account writes. An
accessible HTML control or table accompanies the native pixels on each route.
The gallery previews paint native frames from the same sample sources.

The home page stills are generated losslessly from four named local scenes. Run
`node exhibits/capture.mjs site/scenes` from `web/` after building the
theme-enabled WASM and installing its locked dependencies. `bundle.sh` does this
automatically. Source: `web/exhibits/scenes.mjs`. No external artwork or screenshots
are required.
