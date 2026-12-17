// Example application policy. This is intentionally not part of the renderer SDK.
export const MINUTE = 60_000;
export const LANES = Object.freeze(['needs-you','blocked-ci','finished']);
const LIMIT = 128;
const FUTURE = MINUTE;
const activeTtl = 8 * MINUTE;
const finishedTtl = 45 * MINUTE;
const anchors = new Set(['docs-choice','ci-layout-482','docs-published','review-timeout']);

export function exactSource(record) {
  const origin = record?.origin;
  if(!origin)return null;
  if(origin.type==='fixture' && anchors.has(origin.anchor))
    return './context.html#'+origin.anchor;
  if(origin.type!=='github' || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(origin.repo)
     || /\/\.{1,2}$/.test(origin.repo) || !/^[0-9]{1,20}$/.test(String(origin.run)))return null;
  return 'https://github.com/'+origin.repo+'/actions/runs/'+origin.run;
}
const clean = (s,max) => typeof s==='string' && s.trim() && s.length<=max && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(s);
const code = /^[a-z0-9][a-z0-9_.:/-]{0,150}$/i;

export class AttentionQueue {
  #latest = new Map();
  #watermarks = new Map();
  ingest(input, now) {
    if(!Number.isFinite(now))throw Error('A feed observation time is required');
    if(!input || !code.test(input.key??'') || !Number.isSafeInteger(input.revision) || input.revision<0
       || !Number.isFinite(input.at) || input.at<0 || input.at>now+FUTURE || !LANES.includes(input.lane)
       || !clean(input.originLabel,70) || !clean(input.title,90) || !clean(input.context,200)
       || !clean(input.decision,140) || !exactSource(input))return 'rejected';
    const before=this.#watermarks.get(input.key);
    if(before!==undefined&&input.revision<=before)return 'duplicate-or-older';
    // Bound storage without expiring old revisions back into the actionable queue.
    if(before===undefined&&this.#watermarks.size>=LIMIT)return 'limit';
    const event=Object.freeze({
      key:input.key,revision:input.revision,at:input.at,lane:input.lane,
      originLabel:input.originLabel,title:input.title,context:input.context,decision:input.decision,
      origin:Object.freeze({...input.origin})
    });
    this.#watermarks.set(event.key,event.revision);
    this.#latest.set(event.key,event);
    return 'accepted';
  }
  snapshot(now) {
    if(!Number.isFinite(now))throw Error('A clock is required');
    const rows={ 'needs-you':[], 'blocked-ci':[], finished:[], stale:[] };
    for(const record of this.#latest.values()){
      const age=Math.max(0,now-record.at);
      if(record.lane==='finished'&&age>finishedTtl)continue;
      const stale=record.lane!=='finished'&&age>activeTtl;
      rows[stale?'stale':record.lane].push({...record,age,stale,href:stale?null:exactSource(record)});
    }
    for(const lane of Object.values(rows))lane.sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key,'en'));
    return rows;
  }
}
