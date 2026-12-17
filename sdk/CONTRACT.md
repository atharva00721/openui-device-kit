# OpenUI Device Kit · C++ API contract v0.1

`<spectre/panel.hpp>`, `Spectre::Panel`, C++17, LVGL 9.4. The core
accepts versioned, bounded frame snapshots; OpenUI Lang and SSE parsing stays
with the official JS parser in an optional host. The core does not know about
Desk, POSIX, WebAssembly, network, storage, or display drivers. All examples
share this implementation.

1. Host initializes LVGL/display/input/ticks and provides an LVGL parent.
   Attach creates a 480×360 child by default. Use `attach(parent, Viewport{w,h})`
   to lay out real LVGL widgets in a smaller native viewport without scaling.
   Detach deletes only the owned child. The caller
   **must** detach before destroying the parent or shutting down LVGL.
2. Start a document using `begin(id, Start::Fresh, token)` or retry that same
   interrupted document with `Start::Retry`. Install an optional callback.
3. Feed complete `FrameV1{records}` snapshots using that token. Feed any number
   of partial snapshots, then exactly one final snapshot. For transport failure,
   call `interrupt(token)`. If the app is dragging, call `pointer_active(true)`
   before input dispatch and `pointer_active(false)` after dispatching release.
4. Failed or invalid streams can't commit. A stale token cannot touch an active
   stream. Fresh clears local edits. A matching-control edit is retained only
   on retry of the same document and only during this session. Use stable,
   semantically distinct IDs across layouts. If the host changes what a
   control means, change its ID rather than restore an old value.
5. The local Action callback is synchronous and emits a typed
   `apply_level` event, not an automatic tool/API/hardware call. The host may
   accept or ignore it. Callback may not reenter the panel or retain its views.
   Keep all LVGL/API operations serialized on one UI thread.

The V1 wire format purposefully matches the official-parser adapter:
`BEGIN|title`, zero or more widget records, and `END|0` or `END|1`.
Optional `COMPOSE` marks a tree. Within a tree, `GROUP|Stack|row|8|` opens a
group and `CLOSE` closes it. No firmware image/connection data is carried.
It is a versioned format for trusted/validated frames, not a network protocol:
hosts must supply their own auth, integrity, transport framing and anti-replay.

| Record | Form |
|---|---|
| Readout | `READOUT|label|number|unit` (unit can be empty) |
| History | `HISTORY|label|value|value...`, 1–18 0–100 integers |
| Level | `LEVEL|stable-id|label|default`, percentage 0–100 |
| Apply | `APPLY|label`, fixed local action |
| Text | `TEXT|label|font` (0, 1, 2) in composed trees |
| Inert Button | `INERT|label` in composed trees |
| Divider | `DIVIDER`, horizontal rule (no fields) |
| Badge | `BADGE|label|tone`, 1–32 byte label and tone (`neutral`, `success`, `warning`, `danger`) |
| Tag | `TAG\|text\|size\|variant`; 1–32 visible ASCII bytes, size `sm/md/lg`, variant `neutral/info/success/warning/danger` |
| TagBlock | `TAGS\|size\|text1\|...`; 1–5 labels of 1–32 visible ASCII bytes, size `sm/md/lg`, neutral styling |
| Callout | `CALLOUT\|title\|variant\|description`; title 1–48 bytes, description 1–64 bytes, variant `info/warning/error/success/neutral`; plain text, no reactive dismissal |
| CodeBlock | `CODE\|language\|line1\|...`; language 1–20 bytes, 1–5 lowercase hex fields of at most 96 bytes each (encoding at most 48 printable ASCII bytes per line), at least one non-blank line, record at most 510 bytes. Empty fields preserve empty lines; never executes code. Uses a monospace LVGL font when `LV_FONT_UNSCII_8` is enabled. |
| Progress | `PROGRESS|label|value|max`, finite `value` in `0..max` and positive `max` |
| Image | `IMAGE|alt|w|h|base64`, inline PNG (`alt` 1–64 bytes, `w`/`h` 1–240, base64 ≤ 4000 bytes / decoded ≤ 3000 bytes, record ≤ 4080 bytes); falls back to `alt` label if PNG decode fails |

Fields are ASCII, bounded, not escaped, and cannot include newline or pipe. The
`CODE` payload encodes its contents instead of embedding raw punctuation.
An invalid active frame interrupts that generation without replacing the
last accepted visual tree. It returns an error code, stable detail, and a
1-based record line when available. A late frame from an old generation is
rejected without changing current state. The library does not impose an SSE
termination policy: the host must only set `END|1` when valid and truly final.

The default 480×360 layout is unchanged. Optional color viewports must fit the
parent and be within 200–1024 pixels wide and 180–1024 high. Compact flex
mode scrolls the content and stacks row groups below 300px width. Offscreen
LVGL pixel and pointer tests cover 320×240 and 240×240, not physical panels.
v0.1 supports one Level and
one local Apply per document, not general reactive OpenUI actions, dynamic
widgets, or a multi-display firmware. Bounds: 8192 bytes/frame, 80 records,
30 nodes in a composed tree, 5 levels below root, and at most 32 distinct
control IDs per document. This library is not a safety controller.

## Host-selected appearance

After `attach`, the host may pass a `Theme` to `set_theme`. Default
`Theme{}` restores the legacy colors, scale, and bars; an opt-in palette
sets semantic 24-bit RGB tokens, a smaller editorial heading scale (when
Montserrat is available), radius 0–24, and optional native LVGL line
charts for two or more History samples. A single sample uses a bar.
Theme is copied per attached Panel and changes no wire, document,
generation, or action state. If a gesture is in progress, visual changes
are deferred until the host dispatches release. Invalid values leave the
previous theme intact. Supply text/background contrast and a visible
control focus accent suited to the target display.

## Validated layout replacement

Hosts that install an already complete read-only layout can use
`replace_read_only(document_id, frame, token)`. This accepts only a valid
V1 snapshot ending `END|1` without `LEVEL` or `APPLY`. The SDK validates
before changing the live tree, local edits, token, or phase. A failed
validation leaves them as they were. An active pointer gesture or
receiving stream returns `Busy` without replacing it. The host still owns
transport integrity and authorization. This is an in-memory replacement,
not persistent storage, a firmware flash, or a guarantee about delivery of
an acknowledgment after the new layout is accepted.

## Native 128×64 monochrome preview

Explicitly attach `Viewport{128,64}` to select the three-row monochrome
layout. It accepts one complete read-only flat Readout frame (banner,
readout label, value) or one column Stack with status Text and either a
Readout matching the banner label or a Text value such as `-- cm`. No
nested widgets, controls, scrolling or partial frames on this profile.
The renderer measures the three lines in their real LVGL fonts and rejects
overflow instead of clipping. The mono profile uses black/white styling
regardless of the color Theme. Normal viewports and USB firmware behavior
are unchanged.

Run `make deps && make mono`. Then `.build/panel-mono output.ppm < frame.v1`
renders one final V1 Frame into a real 128×64 LVGL I1 buffer (1,024 bytes
of pixel bits plus its eight palette bytes) and expands the bits into a
128×64 black-and-white PPM for viewing. `make mono-check` verifies rendered
pixels, stable output and explicit rejections. This sample host does not
speak to an SSD1306/SH1106, access any port, or guarantee the exact size,
controller, electrical spec or wiring of an unlabeled module.

