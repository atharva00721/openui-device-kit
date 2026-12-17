import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decoder, demoProgram } from './renderer.mjs';

const dir=await mkdtemp(join(tmpdir(),'spectre-panel-'));
const file=join(dir,'frame.ppm');
const panel=spawn('./.build/panel',[file],{stdio:['pipe','inherit','inherit']});
panel.on('error',e=>{console.error('Build the renderer first: make deps && make -j4',e.message);process.exitCode=1;cleanup();});
const write=s=>{if(panel.stdin.writable)panel.stdin.write(s);};
panel.stdin.on('error',()=>{});
let sequence=0;
const programSource=process.argv[2]?await readFile(process.argv[2],'utf8'):demoProgram;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function play(){
  const gen=++sequence, decode=decoder();let program='';write('RESET\n');
  const lines=programSource.trimEnd().split('\n');
  for(const [i,line] of lines.entries()){
    if(gen!==sequence)return;
    program+=line+'\n';
    let frame;try{frame=decode(program,i===lines.length-1);}catch(e){console.error(e.message);return;}
    if(frame)write(frame);
    if(i<lines.length-1)await pause(i===2?3500:700);
  }
}
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Spectre Panel | Native LVGL Renderer</title>
<style>
*{box-sizing:border-box}body{min-height:100vh;display:grid;place-items:center;margin:0;background:#0b111b;color:#eaf2f8;font:16px system-ui}
main{padding:25px;width:min(100vw,560px)}h1{font-size:38px;letter-spacing:-1.8px;margin:4px 0}
p{color:#acbfd4;line-height:1.5;margin:8px 0 20px}small{color:#7deac7;font-weight:700;letter-spacing:2px}
canvas{display:block;width:100%;height:auto;touch-action:none;border:1px solid #344659;border-radius:15px}
button{margin-top:16px;background:#7deac7;color:#101723;border:0;border-radius:9px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}
</style><main><small>OPENUI RENDERER / LIVE SIMULATOR</small><h1>Spectre Panel</h1>
<p>Move the airflow slider before the chart appears. Then apply it. The canvas displays LVGL pixels; the panel is not HTML.</p>
<canvas width="480" height="360" aria-label="Native LVGL simulator display"></canvas>
<button type="button">Replay stream</button></main><script>
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const data=ctx.createImageData(480,360);
async function tick(){try{
  const r=await fetch('/frame',{cache:'no-store'});if(r.ok){
    const bytes=new Uint8Array(await r.arrayBuffer());const offset=bytes.length-(480*360*3);
    if(offset>=0){for(let i=0,j=offset;i<data.data.length;i+=4,j+=3){data.data[i]=bytes[j];data.data[i+1]=bytes[j+1];data.data[i+2]=bytes[j+2];data.data[i+3]=255;}ctx.putImageData(data,0,0);}
  }
}catch{}setTimeout(tick,100);}
tick();let down=false,chain=Promise.resolve();
const send=(e,on)=>{const r=canvas.getBoundingClientRect();const x=Math.round((e.clientX-r.left)*480/r.width),y=Math.round((e.clientY-r.top)*360/r.height);
  chain=chain.then(()=>fetch('/pointer?x='+x+'&y='+y+'&down='+Number(on),{method:'POST'})).catch(()=>{});
};
canvas.onpointerdown=e=>{down=true;canvas.setPointerCapture(e.pointerId);send(e,true)};
canvas.onpointermove=e=>{if(down)send(e,true)};
canvas.onpointerup=canvas.onpointercancel=e=>{down=false;send(e,false)};
document.querySelector('button').onclick=()=>fetch('/replay',{method:'POST'});
</script>`;
const server=createServer(async (req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);return;}
    if(url.pathname==='/frame'&&req.method==='GET'){
      const body=await readFile(file);res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}).end(body);return;
    }
    if(req.method==='POST'&&req.headers['sec-fetch-site']!=='cross-site'){
      if(url.pathname==='/pointer'){
        let x=Number(url.searchParams.get('x')),y=Number(url.searchParams.get('y'));
        if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)){res.writeHead(400).end();return;}
        write('POINTER|'+x+'|'+y+'|'+Number(url.searchParams.get('down')==='1')+'\n');res.writeHead(204).end();return;
      }
      if(url.pathname==='/replay'){play();res.writeHead(204).end();return;}
    }
    res.writeHead(404).end();
  }catch{res.writeHead(503).end();}
});
let closing=false;
async function cleanup(){if(closing)return;closing=true;server.close();panel.stdin.end();await rm(dir,{recursive:true,force:true});}
process.on('SIGINT',cleanup);process.on('SIGTERM',cleanup);
panel.on('exit',cleanup);
server.listen(Number(process.env.PORT??4173),'127.0.0.1');await once(server,'listening');
console.log('Spectre panel: http://127.0.0.1:'+server.address().port);
play();
