import test from 'node:test';
import assert from 'node:assert/strict';
import { AttentionQueue, exactSource, MINUTE } from './queue.mjs';
import { fixture, refreshed } from './feed.mjs';
import { fromPublicRuns, loadPublicRuns } from './github.mjs';
import { readFile } from 'node:fs/promises';

const now=Date.parse('2026-12-17T09:00:00.000Z');
test('attention stays selective, exact, and deduplicated through a stale interval',async()=>{
  const q=new AttentionQueue();
  const {copy,build,done}=fixture(now);
  for(const r of [done,build,copy]) assert.equal(q.ingest(r,now),'accepted');
  assert.equal(q.ingest({...copy,title:'Not a new decision'},now),'duplicate-or-older');
  assert.equal(q.ingest({...copy,revision:6},now),'duplicate-or-older');
  let rows=q.snapshot(now);
  assert.deepEqual(Object.values(rows).map(a=>a.length),[1,1,1,0]);
  const context=await readFile(new URL('../site/attention/context.html',import.meta.url),'utf8');
  for(const r of [copy,build,done,refreshed(now)]) {
    assert.equal(exactSource(r),'./context.html#'+r.origin.anchor);
    assert.ok(context.includes('id="'+r.origin.anchor+'"'));
  }
  const later=now+10*MINUTE;
  rows=q.snapshot(later);
  assert.deepEqual(Object.values(rows).map(a=>a.length),[0,0,1,2]);
  assert(rows.stale.every(r=>r.href===null));
  assert.equal(q.ingest(copy,later),'duplicate-or-older');
  assert.equal(q.ingest(refreshed(later),later),'accepted');
  rows=q.snapshot(later);
  assert.deepEqual(Object.values(rows).map(a=>a.length),[1,0,1,1]);
  assert.equal(rows['needs-you'][0].href,'./context.html#review-timeout');
});
test('reject unknown sources, malformed order and control characters',()=>{
  const q=new AttentionQueue(),r=fixture(now).copy;
  assert.equal(q.ingest({...r,at:now+2*MINUTE},now),'rejected');
  assert.equal(q.ingest({...r,title:'title\u202e'},now),'rejected');
  assert.equal(q.ingest({...r,origin:{type:'fixture',anchor:'//example.org'}},now),'rejected');
  assert.equal(q.ingest({...r,origin:{type:'github',repo:'lvgl/..',run:'1'}},now),'rejected');
  assert.equal(q.ingest({...r,origin:{type:'github',repo:'a/b',run:'42?url=https://example.org'}},now),'rejected');
  assert.equal(q.ingest({...r,url:'javascript:alert(1)'},now),'accepted');
  assert.equal(q.snapshot(now)['needs-you'][0].href,'./context.html#docs-choice');
});
test('normalizes only notable public runs and derives trusted read-only links',()=>{
  const sample={id:27719,name:'Tests',head_branch:'main',run_attempt:2,updated_at:new Date(now).toISOString(),
    html_url:'https://malicious.example/phishing'};
  const data={workflow_runs:[
    {...sample,status:'waiting',conclusion:null},
    {...sample,id:27720,status:'completed',conclusion:'failure'},
    {...sample,id:27721,status:'completed',conclusion:'success'},
    {...sample,id:27722,status:'queued',conclusion:null},
    {...sample,id:27723,status:'in_progress',conclusion:null},
    {...sample,id:27724,status:'completed',conclusion:'cancelled'}
  ]};
  const rows=fromPublicRuns('lvgl/lvgl',data,now);
  assert.deepEqual(rows.map(r=>r.lane),['needs-you','blocked-ci','finished']);
  assert.deepEqual(rows.map(exactSource),[27719,27720,27721].map(id=>'https://github.com/lvgl/lvgl/actions/runs/'+id));
});
test('GET-only GitHub adapter has no credentials, never follows a redirect',async()=>{
  const result=await loadPublicRuns('lvgl/lvgl',async(url,opts)=>{
    assert.equal(url,'https://api.github.com/repos/lvgl/lvgl/actions/runs?per_page=12');
    assert.equal(opts.method,'GET');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,undefined);
    return {ok:true,json:async()=>({workflow_runs:[]})};
  });
  assert.deepEqual(result.events,[]);
  await assert.rejects(loadPublicRuns('lvgl/../secret'),/public GitHub owner/);
  await assert.rejects(loadPublicRuns('lvgl/lvgl',async()=>({ok:false,status:404})),/HTTP 404/);
});
