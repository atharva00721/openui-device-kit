import { WASI } from '@bjorn3/browser_wasi_shim';
import { decoder, demoProgram } from './renderer.mjs';
import { renderSSE } from './live-web.mjs';

const encode = new TextEncoder();
export async function panel(bytes) {
  const wasi = new WASI([], [], []);
  const { instance } = await WebAssembly.instantiate(bytes, { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.initialize(instance);
  const host = instance.exports;
  host.boot();

  function send(text) {
    for (const line of text.trimEnd().split('\n')) {
      const b = encode.encode(line);
      if (b.length >= 4096) throw Error('Oversized bridge record');
      new Uint8Array(host.memory.buffer, host.buf(), b.length).set(b);
      host.command(b.length);
    }
  }
  function state() {
    const [level, ready, applied, commits, failed, touched] = [0,1,2,3,4,5].map(i=>host.readState(i));
    return { level, ready, applied, commits, failed, touched };
  }
  const point = (x,y,down) => send('POINTER|'+Math.round(x)+'|'+Math.round(y)+'|'+Number(down));
  const slider=()=>host.readState(6)<0?null:{left:host.readState(6),right:host.readState(7),y:host.readState(8)};
  const action=()=>host.readState(9)<0?null:{x:host.readState(9),y:host.readState(10)};
  function theme(id) {
    if(typeof host.theme!=='function')return false;
    if(host.theme(id)!==0)throw Error('Unable to set the display palette');
    return true;
  }
  function tick(ms, rgba) {
    if (!host.tick(ms)) return false;
    const pixels = new Uint16Array(host.memory.buffer, host.fb(), 480 * 360);
    for(let i = 0, j = 0; i < pixels.length; i++) {
      const v = pixels[i];
      rgba[j++] = ((v >> 11) & 31) * 255 / 31;
      rgba[j++] = ((v >> 5) & 63) * 255 / 63;
      rgba[j++] = (v & 31) * 255 / 31;
      rgba[j++] = 255;
    }
    return true;
  }
  return { send, state, point, tick, slider, action, theme };
}

// The same streaming decoder as desktop mode; the operator chooses when the fixture disconnects.
export async function drill(device, retry, cut, onSource, pause, current) {
  const program = retry ? demoProgram.replace('airflow", 42','airflow", 15') : demoProgram;
  device.send(retry ? 'RETRY' : 'RESET');
  const stream = new ReadableStream({
    async start(controller) {
      for (const [i, line] of program.split('\n').entries()) {
        if (i === 4 && !retry) { await cut; break; }
        if (!current()) { controller.close(); return; }
        const event = { choices: [{ delta: { content: line+'\n' }, finish_reason: i===4 ? 'stop' : null }] };
        controller.enqueue(encode.encode('data: '+JSON.stringify(event)+'\n\n'));
        if (i<3 || (i===3 && retry)) await pause(retry ? 380 : 200);
      }
      if (retry) controller.enqueue(encode.encode('data: [DONE]\n\n'));
      controller.close();
    }
  });
  try {
    await renderSSE(new Response(stream,{headers:{'Content-Type':'text/event-stream'}}), (frame, text)=>{
      if (!current()) return;
      device.send(frame);
      onSource(text);
    });
    return 'ready';
  } catch (error) {
    if (current()) device.send('FAIL');
    if (retry || error.message!=='Stream ended without [DONE]') throw error;
    return 'failed';
  }
}

/**
 * Preflight the entire author-supplied document. Only supported OpenUI nodes
 * can reach the native bridge. Never leave a previous Apply button armed
 * after a rejected render.
 */
export async function playDocument(device, input, onSource, pause, current) {
  device.send('RESET');
  const program=input.trim().replace(/\r\n?/g,'\n');
  try {
    if(!program)throw Error('Enter a short OpenUI document before rendering.');
    if(program.length>8192)throw Error('Keep OpenUI source under 8,192 characters.');
    if(program.startsWith('```'))throw Error('Paste OpenUI source only, without markdown fences.');
    decoder()(program,true);
    const lines=program.split('\n');
    const stream=new ReadableStream({
      async start(controller){
        for(let i=0;i<lines.length;i++){
          if(!current()){controller.close();return}
          const event={choices:[{delta:{content:lines[i]+'\n'},finish_reason:i===lines.length-1?'stop':null}]};
          controller.enqueue(encode.encode('data: '+JSON.stringify(event)+'\n\n'));
          if(i<lines.length-1)await pause(lines.length>12?60:135);
        }
        controller.enqueue(encode.encode('data: [DONE]\n\n'));
        controller.close();
      }
    });
    await renderSSE(new Response(stream,{headers:{'Content-Type':'text/event-stream'}}),(frame,source)=>{
      if(current()){device.send(frame);onSource(source)}
    });
    return current();
  }catch(error){
    if(current())device.send('FAIL');
    throw Error(error.message==='Incomplete or invalid OpenUI program'?'Invalid or incomplete OpenUI. Check names, quotes, closing brackets, and any missing references.':error.message);
  }
}

// Also used before the UI cancels an active run. A bad edit must not
// release the native pointer, reset progress, or replace a usable panel.
export function preflightDocument(input) {
  const program = input.trim().replace(/\r\n?/g, '\n');
  if (!program) throw Error('Enter a short OpenUI document before streaming.');
  if (program.length > 8192) throw Error('OpenUI source exceeds 8,192 characters.');
  if (program.startsWith('```')) throw Error('Paste OpenUI source only, without markdown fences.');
  decoder()(program, true);
  return program;
}

/**
 * Stream an OpenUI document in small chunks into the LVGL panel.
 * Validates the full program before sending RESET/RETRY so parser errors
 * leave the last good framebuffer intact.
 */
export async function streamDocument(device, input, options = {}) {
  const {
    retry = false,
    cut = null,
    chunkSize = 12,
    chunkDelay = 45,
    lineDelay = 340,
    onChunk = () => {},
    onSource = () => {},
    onControl = () => {},
    pause = ms => new Promise(r => setTimeout(r, ms)),
    current = () => true,
  } = options;
  const program = preflightDocument(input);

  const sendControl = command => {
    device.send(command);
    onControl(command);
  };
  sendControl(retry ? 'RETRY' : 'RESET');
  const full = program + '\n';
  let wasCut = false;
  const wait = ms => cut ? Promise.race([pause(ms), cut.then(() => { wasCut = true; })]) : pause(ms);
  const stream = new ReadableStream({
    async start(controller) {
      let sent = 0;
      let completeLines = 0;
      for (let offset = 0; offset < full.length; offset += chunkSize) {
        if (!current() || wasCut) { controller.close(); return; }
        const chunk = full.slice(offset, offset + chunkSize);
        const last = offset + chunkSize >= full.length;
        const event = { choices: [{ delta: { content: chunk }, finish_reason: last ? 'stop' : null }] };
        controller.enqueue(encode.encode('data: ' + JSON.stringify(event) + '\n\n'));
        sent += chunk.length;
        completeLines += chunk.split('\n').length - 1;
        onChunk(sent, full.length, completeLines);
        if (!last) {
          await wait(chunk.includes('\n') ? lineDelay : chunkDelay);
          if (!current() || wasCut) { controller.close(); return; }
        }
      }
      if (!current() || wasCut) { controller.close(); return; }
      controller.enqueue(encode.encode('data: [DONE]\n\n'));
      controller.close();
    }
  });
  try {
    await renderSSE(new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }), (frame, source) => {
      if (!current()) return;
      device.send(frame);
      onSource(source);
    });
    return current() ? 'ready' : 'cancelled';
  } catch (error) {
    if (!current()) return 'cancelled';
    sendControl('FAIL');
    if (error.message === 'Stream ended without [DONE]') return 'interrupted';
    throw error;
  }
}
