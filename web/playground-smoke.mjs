import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { panel, playDocument } from './core.mjs';
import { examples, deskStages } from './examples.mjs';

const device=await panel(readFileSync('site/panel.wasm'));
const rgba=new Uint8ClampedArray(480*360*4);
const render=(s,onFrame=()=>{})=>playDocument(device,s,text=>{device.tick(80,rgba);onFrame(text)},()=>Promise.resolve(),()=>true);
const pixels=()=>{device.tick(100,rgba);return createHash('sha256').update(rgba).digest('hex')};
function click(x,y){device.point(x,y,true);device.tick(80,rgba);device.point(x,y,false);device.tick(80,rgba)}

const deskHashes=[];
for(const stage of deskStages){assert(await render(stage.source));deskHashes.push(pixels())}
assert.equal(new Set(deskHashes).size,3,'Desk fixture frames must differ visibly.');

assert(await render(examples.focus.source));
const before=pixels();
assert.equal(device.state().level,42);
let s=device.slider();
assert(s&&s.right>s.left);
click(s.left+.72*(s.right-s.left),s.y);
assert(Math.abs(device.state().level-72)<=1);
let apply=device.action();
assert(apply);
click(apply.x,apply.y);
assert.equal(device.state().commits,1);
assert(Math.abs(device.state().applied-72)<=1);

const custom=examples.focus.source.replace('DESK FOCUS','PASTE TEST').replace('Focus timer", 42','Variable timer", 31');
assert(await render(custom));
assert.equal(device.state().level,31);
assert.notEqual(pixels(),before);
await assert.rejects(render(custom.replace('Variable timer", 31)','Variable timer",')), /Invalid|Missing|Unresolved|unsupported|invalid/i);
assert.equal(device.state().failed,1);
assert.equal(device.state().ready,0);
assert.equal(device.state().commits,0);
assert.equal(device.action(),null);

assert(await render(examples.sensors.source));
assert.equal(device.state().level,-1);
assert.equal(device.action(),null);
assert.notEqual(pixels(),before);
console.log('Desk state, authored Stack edits, validation/recovery, and alternate layout passed.');
