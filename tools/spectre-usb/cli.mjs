import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { UsbPanel } from './protocol.mjs';
import { recovery, publicCi } from './scenarios.mjs';

function usage() {
  console.log('List serial candidates: npm run demo -- --list');
  console.log('Probe a selected USB port: npm run demo -- --port /dev/cu.usbmodem… --probe');
  console.log('Recovery: npm run demo -- --port /dev/cu.usbmodem… [--bench-touch]');
  console.log('Historical GitHub replay: npm run demo -- --port /dev/cu.usbmodem… --public-ci');
}
const portPath=/^\/dev\/(?:cu\.usbmodem[A-Za-z0-9._-]+|ttyACM[0-9]+)$/;
let port,client;
try{
  const {values:v}=parseArgs({options:{list:{type:'boolean'},port:{type:'string'},probe:{type:'boolean'},help:{type:'boolean'},'bench-touch':{type:'boolean'},'public-ci':{type:'boolean'}}});
  if(v.help)usage();
  else if(v.list){
    if(v.port||v.probe||v['bench-touch']||v['public-ci'])throw Error('--list does not open a port and cannot be combined with run options.');
    const {SerialPort}=await import('serialport');
    const items=await SerialPort.list();
    console.log(JSON.stringify(items.filter(x=>portPath.test(x.path)).map(x=>x.path),null,2));
  }else{
    if(typeof v.port!=='string'||!portPath.test(v.port))throw Error('Select an explicit /dev/cu.usbmodem* (macOS) or /dev/ttyACM* (Linux) native USB port. No port was opened.');
    if((v.probe&&(v['bench-touch']||v['public-ci']))||(v['bench-touch']&&v['public-ci']))throw Error('Choose one of probe, recovery or public CI.');
    const {SerialPort}=await import('serialport');
    port=new SerialPort({path:v.port,baudRate:115200,autoOpen:false,lock:true});
    await new Promise((resolve,reject)=>port.open(error=>error?reject(error):resolve()));
    client=new UsbPanel(port);
    const device=await client.hello();
    if(device.build!=='esp32s3-headless'||device.width!==480||device.height!==360)throw Error('Demo expects the esp32s3-headless 480×360 target.');
    const result=v.probe?{scenario:'probe',state:await client.state()}:
      v['public-ci']?await publicCi(client,{pause:()=>delay(650)}):await recovery(client,{touch:!!v['bench-touch']});
    console.log(JSON.stringify({device,...result,transport:client.stats()},null,2));
  }
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}finally{
  if(port?.isOpen)await new Promise(resolve=>port.close(()=>resolve()));
  client?.close();
}

