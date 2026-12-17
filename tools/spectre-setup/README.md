# Device setup · OpenUI Device Kit

Run from the repository root with Node.js 22+:

```sh
npm ci --ignore-scripts
node tools/spectre-setup/cli.mjs generate --sensor "BME280 room monitor" --display esp32s3-headless > room.oui
node tools/spectre-setup/cli.mjs validate room.oui
```

This one recipe uses the BME280's temperature, humidity, and pressure fields with
**seeded sample values**. It does not detect a sensor, generate wiring, talk to
a model, or read the board. `profiles` lists supported display references; the
240×240 recipe uses three stacked readings instead of relying on touch to scroll.

## Preview before opening USB

Build the desktop renderer once with a C++17 toolchain, Git and GNU Make:

```sh
make deps && make -j4
node tools/spectre-setup/cli.mjs preview room.oui
```

Open the displayed loopback URL. It shows the validated document in real LVGL
on a **480×360 desktop surface**, regardless of the selected reference display.
It is a passive preview, not a device connection or touch test; Ctrl-C stops it.
Validation and dry-run need no native build and never open a port.

## HC-SR04 on a provisional monochrome OLED profile

Use deterministic sample replay, or supply one bounded JSON snapshot already
produced by your own local sensor software. This tool does not open a sensor,
write an ESP32 project, fetch readings, wire a display or determine its controller.

```sh
node tools/spectre-setup/cli.mjs generate --sensor "HC-SR04 distance monitor" --display oled-128x64-preview > distance.oui
# Optional: add --readings snapshot.json, or pipe JSON and use --readings -
node tools/spectre-setup/cli.mjs validate distance.oui --display oled-128x64-preview
make deps && make mono
node tools/spectre-setup/cli.mjs preview distance.oui --display oled-128x64-preview
```

The tiny backend draws **real 128×64 black/white LVGL pixels** and rejects
content that does not fit; the ordinary desktop preview stays 480×360.
Seeded replay and supplied snapshots are labeled separately. Stale and no-echo
inputs show a missing distance, not a fabricated reading. This profile is
strictly preview-only: no USB sending, flashing, GPIO mapping, SSD1306/SH1106
selection or physical display claim. See the [starter guide](../../examples/first-run/).

## Deliberately send one read-only layout

Install the USB binding once. Use the native USB connector with a data-capable
cable and firmware that advertises `atomic-readonly-v1`.

```sh
npm ci --prefix tools/spectre-usb
node tools/spectre-setup/cli.mjs list
# Set PORT to the exact path you identified above.
node tools/spectre-setup/cli.mjs doctor --port "$PORT"
node tools/spectre-setup/cli.mjs send room.oui --dry-run
# Set CONFIRM to the matching value printed by the dry run.
node tools/spectre-setup/cli.mjs send room.oui --port "$PORT" --confirm "$CONFIRM"
```

Use the same `--display PROFILE` on dry-run and send when not using the default.
The confirmation binds the selected profile and exact validated frame. The CLI
will not pick, flash, reset, or replay to a port automatically. `list` and
`doctor` without a port only enumerate OS names; those names do not establish
a board's identity. `doctor --port` opens only the exact selected port and
identifies matching firmware; it cannot verify real display or sensor output.

The setup CLI accepts read-only device layouts. Keep `Level` and `Apply` in
simulation or the host's reviewed interactive SDK integration. An opt-in staged
upload leaves the last accepted frame intact until a complete, valid, read-only
frame passes firmware checks. Legacy firmware may be diagnosed but is refused for
writing. If the final acknowledgement is lost, probe the port manually before
attempting a new send; the tool does not assume success or retry.

## Run local checks

```sh
node --test tools/spectre-setup/setup.test.mjs
bash tools/spectre-usb/check-native.sh
```

The latter uses pipes, the actual firmware receiver and native desktop LVGL,
without opening a physical port. Hardware or panel bring-up is separate.
