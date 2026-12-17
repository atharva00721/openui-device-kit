import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decoder,demoProgram} from './renderer.mjs';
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
test('invalid root is rejected on completion',()=>assert.throws(()=>decoder()('root = Missing()',true),/Missing Panel root/));
test('rejects panels the native display would silently drop or misrepresent',()=>{
  for(const widgets of [
    'Level("A",1), Level("B",2)', 'Apply("Now")',
    'History("No samples",[])', 'History("A",[1]), History("B",[1]), History("C",[1]), Level("D",4)'
  ]) assert.throws(()=>decoder()('root = Panel("Test", ['+widgets+'])',true));
});
