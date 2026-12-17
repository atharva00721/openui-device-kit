import { WASI } from '@bjorn3/browser_wasi_shim';
import { demoProgram } from './renderer.mjs';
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
  return { send, state, point, tick };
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
