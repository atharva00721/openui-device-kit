import { panel, drill, playDocument } from './core.mjs';
import { recovery, examples, deskStages, subset } from './examples.mjs';

const $=id=>document.getElementById(id);
const screen=$('screen'), ctx=screen.getContext('2d',{alpha:false}), rgba=ctx.createImageData(480,360);
const source=$('source'), select=$('example'), next=$('next'), start=$('tryRenderer');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let d, mode='drill', phase='boot', desk=0, seq=0, disconnect, retryLevel=null;
let drillActive=false, streamDefault, focusAfterOpening=false;
let received=0,total=0,pointer=null,lastPoint,lastUI='';
let docSource='', scriptError='';
const updateText=(id,value)=>{const element=$(id);if(element.textContent!==String(value))element.textContent=value};
function text(phaseText,title,hint,nextLabel,wait=false){
  updateText('step',phaseText);
  $('step').classList.toggle('bad',phase==='failed'||phase==='invalid'||(mode==='desk'&&phase==='ready'&&desk===1));
  updateText('title',title);
  updateText('hint',hint);
  updateText('next',nextLabel);
  next.setAttribute('aria-disabled',String(wait));
}
function diagnostics(message='',bad=false){
  updateText('diagnostic',message);
  $('diagnostic').classList.toggle('bad',bad);
}
function publish(frame){
  received=frame.trim().split('\n').length;
  if(mode==='drill')streamDefault=frame.match(/^control = Level\("Target airflow", (\d+)\)$/m)?.[1];
  updateText('code',frame);
  update();
}
function update(){
  const {level,applied,ready,commits,touched}=d.state();
  const key=[mode,phase,desk,level,ready,applied,commits,touched,received,scriptError,drillActive].join();
  if(key===lastUI)return;
  lastUI=key;
  document.body.dataset.mode=mode;
  const playing=mode==='drill'&&drillActive;
  document.body.dataset.active=String(playing);
  document.body.dataset.signal=phase==='failed'?'interrupted':phase==='invalid'||(mode==='desk'&&desk===1&&phase==='ready')?'failed':phase!=='ready'||(mode==='desk'&&desk===0)?'receiving':'passed';
  const recoveryStep=!playing?-1:phase==='start'||phase==='open'?0:phase==='failed'?1:2;
  for(const [i,item] of document.querySelectorAll('.recovery-steps li').entries()){
    if(i===recoveryStep)item.setAttribute('aria-current','step');
    else item.removeAttribute('aria-current');
  }
  next.hidden=mode==='drill'&&!drillActive;
  $('startLabel').textContent=playing?'Go to live renderer':'Try live renderer';
  updateText('modeLabel',mode==='desk'?'SIMULATED BUILD':mode==='drill'?'RECOVERY TEST':'OPENUI LAB');
  for(const [i,item] of document.querySelectorAll('.steps li').entries()){
    if(mode==='desk'&&i===desk)item.setAttribute('aria-current','step');
    else if(item.hasAttribute('aria-current'))item.removeAttribute('aria-current');
  }
  updateText('model',mode==='drill'&&streamDefault!==undefined?streamDefault+'%':'—');
  updateText('level',level<0?'—':level+'%');
  updateText('count',commits);
  updateText('lines',received ? received+' / '+total+' lines' : '');
  $('input').hidden=(mode==='drill'&&!drillActive)||level<0||!d.slider();
  if(level>=0&&$('value').value!==String(level))$('value').value=level;
  $('accessibleApply').hidden=mode==='drill'||!ready||!d.action();
  $('reset').textContent=playing?'Restart recovery':'Try stream recovery';
  if(phase==='invalid'){
    text('INVALID SOURCE','Nothing applied.',scriptError,'Edit OpenUI');
  }else if(mode==='desk'){
    if(phase!=='ready'){
      text('RECEIVING','Loading the desk…','OpenUI is streaming into the display.','Receiving…',true);
    }else{
      const s=deskStages[desk];
      text(s.status,s.title,commits&&applied>=0?'Saved '+applied+'% locally. '+s.hint:s.hint,s.next);
    }
  }else if(mode==='editor'){
    if(phase==='ready'&&ready){
      text('RENDERED',commits&&applied>=0?'Saved '+applied+'% locally.':'Your screen is live.','Your OpenUI is running in LVGL. All inputs stay here.','Edit OpenUI');
    }else{
      text('RECEIVING','Rendering OpenUI…','Only this browser sees the document.','Receiving…',true);
    }
  }else if(!drillActive){
    text('READY TO TRY','Airflow control','Runs here, on a sample stream. Apply is locked until the stream finishes.','Cut stream',true);
  }else if(phase==='start'||phase==='open'){
    text('01 / 03 · RECEIVING',touched?'Your edit is local.':'Move the slider.',touched?'Cut the stream before the chart arrives. Apply is locked.':'Drag the knob or use Adjust slider. Apply is locked.','Cut stream',phase!=='open');
  }else if(phase==='failed'){
    text('02 / 03 · INTERRUPTED','Apply is locked.','The stream ended early. The retry suggests 15% for the same slider.','Retry stream');
  }else if(phase==='retry'||!ready){
    text('03 / 03 · RETRYING','Rebuilding the panel…','Apply unlocks only after the new stream finishes cleanly.','Receiving…',true);
  }else if(commits){
    text('03 / 03 · APPLIED','Applied '+applied+'% locally.','The interruption sent no Apply action. Restart to test another value.','Restart recovery');
  }else{
    const kept=retryLevel!==null&&level===retryLevel;
    text('03 / 03 · COMPLETE',kept?'Your '+level+'% survived.':'Your setting is ready.',kept?'The retry suggested 15%, but your edit won. Apply it to the simulator.':'Untouched controls adopt the new 15% default. Apply it to the simulator or try again.','Apply to simulator');
  }
}
function cancel(){
  const id=++seq;
  if(pointer!==null){lastPoint=[0,0];release()}
  disconnect?.();disconnect=undefined;
  return id;
}
function clear(program){
  received=0;streamDefault=undefined;total=program.trim().split('\n').length;
  docSource=program;
  updateText('code','');
}
async function startRecovery(retry=false, active=true){
  const run=cancel();
  retryLevel=retry&&d.state().touched?d.state().level:null;
  drillActive=active;
  mode='drill';phase=retry?'retry':'start';
  if(!retry){source.value=recovery.source;select.value='recovery';diagnostics()}
  clear(recovery.source);
  const cut=new Promise(r=>disconnect=r);
  const result=await drill(d,retry,cut,frame=>{
    if(!retry&&frame.trim().split('\n').length===4)phase='open';
    publish(frame);
    if(focusAfterOpening&&phase==='open'){focusAfterOpening=false;focusRenderer()}
  },delay,()=>seq===run);
  if(seq===run){phase=result;update()}
}
async function render(program, context, jump=false){
  const run=cancel();
  clear(program);scriptError='';drillActive=false;focusAfterOpening=false;mode=context;phase='render';
  diagnostics('Rendering…');
  if(jump) $('screen').focus();
  try{
    const accepted=await playDocument(d,program,publish,delay,()=>seq===run);
    if(seq!==run||!accepted)return;
    phase='ready';
    diagnostics('Rendered in LVGL. No model calls.');
  }catch(error){
    if(seq!==run)return;
    phase='invalid';
    scriptError=error.message;
    diagnostics(scriptError,true);
    $('playground').open=true;
    if(jump)source.focus();
  }
  update();
}
function showDesk(n=0,jump=false){
  desk=n;
  source.value=deskStages[n].source;
  select.value='desk';
  return render(source.value,'desk',jump);
}
function openEditor(){
  $('playground').open=true;
  source.focus();
}
function focusRenderer(){
  ($('input').hidden?screen:$('value')).focus();
}
function activateRecovery(){
  if(mode!=='drill'){
    focusAfterOpening=true;
    startRecovery().catch(failure);
  }else{
    drillActive=true;
    update();
    if(phase==='start')focusAfterOpening=true;
    else focusRenderer();
  }
}
function click(x,y){
  if((mode==='drill'&&!drillActive)||pointer!==null||!Number.isFinite(x)||!Number.isFinite(y))return;
  d.point(x,y,true);d.point(x,y,false);update();
}
function setLevel(value){
  const s=d.slider();
  if(!s)return;
  const level=Math.min(100,Math.max(0,Number(value)));
  click(s.left+(s.right-s.left)*level/100,s.y);
}
function apply(){const a=d.action();if(a&&d.state().ready)click(a.x,a.y)}
function locate(event){
  const r=screen.getBoundingClientRect();
  return [(event.clientX-r.left)*480/r.width,(event.clientY-r.top)*360/r.height];
}
function release(){
  if(pointer===null)return;
  pointer=null;d.point(...lastPoint,false);update();
}
function failure(error){
  console.error(error);phase='error';
  text('UNAVAILABLE','The simulator did not start.','Reload to try again, or see the earlier desktop recording below.','Reload');
  next.hidden=false;
  next.disabled=false;
  start.disabled=true;
  $('next').onclick=()=>location.reload();
  $('reset').disabled=true;
  $('run').disabled=true;
}
async function boot(){
  const response=await fetch(new URL('./panel.wasm', import.meta.url));if(!response.ok)throw Error('WASM unavailable');
  d=await panel(await response.arrayBuffer());
  d.theme?.(1);
  let last=performance.now();
  function paint(now){
    if(phase==='error')return;
    if(d.tick(Math.max(1,Math.min(120,Math.round(now-last))),rgba.data))ctx.putImageData(rgba,0,0);
    last=now;update();requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
  screen.onpointerdown=event=>{
    if((mode==='drill'&&!drillActive)||pointer!==null||event.button!==0)return;
    pointer=event.pointerId;lastPoint=locate(event);screen.setPointerCapture(pointer);
    d.point(...lastPoint,true);update();
  };
  screen.onpointermove=event=>{
    if(event.pointerId===pointer){lastPoint=locate(event);d.point(...lastPoint,true);update()}
  };
  screen.onpointerup=event=>{if(event.pointerId===pointer){lastPoint=locate(event);release()}};
  screen.onlostpointercapture=screen.onpointercancel=event=>{
    if(event.pointerId===pointer){lastPoint=[0,0];release()}
  };
  screen.onkeydown=e=>{
    if(mode==='drill'&&!drillActive)return;
    const state=d.state();
    if(['ArrowLeft','ArrowRight'].includes(e.key)&&state.level>=0){
      e.preventDefault();setLevel(state.level+(e.key==='ArrowLeft'?-5:5));
    }
    if(e.key==='Enter'&&!e.repeat&&state.ready){e.preventDefault();apply()}
  };
  $('value').oninput=e=>setLevel(e.currentTarget.valueAsNumber);
  $('accessibleApply').onclick=apply;
  for(const link of document.querySelectorAll('a[href="#playground"]'))link.onclick=e=>{e.preventDefault();openEditor()};
  $('reset').disabled=false;
  $('reset').onclick=()=>{focusAfterOpening=true;startRecovery().catch(failure)};
  next.disabled=false;
  start.disabled=false;
  start.onclick=activateRecovery;
  $('startDesk').onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    showDesk(0,true).catch(failure);
  };
  next.onclick=()=>{
    if(next.getAttribute('aria-disabled')==='true')return;
    if(phase==='invalid'||(mode==='editor'&&phase==='ready'))openEditor();
    else if(mode==='desk'&&phase==='ready')showDesk((desk+1)%deskStages.length).catch(failure);
    else if(phase==='open')disconnect?.();
    else if(phase==='failed')startRecovery(true).catch(failure);
    else if(mode==='drill'&&phase==='ready'&&!d.state().commits)apply();
    else if(mode==='drill'&&phase==='ready')startRecovery().catch(failure);
  };
  for(const [id, fixture] of Object.entries({...examples,recovery}))select.add(new Option(fixture.name,id));
  select.onchange=()=>{if(select.value)source.value=select.value==='recovery'?recovery.source:examples[select.value].source;diagnostics('Ready to render this source.')};
  source.oninput=()=>diagnostics(source.value===docSource?'Showing this source.':'Edits not rendered yet.');
  $('run').disabled=false;
  $('run').onclick=()=>render(source.value,'editor',true);
  updateText('subset',subset);
  const openLinkedLab=()=>{if(location.hash==='#playground')openEditor()};
  window.addEventListener('hashchange',openLinkedLab);
  openLinkedLab();
  if(new URLSearchParams(location.search).get('example')==='ci')await showDesk();
  else await startRecovery(false,false);
}
const snippet=$('snippet'), copy=$('copySnippet');
if(copy&&snippet){
  copy.hidden=!navigator.clipboard?.writeText;
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(snippet.textContent.trim());
      copy.textContent='Copied';
      updateText('copyStatus','CMake code copied.');
    }catch{
      snippet.focus();
      updateText('copyStatus','Clipboard unavailable. Select and copy the CMake code.');
    }
  };
}
boot().catch(failure);
