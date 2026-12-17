import assert from 'node:assert/strict';
import test from 'node:test';
import { decoder } from './renderer.mjs';

// Stable seed and a small fixed corpus make this regression test repeatable.
function random(seed){
  let x=seed;
  return max=>{
    x^=x<<13; x^=x>>>17; x^=x<<5;
    return (x>>>0)%max;
  };
}
const cases=[
  ['root = Card([Text("Fixture")])','Fixture'],
  ['root = Stack([Badge("Ready","success")])','Ready'],
  ['root = Stack([CardHeader("Status")])','Status'],
];
test('bounded OpenUI mutations produce a diagnostic or well-formed partial frame',()=>{
  const sample=random(0x7bd52231);
  const parse=decoder();
  const count=1000;
  let frames=0;
  for(let i=0;i<count;i++){
    const [valid,label]=cases[sample(cases.length)];
    const begin=valid.indexOf(label);
    const offset=begin+sample(label.length+1);
    let changed;
    switch(i%4){
      case 0: changed=valid.slice(0,offset);break;
      case 1: changed=valid.slice(0,offset)+'|'+valid.slice(offset);break;
      case 2: changed=valid.slice(0,offset)+'X'.repeat(65+sample(96))+valid.slice(offset);break;
      default: changed=valid.slice(0,offset)+String.fromCharCode(1+sample(8))+valid.slice(offset);
    }
    assert.notEqual(changed,valid);
    const partial=parse(changed,false);
    if(partial!==null){
      assert.match(partial,/^BEGIN\|.*\n/);
      assert.match(partial,/\nEND\|0\n$/);
      assert.ok(Buffer.byteLength(partial)<=8192);
      frames++;
    }
    assert.throws(()=>parse(changed,true),
      /Incomplete OpenUI source|must be \d+ to \d+ bytes of printable ASCII/,
      `seed 0x7bd52231, case ${i}: invalid input was not rejected with the expected diagnostic`);
  }
  assert.ok(frames>0,'include mutations with usable completed partial layouts');
  for(const [valid] of cases)assert.match(parse(valid,true),/\nEND\|1\n$/);
});

test('flat panels do not silently drop valid compact records',()=>{
  const source='root = Panel("Bench", ['+Array(9).fill('Divider()').join(', ')+', Badge("Still present")])';
  const frame=decoder()(source,true);
  assert.equal(frame.split('\n').filter(record=>record==='DIVIDER').length,9);
  assert.match(frame,/\nBADGE\|Still present\|neutral\nEND\|1\n$/);
});

test('partial frames exceeding the wire budget are not forwarded',()=>{
  const png=Buffer.alloc(2800);
  png.set([137,80,78,71,13,10,26,10]);
  png.writeUInt32BE(13,8);
  png.write('IHDR',12);
  png.writeUInt32BE(1,16);
  png.writeUInt32BE(1,20);
  const uri=png.toString('base64');
  for(const root of ['Card([pic,pic,pic])','Panel("Bench", [pic,pic,pic])']){
    const source='root = '+root+'\npic = Image("Fixture", "data:image/png;base64,'+uri+'")\n';
    const parse=decoder();
    assert.equal(parse(source,false),null);
    assert.throws(()=>parse(source,true),/native frame exceeds 8192 bytes/);
  }
});
