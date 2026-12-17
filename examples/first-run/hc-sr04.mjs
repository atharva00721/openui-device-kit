import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { readFileSync } from 'node:fs';

const schema='spectre.hc-sr04.snapshot.v1';
const maxBytes=4096;
const maxAgeMs=86_400_000;
const seeded=new URL('./hc-sr04.replay.json',import.meta.url);
const fields=['schema','status','distanceCm','ageMs','staleAfterMs','nearWithinCm'];
const cm=n=>Number.isFinite(n)&&n>=0.1&&n<=999.9;
const integer=(n,min)=>Number.isSafeInteger(n)&&n>=min&&n<=maxAgeMs;

export function verifyDistanceSnapshot(value) {
  if(value===null||typeof value!=='object'||Array.isArray(value)||
     Object.keys(value).length!==fields.length||!fields.every(f=>Object.hasOwn(value,f))||value.schema!==schema)
    throw Error('Expected a '+schema+' object, with the six documented fields only.');
  if(value.status==='ok'?!cm(value.distanceCm):value.status!=='no-echo'||value.distanceCm!==null)
    throw Error('Use status "ok" with distanceCm from 0.1 to 999.9, or "no-echo" with distanceCm null.');
  if(!integer(value.ageMs,0)||!integer(value.staleAfterMs,1))
    throw Error('ageMs must be an integer 0–86400000; staleAfterMs must be an integer 1–86400000.');
  if(!cm(value.nearWithinCm))throw Error('nearWithinCm must be from 0.1 to 999.9.');
  return value;
}

function parseBytes(bytes){
  if(bytes.length>maxBytes)throw Error('Keep the sensor snapshot at or under 4 KiB.');
  let decoded;
  try{decoded=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}
  catch{throw Error('Expected one UTF-8 JSON sensor snapshot.')}
  return verifyDistanceSnapshot(decoded);
}

async function readPiped(stdin){
  if(stdin.isTTY)throw Error('Pipe in one JSON snapshot for --readings -; an interactive terminal is not input.');
  return new Promise((resolve,reject)=>{
    let size=0,done=false;
    const chunks=[];
    const end=(error,result)=>{
      if(done)return;done=true;clearTimeout(timer);
      stdin.off('data',data);stdin.off('end',finished);stdin.off('error',failed);stdin.off('close',closed);
      stdin.pause();
      if(error)reject(error);else resolve(result);
    };
    const data=chunk=>{
      const b=Buffer.from(chunk);
      size+=b.length;
      if(size>maxBytes)return end(Error('Keep the sensor snapshot at or under 4 KiB.'));
      chunks.push(b);
    };
    const finished=()=>end(null,Buffer.concat(chunks,size));
    const failed=()=>end(Error('Could not read the piped sensor snapshot.'));
    const closed=()=>end(Error('The piped sensor snapshot closed before EOF.'));
    const timer=setTimeout(()=>end(Error('Timed out waiting for one piped JSON snapshot and EOF.')),4000);
    stdin.on('data',data);stdin.once('end',finished);stdin.once('error',failed);stdin.once('close',closed);
    if(stdin.readableEnded)finished();
  });
}

export async function readDistanceInput(pathOrDash,{stdin=process.stdin}={}){
  if(pathOrDash==='-')return parseBytes(await readPiped(stdin));
  if(typeof pathOrDash!=='string'||!pathOrDash)throw Error('Provide one regular JSON file or pipe it on stdin.');
  const metadata=await lstat(pathOrDash);
  if(!metadata.isFile())throw Error('Choose a regular JSON file, not a device, directory, link, or pipe.');
  if(metadata.size>maxBytes)throw Error('Keep the sensor snapshot at or under 4 KiB.');
  const fd=await open(pathOrDash,constants.O_RDONLY|(constants.O_NONBLOCK??0)|(constants.O_NOFOLLOW??0));
  try{
    if(!(await fd.stat()).isFile())throw Error('Choose a regular JSON file, not a device, directory, link, or pipe.');
    const out=Buffer.alloc(maxBytes+1);
    let n=0;
    while(n<out.length){
      const part=await fd.read(out,n,out.length-n,null);
      if(!part.bytesRead)break;
      n+=part.bytesRead;
    }
    return parseBytes(out.subarray(0,n));
  }finally{await fd.close()}
}

export function hcsr04Source({tiny=false,snapshot}={}){
  if(typeof tiny!=='boolean')throw Error('tiny must be true or false.');
  const external=snapshot!==undefined;
  const reading=external?verifyDistanceSnapshot(snapshot):parseBytes(readFileSync(seeded));
  const stale=reading.ageMs>=reading.staleAfterMs;
  const usable=!stale&&reading.status==='ok';
  const near=usable&&reading.distanceCm<=reading.nearWithinCm;
  const state=stale?'STALE':!usable?'NO ECHO':near?'NEAR':'FAR';
  const origin=external?'JSON':'REPLAY';
  const show=n=>String(Math.round(n*10)/10);
  const pick=(name,text,size='small')=>name+' = TextContent("'+text+'", "'+size+'")';
  const distance=usable?'distance = Readout("DISTANCE", '+show(reading.distanceCm)+', " cm")'
    :pick('distance','-- cm','medium-heavy');
  if(tiny)return [
    'root = Stack([status, distance], "column", "none", "DISTANCE")',
    pick('status',state==='NO ECHO'?origin+' NO ECHO':origin+' / '+state),distance,
  ].join('\n')+'\n';
  return [
    'root = Stack([origin, distance, presence, policy], "column", "s", "HC-SR04 DISTANCE")',
    pick('origin',external?'SUPPLIED JSON / NOT LIVE':'SAMPLE REPLAY / NO SENSOR'),distance,
    pick('presence',stale?'STALE / NO CURRENT READING':!usable?'NO ECHO / PRESENCE UNKNOWN':near?'NEAR OBJECT':'OBJECT BEYOND NEAR LIMIT','medium-heavy'),
    pick('policy','AGE '+reading.ageMs+' ms / NEAR LIMIT '+show(reading.nearWithinCm)+' cm'),
  ].join('\n')+'\n';
}
