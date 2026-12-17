import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';

const mono=process.argv[2]==='--mono';
const [width,height]=mono?[128,64]:[480,360];
const opts=mono?['--display','oled-128x64-preview']:[];
const dir=await mkdtemp(join(tmpdir(),'spectre-preview-check-'));
let child,exit;
try{
  const f=join(dir,'preview.oui');
  const source=mono?(await import('../../examples/first-run/recipe.mjs')).generateStarter('hc-sr04',{tiny:true}):
    'root = Stack([Readout("TEMPERATURE", 22.4, " C")], "column", "s", "LOCAL PREVIEW CHECK")';
  await writeFile(f,source);
  child=spawn(process.execPath,['tools/spectre-setup/cli.mjs','preview',f,...opts],{stdio:['ignore','pipe','inherit']});
  exit=once(child,'exit');
  const url=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Local preview did not start.')),6500);
    let text='';
    child.stdout.on('data',b=>{
      text+=b;
      const match=text.match(/Spectre panel: (http:\/\/127\.0\.0\.1:\d+)/);
      if(match){clearTimeout(timeout);resolve(match[1])}
    });
    child.once('exit',()=>{clearTimeout(timeout);reject(Error('Preview exited unexpectedly.'))});
    child.once('error',error=>{clearTimeout(timeout);reject(error)});
  });
  const intro=await fetch(url);
  assert.equal(intro.status,200);
  const html=await intro.text();
  assert.match(html,/LOCAL PREVIEW/);
  assert.ok(html.includes(`<canvas width="${width}" height="${height}"`));
  const api=await (await fetch(url+'/stream')).json();
  assert.equal(api.canReplay,false);
  assert.equal(api.canRetry,false);
  assert.match(api.source,mono?/DISTANCE/:/LOCAL PREVIEW CHECK/);
  assert.equal((await fetch(url+'/pointer?x=0&y=0&down=1',{method:'POST'})).status,404);
  let frame;
  for(let i=0;i<14;i++){
    const r=await fetch(url+'/frame');
    if(r.ok){
      const candidate=Buffer.from(await r.arrayBuffer());
      const ppmHeader=Buffer.from(`P6\n${width} ${height}\n255\n`);
      if(candidate.length===ppmHeader.length+width*height*3&&candidate.subarray(0,ppmHeader.length).equals(ppmHeader)){
        const colors=new Set(candidate.subarray(ppmHeader.length));
        if(mono?(colors.size===2&&colors.has(0)&&colors.has(255)):colors.size>12){frame=candidate;break}
      }
    }
    await pause(120);
  }
  assert.ok(frame,`Preview rendered ${width}×${height} native LVGL pixels`);
  console.log(`Validated file preview: loopback HTML + real ${width}×${height} ${mono?'black/white ':''}native LVGL pixels, no replay, pointer route or serial.`);
}finally{
  if(child&&child.exitCode==null){child.kill('SIGTERM');await exit}
  await rm(dir,{recursive:true,force:true});
}
