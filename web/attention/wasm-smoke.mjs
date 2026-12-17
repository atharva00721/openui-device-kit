import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { AttentionQueue, MINUTE } from './queue.mjs';
import { fixture, refreshed } from './feed.mjs';
import { attentionDocument } from './display.mjs';
import { panel, playDocument } from '../core.mjs';

const device=await panel(readFileSync('site/panel.wasm'));
const rgba=new Uint8ClampedArray(480*360*4);
const clock=Date.parse('2026-12-17T09:00:00.000Z');
const feed=new AttentionQueue();
for(const event of Object.values(fixture(clock)))assert.equal(feed.ingest(event,clock),'accepted');
async function image(now,title) {
  const document=attentionDocument(feed.snapshot(now));
  assert.match(document,title);
  assert(await playDocument(device,document,()=>device.tick(90,rgba),()=>Promise.resolve(),()=>true));
  assert.equal(device.state().ready,1);
  assert.equal(device.action(),null);
  assert.equal(device.slider(),null);
  device.tick(90,rgba);
  return createHash('sha256').update(rgba).digest('hex');
}
const first=await image(clock,/Choose the setup path/);
const later=clock+10*MINUTE;
const stale=await image(later,/FEED NEEDS REFRESH/);
assert.notEqual(first,stale);
assert.equal(feed.ingest(refreshed(later),later),'accepted');
const refreshedFrame=await image(later,/Decide how long to hold the preview/);
assert.notEqual(first,refreshedFrame);
assert.notEqual(stale,refreshedFrame);
console.log('Attention example renders three distinct read-only frames through SDK WASM.');
