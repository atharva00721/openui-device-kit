import { constants, openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { hcsr04Source, readDistanceInput } from './hc-sr04.mjs';
export { hcsr04Source, readDistanceInput } from './hc-sr04.mjs';

const seed = new URL('./bme280.replay.json', import.meta.url);
const aliases = new Map([
  ['bme280','bme280'],['bme280 room monitor','bme280'],['bme280 environment monitor','bme280'],
  ['hc-sr04','hc-sr04'],['hc-sr04 distance monitor','hc-sr04'],['hc-sr04 presence monitor','hc-sr04'],
]);
const keys = (value, fields) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === fields.length &&
  fields.every(field => Object.hasOwn(value, field));
const bounded = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const show = n => String(Math.round(n * 10) / 10); // one decimal on the display, not a precision claim

export function resolveSensor(query) {
  const key = typeof query==='string'&&query.length<=64 ? query.trim().replace(/\s+/g,' ').toLowerCase() : '';
  const sensor=aliases.get(key);
  if (!sensor) throw Error('Unknown sensor recipe. Try "BME280 room monitor" or "HC-SR04 distance monitor". No layout was generated.');
  return sensor;
}

export function verifyReplay(value) {
  if (!keys(value, ['schema','source','samples']) || value.schema !== 'spectre.bme280.replay.v1' ||
      value.source !== 'sample-replay' || !Array.isArray(value.samples) ||
      !value.samples.length || value.samples.length > 18)
    throw Error('Expected spectre.bme280.replay.v1 sample-replay with 1 to 18 samples.');
  let last = -1;
  for (let i = 0; i < value.samples.length; i++) {
    const row = value.samples[i];
    if (!keys(row, ['elapsedMs','temperatureC','humidityRhPct','pressureHpa']))
      throw Error('Replay sample ' + i + ' must have elapsedMs, temperatureC, humidityRhPct, pressureHpa only.');
    if (!Number.isSafeInteger(row.elapsedMs) || !(i ? row.elapsedMs > last : row.elapsedMs === 0) ||
        row.elapsedMs > 3_600_000)
      throw Error('Replay offsets must start at 0 and increase, in milliseconds up to 3,600,000.');
    if (!bounded(row.temperatureC,-40,85) || !bounded(row.humidityRhPct,0,100) ||
        !bounded(row.pressureHpa,300,1100))
      throw Error('Replay sample ' + i + ' is outside the accepted temperature, humidity, or pressure range.');
    last = row.elapsedMs;
  }
  return value.samples;
}

export function readReplay(path = seed) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 16_384)
      throw Error('Choose a replay JSON file of at most 16 KiB.');
    const data = Buffer.alloc(16_385);
    let used = 0;
    while (used < data.length) {
      const count = readSync(fd,data,used,data.length-used,null);
      if (!count) break;
      used += count;
    }
    if (used > 16_384) throw Error('Choose a replay JSON file of at most 16 KiB.');
    return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(data.subarray(0,used)));
  } finally {
    closeSync(fd);
  }
}

export function bme280Source({ compact = false, index, replay } = {}) {
  if (typeof compact !== 'boolean') throw Error('compact must be true or false.');
  const series = verifyReplay(replay === undefined ? readReplay() : replay);
  const i = index ?? series.length - 1;
  if (!Number.isSafeInteger(i) || i < 0 || i >= series.length)
    throw Error('Choose a sample index between 0 and ' + (series.length - 1) + '.');
  const { temperatureC, humidityRhPct, pressureHpa } = series[i];
  const root = compact
    ? 'root = Stack([notice, temp, humidity, pressure], "column", "xs", "BME280 MONITOR")'
    : 'root = Stack([notice, readings, trace], "column", "m", "BME280 MONITOR")';
  const lines = [
    root,
    'notice = TextContent("SAMPLE REPLAY / NO SENSOR", "small-heavy")',
    'temp = Readout("TEMPERATURE", ' + show(temperatureC) + ', " C")',
    'humidity = Readout("HUMIDITY (RH)", ' + show(humidityRhPct) + ', "%")',
    'pressure = Readout("PRESSURE", ' + show(pressureHpa) + ', " hPa")',
  ];
  if (!compact) lines.push(
    'readings = Card([temp, humidity, pressure], "outline", "row", "m")',
    'trace = History("RELATIVE HUMIDITY TRACE (%)", [' +
      series.slice(0,i+1).map(sample => Math.round(sample.humidityRhPct)).join(', ') + '])',
  );
  return lines.join('\n') + '\n';
}

export function generateStarter(query, {tiny=false,snapshot,compact=false,index,replay} = {}) {
  const sensor=resolveSensor(query);
  if(sensor==='hc-sr04'){
    if(index!==undefined||replay!==undefined)throw Error('Use a single HC-SR04 snapshot with --readings, never a BME280 replay series.');
    return hcsr04Source({tiny,snapshot});
  }
  if(tiny)throw Error('The BME280 recipe needs the 240×240 or 480×360 preview; 128×64 supports the HC-SR04 recipe.');
  if(snapshot!==undefined)throw Error('--readings is for the HC-SR04 recipe only.');
  return bme280Source({compact,index,replay});
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { positionals, values } = parseArgs({allowPositionals:true,options:{
      compact:{type:'boolean'}, tiny:{type:'boolean'}, 'sample-index':{type:'string'}, replay:{type:'string'},
      readings:{type:'string'}, help:{type:'boolean'},
    }});
    if (values.help) {
      console.log('Usage: node examples/first-run/recipe.mjs "BME280 room monitor" [--compact] [--sample-index 0] [--replay FILE]');
      console.log('   or: node examples/first-run/recipe.mjs "HC-SR04 distance monitor" [--tiny] [--readings FILE|-]');
    } else {
      if (positionals.length !== 1) throw Error('Give one quoted sensor name, such as "BME280 room monitor".');
      const index = values['sample-index'] === undefined ? undefined :
        /^(0|[1-9]\d*)$/.test(values['sample-index']) ? Number(values['sample-index']) : NaN;
      const sensor=resolveSensor(positionals[0]);
      if(sensor!=='hc-sr04'&&values.readings!==undefined)throw Error('--readings is for the HC-SR04 recipe only.');
      if(sensor==='hc-sr04'&&(index!==undefined||values.replay!==undefined))
        throw Error('Use --readings for a single HC-SR04 snapshot.');
      const replay = values.replay ? readReplay(values.replay) : undefined;
      const snapshot = values.readings === undefined ? undefined : await readDistanceInput(values.readings);
      process.stdout.write(generateStarter(positionals[0], { compact:values.compact, tiny:values.tiny, index, replay, snapshot }));
    }
  } catch(e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
