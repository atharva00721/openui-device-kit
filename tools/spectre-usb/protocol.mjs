import { performance } from 'node:perf_hooks';

export const CHUNK_BYTES=128;
export const FRAME_BYTES=8192;
const uint=/^(0|[1-9]\d*)$/;
const identity=/^[A-Za-z0-9._:-]{1,64}$/;
const maxReply=480;
const transportError=(code,message)=>Object.assign(Error(message),{code});
const known=new Set(['HELLO','CAPS','OK','STATE','ERR']);
const statePhase=new Set(['idle','receiving','ready','interrupted']);

export function crc32(input) {
  let result=0xffffffff;
  for(const value of input) {
    result^=value;
    for(let i=0;i<8;i++)result=(result>>>1)^(0xedb88320&-(result&1));
  }
  return ((result^0xffffffff)>>>0).toString(16).padStart(8,'0');
}
function number(s, low=0, high=4294967295) {
  const v=Number(s);
  if(!uint.test(s)||!Number.isSafeInteger(v)||v<low||v>high)throw Error('Invalid integer in USB reply');
  return v;
}
const level=s=>s==='-1'?-1:number(s,0,100);
const asBit=s=>number(s,0,1)===1;

export function stateReply(line) {
  const f=line.split('|');
  if(f.length!==10||f[0]!=='STATE'||!statePhase.has(f[2]))throw Error('Malformed STATE reply');
  return {generation:number(f[1],0,Number.MAX_SAFE_INTEGER),phase:f[2],level:level(f[3]),applied:level(f[4]),
    commits:number(f[5]),touched:asBit(f[6]),paints:number(f[7]),heapFree:number(f[8]),heapMin:number(f[9])};
}

export class UsbPanel {
  #transport; #pending=null; #part=''; #discard=false; #closed=false; #fault=null;
  #onData; #onError; #onClose; #onAbort; #signal; #queue=Promise.resolve();
  #generation=null; #width=0; #height=0;
  #stats={commands:0,wireBytes:0,frameBytes:0,frames:0,acks:0,maxAckMs:0};

  constructor(transport,{timeoutMs=1900,signal}={}) {
    if(!Number.isSafeInteger(timeoutMs)||timeoutMs<20||timeoutMs>4000)throw Error('USB reply timeout must be 20–4000 ms');
    this.timeoutMs=timeoutMs;
    this.#transport=transport;
    this.#onData=b=>this.#read(b);
    this.#onError=e=>this.#break(e instanceof Error?e:Error('USB device error'));
    this.#onClose=()=>this.#break(transportError('USB_DISCONNECTED','USB device disconnected'));
    this.#signal=signal;
    this.#onAbort=()=>this.#break(signal?.reason??transportError('ABORTED','USB request aborted'));
    if(signal?.aborted)this.#onAbort();else signal?.addEventListener('abort',this.#onAbort,{once:true});
    transport.on('data',this.#onData);
    transport.on('error',this.#onError);
    transport.on('close',this.#onClose);
  }

  stats() {return {...this.#stats,maxAckMs:Math.round(this.#stats.maxAckMs*10)/10}}
  #read(block) {
    if(this.#closed)return;
    // Bound browser/OS line fragments independently of USB packet boundaries.
    const b=typeof block==='string'?Buffer.from(block,'utf8'):block;
    for(const ch of b) {
      if(ch===10) {
        const line=this.#part.replace(/\r$/,'');
        const valid=!this.#discard&&/^[ -~]*$/.test(line);
        this.#part='';this.#discard=false;
        if(valid&&this.#pending&&known.has(line.split('|',1)[0])) {
          this.#pending.reply(line);
        }
      }else if(!this.#discard){
        if(this.#part.length>=maxReply){this.#part='';this.#discard=true}
        else this.#part+=String.fromCharCode(ch);
      }
    }
  }
  #break(error){this.#fault=error;this.#pending?.reject(error)}
  #locked(fn) {
    const task=this.#queue.then(fn);
    this.#queue=task.catch(()=>{});
    return task;
  }
  #send(out,validate) {
    if(this.#closed||this.#fault)return Promise.reject(this.#fault??Error('USB session closed'));
    if(this.#pending)return Promise.reject(Error('A USB request is already in flight'));
    const started=performance.now();
    return new Promise((resolve,reject)=>{
      let settled=false;
      const finish=(error,value)=>{
        if(settled)return;
        settled=true;clearTimeout(timer);this.#pending=null;
        if(error)reject(error);else {
          this.#stats.acks++;
          this.#stats.maxAckMs=Math.max(this.#stats.maxAckMs,performance.now()-started);
          resolve(value);
        }
      };
      const timer=setTimeout(()=>{
        const error=transportError('USB_TIMEOUT','USB reply timed out: '+out.split('|')[0]);
        this.#fault=error;
        finish(error);
      },this.timeoutMs);
      this.#pending={
        reject:error=>finish(error),
        reply:line=>{
          if(line.startsWith('ERR|')){
            const code=out==='CAPS'&&line==='ERR|?|unknown-command'?'USB_CAPS_UNAVAILABLE':'USB_DEVICE_REJECTED';
            finish(transportError(code,'Device rejected '+out.split('|')[0]+': '+line));return;
          }
          try{finish(null,validate(line))}catch(error){
            // Do not reuse the session after an out-of-order or ambiguous reply.
            this.#fault=error;
            finish(error);
          }
        }
      };
      try {
        this.#stats.commands++;this.#stats.wireBytes+=Buffer.byteLength(out)+1;
        this.#transport.write(out+'\n',error=>{if(error){this.#fault=error;finish(error)}});
      }catch(error){this.#fault=error;finish(error)}
    });
  }
  #ack(out,reply) {
    return this.#send(out,line=>{if(line!==reply)throw Error('Unexpected ACK for '+out.split('|')[0]);return line});
  }
  hello() {
    return this.#locked(()=>this.#send('HELLO',line=>{
      const f=line.split('|');
      if(f.length!==6||f[0]!=='HELLO'||f[1]!=='SPECTRE'||!uint.test(f[2])||!identity.test(f[5]))throw transportError('USB_HELLO','Device did not identify as a Spectre USB target. No fixture was sent.');
      if(f[2]!=='1')throw transportError('USB_VERSION','Target reports Spectre USB protocol '+f[2]+'; this host supports 1. No fixture was sent.');
      this.#width=number(f[3],1,4096);this.#height=number(f[4],1,4096);
      return {protocol:1,width:this.#width,height:this.#height,build:f[5]};
    }));
  }
  capabilities() {
    return this.#locked(()=>this.#send('CAPS',line=>{
      const [command,...names]=line.split('|');
      if(command!=='CAPS'||!names.length||names.length>8||names.some(name=>!/^[a-z0-9-]{1,48}$/.test(name)))
        throw transportError('USB_CAPS_INVALID','Invalid Spectre capability reply. No frame was sent.');
      return names;
    }));
  }
  start(id,{retry=false,hold=false}={}) {
    if(retry&&hold)return Promise.reject(Error('Hold and retry are separate USB modes'));
    if(typeof id!=="string"||!identity.test(id))return Promise.reject(Error('Use a stable 1–64 character ASCII document ID'));
    return this.#locked(async()=>{
      if(!this.#width)throw Error('Call HELLO before opening a generation');
      const gen=await this.#send('START|'+id+'|'+(hold?'hold':retry?'retry':'fresh'),line=>{
        const f=line.split('|');
        if(f.length!==3||f[0]!=='OK'||f[1]!=='START')throw Error('Malformed START acknowledgment');
        return number(f[2],1,Number.MAX_SAFE_INTEGER);
      });
      this.#generation=gen;
      return gen;
    });
  }
  frame(text) {
    if(typeof text!=='string'||!text.endsWith('\n')||!/^[- ~\x21-\x7e\n]+$/.test(text)||Buffer.byteLength(text)>FRAME_BYTES)
      return Promise.reject(Error('Expected a bounded printable ASCII Frame V1 terminated by LF'));
    const bytes=Buffer.from(text,'ascii');
    return this.#locked(async()=>{
      const gen=this.#generation;
      if(!gen)throw Error('No live USB generation');
      try{
        await this.#ack('FRAME|'+gen+'|'+bytes.length+'|'+crc32(bytes),'OK|FRAME|'+gen);
        for(let offset=0;offset<bytes.length;offset+=CHUNK_BYTES) {
          const chunk=bytes.subarray(offset,offset+CHUNK_BYTES);
          await this.#ack('DATA|'+gen+'|'+offset+'|'+chunk.toString('hex'),'OK|DATA|'+(offset+chunk.length));
        }
        await this.#ack('END|'+gen,'OK|END|'+gen);
        this.#stats.frameBytes+=bytes.length;this.#stats.frames++;
      }catch(error){
        // If a NACK left the transport in sync, explicitly invalidate the frame.
        // On lost/out-of-order ACK, the target's receive timeout is authoritative.
        if(!this.#fault)await this.#ack('FAIL|'+gen,'OK|FAIL|'+gen).catch(()=>{});
        throw error;
      }
    });
  }
  fail() {
    return this.#locked(async()=>{
      if(!this.#generation)throw Error('No live USB generation');
      return this.#ack('FAIL|'+this.#generation,'OK|FAIL|'+this.#generation);
    });
  }
  state() {return this.#locked(()=>this.#send('STATE',stateReply))}
  touch(x,y,down) {
    return this.#locked(async()=>{
      if(!this.#generation||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||x<0||y<0||x>=this.#width||y>=this.#height||typeof down!=='boolean')
        throw Error('Invalid bench pointer input');
      return this.#ack('TOUCH|'+this.#generation+'|'+x+'|'+y+'|'+Number(down),'OK|TOUCH|'+this.#generation);
    });
  }
  close() {
    this.#closed=true;
    this.#pending?.reject(Error('USB session closed'));
    this.#transport.off('data',this.#onData);
    this.#transport.off('error',this.#onError);
    this.#transport.off('close',this.#onClose);
    this.#signal?.removeEventListener('abort',this.#onAbort);
  }
}
