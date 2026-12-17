#!/usr/bin/env node
import { access, open, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { decoder } from '../renderer.mjs';
import { runDemo } from '../demo.mjs';

const MAX_INPUT_BYTES = 64 * 1024;
const DEFAULT_PANEL_BIN = fileURLToPath(new URL('../.build/panel', import.meta.url));
const PKG_PATH = new URL('../package.json', import.meta.url);

const COMMAND_USAGE = {
  validate: 'openui-lvgl validate <file.oui|->',
  frame: 'openui-lvgl frame <file.oui|->',
  preview: 'openui-lvgl preview <file.oui> [--port N]',
  'fault-demo': 'openui-lvgl fault-demo [--port N]',
};

const HELP = `Usage:
  openui-lvgl validate <file.oui|->     Validate an OpenUI Lang document
  openui-lvgl frame <file.oui|->        Print decoded LVGL V1 frame lines
  openui-lvgl preview <file.oui> [--port N]
                                        Preview a file in the native LVGL server
  openui-lvgl fault-demo [--port N]     Run the interruptible control demo
  openui-lvgl --help                    Show this help message
  openui-lvgl --version                 Show package version
`;

function fail(message, code = 1) {
  process.stderr.write(message.endsWith('\n') ? message : `${message}\n`);
  process.exit(code);
}

async function readStdinBounded() {
  const chunks = [];
  let total = 0;
  for await (const chunk of process.stdin) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
    total += buf.length;
    if (total > MAX_INPUT_BYTES) {
      throw new Error(`Input exceeds ${MAX_INPUT_BYTES} bytes (64 KiB) limit`);
    }
    chunks.push(buf);
  }
  const combined = Buffer.concat(chunks, total);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(combined);
  return { text, bytes: combined.length };
}

async function readRegularFileBounded(filePath) {
  let handle;
  try {
    handle = await open(filePath, 'r');
    const info = await handle.stat();
    if (!info.isFile()) {
      throw new Error(`Input must be a regular file: ${filePath}`);
    }
    if (info.size > MAX_INPUT_BYTES) {
      throw new Error(`Input file exceeds ${MAX_INPUT_BYTES} bytes (64 KiB) limit: ${filePath}`);
    }
    const buf = Buffer.alloc(MAX_INPUT_BYTES + 1);
    let offset = 0;
    while (offset < buf.length) {
      const { bytesRead } = await handle.read(buf, offset, buf.length - offset, null);
      if (bytesRead === 0) break;
      offset += bytesRead;
      if (offset > MAX_INPUT_BYTES) {
        throw new Error(`Input file exceeds ${MAX_INPUT_BYTES} bytes (64 KiB) limit: ${filePath}`);
      }
    }
    const slice = buf.subarray(0, offset);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(slice);
    return { text, bytes: slice.length };
  } catch (error) {
    if (error?.code === 'EISDIR') {
      throw new Error(`Input must be a regular file: ${filePath}`);
    }
    throw error;
  } finally {
    await handle?.close();
  }
}

async function readInput(target) {
  if (!target) {
    throw new Error('Expected an input file path or "-" for stdin.');
  }
  return target === '-' ? readStdinBounded() : readRegularFileBounded(target);
}

function parsePortFlags(args) {
  let port;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port') {
      if (i + 1 >= args.length) throw new Error('Missing value for --port');
      port = args[++i];
    } else if (arg.startsWith('--port=')) {
      port = arg.slice('--port='.length);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (port !== undefined) {
    if (!/^\d+$/.test(port)) throw new Error(`Invalid port: ${port}`);
    const n = Number(port);
    if (!Number.isSafeInteger(n) || n < 0 || n > 65535) {
      throw new Error(`Invalid port: ${port}`);
    }
    return { port: String(n), positional };
  }
  return { port: undefined, positional };
}

async function requirePanelBinary(env) {
  const panelBin = env.OPENUI_LVGL_PANEL || DEFAULT_PANEL_BIN;
  try {
    await access(panelBin);
  } catch {
    fail(
      `Native LVGL panel binary not found at ${panelBin}.\n` +
      `Build it first with:\n  make deps && make -j4\n`,
      2,
    );
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (!cmd || cmd === '--help' || cmd === '-h') {
    process.stdout.write(HELP);
    return;
  }

  if (args.length === 2 && ['--help', '-h'].includes(args[1]) && Object.hasOwn(COMMAND_USAGE, cmd)) {
    process.stdout.write(`Usage: ${COMMAND_USAGE[cmd]}\n`);
    return;
  }

  if (cmd === '--version' || cmd === '-v') {
    const pkg = JSON.parse(await readFile(PKG_PATH, 'utf8'));
    process.stdout.write(`${pkg.version}\n`);
    return;
  }

  if (cmd === 'validate' || cmd === 'frame') {
    if (args.length !== 2) {
      fail(`Usage: ${COMMAND_USAGE[cmd]}`);
    }
    const { text, bytes } = await readInput(args[1]);
    const frame = decoder()(text, true);
    if (cmd === 'validate') {
      process.stdout.write(`OK ${bytes} bytes\n`);
    } else {
      process.stdout.write(frame);
    }
    return;
  }

  if (cmd === 'preview') {
    const { port, positional } = parsePortFlags(args.slice(1));
    if (positional.length !== 1) {
      fail(`Usage: ${COMMAND_USAGE.preview}`);
    }
    const filePath = positional[0];
    if (filePath === '-') {
      fail('preview requires a regular file path, not stdin "-".');
    }
    await readRegularFileBounded(filePath);
    const env = port !== undefined ? { ...process.env, PORT: port } : process.env;
    await requirePanelBinary(env);
    await runDemo([filePath], env);
    return;
  }

  if (cmd === 'fault-demo') {
    const { port, positional } = parsePortFlags(args.slice(1));
    if (positional.length !== 0) {
      fail(`Usage: ${COMMAND_USAGE['fault-demo']}`);
    }
    const env = port !== undefined ? { ...process.env, PORT: port } : process.env;
    await requirePanelBinary(env);
    await runDemo(['--fault-demo'], env);
    return;
  }

  fail(`Unknown command: ${cmd}\n\n${HELP}`);
}

main().catch((error) => {
  fail(error?.message || String(error), 1);
});
