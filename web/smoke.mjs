import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {panel, drill} from './core.mjs';
const d=await panel(process.argv[2]? await (await fetch(process.argv[2]+'/panel.wasm')).arrayBuffer() : readFileSync('site/panel.wasm'));
const rgba = new Uint8ClampedArray(480*360*4);
const tick=()=>d.tick(90,rgba);
function click(x,y) {d.point(x,y,1);tick();d.point(x,y,0);tick();}
tick();
for(let n=0;n<3;n++){
  let sent,drop;
  const cut=new Promise(done=>drop=done);
  const active=new Promise(done=>sent=done);
  const first=drill(d,false,cut,text=>{tick();if(text.includes('action = Apply'))sent()},()=>Promise.resolve(),()=>true);
  await active;assert.equal(d.state().level,42);assert.equal(d.state().commits,0);
  if(n!==1)click(320,172);assert.equal(d.state().level,n===1?42:70);
  click(160,215);assert.equal(d.state().commits,0);
  drop();assert.equal(await first,'failed');tick();
  assert.equal(d.state().failed,1);
  click(160,215);assert.equal(d.state().commits,0);
  let source;
  assert.equal(await drill(d,true,Promise.resolve(),text=>{tick();source=text},()=>Promise.resolve(),()=>true),'ready');
  assert(source.includes('airflow", 15'));tick();
  assert.equal(d.state().level,n===1?15:70);assert.equal(d.state().ready,1);
  click(160,298);assert.equal(d.state().applied,n===1?15:70);assert.equal(d.state().commits,1);
  assert(new Set(rgba).size>60);console.log('WASM pass', d.state());
}
