import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const pin = '59610d094a9075381c594b40d3d3753655df537e';
const [cacheArg, hostArg, repoArg = '.'] = process.argv.slice(2);
if (!cacheArg || !hostArg) throw Error('Usage: node tools/judge-proof/verify.mjs <fixture-cache> <proof-host> [Spectre checkout]');
const cache=resolve(cacheArg), host=resolve(hostArg), repo=resolve(repoArg);
const read = p=>fs.readFileSync(p,'utf8');
const json = p=>JSON.parse(read(p));
const sha = (data, algorithm='sha256')=>createHash(algorithm).update(data).digest('hex');
const catalog=json(join(cache,'pin.json'));
assert.equal(catalog.revision,pin);
assert.equal(catalog.repository,'thesysdev/openui');
const fixtureDir=join(cache,'spec/fixtures/1.0');
for (const [path, object] of Object.entries(catalog.files)) {
  assert.ok((path==='LICENSE'||path.startsWith('spec/fixtures/1.0/')) && !path.split('/').includes('..'));
  const b=fs.readFileSync(join(cache,path));
  assert.equal(sha(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b]),'sha1'),object,path);
}
assert.equal(process.versions.node.split('.')[0]>=22,true,'Requires Node 22+');
const {createStreamingParser,evaluateElementProps}=await import(pathToFileURL(join(repo,'node_modules/@openuidev/lang-core/dist/index.mjs')));
const {renderSSE}=await import(pathToFileURL(join(repo,'live.mjs')));
const {layoutPrograms,stackLibrary}=await import(pathToFileURL(join(repo,'renderer.mjs')));
const spec=json(join(fixtureDir,'library.json'));
const cases=Object.keys(catalog.files).filter(p=>/\/(expected|validation)\.json$/.test(p))
  .map(dirname).map(p=>p.replace('spec/fixtures/1.0/','')).sort();
assert.equal(new Set(cases).size,cases.length);
assert.equal(cases.length,59,'Inventory of pinned program/validation cases changed');

const modes={whole:[Infinity],irregular:[7,2,31,4,1,11,5,47],character:[1]};
const chunks=(str,widths)=>{
  const arr=[];
  for(let j=0,i=0;i<str.length;j++){const n=widths[j%widths.length];arr.push(str.slice(i,i+n));i+=n;}
  return arr;
};
const packet=(text, finish_reason=null)=>'data: '+JSON.stringify({choices:[{delta:{content:text},finish_reason}]})+'\n\n';
function response(source,mode,done=true) {
  const s=chunks(source,modes[mode]).map(x=>packet(x)).join('')+(done?packet('','stop')+'data: [DONE]\n\n':'');
  const width=mode==='whole'?[Infinity]:[113,7,23,1,83];
  return new Response(new ReadableStream({ start(controller){
    for(const part of chunks(s,width))controller.enqueue(new TextEncoder().encode(part));
    controller.close();
  }}),{headers:{'Content-Type':'text/event-stream'}});
}
async function frames(source,mode) {
  const arr=[];
  await renderSSE(response(source,mode),(frame)=>arr.push(frame));
  assert.ok(arr.length>=1);
  assert.match(arr.at(-1),/END\|1\n$/);
  assert.ok(arr.slice(0,-1).every(f=>f.endsWith('END|0\n')));
  return arr;
}
function probe(batch,compact=false) {
  const instructions=batch.map(stream=>stream.join('')+'REPORT\n').join('');
  const run=spawnSync(host,compact?['--compact']:[],{input:instructions,encoding:'utf8',timeout:40000,maxBuffer:16*1024*1024});
  assert.equal(run.signal,null);
  assert.equal(run.status,0,run.error?.message || run.stderr || run.stdout);
  assert.doesNotMatch(run.stdout,/^ERROR/m);
  const reports=run.stdout.split('END_REPORT\n').filter(Boolean);
  assert.equal(reports.length,batch.length);
  return reports.map(report=>{
    const lines=report.trimEnd().split('\n');
    const state=lines.shift();
    assert.match(state,/^STATE [0-3] -?\d+ -?\d+ \d+$/);
    const samples=lines.pop();assert.match(samples,/^SAMPLES(?: \d+\.\d+)*$/);
    const framebuffer=lines.pop();assert.match(framebuffer,/^RGB565 [a-f0-9]+$/);
    assert.ok(lines.every(l=>l.startsWith('NODE ')));
    return {state,framebuffer,tree:lines.join('\n'),timings:samples.split(' ').slice(1).map(Number)};
  });
}
function stable(reports) {
  assert.match(reports[0].state,/^STATE 2 /);
  for(const p of reports.slice(1)){
    assert.equal(p.state,reports[0].state);
    assert.equal(p.tree,reports[0].tree);
    assert.equal(p.framebuffer,reports[0].framebuffer);
  }
}
const q=s=>JSON.stringify(s);
const assertLabel=s=>assert.ok(typeof s==='string'&&s.trim()&&s.length<=64&&/^[ -~]+$/.test(s)&&!s.includes('|'),'Non-lossless label');
const rules={
  Stack: new Set(['children','direction']),
  Card: new Set(['title','children']),
  Text: new Set(['text','variant']),
  Table: new Set(['columns']),
  Col: new Set(['label','data']),
  Metric: new Set(['label','value']),
  Button: new Set(['label','action','variant','share'])
};
function componentKinds(root) {
  const types=new Set();
  const visit=root=>{
    if(!root || typeof root!=='object')return;
    if(root.type)types.add(root.type);
    for(const child of root.props?.children ?? root.props?.columns ?? [])visit(child);
  };
  visit(root);return [...types];
}
// Deliberately no behavior projection: actions, links, form state and dynamic values
// are never converted into something that could look like a test pass.
function project(node,labels){
  assert.ok(node&&Object.hasOwn(rules,node.type),'Non-static or unknown child');
  const p=node.props;
  for(const k of Object.keys(p))assert.ok(rules[node.type].has(k),'Non-projectable prop');
  switch(node.type){
    case 'Stack':
      assert.ok(!p.direction||['row','column'].includes(p.direction));
      assert.ok(Array.isArray(p.children)&&p.children.length>0,'Empty layout');
      return `Stack([${p.children.map(x=>project(x,labels)).join(', ')}], ${q(p.direction??'column')})`;
    case 'Card':
      assert.ok(Array.isArray(p.children),'Missing Card children');
      assertLabel(p.title);labels.push(p.title);
      return `Card([TextContent(${q(p.title)}, "medium-heavy")${p.children.map(x=>', '+project(x,labels)).join('')}], "outline", "column")`;
    case 'Text':
      assertLabel(p.text);labels.push(p.text);
      assert.ok(!p.variant||['heading','body'].includes(p.variant),'Unsupported Text variant');
      return `TextContent(${q(p.text)}, ${q(p.variant==='heading'?'medium-heavy':'small')})`;
    case 'Table': {
      assert.ok(Array.isArray(p.columns)&&p.columns.length>0&&p.columns.length<=3,'Table needs 1–3 columns');
      const cols=p.columns.map(c=>{
        assert.equal(c.type,'Col','Invalid table column');
        for(const k of Object.keys(c.props))assert.ok(rules.Col.has(k),'Non-projectable Col prop');
        const {label,data=[]}=c.props;
        assertLabel(label);
        assert.ok(label.length<=24,'Column label too long');
        assert.ok(Array.isArray(data)&&data.length<=6,'Table exceeds row bound');
        assert.ok(data.every(v=>v===null||(typeof v==='number'&&Number.isFinite(v))||
          typeof v==='boolean'||(typeof v==='string'&&/^[ -~]*$/.test(v)&&!v.includes('|'))),
          'Nested, non-finite, or non-ASCII table cell');
        return {label,data};
      });
      assert.equal(new Set(cols.map(c=>c.label.trim().toLowerCase())).size,cols.length,'Duplicate column labels');
      const entries=Array.from({length:Math.max(...cols.map(c=>c.data.length))},(_,ri)=>{
        const out=[`Row ${ri+1}`,...cols.map(({label,data})=>{
          const item=ri>=data.length?'[not supplied]':data[ri]===null?'[null]':
            typeof data[ri]==='string'?q(data[ri]):Object.is(data[ri],-0)?'-0':String(data[ri]);
          return label+': '+item;
        })];
        out.forEach(assertLabel);labels.push(...out);
        return `Card([${out.map((text,i)=>`TextContent(${q(text)}, "${i===0?'medium-heavy':'small'}")`).join(',')}],"outline","column","xs")`;
      });
      if(!entries.length){
        cols.forEach(({label})=>{labels.push(label);entries.push(`TextContent(${q(label)},"medium-heavy")`);});
        labels.push('No rows');entries.push('TextContent("No rows","small")');
      }
      return `Stack([${entries.join(',')}],"column","s")`;
    }
    case 'Metric':
      assertLabel(p.label);
      assert.ok(Number.isFinite(p.value),'Non-finite Metric');
      labels.push(p.label,String(p.value));
      return `Readout(${q(p.label)},${p.value},"")`;
    case 'Col': throw Error('Col outside Table');
    case 'Button':
      assert.ok(!p.action&&!p.share,'Button action/share unsupported');
      assertLabel(p.label);labels.push(p.label);
      assert.ok(!p.variant||['primary','secondary'].includes(p.variant),'Unsupported Button variant');
      // The probe label is rendered native but intentionally inert; it clicks nothing.
      return `Button(${q(p.label)}, null, ${q(p.variant??'primary')})`;
  }
}
function canonical(n) {
  if (Array.isArray(n)) return n.map(canonical);
  if (!n || typeof n!=='object') return n;
  if (n.type==='element') {
    assert.ok(!n.partial,'Incomplete component in upstream parser output');
    return {type:n.typeName,props:Object.fromEntries(Object.entries(n.props)
      .filter(([,v])=>v!=null).map(([k,v])=>[k,canonical(v)]))};
  }
  return n;
}
const inventory={},excluded=[],projected=[],failed=[],direct=[];
const has=(dir,path)=>fs.existsSync(join(dir,path));
for(const name of cases) {
  const dir=join(fixtureDir,name), area=name.split('/')[0];
  inventory[area]=(inventory[area]??0)+1;
  const reason=x=>{excluded.push({case:name,reason:x});};
  if(has(dir,'validation.json')){reason('form validation');continue;}
  const want=json(join(dir,'expected.json'));
  if(has(dir,'interactions.json')){reason('interaction/actions/state');continue;}
  if(has(dir,'patch.oui')){reason('edit/merge');continue;}
  if(!want.root||(want.errors?.length||want.unresolved?.length||want.incomplete)){reason('negative or incomplete spec fixture');continue;}
  if(want.state&&Object.keys(want.state).length){reason('state');continue;}
  if(name.includes('roundtrip')){reason('rendered-tree serialization');continue;}
  const fromChunks=has(dir,'chunks.json')?json(join(dir,'chunks.json')):null;
  const source=fromChunks?fromChunks.join(''):read(join(dir,'input.oui'));
  const extra=componentKinds(want.root).filter(k=>!Object.hasOwn(rules,k));
  if(extra.length){reason('unsupported widgets: '+extra.sort().join(','));continue;}
  if(/(^|[\n=(,\s])[@$][A-Za-z]/.test(source)){reason('function/action/state syntax');continue;}
  const labels=[];
  let translated;
  try { translated='root = '+project(want.root,labels)+'\n'; }
  catch(e){reason(e.message);continue;}
  try {
    const engine=createStreamingParser(spec.schema,spec.root);
    if(fromChunks){let prefix='';for(const part of fromChunks)engine.set(prefix+=part,false);}
    const parsed=engine.set(source,true);
    const runtimeErrors=[];
    const forbidLookup=()=>{throw Error('Projection attempted a runtime lookup');};
    const tree=canonical(evaluateElementProps(parsed.root,{
      ctx:{getState:forbidLookup,resolveRef:forbidLookup,reportError:forbidLookup},
      library:stackLibrary,store:null,errors:runtimeErrors,
    }));
    assert.deepEqual(runtimeErrors,[]);
    assert.deepEqual(tree,want.root,'upstream syntax/layout differs from canonical expected tree');
    assert.equal(parsed.meta.errors?.length??0,0);
    assert.equal(parsed.meta.unresolved?.length??0,0);
    assert.equal(parsed.meta.incomplete,false);
    const parsedLabels=[];
    // Generate native test input from the parser output, not from expected.json.
    translated='root = '+project(tree,parsedLabels)+'\n';
    assert.deepEqual(parsedLabels,labels);
    const streams=[];
    for(const mode of Object.keys(modes))streams.push(await frames(translated,mode));
    assert.equal(new Set(streams.map(s=>s.at(-1))).size,1);
    const reports=probe(streams.map(s=>['START\n',...s]));
    stable(reports);
    for(const label of labels)assert.ok(reports[0].tree.includes(' '+q(label)),'Native label mismatch: '+label);
    // Direct, unmodified source is only credited if it produces the same native
    // structure and pixels as the canonical projection. An ignored field is not a pass.
    let directMatches=false;
    try {
      const untouched=[];
      for(const mode of Object.keys(modes))untouched.push(await frames(source,mode));
      assert.equal(new Set(untouched.map(f=>f.at(-1))).size,1);
      const directReports=probe(untouched.map(f=>['START\n',...f]));
      stable(directReports);
      const out=directReports[0];
      directMatches=out.state===reports[0].state&&out.tree===reports[0].tree&&out.framebuffer===reports[0].framebuffer;
    }catch { /* Explicitly reported as not an unmodified native match. */ }
    if(directMatches)direct.push(name);
    projected.push({case:name,tree:sha(reports[0].tree),pixels:reports[0].framebuffer,directMatches});
  } catch(e) { failed.push({case:name,why:e.message}); }
}

const demo={};

// The pinned grammar case requires tree serialization (which this renderer
// does not provide). Its exact input is still useful as a separate rendering
// proof: no source projection, no extra conformance pass, no action claimed.
const tagFixturePath='grammar/010-roundtrip-tree/input.oui';
const tagSource=read(join(fixtureDir,tagFixturePath));
const tagStreams=[];
for(const mode of Object.keys(modes))tagStreams.push(await frames(tagSource,mode));
assert.equal(new Set(tagStreams.map(s=>s.at(-1))).size,1);
assert.match(tagStreams[0].at(-1),/^TAG\|new\|md\|success$/m);
const tagReports=probe(tagStreams.map(s=>['START\n',...s]));
stable(tagReports);
for(const label of ['Title','Details','Body','new'])assert.ok(tagReports[0].tree.includes(' '+q(label)));
assert.equal(tagReports[0].state,'STATE 2 -1 -1 0');
assert.doesNotMatch(tagReports[0].tree,/^NODE .*? (?:slider|button) /m);
demo.fixtureTagRendering={
  source:tagFixturePath,
  countsTowardPinnedFixtures:false,
  reason:'Input renders unchanged; tree serialization is not implemented',
  tree:sha(tagReports[0].tree),pixels:tagReports[0].framebuffer,
  acceptedSnapshots:Object.fromEntries(Object.keys(modes).map((mode,i)=>[mode,tagStreams[i].length]))
};

const tableMetrics=[
 'root = Stack([metric, readings])',
 'metric = Metric("Available capacity", 12.5)',
 'readings = Table([mod, out, sample])',
 'mod = Col("Sensor", ["INLET", "OUTLET", "AMBIENT"])',
 'out = Col("Observed", [12+0.5, null, 10])',
 'sample = Col("Verified", [true, false])',
].join('\n');
const readOnly=[
 'root = Stack([intro, card, tasks])',
 'intro = Text("Control Room", "heading")',
 'card = Card("Line B", [Text("All sensors responding")])',
 'tasks = ListBlock([first, second], "number", "small")',
 'first = ListItem("Inspect outlet", "Observed 104.2 kPa")',
 'second = ListItem("Compare baseline")',
].join('\n');
for (const [name,source] of Object.entries({...layoutPrograms,canonicalReadOnly:readOnly,canonicalTableMetrics:tableMetrics})) {
  const inputs={};
  for(const mode of Object.keys(modes)){
    const start=performance.now(),stream=await frames(source,mode);
    inputs[mode]={stream,jsMs:performance.now()-start};
  }
  assert.equal(new Set(Object.values(inputs).map(x=>x.stream.at(-1))).size,1,name);
  const r=probe(Object.values(inputs).map(({stream})=>['START\n',...stream]));
  stable(r);
  if(name==='canonicalReadOnly'||name==='canonicalTableMetrics'){
    const labels=name==='canonicalTableMetrics'?['Available capacity','12.5','Row 1','Sensor: "INLET"',
      'Observed: 12.5','Verified: true','Row 2','Sensor: "OUTLET"','Observed: [null]','Verified: false',
      'Row 3','Sensor: "AMBIENT"','Observed: 10','Verified: [not supplied]']:['Control Room','Line B','All sensors responding','1. Inspect outlet','Observed 104.2 kPa','2. Compare baseline'];
    let position=-1;
    for(const label of labels){
      const next=r[0].tree.indexOf(' '+q(label));
      assert.ok(next>position,'Native List/Card label missing or out of order: '+label);
      position=next;
    }
    assert.equal(r[0].state,'STATE 2 -1 -1 0');
    assert.doesNotMatch(r[0].tree,/^NODE .*? (?:slider|button) /m);
  }
  demo[name]={sourceBytes:Buffer.byteLength(source),nativeNodes:r[0].tree.split('\n').length,
    tree:sha(r[0].tree),pixels:r[0].framebuffer,mode:Object.fromEntries(Object.entries(inputs)
      .map(([mode,v])=>[mode,{acceptedSnapshots:v.stream.length}]))};
}
// The four-line website example is not one of the 59 pinned spec cases.
const shipIt=read(join(repo,'examples/ship-it.oui'));
const shipEarly=shipIt.trimEnd().split('\n').slice(0,3).join('\n')+'\n';
const shipPartial=[];
await assert.rejects(()=>renderSSE(response(shipEarly,'character',false),f=>shipPartial.push(f)),/without \[DONE\]/);
assert.ok(shipPartial.length>1);
assert.ok(shipPartial.every(f=>f.endsWith('END|0\n')&&!f.includes('INERT|')&&!f.includes('APPLY|')));
const [shipReceiving]=probe([['START\n',...shipPartial]]);
assert.equal(shipReceiving.state,'STATE 1 -1 -1 0');
for(const label of ['All green','Tests','188'])assert.ok(shipReceiving.tree.includes(' '+q(label)));
assert.doesNotMatch(shipReceiving.tree,/^NODE .*? button /m);

const shipStreams=[];
for(const mode of Object.keys(modes))shipStreams.push(await frames(shipIt,mode));
assert.equal(new Set(shipStreams.map(s=>s.at(-1))).size,1);
const shipReports=probe(shipStreams.map(s=>['START\n',...s,'CLICK_DISABLED\n']));
stable(shipReports);
for(const label of ['All green','Tests','188','Ship it'])assert.ok(shipReports[0].tree.includes(' '+q(label)));
assert.equal(shipReports[0].state,'STATE 2 -1 -1 0');
assert.match(shipReports[0].tree,/^NODE \d+ button -?\d+ -?\d+ -?\d+ -?\d+ 1 1$/m);
assert.notEqual(shipReports[0].framebuffer,shipReceiving.framebuffer);
// Form is unsupported; Image is supported only for inline PNG input.
for(const [widget,expected] of [
  ['Form([Text("No")])', /(?:invalid|unsupported).*Form/i],
  ['Image("No", "https://example.com/no.png")', /Image src must be an inline data:image\/png;base64/],
]){
  await assert.rejects(()=>frames('root = Card([x])\nx = '+widget+'\n','irregular'),expected);
}
demo.publishedRendererSample={
  source:'examples/ship-it.oui',exactPublishedSnippet:true,countsTowardPinnedFixtures:false,
  nativeHeadingAndMetricBeforeButton:true,disabledNativeButtonClickEvents:0,
  sourceBytes:Buffer.byteLength(shipIt),pixels:shipReports[0].framebuffer,
  nativeNodes:shipReports[0].tree.split('\n').length,
  acceptedSnapshots:Object.fromEntries(Object.keys(modes).map((mode,i)=>[mode,shipStreams[i].length]))
};
const compactFrames=await frames(tableMetrics,'character');
const compactStream=['START\n',...compactFrames];
const [compactBefore,compactAfter]=probe([compactStream,[...compactStream,'SCROLL_END\n']],true);
assert.equal(compactBefore.state,'STATE 2 -1 -1 0');
assert.equal(compactAfter.state,compactBefore.state);
assert.match(compactAfter.tree,/^NODE 0 container 0 0 239 239 /m);
const lastCell='Verified: [not supplied]';
const cellPlacement=report=>{
  const row=report.tree.split('\n').find(line=>line.endsWith(' '+q(lastCell)));
  assert.ok(row,'Missing native table cell in compact viewport');
  const [, , , x1,y1,x2,y2]=row.split(' ');
  return [x1,y1,x2,y2].map(Number);
};
assert.ok(cellPlacement(compactBefore)[1]>=232,'Expected final row initially below visible compact scroll area');
const [left,top,right,bottom]=cellPlacement(compactAfter);
assert.ok(left>=0&&right<=239&&top>=54&&bottom<232,'Last row is not fully readable after scrolling');
assert.notEqual(compactAfter.framebuffer,compactBefore.framebuffer);
demo.canonicalTableMetrics.compact={viewport:[240,240],lastCellVisibleAfterScroll:true,
  before:compactBefore.framebuffer,after:compactAfter.framebuffer};
const partialSource=layoutPrograms.desk.split('\n').filter(s=>!s.startsWith('chart =')).join('\n')+'\n';
const partial=[];
await assert.rejects(()=>renderSSE(response(partialSource,'irregular',false),f=>partial.push(f)),/without \[DONE\]/);
assert.ok(partial.length>0&&partial.every(s=>s.endsWith('END|0\n')));
const fl=layoutPrograms.desk.replace('airflow", 42','airflow", 15');
const full=await frames(fl,'character');
const [cut]=probe([['START\n',...partial,'SET70\n','CLICK\n','INTERRUPT\n','CLICK\n']]);
assert.equal(cut.state,'STATE 3 70 -1 0');
const [ready]=probe([['START\n',...partial,'SET70\n','INTERRUPT\n','RETRY\n',...full,'CLICK\n']]);
assert.equal(ready.state,'STATE 2 70 70 1');
await assert.rejects(()=>frames('root = Stack([x])\nx = UnknownWidget("No")\n','irregular'),/invalid|incomplete|Unknown/i);
const pct=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.ceil(s.length*p)-1];};
const bench={};
const rounds=50,warmup=10,oneShot=layoutPrograms.focus;
for(const mode of Object.keys(modes)){
  const parseTimes=[];
  let published=[];
  for(let i=0;i<rounds+warmup;i++){
    const t=performance.now();published=await frames(oneShot,mode);
    if(i>=warmup)parseTimes.push((performance.now()-t)*1000);
  }
  const attempts=probe(Array.from({length:rounds+warmup},()=>['START\n',...published]));
  stable(attempts);
  const final=attempts.slice(warmup).map(r=>r.timings.at(-1));
  const nativeTotal=attempts.slice(warmup).map(r=>r.timings.reduce((a,b)=>a+b,0));
  const stat=a=>({p50Us:Math.round(pct(a,.5)),p95Us:Math.round(pct(a,.95))});
  bench[mode]={samples:rounds,warmup,sourceBytes:Buffer.byteLength(oneShot),snapshots:published.length,
    nodeSSEParseToFrames:stat(parseTimes),nativeFinalSubmitAndFlush:stat(final),
    nativeAllSubmitsAndFlushes:stat(nativeTotal)};
}
assert.equal(excluded.length+projected.length+failed.length,cases.length);
const summary={
  upstreamCommit:pin,counts:{inventory,allCases:cases.length,projectedPass:projected.length,projectedFail:failed.length,
    directNativeEquivalentAmongAttemptedStaticCases:direct.length,excluded:excluded.length,
    upstreamLevel2InteractionFiles:Object.keys(catalog.files).filter(p=>p.endsWith('/interactions.json')).length},
  direct,projected,excluded,failed,demo,
  recovery:{truncated:cut.state,afterRetryAndOneClick:ready.state},
  benchmarkHost:{arch:os.arch(),platform:os.platform(),cpu:os.cpus()[0]?.model,node:process.version},
  bench
};
console.log(JSON.stringify(summary,null,2));
if(failed.length)process.exitCode=1;
assert.deepEqual(direct, [
  'entry/001-root-statement',
  'evaluation/004-duplicate-later-wins',
  'evaluation/006-member-pluck-and-null',
  'grammar/003-fence-multiple-joined',
  'grammar/006-lex-minus-and-skip',
  'streaming/005-fence-arrives-late',
], 'Pin changed or an unchanged upstream native rendering regressed');
