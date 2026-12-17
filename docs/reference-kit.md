# Reference hardware · OpenUI Device Kit

Start with the pinless `esp32s3-headless` build on an already configured ESP32-S3
native USB-Serial/JTAG port. The 480×360 LVGL canvas is rendered into a memory
strip and discarded; a successful handshake or paint count is not evidence
of a physical display. A USB-to-UART adapter is not this target's native CDC
link. Read the existing [ESP32-S3 preflight](ESP32S3_PREFLIGHT.md) before
considering any initial firmware change.

## One physical reference, not a generic wiring recipe

The provisional reference is an Espressif **ESP32-S3-EYE-MB v2.2**
(the back of the main PCB reads `ESP32-S3-EYE-MB_V2.2`) with its original
**ESP32-S3-EYE-SUB** LCD daughterboard already mounted. The manufacturer lists
8 MiB flash, 8 MiB octal PSRAM and one USB Micro-B connection for both power
and native USB-Serial/JTAG. The official BSP gives a 240×240 RGB565 SPI ST7789
without touch. No added wiring or battery is needed for that assembly.

This is not the ESP32-S3 DevKit N16R8, the earlier ESP-EYE or an arbitrary
ST7789 breakout. Do not apply this pin mapping or a future profile to those
boards. For a separate N16R8/display combination, verify both complete
model/revision markings, supply and logic voltage, exact display/controller
and connector map before defining another profile.

Primary sources: [Espressif v2.2 hardware guide and schematics](https://docs.espressif.com/projects/esp-board-manager/en/latest/references/boards/esp32_s3_eye.html),
[pinned BSP header](https://github.com/espressif/esp-bsp/blob/850ee485e9b03c32bc2a2bbc433dbfe98c132a6d/bsp/esp32_s3_eye/include/bsp/esp32_s3_eye.h)
and [pinned display initialization](https://github.com/espressif/esp-bsp/blob/850ee485e9b03c32bc2a2bbc433dbfe98c132a6d/bsp/esp32_s3_eye/src/bsp_display.c).
These apply only to that integrated assembly.

| Path | Current evidence | Don't infer |
|---|---|---|
| Pinless ESP32-S3 | Supported build target, offscreen LVGL and native USB protocol tests | A particular connected board or on-glass pixels |
| ESP32-S3-EYE v2.2 | Manufacturer-documented candidate; factory LCD and USB path identified | A working toolkit TFT driver, touch, tested boot or physical pixels |
| Separate ESP32-S3 DevKit N16R8 | Native USB preflight path; exact physical module/display pending | EYE pinout, USB bridge compatibility or a screen profile |

[Profile V1 data](../firmware/esp32s3/profiles/esp32-s3-eye-v2.2.json)
is an offline catalog, not installed hardware detection. Profiles contain an
explicit version and stable ID, exact board identifiers, transport type and
protocol, logical viewport, display and touch capability, readiness boundary
and primary source links. Selecting or reading a catalog profile must not
alter pins, open a serial port, reboot, flash, or claim device compatibility.
The EYE catalog ID is currently not selectable as a driver build.

For any future exact-ID opt-in build: keep headless as the default with no
display GPIO setup; build and link EYE separately under pinned ESP-IDF;
declare only the factory display; verify actual USB and LCD on the matching
board, display color/orientation, DMA spare capacity, safe failure and
replace behavior before marking it hardware validated. No camera, microphone,
buttons, SD, battery or Wi-Fi needed for this reference.

## No-reflash layouts on a running compatible build

Probe `HELLO`, `CAPS` and `STATE` on the explicitly chosen USB serial port. The
optional reply `CAPS|atomic-readonly-v1` permits safe layout replacement.
If it is missing, do not fall back to legacy `START|...|fresh`: that path is
for a progressively rendered bench demo and clears the old tree.

1. Parse and validate the intended layout on the host. Send
   `START|document-id|hold` only after selecting which layout to install.
2. Use the returned token with existing length + CRC32 `FRAME`, offset-checked
   `DATA` and `END`. Exactly one V1 snapshot, bounded at 8,192 bytes, needs
   `END|1` with no slider/Level or Apply. Inert visual buttons are allowed.
3. A valid, complete frame atomically replaces the layout in memory. Until
   then the previous pixels and application state stay unchanged, including
   on timeouts, disconnect while still staging, explicit `FAIL`, or invalid
   frames. A concurrent START returns `busy`, and bench TOUCH is blocked
   during staging. The phase in STATE refers to the old committed panel while
   a hold is pending; the reported token belongs to the latest USB transaction.
4. Only a successful `OK|END|token` confirms acceptance to the host. If
   the link drops after valid END was processed but before the reply arrives,
   the outcome is unknown to the host. Don't blindly replay it. This is not
   a persistent install: reset or power loss clears the RAM layout.

Native regression coverage installs the SDK and feeds the real firmware
router arbitrary byte chunks. It compares actual RGB565 pixels before and
after incomplete, invalid, interrupted and valid updates, while also
exercising the previous same-ID, drag and gated Apply path. It does not open
a physical serial port or flash any device.

