import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = new URL('./', import.meta.url);
const directory = new URL('examples/', root);
const cli = fileURLToPath(new URL('bin/openui-lvgl.mjs', root));

// Scan only direct files: recipe documents under first-run/ are separate labs.
test('every top-level OpenUI example validates through the shipped CLI', () => {
  const files = readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.oui'))
    .map(entry => entry.name)
    .sort();
  assert.ok(files.length >= 8, 'Expected the judge sample, two widget previews and five gallery documents');
  for (const name of files) {
    assert.match(execFileSync(process.execPath, [cli, 'validate', `examples/${name}`], {
      cwd: root, encoding: 'utf8', timeout: 5000,
    }), /^OK [1-9]\d* bytes$/m, name);
  }
});
