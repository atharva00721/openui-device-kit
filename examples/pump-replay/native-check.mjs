// Verify the documented entry point, the real framebuffer, and Replay. No board or browser required.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const child = spawn(process.execPath,['demo.mjs','--pump-replay'],{
  env:{...process.env,PORT:'0'}, stdio:['ignore','pipe','pipe']
});
const exit = once(child,'exit');
let address='', stderr='';
child.stdout.on('data', b => {address += b;});
child.stderr.on('data', b => {stderr += b;});
const deadline=Date.now()+24_000;
async function waitFor(fn){
  while(Date.now()<deadline && child.exitCode===null) {
    const value=await fn(); if(value)return value; await sleep(40);
  }
  throw Error('Pump replay check did not reach expected state: '+stderr);
}
try {
  const url=await waitFor(()=>address.match(/(http:\/\/127.0.0.1:\d+)/)?.[1]);
  assert.match(await (await fetch(url)).text(),/When the pump feed goes quiet/);
  assert.equal((await fetch(url+'/pointer',{method:'POST'})).status,404);
  const stream=async()=> (await fetch(url+'/stream')).json();
  const framePrefix=Buffer.from('P6\n480 360\n255\n');
  const seen=new Map();
  let replay=false;
  while(!replay){
    if(Date.now()>deadline)throw Error('Timed out capturing the replay.');
    const v=await stream();
    const t=Number(v.mode.match(/09:41:(\d\d)/)?.[1]);
    if(Number.isInteger(t)&&!seen.has(t)){
      // Wait for the host's next LVGL tick after the producer submitted this source.
      await sleep(160);
      const raw=Buffer.from(await (await fetch(url+'/frame')).arrayBuffer());
      assert.equal(raw.length, framePrefix.length+480*360*3);
      assert.ok(raw.subarray(0,framePrefix.length).equals(framePrefix));
      seen.set(t,{v,raw});
      if(process.env.PUMP_CAPTURE_DIR)
        await writeFile(join(process.env.PUMP_CAPTURE_DIR,String(t).padStart(2,'0')+'.ppm'),raw);
    }
    replay=v.canReplay;
    if(!replay)await sleep(80);
  }
  assert.match(seen.get(4).v.source,/Readout\("PRESSURE", 184/);
  assert.match(seen.get(7).v.source,/Readings stopped/);
  assert.match(seen.get(11).v.source,/09:41:04 UTC \/ 7s ago/);
  assert.match(seen.get(12).v.source,/Readings resumed/);
  assert.ok(!seen.get(4).raw.equals(seen.get(7).raw));
  assert.ok(!seen.get(7).raw.equals(seen.get(12).raw));
  assert.equal((await fetch(url+'/replay',{method:'POST'})).status,204);
  assert.match((await stream()).mode,/Running \/ 09:41:00/);
  assert.ok(!stderr.match(/Panel:|APPLIED/),stderr);
  console.log('PASS: native 480x360 framebuffer rendered running, stale and resumed; Replay restarted at 09:41:00 UTC.');
}finally{
  if(child.exitCode===null) child.kill('SIGTERM');
  await exit;
}
