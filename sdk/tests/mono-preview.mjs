import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const binary=process.argv[2]??'.build/panel-mono';
const tmp=mkdtempSync(join(tmpdir(),'spectre-mono-'));
const width=128,height=64,header=Buffer.from('P6\n128 64\n255\n');
const frame=(status,body,title='DISTANCE')=>
  'BEGIN|'+title+'\nCOMPOSE\nGROUP|Stack|column|0|\nTEXT|'+status+'|0\n'+body+'\nCLOSE\nEND|1\n';
const near=frame('REPLAY / NEAR','READOUT|DISTANCE|42.6| cm');
const stale=frame('JSON / STALE','TEXT|-- cm|1');
const noecho=frame('JSON NO ECHO','TEXT|-- cm|1');
const flat='BEGIN|CLEAR / FRESH\nREADOUT|DISTANCE|82| cm\nEND|1\n';

function render(name,source,pattern){
  const output=join(tmp,name+'.ppm');
  const r=spawnSync(binary,[output],{input:source,encoding:'utf8',timeout:5000});
  assert.ifError(r.error);
  if(pattern) {
    assert.equal(r.status,2,r.stderr);
    assert.match(r.stderr,pattern);
    assert.equal(existsSync(output),false);
    return;
  }
  assert.equal(r.status,0,r.stderr);
  const data=readFileSync(output);
  assert.equal(data.length,header.length+width*height*3);
  assert.deepEqual(data.subarray(0,header.length),header);
  const body=data.subarray(header.length);
  assert.ok(body.every((byte,i)=>(byte===0||byte===255)&&(i%3===0||byte===body[i-i%3])));
  const lit=(x,y)=>body[(y*width+x)*3]===255;
  const count=(y0,y1)=>{
    let n=0;
    for(let y=y0;y<y1;y++) for(let x=3;x<width-3;x++)n+=Number(lit(x,y));
    return n;
  };
  assert.ok(count(2,19)>30,'visible heading');
  assert.equal(count(19,20),122,'one 122px divider, no scaling or cropping');
  assert.ok(count(23,42)>30,'visible status');
  assert.ok(count(42,64)>20,'visible value');
  for(let x=0;x<width;x++) {
    assert.equal(lit(x,0),false);assert.equal(lit(x,63),false);
  }
  for(let y=0;y<height;y++) for(let x=0;x<3;x++) {
    assert.equal(lit(x,y),false);assert.equal(lit(width-1-x,y),false);
  }
  return body;
}
try{
  const a=render('near',near);
  const b=render('stale',stale);
  const c=render('noecho',noecho);
  const d=render('flat',flat);
  assert.notDeepEqual(a,b);assert.notDeepEqual(b,c);assert.notDeepEqual(a,d);
  assert.deepEqual(render('repeat',near),a);
  render('overflow',frame('WAY TOO LONG FOR THE MONO DISPLAY','TEXT|-- cm|1'),/does not fit/);
  render('labels',frame('CLEAR','READOUT|OTHER|42.6| cm'),/matching the heading/);
  render('actions','BEGIN|NO\nLEVEL|ctrl|Control|40\nAPPLY|Apply\nEND|1\n',/cannot contain Level or Apply/);
  render('truncated',near.slice(0,-6),/Missing END/);
  render('partial',near.replace('END|1','END|0'),/requires END.1/);
  render('history','BEGIN|NO\nHISTORY|History|8|2\nEND|1\n',/one Readout/);
  console.log('128x64 LVGL I1: four native layouts, exact borders, two-color pixels, repeat stability; six unsupported or incomplete inputs rejected.');
}finally{
  rmSync(tmp,{recursive:true,force:true});
}

