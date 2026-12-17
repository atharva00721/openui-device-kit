import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const cli = fileURLToPath(new URL('./openui-lvgl.mjs', import.meta.url));
const shipIt = join(root, 'examples', 'ship-it.oui');
const panel = join(root, '.build', 'panel');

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

// Register close before waiting for readiness: a failed startup can close
// before the test reaches finally, so attaching there can wait forever.
function startPreview(panelPath) {
  const child = spawn(process.execPath, [cli, 'preview', shipIt, '--port', '0'], {
    cwd: root,
    env: { ...process.env, OPENUI_LVGL_PANEL: panelPath },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const closed = new Promise((resolve) => {
    child.once('close', (code, signal) => resolve({ code, signal, stderr }));
  });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview did not start in time: ' + stderr)), 8000);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const url = /http:\/\/127\.0\.0\.1:\d+/.exec(stdout)?.[0];
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
    });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    void closed.then(({ code, signal, stderr }) => {
      clearTimeout(timer);
      reject(new Error('Preview exited early (' + (code ?? signal) + '): ' + stderr));
    });
  });
  async function stop() {
    if (child.exitCode !== null || child.signalCode !== null) return closed;
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 2000);
    timer.unref();
    try {
      return await closed;
    } finally {
      clearTimeout(timer);
    }
  }
  return { ready, stop };
}

test('source quickstart help works without starting a preview', async () => {
  const { stdout, stderr } = await execFileAsync(process.execPath, ['demo.mjs', '--help'], { cwd: root, env: {}, timeout: 5000 });
  assert.equal(stderr, '');
  assert.match(stdout, /npm start -- --fault-demo/);
  assert.match(stdout, /make deps && make -j4/);
  assert.match(stdout, /127\.0\.0\.1:4173/);

  const cliHelp = await runCli(['--help'], { env: {} });
  assert.equal(cliHelp.code, 0, cliHelp.stderr);
  assert.match(cliHelp.stdout, /openui-lvgl preview/);
  assert.match(cliHelp.stdout, /openui-lvgl fault-demo/);
});

test('subcommand help exits successfully without reading a file or starting a preview', async () => {
  for (const cmd of ['validate', 'frame', 'preview', 'fault-demo']) {
    for (const flag of ['--help', '-h']) {
      const { code, stdout, stderr } = await runCli([cmd, flag], { env: {} });
      assert.equal(code, 0, stderr);
      assert.equal(stderr, '');
      assert.ok(stdout.startsWith(`Usage: openui-lvgl ${cmd} `), stdout);
    }
  }
  const invalid = await runCli(['validate', '--help', shipIt], { env: {} });
  assert.equal(invalid.code, 1, invalid.stderr);
  assert.match(invalid.stderr, /^Usage: openui-lvgl validate/);
});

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

test('preview startup failure exits 2 and teardown does not wait on a second close', { timeout: 12000 }, async () => {
  const missing = join(root, '.build', 'does-not-exist-panel');
  const preview = startPreview(missing);
  try {
    await assert.rejects(preview.ready, /Preview exited early \(2\)/);
  } finally {
    const { code, stderr } = await preview.stop();
    assert.equal(code, 2);
    assert.match(stderr, /make deps && make -j4/);
  }
});

test('--help and --version succeed', async () => {
  const help = await execFileAsync(process.execPath, [cli, '--help'], { cwd: root });
  assert.match(help.stdout, /openui-lvgl validate/);
  assert.match(help.stdout, /openui-lvgl preview/);

  const ver = await execFileAsync(process.execPath, [cli, '--version'], { cwd: root });
  assert.equal(ver.stdout.trim(), '0.1.0');
});

const hasNativePanel = await access(panel, constants.X_OK).then(() => true, () => false);
const requireNative = process.env.SPECTRE_REQUIRE_NATIVE_TESTS === '1';
test('preview server responds 200 to both GET / and HEAD /', {
  skip: hasNativePanel || requireNative ? false : 'Build the native panel with make deps && make -j4',
  timeout: 20000,
}, async () => {
  assert.ok(hasNativePanel, 'Native CI must build .build/panel before running the HTTP test');
  const preview = startPreview(panel);
  let stopped;
  try {
    const url = await preview.ready;
    const getRes = await fetch(url + '/', { signal: AbortSignal.timeout(3500) });
    assert.equal(getRes.status, 200);
    const body = await getRes.text();
    assert.ok(body.includes('<!doctype html>'));

    const headRes = await fetch(url + '/', { method: 'HEAD', signal: AbortSignal.timeout(3500) });
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('content-type'), getRes.headers.get('content-type'));
    assert.equal(await headRes.text(), '');
  } finally {
    stopped = await preview.stop();
  }
  assert.equal(stopped.code, 0, 'Preview should shut down cleanly, not via ' + stopped.signal);
});
