// Deterministic synthetic feeds. None of these values describe real devices or transit.
const q=JSON.stringify;
export const rangeKPa=160;
export const pumpFixtures=Object.freeze([
  {name:'Nominal',inlet:86.5,outlet:104.2,samples:[100,101,99,104,107,103,102,104.2]},
  {name:'Pressure spike',inlet:88.4,outlet:139.6,samples:[104,107,115,123,136,147,143,139.6]},
  {name:'Relief',inlet:84.1,outlet:76.3,samples:[139,125,110,96,80,74,75,76.3]},
]);
export const departures=Object.freeze([
  {clock:'14:06',rows:[['14:12','Harbor East','Boarding'],['14:19','Juniper','On time'],['14:24','Old Quarry','On time'],['14:32','Larkspur','On time']]},
  {clock:'14:09',rows:[['14:12','Harbor East','Boarding'],['14:19','Juniper','Delayed +12'],['14:24','Old Quarry','On time'],['14:32','Larkspur','On time']]},
  {clock:'14:14',rows:[['14:19','Juniper','Delayed +12'],['14:24','Old Quarry','Boarding'],['14:32','Larkspur','On time'],['14:40','Harbor East','On time']]},
]);
export function pumpSource(feed,level=75){
  const {name,inlet,outlet,samples}=feed;
  return [
    'root = Stack([sensors, trace, controls], "column", "s", "PUMP BENCH")',
    'sensors = Card([inlet, outlet], "outline", "row", "m")',
    `inlet = Readout("INLET PRESSURE", ${inlet}, " kPa")`,
    `outlet = Readout("OUTLET PRESSURE", ${outlet}, " kPa")`,
    'trace = Card([history], "card", "column", "s")',
    `history = History(${q('OUTLET TRACE / '+name.toUpperCase())}, ${q(samples.map(v=>Math.round(v/rangeKPa*100)))})`,
    'controls = Card([limit, apply], "outline", "row", "m")',
    `limit = Level("LIMIT / % OF RANGE", ${level})`,
    'apply = Apply("Save alarm limit")'
  ].join('\n');
}
export function departureSource(feed){
  const row=(cells,head=false)=>`Card([${cells.map(s=>`TextContent(${q(s)}, ${q(head?'small-heavy':'default')})`).join(', ')}], "${head?'clear':'outline'}", "row", "s")`;
  return [
    'root = Stack([stamp, headings, a, b, c, d], "column", "xs", "DEPARTURES")',
    `stamp = TextContent(${q(feed.clock+' / SAMPLE TERMINAL BOARD')}, "small")`,
    `headings = ${row(['TIME','DESTINATION','STATUS'],true)}`,
    ...feed.rows.map((cells,i)=>`${'abcd'[i]} = ${row(cells)}`)
  ].join('\n');
}
