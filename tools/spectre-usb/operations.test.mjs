import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { diagnose, discover, HostError, isNativePath, perform, probe } from './operations.mjs';

const path='/dev/cu.usbmodem7';
const platform='darwin';
function harness({modes=[],ports=[{path}],listPort=async()=>ports}={}) {
  const seen={opens:[],closes:[],writes:[],lists:0,ports:[]};
  class TestPort extends EventEmitter {
    static async list(){seen.lists++;return listPort()}
    constructor(opts) {
      super();this.opts=opts;this.isOpen=false;this.index=seen.ports.length;
      this.mode=modes[this.index]??{};seen.ports.push(this);
    }
    open(cb){
      seen.opens.push(this.opts);
      const finish=()=>{
        if(!this.mode.openError)this.isOpen=true;
        cb(this.mode.openError);
      };
      if(this.mode.openDelay)setTimeout(finish,this.mode.openDelay);else queueMicrotask(finish);
    }
    close(cb){
      seen.closes.push(this.index);
      if(!this.mode.closeError)this.isOpen=false;
      queueMicrotask(()=>cb(this.mode.closeError));
    }
    write(text,cb){
      seen.writes.push([this.index,text]);
      cb?.();
      if(this.mode.silence)return;
      if(this.mode.closeOnState&&text==='STATE\n'){queueMicrotask(()=>this.emit('close'));return;}
      if(this.mode.closeOnStart&&text.startsWith('START|')){queueMicrotask(()=>this.emit('close'));return;}
      const reply=text==='HELLO\n'?
        'HELLO|SPECTRE|'+(this.mode.version??1)+'|480|360|'+(this.mode.id??'esp32s3-headless'):
        text==='STATE\n'?'STATE|0|idle|-1|-1|0|0|1|192000|180000':'ERR|?|unexpected';
      queueMicrotask(()=>this.emit('data',Buffer.from(reply+'\n')));
    }
  }
  return {TestPort,seen};
}

test('diagnostics only enumerate and sort native paths, with no port guessing',async()=>{
  const {TestPort,seen}=harness({ports:[
    {path:'/dev/cu.usbmodem21',serialNumber:'not-output'},
    {path:'/dev/cu.usbmodem7',manufacturer:'not-output'},
    {path:'/dev/cu.usbmodem7'},
    {path:'/dev/cu.usbserial-111'},
    {path:'/dev/cu.Bluetooth-Incoming-Port'},
    {path:'/dev/ttyACM4'}
  ]});
  assert.deepEqual((await diagnose(TestPort,platform)).candidates,[path,'/dev/cu.usbmodem21']);
  assert.deepEqual(await discover(TestPort,'linux'),['/dev/ttyACM4']);
  assert.deepEqual(await discover(TestPort,'win32'),[]);
  assert.equal(seen.opens.length,0);
  assert.equal(seen.ports.length,0);
  assert.equal(isNativePath('/dev/cu.usbmodem../../wrong',platform),false);
  assert.equal(isNativePath('/dev/cu.usbmodem7','linux'),false);
  await assert.rejects(probe(TestPort,{platform,path:'/dev/cu.usbmodem8'}),{code:'PORT_ABSENT'});
  assert.equal(seen.opens.length,0);
});
test('opt-in retry only sends read-only commands to the same chosen native port',async()=>{
  const {TestPort,seen}=harness({modes:[{silence:true},{}]});
  const pauses=[];
  const result=await probe(TestPort,{path,platform,attempts:2,timeoutMs:25},async ms=>pauses.push(ms));
  assert.equal(result.attempts,2);assert.equal(result.state.phase,'idle');
  assert.deepEqual(seen.writes,[[0,'HELLO\n'],[1,'HELLO\n'],[1,'STATE\n']]);
  assert.deepEqual(seen.opens.map(p=>[p.path,p.lock,p.autoOpen]),[[path,true,false],[path,true,false]]);
  assert.deepEqual(seen.closes,[0,1]);
  assert.deepEqual(pauses,[300]);
  assert(seen.ports.every(p=>p.listenerCount('data')===0&&p.listenerCount('error')===0));
});
test('incompatible version and wrong build do not send or retry a fixture',async()=>{
  for(const [mode,code] of [[{version:2},'USB_VERSION'],[{id:'other-display'},'WRONG_TARGET']]){
    const {TestPort,seen}=harness({modes:[mode]});
    await assert.rejects(probe(TestPort,{path,platform,attempts:3}),{code});
    assert.deepEqual(seen.writes,[[0,'HELLO\n']]);
    assert.deepEqual(seen.closes,[0]);
  }
});
test('permission and close failures never trigger another open',async()=>{
  for(const [mode,code] of [[{openError:Object.assign(Error('Permission denied'),{code:'EACCES'})},'EACCES'],[{closeError:Error('driver busy')},'CLOSE_FAILED']]){
    const {TestPort,seen}=harness({modes:[mode]});
    await assert.rejects(probe(TestPort,{path,platform,attempts:3}),{code});
    assert.equal(seen.opens.length,1);
  }
});
test('the default probe and a demo run each open once when a link drops',async()=>{
  {
    const {TestPort,seen}=harness({modes:[{closeOnState:true}]});
    await assert.rejects(probe(TestPort,{path,platform}),{code:'USB_DISCONNECTED'});
    assert.equal(seen.opens.length,1);
    assert.deepEqual(seen.writes,[[0,'HELLO\n'],[0,'STATE\n']]);
    assert.deepEqual(seen.closes,[0]);
  }
  {
    const {TestPort,seen}=harness({modes:[{closeOnStart:true}]});
    await assert.rejects(perform(TestPort,{path,platform},client=>client.start('fixture')),{code:'USB_DISCONNECTED'});
    assert.equal(seen.opens.length,1);
    assert.deepEqual(seen.writes,[[0,'HELLO\n'],[0,'START|fixture|fresh\n']]);
    assert.deepEqual(seen.closes,[0]);
  }
});
test('abort closes the already-open connection without replay and disposes a late open',async()=>{
  {
    const ctl=new AbortController();
    const {TestPort,seen}=harness({modes:[{silence:true}]});
    const work=probe(TestPort,{path,platform,signal:ctl.signal,attempts:3});
    await pause(8);
    ctl.abort(new HostError('SIGINT','test cancelled'));
    await assert.rejects(work,{code:'SIGINT'});
    assert.deepEqual(seen.writes,[[0,'HELLO\n']]);
    assert.deepEqual(seen.closes,[0]);
  }
  {
    const ctl=new AbortController();
    const {TestPort,seen}=harness({modes:[{openDelay:45}]});
    const work=probe(TestPort,{path,platform,signal:ctl.signal,attempts:3});
    await pause(7);
    ctl.abort(new HostError('SIGINT','test cancelled before open'));
    await assert.rejects(work,{code:'SIGINT'});
    await pause(55);
    assert.deepEqual(seen.writes,[]);
    assert.deepEqual(seen.closes,[0]);
  }
});

test('enumeration and an unconfirmed OS open are bounded without opening another port',async()=>{
  {
    const {TestPort,seen}=harness({listPort:()=>new Promise(()=>{})});
    await assert.rejects(discover(TestPort,platform,{timeoutMs:25}),{code:'LIST_TIMEOUT'});
    assert.equal(seen.opens.length,0);
  }
  {
    const {TestPort,seen}=harness({modes:[{openDelay:55}]});
    await assert.rejects(probe(TestPort,{path,platform,openTimeoutMs:25,attempts:3}),{code:'PORT_OPEN_TIMEOUT'});
    assert.equal(seen.opens.length,1);
    await pause(65);
    assert.deepEqual(seen.writes,[]);
    assert.deepEqual(seen.closes,[0]);
  }
});
