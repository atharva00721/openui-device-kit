import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { HostError, diagnose, discover, operatorHint, perform, probe } from './operations.mjs';
import { recovery, publicCi } from './scenarios.mjs';

function usage() {
  console.log('List or diagnose without opening: npm run demo -- --list   or   --diagnose');
  console.log('Select a port explicitly: npm run demo -- --port /dev/cu.usbmodem… --probe');
  console.log('Optional bounded read-only retries: --probe --probe-attempts 3');
  console.log('Recovery fixture: npm run demo -- --port /dev/cu.usbmodem… [--bench-touch]');
  console.log('Historical GitHub replay: npm run demo -- --port /dev/cu.usbmodem… --public-ci');
}

const control=new AbortController();
const handlers={
  SIGINT:()=>control.abort(new HostError('SIGINT','Stopped by the operator.')),
  SIGTERM:()=>control.abort(new HostError('SIGTERM','Terminated.'))
};
for(const [signal,fn] of Object.entries(handlers))process.once(signal,fn);
try {
  const {values:v}=parseArgs({options:{
    list:{type:'boolean'},diagnose:{type:'boolean'},port:{type:'string'},probe:{type:'boolean'},
    'probe-attempts':{type:'string'},help:{type:'boolean'},'bench-touch':{type:'boolean'},'public-ci':{type:'boolean'}
  }});
  if(v.help)usage();
  else {
    const reads=Number(!!v.list)+Number(!!v.diagnose);
    if(reads>1||reads&&(v.port||v.probe||v['bench-touch']||v['public-ci']||v['probe-attempts']))
      throw new HostError('USAGE','Choose --list or --diagnose alone for read-only enumeration.');
    if(v['probe-attempts']!==undefined&&!/^[123]$/.test(v['probe-attempts']))
      throw new HostError('ATTEMPTS_RANGE','--probe-attempts must be 1, 2, or 3.');
    if(v['probe-attempts']!==undefined&&!v.probe)
      throw new HostError('USAGE','--probe-attempts is only valid with --probe. Demo runs are never replayed automatically.');
    if(v.probe&&(v['bench-touch']||v['public-ci']) || v['bench-touch']&&v['public-ci'])
      throw new HostError('USAGE','Choose one of probe, recovery or public CI.');
    if(!reads&&!v.port)
      throw new HostError('PORT_REQUIRED','Choose an exact path with --port, or run --list first. No port was opened.');
    let SerialPort;
    try{({SerialPort}=await import('serialport'));}
    catch(cause){throw new HostError('BINDING_UNAVAILABLE','The local serial binding could not load. Run npm ci --prefix tools/spectre-usb on this computer.',{cause})}
    const opts={path:v.port,signal:control.signal};
    const pause=()=>delay(650,undefined,{signal:control.signal});
    const result=v.list?await discover(SerialPort,process.platform,{signal:control.signal}):v.diagnose?await diagnose(SerialPort,process.platform,{signal:control.signal}):
      v.probe?await probe(SerialPort,{...opts,attempts:v['probe-attempts']===undefined?1:Number(v['probe-attempts'])}):
      await perform(SerialPort,opts,client=>v['public-ci']?publicCi(client,{pause}):recovery(client,{touch:!!v['bench-touch']}));
    console.log(JSON.stringify(result,null,2));
  }
}catch(error){
  const captured=control.signal.aborted?control.signal.reason:error;
  console.error(captured.message);
  const hint=operatorHint(captured);
  if(hint)console.error(hint);
  process.exitCode=captured.code==='SIGINT'?130:captured.code==='SIGTERM'?143:1;
}finally{
  for(const [signal,fn] of Object.entries(handlers))process.removeListener(signal,fn);
}

