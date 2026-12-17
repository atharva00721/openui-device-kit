import assert from 'node:assert/strict';
import { decoder, demoProgram } from '../../renderer.mjs';

const decodeFrame=(source,done)=>decoder()(source,done);
function check(actual,expected,label) {
  for(const [key,value] of Object.entries(expected))assert.equal(actual[key],value,label+': '+key);
}

export async function recovery(client,{touch=false}={}) {
  const healthy=await client.start('healthy-control');
  await client.frame(decodeFrame(demoProgram,true));
  const baseline=await client.state();
  check(baseline,{generation:healthy,phase:'ready',level:42,commits:0},'Healthy frame');

  const doc='airflow-recovery',original=await client.start(doc),pieces=demoProgram.split('\n'),parse=decoder();
  const tap=async(x,y)=>{await client.touch(x,y,true);await client.touch(x,y,false)};
  for(let i=1;i<=4;i++){
    const partial=parse(pieces.slice(0,i).join('\n')+'\n',false);
    if(partial)await client.frame(partial);
  }
  const before=await client.state();
  check(before,{generation:original,phase:'receiving',level:42,commits:0},'Partial preview');
  if(touch){
    await tap(320,172);await tap(164,215);
    check(await client.state(),{level:70,touched:true,commits:0},'Edit saved locally; early Apply forbidden');
  }
  await client.fail();
  const cut=await client.state();
  check(cut,{generation:original,phase:'interrupted',commits:0,level:touch?70:42},'Dropped source');
  if(touch){
    await tap(164,215);
    check(await client.state(),{commits:0},'Interrupted stream cannot Apply');
  }
  const retry=await client.start(doc,{retry:true});
  assert.notEqual(retry,original,'Retry must use a fresh generation');
  await client.frame(decodeFrame(demoProgram.replace('airflow", 42','airflow", 15'),true));
  const recovered=await client.state();
  check(recovered,{generation:retry,phase:'ready',level:touch?70:15,commits:0},'Clean retry before Apply');
  if(touch)await tap(160,298);
  const final=await client.state();
  check(final,{generation:retry,phase:'ready',level:touch?70:15,commits:touch?1:0,applied:touch?70:-1},'Final state');
  return {scenario:'airflow-recovery',benchPointerInjection:touch,baseline,before,cut,recovered,final};
}

export const evidence=Object.freeze({
  source:'lvgl/lvgl',workflow:'Validate pkg-config and CMake config',workflowId:278915413,branch:'master',
  failed:Object.freeze({id:49826506098,number:3051,updated:'2026-12-16T15:01:51Z',conclusion:'failure',url:'https://github.com/lvgl/lvgl/actions/runs/49826506098'}),
  passed:Object.freeze({id:49832892132,number:3052,updated:'2026-12-16T15:29:22Z',conclusion:'success',url:'https://github.com/lvgl/lvgl/actions/runs/49832892132'})
});
const ciDocument=(status,event)=>[
  'root = Panel("'+status+'", [run])','run = Readout("LVGL CI RUN", '+event.number+', "")'
].join('\n');
export async function publicCi(client,{pause=async()=>{}}={}) {
  const failed=await client.start('public-github-run');
  await client.frame(decodeFrame(ciDocument('CI CHECK FAILED',evidence.failed),true));
  const observedFailed=await client.state();
  check(observedFailed,{generation:failed,phase:'ready',commits:0,level:-1},'Read-only CI failure screen');
  await pause();
  const passed=await client.start('public-github-run');
  await client.frame(decodeFrame(ciDocument('LATER RUN PASSED',evidence.passed),true));
  const observedPassed=await client.state();
  check(observedPassed,{generation:passed,phase:'ready',commits:0,level:-1},'Read-only CI success screen');
  return {scenario:'historical-public-ci-replay',evidence,observedFailed,observedPassed,
    limits:'Later run of same workflow and branch; not a rerun or a fix by Spectre.'};
}
