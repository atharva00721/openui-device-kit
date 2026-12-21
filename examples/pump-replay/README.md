# When the pump feed goes quiet

A screen that still says “running” after the sensor goes quiet looks reassuring for the wrong reason. This read-only desktop replay shows how to tell **no new data** from **a stopped pump**. The OpenUI source goes through the real parser and native C++ LVGL 480×360 framebuffer; the browser only displays the pixels.

From the repo root, using Node 22+ and the [native build prerequisites](../../README.md):

```sh
npm ci --ignore-scripts
make deps && make -j4
npm start -- --pump-replay
```

Open http://127.0.0.1:4173. The replay starts when the viewer opens; **Replay log** starts it again when it finishes.

| Replay time (UTC) | What you see |
| --- | --- |
| 09:41:04 | Pump reports running: 184 kPa at 24 L/min. |
| 09:41:07 | Three seconds without a sample. Both numbers become dashes. The screen keeps the last valid time, 09:41:04, and says the pump state is unknown. |
| 09:41:12 | A new sample arrives: 181 kPa, 22 L/min. “Readings resumed” means the **data** returned, not that the pump restarted. |

## Change the recording

Copy [synthetic.json](synthetic.json), edit it, then run `npm start -- --pump-replay ./my-log.json`. Use synthetic/demo data. This mode always marks the display as **SYNTHETIC REPLAY**. No board, API key, live sensor, pump actuator or remote service is involved.

- `startUtc`: ISO UTC start time (whole seconds, ending in Z).
- `endSec`: inclusive last replay second, 0–600. The clock advances each second even if there are no samples.
- `staleAfterSec`: mark the feed stale when age **reaches** this threshold (1–600). A new sample at the same second takes precedence.
- `samples`: 1–601 rows, strictly increasing integer `sec` from 0 to `endSec`. Each row has a boolean `running` from the simulated pump and numeric `pressureKpa` and `flowLpm` (0–9999, up to one decimal). Zero is a reading; a missing row is not. File limit: 64 KiB.

`node --test examples/pump-replay/replay.test.mjs` checks the threshold, timestamps, missing data and document generation. After building LVGL, `node examples/pump-replay/native-check.mjs` runs the viewer against the built binary and checks the framebuffer and replay behavior.
