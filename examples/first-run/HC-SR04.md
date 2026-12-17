# HC-SR04 distance and nearby-object preview

This first-run recipe matches **HC-SR04**, **HC-SR04 distance monitor**, and
**HC-SR04 presence monitor**. It generates a read-only screen for the kind
of distance result already available in your own project. It does not
reflash SPECTRE-OS, connect to the microcontroller, open serial, drive the
sensor, use the microphone, or choose any wiring.

## Start without connecting anything

From the repository root, with the [first-run prerequisites](./README.md):

```sh
npm run --silent setup -- generate --sensor 'HC-SR04 distance monitor' --display oled-128x64-preview > distance.oui
npm run setup -- validate distance.oui --display oled-128x64-preview
make deps
make mono
npm run setup -- preview distance.oui --display oled-128x64-preview
```

Open the printed loopback URL. The seeded screen says **REPLAY / NEAR** and
shows **42.6 cm**. That number is a deliberately chosen **sample**, not a
reading from your sensor. The 128 × 64 preview uses native monochrome LVGL
pixels in memory, no scroll or touch. It does **not** confirm the controller,
timing, pinout, or actual pixels of the OLED attached to your ESP32-S3.
The preview-only profile has no USB send, and doesn't assume an
SSD1306 or SH1106 controller. You can omit the display flag to generate a
larger 480 × 360 reference layout.

## Use a reading you already collected

Export or paste **one snapshot** from a collector you control. This example
is an illustration of the [snapshot format](./hc-sr04.snapshot.schema.json),
not a recorded physical reading:

```json
{
  "schema": "spectre.hc-sr04.snapshot.v1",
  "status": "ok",
  "distanceCm": 42.6,
  "ageMs": 125,
  "staleAfterMs": 2000,
  "nearWithinCm": 80
}
```

Save that as `distance.json`, or pass it on a pipe:

```sh
npm run --silent setup -- generate --sensor hc-sr04 --display oled-128x64-preview --readings distance.json > distance.oui
cat distance.json | npm run --silent setup -- generate --sensor hc-sr04 --display oled-128x64-preview --readings - > distance.oui
```

The screen says **JSON** instead of **REPLAY**. It treats the age in the
snapshot as supplied, not a continuously updating clock or evidence of a
live connection. Generate a new document when you want new input shown.
A reading at or below the producer's `nearWithinCm` is labeled **NEAR**.
That means an object returned an echo inside the chosen limit, not that
the system identified a person. At or beyond `staleAfterMs` the display
says **STALE** and hides the old distance. If no echo was returned, use
`"status":"no-echo"` and `"distanceCm":null`; the UI says **NO ECHO** and
shows `-- cm`, not a misleading zero.

The 4 KiB one-snapshot cap and the 0.1–999.9 cm formatting bounds are
software limits, **not a promise of the sensor's usable range or
precision**. The near limit and fresh-time window are explicit choices
in the JSON. Don't turn them into fixed wiring or sensor specifications.
Files must be regular JSON files, not a serial device or symlink. No
arbitrary commands, field names, action controls, or URLs are accepted.

The [BME280 replay recipe](./README.md) is still available for the larger
reference view. Mic, encoder and capacitive input are not used here.
