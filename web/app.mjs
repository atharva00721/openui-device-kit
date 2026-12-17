import { panel, drill, playDocument } from './core.mjs';
import { recovery, examples, deskStages, subset } from './examples.mjs';

const $=id=>document.getElementById(id);
const screen=$('screen'), ctx=screen.getContext('2d',{alpha:false}), rgba=ctx.createImageData(480,360);
const movie=$('film'), video=movie.querySelector('video'), source=$('source'), select=$('example');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let d, mode='desk', phase='boot', desk=0, seq=0, disconnect, retryLevel=null;
let received=0,total=0,pointer=null,lastPoint,lastUI='';
let docSource='', scriptError='';
const updateText=(id,value)=>{const element=$(id);if(element.textContent!==String(value))element.textContent=value};
function text(phaseText,title,hint,next,wait=false){
  updateText('step',phaseText);
  $('step').classList.toggle('bad',phase==='failed'||phase==='invalid'||(mode==='desk'&&phase==='ready'&&desk===1));
  updateText('title',title);
  updateText('hint',hint);
  updateText('next',next);
  $('next').disabled=wait;
}
function diagnostics(message='',bad=false){
  updateText('diagnostic',message);
  $('diagnostic').classList.toggle('bad',bad);
}
function publish(frame){
  received=frame.trim().split('\n').length;
  updateText('code',frame);
  update();
}
function update(){
  const {level,applied,ready,commits,touched}=d.state();
  const key=[mode,phase,desk,level,ready,applied,commits,touched,received,scriptError].join();
  if(key===lastUI)return;
  lastUI=key;
  document.body.dataset.mode=mode;
  document.body.dataset.signal=phase==='invalid'||phase==='failed'||(mode==='desk'&&desk===1&&phase==='ready')?'failed':phase!=='ready'?'receiving':mode==='desk'&&desk===0?'receiving':'passed';
  updateText('modeLabel',mode==='desk'?'SIMULATED BUILD':mode==='drill'?'RECOVERY TEST':'OPENUI LAB');
  for(const [i,item] of document.querySelectorAll('.steps li').entries()){
    if(mode==='desk'&&i===desk)item.setAttribute('aria-current','step');
    else if(item.hasAttribute('aria-current'))item.removeAttribute('aria-current');
  }
  updateText('model',mode==='drill'&&received>=3?(phase==='retry'||phase==='ready'?'15%':'42%'):'—');
  updateText('level',level<0?'—':level+'%');
  updateText('count',commits);
  updateText('lines',received ? received+' / '+total+' lines' : '');
  $('input').hidden=level<0 || !d.slider();
  if(level>=0&&$('value').value!==String(level))$('value').value=level;
  $('accessibleApply').hidden=mode==='drill'||!ready||!d.action();
  $('reset').textContent=mode==='drill'?'Exit recovery':'Try stream recovery →';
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
  }else if(phase==='start'||phase==='open'){
    text('01 / 03 · RECEIVING',touched?'Your edit is local.':'Move the slider.',touched?'Now cut the stream before the chart arrives. Apply stays locked.':'Drag the knob or use the slider below the display. The stream waits here until you cut it.','Cut stream',phase!=='open');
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
  received=0;total=program.trim().split('\n').length;
  docSource=program;
  updateText('code','');
}
async function startRecovery(retry=false){
  const run=cancel();
  if(retry)retryLevel=d.state().touched?d.state().level:null;
  mode='drill';phase=retry?'retry':'start';
  if(!retry){source.value=recovery.source;select.value='recovery';diagnostics()}
  clear(recovery.source);
  const cut=new Promise(r=>disconnect=r);
  const result=await drill(d,retry,cut,frame=>{
    if(!retry&&frame.trim().split('\n').length===4)phase='open';
    publish(frame);
  },delay,()=>seq===run);
  if(seq===run){phase=result;update()}
}
async function render(program, context, jump=false){
  const run=cancel();
  clear(program);scriptError='';mode=context;phase='render';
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
function click(x,y){
  if(pointer!==null||!Number.isFinite(x)||!Number.isFinite(y))return;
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
  text('UNAVAILABLE','Try the walkthrough.','The simulator did not start. Watch the desktop demo or reload.','Reload');
  $('next').onclick=()=>location.reload();
  $('reset').disabled=true;
  $('run').disabled=true;
}
async function boot(){
  const response=await fetch('panel.wasm');if(!response.ok)throw Error('WASM unavailable');
  d=await panel(await response.arrayBuffer());
  let last=performance.now();
  function paint(now){
    if(phase==='error')return;
    if(d.tick(Math.max(1,Math.min(120,Math.round(now-last))),rgba.data))ctx.putImageData(rgba,0,0);
    last=now;update();requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
  screen.onpointerdown=event=>{
    if(pointer!==null||event.button!==0)return;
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
  $('reset').onclick=()=>{
    screen.focus();
    if(mode==='drill')showDesk().catch(failure);
    else startRecovery().catch(failure);
  };
  $('next').onclick=()=>{
    if(phase==='invalid'||(mode==='editor'&&phase==='ready'))openEditor();
    else if(mode==='desk'&&phase==='ready')showDesk((desk+1)%deskStages.length).catch(failure);
    else if(phase==='open')disconnect?.();
    else if(phase==='failed')startRecovery(true).catch(failure);
    else if(mode==='drill'&&phase==='ready'&&!d.state().commits)apply();
    else if(mode==='drill'&&phase==='ready')startRecovery().catch(failure);
  };
  $('watch').onclick=e=>{
    if(!movie.showModal)return;
    e.preventDefault();movie.showModal();video.play().catch(()=>{});
  };
  movie.onclose=()=>video.pause();
  $('close').onclick=()=>movie.close();
  movie.onclick=e=>{if(e.target===movie)movie.close()};
  for(const [id, fixture] of Object.entries({...examples,recovery}))select.add(new Option(fixture.name,id));
  select.onchange=()=>{if(select.value)source.value=select.value==='recovery'?recovery.source:examples[select.value].source;diagnostics('Ready to render this source.')};
  source.oninput=()=>diagnostics(source.value===docSource?'Showing this source.':'Edits not rendered yet.');
  $('run').disabled=false;
  $('run').onclick=()=>render(source.value,'editor',true);
  updateText('subset',subset);
  await showDesk();
}
boot().catch(failure);
