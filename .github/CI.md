# Build-only checks

The private `spectre-panel-v0.1` branch runs separate path-filtered checks.
Native verifies the lockfile-installed Node tests (including fake USB peers),
an installed Linux SDK linked and rendered from an isolated downstream project,
desktop recovery, and the real local LVGL USB receiver. The WASM job compiles
the SDK, bundles both browser apps, and runs the Node WASI and attention checks.
It does not start a graphical browser or download media. The existing ESP32
workflow still owns firmware builds. The [pinned upstream fixture audit](../tools/judge-proof/)
remains a separate local proof and benchmark, not a gate on every push.

Jobs cancel only older runs of the same workflow and branch. The checkout is
read-only and credentials are not retained. LVGL, Node, Actions revisions,
npm lockfile dependencies and the Linux x86-64 Zig wheel are pinned. Ubuntu
runner and compiler patch releases may change; these are reproducible source
and test inputs, not bitwise-reproducible binaries.

To repeat in a clean Linux checkout with C++17, CMake, pkg-config, Node 22+,
npm, Python/pip and Git:

```sh
bash .github/scripts/test-native.sh
bash .github/scripts/test-wasm.sh
```

The jobs do not deploy, upload artifacts, require project secrets, use a
connected device, or validate physical display output.
