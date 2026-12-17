// Static product stills, generated losslessly from the shipped 480x360 native
// framebuffer. Run from web/: node exhibits/capture.mjs <output-directory>
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { panel } from '../core.mjs';
import { decoder } from '../renderer.mjs';
import { scenes } from './scenes.mjs';
const width=480,height=360;
const [out]=process.argv.slice(2);
if(!out)throw Error('Pass a directory for the PNGs.');
const bytes=await readFile('site/panel.wasm');
await mkdir(out,{recursive:true});
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b};
function chunk(kind,data=Buffer.alloc(0)){
  const body=Buffer.concat([Buffer.from(kind),data]);
  let crc=0xffffffff;
  for(const octet of body){
    crc^=octet;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return Buffer.concat([u32(data.length),body,u32(crc^0xffffffff)]);
}
function png(rgba){
  const stride=width*4+1, scan=Buffer.alloc(stride*height), pixels=Buffer.from(rgba.buffer);
  for(let y=0;y<height;y++)pixels.copy(scan,y*stride+1,y*width*4,(y+1)*width*4);
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([u32(width),u32(height),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(scan,{level:9})),chunk('IEND')
  ]);
}
for(const [id,{source,theme}] of Object.entries(scenes)){
  const d=await panel(bytes);
  const themed=d.theme(theme);
  if(!themed)throw Error('Build the theme-enabled WASM before producing final stills.');
  d.send(decoder()(source,true));
  assert.equal(d.state().ready,1);
  const pixels=new Uint8ClampedArray(width*height*4);
  assert.equal(d.tick(100,pixels),true);
  assert.ok(new Set(pixels).size>40);
  await writeFile(join(out,id+'.png'),png(pixels));
}
