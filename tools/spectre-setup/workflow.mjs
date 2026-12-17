import { prepareDocument } from './documents.mjs';
import { diagnose, perform } from '../spectre-usb/operations.mjs';

const capability='atomic-readonly-v1';
const choices=Object.freeze({
  'oled-128x64-preview':Object.freeze({width:128,height:64,previewOnly:true,
    description:'Provisional monochrome OLED preview. No controller, transport, board wiring, or USB endpoint inferred.'}),
  'esp32s3-headless':Object.freeze({build:'esp32s3-headless',width:480,height:360,
    description:'Headless ESP32-S3 reference; no physical screen or pins inferred.'}),
  'esp32-s3-eye-v2.2':Object.freeze({build:'esp32s3-eye-v2.2',width:240,height:240,
    description:'Factory ESP32-S3-EYE v2.2 reference display; board and connector are not inferred.'})
});
export const defaultDisplay='esp32s3-headless';
export function profiles(){return Object.entries(choices).map(([id,info])=>({id,...info}))}
export function profileFor(id=defaultDisplay){
  if(!Object.hasOwn(choices,id))throw Error('Unknown display profile. Supported IDs: '+Object.keys(choices).join(', ')+'.');
  return choices[id];
}
export function requireUsbProfile(display){
  const profile=profileFor(display);
  if(profile.previewOnly)throw Error('This is a preview-only display profile. No USB, display driver, or board actions are available.');
  return profile;
}
function helloOptions(options){return {...options,target:requireUsbProfile(options.display)}}
async function readCapability(client){
  try{return (await client.capabilities()).includes(capability)}
  catch(error){
    if(error.code==='USB_CAPS_UNAVAILABLE')return false;
    throw error;
  }
}
export function enumerate(serial,options={}){return diagnose(serial,options.platform,options)}
export async function checkDevice(serial,options={}){
  return perform(serial,helloOptions(options),async client=>{
    const atomic=await readCapability(client);
    const state=await client.state();
    return {atomic,state};
  });
}
export async function sendPrepared(serial,doc,options={}){
  // The API enforces these as well as the CLI. No device selection or action is
  // possible through default values, unconfirmed digests, or an open preview.
  requireUsbProfile(options.display);
  doc=prepareDocument(doc.source,{display:options.display??defaultDisplay,device:true});
  if(options.dryRun)return {dryRun:true,bytes:doc.bytes,digest:doc.digest,confirmation:doc.confirmation};
  if(!options.path)throw Error('Provide --port with the exact listed native USB path. No port was opened.');
  if(!options.confirm||options.confirm!==doc.confirmation)
    throw Error('Run a dry-run and supply its exact --confirm value for this document and display. No port was opened.');
  return perform(serial,helloOptions(options),async client=>{
    if(!await readCapability(client))
      throw Error('This firmware does not advertise atomic read-only transfers. Nothing was sent. Check the firmware/profile; no legacy transfer or flashing was attempted.');
    const generation=await client.start(doc.id,{hold:true});
    // Only one full, validated transaction. Never reopen, retry or send a
    // second payload after a timeout or ambiguous final acknowledgment.
    let state;
    try{
      await client.frame(doc.frame);
      state=await client.state();
    }catch(cause){
      throw Error('Transfer not confirmed. If the final acknowledgement was lost, the device may have accepted the frame. Use doctor on the selected port before another deliberate send. Nothing will retry automatically.',{cause});
    }
    if(state.generation!==generation||state.phase!=='ready'||state.commits!==0)
      throw Error('The selected target did not confirm the completed read-only frame. Probe that port before any new deliberate send.');
    return {generation,state};
  });
}
