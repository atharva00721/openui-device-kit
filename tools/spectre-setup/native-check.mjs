import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { prepareDocument } from './documents.mjs';
import { sendPrepared } from './workflow.mjs';

const target=process.argv[2];
if(!target)throw Error('Provide the compiled firmware protocol + real LVGL peer executable.');
const path='/dev/ttyACM255';
class PipePort extends EventEmitter {
  static writes=[];
  static list(){return [{path}]}
  open(done){
    const peer=this.peer=spawn(target,[],{stdio:['pipe','pipe','inherit']});
    peer.once('spawn',()=>{this.isOpen=true;done()});
    peer.once('error',done);
    peer.once('exit',()=>{this.isOpen=false;this.emit('close')});
    peer.stdout.on('data',b=>this.emit('data',b));
    peer.stdin.on('error',e=>{if(this.listenerCount('error'))this.emit('error',e)});
  }
  write(line,done){PipePort.writes.push(line.trimEnd());this.peer.stdin.write(line,done)}
  close(done){
    this.peer.once('exit',code=>done(code===0?undefined:Error('Desktop peer stopped: '+code)));
    this.peer.stdin.end();
  }
}
const doc=prepareDocument('root = Stack([Readout("TEMPERATURE", 22.4, " C")], "column", "s", "USB SETUP CHECK")',{device:true});
const loaded=await sendPrepared(PipePort,doc,{path,platform:'linux',confirm:doc.confirmation});
assert.equal(loaded.state.phase,'ready');
assert.equal(loaded.state.commits,0);
assert.equal(loaded.state.level,-1);
assert.ok(loaded.state.paints>=1);
assert.equal(PipePort.writes[0],'HELLO');
assert.equal(PipePort.writes[1],'CAPS');
assert.equal(PipePort.writes.filter(s=>s.startsWith('START|')&&s.endsWith('|hold')).length,1);
assert.equal(PipePort.writes.filter(s=>s.startsWith('END|')).length,1);
assert.ok(!PipePort.writes.some(s=>s.startsWith('TOUCH|')));
console.log('Setup sent one confirmed read-only atomic frame through the firmware parser + real LVGL desktop peer. No physical port.');
