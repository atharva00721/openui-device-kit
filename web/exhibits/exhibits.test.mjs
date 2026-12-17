import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pumpFixtures, pumpSource, departures, departureSource } from './fixtures.mjs';

const wasmUrl = new URL('../site/panel.wasm', import.meta.url);
const hasWebBuild =
  existsSync(wasmUrl) &&
  existsSync(new URL('../renderer.mjs', import.meta.url)) &&
  existsSync(new URL('../live-web.mjs', import.meta.url)) &&
  existsSync(new URL('../node_modules/@bjorn3/browser_wasi_shim/package.json', import.meta.url));
// Use the same renderer copy and lockfile as the web app when built. The
// root-only test run still exercises these parser assertions without WASM.
const { decoder } = await import(hasWebBuild ? '../renderer.mjs' : '../../renderer.mjs');
const skipWebBuild = !hasWebBuild && 'run bash web/build.sh first';
const binary = hasWebBuild ? readFileSync(wasmUrl) : null;
const { panel } = hasWebBuild ? await import('../core.mjs') : {};
const { verifiedFrame } = hasWebBuild ? await import('./verified-frame.mjs') : {};

const compile=source=>decoder()(source,true);
const initialBoard=compile(departureSource(departures[0]));
function pixelsOf(device){
  const pixels=new Uint8ClampedArray(480*360*4);
  assert.equal(device.tick(100,pixels),true);
  return pixels;
}
test('only the top Stack can choose a display title, and original Stack documents are unchanged',()=>{
  assert.match(compile('root = Stack([Text("Example")])'),/^BEGIN\|SPECTRE DESK\n/);
  assert.throws(()=>compile('root = Stack([Stack([Text("Example")], "column", "s", "Nested")])'),/Only the root/);
  assert.throws(()=>compile('root = Stack([Text("Example")], "column", "s", "BAD|TITLE")'));
  assert.match(initialBoard,/^BEGIN\|DEPARTURES\n/);
});
test('the pressure scenarios produce different native pixels and a single real local Apply',{skip:skipWebBuild},async()=>{
  const d=await panel(binary);
  assert.equal(d.theme(2),true);
  const normal=compile(pumpSource(pumpFixtures[0]));
  const spike=compile(pumpSource(pumpFixtures[1]));
  assert.match(normal,/READOUT\|OUTLET PRESSURE\|104.2\| kPa/);
  assert.match(spike,/READOUT\|OUTLET PRESSURE\|139.6\| kPa/);
  d.send(normal);const before=pixelsOf(d);
  d.send('RESET');d.send(spike);const after=pixelsOf(d);
  assert.notDeepEqual(before,after);
  const slider=d.slider(),action=d.action();
  assert.ok(slider&&action,'visible native slider and Apply hit regions');
  const x=slider.left+(slider.right-slider.left)*0.83;
  d.point(x,slider.y,true);d.point(x,slider.y,false);
  assert.equal(d.state().commits,0);
  d.point(action.x,action.y,true);d.point(action.x,action.y,false);
  assert.equal(d.state().commits,1);
  assert.equal(d.state().applied,d.state().level);
  assert.ok(d.state().applied>=82&&d.state().applied<=84);
});
test('confirmed departures only change when a verified whole document replaces them',{skip:skipWebBuild},async()=>{
  const d=await panel(binary);
  assert.equal(d.theme(3),true);
  d.send(initialBoard);const before=pixelsOf(d);
  assert.equal(d.slider(),null);
  assert.equal(d.action(),null);
  let unblock;const hold=new Promise(resolve=>{unblock=resolve});
  const pending=verifiedFrame(departureSource(departures[1]),()=>hold);
  assert.equal(d.state().ready,1);
  assert.equal(d.tick(100,new Uint8ClampedArray(before.length)),false);
  unblock();const final=await pending;
  assert.match(final,/TEXT\|Delayed \+12\|0/);
  assert.match(final,/END\|1\n$/);
  d.send('RESET');d.send(final);assert.notDeepEqual(pixelsOf(d),before);
  assert.equal(d.state().commits,0);
  await assert.rejects(verifiedFrame('root = Stack([missing])',async()=>{}));
  assert.equal(d.state().ready,1);
});
