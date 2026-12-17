# ESP32-S3 headless reference firmware

The ESP-IDF reference hosts the same OpenUI Device Kit C++ SDK as Linux and WASM.
The Mac parses OpenUI Lang with the official JS parser and sends bounded
Spectre Frame V1 snapshots over native USB CDC. ESP32-S3 owns the LVGL tree,
timers, local edit state, and Apply gate. This profile counts native LVGL
flushes and discards pixels. It does not choose display pins or control equipment.

## Build without connecting hardware

Activate the [ESP-IDF v5.4.4](https://github.com/espressif/esp-idf/releases/tag/v5.4.4)
environment with its ESP32-S3 tools. From the repository root:

```sh
make deps                           # LVGL v9.4.0; c016f72d4c125098287be5e83c0f1abed4706ee5
export IDF_TARGET=esp32s3
idf.py -C firmware/esp32s3 build
idf.py -C firmware/esp32s3 size
```

Use the board connector wired to the [native ESP32-S3 USB Serial/JTAG CDC](https://docs.espressif.com/projects/esp-idf/en/release-v5.4/esp32s3/api-guides/usb-serial-jtag-console.html),
not its USB-to-UART adapter. On macOS compare `ls /dev/cu.usbmodem*` before
and after attaching a data cable. If the connector is not clear, check the
board schematic rather than assuming a port or pin. Use 115200 8N1, no flow
control; native CDC does not depend on a physical UART baud rate. The app
disables its normal console so logs do not share the protocol.

This builds a conservative 4 MiB flash map and does not require PSRAM. An
N16R8 board may use that smaller map after the exact board and actual flash
are verified. Building does not flash. No tool here selects a port or writes
to a connected board automatically.

## Verified toolchain results

The [private ESP-IDF 5.4.4 build](https://github.com/atharva00721/spectre-panel/actions/runs/50028773915)
compiled and linked the 480×360 headless app. The app binary is 501,600
bytes (52% of the 1 MiB app partition remained free). The linker reports
75,751 bytes of DIRAM used, 266,009 bytes remaining before runtime, and
16,383 of 16,384 bytes in its separate IRAM category. Runtime heap, pixels,
and touch remain unknown until on-board testing. No firmware was flashed.

The SDK also has verified offscreen LVGL 320×240 and 240×240 viewports.
That is a layout capability, not a physical display profile. A smaller
display host can explicitly pass its verified size with the SDK Viewport API;
this headless firmware's default USB hello remains 480×360.

## Resource budget

- 9,600 bytes RGB565 draw slab (480 × 10 × 2) for the 480×360 LVGL surface;
  no full framebuffer.
- 8,192-byte snapshot, 384-byte wire line, 128 decoded bytes/chunk, USB
  rings 1,024 bytes RX and 512 bytes TX before driver overhead.
- Configured app-main task stack: 8 KiB. Use `idf.py size` for link-reported
  memory and `STATE` on the device for real internal free/minimum heap.

## USB wire V1

Commands are ASCII/LF (a trailing CR is tolerated). Send one command at a time,
waiting for its acknowledgment. Failures return `ERR|command|reason`; query
STATE and restart or retry instead of blindly replaying a lost final response.

| Request | Successful response |
| --- | --- |
| `HELLO` | `HELLO\|SPECTRE\|1\|480\|360\|esp32s3-headless` |
| `START\|doc-id\|fresh` or `START\|doc-id\|retry` | `OK\|START\|generation` |
| `FRAME\|generation\|length\|crc32` | `OK\|FRAME\|generation` |
| `DATA\|generation\|offset\|hex` | `OK\|DATA\|new-offset` |
| `END\|generation` | `OK\|END\|generation` |
| `FAIL\|generation` | `OK\|FAIL\|generation` |
| `PING\|generation` | `OK\|PING\|generation`; extends receiving timeout |
| `STATE` | `STATE\|generation\|phase\|level\|applied\|commits\|touched\|paints\|heap-free\|heap-min` |
| `METRICS` | `METRICS\|dma-free-bytes\|dma-largest-contiguous-bytes\|app-main-min-free-stack-bytes` |

The checksum is eight lower-case CRC32 IEEE (zlib) hex digits over the **decoded**
snapshot bytes. Chunks use strictly increasing decoded-byte offsets. Transport
END closes one envelope. The decoded `END|0` or `END|1` distinguishes a partial
from a final renderer snapshot. Drops, invalid frames, or 5 seconds without
progress interrupt the open stream and lock Apply. A valid retry of the same
document with the same control ID preserves the touched value. Fresh starts do
not preserve edits. Stale tokens do not alter the active transfer. Tokens use a
boot epoch and fit a JavaScript safe integer; never truncate to 32 bits.
CRC detects corruption, not spoofing; do not expose this bench protocol over
an untrusted connection.

A raw command fragment also expires independently after 1.5 seconds of byte
silence. A timed-out or oversized fragment is discarded through the next LF
and is never replayed as a command. That delimiter may produce one
`ERR|?|line-timeout` or `ERR|?|line-limit`; repeat the probe deliberately after
the old line is drained. Incomplete USB output locks an open stream and the
next output is separated by an LF to resynchronize the host. A partial suffix
discarded after that output fault returns `ERR|?|line-resync`. No unfinished
transfer or interrupted pointer gesture is applied automatically.

`METRICS` is optional and reports current DMA-capable internal free space,
the largest contiguous DMA-capable allocation, and the minimum remaining
app-main stack since boot. All are in bytes. These are useful at boot, after
driver setup and after stress; they do **not** imply a display is connected.
Earlier images may return `ERR|?|unknown-command` for this command. `STATE`
is unchanged.

Optional `CONFIG_SPECTRE_BENCH_TOUCH=y` accepts
`TOUCH|generation|x|y|0-or-1` and replies `OK|TOUCH|generation`. It is off by
default and synthetic: even enabled, Apply just emits
`EVENT|apply_level|number` and records a local commit, not a machine action.
A USB drop cancels a held pointer rather than synthesizing a click.

## Verify

The desktop test runs the ESP receiver with real LVGL. Configure the SDK
development pkg-config path and point CMake at an installed C++ SDK:

```sh
cmake -S firmware/tests -B /tmp/spectre-serial-test -DCMAKE_PREFIX_PATH=/path/to/stage-sdk
cmake --build /tmp/spectre-serial-test
ctest --test-dir /tmp/spectre-serial-test --output-on-failure
```

It covers exact length, CRC, stale generation, timeout, overflow, cable-drop
semantics and interrupted retry with exactly one deliberate local Apply.
A host test or ELF build does **not** prove physical touch or pixels. To
support a real display, identify the module/controller ICs, interface,
resolution, supply and logic voltage, touch controller, and exact board
schematic. Use the verified map and appropriate esp_lcd display/touch drivers;
signal LVGL flush complete only when a real transfer completes. Measure
rotation/color, touch calibration, heap high-water, update latency, and
cable resilience before claiming board support.
