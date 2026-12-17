import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { decoder } from './renderer.mjs';

const examples=[
  ['wrong root','root = Text("Hello")',/Missing Panel, Stack, or Card root:.*"Text"/],
  ['unknown nested component','root = Card([Mystery("Hello")])',/Unsupported OpenUI component "Mystery"/],
  ['wrong argument type','root = Card([Badge("Status", 4)])',/Badge field "\/tone" expects/],
  ['component field bound','root = Stack([Badge("'+'x'.repeat(33)+'")])',/Badge label.*1 to 32 bytes/],
  ['unknown reference','root = Card([headline])',/Unresolved OpenUI reference "headline"/],
  ['incomplete source','root = Card([Text("Unfinished',/Incomplete OpenUI source.*quote/],
  ['unsupported form','root = Card([Form([])])',/Unsupported OpenUI component "Form"/],
  ['unsupported query','root = Stack([Text("X")])\nfeed = Query("list", {}, {})',/Query statements are not supported/],
  ['unsupported mutation','root = Stack([Text("X")])\nwrite = Mutation("set", {}, {})',/Mutation statements are not supported/],
  ['unsupported flat state','root = Panel("Test", [Readout("Value",1,"%")])\n$mode = 3',/State declaration "\$mode" is not supported/],
  ['unsupported action','root = Card([Button("Open", @OpenUrl("https://example.invalid"))])',/Button action.*local @ApplyLevel\(\)/],
  ['readout number outside native range','root = Card([Readout("Tests", 1e-308, "%")])',/Readout value.*finite number.*2\.2250738585072014e-308/],
  ['nonfinite flat readout','root = Panel("Bench",[Readout("Input", 1e999,"Hz")])',/Readout value.*finite number/],
];
for(const [kind,source,error] of examples){
  test('OpenUI diagnostic: '+kind,()=>assert.throws(()=>decoder()(source,true),error));
}

test('openui-lvgl CLI reports the component and field on stderr, with no frame',()=>{
  const cli=new URL('./bin/openui-lvgl.mjs',import.meta.url);
  const result=spawnSync(process.execPath,[cli.pathname,'frame','-'],{
    input:'root = Card([Badge("'+'x'.repeat(33)+'")])',
    encoding:'utf8',
  });
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/Badge label.*1 to 32 bytes/);
});
