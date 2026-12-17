import {panel,drill} from './core.mjs';
const $=id=>document.getElementById(id);
const screen=$('screen'), ctx=screen.getContext('2d',{alpha:false}), rgba=ctx.createImageData(480,360);
const movie=$('film'), video=movie.querySelector('video');
$('watch').onclick=e=>{
  if(!movie.showModal)return;
  e.preventDefault(); movie.showModal(); video.play().catch(()=>{});
};
movie.onclose=()=>video.pause();
$('close').onclick=()=>movie.close();
movie.onclick=e=>{ if(e.target===movie)movie.close() };

const delay=ms=>new Promise(r=>setTimeout(r,ms));
let d, phase='boot', lastUI='', seq=0, disconnect, pointer=null, lastPoint, retryLevel, received=0;
function copy(step,title,hint,button,disabled=false,preset=false) {
  $('step').textContent=step;
  $('step').classList.toggle('bad',phase==='failed');
  $('title').textContent=title;
  $('hint').textContent=hint;
  $('next').textContent=button;
  $('next').disabled=disabled;
  $('preset').hidden=!preset;
}
function update() {
  const {level,applied,ready,commits,touched}=d.state();
  const key=[phase,level,ready,applied,commits,touched,received].join();
  if(key===lastUI)return;
  lastUI=key;
  const retry=phase==='retry'||phase==='ready';
  $('model').textContent=received<3?'—':retry?'15%':'42%';
  $('level').textContent=level<0?'—':level+'%';
  $('count').textContent=commits;
  $('lines').textContent=received+' / 5 statements';
  screen.setAttribute('aria-description', 'Current slider: '+$('level').textContent+'. '+(ready?'Apply enabled.':'Apply locked.'));
  if(phase==='start'||phase==='open'){
    if(touched)copy('01 / 03 · Receiving','Your edit is local.','Try the locked button on the display. Then cut the stream before the chart arrives. The panel should keep your edit.','Cut stream',phase!=='open');
    else copy('01 / 03 · Receiving','Move the slider.','Drag the mint knob to change the target. The stream is paused before the chart arrives, so you can take your time.','Cut stream',phase!=='open',level>=0);
  }else if(phase==='failed'){
    copy('02 / 03 · Interrupted','Apply is locked.',touched?'The stream ended early. Retry sends a new default of 15% for the same slider. Watch what happens to your edit.':'The stream ended early. Move the slider now to keep a local edit, or leave it untouched to accept the retry’s 15% default.','Retry stream',false,!touched);
  }else if(phase==='retry'||!ready){
    copy('03 / 03 · Retrying','Rebuilding the panel…','The new stream must finish cleanly before Apply unlocks.','Receiving…',true);
  }else if(commits){
    copy('03 / 03 · Applied','Applied '+applied+'% locally.',commits===1?'One click, one Apply event. No action fired during the interruption. Restart to try a different setting.':'Each press is a separate local Apply event. No commands are sent to hardware.','Restart demo');
  }else{
    const kept=retryLevel!==null && level===retryLevel;
    copy('03 / 03 · Complete',kept?'Your '+level+'% survived.':touched?'Your edit is ready.':'Default updated to 15%.',kept?'The stream suggested 15%, but your edit won. Press Apply on the display to commit it to the simulator.':touched?'Press Apply on the display to commit your setting to the simulator.':'Untouched controls follow the new default. Apply it, or restart and edit the slider first.','Apply to simulator');
  }
}
async function start(retry=false){
  const run=++seq;
  if(pointer!==null)release();
  disconnect?.();
  const cut=new Promise(r=>disconnect=r);
  if(retry)retryLevel=d.state().touched?d.state().level:null;
  phase=retry?'retry':'start';received=0;$('code').textContent='';
  const result=await drill(d,retry,cut,source=>{
    $('code').textContent=source;
    received=source.trimEnd().split('\n').length;
    if(!retry&&received===4)phase='open';
    update();
  },delay,()=>seq===run);
  if(seq===run){phase=result;update()}
}
function click(x,y){
  if(pointer!==null)return;
  d.point(x,y,true);d.point(x,y,false);update();
}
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
  copy('Simulator unavailable','Try the walkthrough.','The simulator could not start. Watch the 58-second desktop demo or reload to try again.','Reload');
  $('next').onclick=()=>location.reload();
  $('reset').disabled=true;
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
    if(['ArrowLeft','ArrowRight'].includes(e.key)&&d.state().level>=0){
      e.preventDefault();
      const level=Math.max(0,Math.min(100,d.state().level+(e.key==='ArrowLeft'?-5:5)));
      click(40+level*4,172);
    }
    if(e.key==='Enter'&&!e.repeat&&d.state().ready){e.preventDefault();click(160,298)}
  };
  $('preset').onclick=()=>click(320,172);
  $('reset').disabled=false;
  $('reset').onclick=()=>start().catch(failure);
  $('next').onclick=()=>{
    if(phase==='open')disconnect();
    else if(phase==='failed')start(true).catch(failure);
    else if(phase==='ready'&&!d.state().commits)click(160,298);
    else if(phase==='ready')start().catch(failure);
  };
  await start();
}
boot().catch(failure);
