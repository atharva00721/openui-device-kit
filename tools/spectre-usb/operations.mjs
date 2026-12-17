import { setTimeout as sleep } from 'node:timers/promises';
import { UsbPanel } from './protocol.mjs';

const nativePaths={
  darwin:/^\/dev\/cu\.usbmodem[A-Za-z0-9._-]+$/,
  linux:/^\/dev\/ttyACM[0-9]+$/
};

export class HostError extends Error {
  constructor(code,message,options){super(message,options);this.name='HostError';this.code=code}
}

function stop(signal) {
  if(signal?.aborted)throw signal.reason??new HostError('ABORTED','Stopped by the operator.');
}

export function isNativePath(path,platform=process.platform) {
  return typeof path==='string' && !!nativePaths[platform]?.test(path);
}

function deadline(timeoutMs){
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<20||timeoutMs>4000)
    throw new HostError('TIMEOUT_RANGE','Host deadlines must be 20–4000 ms.');
}
function bounded(action,signal,timeoutMs,errorOnTimeout){
  stop(signal);
  deadline(timeoutMs);
  return new Promise((resolve,reject)=>{
    let done=false;
    const settle=(error,result)=>{
      if(done)return;
      done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
      if(error)reject(error);else resolve(result);
    };
    const abort=()=>settle(signal.reason??new HostError('ABORTED','Stopped by the operator.'));
    const timer=setTimeout(()=>settle(errorOnTimeout),timeoutMs);
    signal?.addEventListener('abort',abort,{once:true});
    Promise.resolve().then(action).then(value=>settle(null,value),settle);
  });
}

export async function discover(serial,platform=process.platform,{signal,timeoutMs=2500}={}) {
  if(!nativePaths[platform])return [];
  const all=await bounded(()=>serial.list(),signal,timeoutMs,
    new HostError('LIST_TIMEOUT','Serial enumeration timed out. No port was opened.'));
  if(!Array.isArray(all))throw new HostError('LIST_INVALID','The serial driver gave no usable port list.');
  const paths=all.map(item=>item?.path).filter(path=>isNativePath(path,platform));
  return [...new Set(paths)].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
}

export async function diagnose(serial,platform=process.platform,opts) {
  const candidates=await discover(serial,platform,opts);
  let next;
  if(!nativePaths[platform])next='This host supports native ESP32-S3 USB paths on macOS and Linux. No port was opened.';
  else if(!candidates.length)next='No native USB serial port was listed. Check the native-USB connector and a data-capable cable, then list again.';
  else next='Choose the exact path for the intended board. Disconnecting and reconnecting the cable can help identify it; use --probe with that one path.';
  return {mode:'enumeration-only',platform,candidates,next};
}

function selectedPath(path,platform) {
  if(!nativePaths[platform])throw new HostError('UNSUPPORTED_PLATFORM','Native USB probing is supported on macOS and Linux.');
  if(!isNativePath(path,platform))throw new HostError('PORT_REQUIRED',
    'Provide the exact listed native USB path with --port: /dev/cu.usbmodem* on macOS or /dev/ttyACM* on Linux. No port was opened.');
}

function openPort(port,signal,timeoutMs) {
  stop(signal);deadline(timeoutMs);
  return new Promise((resolve,reject)=>{
    let done=false;
    const settle=(error)=>{
      if(done)return false;
      done=true;clearTimeout(timer);
      signal?.removeEventListener('abort',aborted);
      if(error)reject(error);else resolve();
      return true;
    };
    const aborted=()=>settle(signal.reason??new HostError('ABORTED','Stopped by the operator.'));
    const timer=setTimeout(()=>settle(new HostError('PORT_OPEN_TIMEOUT','The OS did not finish opening the selected port. This session will not retry.')),timeoutMs);
    signal?.addEventListener('abort',aborted,{once:true});
    try{
      port.open(error=>{
        if(!settle(error)&&!error&&port.isOpen) {
          // The OS may finish an in-flight open just after Ctrl-C.
          try{port.close(()=>{});}catch{}
        }
      });
    }catch(error){settle(error)}
  });
}

function closePort(port) {
  if(!port.isOpen)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    let done=false;
    const finish=(error)=>{
      if(done)return;
      done=true;clearTimeout(timer);
      if(error)reject(error);else resolve();
    };
    const timer=setTimeout(()=>finish(new HostError('CLOSE_TIMEOUT','The serial driver did not confirm closure; stop and reconnect the selected cable manually.')),1200);
    try{port.close(finish)}catch(error){finish(error)}
  });
}

export async function perform(serial,{path,platform=process.platform,signal,timeoutMs,openTimeoutMs=2300,
  target={build:'esp32s3-headless',width:480,height:360}}={}, body) {
  selectedPath(path,platform);
  stop(signal);
  if(!(await discover(serial,platform,{signal})).includes(path))throw new HostError('PORT_ABSENT',
    'The selected path is not currently listed. Check the cable and run --list again.');
  stop(signal);
  const port=new serial({path,baudRate:115200,autoOpen:false,lock:true});
  // Some drivers also emit errors with callback-style open/close.
  const ignoreDriverEvent=()=>{};
  port.on('error',ignoreDriverEvent);
  let client;
  try {
    await openPort(port,signal,openTimeoutMs);
    stop(signal);
    client=new UsbPanel(port,{timeoutMs,signal});
    const device=await client.hello();
    if(device.build!==target.build||device.width!==target.width||device.height!==target.height)
      throw new HostError('WRONG_TARGET',`USB replied, but it is not the selected ${target.width}×${target.height} ${target.build} firmware. No frame was sent.`);
    const result=await body(client,device);
    return {device,...result,transport:client.stats()};
  }finally{
    try{
      await closePort(port);
    }catch(cause){
      // An unconfirmed close must not trigger another attempt to open this port.
      throw new HostError('CLOSE_FAILED','Could not verify that the selected USB port closed. Reconnect it manually before another probe.',{cause});
    }finally{
      client?.close();
      port.off('error',ignoreDriverEvent);
    }
  }
}

const transient=new Set(['USB_TIMEOUT','USB_DISCONNECTED','PORT_ABSENT','ENOENT','ENODEV','EIO','ENXIO','ECONNRESET']);
export async function probe(serial,opts={},wait=sleep) {
  const attempts=opts.attempts??1;
  if(!Number.isInteger(attempts)||attempts<1||attempts>3)
    throw new HostError('ATTEMPTS_RANGE','--probe-attempts must be 1, 2, or 3.');
  for(let i=1;i<=attempts;i++) {
    stop(opts.signal);
    try{
      const result=await perform(serial,opts,async client=>({scenario:'probe',state:await client.state()}));
      return {...result,attempts:i};
    }catch(error){
      if(opts.signal?.aborted)stop(opts.signal);
      if(i===attempts||!transient.has(error?.code))throw error;
      await wait(i*300,undefined,{signal:opts.signal});
    }
  }
}

export function operatorHint(error) {
  switch(error?.code){
    case 'USB_TIMEOUT':
    case 'USB_DISCONNECTED':
    case 'ENOENT':
    case 'ENODEV':
    case 'EIO':
    case 'ENXIO':
      return 'Check the cable and native USB connector. Run --list, then --probe with the intended board path. No transfer is resumed.';
    case 'EACCES':
    case 'EPERM':
      return 'Check permission to open that native USB device. The host does not change system permissions.';
    case 'EBUSY':
      return 'Close the serial monitor or another program using that port. No other port was opened.';
    case 'PORT_OPEN_TIMEOUT':
    case 'CLOSE_FAILED':
      return 'Close other serial monitors, reconnect the selected cable, then probe again manually.';
    case 'USB_VERSION':
    case 'WRONG_TARGET':
      return 'Choose the exact intended board running the matching reference firmware. The host does not flash or retarget it.';
    default:
      // SerialPort may report lock conflicts without a code.
      return /lock|resource busy/i.test(error?.message??'')?
        'Check whether a serial monitor already has the port open.':'';
  }
}
