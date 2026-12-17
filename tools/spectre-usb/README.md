# USB host · OpenUI Device Kit

A local Node.js host for the toolkit's ESP32-S3 headless LVGL demo. The host runs the official OpenUI parser; the board receives only validated Frame V1 snapshots and draws into its own framebuffer. The host does not configure a panel, flash hardware, open a serial port automatically, call a model, or write to GitHub.

## Run from the checkout

Use Node 22+ and npm. From the repository root:

```sh
npm ci --ignore-scripts
npm ci --prefix tools/spectre-usb
npm test --prefix tools/spectre-usb
```

The tests use a fake serial peer, not a physical board. For an end-to-end desktop check using the firmware's actual serial parser and real LVGL, install the desktop build dependencies, run `make deps`, then run `bash tools/spectre-usb/check-native.sh`. That check also never opens a serial port. For a real run, build and flash the [matching headless firmware](../../firmware/esp32s3/) using its setup guide, close any monitor sharing the device, then connect the ESP32-S3 board's **native USB** port with a data cable. Which connector is native USB varies by board. No external screen or touch wiring is needed for this verification.

```sh
npm run demo --prefix tools/spectre-usb -- --diagnose
# Replace the example path with the exact port listed for the connected board.
PORT=/dev/cu.usbmodem123
npm run demo --prefix tools/spectre-usb -- --port "$PORT" --probe
npm run demo --prefix tools/spectre-usb -- --port "$PORT"
```

`--diagnose` lists supported candidates and a next step. `--list` still prints just the JSON array of paths. Neither opens a serial port, and the host never chooses one automatically. An explicitly selected port must still appear in the current list before it can be opened. To check just that same port again after a transient disconnect, append `--probe-attempts 3` to `--probe`. The default is one attempt; retries send only HELLO and STATE. Wrong firmware/version, permissions, a busy port, or an unconfirmed open/close stop rather than retriggering an open. USB enumeration, opens, replies and closes have deadlines. Ctrl-C cancels without resuming or replaying anything. The port is closed on exit where the driver allows it.

A successful probe prints protocol 1, target identity and framebuffer dimensions. The keyless recovery fixture compares a complete baseline with an incomplete preview, explicitly interrupts that generation, verifies zero commits, and retries with a 15% default. If the board's firmware was explicitly built with the optional **bench pointer injection** enabled, add `--bench-touch` to verify that 70% survives the proposed 15% and one deliberate Apply produces one local commit. Without that opt-in flag, remapping an untouched slider to 15% is expected. Bench injection is not a claim about physical touch.

The JSON output includes framebuffer paint counts and the ESP-IDF heap measurements as reported by the board, the number of accepted frames, payload and wire byte counts, and the slowest serial acknowledgment. Fake tests prove transport behavior only; their counters are not hardware measurements. A USB connection confirms a headless LVGL run, not a physical TFT or its wiring.

## Historical public CI handoff

```sh
npm run demo --prefix tools/spectre-usb -- --port "$PORT" --public-ci
```

This optional offline replay feeds two observed public GitHub Actions receipts into different read-only frames. LVGL's `Validate pkg-config and CMake config` workflow failed on [run 3051](https://github.com/lvgl/lvgl/actions/runs/49826506098) and a later run on the same `master` branch [passed at run 3052](https://github.com/lvgl/lvgl/actions/runs/49832892132). These are separate runs, not an automatic rerun or evidence the toolkit fixed the failure. The host prints exact links without fetching accounts, posting, approving, or rerunning anything.

## USB framing (protocol 1)

Commands and replies are ASCII lines ending in LF. Treat generation tokens as opaque decimal values up to JavaScript's maximum safe integer; they may include a boot-epoch prefix. For replies the host tolerates trailing CR and ignores unrelated boot logs and unsolicited local Apply events; it checks the board's STATE counters directly. Send one command at a time and wait for its matching reply; never send a new chunk before its ACK.

| Host command | Target response |
| --- | --- |
| `HELLO` | `HELLO\|SPECTRE\|1\|480\|360\|esp32s3-headless` |
| `START\|document-id\|fresh` or `START\|document-id\|retry` | `OK\|START\|generation`; a retry needs the same interrupted document ID |
| `FRAME\|generation\|bytes\|crc32` | `OK\|FRAME\|generation` |
| `DATA\|generation\|offset\|hex` | `OK\|DATA\|next-offset` |
| `END\|generation` | `OK\|END\|generation` after frame validation |
| `FAIL\|generation` | `OK\|FAIL\|generation` |
| `PING\|generation` | `OK\|PING\|generation` during a receiving generation (optional keepalive; not used by this fast fixture) |
| `STATE` | `STATE\|generation\|phase\|level\|applied\|commits\|touched\|paints\|heap-free\|heap-min` |
| `TOUCH\|generation\|x\|y\|0/1` | Bench-only `OK\|TOUCH\|generation` |
| Rejected command | `ERR\|command\|reason` |

The frame limit is 8,192 decoded bytes and each DATA line carries at most 128 decoded bytes encoded as lowercase hex. Offsets start at zero. CRC32 is the IEEE/zlib CRC of the exact payload including the final LF, as eight lowercase hexadecimal digits. The embedded Frame V1 `END\|0` or `END\|1` is distinct from the USB frame envelope's END. Out-of-order or lost acknowledgments make the host abandon the session; it never assumes Apply succeeded. A target-side timeout covers a lost or interrupted upload. CRC is for transmission errors, not authentication.

This is a local bench protocol for one explicitly selected device, not a production remote-control surface. It only drives the composed LVGL simulator.

