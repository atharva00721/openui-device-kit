import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import assert from 'node:assert/strict';
import { UsbPanel } from './protocol.mjs';
import { recovery,publicCi } from './scenarios.mjs';

const executable=process.argv[2];
if(!executable)throw Error('Expected the built native USB peer path.');
async function run(touch,body){
  const sub=spawn(executable,touch?['bench-touch']:[],{stdio:['pipe','pipe','inherit']});
  const exit=once(sub,'exit');
  const transport=new EventEmitter();
  transport.write=(line,done)=>sub.stdin.write(line,done);
  sub.stdout.on('data',chunk=>transport.emit('data',chunk));
  sub.once('exit',()=>transport.emit('close'));
  sub.on('error',error=>{if(transport.listenerCount('error'))transport.emit('error',error)});
  sub.stdin.on('error',error=>{if(transport.listenerCount('error'))transport.emit('error',error)});
  const client=new UsbPanel(transport);
  try {
    assert.equal((await client.hello()).protocol,1);
    const i=await client.state();assert(i.paints>=1);
    const result=await body(client);
    console.log(JSON.stringify({peer:'native firmware protocol + real LVGL, not physical hardware',result,transport:client.stats()}));
  }finally{
    client.close();
    sub.stdin.end();
    const [code]=await exit;
    assert.equal(code,0);
  }
}

await run(false,async client=>{
  const result=await recovery(client);
  assert(result.recovered.paints>result.baseline.paints);
  const history=await publicCi(client);
  assert(history.observedPassed.paints>history.observedFailed.paints);
  return {recovery:result,publicCi:history};
});
await run(true,async client=>{
  const result=await recovery(client,{touch:true});
  assert(result.recovered.paints>result.baseline.paints);
  const gen=await client.start('lost-usb-ack');
  await client.frame('BEGIN|NO FINAL FRAME\nEND|0\n');
  const waiting=await client.state();
  assert.equal(waiting.generation,gen);
  assert.equal(waiting.phase,'receiving');
  return result;
});
