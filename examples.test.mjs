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

test('study, field log and repair card emit their native content without actions', () => {
  const frame = id => execFileSync(process.execPath, [cli, 'frame', `examples/${id}.oui`], {
    cwd: root, encoding: 'utf8', timeout: 5000,
  });
  const chess = frame('chess-study');
  assert.match(chess, /^CODE\|RANKS 8 TO 6\|/m);
  // Native code blocks transmit printable source as hex; verify the actual position.
  const [, , ...ranks] = chess.split('\n').find(line => line.startsWith('CODE|')).split('|');
  assert.deepEqual(ranks.map(line => Buffer.from(line, 'hex').toString('ascii').trim()), [
    'a b c d e f g h', '8   . . . . . . . k', '7   . . . . . . . .', '6   . . . . . K Q .',
  ]);
  assert.match(chess, /^TAG\|White to move\|sm\|info$/m);
  const tide = frame('tide-notebook');
  assert.match(tide, /^READOUT\|LAST READING\|58\| cm$/m);
  assert.match(tide, /^HISTORY\|STAFF GAUGE \/ CM\|18\|25\|39\|53\|61\|58$/m);
  const repair = frame('repair-cafe');
  assert.match(repair, /^TEXT\|Headphones: clear audio\.\|0$/m);
  assert.match(repair, /^TEXT\|Speaker: audio cuts out\.\|0$/m);
  assert.match(repair, /^TEXT\|Known-good lead: clear audio\.\|0$/m);
  assert.match(repair, /Inspect the speaker lead/);
  for (const doc of [chess, tide, repair]) {
    assert.match(doc, /^END\|1$/m);
    assert.doesNotMatch(doc, /^(?:LEVEL|APPLY)\|/m);
  }
});
