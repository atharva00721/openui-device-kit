import { playDocument } from '../core.mjs';

// Let the confirmed frame remain on screen while the local decoder
// assembles a new document. Deliver one full frame or no frame at all.
export async function verifiedFrame(program,pause,active=()=>true){
  let complete;
  const sink={send(frame){if(frame.endsWith('END|1\n'))complete=frame}};
  const accepted=await playDocument(sink,program,()=>{},pause,active);
  if(!accepted||!complete)throw Error('The incoming board did not finish.');
  return complete;
}
