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
  assert.ok(files.length >= 13, 'Expected eight existing and five composed examples');
  for (const name of files) {
    assert.match(execFileSync(process.execPath, [cli, 'validate', `examples/${name}`], {
      cwd: root, encoding: 'utf8', timeout: 5000,
    }), /^OK [1-9]\d* bytes$/m, name);
  }
});

test('composed examples exercise distinct native records and only explicit local actions', () => {
  const frame = name => execFileSync(process.execPath, [cli, 'frame', `examples/${name}.oui`], {
    cwd: root, encoding: 'utf8', timeout: 5000,
  });
  const dispatch = frame('dispatch-handoff');
  assert.match(dispatch, /^PROGRESS\|Bays ready\|3\|4$/m);
  assert.match(dispatch, /^TAG\|Sample shift: Bay 4 on hold\|sm\|warning$/m);
  assert.match(dispatch, /^TEXT\|Load: "Bay 4 \/ MS-260"\|0$/m);
  assert.doesNotMatch(dispatch, /^(?:LEVEL|APPLY)\|/m);

  const booth = frame('audio-booth');
  assert.match(booth, /^GROUP\|Buttons\|row\|/m);
  assert.match(booth, /^LEVEL\|level\|Monitor level\|36$/m);
  assert.match(booth, /^APPLY\|Apply monitor level$/m);
  assert.match(booth, /^INERT\|Save preset \(disabled\)$/m);
  assert.equal(booth.match(/^APPLY\|/gm).length, 1);

  const proof = frame('print-proof');
  assert.match(proof, /^TAG\|C: Ready\|sm\|success$/m);
  assert.match(proof, /^TAG\|Y: Check\|sm\|warning$/m);
  assert.equal(proof.match(/^TAG\|[CMYK]:/gm).length, 4);
  assert.match(proof, /^CODE\|PROOF TICKET\|/m);
  assert.doesNotMatch(proof, /^(?:LEVEL|APPLY)\|/m);

  const visit = frame('museum-visit');
  assert.match(visit, /^TEXT\|1\. Print archive\|1$/m);
  assert.match(visit, /^INERT\|Open map \(disabled\)$/m);
  assert.match(visit, /^INERT\|Print route \(disabled\)$/m);
  assert.doesNotMatch(visit, /^(?:LEVEL|APPLY)\|/m);

  const greenhouse = frame('greenhouse-light');
  assert.match(greenhouse, /^LEVEL\|level\|Light intensity\|58$/m);
  assert.match(greenhouse, /^APPLY\|Apply locally$/m);
  assert.match(greenhouse, /^CODE\|SAMPLE CYCLE\|/m);
});
