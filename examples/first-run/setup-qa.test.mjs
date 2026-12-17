import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runSetup } from '../../tools/spectre-setup/cli.mjs';
import { crc32 } from '../../tools/spectre-usb/protocol.mjs';

const path='/dev/ttyACM9';
const ackGeneration=17_179_869_193;
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const failSerial = ()=>{throw Error('Unexpected serial access')};
const loadProfile = (device={}) => ({ id:device.id??'esp32s3-headless', width:device.width??480, height:device.height??360 });
function fakePeer({device,caps=true,loseFinal=false}={}) {
  const writes=[], counts={open:0,close:0,accepted:0};
  const profile=loadProfile(device);
  let phase='idle', payload=Buffer.alloc(0), expectedBytes, expectedCrc;
  let generation=0;
  class SerialPort extends EventEmitter {
    static async list(){ return [{path},{path:'/dev/ttyACM10'},{path:'/dev/ttyUSB0'}]; }
    constructor(options){super();assert.equal(options.path,path);assert.equal(options.autoOpen,false);this.isOpen=false;}
    open(cb){counts.open++;this.isOpen=true;queueMicrotask(cb);}
    close(cb){counts.close++;this.isOpen=false;queueMicrotask(cb);}
    write(incoming,cb){
      writes.push(incoming.trim());cb?.();
      const [kind,a,b,c]=incoming.trim().split('|');
      const line=s=>queueMicrotask(()=>this.emit('data',Buffer.from(s+'\n')));
      switch(kind){
        case 'HELLO': return line('HELLO|SPECTRE|1|'+profile.width+'|'+profile.height+'|'+profile.id);
        case 'CAPS': return line(caps?'CAPS|atomic-readonly-v1':'ERR|?|unknown-command');
        case 'START':
          assert.match(a,/^setup:[a-f0-9]{24}$/);assert.equal(b,'hold');
          generation=ackGeneration;phase='receiving';return line('OK|START|'+generation);
        case 'FRAME':
          assert.equal(Number(a),generation);
          assert.equal(phase,'receiving');
          expectedBytes=Number(b);expectedCrc=c;
          return line('OK|FRAME|'+generation);
        case 'DATA': {
          assert.equal(Number(a),generation);
          assert.equal(Number(b),payload.length);
          const chunk=Buffer.from(c,'hex');
          assert.ok(chunk.length<=128);
          payload=Buffer.concat([payload,chunk]);
          return line('OK|DATA|'+payload.length);
        }
        case 'END':
          assert.equal(Number(a),generation);assert.equal(payload.length,expectedBytes);
          assert.equal(crc32(payload),expectedCrc);
          assert.doesNotMatch(payload.toString(),/(?:^|\n)(?:LEVEL|APPLY)\|/);
          assert.match(payload.toString(),/\nEND\|1\n$/);
          counts.accepted++;phase='ready';
          if(loseFinal){queueMicrotask(()=>this.emit('close'));return;}
          return line('OK|END|'+generation);
        case 'STATE': return line('STATE|'+generation+'|'+phase+'|-1|-1|0|0|1|11382|10000');
        default: assert.fail('Unexpected fake USB command: '+kind);
      }
    }
  }
  return { serial:()=>SerialPort, writes, counts, output:()=>payload.toString() };
}

const offline={platform:'linux',serial:failSerial,input:async()=>read('./bme280.oui'),print:()=>{}};
const send=(d,options)=>runSetup(['send','room.oui','--port',path,'--confirm',d.confirmation],options);

test('first-run generates, validates, previews and dry-runs without touching serial',async()=>{
  const output=[];
  const full=await runSetup(['generate','--sensor','BME280 room monitor'],{...offline,print:s=>output.push(s)});
  assert.equal(output.join('\n')+'\n',read('./bme280.oui'));
  const compact=await runSetup(['generate','--sensor','bme280','--display','esp32-s3-eye-v2.2'],offline);
  assert.equal(compact.source,read('./bme280-compact.oui'));
  assert.notEqual(compact.confirmation,full.confirmation);
  const valid=await runSetup(['validate','room.oui'],offline);
  const result=await runSetup(['preview','room.oui'],{...offline,preview:async doc=>assert.equal(doc.frame,valid.frame)});
  assert.equal(result.digest,valid.digest);
  const d=await runSetup(['send','room.oui','--dry-run'],offline);
  assert.equal(d.dryRun,true);assert.equal(d.digest,valid.digest);
  await assert.rejects(runSetup(['generate','--sensor','BMP280'],offline),/Unknown sensor recipe/);
  await assert.rejects(runSetup(['generate','--sensor','BME280','--display','n16r8'],offline),/Unknown display profile/);
  await assert.rejects(runSetup(['send','room.oui','--port',path,'--confirm','incorrect'],offline),/No port was opened/);
});

test('one explicitly selected fake port accepts one whole read-only frame',async()=>{
  const p=fakePeer();
  const d=await runSetup(['send','room.oui','--dry-run'],offline);
  const result=await send(d,{...offline,serial:p.serial});
  assert.equal(result.generation,ackGeneration);
  assert.equal(result.state.phase,'ready');assert.equal(result.state.commits,0);
  const valid=await runSetup(['validate','room.oui'],offline);
  assert.equal(p.output(),valid.frame);
  assert.deepEqual(p.counts,{open:1,close:1,accepted:1});
  assert.deepEqual(p.writes.slice(0,2),['HELLO','CAPS']);
  assert.equal(p.writes.filter(x=>x.startsWith('START|')).length,1);
  assert.equal(p.writes.filter(x=>x.startsWith('END|')).length,1);
  assert.ok(p.writes.every(x=>!x.startsWith('TOUCH|')));
});

test('wrong port, wrong target, missing capability and lost final ACK never retry',async()=>{
  const d=await runSetup(['send','room.oui','--dry-run'],offline);
  let p=fakePeer();
  await assert.rejects(runSetup(['send','room.oui','--port','/dev/ttyACM8','--confirm',d.confirmation],
    {...offline,serial:p.serial}),/not currently listed/);
  assert.deepEqual(p.counts,{open:0,close:0,accepted:0});
  p=fakePeer({device:{id:'wrong-board'}});
  await assert.rejects(send(d,{...offline,serial:p.serial}),{code:'WRONG_TARGET'});
  assert.deepEqual(p.writes,['HELLO']);assert.equal(p.counts.open,1);
  p=fakePeer({caps:false});
  await assert.rejects(send(d,{...offline,serial:p.serial}),/does not advertise atomic read-only/);
  assert.deepEqual(p.writes,['HELLO','CAPS']);assert.equal(p.counts.open,1);
  p=fakePeer({loseFinal:true});
  await assert.rejects(send(d,{...offline,serial:p.serial}),/Nothing will retry automatically/);
  assert.deepEqual(p.counts,{open:1,close:1,accepted:1});
  assert.equal(p.writes.filter(x=>x.startsWith('START|')).length,1);
});
