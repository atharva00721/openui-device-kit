// Pure replay clock: advance even when the recorder has no rows.
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
const seconds = n => Number.isSafeInteger(n) && n >= 0 && n <= 600;
const quantity = n => Number.isFinite(n) && n >= 0 && n <= 9999 && Number.isInteger(n * 10);
export function validateLog(log) {
  if (!log || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(log.startUtc) ||
      !Number.isFinite(Date.parse(log.startUtc)) ||
      new Date(log.startUtc).toISOString() !== log.startUtc.replace('Z', '.000Z'))
    throw Error('startUtc must be a real UTC timestamp, e.g. 2026-01-01T09:41:00Z.');
  if (!seconds(log.endSec) || !seconds(log.staleAfterSec) || !log.staleAfterSec ||
      !Array.isArray(log.samples) || !log.samples.length || log.samples.length > 601)
    throw Error('Expected up to 601 samples, endSec 0..600 and staleAfterSec 1..600.');
  let previous = -1;
  for (const row of log.samples) {
    if (!row || !seconds(row.sec) || row.sec <= previous || row.sec > log.endSec ||
        typeof row.running !== 'boolean' || !quantity(row.pressureKpa) || !quantity(row.flowLpm))
      throw Error('Expected increasing sample seconds, a running boolean, and finite in-range readings.');
    previous = row.sec;
  }
  return log;
}
export async function readLog(path = new URL('./synthetic.json', import.meta.url)) {
  const f = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = await f.stat();
    if (!stat.isFile() || stat.size > 65536) throw Error('Use a local JSON file up to 64 KiB.');
    const bytes = Buffer.alloc(65537);
    let used = 0;
    while (used < bytes.length) {
      const { bytesRead } = await f.read(bytes, used, bytes.length-used);
      if (!bytesRead) break;
      used += bytesRead;
    }
    if (used > 65536) throw Error('Use a local JSON file up to 64 KiB.');
    return validateLog(JSON.parse(bytes.subarray(0,used).toString('utf8')));
  } finally { await f.close(); }
}
export function atSecond(log, sec) {
  if (!seconds(sec) || sec > log.endSec) throw Error('Replay clock outside log.');
  const i = log.samples.findLastIndex(s => s.sec <= sec);
  const last = log.samples[i] ?? null;
  const nowUtc = new Date(Date.parse(log.startUtc) + sec * 1000).toISOString().slice(11, 19);
  const age = last ? sec - last.sec : null;
  const lastUtc = last ? new Date(Date.parse(log.startUtc) + last.sec * 1000).toISOString().slice(11, 19) : null;
  const stale = last && age >= log.staleAfterSec;
  // Recovery is shown for the first fresh sample interval following an observed stale interval.
  const recovered = i > 0 && last.sec - log.samples[i-1].sec > log.staleAfterSec;
  const state = !last ? 'Waiting for first reading' : stale ? 'Readings stopped' :
    recovered ? 'Readings resumed' : last.running ? 'Running' : 'Stopped';
  return { nowUtc, lastUtc, last, age, state, stale: Boolean(stale) };
}
export function panelSource({nowUtc, lastUtc, last, state, stale, age}) {
  const show = (name, value, weight='small') => name+' = TextContent('+JSON.stringify(value)+', "'+weight+'")';
  const hasReading = Boolean(last && !stale);
  return [
    'root = Stack([origin, status, detail, readouts, lastSeen], "column", "s", "PUMP 01 / TELEMETRY")',
    show('origin', 'SYNTHETIC REPLAY / '+nowUtc+' UTC'),
    'status = Badge("'+state+'", "'+(stale?'warning':!last?'neutral':'success')+'")',
    show('detail', !last?'No sample yet.':stale?'Pump status unknown. Values are not current.':
      'Last reported pump state: '+(last.running?'running':'stopped')+'.', 'medium-heavy'),
    hasReading ? 'readouts = Card([pressure, flow], "outline", "row", "m")' : show('readouts', 'Pressure: -- kPa   /   Flow: -- L/min'),
    ...(hasReading ? ['pressure = Readout("PRESSURE", '+last.pressureKpa+', " kPa")',
                      'flow = Readout("FLOW", '+last.flowLpm+', " L/min")'] : []),
    show('lastSeen', last?'Last sample: '+lastUtc+' UTC / '+age+'s ago':'Last sample: none'),
  ].join('\n')+'\n';
}
