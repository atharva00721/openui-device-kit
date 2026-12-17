import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readSource, prepareDocument } from './documents.mjs';
import { defaultDisplay, profileFor, profiles, enumerate, checkDevice, sendPrepared } from './workflow.mjs';
import { previewDocument } from './preview.mjs';
import { operatorHint } from '../spectre-usb/operations.mjs';

const specs={
  profiles:{count:0,flags:[]},
  list:{count:0,flags:[]},
  doctor:{count:0,flags:['port','display']},
  generate:{count:0,flags:['sensor','display']},
  validate:{count:1,flags:['display']},
  preview:{count:1,flags:['display']},
  send:{count:1,flags:['display','port','dry-run','confirm']},
};
const help=`Spectre device setup (local only)
  profiles
  list
  doctor [--port PATH] [--display PROFILE]
  generate --sensor bme280 [--display PROFILE]   Print sample OpenUI
  validate FILE [--display PROFILE]
  preview FILE [--display PROFILE]              Loopback LVGL; no USB
  send FILE --dry-run [--display PROFILE]        No port opened; prints confirmation
  send FILE --port PATH --confirm VALUE [--display PROFILE]

Run: node tools/spectre-setup/cli.mjs <command>
Default profile: esp32s3-headless.
Send supports read-only layouts on atomic-capable reference firmware only.
No automatic discovery-based port choice, flash, replay, model, or sensor connection.`;

export function parseArgs(argv){
  if(!argv.length||argv[0]==='--help'||argv[0]==='-h')return {command:'help'};
  const [command,...rest]=argv, spec=specs[command];
  if(!Object.hasOwn(specs,command))throw Error('Unknown setup command. Use --help for the supported flow.');
  const options={},files=[];
  for(let i=0;i<rest.length;i++){
    const arg=rest[i];
    if(arg==='--help'||arg==='-h')return {command:'help'};
    if(arg.startsWith('-')){
      const flag=arg.slice(2);
      if(!arg.startsWith('--')||!spec.flags.includes(flag)||Object.hasOwn(options,flag))
        throw Error('Unexpected or repeated option: '+arg+'. Use --help.');
      if(flag==='dry-run'){options[flag]=true;continue}
      const next=rest[++i];
      if(!next||next.startsWith('-'))throw Error('Provide a value for '+arg+'.');
      options[flag]=next;
    }else files.push(arg);
  }
  if(files.length!==spec.count)throw Error(spec.count?'Provide one OpenUI file path.':'This command does not accept positional arguments.');
  if(command==='generate'&&!options.sensor)throw Error('Specify --sensor bme280. For example: generate --sensor "BME280 room monitor".');
  if(command==='send'&&options['dry-run']&&options.confirm)throw Error('Do not supply --confirm on a dry run.');
  return {command,file:files[0],options};
}

const requireSerial=createRequire(new URL('../spectre-usb/package.json',import.meta.url));
const loadSerial=()=>{
  try{return requireSerial('serialport').SerialPort}
  catch{throw Error('Install the USB host dependencies once: npm ci --prefix tools/spectre-usb. No port was opened.')}
};
const loadRecipe=async(query,profile)=>{
  const {resolveSensor,bme280Source}=await import('../../examples/first-run/recipe.mjs');
  resolveSensor(query);
  return bme280Source({compact:profile.width<=240});
};
export async function runSetup(argv,{
  serial=loadSerial,
  input=readSource,
  preview=previewDocument,
  recipe=loadRecipe,
  print=console.log,
  platform=process.platform,
  signal
}={}){
  const {command,file,options={}}=parseArgs(argv);
  if(command==='help'){print(help);return}
  if(command==='profiles'){
    for(const p of profiles())print(`${p.id}: ${p.width}×${p.height}. ${p.description}`);
    print('No firmware or physical panel was detected by listing profiles.');
    return;
  }
  const display=options.display??defaultDisplay, profile=profileFor(display);
  const opts={path:options.port,display,platform,signal};
  if(command==='list'||command==='doctor'&&!options.port){
    const result=await enumerate(await serial(),opts);
    print('Read-only USB enumeration. No port was opened.');
    for(const path of result.candidates)print(path);
    print(result.candidates.length?'Identify the exact board path, then run doctor --port PATH.':result.next);
    return result;
  }
  if(command==='doctor'){
    const result=await checkDevice(await serial(),opts);
    print(`Matched ${result.device.build}, ${result.device.width}×${result.device.height}, USB protocol ${result.device.protocol}.`);
    print(`Reported frame state: ${result.state.phase}. Atomic read-only transfer: ${result.atomic?'supported':'not advertised; sends unavailable'}.`);
    print('Only read-only queries sent. A USB reply does not verify an attached physical display or a sensor.');
    return result;
  }
  if(command==='generate'){
    const doc=prepareDocument(await recipe(options.sensor,profile),{display,device:true});
    print(doc.source.trimEnd());
    return doc;
  }
  const doc=prepareDocument(await input(resolve(file)),{display,device:command==='send'});
  if(command==='validate'){
    print(`Valid supported OpenUI for ${display}: ${doc.bytes} bytes of final Spectre Frame V1.`);
    return doc;
  }
  if(command==='preview'){
    print(`Previewing validated source on the 480×360 desktop LVGL surface. Selected profile: ${display} (${profile.width}×${profile.height}).`);
    print('Open the loopback URL below. This is a local preview, not physical display output. Ctrl-C stops it.');
    await preview(doc,{signal});
    return doc;
  }
  if(options['dry-run']){
    const result=await sendPrepared(undefined,doc,{...opts,dryRun:true});
    print(`Dry run for ${display}: ${doc.bytes} bytes, Frame SHA-256 ${doc.digest}.`);
    print('No USB driver loaded and no port opened.');
    print(`To confirm this exact read-only frame, choose a listed --port and pass --confirm ${result.confirmation}.`);
    return result;
  }
  // Check all confirmation/selection arguments before even importing SerialPort.
  if(!opts.path||options.confirm!==doc.confirmation)
    throw Error('Choose the exact listed --port and supply this frame’s --confirm value from a dry run. No port was opened.');
  const result=await sendPrepared(await serial(),doc,{...opts,confirm:options.confirm});
  print(`Confirmed generation ${result.generation} on ${result.device.build} (${opts.path}).`);
  print('Read-only layout accepted by the firmware. No actions were sent. Physical display output is unverified by this command.');
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const stopping=new AbortController(),abort=()=>stopping.abort(Error('Stopped by the operator.'));
  process.once('SIGINT',abort);process.once('SIGTERM',abort);
  try{await runSetup(process.argv.slice(2),{signal:stopping.signal})}
  catch(error){
    console.error('Setup: '+error.message);
    const hint=operatorHint(error);
    if(hint)console.error(hint);
    process.exitCode=stopping.signal.aborted?130:1;
  }finally{
    process.off('SIGINT',abort);process.off('SIGTERM',abort);
  }
}
