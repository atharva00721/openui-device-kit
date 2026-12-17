# Browser simulator

[Run Spectre Panel](https://spectre-panel.vercel.app/) · [Watch the 58-second desktop walkthrough](https://spectre-panel.vercel.app/demo.mp4)

The canvas displays the 480 × 360 RGB565 framebuffer from LVGL 9.4 compiled to WebAssembly. The JavaScript host translates pointer input to the C++ bridge, advances LVGL timers and paints the returned pixels. The slider, chart and Apply button are LVGL objects, not HTML controls. The controls alongside the canvas send pointer events to those same widgets.

The fixture sends four OpenUI statements, then waits for **Cut stream**. Adjust the slider first, e.g. **Set 70%**. The incomplete response must leave Apply locked. **Retry stream** supplies the same slider ID with a 15% default and finishes normally. Your edit survives. Click the display's Apply button and check the event count. Restart without editing to see 15% take effect. Keyboard: focus the panel and use left/right arrows, then Enter to apply after a successful retry.

This is a local SSE fixture, not a live model call or a physical board. The video is the companion desktop run. The production site has no backend, key or live-provider endpoint.

## Rebuild

Tested on Linux with Node 22+, npm, Git, GNU Make, Python 3, pip and curl. From the repository root:

```sh
make deps
bash web/build.sh
python3 -m http.server -b 127.0.0.1 -d web/site 4174
```

Open http://127.0.0.1:4174. The build installs a pinned Zig toolchain under `web/.toolchain` only. Its WASI target is single-threaded; `guard.py` excludes Zig 0.13's thread-only libc++ files for this target. `adapt.py` replaces the desktop main loop, file output and terminal-only commands with a small exported WASI interface. It reads copies of the root C++ and SSE decoder, keeping the original files unchanged. It depends on their structure; review the adapter if the host code changes.

The build also runs three keyless smoke tests, including the untouched-slider case. Re-run them with `cd web && npm test`. To use an existing desktop video instead of downloading the hash-checked hosted copy, supply an absolute path: `bash web/build.sh /path/to/demo.mp4`.

Deploy **only** the contents of `web/site` as a static project with no framework or build command. The deployed files do not include the repository, compiler, or test environment. The site configuration requests no indexing; it does not restrict access.
