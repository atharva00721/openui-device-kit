# First screen: BME280 room monitor

Type a known sensor name to generate a useful screen. **Nothing reads a sensor
or drives equipment.** This example recognizes `BME280`, `BME280 room monitor`,
and `BME280 environment monitor`. If you already use an ultrasonic sensor,
there is a separate [HC-SR04 distance recipe](./HC-SR04.md). BME280 converts a small, fixed replay into
OpenUI without an account, key, network call, or model. A different part, such
as BMP280, is not treated as BME280.

BME280 measures temperature, relative humidity, and pressure, per the
[Bosch Sensortec BME280 datasheet](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf).
The example's **22.4 C, 46% RH, and 1013.2 hPa** are seeded values, not a
measurement. The screen always says **SAMPLE REPLAY / NO SENSOR**.

## Get a local preview before connecting anything

Start in the repository root with Node.js 22+ and npm. Install the locked
JavaScript dependencies once; installation may download packages. You do
not need serial dependencies or an ESP32 for this part.

```sh
npm ci --ignore-scripts
npm run --silent setup -- generate --sensor 'BME280 room monitor' > room.oui
npm run setup -- validate room.oui
npm run setup -- send room.oui --dry-run
```

The `--silent` flag keeps npm's banner out of the OpenUI file. The default
`esp32s3-headless` layout is 480 × 360. The dry run returns the
complete frame digest and a confirmation token. **No port opens in any
of the commands above.** For an actual local LVGL preview, install a C and
C++17 compiler, Git, and Make, then run:

```sh
make deps
make -j4
npm run setup -- preview room.oui
```

Open the local URL printed by the command. Look for the sample banner,
three readouts, and the six-point humidity trace. Stop the loopback server
with Ctrl-C. Preview runs the 480 × 360 native desktop renderer even when
you select the compact recipe. It does not call an external service.

The [bundled replay](./bme280.replay.json) is enough for a second, deterministic
state. To display its first sample instead of the last:

```sh
node examples/first-run/recipe.mjs 'BME280 room monitor' --sample-index 0 > room-earlier.oui
```

The [sample replay schema](./bme280.replay.schema.json) specifies elapsed
milliseconds, Celsius, percent relative humidity, and hPa. The generator
also requires increasing offsets and rejects unknown fields or source
types. Range checks do not guarantee sensor accuracy. Pass a compatible local
JSON file with `--replay FILE`; it will still be labeled as replay. Future measured data would need a separate,
explicit adapter and provenance contract. This example does not generate
driver code or choose buses, addresses, pins, voltages, or wiring.

## Optional: check one explicitly chosen USB target

No device is needed to generate, validate, preview, or dry-run a layout.
The default headless target, `esp32s3-headless`, is for verifying USB and
the native renderer, **not visible glass**. The provisional physical-display
profile is the **Espressif ESP32-S3-EYE-MB v2.2 with its factory
ESP32-S3-EYE-SUB**, a 240 × 240 display with no touch in this workflow.
It is not a profile for a generic ESP32-S3 or an N16R8 board. See the
[firmware guide](../../firmware/esp32s3/) for the matching image and
verification limits. Generating for this profile proves only that the cards
fit in the tested native preview; no physical sensor or board is verified
by this guide. The EYE ID is a catalog and preview choice until compatible
display firmware has been provisioned and tested; the headless image does
not drive its screen.

```sh
npm run setup -- profiles
npm run --silent setup -- generate --sensor bme280 --display esp32-s3-eye-v2.2 > room-compact.oui
npm run setup -- validate room-compact.oui
```

The compact output uses three stacked readouts and leaves out the trace so
the screen needs no scrolling on a 240 × 240 viewport.

Only after the exact target and matching firmware are known, install the
local serial binding, attach the native USB connector using a data cable,
and close any monitor already using it:

```sh
npm ci --prefix tools/spectre-usb
npm run setup -- list
# Replace the example path with the exact native path for the intended board.
PORT=/dev/cu.usbmodem123
npm run setup -- doctor --port "$PORT" --display esp32s3-headless
npm run setup -- send room.oui --display esp32s3-headless --dry-run
# Replace the quoted placeholder with the actual token from this dry run.
npm run setup -- send room.oui --display esp32s3-headless --port "$PORT" --confirm 'TOKEN_FROM_DRY_RUN'
```

Use the same file and profile for dry run and send. A successful send confirms
one complete read-only frame. It does not flash firmware, probe GPIO,
apply an actuator setting, or contact a sensor. The host opens only the
explicit port. It rejects unsupported targets and firmware that does not
advertise the required read-only transfer capability. Never resend
automatically after a timeout or unreadable acknowledgment. Compatible firmware
keeps the previous layout if a replacement stops before committing. If the
final ACK is lost, the outcome is unknown until you check that same port.
The last layout lives in RAM and does not persist through a power cycle.

## If something does not work

| What you see | What to check |
|---|---|
| Unknown sensor or display | Run `npm run setup -- profiles` for display IDs. Use the exact BME280 or HC-SR04 name for a bundled recipe. Unsupported parts do not generate a best guess. |
| No suitable port | Choose the board's native USB connector and a data-capable cable. List again after reconnecting. On macOS expect `/dev/cu.usbmodem…`; on Linux expect `/dev/ttyACM…`. A USB-to-UART bridge is not the reference transport. |
| Port absent, busy, or permission denied | Close other monitors, then list again and check the exact device path. Resolve access for this one device through your intended OS setup; the tool does not alter permissions. |
| Wrong firmware, target identity, dimensions, or capabilities | Stop. Confirm the physical board, selected display ID and matching firmware guide. A similar connector or viewport is not enough. Do not use another port or another firmware automatically. |
| Wrong confirmation token | Re-run the dry run with that same file and display ID. Any change to the generated frame or profile can invalidate the token. |
| Transfer drops or final reply is unclear | Run `doctor` for the same selected port first. Read the visible/returned state. Re-run a dry run and send only if a new, deliberate update is needed. Do not try to resume an unknown partial transfer. |
| Preview could not find the renderer | Run `make deps` then `make -j4` from the repo root, and ensure `.build/panel` exists. This compiles desktop software only. |

For a local interruption demo, run `npm start -- --fault-demo` after building the
desktop renderer and open the printed loopback URL. The keyless recovery preview explains
why Apply stays locked until a retry finishes. This BME280 screen is
read-only and has no Apply control. Keep recovery experiments isolated
from a real sensor or equipment.

Verify the checked-in source generator without hardware:

```sh
node --test examples/first-run/recipe.test.mjs examples/first-run/setup-qa.test.mjs
```
