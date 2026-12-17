# ESP32-S3 bench preflight

This is a **pinless, headless reference**. The PC sends validated Spectre Frame V1
snapshots over native USB. The ESP32-S3 runs the same LVGL core used by the
desktop and WASM demos; this profile discards flushed pixels. A different,
identified TFT/touch adapter is needed to see and touch a real panel.

## 1. Identify, without opening the serial port

Leave the display disconnected. When the Mac is available, record this before
and after plugging a known data cable into the **board's native USB** connector:

```sh
find /dev -maxdepth 1 -type c \( -name 'cu.usbmodem*' -o -name 'cu.usbserial*' -o -name 'cu.SLAB_USBtoUART*' \) -print | sort
system_profiler SPUSBDataType
```

This enumerates devices without opening a port or asking a board to reset. A
new modem port is a clue, not authorization to pick it automatically. Match
the **one** port that appeared with the exact physically connected board and
board schematic. Some dev boards have both a native connector and a USB–UART
bridge; the firmware's data path uses native USB CDC, although the board's
ROM loader may support another path. If nothing appears, stop at cable,
connector, or permission diagnosis. Do not open a monitor, toggle serial
lines, reset into download mode, or run a flash command to identify it.

[Espressif native USB Serial/JTAG guide](https://docs.espressif.com/projects/esp-idf/en/v5.4.4/esp32s3/api-guides/usb-serial-jtag-console.html)

## 2. Build and inspect offline

Activate ESP-IDF **v5.4.4** with ESP32-S3 tools. No target needs to be plugged
in for these commands. From the repository checkout:

```sh
git rev-parse HEAD
idf.py --version
make deps
test "$(git -C .deps/lvgl rev-parse HEAD)" = c016f72d4c125098287be5e83c0f1abed4706ee5
export IDF_TARGET=esp32s3
idf.py -C firmware/esp32s3 build
idf.py -C firmware/esp32s3 size
idf.py -C firmware/esp32s3 size-components
idf.py -C firmware/esp32s3 size-files
b=firmware/esp32s3/build
shasum -a 256 "$b/spectre_esp32s3.bin" "$b/bootloader/bootloader.bin" "$b/partition_table/partition-table.bin"
python -m esptool --chip esp32s3 image_info "$b/spectre_esp32s3.bin"
sed -n '/^Memory Configuration$/,/^Linker script and memory map$/p' "$b/spectre_esp32s3.map"
```

Save the commit, hashes, linker map, and size reports with the test result.
For a future display profile compare its build to the headless reference using
[IDF's size diff/report tools](https://docs.espressif.com/projects/esp-idf/en/v5.4.4/esp32s3/api-guides/tools/idf-size.html#comparing-two-binaries).

[Verified compact-SDK CI build](https://github.com/atharva00721/spectre-panel/actions/runs/50029744432):
**502,240 bytes** for the app image; 52% free in the 1 MiB app slot. The
headless flash map configures 4 MiB and does not need PSRAM. A larger flash chip
does not change the configured map. This does not prove a physical boot.

## 3. Interpret RAM correctly

The report's dedicated **16 KiB IRAM** row is **16,383 bytes used**:
15,356 bytes text and 1,027 bytes vectors. This is not the entire executable
memory budget. The [ESP32-S3 linker script](https://raw.githubusercontent.com/espressif/esp-idf/v5.4.4/components/esp_system/ld/esp32s3/memory.ld.in)
spans this prefix and the shared D/IRAM bank with `iram0_0_seg`. Another
44,131 bytes of text already sits in shared D/IRAM alongside 20,784 bytes BSS
and 10,836 bytes data. Shared D/IRAM has **266,009 bytes statically unallocated**.
Code and data draw from that same physical capacity; do not count it twice,
equate it to startup heap, or treat PSRAM as a substitute for required IRAM.

A future small SPI TFT should start with one internal DMA-capable RGB565 strip
(10 rows = **4,800 B at 240 px** or **6,400 B at 320 px**), a queue depth of one,
and no full-frame copy. Keep normal rendering code flash-resident and do not
change cache sizes or mark the whole graphics stack IRAM-safe. Leave
cache-disabled flash writes out of the first display bench scope. If the
profile later needs a cache-disabled ISR, audit callback code/data placement
and link-map impact explicitly. Compare archive/file sizes, then measure
minimum free internal heap and largest free DMA-capable block under worst-case
screen changes, drag, and reconnect on a verified board. The 32-bit alignment
and multiple-of-four DMA rule applies to each transfer; test odd dirty areas
with a correctly packed/aligned copy or controller-appropriate expansion.

[ESP-IDF SPI DMA requirements](https://docs.espressif.com/projects/esp-idf/en/v5.4.4/esp32s3/api-reference/peripherals/spi_master.html#write-and-read-phases)
· [ESP-IDF RAM and IRAM guidance](https://docs.espressif.com/projects/esp-idf/en/v5.4.4/esp32s3/api-guides/performance/ram-usage.html)

## 4. What still needs the exact board

- Board/module make, SKU and revision; schematic/native USB connector; confirmed
  chip, actual flash/PSRAM and whether existing firmware/data must be preserved.
- TFT PCB/module SKU and controller, display/touch interface and host voltage,
  supply/backlight limits, resolution/orientation and internal GRAM offsets.
  Screen dimensions alone do not determine compatible pins.
- Touch controller and interface if present; reset/IRQ/address requirements,
  verified pin map with USB, boot straps, and flash/PSRAM reservations.

Do not run even a chip/flash ID command until explicitly allowed to reset that
identified board: bootloader probes may interrupt its current app although
they do not write flash. Stop if secure boot/encryption or a needed existing
installation prevents a straightforward approved recovery. Obtain explicit
permission for the actual write to that exact port, retain a known restore
path, and never auto-select a serial port or run an erase-and-reflash on
unknown hardware. This preflight performs no device write.

## 5. Hardware profile acceptance

Add it as opt-in without touching default headless GPIO or boot behavior.
Use the selected LVGL `Viewport` and a driver sink that owns one DMA transfer
at a time. Convert LVGL's inclusive dirty rectangle into the panel driver's
exclusive end coordinates. Keep the pixels alive until a real
`on_color_trans_done`; a queued request is not completion. The documented
thread-safe LVGL flush-ready callback is the only LVGL operation to consider
from that ISR. Do not initialize, read I²C, render, or mutate widget state there.
Never recycle the buffer on a timeout without confirming the driver has
stopped using it.

Before wiring, a fake driver must verify edge coordinates, odd widths and
buffer lengths, exactly one flush-ready on delayed completion, rejection of
new submissions while busy, and cancellation without a late completion
reusing a buffer. Also rerun the headless/compact LVGL tests. Real board proof
still needs color order and offsets, orientation, touch calibration, heap
high-water, and loss/retry while a pointer is down.

[ESP-IDF SPI LCD controller and completion callback](https://docs.espressif.com/projects/esp-idf/en/v5.4.4/esp32s3/api-reference/peripherals/lcd/spi_lcd.html)
· [LVGL threading rules](https://lvgl.io/docs/open/9.4/details/integration/overview/threading)
