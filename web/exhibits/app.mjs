import { panel } from '../core.mjs';
import { decoder } from '../renderer.mjs';
import { pumpSource, departureSource, pumpFixtures, departures, rangeKPa } from './fixtures.mjs';
import { verifiedFrame } from './verified-frame.mjs';
import { components } from './components.mjs';

const byId=id=>document.getElementById(id);
const write=(id,value)=>{const n=byId(id);if(n&&n.textContent!==String(value))n.textContent=String(value)};
const page=document.body.dataset.exhibit;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const rgbaWidth=480,rgbaHeight=360;
const protect=(button,off)=>button.setAttribute('aria-disabled',String(off));
function deviceCanvas(canvas,device,update=()=>{}){
  const ctx=canvas.getContext('2d',{alpha:false});
  const pixels=ctx.createImageData(rgbaWidth,rgbaHeight);
  let pointer=null,point=null,last=performance.now();
  const paint=(now)=>{
    if(device.tick(Math.max(1,Math.min(120,Math.round(now-last))),pixels.data))ctx.putImageData(pixels,0,0);
    last=now;
    update();
  };
  const scan=(now)=>{paint(now);requestAnimationFrame(scan)};
  const start=()=>requestAnimationFrame(scan);
  const locate=e=>{
    const b=canvas.getBoundingClientRect();
    return [(e.clientX-b.left)*rgbaWidth/b.width,(e.clientY-b.top)*rgbaHeight/b.height];
  };
  const stop=(cancelled=false)=>{
    if(pointer===null)return;
    const id=pointer;
    pointer=null;
    device.point(...(cancelled?[0,0]:point),false);
    if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    update();
  };
  function input(){
    canvas.onpointerdown=e=>{
      if(pointer!==null||e.button!==0)return;
      pointer=e.pointerId;point=locate(e);canvas.setPointerCapture(pointer);
      device.point(...point,true);
      update();
    };
    canvas.onpointermove=e=>{if(e.pointerId===pointer){point=locate(e);device.point(...point,true);update()}};
    canvas.onpointerup=e=>{if(e.pointerId===pointer){point=locate(e);stop()}};
    canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(e.pointerId===pointer)stop(true)};
  }
  function click(x,y){
    if(pointer!==null||!Number.isFinite(x)||!Number.isFinite(y))return;
    device.point(x,y,true);device.point(x,y,false);update();
  }
  return {paint,start,input,stop,click};
}
function replace(device,frame){
  if(!frame.endsWith('END|1\n'))throw Error('Only a verified final document can replace the panel.');
  device.send('RESET');device.send(frame);
  if(!device.state().ready)throw Error('The display did not acknowledge the final frame.');
}
const encode=source=>decoder()(source,true);

function pump(device){
  let snapshot=0,saved=75,reported=0,lastCount=0,lastLevel=-1;
  const control=byId('levelInput'), apply=byId('applyLimit');
  const choices=[byId('caseA'),byId('caseB'),byId('caseC')];
  function readAlarm(outlet){
    const limit=saved*rangeKPa/100;
    const reading=outlet>limit?'Above the saved limit.':'Within the saved limit.';
    byId('alarm').dataset.alert=String(outlet>limit);
    write('alarm',reading);
    write('savedLimit',`${saved}% (${limit.toFixed(1)} kPa)`);
  }
  function sync(){
    const state=device.state();
    if(state.ready&&state.level>=0&&state.level!==lastLevel){
      lastLevel=state.level;control.value=String(lastLevel);write('levelOutput',`${lastLevel}%`);
    }
    if(state.commits>lastCount){
      reported+=state.commits-lastCount;lastCount=state.commits;saved=state.applied;
      write('localActions',reported);
      write('result',`Saved ${saved}% locally. No pump command was sent.`);
      readAlarm(pumpFixtures[snapshot].outlet);
    }
  }
  const canvas=byId('exhibitScreen'),view=deviceCanvas(canvas,device,sync);
  function render(index){
    if(index===snapshot&&lastLevel>=0)return;
    view.stop(true);
    const feed=pumpFixtures[index];
    const final=encode(pumpSource(feed,saved));
    lastCount=0;lastLevel=-1;snapshot=index;
    replace(device,final);
    choices.forEach((button,idx)=>button.setAttribute('aria-pressed',String(idx===snapshot)));
    write('inlet',feed.inlet.toFixed(1)+' kPa');
    write('outlet',feed.outlet.toFixed(1)+' kPa');
    write('scenarioName',feed.name);
    write('sampleData',feed.samples.map(x=>x.toFixed(1)).join(', ')+' kPa');
    write('result',`${feed.name} loaded. The draft limit resets to the last saved value.`);
    readAlarm(feed.outlet);
    sync();
  }
  const set=n=>{
    const s=device.slider();if(!s)return;
    const scaled=Math.ceil(s.left+(s.right-s.left)*Math.min(100,Math.max(0,n))/100)+1;
    view.click(Math.min(s.right,scaled),s.y);
  };
  const commit=()=>{const a=device.action();if(a&&device.state().ready)view.click(a.x,a.y)};
  control.oninput=e=>set(e.currentTarget.valueAsNumber);
  apply.onclick=commit;
  canvas.onkeydown=e=>{
    if(e.key==='Enter'&&!e.repeat){e.preventDefault();commit()}
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();set(device.state().level+(e.key==='ArrowLeft'?-5:5))}
  };
  choices.forEach((button,index)=>{button.onclick=()=>render(index);button.disabled=false});
  render(0);
  control.disabled=apply.disabled=false;
  view.input();view.start();
}

function board(device){
  let current=0,busy=false,lastFrame=encode(departureSource(departures[0]));
  const next=byId('advanceFeed'),reset=byId('resetFeed'),table=byId('departureRows');
  const view=deviceCanvas(byId('exhibitScreen'),device);
  function publish(index){
    const feed=departures[index];
    const rowElements=feed.rows.map(cells=>{
      const row=document.createElement('tr');
      for(const label of cells){
        const cell=document.createElement('td');cell.textContent=label;row.append(cell);
      }
      return row;
    });
    table.replaceChildren(...rowElements);
    current=index;
    write('clock',feed.clock);write('snapshotCount',String(index+1)+' / '+departures.length);
    write('result',index?('Confirmed sample board at '+feed.clock+'.'):'Sample board ready. Schedule and terminal names are fictional.');
    protect(next,current===departures.length-1);
    protect(reset,current===0);
    next.textContent=current===departures.length-1?'End of sample feed':'Replay next update';
  }
  async function advance(){
    if(busy||current>=departures.length-1)return;
    busy=true;
    protect(next,true);protect(reset,true);
    write('result','Receiving sample update. Still showing the last confirmed board.');
    const index=current+1;
    try{
      const final=await verifiedFrame(departureSource(departures[index]),ms=>pause(ms*1.55));
      try{replace(device,final)}catch(error){replace(device,lastFrame);throw error}
      lastFrame=final;
      publish(index);
    }catch{
      write('result','The update could not be confirmed. Still showing the last confirmed board.');
      protect(next,false);
      protect(reset,current===0);
    }finally{busy=false}
  }
  next.onclick=advance;
  reset.onclick=()=>{
    if(busy||current===0)return;
    lastFrame=encode(departureSource(departures[0]));
    replace(device,lastFrame);
    publish(0);
  };
  replace(device,lastFrame);
  publish(0);
  next.disabled=reset.disabled=false;
  view.start();
}

function catalog(device){
  const canvas=byId('exhibitScreen'), range=byId('componentValue');
  const controls=byId('componentControls'), buttons=[...document.querySelectorAll('[data-widget]')];
  let active='',previous=-1,commits=0;
  function sync(){
    if(active!=='controls')return;
    const state=device.state();
    if(state.level!==previous){
      previous=state.level;
      range.value=String(state.level);
      write('componentOutput',state.level+'%');
    }
    if(state.commits!==commits){
      commits=state.commits;
      write('componentResult',`Saved ${state.applied}% locally (${commits} action${commits===1?'':'s'}).`);
    }
  }
  const view=deviceCanvas(canvas,device,sync);
  const set=n=>{
    if(active!=='controls')return;
    const s=device.slider();if(!s)return;
    const x=Math.ceil(s.left+(s.right-s.left)*Math.min(100,Math.max(0,n))/100)+1;
    view.click(Math.min(s.right,x),s.y);
  };
  const apply=()=>{
    const action=device.action();
    if(active==='controls'&&action&&device.state().ready)view.click(action.x,action.y);
  };
  function show(id){
    if(id===active||!Object.hasOwn(components,id))return;
    view.stop(true);
    const selected=components[id];
    const frame=encode(selected.source);
    active=id;previous=-1;commits=0;
    device.theme(selected.theme);
    replace(device,frame);
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.widget===id));
    write('componentName',selected.label);
    write('componentSummary',selected.note);
    write('componentSource',selected.source);
    write('componentResult','');
    controls.hidden=id!=='controls';
    sync();
  }
  for(const button of buttons){
    button.disabled=false;
    button.onclick=()=>show(button.dataset.widget);
  }
  range.oninput=e=>set(e.currentTarget.valueAsNumber);
  byId('componentApply').onclick=apply;
  canvas.onkeydown=e=>{
    if(active!=='controls')return;
    if(e.key==='Enter'&&!e.repeat){e.preventDefault();apply()}
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();set(device.state().level+(e.key==='ArrowLeft'?-5:5))}
  };
  show('readouts');
  view.input();view.start();
}

async function boot(){
  const wasm=await fetch('/panel.wasm');
  if(!wasm.ok)throw Error('WASM unavailable');
  const bytes=await wasm.arrayBuffer();
  if(page==='gallery'){
    const captures={pump:pumpSource(pumpFixtures[0]),departure:departureSource(departures[1])};
    for(const canvas of document.querySelectorAll('[data-preview]')){
      const device=await panel(bytes);
      device.theme(canvas.dataset.preview==='pump'?2:3);
      replace(device,encode(captures[canvas.dataset.preview]));
      deviceCanvas(canvas,device).paint(performance.now()+90);
    }
    write('galleryStatus','Example previews painted by native LVGL.');
  }else{
    const device=await panel(bytes);
    if(page==='pump'){device.theme(2);pump(device)}
    if(page==='departure'){device.theme(3);board(device)}
    if(page==='components')catalog(device);
  }
}
boot().catch(error=>{
  console.error(error);
  write('result','The local display could not start. Reload to try again.');
  write('galleryStatus','Example previews aren’t available. The example links still work.');
});
