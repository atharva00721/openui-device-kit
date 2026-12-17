import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decoder } from '../../renderer.mjs';
import { bme280Source, generateStarter, readReplay, resolveSensor, verifyReplay } from './recipe.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const frame = source => decoder()(source,true);
const run = (...args) => spawnSync(process.execPath,[fileURLToPath(new URL('./recipe.mjs',import.meta.url)),...args],
  { encoding:'utf8', timeout:2000 });

test('known sensor reports only environmental readings, with replay label, native frames and no actions',()=>{
  for(const query of ['BME280',' bme280  room monitor ','BME280 Environment Monitor'])
    assert.equal(resolveSensor(query),'bme280');
  const large=generateStarter('BME280 room monitor');
  const small=generateStarter('BME280 environment monitor',{compact:true});
  assert.equal(large,read('./bme280.oui'));
  assert.equal(small,read('./bme280-compact.oui'));
  for(const text of [large,small]){
    const out=frame(text);
    assert.match(out,/^BEGIN\|BME280 MONITOR\nCOMPOSE\n/);
    assert.match(out,/TEXT\|SAMPLE REPLAY \/ NO SENSOR\|0/);
    assert.match(out,/READOUT\|TEMPERATURE\|22\.4\| C/);
    assert.match(out,/READOUT\|HUMIDITY \(RH\)\|46\|%/);
    assert.match(out,/READOUT\|PRESSURE\|1013\.2\| hPa/);
    assert.doesNotMatch(out,/(?:^|\n)(?:LEVEL|APPLY|INERT)\|/);
    assert.match(out,/END\|1\n$/);
  }
  assert.match(frame(large),/^HISTORY\|RELATIVE HUMIDITY TRACE \(%\)\|43\|44\|45\|47\|48\|46$/m);
  assert.doesNotMatch(frame(small),/^HISTORY\|/m);
});

test('replay position updates readings deterministically with no device calls',()=>{
  const later=bme280Source({index:3}), earlier=bme280Source({index:0});
  assert.notEqual(later,earlier);
  assert.match(frame(earlier),/READOUT\|HUMIDITY \(RH\)\|43\|%/);
  assert.match(frame(later),/READOUT\|HUMIDITY \(RH\)\|47\|%/);
  assert.match(frame(earlier),/HISTORY\|RELATIVE HUMIDITY TRACE \(%\)\|43\n/);
  assert.match(frame(later),/HISTORY\|RELATIVE HUMIDITY TRACE \(%\)\|43\|44\|45\|47\n/);
  for(const invalid of [-1,6,1.2,'0',NaN,Infinity])assert.throws(()=>bme280Source({index:invalid}),/sample index/);
  assert.throws(()=>bme280Source({replay:null}),/sample-replay/);
});

test('unknown sensor and malformed data fail closed (no source bytes)',()=>{
  for (const query of ['BMP280','BME280 start motor','BME280; anything','',null])assert.throws(()=>resolveSensor(query),/Unknown sensor/);
  const mutate=(modify)=>{
    const replay=readReplay();modify(replay);
    assert.throws(()=>verifyReplay(replay));
  };
  mutate(r=>r.schema='spectre.unknown');
  mutate(r=>r.source='live');
  mutate(r=>r.samples[0].elapsedMs=1);
  mutate(r=>r.samples[2].elapsedMs=1000);
  mutate(r=>r.samples[0].temperatureC=Infinity);
  mutate(r=>r.samples[0].temperatureC=86);
  mutate(r=>r.samples[0].humidityRhPct='50');
  mutate(r=>r.samples[0].humidityRhPct=101);
  mutate(r=>r.samples[0].pressureHpa=100);
  mutate(r=>r.samples[0].action='send');
  mutate(r=>r.samples=Array(19).fill(r.samples[0]));
  mutate(r=>delete r.samples[0].temperatureC);
  for(const args of [['BMP280'],['BME280','--sample-index','-1'],['BME280','--replay','./not-a-file.json']]){
    const result=run(...args);
    assert.equal(result.status,2);
    assert.equal(result.stdout,'');
    assert.ok(result.stderr);
  }
  const result=run('bme280 room monitor','--compact');
  assert.equal(result.status,0);
  assert.equal(result.stdout,read('./bme280-compact.oui'));
  assert.equal(result.stderr,'');
});
