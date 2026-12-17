import { loadPublicRuns } from './github.mjs';
import { AttentionQueue } from './queue.mjs';

try {
  if(process.argv.length!==3)throw Error('Usage: node attention/github-cli.mjs owner/repo');
  const {repo,observedAt,events}=await loadPublicRuns(process.argv[2]);
  const queue=new AttentionQueue();
  for(const event of events)queue.ingest(event,observedAt);
  console.log(JSON.stringify({repo,observedAt,normalized:events.length,...queue.snapshot(observedAt)},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
