import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { panel, streamDocument } from './core.mjs';

const web = new URL('./', import.meta.url);
const exampleDir = new URL('../examples/', web);

// Embed the same static imports as bundle.sh, using its .oui text loader.
const result = await build({
  absWorkingDir: fileURLToPath(web),
  entryPoints: ['playground-examples.mjs'],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  loader: { '.oui': 'text' },
  write: false,
});
const bytes = Buffer.from(result.outputFiles[0].contents);
const { EXAMPLES } = await import('data:text/javascript;base64,' + bytes.toString('base64'));
const expected = readdirSync(exampleDir, { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.oui'))
  .map(entry => entry.name.slice(0, -4))
  .concat('renderer-judge')
  .sort();
assert.deepEqual(Object.keys(EXAMPLES).sort(), expected, 'Picker must offer every top-level example and the recovery fixture');

const device = await panel(readFileSync(new URL('site/panel.wasm', web)));
const rgba = new Uint8ClampedArray(480 * 360 * 4);
const pixels = new Set();
const interactive = new Set(['renderer-judge', 'fan-settings']);
for (const [key, example] of Object.entries(EXAMPLES)) {
  const file = key === 'renderer-judge' ? 'renderer-judge/stream.oui' : `${key}.oui`;
  assert.equal(example.source, readFileSync(new URL(file, exampleDir), 'utf8').trim(), file);
  assert.equal(await streamDocument(device, example.source, {
    pause: () => Promise.resolve(),
    onSource: () => device.tick(40, rgba),
  }), 'ready', file);
  assert.equal(device.state().ready, 1, file);
  assert.equal(device.state().commits, 0, file);
  assert.equal(Boolean(device.slider()), interactive.has(key), file);
  assert.equal(Boolean(device.action()), interactive.has(key), file);
  device.tick(100, rgba);
  pixels.add(createHash('sha256').update(rgba).digest('hex'));
}
assert.equal(pixels.size, expected.length, 'Every gallery example must produce a distinct LVGL framebuffer');
console.log(`All ${expected.length} exact picker sources streamed into distinct LVGL frames.`);
