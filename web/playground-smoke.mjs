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
// Advance the regular LVGL settle animations before comparing the actual
// display; the rejected input itself must send no commands or change pixels.
for(let i=0;i<8;i++)device.tick(100,rgba);
const stablePixels=pixels();
const stableState=device.state();
let commandsSentOnError = 0;
const spyDevice = { ...device, send(text) { commandsSentOnError++; return device.send(text); } };
// A large, individually bounded inline PNG repeated via references exceeds
// the frame budget even though the author-supplied source fits the editor.
const pngHeader=Buffer.alloc(2800);
pngHeader.set([137,80,78,71,13,10,26,10]);
pngHeader.writeUInt32BE(13,8);
pngHeader.write('IHDR',12);
pngHeader.writeUInt32BE(1,16);
pngHeader.writeUInt32BE(1,20);
const largeFrame='root = Card([pic,pic,pic])\npic = Image("Fixture", "data:image/png;base64,'+pngHeader.toString('base64')+'")';
const rejected=[
  ['root = Card([h])\nh = CardHeader("unterminated', /Incomplete OpenUI source/],
  ['root = Text("Wrong root")', /root uses unsupported component "Text"/],
  ['root = Card([MissingWidget()])', /Unsupported OpenUI component "MissingWidget"/],
  ['root = Card([Badge("ok","blue")])', /Badge field "\/tone"/],
  ['root = Card([Badge("'+'a'.repeat(33)+'")])', /Badge label.*1 to 32 bytes/],
  [largeFrame, /Card native frame exceeds 8192 bytes/],
  ['root = Card([Form([])])', /Unsupported OpenUI component "Form"/],
  ['root = Panel("Bench",[Readout("Input", 1e999,"Hz")])', /Readout value.*finite number/],
];
for(const [input,error] of rejected){
  await assert.rejects(streamDocument(spyDevice,input,{pause:()=>Promise.resolve()}),error);
  assert.equal(commandsSentOnError,0,'Rejected OpenUI must not send a native command');
  assert.deepEqual(device.state(),stableState,'Rejected OpenUI must not reset the native state');
  assert.equal(pixels(),stablePixels,'Rejected OpenUI must not replace the last good framebuffer');
}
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
