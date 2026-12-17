import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { panel, playDocument, streamDocument } from './core.mjs';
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

// Verify playground streamDocument: chunked stream, cut -> locked, retry, and error preserves last good frame.
const shipIt = readFileSync('../examples/ship-it.oui', 'utf8');
const judgeStream = readFileSync('../examples/renderer-judge/stream.oui', 'utf8');
assert.equal(await streamDocument(device, shipIt, { pause: () => Promise.resolve(), onSource: () => device.tick(40, rgba) }), 'ready');
assert.equal(device.state().ready, 1);
let commandsSentOnError = 0;
const spyDevice = { ...device, send(text) { commandsSentOnError++; return device.send(text); } };
await assert.rejects(
  streamDocument(spyDevice, 'root = Card([h])\nh = CardHeader("unterminated', { pause: () => Promise.resolve() }),
  /Invalid|incomplete|Unterminated/i
);
assert.equal(commandsSentOnError, 0, 'Parser error must not send RESET/FAIL or clear the last good frame.');
assert.equal(device.state().ready, 1, 'Parser error must not clear or lock the last good frame.');

let cutNow;
const cutPromise = new Promise(r => { cutNow = r; });
let chunks = 0;
const cutOutcome = await streamDocument(device, judgeStream, {
  cut: cutPromise,
  pause: () => Promise.resolve(),
  onChunk: () => { if (++chunks === 6) cutNow(); },
  onSource: () => device.tick(40, rgba),
});
assert.equal(cutOutcome, 'interrupted');
assert.equal(device.state().failed, 1);
assert.equal(device.state().ready, 0);
assert.equal(await streamDocument(device, judgeStream, { retry: true, pause: () => Promise.resolve(), onSource: () => device.tick(40, rgba) }), 'ready');
assert.equal(device.state().ready, 1);
assert.equal(device.state().failed, 0);
console.log('Desk state, authored Stack edits, validation/recovery, playground streaming, and alternate layout passed.');
