import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(webDir, '..');
const siteRoot = resolve(webDir, 'site');
const playgroundHtmlPath = resolve(siteRoot, 'playground/index.html');
const playgroundJsPath = resolve(webDir, 'playground.mjs');
const homeHtmlPath = resolve(siteRoot, 'index.html');

function buildOutputs() {
  const outputs = new Set();
  const makefile = readFileSync(resolve(webDir, 'Makefile'), 'utf8');
  for (const match of makefile.matchAll(/^(\S+):/gm)) {
    if (match[1].startsWith('site/')) outputs.add(resolve(webDir, match[1]));
  }
  const bundleSh = readFileSync(resolve(webDir, 'bundle.sh'), 'utf8');
  for (const match of bundleSh.matchAll(/--outfile=(\S+)/g)) {
    outputs.add(resolve(webDir, match[1]));
  }
  const noticesSh = readFileSync(resolve(webDir, 'notices.sh'), 'utf8');
  for (const match of noticesSh.matchAll(/site\/[A-Za-z0-9._/-]+/g)) {
    outputs.add(resolve(webDir, match[0]));
  }
  const buildSh = readFileSync(resolve(webDir, 'build.sh'), 'utf8');
  for (const match of buildSh.matchAll(/site\/[A-Za-z0-9._/-]+/g)) {
    outputs.add(resolve(webDir, match[0]));
  }
  return outputs;
}

function trackedFiles() {
  try {
    const out = execFileSync('git', ['ls-files'], { cwd: repoRoot, encoding: 'utf8' });
    return new Set(out.split(/\r?\n/).filter(Boolean).map(p => resolve(repoRoot, p)));
  } catch {
    return null;
  }
}

function resolveSiteRef(fromFile, ref) {
  const clean = ref.split(/[?#]/)[0];
  if (!clean) return null;
  const target = clean.startsWith('/')
    ? resolve(siteRoot, clean.slice(1))
    : resolve(dirname(fromFile), clean);
  return clean.endsWith('/') ? resolve(target, 'index.html') : target;
}

test('playground referenced local assets are in git/repo or produced by web/build.sh', () => {
  const html = readFileSync(playgroundHtmlPath, 'utf8');
  const outputs = buildOutputs();
  const tracked = trackedFiles();

  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]);
  assert.ok(refs.length > 0, 'Expected local asset references in playground/index.html');

  for (const ref of refs) {
    assert.ok(!/^https?:\/\//i.test(ref), `Playground should not reference external URLs: ${ref}`);
    if (ref.startsWith('#') || ref.startsWith('mailto:')) continue;
    const target = resolveSiteRef(playgroundHtmlPath, ref);
    assert.ok(target, `Could not resolve reference: ${ref}`);
    const inBuild = outputs.has(target);
    const inRepo = (tracked ? tracked.has(target) : false) || existsSync(target);
    assert.ok(
      inBuild || inRepo,
      `Referenced asset ${ref} (${relative(repoRoot, target)}) is neither tracked in git/present in repo nor listed as an output of web/build.sh`
    );
  }

  // Also verify panel.wasm fetched by playground.mjs is produced by web/build.sh.
  const js = readFileSync(playgroundJsPath, 'utf8');
  const wasmMatch = js.match(/new URL\(['"]([^'"]+\.wasm)['"],\s*import\.meta\.url\)/);
  assert.ok(wasmMatch, 'playground.mjs must fetch panel.wasm relative to import.meta.url');
  const wasmTarget = resolve(dirname(playgroundHtmlPath), wasmMatch[1]);
  assert.ok(
    outputs.has(wasmTarget),
    `WASM asset ${wasmMatch[1]} (${relative(repoRoot, wasmTarget)}) must be produced by web/build.sh`
  );
});

test('playground page has required controls, prefilled ship-it.oui, and strict CSP compliance', () => {
  const html = readFileSync(playgroundHtmlPath, 'utf8');
  const js = readFileSync(playgroundJsPath, 'utf8');
  const shipIt = readFileSync(resolve(repoRoot, 'examples/ship-it.oui'), 'utf8').trim();
  const catalog = readFileSync(resolve(webDir, 'playground-examples.mjs'), 'utf8');
  const bundle = readFileSync(resolve(webDir, 'bundle.sh'), 'utf8');

  assert.ok(html.includes('<canvas width="480" height="360" id="screen"'), 'Expected 480x360 LVGL canvas');
  assert.ok(html.includes(shipIt), 'Expected textarea to be prefilled with examples/ship-it.oui');
  assert.ok(html.includes('ship-it.oui'), 'Expected ship-it.oui in example picker');
  assert.ok(html.includes('renderer-judge/stream.oui'), 'Expected renderer-judge/stream.oui in example picker');
  assert.ok(html.includes('>Stream</button>'), 'Expected Stream button');
  assert.ok(html.includes('>Cut stream</button>'), 'Expected Cut stream button');
  assert.ok(html.includes('>Retry</button>'), 'Expected Retry button');

  // Direct .oui imports keep the editor and CLI on the exact same sources.
  assert.ok(js.includes("from './playground-examples.mjs'"), 'Playground must use the shared catalog');
  assert.ok(catalog.includes("from '../examples/ship-it.oui'"), 'Catalog must import the judge sample');
  assert.ok(catalog.includes("from '../examples/renderer-judge/stream.oui'"), 'Catalog must import the recovery fixture');
  assert.match(bundle, /--loader:\.oui=text playground\.mjs/, 'Build must embed the sources without fetches');
  assert.match(html, /<optgroup id="exampleGallery" label="More native examples">/, 'Expected dedicated gallery options');

  // CSP compliance: no inline <script> or <style>, no external fetch URLs.
  assert.doesNotMatch(html, /<style[\s>]/i, 'Inline <style> violates site CSP');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, 'Inline <script> violates site CSP');
  assert.doesNotMatch(js, /https?:\/\//i, 'playground.mjs must not make external network calls');
});

test('homepage links to /playground/ in nav and hero primary button', () => {
  const home = readFileSync(homeHtmlPath, 'utf8');
  assert.match(home, /<nav[\s\S]*?href="\.\/playground\/"[\s\S]*?<\/nav>/, 'Expected nav link to ./playground/');
  assert.match(home, /class="horizon-cta"[^>]*href="\.\/playground\/"/, 'Expected hero primary CTA to link to ./playground/');
});

test('playground exposes three labelled streaming speeds and an accessible event log', () => {
  const html = readFileSync(playgroundHtmlPath, 'utf8');
  assert.match(html, /<label[^>]*for="streamSpeed">Stream speed<\/label>/);
  assert.match(html, /<select id="streamSpeed">[\s\S]*value="slow"[\s\S]*value="normal" selected[\s\S]*value="fast"/);
  assert.match(html, /<ol id="eventLog" role="log" aria-live="polite"/);
});
