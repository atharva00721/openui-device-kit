import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const cli = fileURLToPath(new URL('./openui-lvgl.mjs', import.meta.url));
const shipIt = join(root, 'examples', 'ship-it.oui');

function runCli(args, { input, env } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd: root,
      env: env ?? process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    if (input !== undefined) {
      child.stdin.end(input);
    } else {
      child.stdin.end();
    }
  });
}

test('validate accepts examples/ship-it.oui and reports byte count', async () => {
  const { code, stdout, stderr } = await runCli(['validate', shipIt]);
  assert.equal(code, 0, stderr);
  assert.match(stdout, /^OK \d+ bytes\n$/);
});

test('validate rejects a document with root = Missing()', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'openui-lvgl-test-'));
  try {
    const bad = join(dir, 'bad.oui');
    await writeFile(bad, 'root = Missing()\n', 'utf8');
    const { code, stderr } = await runCli(['validate', bad]);
    assert.equal(code, 1);
    assert.ok(stderr.trim().length > 0, 'expected parser error on stderr');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('validate rejects oversized input (> 64 KiB)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'openui-lvgl-test-'));
  try {
    const big = join(dir, 'big.oui');
    await writeFile(big, 'a'.repeat(64 * 1024 + 1), 'utf8');
    const { code, stderr } = await runCli(['validate', big]);
    assert.equal(code, 1);
    assert.match(stderr, /64 KiB|65536/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('validate rejects non-regular files such as directories', async () => {
  const { code, stderr } = await runCli(['validate', join(root, 'examples')]);
  assert.equal(code, 1);
  assert.match(stderr, /regular file/i);
});

test('validate and frame accept stdin via "-"', async () => {
  const source = [
    'root = Card([h, s, b])',
    'h = CardHeader("All green")',
    's = Stat("Tests", "188")',
    'b = Button("Ship it")',
    '',
  ].join('\n');

  const val = await runCli(['validate', '-'], { input: source });
  assert.equal(val.code, 0, val.stderr);
  assert.equal(val.stdout, `OK ${Buffer.byteLength(source, 'utf8')} bytes\n`);

  const frm = await runCli(['frame', '-'], { input: source });
  assert.equal(frm.code, 0, frm.stderr);
  assert.ok(frm.stdout.includes('TEXT|All green'));
  assert.ok(frm.stdout.includes('END|1'));
});

test('frame prints BEGIN/TEXT/END lines for examples/ship-it.oui', async () => {
  const { code, stdout, stderr } = await runCli(['frame', shipIt]);
  assert.equal(code, 0, stderr);
  assert.ok(stdout.startsWith('BEGIN|'));
  assert.ok(stdout.includes('TEXT|All green'));
  assert.ok(stdout.includes('END|1'));
});

test('preview exits 2 with build instructions when panel binary is missing', async () => {
  const missing = join(root, '.build', 'does-not-exist-panel');
  const { code, stderr } = await runCli(['preview', shipIt], {
    env: { ...process.env, OPENUI_LVGL_PANEL: missing },
  });
  assert.equal(code, 2);
  assert.match(stderr, /make deps && make -j4/);
});

test('--help and --version succeed', async () => {
  const help = await execFileAsync(process.execPath, [cli, '--help'], { cwd: root });
  assert.match(help.stdout, /openui-lvgl validate/);
  assert.match(help.stdout, /openui-lvgl preview/);

  const ver = await execFileAsync(process.execPath, [cli, '--version'], { cwd: root });
  assert.equal(ver.stdout.trim(), '0.1.0');
});

test('preview server responds 200 to both GET / and HEAD /', async () => {
  const child = spawn(process.execPath, [cli, 'preview', shipIt, '--port', '0'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    const url = await new Promise((resolve, reject) => {
      let out = '';
      let err = '';
      const timer = setTimeout(() => reject(new Error(`Server did not start: ${err}`)), 5000);
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        out += chunk;
        const m = /http:\/\/127\.0\.0\.1:\d+/.exec(out);
        if (m) {
          clearTimeout(timer);
          resolve(m[0]);
        }
      });
      child.stderr.on('data', (chunk) => { err += chunk; });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Preview exited early (${code}): ${err}`));
      });
    });

    const getRes = await fetch(url + '/');
    assert.equal(getRes.status, 200);
    const body = await getRes.text();
    assert.ok(body.includes('<!doctype html>'));

    const headRes = await fetch(url + '/', { method: 'HEAD' });
    assert.equal(headRes.status, 200);
    assert.equal(await headRes.text(), '');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
  }
});
