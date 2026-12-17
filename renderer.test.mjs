import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decoder,demoProgram,layoutPrograms} from './renderer.mjs';
test('OpenUI root resolves named widgets and emits a native frame',()=>{
  const frame=decoder()(demoProgram,true);
  assert.match(frame,/LEVEL\|control\|Target airflow\|42/);
  assert.match(frame,/HISTORY\|RECENT READINGS\|17\|26/);
  assert.match(frame,/END\|1\n$/);
});
test('incremental parse keeps stable component identity and blocks Apply before END',()=>{
  const parse=decoder();
  const src=demoProgram.split('\n').slice(0,3).join('\n')+'\n';
  assert.match(parse(src),/LEVEL\|control\|Target airflow\|42/);
  assert.match(parse(src),/END\|0\n$/);
  assert.match(parse(demoProgram.replace('airflow", 42','airflow", 15'),true),/LEVEL\|control\|Target airflow\|15/);
});
test('invalid root is rejected on completion',()=>assert.throws(()=>decoder()('root = Missing()',true),/Missing Panel or Stack root/));
test('rejects panels the native display would silently drop or misrepresent',()=>{
  for(const widgets of [
    'Level("A",1), Level("B",2)', 'Apply("Now")',
    'History("No samples",[])', 'History("A",[1]), History("B",[1]), History("C",[1]), Level("D",4)'
  ]) assert.throws(()=>decoder()('root = Panel("Test", ['+widgets+'])',true));
});

test('two genuinely distinct layout documents use nested containers and custom input',()=>{
  let focus=decoder()(layoutPrograms.focus.replace('DESK FOCUS','Quiet session').replace('37, " dB"','48, " dB"'),true);
  let overview=decoder()(layoutPrograms.overview,true);
  assert.match(focus,/TEXT\|Quiet session\|2/);
  assert.match(focus,/GROUP\|Card\|row\|10/);
  assert.match(focus,/READOUT\|NOISE\|48\| dB/);
  assert.match(focus,/LEVEL\|target\|Focus timer\|42/);
  assert.match(focus,/APPLY\|Apply focus setting/);
  assert.match(overview,/GROUP\|Stack\|row\|10/);
  assert.doesNotMatch(overview,/LEVEL\||APPLY\|/);
});
test('an ordinary Stack/Card/Text/Buttons program renders no-action Button inert',()=>{
  const source='root = Stack([Card([TextContent("A"), Buttons([Button("Details")], "row")])])';
  assert.match(decoder()(source,true),/GROUP\|Card\|column.*\nTEXT\|A.*\nGROUP\|Buttons\|row.*\nINERT\|Details/);
});
test('arbitrary, malformed, or unresolved actions never arm a finished panel',()=>{
  for(const body of [
    'Level("X", 21), Button("Apply", @ToAssistant("text"))',
    'Level("X", 21), Button("Apply", Action([@ApplyLevel()]))',
    'Button("Apply", @ApplyLevel())',
    'TextContent("A"), missing',
    'Stack([4])',
    'TextContent("broken'
  ]) assert.throws(()=>decoder()('root = Stack(['+body+'])',true));
});
