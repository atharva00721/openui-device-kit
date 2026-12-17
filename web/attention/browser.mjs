import { AttentionQueue, MINUTE } from './queue.mjs';
import { fixture, refreshed } from './feed.mjs';
import { attentionDocument } from './display.mjs';
import { panel, playDocument } from '../core.mjs';

const $=id=>document.getElementById(id);
const now=Date.now();
const initial=fixture(now);
let clock=now, step=0, feed=new AttentionQueue();

function seed() {
  feed=new AttentionQueue();
  clock=now;
  for(const record of Object.values(initial))feed.ingest(record,clock);
}
seed();
const canvas=$('queueScreen');
const ctx=canvas.getContext('2d',{alpha:false});
const buffer=ctx?.createImageData(480,360);
let device, generation=0;

function display(rows) {
  if(!device)return;
  const version=++generation;
  const source=attentionDocument(rows);
  playDocument(device,source,()=>{},()=>Promise.resolve(),()=>generation===version)
    .catch(()=>{$('displayNote').hidden=false;});
}
function node(tag,text,cls) {
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
function row(record) {
  const el=node('li',null,'entry');
  const age=Math.floor(record.age/MINUTE);
  el.append(node('span',record.originLabel+' · '+(age===0?'now':age+'m ago'),'entryLabel'));
  el.append(node('strong',record.title),node('p',record.context));
  if(record.lane!=='finished')el.append(node('p',record.decision));
  if(record.href){
    const a=node('a','Open source');
    a.href=record.href;
    a.setAttribute('aria-label','Open source: '+record.title);
    if(record.origin.type==='github'){a.target='_blank';a.rel='noopener noreferrer'}
    el.append(a);
  }
  return el;
}
function list(id,records,empty) {
  $(id).replaceChildren(...(records.length?records.map(row):[node('li',empty,'empty')]));
}
function paint() {
  const rows=feed.snapshot(clock);
  const needs=rows['needs-you'], blocked=rows['blocked-ci'], top=needs[0];
  $('countHuman').textContent=needs.length;
  $('countBlocked').textContent=blocked.length;
  $('countFinished').textContent=rows.finished.length;
  $('summaryTitle').textContent=top?needs.length===1?'One decision is waiting.':needs.length+' decisions are waiting.'
    :rows.stale.length?'No fresh requests.':'Nothing needs you.';
  $('summaryText').textContent=top?top.decision:rows.stale.length?'The feed is old. No old item can be opened as an active request.':'New actionable updates will appear here.';
  const a=$('nextSource');
  a.hidden=!top?.href;
  if(top?.href){a.href=top.href;a.textContent='Open '+top.originLabel.split(' · ')[1]}
  else a.removeAttribute('href');
  list('humanRows',needs,'No fresh decisions.');
  list('blockedRows',blocked,'No fresh CI blockers.');
  list('finishedRows',rows.finished,'No recent completions.');
  $('staleSection').hidden=!rows.stale.length;
  list('staleRows',rows.stale,'');
  display(rows);
}
paint();
const labels=['Replay a duplicate','Age the feed','Get a fresh decision','Reset sample'];
$('feedNext').onclick=()=>{
  const messages=[
    'Duplicate and older revisions were ignored. Your queue did not grow.',
    'No new events for 10 minutes. The aging items moved out of the actionable lanes.',
    'Session A-15 is fresh. Its new question links to that session, not A-14.',
    'Sample reset to the original feed.'
  ];
  if(step===0){feed.ingest(initial.copy,clock);feed.ingest({...initial.copy,revision:6},clock)}
  if(step===1)clock+=10*MINUTE;
  if(step===2)feed.ingest(refreshed(clock),clock);
  if(step===3)seed();
  $('feedResult').textContent=messages[step];
  step=(step+1)%labels.length;
  $('feedNext').textContent=labels[step];
  paint();
};
(async()=>{
  if(!ctx)throw Error('Canvas unavailable');
  const response=await fetch('../panel.wasm');
  if(!response.ok)throw Error('WASM unavailable');
  device=await panel(await response.arrayBuffer());
  paint();
  let last=performance.now();
  function tick(now){
    if(device.tick(Math.max(1,Math.min(110,Math.round(now-last))),buffer.data))ctx.putImageData(buffer,0,0);
    last=now;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})().catch(()=>{$('displayNote').hidden=false;});
