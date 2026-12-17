import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { crc32 } from '../spectre-usb/protocol.mjs';
import { prepareDocument, readSource } from './documents.mjs';
import { runSetup, parseArgs } from './cli.mjs';
import { sendPrepared } from './workflow.mjs';

const sample='root = Stack([Readout("TEMP", 22.4, " C")], "column", "s", "BME280 SAMPLE")';
const path='/dev/ttyACM255';
const hex=/^[a-f0-9]{20}$/;
const good=prepareDocument(sample,{device:true});
const noSerial=()=>assert.fail('The USB driver should not load.');
function fake(mode='atomic'){
  return class Fake extends EventEmitter{
    static transcript=[];static opens=0;static closes=0;static frame=null;
    static list(){return [{path},{path:'/dev/ttyUSB99'}]}
    constructor(opts){super();assert.equal(opts.path,path);assert.equal(opts.autoOpen,false)}
    open(done){this.constructor.opens++;this.isOpen=true;done()}
    close(done){this.constructor.closes++;this.isOpen=false;done()}
    write(line,done){
      const cls=this.constructor, input=line.trimEnd();cls.transcript.push(input);
      const [op,tx,a,b]=input.split('|');
      let result;
      switch(op){
        case 'HELLO':
          result=mode==='wrong'?'HELLO|SPECTRE|1|320|240|other-board':'HELLO|SPECTRE|1|480|360|esp32s3-headless';
          break;
        case 'CAPS':
          result=mode==='legacy'?'ERR|?|unknown-command':mode==='bogus'?'CAPS|???':'CAPS|atomic-readonly-v1';
          break;
        case 'START':
          assert.equal(a,'hold');assert.match(tx,/^setup:[a-f0-9]{24}$/);
          result='OK|START|4100';break;
        case 'FRAME':
          assert.equal(tx,'4100');this.buf=Buffer.alloc(0);this.spec=[Number(a),b];
          result='OK|FRAME|4100';break;
        case 'DATA':
          assert.equal(tx,'4100');assert.equal(Number(a),this.buf.length);
          this.buf=Buffer.concat([this.buf,Buffer.from(b,'hex')]);
          result='OK|DATA|'+this.buf.length;break;
        case 'END':
          assert.equal(this.buf.length,this.spec[0]);assert.equal(crc32(this.buf),this.spec[1]);
          cls.frame=this.buf.toString('ascii');
          if(mode==='lost-ack'){done();return}
          result='OK|END|4100';break;
        case 'STATE':
          result='STATE|4100|ready|-1|-1|0|0|27|0|0';break;
        default:assert.fail('Unexpected wire command: '+op);
      }
      done();queueMicrotask(()=>this.emit('data',Buffer.from(result+'\n')));
    }
  };
}
const opts=(other={})=>({platform:'linux',path,confirm:good.confirmation,...other});
const deps={platform:'linux',input:async()=>sample,print:()=>{}};

test('dry-run, generate, and validate do not load any USB driver',async()=>{
  const text=[];
  const out=await runSetup(['send','sample.oui','--dry-run','--port',path],{...deps,serial:noSerial,print:s=>text.push(s)});
  assert.equal(out.confirmation,good.confirmation);
  assert.match(out.confirmation,hex);
  assert.match(text.join('\n'),/No USB driver loaded and no port opened/);
  await runSetup(['validate','sample.oui'],{...deps,serial:noSerial});
  const generated=await runSetup(['generate','--sensor','bme280'],{...deps,serial:noSerial,recipe:async()=>sample});
  assert.equal(generated.digest,good.digest);
});
test('read-only list and unselected doctor enumerate, but never open a port',async()=>{
  const Mock=fake();
  const response=await runSetup(['list'],{...deps,serial:()=>Mock});
  assert.deepEqual(response.candidates,[path]);
  await runSetup(['doctor'],{...deps,serial:()=>Mock});
  assert.equal(Mock.opens,0);
  assert.deepEqual(Mock.transcript,[]);
});
test('wrong target, legacy target, and invalid capability refuse any frame',async()=>{
  for(const mode of ['wrong','legacy','bogus']){
    const Mock=fake(mode);
    await assert.rejects(sendPrepared(Mock,good,opts()),/not the selected|does not advertise|Invalid Spectre capability/);
    assert.deepEqual(Mock.transcript,mode==='wrong'?['HELLO']:['HELLO','CAPS']);
    assert.equal(Mock.opens,1);
    assert.equal(Mock.closes,1);
  }
  const Legacy=fake('legacy');
  const doctor=await runSetup(['doctor','--port',path],{...deps,serial:()=>Legacy});
  assert.equal(doctor.atomic,false);
  assert.deepEqual(Legacy.transcript,['HELLO','CAPS','STATE']);
});
test('exact confirmed send stages one normalized frame, then verifies ready',async()=>{
  const Mock=fake();
  const result=await sendPrepared(Mock,good,opts());
  assert.equal(result.state.phase,'ready');
  assert.equal(result.generation,4100);
  assert.equal(Mock.frame,good.frame);
  assert.equal(Mock.opens,1);
  assert.equal(Mock.closes,1);
  assert.equal(Mock.transcript.filter(x=>x.startsWith('START|')).length,1);
  assert.equal(Mock.transcript.filter(x=>x.startsWith('END|')).length,1);
  assert.ok(!Mock.transcript.some(x=>x.startsWith('TOUCH|')));
});
test('lost END acknowledgement cannot trigger a retry or legacy fallback',async()=>{
  const Mock=fake('lost-ack');
  await assert.rejects(sendPrepared(Mock,good,opts({timeoutMs:30})),/Transfer not confirmed/);
  assert.equal(Mock.transcript.filter(x=>x.startsWith('START|')).length,1);
  assert.equal(Mock.transcript.filter(x=>x.startsWith('END|')).length,1);
  assert.equal(Mock.opens,1);
  assert.equal(Mock.closes,1);
});
test('bad flags, confirmation, file, and action cannot open a port',async()=>{
  assert.throws(()=>parseArgs(['send','f','--dry-run','--confirm','anything']));
  await assert.rejects(runSetup(['send','file.oui','--port',path,'--confirm','bad'],{...deps,serial:noSerial}),/from a dry run/);
  await assert.rejects(runSetup(['send','file.oui','--confirm',good.confirmation],{...deps,serial:noSerial}),/exact listed/);
  await assert.rejects(runSetup(['send','file.oui','--dry-run'],{...deps,input:async()=> 'root = Stack([Level("test", 10)])',serial:noSerial}),/read-only/);
  assert.throws(()=>prepareDocument('root = Stack([missing])'),/closing brackets|referenced widget names/);
  assert.throws(()=>prepareDocument('```openui\n'+sample+'\n```'),/without Markdown fences/);
  assert.notEqual(prepareDocument(sample,{display:'esp32-s3-eye-v2.2'}).confirmation,good.confirmation);
});
test('bounded file reads reject directories, invalid utf-8, and oversized files',async()=>{
  const d=await mkdtemp(join(tmpdir(),'spectre-setup-test-'));
  try{
    await assert.rejects(readSource(d),/regular OpenUI/);
    const f=join(d,'doc.oui');
    await writeFile(f,Buffer.from([0xff,0xfe]));
    await assert.rejects(readSource(f),/valid UTF-8/);
    await writeFile(f,Buffer.alloc(8193,0x41));
    await assert.rejects(readSource(f),/8,192/);
    await writeFile(f,sample);
    assert.equal(await readSource(f),sample);
  }finally{await rm(d,{recursive:true,force:true})}
});


const oled='oled-128x64-preview';
const distance={schema:'spectre.hc-sr04.snapshot.v1',status:'ok',distanceCm:64.2,ageMs:250,staleAfterMs:1000,nearWithinCm:50};
test('HC-SR04 replay or local file and stdin render a supported 128×64 document',async()=>{
  const a=await runSetup(['generate','--sensor','HC-SR04 distance monitor','--display',oled],{...deps,serial:noSerial});
  assert.match(a.source,/REPLAY/);
  assert.match(a.frame,/^BEGIN\|DISTANCE\n/);
  const b=await runSetup(['generate','--sensor','hc-sr04','--display',oled,'--readings','-'],{
    ...deps,serial:noSerial,stdin:Readable.from([Buffer.from(JSON.stringify(distance))])
  });
  assert.match(b.frame,/READOUT\|DISTANCE\|64.2\| cm/);
  assert.doesNotMatch(b.source,/REPLAY/);
  const dir=await mkdtemp(join(tmpdir(),'spectre-distance-test-'));
  try{
    const file=join(dir,'distance.json');
    await writeFile(file,JSON.stringify({...distance,ageMs:1000}));
    const stale=await runSetup(['generate','--sensor','hc-sr04','--display',oled,'--readings',file],{...deps,serial:noSerial});
    assert.match(stale.frame,/STALE/);
    assert.match(stale.frame,/-- cm/);
    assert.doesNotMatch(stale.frame,/64.2/);
    await writeFile(file,'{}');
    await assert.rejects(runSetup(['generate','--sensor','hc-sr04','--display',oled,'--readings',file],{...deps,serial:noSerial}));
  }finally{await rm(dir,{recursive:true,force:true})}
});

test('OLED preview rejects unsupported layouts and never reaches a USB driver',async()=>{
  await assert.rejects(runSetup(['send','file.oui','--display',oled,'--dry-run'],{...deps,serial:noSerial}),/preview-only/);
  await assert.rejects(runSetup(['send','file.oui','--display',oled,'--port',path,'--confirm',good.confirmation],{...deps,serial:noSerial}),/preview-only/);
  await assert.rejects(runSetup(['doctor','--display',oled,'--port',path],{...deps,serial:noSerial}),/preview-only/);
  await assert.rejects(runSetup(['generate','--display',oled,'--sensor','bme280'],{...deps,serial:noSerial}),/only the HC-SR04/);
  await assert.rejects(runSetup(['generate','--sensor','bme280','--readings','missing.json'],{...deps,serial:noSerial}),/only for an HC-SR04/);
  await assert.rejects(runSetup(['validate','file.oui','--display','ssd1306'],{...deps,serial:noSerial}),/Unknown display profile/);
  await assert.rejects(runSetup(['validate','file.oui','--display',oled],{...deps,serial:noSerial}),/one distance/);
  const recipe=await runSetup(['generate','--sensor','hc-sr04','--display',oled],{...deps,serial:noSerial});
  let called=false;
  await runSetup(['preview','file.oui','--display',oled],{...deps,serial:noSerial,input:async()=>recipe.source,
    preview:async(doc,{mono})=>{called=true;assert.equal(mono,true);assert.equal(doc.frame,recipe.frame)}});
  assert.equal(called,true);
});
