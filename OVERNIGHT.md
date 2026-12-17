# Overnight renderer report

- Base on GitHub: `9bbb15b452019164b9af2e696fc733bf1c17e6ca`.
- Verified renderer code: `4db6486aff57f20cdadf75947218b4b96dff41ff` (the parent of this report commit).
- Branch: [overnight](https://github.com/atharva00721/spectre-panel/tree/overnight). The branch tip includes this report; run `git rev-parse HEAD` for its exact SHA. No `main` write was part of this work.

## Commits

- `a7335f4a7` Keep the overnight branch out of Vercel deployments
- `f59e3826b` Make the renderer quickstart reproducible from source
- `483d122ee` Render Tag, TagBlock, Callout, and CodeBlock natively
- `11ebbeb95` Assert specific rejection of forms and remote images in judge proof
- `dab8d91ec` Keep long static labels inside their native rows
- `59b7fa2df` Explain renderer rejections without changing the displayed frame
- `c1750a024` Compare the stable LVGL framebuffer after rejected input
- `76eafd67a` Make interrupted streaming visible in the renderer demos
- `c71298e59` Bundle five native OpenUI examples in the playground
- `a2a26bd7d` Exercise transactional resilience with 2000 deterministic mutations
- `1fb26722d` Remove the superseded fault simulator path
- `0aa0f8886` Document native SDK setup and verified LVGL options
- `4db6486af` Put the renderer quickstart, supported scope, and examples first
- This report (documentation only).

## What changed

| Task | Changes and locations |
| --- | --- |
| 0–1. Baseline and first run | The clean Linux x64 build no longer needs the production MP4. `Makefile`, `web/build.sh`, and `web/README.md` explain local build and optional video. `demo.mjs`, `bin/openui-lvgl.mjs`, and their tests cover root and subcommand help without opening an input file or starting a listener. |
| 2. Renderer coverage | `renderer.mjs`, `sdk/src/panel.cpp`, and `sdk/CONTRACT.md` add native Tag, TagBlock, static Callout, and bounded CodeBlock in flat and composed layouts. Long labels remain within their visual rows. The judge proof checks exact rejection of Forms and remote images, and separately proves native rendering of the unmodified upstream Tag document. |
| 3. Errors | `renderer.mjs`, `web/core.mjs`, and `web/playground.mjs` name the offending component, field, limit, or unsupported feature. Eight error classes were checked against the previous LVGL framebuffer. A rejected edit does not cancel a valid stream already underway. |
| 4. Streaming | `web/site/playground/`, `web/playground.mjs`, and `tools/renderer-judge/desktop.mjs` show playback speeds and an ordered recovery trace. The sample retries with 15% without overwriting a custom document. Native proof: edit to 70% before completion, cut with Apply locked and zero commits, retry and retain 70%, then commit it once on click. |
| 5. Examples | Five new `examples/*.oui` documents: station status, release checklist, fan settings, incident summary, and service handoff. `examples.test.mjs` validates the top-level set; `web/playground-examples-smoke.mjs` drives each picker document into LVGL WASM. Bundled picker files need no request at runtime. |
| 6. Robustness | `robustness.test.mjs` and `sdk/tests/robustness_test.cpp` run 1,000 deterministic cases each. Malformed native frames must leave the previous tree intact. Flat output no longer drops valid compact rows, and oversized partial frames are never submitted. The existing 8,192-byte frame, 4,096-byte record, and inline-only PNG boundaries remain. |
| 7. Cleanup | Removed the unreachable alternative fault simulator in `demo.mjs`. Kept the authoritative native judge demo, live retry, and existing setup-preview routes. |
| 8. Docs | `README.md` starts with a runnable recipe, then component scope, example links, and limits. `docs/embed.md` and `sdk/README.md` explain the LVGL build options, callback lifetime, and CMake integration. `CHANGELOG.md` lists the release changes. |

## Verification

Linux x64, Node 22.22.3, Zig 0.13.0, CMake 4.5.1, and LVGL 9.4.0 pinned at `c016f72d4c125098287be5e83c0f1abed4706ee5`. The verification environment provided a writable npm cache and ran Node without the cloud shell’s optional experimental proxy switch. No source test assertion was removed or relaxed for that switch.

| Command | Result |
| --- | --- |
| `npm ci --ignore-scripts` | Pass from a clean tracked checkout |
| `make deps && make -j4` | Pass; built native LVGL host |
| `bash web/build.sh` | Pass from a clean checkout without a bundled video |
| `(cd web && npm test)` | 11 Node checks, zero failures/skips; real WASM recovery, attention, and all 9 picker examples also passed |
| `node --test` | 105 tests passed; 0 failed, skipped, or cancelled |
| `node native-smoke.mjs && node native-live.mjs` | Pass; real native LVGL input, one deliberate Apply, and failure/retry |
| `cmake -S . -B <build> -DSPECTRE_BUILD_TESTS=ON`, `cmake --build <build>`, `ctest --test-dir <build> --output-on-failure` | 3/3 SDK checks with a separately built pinned LVGL install |
| `bash .github/scripts/test-native.sh` | Pass on the final code tree from the clean checkout; 3/3 SDK, 1/1 serial-peer CTest, downstream example, and native smoke/layout/live scripts |
| Local headless Chromium | Real WASM on desktop and at 390 px wide; speed settings, event log, all 9 picker examples, deep links, preserved previous frame on errors, and one local Apply after retry. No outbound requests during the checked Playground flows. |
| Pinned native evidence harness | 6 of 59 unchanged fixtures pass the strict audited subset; 53 explicitly excluded and no projected failures. The unchanged Tag document renders with matching native pixels in all three chunking modes, but its serialization requirement remains excluded. The contest starter also passes separately. |

## Decisions and limits

- Kept the official parser and native LVGL. Added official positional component shapes where they fit the bounded renderer rather than inventing broad compatibility names. Reactive state, forms, mutations, external actions, and full styling are still out.
- Used a standalone snapshot whose Git tree matched the private remote because the runner could not use an authenticated shell clone. GitHub branch writes were fast-forward only; each code milestone passed the full gate first. The branch’s Vercel Git guard applies only to `overnight`.
- No provider/API credentials were needed. No package publishing, repo visibility change, deployment, hardware flashing, or contest submission was done.
- Not verified: a physical display/ESP32, current firmware compilation with the added widgets, macOS on the final tree, general upstream conformance, or judge access to the private repository. No public link was created for these changes.

## Remaining issues, in judging order

1. **Judge access and video.** A judge needs source they can actually open and a walkthrough of the current recovery demo. Keep that on hold until approved.
2. **Strict coverage.** Four additional native widgets are useful, but the pinned audit still reports 6/59. Expand measured coverage of unchanged sources rather than claiming unsupported features.
3. **Cross-platform first run.** The independent cold Linux run is verified. Repeat the same README on macOS if that is the review environment.

## Suggested merge order

First-run and judge-proof corrections, then native components and diagnostics, then streaming and the example gallery, then robustness, cleanup, and docs. The branch-only Vercel guard and this work log are not renderer requirements. No merge is recommended before review, and a future production deployment is a separate decision.
