import { access, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

export const rootPath=fileURLToPath(new URL('../..',import.meta.url));
export async function previewDocument(doc,{signal,mono=false,root=rootPath}={}){
  if(signal?.aborted)throw signal.reason;
  try{await access(join(root,'.build',mono?'panel-mono':'panel'),constants.X_OK)}
  catch{throw Error(`Build the local LVGL renderer once from the repo root: make deps && ${mono?'make mono':'make -j4'}. The preview does not connect to USB or a model.`)}
  const dir=await mkdtemp(join(tmpdir(),'spectre-validated-preview-'));
  const input=join(dir,'preview.oui');
  try{
    await writeFile(input,doc.source,{mode:0o600,flag:'wx'});
    if(signal?.aborted)throw signal.reason;
    await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,['demo.mjs',mono?'--setup-mono-preview':'--setup-preview',input],{
        cwd:root,stdio:['ignore','inherit','inherit'],env:{PORT:'0'}
      });
      const stop=()=>child.kill('SIGTERM');
      child.once('error',reject);
      signal?.addEventListener('abort',stop,{once:true});
      child.once('exit',(code,reason)=>{
        signal?.removeEventListener('abort',stop);
        if(code===0||reason==='SIGTERM'&&signal?.aborted)resolve();
        else reject(Error('Local LVGL preview stopped before it could be confirmed.'));
      });
      if(signal?.aborted)stop();
    });
  }finally{await rm(dir,{recursive:true,force:true})}
}
