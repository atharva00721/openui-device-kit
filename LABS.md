# Labs: experimental device tooling and story exhibits

This directory index covers experimental tooling, firmware, and browser exhibits that live in this repository alongside the core native LVGL renderer. **They are not part of the renderer quickstart** and carry the following status:

- **ESP32-S3 firmware is headless and discards pixels.** It has been compiled and linked in ESP-IDF CI, and its serial receiver is tested on desktop against LVGL, but **no physical display or board test has been done**.
- **Sensor data is replay or supplied JSON, not live.** The recipes and setup CLI do not read hardware sensors, detect wiring, or flash devices.
- **Browser exhibits use synthetic data in WebAssembly.** They do not connect to accounts, sensors, or physical equipment.

For the core renderer quickstart, CLI, and C++17 embedding guide, see [README.md](README.md).

## Tools and examples

### Device setup, sensor tools, and Pump Bench

- **[Device setup docs](web/site/docs/index.html)** (hosted walkthrough: [spectre-panel.vercel.app/docs/](https://spectre-panel.vercel.app/docs/)). Full-project examples, CI, and sensor tools are separate from the renderer quickstart. A simulator or device preflight is not physical hardware verification.
- **[Independent Pump Bench C++ SDK example](sdk/examples/sensor/)**. Demonstrates linking `Spectre::Panel` with a synthetic pressure scenario and local alarm threshold.

## Directories

### Sensor recipes and setup CLI

- [examples/first-run/](examples/first-run/) — BME280 room monitor ([README](examples/first-run/README.md)) and HC-SR04 distance monitor ([HC-SR04.md](examples/first-run/HC-SR04.md)) recipes using seeded replay or supplied local JSON snapshots.
- [tools/spectre-setup/](tools/spectre-setup/) — Local setup CLI ([README](tools/spectre-setup/README.md)) for generating, validating, previewing, and dry-running read-only sensor layouts (`npm run setup`).

### USB host / installer

- [tools/spectre-usb/](tools/spectre-usb/) — Local Node.js USB serial host ([README](tools/spectre-usb/README.md)) for sending validated Frame V1 snapshots to an explicitly selected port running matching headless firmware.

### ESP32-S3 headless firmware

- [firmware/esp32s3/](firmware/esp32s3/) — ESP-IDF reference firmware ([README](firmware/esp32s3/README.md)) that hosts the C++ SDK over native USB CDC, counts LVGL flushes, and discards pixels.
- [firmware/tests/](firmware/tests/) — Desktop CTest suite exercising the firmware's serial protocol and receiver against LVGL without hardware.

### Story exhibits and browser demos

- [web/exhibits/](web/exhibits/) — Static scene capture and exhibit sources ([web/EXHIBITS.md](web/EXHIBITS.md)).
- [web/attention/](web/attention/) — Needs me / Attention Desk queue logic and public GitHub Actions CLI ([web/ATTENTION.md](web/ATTENTION.md)).
- [web/site/examples/pump-bench/](web/site/examples/pump-bench/) — Browser Pump Bench exhibit (synthetic pressure scenarios).
- [web/site/examples/departures/](web/site/examples/departures/) — Browser Departure Board exhibit (fictional read-only feed).
- [web/site/attention/](web/site/attention/) — Browser Attention Desk exhibit (synthetic replay queue).
- [web/site/docs/](web/site/docs/) — Device setup walkthrough page.
