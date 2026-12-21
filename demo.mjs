import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decoder, demoProgram } from './renderer.mjs';
import { liveOptions, streamPanel, renderSSE } from './live.mjs';

export async function runDemo(argv = process.argv.slice(2), env = process.env) {
if (argv[0] === '--fault-demo') {
  const { runFaultDemo } = await import('./tools/renderer-judge/desktop.mjs');
  return runFaultDemo(env);
} else {
const pump=argv[0]==='--pump-replay';
const pumpModule=pump?await import('./examples/pump-replay/replay.mjs'):null;
if(pump&&argv.length>2)throw Error('Usage: npm start -- --pump-replay [local.json]');
const pumpLog=pump?await pumpModule.readLog(argv[1]):null;
const live=argv[0]==='--live';
const fault=argv[0]==='--fault-demo';
const setupMono=argv[0]==='--setup-mono-preview';
const setupPreview=setupMono||argv[0]==='--setup-preview';
const localFile=!!argv[0]&&!live&&!setupPreview&&!pump;
const previewWidth=setupMono?128:480,previewHeight=setupMono?64:360;
if(setupPreview&&!argv[1])throw Error('Expected the validated local preview file.');
const prompt=argv.slice(1).join(' ').trim();
if(live&&!prompt)throw Error('Usage: npm start -- --live "Describe the panel"');
const options=live?liveOptions(env):null;
let programSource=(live||fault||pump)?null:argv[0]?await readFile(argv[setupPreview?1:0],'utf8'):demoProgram;
const setupFrame=setupPreview?decoder()(programSource,true):null;
const view={mode:setupPreview?'Validated local preview':'Replay',source:'',canReplay:!!programSource&&!setupPreview,canRetry:false,local:fault};
let waitingForViewer=fault||pump;
const cancel=new AbortController();
const dir=await mkdtemp(join(tmpdir(),'spectre-panel-'));
const file=join(dir,'frame.ppm');
const panelBin=env.OPENUI_LVGL_PANEL||fileURLToPath(new URL(setupMono?'./.build/panel-mono':'./.build/panel',import.meta.url));
const panel=spawn(panelBin,[file],{stdio:['pipe','inherit','inherit'],env:{}});
panel.stdin.on('error',()=>{});
if(setupMono){
  // The mono host is one-shot. Fail before binding HTTP if the native glyph
  // measurements reject the layout; the completed host need not stay open.
  try{
    const rendered=new Promise((resolve,reject)=>{
      const deadline=setTimeout(()=>{
        panel.kill('SIGKILL');
        reject(Error('The local 128×64 native renderer did not finish in time.'));
      },5000);
      panel.once('error',error=>{clearTimeout(deadline);reject(error)});
      panel.once('exit',code=>{
        clearTimeout(deadline);
        if(code===0)resolve();
        else reject(Error('The complete document did not fit the 128×64 native screen.'));
      });
    });
    panel.stdin.end(setupFrame);
    await rendered;
    view.source=programSource;
  }catch(error){
    await rm(dir,{recursive:true,force:true});
    console.error('Local OLED preview: '+error.message);
    process.exit(2);
  }
}else panel.on('error',e=>{console.error('Build the renderer first: make deps && make -j4',e.message);process.exitCode=1;cleanup();});
const write=s=>{if(panel.stdin.writable)panel.stdin.write(s);};
let sequence=0;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function showFrame(frame,source){view.source=source;write(frame);}
async function playPump(){
  const gen=++sequence;
  view.canReplay=false;
  try {
    for(let sec=0;sec<=pumpLog.endSec;sec++){
      if(gen!==sequence)return;
      const snapshot=pumpModule.atSecond(pumpLog,sec);
      const source=pumpModule.panelSource(snapshot);
      write('RESET\n');showFrame(decoder()(source,true),source);
      view.mode=snapshot.state+' / '+snapshot.nowUtc+' UTC';
      if(sec<pumpLog.endSec)await pause(1000);
    }
    view.mode+=' / replay complete';view.canReplay=true;
  }catch(error){failed(error);}
}
function failed(error){
  if(cancel.signal.aborted)return;
  write('FAIL\n');
  console.error('Panel unavailable:',error.message);
  view.mode='Stream failed. Apply locked.';
  view.canRetry=(live||fault)&&!programSource;
}
// Keyless failure drill: the same SSE decoder as --live, no network.
function simulatedStream(retry){
  const source=retry?demoProgram.replace('airflow", 42','airflow", 15'):demoProgram;
  const body=new ReadableStream({
    async start(controller){
      const lines=source.split('\n');
      for(const [i,line] of lines.entries()){
        if(!retry&&i===4)break; // terminate before the chart and finish marker
        const payload={choices:[{delta:{content:line+'\n'},finish_reason:i===4?'stop':null}]};
        controller.enqueue(Buffer.from('data: '+JSON.stringify(payload)+'\n\n'));
        if(i<4)await pause(!retry&&i===3?5500:500);
      }
      if(retry)controller.enqueue(Buffer.from('data: [DONE]\n\n'));
      controller.close();
    }
  });
  return renderSSE(new Response(body,{headers:{'Content-Type':'text/event-stream'}}),showFrame);
}
async function generate(){
  const retry=view.canRetry;
  if(retry)write('RETRY\n');
  view.canRetry=false;view.source='';view.mode=fault?'Simulated SSE':'Generating';
  try{
    programSource=fault?await simulatedStream(retry):await streamPanel(options,prompt,showFrame,cancel.signal);
    view.mode=fault?'Local retry complete':'Generated';view.canReplay=true;
  }catch(error){failed(error);}
}
async function play(){
  const gen=++sequence, decode=decoder();let program='';write('RESET\n');
  view.mode='Replay';view.source='';
  const lines=programSource.trimEnd().split('\n');
  for(const [i,line] of lines.entries()){
    if(gen!==sequence)return;
    program+=line+'\n';
    let frame;try{frame=decode(program,i===lines.length-1);}catch(e){failed(e);return;}
    if(frame)showFrame(frame,program);
    if(i<lines.length-1)await pause(i===3?3500:700);
  }
  view.mode='Replay complete';
}
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenUI Device Kit | Native LVGL Renderer</title>
<style>
*{box-sizing:border-box}body{min-height:100vh;display:grid;place-items:center;margin:0;background:#0b111b;color:#eaf2f8;font:16px system-ui}
main{padding:25px;width:min(100vw,560px)}h1{font-size:38px;letter-spacing:-1.8px;margin:4px 0}
p{color:#acbfd4;line-height:1.5;margin:8px 0 20px}small{color:#7deac7;font-weight:700;letter-spacing:2px}
canvas{display:block;width:100%;height:auto;touch-action:${setupPreview||pump?'pan-y':'none'};${setupMono?'image-rendering:pixelated;':''}border:1px solid #344659;border-radius:15px}
button{margin-top:16px;background:#7deac7;color:#101723;border:0;border-radius:9px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}
button:disabled{opacity:.5;cursor:wait}output{margin-left:12px;color:#acbfd4}
details{margin-top:16px;color:#acbfd4}summary{cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#7deac7;font-size:13px}
main.file-preview {width:min(100vw,1080px)}
.file-preview .columns {display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.2fr);gap:20px;align-items:start}
.file-preview details {order:-1;margin:0;padding:14px;border:1px solid #344659;border-radius:6px;background:#141d2a}
.file-preview pre {font-size:16px;line-height:1.65}
@media(max-width:650px){.file-preview .columns{grid-template-columns:1fr}.file-preview details{order:0}}
</style><main class="${localFile?'file-preview':''}"><small>${pump?'OPENUI DEVICE KIT / FIELD NOTES':setupPreview?'OPENUI RENDERER / LOCAL PREVIEW':'OPENUI RENDERER / LIVE SIMULATOR'}</small><h1>${pump?'When the pump feed goes quiet':localFile?'OpenUI → Native LVGL':'OpenUI Device Kit'}</h1>
<p>${pump?'The last reading says the pump is running. What happens when the next reading never arrives? Watch the native display mark the gap and recover when a new sample arrives. No equipment is connected.':setupPreview?'This is your validated OpenUI layout rendered by native LVGL. Preview only; no board or model connection and no external network request.':fault?'Move the slider now. This local stream will cut out. Retry when it fails: the incoming default is 15%, but your edit wins.':'This local preview renders the supplied OpenUI as native LVGL widgets.'}</p>
<div class="columns"><div><canvas width="${previewWidth}" height="${previewHeight}" aria-label="Native LVGL simulator display"></canvas>
<button type="button" ${setupPreview?'hidden':''} disabled>${pump?'Replay log':'Replay stream'}</button><output aria-live="polite"></output></div>
<details ${localFile?'open':''}><summary>OpenUI source</summary><pre></pre></details></div></main><script>
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const replay=document.querySelector('button'),statusText=document.querySelector('output'),code=document.querySelector('pre');
async function inspect(){try{
  const state=await (await fetch('/stream',{cache:'no-store'})).json();
  replay.disabled=!state.canReplay&&!state.canRetry;
  replay.textContent=state.canRetry?(state.local?'Retry locally':'Retry generation (new API call)'):(state.local?'Restart drill':'${pump?'Replay log':'Replay stream'}');
  if(statusText.textContent!==state.mode)statusText.textContent=state.mode;
  if(code.textContent!==state.source)code.textContent=state.source;
}catch{}setTimeout(inspect,250);}
inspect();
const data=ctx.createImageData(${previewWidth},${previewHeight});
async function tick(){try{
  const r=await fetch('/frame',{cache:'no-store'});if(r.ok){
    const bytes=new Uint8Array(await r.arrayBuffer());const offset=bytes.length-(${previewWidth}*${previewHeight}*3);
    if(offset>=0){for(let i=0,j=offset;i<data.data.length;i+=4,j+=3){data.data[i]=bytes[j];data.data[i+1]=bytes[j+1];data.data[i+2]=bytes[j+2];data.data[i+3]=255;}ctx.putImageData(data,0,0);}
  }
}catch{}setTimeout(tick,100);}
tick();let down=false,chain=Promise.resolve();
const send=(e,on)=>{const r=canvas.getBoundingClientRect();const x=Math.round((e.clientX-r.left)*480/r.width),y=Math.round((e.clientY-r.top)*360/r.height);
  chain=chain.then(()=>fetch('/pointer?x='+x+'&y='+y+'&down='+Number(on),{method:'POST'})).catch(()=>{});
};
if(!${setupPreview||pump}) {
canvas.onpointerdown=e=>{down=true;canvas.setPointerCapture(e.pointerId);send(e,true)};
canvas.onpointermove=e=>{if(down)send(e,true)};
canvas.onpointerup=canvas.onpointercancel=e=>{down=false;send(e,false)};
}
if(!${setupPreview}) {
replay.onclick=()=>{
  replay.disabled=true;
  fetch(replay.textContent.startsWith('Retry')?'/retry':'/replay',{method:'POST'});
};
}
</script>`;
const server=createServer(async (req,res)=>{
  try{
    if(!['127.0.0.1','localhost'].some(host=>req.headers.host===host+':'+server.address().port)){
      res.writeHead(403).end();return;
    }
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/'&&(req.method==='GET'||req.method==='HEAD')){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end(req.method==='HEAD'?undefined:html);return;
    }
    if(url.pathname==='/stream'&&req.method==='GET'){
      if(waitingForViewer){waitingForViewer=false;if(pump)playPump();else generate();}
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(view));return;
    }
    if(url.pathname==='/frame'&&req.method==='GET'){
      const body=await readFile(file);res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}).end(body);return;
    }
    if(!setupPreview&&req.method==='POST'&&req.headers['sec-fetch-site']!=='cross-site'){
      if(url.pathname==='/retry'){
        if(req.headers.origin!=='http://'+req.headers.host){res.writeHead(403).end();return;}
        if(!view.canRetry){res.writeHead(409).end();return;}
        generate();res.writeHead(204).end();return;
      }
      if(!pump&&url.pathname==='/pointer'){
        let x=Number(url.searchParams.get('x')),y=Number(url.searchParams.get('y'));
        if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)){res.writeHead(400).end();return;}
        write('POINTER|'+x+'|'+y+'|'+Number(url.searchParams.get('down')==='1')+'\n');res.writeHead(204).end();return;
      }
      if(url.pathname==='/replay'){
        if(!view.canReplay){res.writeHead(409).end();return;}
        if(fault){
          write('RESET\n');programSource=null;view.canReplay=false;generate();
        }else if(pump)playPump();else play();
        res.writeHead(204).end();return;
      }
    }
    res.writeHead(404).end();
  }catch{res.writeHead(503).end();}
});
let closing=false;
async function cleanup(){if(closing)return;closing=true;++sequence;cancel.abort();server.close();panel.stdin.end();await rm(dir,{recursive:true,force:true});}
process.on('SIGINT',cleanup);process.on('SIGTERM',cleanup);
if(!setupMono)panel.on('exit',cleanup);
server.listen(Number(env.PORT??4173),'127.0.0.1');await once(server,'listening');
console.log('Spectre panel: http://127.0.0.1:'+server.address().port);
if(!setupMono&&panel.pid&&!fault&&!pump){if(setupPreview)showFrame(setupFrame,programSource);else if(live)generate();else play();}
}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runDemo();
}
