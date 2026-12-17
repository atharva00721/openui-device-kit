import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decoder } from '../../renderer.mjs';
import { generateStarter, resolveSensor, readDistanceInput } from './recipe.mjs';
import { hcsr04Source, verifyDistanceSnapshot } from './hc-sr04.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const seed=JSON.parse(read('./hc-sr04.replay.json'));
const frame=source=>decoder()(source,true);
const recipe=fileURLToPath(new URL('./recipe.mjs',import.meta.url));
const pipe=(data)=>({stdin:Readable.from([data])});

test('known phrase generates the checked-in native layouts, stays read-only, and preserves BME280',()=>{
  for(const name of ['HC-SR04',' hc-sr04 DISTANCE monitor ', 'HC-SR04 presence monitor'])
    assert.equal(resolveSensor(name),'hc-sr04');
  for(const tiny of [false,true]){
    const source=generateStarter('HC-SR04 distance monitor',{tiny});
    assert.equal(source,read(tiny?'./hc-sr04-tiny.oui':'./hc-sr04.oui'));
    const out=frame(source);
    assert.match(out,/READOUT\|DISTANCE\|42\.6\| cm/);
    assert.match(out,tiny?/TEXT\|REPLAY \/ NEAR/:/TEXT\|SAMPLE REPLAY \/ NO SENSOR/);
    assert.doesNotMatch(out,/(?:^|\n)(?:LEVEL|APPLY|INERT|HISTORY)\|/);
    assert.match(out,/END\|1\n$/);
  }
  assert.equal(generateStarter('BME280 room monitor'),read('./bme280.oui'));
  assert.throws(()=>generateStarter('BME280',{tiny:true}),/128×64 supports/);
  assert.throws(()=>generateStarter('BME280',{snapshot:seed}),/HC-SR04 recipe only/);
  assert.throws(()=>generateStarter('HC-SR04 set relay state'),/Unknown sensor/);
});

test('never displays stale or no-echo values as fresh distance or presence',()=>{
  const status=(input)=>frame(hcsr04Source({tiny:true,snapshot:{...seed,...input}}));
  assert.match(status({distanceCm:80,ageMs:1999}),/TEXT\|JSON \/ NEAR/);
  assert.match(status({distanceCm:80.4}),/TEXT\|JSON \/ FAR/);
  for(const [p,expected] of [
    [{ageMs:2000},'STALE'],[{status:'no-echo',distanceCm:null},'NO ECHO'],
    [{status:'no-echo',distanceCm:null,ageMs:9000},'STALE']
  ]){
    const out=status(p);
    assert.ok(out.includes('TEXT|JSON'+(expected==='NO ECHO'?' ':' / ')+expected+'|'));
    assert.match(out,/TEXT\|-- cm\|/);
    assert.doesNotMatch(out,/READOUT\|DISTANCE|JSON \/ NEAR|JSON \/ FAR/);
  }
  for(const invalid of [
    {distanceCm:0},{distanceCm:-5},{distanceCm:null},{distanceCm:Infinity},{distanceCm:1000},
    {status:'no-echo',distanceCm:10},{ageMs:0.4},{staleAfterMs:0},{ageMs:86400001},
    {nearWithinCm:'80'},{action:'send'},{schema:'faked'},
  ]) assert.throws(()=>verifyDistanceSnapshot({...seed,...invalid}));
  assert.throws(()=>verifyDistanceSnapshot(null));
  assert.throws(()=>hcsr04Source({snapshot:null}));
});

test('accepts ordinary file or explicit stdin; rejects malformed, oversized, link and device before rendering',async()=>{
  const supplied={...seed, distanceCm:68.3};
  assert.deepEqual(await readDistanceInput('-',pipe(JSON.stringify(supplied))),supplied);
  await assert.rejects(readDistanceInput('-',pipe('{"schema": ')),/one UTF-8 JSON/);
  await assert.rejects(readDistanceInput('-',pipe(Buffer.from([0xf8,0x80]))),/one UTF-8 JSON/);
  await assert.rejects(readDistanceInput('-',pipe('x'.repeat(4097))),/4 KiB/);
  await assert.rejects(readDistanceInput('-',{stdin:{isTTY:true}}),/interactive terminal/);
  const dir=await mkdtemp(join(tmpdir(),'spectre-snapshot-test-'));
  try{
    const p=join(dir,'sample.json'), link=join(dir,'alias.json');
    await writeFile(p,JSON.stringify(supplied));
    await symlink(p,link);
    assert.deepEqual(await readDistanceInput(p),supplied);
    await assert.rejects(readDistanceInput(link),/regular JSON file/);
    await assert.rejects(readDistanceInput(dir),/regular JSON file/);
    if(process.platform!=='win32')await assert.rejects(readDistanceInput('/dev/null'),/regular JSON file/);
    await writeFile(p,'x'.repeat(4097));
    await assert.rejects(readDistanceInput(p),/4 KiB/);
  }finally{await rm(dir,{recursive:true,force:true})}
  const child=spawnSync(process.execPath,[recipe,'HC-SR04 distance monitor','--tiny','--readings','-'],
    {input:JSON.stringify(supplied),encoding:'utf8',timeout:5000});
  assert.equal(child.status,0,child.stderr);
  assert.match(frame(child.stdout),/READOUT\|DISTANCE\|68\.3\| cm/);
  assert.match(frame(child.stdout),/TEXT\|JSON \/ NEAR/);
  const failure=spawnSync(process.execPath,[recipe,'HC-SR04 distance monitor','--readings','-'],{
    input:'not JSON',encoding:'utf8',timeout:5000,
  });
  assert.equal(failure.status,2);
  assert.equal(failure.stdout,'');
});
