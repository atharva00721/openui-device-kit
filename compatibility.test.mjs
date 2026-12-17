import assert from 'node:assert/strict';
import test from 'node:test';
import { decoder } from './renderer.mjs';
import { renderSSE } from './live.mjs';
const read=source=>decoder()(source,true);
const list=[
 'root = Stack([intro, card, tasks])',
 'intro = Text("Control Room", "heading")',
 'card = Card("Line B", [Text("All sensors responding")])',
 'tasks = ListBlock([first, second], "number", "small")',
 'first = ListItem("Inspect outlet", "Observed 104.2 kPa")',
 'second = ListItem("Compare baseline")',
].join('\n');
test('read-only Text, titled Card and standard numbered ListBlock use unchanged source',()=>{
 const result=read(list);
 for(const row of ['TEXT|Control Room|1','GROUP|Card|column|8|outline','TEXT|Line B|1','TEXT|All sensors responding|0','GROUP|Stack|column|4|','TEXT|1. Inspect outlet|1','TEXT|Observed 104.2 kPa|0','TEXT|2. Compare baseline|1']) assert.ok(result.includes(row+'\n'),row);
 assert.doesNotMatch(result,/(?:^|\n)(?:APPLY|LEVEL|INERT)\|/);
 assert.match(result,/END\|1\n$/);
});
test('existing Card layout and canonical read-only Card style keywords',()=>{
 const result=read('root = Stack([old, canonical, clear])\nold = Card([TextContent("a","default")], "outline", "row", "m")\ncanonical = Card([TextContent("b")], "card")\nclear = Card([TextContent("c")], "clear")');
 assert.match(result,/GROUP\|Card\|row\|10\|outline/);
 assert.match(result,/GROUP\|Card\|column\|8\|default/);
 assert.match(result,/GROUP\|Card\|column\|8\|ghost/);
});
test('rejects malformed Card signatures and behavior inside all new read-only widgets',()=>{
 const bullet='root = Stack([list])\nlist = ListBlock([item])\nitem = ';
 for(const source of [
  'root = Stack([Card("title", "outline")])',
  'root = Stack([Card([Text("x")], [Text("y")])])',
  'root = Stack([Card("title", [Text("x")], "row")])',
  'root = Stack([Card("title", [Level("target", 42)])])',
  'root = Stack([Card("title", [Button("Run", @ApplyLevel())])])',
  'root = Stack([ListBlock([Text("a")])])',
  'root = Stack([ListBlock([ListItem("a")], "image")])',
  'root = Stack([ListItem("loose")])',
  bullet+'ListItem("Image", null, {src:"https://example.invalid/sample.png",alt:"sample"})',
  bullet+'ListItem("Label", null, null, "Act")',
  bullet+'ListItem("Action", null, null, null, @ApplyLevel())',
  bullet+'ListItem("No|pipe")',
  'root = Stack([Form("manual", [Text("a")])])',
 ]) assert.throws(()=>read(source),undefined,source);
});
test('interrupted compatibility stream never emits final records',async()=>{
 const s='data: '+JSON.stringify({choices:[{delta:{content:list+'\n'},finish_reason:null}]})+'\n\n';
 const frames=[];
 await assert.rejects(renderSSE(new Response(s,{headers:{'Content-Type':'text/event-stream'}}),f=>frames.push(f)),/without \[DONE\]/);
 assert.ok(frames.length>0);
 assert.ok(frames.every(f=>f.endsWith('END|0\n')));
});
