import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {decoder,demoProgram,layoutPrograms} from './renderer.mjs';
test('OpenUI root resolves named widgets and emits a native frame',()=>{
  const frame=decoder()(demoProgram,true);
  assert.match(frame,/LEVEL\|control\|Target airflow\|42/);
  assert.match(frame,/HISTORY\|RECENT READINGS\|17\|26/);
  assert.match(frame,/END\|1\n$/);
});
test('incremental parse keeps stable component identity and blocks Apply before END',()=>{
  const parse=decoder();
  const src=demoProgram.split('\n').slice(0,3).join('\n')+'\n';
  assert.match(parse(src),/LEVEL\|control\|Target airflow\|42/);
  assert.match(parse(src),/END\|0\n$/);
  assert.match(parse(demoProgram.replace('airflow", 42','airflow", 15'),true),/LEVEL\|control\|Target airflow\|15/);
});
test('invalid root is rejected on completion',()=>assert.throws(()=>decoder()('root = Missing()',true),/Missing Panel, Stack, or Card root/));
test('rejects panels the native display would silently drop or misrepresent',()=>{
  for(const widgets of [
    'Level("A",1), Level("B",2)', 'Apply("Now")',
    'History("No samples",[])', 'History("A",[1]), History("B",[1]), History("C",[1]), Level("D",4)'
  ]) assert.throws(()=>decoder()('root = Panel("Test", ['+widgets+'])',true));
});

test('two genuinely distinct layout documents use nested containers and custom input',()=>{
  let focus=decoder()(layoutPrograms.focus.replace('DESK FOCUS','Quiet session').replace('37, " dB"','48, " dB"'),true);
  let overview=decoder()(layoutPrograms.overview,true);
  assert.match(focus,/TEXT\|Quiet session\|2/);
  assert.match(focus,/GROUP\|Card\|row\|10/);
  assert.match(focus,/READOUT\|NOISE\|48\| dB/);
  assert.match(focus,/LEVEL\|target\|Focus timer\|42/);
  assert.match(focus,/APPLY\|Apply focus setting/);
  assert.match(overview,/GROUP\|Stack\|row\|10/);
  assert.doesNotMatch(overview,/LEVEL\||APPLY\|/);
});
test('an ordinary Stack/Card/Text/Buttons program renders no-action Button inert',()=>{
  const source='root = Stack([Card([TextContent("A"), Buttons([Button("Details")], "row")])])';
  assert.match(decoder()(source,true),/GROUP\|Card\|column.*\nTEXT\|A.*\nGROUP\|Buttons\|row.*\nINERT\|Details/);
});
test('arbitrary, malformed, or unresolved actions never arm a finished panel',()=>{
  for(const body of [
    'Level("X", 21), Button("Apply", @ToAssistant("text"))',
    'Level("X", 21), Button("Apply", Action([@ApplyLevel()]))',
    'Button("Apply", @ApplyLevel())',
    'TextContent("A"), missing',
    'Stack([4])',
    'TextContent("broken'
  ]) assert.throws(()=>decoder()('root = Stack(['+body+'])',true));
});

const shipIt=readFileSync(new URL('./examples/ship-it.oui',import.meta.url),'utf8');
test('the exact posted Renderer sample paints partial Card content before the disabled Button',()=>{
  const parse=decoder(), lines=shipIt.trimEnd().split('\n');
  assert.deepEqual(lines,['root = Card([h, s, b])','h = CardHeader("All green")',
    's = Stat("Tests", "188")','b = Button("Ship it")']);
  const early=parse(lines.slice(0,2).join('\n')+'\n');
  assert.match(early,/GROUP\|Stack\|column\|0\|\nGROUP\|Card\|column\|8\|\nTEXT\|All green\|1/);
  assert.doesNotMatch(early,/READOUT\||INERT\||APPLY\|/);
  const metric=parse(lines.slice(0,3).join('\n')+'\n');
  assert.match(metric,/READOUT\|Tests\|188\|\n/);
  assert.match(metric,/END\|0\n$/);
  assert.doesNotMatch(metric,/INERT\||APPLY\|/);
  const final=parse(shipIt,true);
  assert.match(final,/TEXT\|All green\|1\nREADOUT\|Tests\|188\|\nINERT\|Ship it\nCLOSE\nCLOSE\nEND\|1\n$/);
  assert.doesNotMatch(final,/LEVEL\||APPLY\|/);
});
test('a Card root accepts the same local Button action, not arbitrary action or readout text',()=>{
  assert.match(decoder()('root = Card([Level("Floor", 42), Button("Apply", @ApplyLevel())])',true),/APPLY\|Apply\n/);
  for(const source of [
    'root = Card([Level("Floor", 42), Button("Send", @OpenUrl("https://example.com"))])',
    'root = Card([Button("Apply", @ApplyLevel())])',
    'root = Card([Stat("Tests", "not a number")])',
    'root = Card([Stat("Tests", " 188 ")])',
    'root = Card([Stat("Tests", "1e-999")])',
    'root = Card([Stat("Tests", "1e1000")])'
  ])assert.throws(()=>decoder()(source,true));
  assert.match(decoder()('root = Card([Stat("Signed", "-0"), Stat("Number", 5.25)])',true),
    /READOUT\|Signed\|-0\|\nREADOUT\|Number\|5\.25\|/);
});
test('Form and Image remain unsupported in the published Card shape and as roots',()=>{
  for(const widget of ['Form([Text("No")])','Image("https://example.com/a.png", "No")']){
    assert.throws(()=>decoder()('root = Card([w])\nw = '+widget+'\n',true));
    assert.throws(()=>decoder()('root = '+widget+'\n',true));
  }
});

test('Divider, Badge, and Progress emit valid frames inside Card, Stack, and Panel',()=>{
  const card=decoder()([
    'root = Card([h, d, b1, b2, b3, b4, p1, p2, p3])',
    'h = CardHeader("Build status")',
    'd = Divider()',
    'b1 = Badge("Default")',
    'b2 = Badge("Ready", "success")',
    'b3 = Badge("Slow", "warning")',
    'b4 = Badge("Error", "danger")',
    'p1 = Progress("Tests", 75)',
    'p2 = Progress("Over", 150, 100)',
    'p3 = Progress("Under", -10, 50)'
  ].join('\n'),true);
  assert.match(card,/TEXT\|Build status\|1\nDIVIDER\nBADGE\|Default\|neutral\nBADGE\|Ready\|success\nBADGE\|Slow\|warning\nBADGE\|Error\|danger\nPROGRESS\|Tests\|75\|100\nPROGRESS\|Over\|100\|100\nPROGRESS\|Under\|0\|50\nCLOSE\nCLOSE\nEND\|1\n$/);

  const stack=decoder()('root = Stack([Card([Divider(), Badge("OK", "success"), Progress("Steps", 3, 5)])])',true);
  assert.match(stack,/GROUP\|Card\|column\|8\|\nDIVIDER\nBADGE\|OK\|success\nPROGRESS\|Steps\|3\|5\nCLOSE/);

  const panel=decoder()('root = Panel("Status", [Divider(), Badge("Warm", "warning"), Progress("Load", 40)])',true);
  assert.match(panel,/^BEGIN\|Status\nDIVIDER\nBADGE\|Warm\|warning\nPROGRESS\|Load\|40\|100\nEND\|1\n$/);
});

test('Divider, Badge, and Progress reject invalid arguments and unknown components still throw',()=>{
  for(const source of [
    'root = Card([Divider("extra")])',
    'root = Card([Badge("")])',
    'root = Card([Badge("   ")])',
    'root = Card([Badge("'+('a'.repeat(33))+'")])',
    'root = Card([Badge("Pipe|bad", "neutral")])',
    'root = Card([Badge("Bad tone", "info")])',
    'root = Card([Progress("", 50)])',
    'root = Card([Progress("Neg max", 50, -10)])',
    'root = Card([Progress("Zero max", 50, 0)])',
    'root = Card([Progress("NaN value", "not-a-number")])',
    'root = Card([Progress("NaN max", 50, "not-a-number")])',
    'root = Panel("P", [Badge("'+('x'.repeat(33))+'")])',
    'root = Panel("P", [Progress("Bad", 50, -5)])',
    'root = Card([UnknownWidget("nope")])'
  ]) assert.throws(()=>decoder()(source,true),`Expected throw for: ${source}`);
});

test('streaming partial frames with Divider, Badge, and Progress never crash',()=>{
  const doc=readFileSync(new URL('./examples/components.oui',import.meta.url),'utf8');
  const parse=decoder();
  for(let i=1;i<doc.length;i++){
    const out=parse(doc.slice(0,i),false);
    if(out!==null) assert.match(out,/END\|0\n$/);
  }
  const final=parse(doc,true);
  assert.match(final,/DIVIDER\n/);
  assert.match(final,/BADGE\|/);
  assert.match(final,/PROGRESS\|/);
  assert.match(final,/END\|1\n$/);

  const panelDoc='root = Panel("Stream", [d, b, p])\nd = Divider()\nb = Badge("Live", "success")\np = Progress("Sync", 64, 100)\n';
  const parsePanel=decoder();
  for(let i=1;i<panelDoc.length;i++){
    const out=parsePanel(panelDoc.slice(0,i),false);
    if(out!==null) assert.match(out,/END\|0\n$/);
  }
  assert.match(parsePanel(panelDoc,true),/DIVIDER\nBADGE\|Live\|success\nPROGRESS\|Sync\|64\|100\nEND\|1\n$/);
});
test('invalid argument errors name the component and field',()=>assert.throws(()=>decoder()('root = Card([Badge("x", "purple")])',true),/Badge field "\/tone" expects one of/));

function makeTestPngHeader(w,h,extraBytes=0){
  const buf=Buffer.alloc(33+extraBytes);
  Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(buf,0);
  buf.writeUInt32BE(13,8);
  buf.write('IHDR',12,'ascii');
  buf.writeUInt32BE(w,16);
  buf.writeUInt32BE(h,20);
  buf[24]=8;buf[25]=6;
  return 'data:image/png;base64,'+buf.toString('base64');
}

const samplePngUri='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAANklEQVR4nGOofXX8PyWYAUTIaJjDsYlbJApGlkOXH0QGEKsBXX44GTDwsTDwBgx8LFBsACUYAG84AcNwyhc7AAAAAElFTkSuQmCC';

test('Image emits valid frames in Card, Stack, and Panel with intrinsic and explicit dims',()=>{
  const card=decoder()([
    'root = Card([h, img1, img2])',
    'h = CardHeader("Icons")',
    `img1 = Image("Intrinsic", "${samplePngUri}")`,
    `img2 = Image("Scaled", "${samplePngUri}", 48, 32)`
  ].join('\n'),true);
  const b64=samplePngUri.slice('data:image/png;base64,'.length);
  assert.match(card,new RegExp(`IMAGE\\|Intrinsic\\|16\\|16\\|${b64.replace(/[+/=]/g,'\\$&')}\\nIMAGE\\|Scaled\\|48\\|32\\|${b64.replace(/[+/=]/g,'\\$&')}\\nCLOSE\\nCLOSE\\nEND\\|1\\n$`));

  const stack=decoder()(`root = Stack([Card([Image("Badge", "${samplePngUri}")])])`,true);
  assert.match(stack,/GROUP\|Card\|column\|8\|\nIMAGE\|Badge\|16\|16\|/);

  const panel=decoder()(`root = Panel("Icon panel", [Image("Badge", "${samplePngUri}", 32, 32)])`,true);
  assert.match(panel,/^BEGIN\|Icon panel\nIMAGE\|Badge\|32\|32\|/);
});

test('Image rejects non-data src, bad signature, oversize payload, bad dims, and bad alt',()=>{
  for(const badSrc of [
    'https://example.com/a.png',
    'http://example.com/a.png',
    '/etc/passwd',
    'file:///tmp/a.png',
    'data:image/jpeg;base64,AAAA'
  ]){
    assert.throws(
      ()=>decoder()(`root = Card([Image("x", "${badSrc}")])`,true),
      /Image.*src/i,
      `Expected Image/src error for ${badSrc}`
    );
  }
  const badSig='data:image/png;base64,'+Buffer.alloc(40,0x41).toString('base64');
  assert.throws(()=>decoder()(`root = Card([Image("Bad sig", "${badSig}")])`,true),/PNG signature/);

  const oversizePng=makeTestPngHeader(16,16,3000); // 3033 bytes > 3000 byte cap
  assert.throws(()=>decoder()(`root = Card([Image("Too big", "${oversizePng}")])`,true),/exceeds|3000/);

  const widePng=makeTestPngHeader(241,16);
  assert.throws(()=>decoder()(`root = Card([Image("Too wide", "${widePng}")])`,true),/240x240/);
  const tallPng=makeTestPngHeader(16,241);
  assert.throws(()=>decoder()(`root = Card([Image("Too tall", "${tallPng}")])`,true),/240x240/);

  assert.throws(()=>decoder()(`root = Card([Image("Bad w", "${samplePngUri}", 241, 16)])`,true),/1 and 240/);
  assert.throws(()=>decoder()(`root = Card([Image("Zero h", "${samplePngUri}", 16, 0)])`,true),/1 and 240/);
  assert.throws(()=>decoder()(`root = Card([Image("Float w", "${samplePngUri}", 16.5, 16)])`,true),/integers/);

  assert.throws(()=>decoder()(`root = Card([Image("", "${samplePngUri}")])`,true),/alt/);
  assert.throws(()=>decoder()(`root = Card([Image("${'a'.repeat(65)}", "${samplePngUri}")])`,true),/alt/);
  assert.throws(()=>decoder()(`root = Card([Image("Bad|alt", "${samplePngUri}")])`,true),/alt/);

  // Multiple valid images exceeding the 8192-byte global frame limit must throw.
  const bigPng=makeTestPngHeader(16,16,2800); // 2833 bytes -> ~3780 b64 bytes
  assert.throws(()=>decoder()([
    'root = Card([a, b, c])',
    `a = Image("A", "${bigPng}")`,
    `b = Image("B", "${bigPng}")`,
    `c = Image("C", "${bigPng}")`
  ].join('\n'),true),/8192/);
});

test('streaming partial Image lines never render partial data or crash',()=>{
  const doc=readFileSync(new URL('./examples/image.oui',import.meta.url),'utf8');
  const imgLineEnd=doc.indexOf('\n',doc.indexOf('img = Image('));
  const parse=decoder();
  let sawImageBeforeComplete=false;
  let sawImageAfterComplete=false;
  for(let i=1;i<doc.length;i++){
    const out=parse(doc.slice(0,i),false);
    if(out!==null){
      assert.match(out,/END\|0\n$/);
      if(out.includes('IMAGE|')){
        if(i<imgLineEnd)sawImageBeforeComplete=true;
        else sawImageAfterComplete=true;
      }
    }
  }
  assert.equal(sawImageBeforeComplete,false,'Partial Image line must not emit IMAGE record');
  assert.equal(sawImageAfterComplete,true,'Complete Image line should appear during streaming');
  const final=parse(doc,true);
  assert.match(final,/IMAGE\|Status badge\|64\|64\|/);
  assert.match(final,/END\|1\n$/);

  const panelDoc=`root = Panel("Img", [i])\ni = Image("Badge", "${samplePngUri}", 32, 32)\n`;
  const parsePanel=decoder();
  for(let i=1;i<panelDoc.length;i++){
    const out=parsePanel(panelDoc.slice(0,i),false);
    if(out!==null)assert.match(out,/END\|0\n$/);
  }
  assert.match(parsePanel(panelDoc,true),/IMAGE\|Badge\|32\|32\|/);
});


test('fixture and React tags, callout, and source code produce bounded read-only records', () => {
  const source = [
    'fixture = Tag("new", "green")',
    'react = Tag("Shipping", null, "lg", "info")',
    'tags = TagBlock(["one", "two", "three"], "sm")',
    'notice = Callout("warning", "Before you deploy", "Check the build")',
    'code = CodeBlock("sh", "x | y\\n\\n  echo done")',
  ].join('\n');
  const records = [
    'TAG|new|md|success',
    'TAG|Shipping|lg|info',
    'TAGS|sm|one|two|three',
    'CALLOUT|Before you deploy|warning|Check the build',
    'CODE|sh|78207c2079||20206563686f20646f6e65',
  ];
  for (const root of [
    'Stack([fixture, react, tags, notice, code])',
    'Card([fixture, react, tags, notice, code])',
    'Panel("Build", [fixture, react, tags, notice, code])',
  ]) {
    const program = 'root = '+root+'\n'+source;
    const parser = decoder();
    const stream = [];
    for (let n=1;n<=program.length;n++) {
      const frame=parser(program.slice(0,n),false);
      if(frame)stream.push(frame);
    }
    const expected=decoder()(program,true);
    assert.equal(parser(program,true),expected);
    assert.ok(stream.some(frame=>frame.includes(records[0])&&!frame.includes('CODE|')));
    assert.doesNotMatch(expected,/^APPLY\|/m);
    for(const record of records)assert.ok(expected.includes(record+'\n'),record);
  }
});

test('read-only additions reject unsupported styles, dynamic visibility, and excess input', () => {
  const cases = [
    ['Tag("ok", "purple")', /Tag color/],
    ['Tag("ok", "red", "lg")', /Tag color/],
    ['Tag("ok", null, "xl")', /Tag/],
    ['Tag("bad|text")', /Tag text/],
    ['TagBlock([])', /TagBlock tags/],
    ['TagBlock(["one","two","three","four","five","six"])', /TagBlock tags/],
    ['TagBlock(["'+ 'x'.repeat(33)+'"])', /TagBlock tags\[0\]/],
    ['Callout("warning", "Watch", "Observe", true)', /Callout visible/],
    ['Callout("purple", "Watch", "Observe")', /Callout/],
    ['Callout("error", "Watch", "bad|value")', /Callout description/],
    ['CodeBlock("sh", "   ")', /CodeBlock codeString/],
    ['CodeBlock("sh", "'+ 'x'.repeat(49)+'")', /CodeBlock codeString/],
    ['CodeBlock("sh", "a\\nb\\nc\\nd\\ne\\nf")', /CodeBlock codeString/],
    ['CodeBlock("sh", "a\\tb")', /CodeBlock codeString/],
  ];
  for(const [widget,expected] of cases){
    for(const root of ['Stack([w])','Panel("Static", [w])']){
      assert.throws(()=>decoder()('root = '+root+'\nw = '+widget,true),expected,widget);
    }
  }
  const max=decoder()('root = Stack([CodeBlock("'+ 'x'.repeat(20)+'", "'+
    Array.from({length:5},()=> 'x'.repeat(48)).join('\\n')+'")])',true);
  assert.equal(max.split('\n').find(s=>s.startsWith('CODE|')).length,510);
});
