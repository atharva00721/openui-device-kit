// Deliberate, read-only adapter. No authentication, webhooks or mutations.
import { MINUTE } from './queue.mjs';
const repository = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/;
export function publicRepo(input) {
  if(!repository.test(input??'')||/\/\.{1,2}$/.test(input))throw Error('Use a public GitHub owner/repo name.');
  return input;
}
const singleLine=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
export function fromPublicRuns(repo,payload,now) {
  publicRepo(repo);
  if(!Number.isFinite(now)||!Array.isArray(payload?.workflow_runs))throw Error('Missing public workflow_runs response.');
  return payload.workflow_runs.slice(0,15).flatMap(r=>{
    if(!r||!Number.isSafeInteger(r.id)||r.id<1||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<1)return [];
    const at=Date.parse(r.updated_at);
    if(!Number.isFinite(at)||at<0||at>now+MINUTE)return [];
    let kind;
    if(r.status==='waiting'||r.conclusion==='action_required')kind='needs-you';
    else if(r.status==='completed'&&['failure','timed_out','startup_failure'].includes(r.conclusion))kind='blocked-ci';
    else if(r.status==='completed'&&r.conclusion==='success')kind='finished';
    else return []; // no every-run status feed
    const name=singleLine(r.name,50)||'Workflow';
    const branch=singleLine(r.head_branch,36)||'unknown branch';
    return [{
      key:'github:'+repo.toLowerCase()+'/'+r.id, revision:at, at, lane:kind,
      originLabel:'GitHub Actions · '+repo.slice(0,50),
      title:name+' · run '+r.id,
      context:'Branch '+branch+' · attempt '+r.run_attempt+' · source: '+(r.conclusion||r.status)+'.',
      decision:kind==='needs-you'?'View the run for its requested decision.':kind==='blocked-ci'?'Inspect the failing run. No retry was requested.':'No decision needed.',
      origin:{type:'github',repo,run:r.id}
    }];
  });
}

export async function loadPublicRuns(repo, request=fetch) {
  repo=publicRepo(repo);
  const result=await request('https://api.github.com/repos/'+repo+'/actions/runs?per_page=12',{
    method:'GET',credentials:'omit',redirect:'error',
    headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
    signal:AbortSignal.timeout(10_000)
  });
  if(!result.ok)throw Error('GitHub returned HTTP '+result.status+'; only public workflow runs are supported.');
  const payload=await result.json(), observedAt=Date.now();
  return {repo,observedAt,events:fromPublicRuns(repo,payload,observedAt)};
}
