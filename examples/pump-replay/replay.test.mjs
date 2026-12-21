import test from 'node:test';
import assert from 'node:assert/strict';
import { decoder } from '../../renderer.mjs';
import { atSecond, panelSource, readLog, validateLog } from './replay.mjs';

const log = await readLog();
test('at the inclusive stale boundary the last timestamp freezes and both numeric readings disappear', () => {
  const frame = sec => decoder()(panelSource(atSecond(log, sec)), true);
  assert.match(frame(6), /BADGE\|Running\|success/);
  assert.match(frame(6), /READOUT\|PRESSURE\|184\| kPa/);
  assert.match(frame(7), /BADGE\|Readings stopped\|warning/);
  assert.match(frame(11), /Last sample: 09:41:04 UTC \/ 7s ago/);
  assert.doesNotMatch(frame(7), /READOUT\||APPLY\||LEVEL\|/);
  assert.match(frame(12), /BADGE\|Readings resumed/);
  assert.match(frame(12), /READOUT\|FLOW\|22\| L\/min/);
  assert.match(frame(14), /BADGE\|Running/);
  for(let s=0; s<=log.endSec; s++) assert.match(frame(s), /SYNTHETIC REPLAY/);
});
test('no first reading, true zero, reported stop, and on-time samples are distinct from dropout', () => {
  const custom = validateLog({...log, samples: [
    {sec:2,running:false,pressureKpa:0,flowLpm:0}, {sec:5,running:true,pressureKpa:1,flowLpm:1}]});
  assert.equal(atSecond(custom,0).state, 'Waiting for first reading');
  assert.equal(atSecond(custom,0).lastUtc, null);
  assert.match(decoder()(panelSource(atSecond(custom,2)),true), /READOUT\|FLOW\|0\| L\/min/);
  assert.equal(atSecond(custom,2).state, 'Stopped');
  assert.equal(atSecond(custom,5).state, 'Running');
  assert.equal(atSecond(custom,14).state, 'Readings stopped');
});
test('rejects malformed, oversized and ambiguous clocks; samples must be finite and ordered', () => {
  for (const change of [
    {startUtc:'2026-02-31T00:00:00Z'}, {staleAfterSec:0}, {endSec:601},
    {samples:[]}, {samples:[...log.samples].reverse()}, {samples:[log.samples[0],log.samples[0]]},
    ...[{flowLpm:-1},{running:'yes'},{pressureKpa:Infinity},{sec:15}].map(x=>({samples:[{...log.samples[0],...x}]}))
  ]) assert.throws(()=>validateLog({...log,...change}));
  assert.throws(()=>atSecond(log,-1));
});
