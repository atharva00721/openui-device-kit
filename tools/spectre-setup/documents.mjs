import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { decoder } from '../../renderer.mjs';
import { FRAME_BYTES } from '../spectre-usb/protocol.mjs';

const MAX_SOURCE=8192;
const digest=text=>createHash('sha256').update(text).digest('hex');

export async function readSource(path){
  if(typeof path!=='string'||!path)throw Error('Provide an OpenUI file path.');
  const f=await open(path,constants.O_RDONLY|constants.O_NONBLOCK).catch(error=>{
    throw Error(`Could not open the OpenUI file (${error.code??'read error'}): ${path}`);
  });
  try{
    if(!(await f.stat()).isFile())throw Error('Choose a regular OpenUI text file, not a stream, device, or directory.');
    const content=Buffer.alloc(MAX_SOURCE+1);
    let have=0;
    while(have<content.length){
      const {bytesRead}=await f.read(content,have,content.length-have,null);
      if(!bytesRead)break;
      have+=bytesRead;
    }
    if(have>MAX_SOURCE)throw Error('Keep the OpenUI source at or under 8,192 UTF-8 bytes.');
    try{return new TextDecoder('utf-8',{fatal:true}).decode(content.subarray(0,have))}
    catch{throw Error('The OpenUI file is not valid UTF-8.')}
  }finally{await f.close()}
}

export function prepareDocument(input,{display='esp32s3-headless',device=false}={}){
  if(typeof input!=='string'||Buffer.byteLength(input)>MAX_SOURCE)throw Error('Keep the OpenUI source at or under 8,192 UTF-8 bytes.');
  const source=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  if(!source)throw Error('The OpenUI file is empty.');
  if(Buffer.byteLength(source)+1>MAX_SOURCE)throw Error('Keep the OpenUI source, including its final newline, at or under 8,192 UTF-8 bytes.');
  if(source.startsWith('```'))throw Error('Save the OpenUI document without Markdown fences.');
  if(/[\x00-\x08\x0B-\x1F\x7F]/.test(source))throw Error('Remove control characters from the OpenUI file.');
  if(!/(?:^|\n)\s*root\s*=\s*(?:Panel|Stack)\s*\(/.test(source))
    throw Error('Define a root document with root = Panel(...) or root = Stack(...).');
  let frame;
  try{frame=decoder()(source,true)}
  catch(error){
    const hint=/incomplete|unresolved|missing/i.test(error.message)?
      ' Check the closing brackets, quotes, and referenced widget names.':'';
    throw Error('OpenUI validation failed: '+error.message+'.'+hint);
  }
  const bytes=Buffer.byteLength(frame);
  if(!/^BEGIN\|/.test(frame)||!frame.endsWith('END|1\n')||bytes>FRAME_BYTES)
    throw Error('The resulting Spectre frame is incomplete or over the device’s 8,192-byte limit.');
  if(device&&/(?:^|\n)(LEVEL|APPLY)\|/.test(frame))
    throw Error('Device setup sends read-only layouts. Remove Level and Apply actions, or use the local preview instead.');
  const proof=digest('spectre-setup/hold-v1\0'+display+'\0'+frame);
  return {source:source+'\n',frame,bytes,digest:digest(frame),id:'setup:'+proof.slice(0,24),confirmation:proof.slice(0,20)};
}
