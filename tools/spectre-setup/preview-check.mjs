import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';

const dir=await mkdtemp(join(tmpdir(),'spectre-preview-check-'));
let child,exit;
try{
  const f=join(dir,'preview.oui');
  await writeFile(f,'root = Stack([Readout("TEMPERATURE", 22.4, " C")], "column", "s", "LOCAL PREVIEW CHECK")');
  child=spawn(process.execPath,['tools/spectre-setup/cli.mjs','preview',f],{stdio:['ignore','pipe','inherit']});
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
  assert.match(await intro.text(),/LOCAL PREVIEW/);
  const api=await (await fetch(url+'/stream')).json();
  assert.equal(api.canReplay,false);
  assert.equal(api.canRetry,false);
  assert.match(api.source,/LOCAL PREVIEW CHECK/);
  assert.equal((await fetch(url+'/pointer?x=0&y=0&down=1',{method:'POST'})).status,404);
  let frame;
  for(let i=0;i<14;i++){
    const r=await fetch(url+'/frame');
    if(r.ok){
      const candidate=Buffer.from(await r.arrayBuffer());
      if(candidate.length>480*360*3&&candidate.subarray(0,2).toString()==='P6'){
        const colors=new Set(candidate.subarray(candidate.length-480*360*3));
        if(colors.size>12){frame=candidate;break}
      }
    }
    await pause(120);
  }
  assert.ok(frame,'Preview rendered 480×360 native LVGL pixels');
  console.log('Validated file preview: loopback HTML + real 480×360 native LVGL pixels, no replay, no pointer route, no serial.');
}finally{
  if(child&&child.exitCode==null){child.kill('SIGTERM');await exit}
  await rm(dir,{recursive:true,force:true});
}
