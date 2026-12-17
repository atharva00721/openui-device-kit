import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { UsbPanel, crc32, FRAME_BYTES, CHUNK_BYTES, stateReply } from './protocol.mjs';
import { publicCi, recovery } from './scenarios.mjs';

class Fixture extends EventEmitter {
  constructor(){super();this.generation=0xfffff*2**32;this.phase='idle';this.level=-1;this.applied=-1;
    this.touched=false;this.commits=0;this.doc='';this.frames=[];this.chunks=[];this.sent=[];}
  respond(s) {
    const half=Math.floor(s.length/2);
    queueMicrotask(()=>{this.emit('data',Buffer.from(s.slice(0,half)));this.emit('data',Buffer.from(s.slice(half)+'\r\n'))});
  }
  write(input,done) {
    assert.equal(typeof input,'string');assert.equal(input.endsWith('\n'),true);
    const [cmd,...fields]=input.trimEnd().split('|');this.sent.push(cmd+'|'+fields.join('|'));
    done?.();
    if(this.mute===cmd)return;
    const bad=(why)=>this.respond('ERR|'+cmd+'|'+why),ok=extra=>this.respond('OK|'+cmd+'|'+extra);
    const generation=Number(fields[0]);
    if(cmd==='HELLO'){
      this.respond('x'.repeat(850));
      this.respond(this.identify??'HELLO|SPECTRE|1|480|360|test-fixture');
    }else if(cmd==='START') {
      const [doc,mode]=fields;
      if(mode==='retry'&&(this.doc!==doc||this.phase!=='interrupted'))return bad('retry-order');
      if(mode!=='retry'){
        this.touched=false;this.level=-1;this.applied=-1;this.commits=0;
      }
      this.doc=doc;this.generation++;this.phase='receiving';this.packet=null;
      ok(this.generation);
    }else if(cmd==='STATE'){
      this.respond(['STATE',this.generation,this.phase,this.level,this.applied,this.commits,Number(this.touched),this.frames.length,0,0].join('|'));
    }else {
      if(generation!==this.generation)return bad('generation');
      if(cmd==='FRAME'){
        if(this.phase!=='receiving')return bad('not-receiving');
        const len=Number(fields[1]);if(!len||len>FRAME_BYTES)return bad('size');
        this.packet={len,crc:fields[2],body:Buffer.alloc(0)};
        ok(generation);
      }else if(cmd==='DATA'){
        const offset=Number(fields[1]),chunk=Buffer.from(fields[2],'hex');
        if(offset!==this.packet?.body.length||!chunk.length||chunk.length>CHUNK_BYTES)return bad('offset');
        this.chunks.push(chunk.length);
        this.packet.body=Buffer.concat([this.packet.body,chunk]);
        ok(this.badOffset??this.packet.body.length);
      }else if(cmd==='END'){
        if(!this.packet||this.packet.body.length!==this.packet.len||this.forceCrc||crc32(this.packet.body)!==this.packet.crc)return bad('crc');
        const body=this.packet.body.toString('ascii');
        this.frames.push(body);this.packet=null;
        const initial=body.match(/^LEVEL\|[^|]+\|[^|]+\|(\d+)$/m);
        if(initial&&!this.touched)this.level=Number(initial[1]);
        this.phase=body.endsWith('END|1\n')?'ready':'receiving';
        ok(generation);
      }else if(cmd==='FAIL'){
        this.packet=null;this.phase='interrupted';ok(generation);
      }else if(cmd==='TOUCH'){
        const [x,y,down]=fields.slice(1).map(Number);
        if(x===320&&y===172&&down===1){this.touched=true;this.level=70}
        if(x===160&&y===298&&down===0&&this.phase==='ready'){this.commits++;this.applied=this.level}
        ok(generation);
      }else bad('unknown');
    }
  }
}

test('CRC32 matches IEEE fixture; state parser enforces shape and sane bit/level ranges',()=>{
  assert.equal(crc32(Buffer.from('123456789')),'cbf43926');
  assert.deepEqual(stateReply('STATE|7|receiving|70|-1|0|1|3|4294967295|12'),
    {generation:7,phase:'receiving',level:70,applied:-1,commits:0,touched:true,paints:3,heapFree:4294967295,heapMin:12});
  assert.throws(()=>stateReply('STATE|7|bogus|70|-1|0|1|3|1|1'));
  assert.throws(()=>stateReply('STATE|7|ready|101|-1|0|1|3|1|1'));
});

test('recovery comparator checks safe commit behavior, untouched default and touched slider',async()=>{
  for(const touch of [false,true]){
    const port=new Fixture(),p=new UsbPanel(port);
    const hi=await p.hello();assert.equal(hi.build,'test-fixture');
    assert.ok((await p.state()).generation>2**32);
    const r=await recovery(p,{touch});
    assert.equal(r.baseline.phase,'ready');
    assert.equal(r.cut.phase,'interrupted');
    assert.equal(r.cut.commits,0);
    assert.equal(r.final.level,touch?70:15);
    assert.equal(r.final.commits,touch?1:0);
    assert(port.chunks.every(n=>n<=128));
    assert(p.stats().frameBytes<p.stats().wireBytes);
    assert.equal(p.stats().frames,port.frames.length);
    p.close();
  }
});

test('historical CI replay sends two read-only frame documents and no pointer command',async()=>{
  const port=new Fixture(),p=new UsbPanel(port);
  await p.hello();
  const r=await publicCi(p);
  assert.equal(r.evidence.failed.conclusion,'failure');assert.equal(r.evidence.passed.conclusion,'success');
  assert(Date.parse(r.evidence.failed.updated)<Date.parse(r.evidence.passed.updated));
  assert.equal(port.frames.length,2);
  assert.match(port.frames[0],/CI CHECK FAILED/);assert.match(port.frames[1],/LATER RUN PASSED/);
  assert(port.sent.every(s=>!s.startsWith('TOUCH|')));
  p.close();
});

test('NACK sends explicit FAIL, while ambiguous ACK and device silence close protocol use',async()=>{
  {
    const port=new Fixture(),p=new UsbPanel(port);
    await p.hello();await p.start('crc-test');
    port.forceCrc=true;
    await assert.rejects(p.frame('BEGIN|Demo\nEND|0\n'),/crc/);
    assert.equal((await p.state()).phase,'interrupted');
    assert.equal(p.stats().frames,0);
    p.close();
  }
  {
    const port=new Fixture(),p=new UsbPanel(port);
    await p.hello();await p.start('bad-offset');
    port.badOffset=999;
    await assert.rejects(p.frame('BEGIN|Demo\nEND|0\n'),/Unexpected ACK/);
    await assert.rejects(p.state(),/Unexpected ACK/);
    assert(port.sent.every(s=>!s.startsWith('END|')));
    p.close();
  }
  {
    const port=new Fixture();port.mute='HELLO';
    const p=new UsbPanel(port,{timeoutMs:25});
    await assert.rejects(p.hello(),/timed out/);
    p.close();
  }
});

test('safe bounds reject malformed or oversized host requests before sending',async()=>{
  const port=new Fixture(),p=new UsbPanel(port);
  await p.hello();
  await assert.rejects(p.start(),/stable/);
  await assert.rejects(p.start('doc\n123'),/stable/);
  await p.start('bounded');
  const n=port.sent.length;
  await assert.rejects(p.frame('a'.repeat(FRAME_BYTES)+'\n'),/bounded/);
  await assert.rejects(p.frame('BEGIN|A\x00B\nEND|0\n'),/printable/);
  await assert.rejects(p.touch(-1,0,false),/bench pointer/);
  assert.equal(port.sent.length,n);
  p.close();
});
