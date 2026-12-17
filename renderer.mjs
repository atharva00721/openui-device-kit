import { createLibrary, createStreamingParser, defineComponent, defineAction, action, dataSources, evaluate, parseExpression, tokenize } from '@openuidev/lang-core';
import { z } from 'zod';

const widget = (name, description, props) =>
  defineComponent({name, description, props:z.object(props), component:null});
const readout = widget('Readout','A large numerical readout with a unit',{label:z.string(),value:z.number(),unit:z.string()});
const spark = widget('History','Recent percentage values for a bar chart',{label:z.string(),values:z.array(z.number())});
const slider = widget('Level','A local interactive percentage control',{label:z.string(),initial:z.number()});
const button = widget('Apply','Commit the selected level locally',{label:z.string()});
const divider = widget('Divider','A horizontal divider line',{});
const badge = widget('Badge','A small read-only status pill badge',{
  label:z.string(),
  tone:z.enum(['neutral','success','warning','danger']).optional()
});
const progress = widget('Progress','A read-only labeled progress bar',{
  label:z.string(),
  value:z.number(),
  max:z.number().optional()
});
const image = widget('Image','A bounded inline PNG image (data:image/png;base64,... only)',{
  alt:z.string(),
  src:z.string(),
  width:z.number().optional(),
  height:z.number().optional()
});
// Canonical v1 fixture Tag(text, color?) and React Tag(text, icon?, size?, variant?).
// React icons are out of scope; pass null to specify the subsequent fields.
const tagSize=z.enum(['sm','md','lg']).nullish();
const tag=widget('Tag','A bounded read-only tag (no icon)',{
  text:z.string(),iconOrColor:z.string().nullish(),size:tagSize,
  variant:z.enum(['neutral','info','success','warning','danger']).nullish()
});
const tagBlock=widget('TagBlock','A short row of read-only tag labels',{
  tags:z.array(z.string()),size:tagSize
});
const callout=widget('Callout','A static, plain-text feedback banner',{
  variant:z.enum(['info','warning','error','success','neutral']),
  title:z.string(),description:z.string(),visible:z.boolean().nullish()
});
const codeBlock=widget('CodeBlock','Bounded plain monospace source (no syntax highlighting)',{
  language:z.string(),codeString:z.string()
});
export const library = createLibrary({id:'spectre-lvgl',root:'Panel',components:[
  widget('Panel','An LVGL panel made of a short vertical list of native widgets',{
    title:z.string(), widgets:z.array(z.union([readout.ref,spark.ref,slider.ref,button.ref,divider.ref,badge.ref,progress.ref,image.ref,tag.ref,tagBlock.ref,callout.ref,codeBlock.ref]))
  }),readout,spark,slider,button,divider,badge,progress,image,tag,tagBlock,callout,codeBlock
]});
export const demoProgram = [
  'root = Panel("WORKBENCH AIR", [metric, control, chart, action])',
  'metric = Readout("AIRFLOW", 42, "%")',
  'control = Level("Target airflow", 42)',
  'action = Apply("Apply to simulator")',
  'chart = History("RECENT READINGS", [17, 26, 32, 28, 48, 56, 45, 67, 63, 78])',
].join('\n');
// Bounded subset of the default-library positional signatures. Recursive
// children resolve through the official parser and are validated below.
const children=z.array(z.any());
const direction=z.enum(['row','column','col']).optional();
const gap=z.enum(['none','xs','s','m','l','xl']).optional();
const stackProps={children,direction,gap,title:z.string().optional()};
const stack=widget('Stack','Lay out children in a row or column',stackProps);
// Card(children, variant, direction, gap) is the existing library signature.
// The official v1 fixture library also defines a static Card(title, children).
// Accept the two positional shapes here; compose validates their pairings.
const card=widget('Card','A grouped section or a read-only titled fixture card',{
  children:z.union([children,z.string()]),
  variant:z.union([z.string(),children]).nullish(),direction,gap
});
const fixtureText=widget('Text','Read-only fixture text with a body or heading variant',{
  text:z.string(),variant:z.enum(['body','heading']).optional()
});
const listBlock=widget('ListBlock','Read-only numbered ListItem widgets',{
  items:children,variant:z.enum(['number','image']).optional(),size:z.enum(['default','small']).optional()
});
const listItem=widget('ListItem','Read-only numbered item; images and actions are not supported',{
  title:z.string(),subtitle:z.string().optional(),
  image:z.object({src:z.string(),alt:z.string()}).optional(),
  actionLabel:z.string().optional(),action:action().optional()
});
// Canonical v1 fixture shapes. Read-only table rows use only native groups and
// text labels, so values stay paired with headers on narrower displays.
const table=widget('Table','A bounded, static table of labeled scalar cells',{columns:children});
const column=widget('Col','A column of read-only cell data',{label:z.string(),data:children.optional()});
const metric=widget('Metric','A read-only labeled number',{label:z.string(),value:z.number()});
const stat=widget('Stat','A read-only labeled number; also accepts decimal text',{
  label:z.string(),value:z.union([z.number(),z.string()])
});
const cardHeader=widget('CardHeader','A native heading in a card',{title:z.string()});
const text=widget('TextContent','A text label or heading',{text:z.string(),size:z.string().nullish()});
const buttons=widget('Buttons','A group of buttons',{buttons:children,direction});
const compatButton=widget('Button','Button with an optional local simulator action',{
  label:z.string(),action:action().optional(),variant:z.string().nullish(),type:z.string().nullish(),size:z.string().nullish()
});
const applyLevel=defineAction({name:'ApplyLevel',description:'Commit the current simulator level only',params:z.object({})});
export const stackLibrary=createLibrary({
  id:'spectre-lvgl-stack',root:'Stack',components:[stack,card,cardHeader,text,fixtureText,listBlock,listItem,table,column,metric,stat,divider,badge,progress,image,tag,tagBlock,callout,codeBlock,buttons,compatButton,readout,spark,slider,button],
  actions:[applyLevel]
});

export const layoutPrograms=Object.freeze({
  desk:demoProgram,
  focus:[
    'root = Stack([title, summary, controls, actions], "column", "s")',
    'title = TextContent("DESK FOCUS", "large-heavy")',
    'summary = Card([headline, note], null, "row", "m")',
    'headline = Readout("NOISE", 37, " dB")',
    'note = TextContent("A quiet workspace", "small")',
    'controls = Card([target, history], null, "column", "s")',
    'target = Level("Focus timer", 42)',
    'actions = Buttons([apply], "row")',
    'apply = Button("Apply focus setting", @ApplyLevel(), "primary")',
    'history = History("RECENT NOISE", [12, 90, 28, 64, 34, 49])'
  ].join('\n'),
  overview:[
    'root = Stack([title, columns, note], "column", "m")',
    'title = TextContent("DESK OVERVIEW", "large-heavy")',
    'columns = Stack([left, right], "row", "m")',
    'left = Card([header, samples], null, "column", "s")',
    'header = TextContent("AIR QUALITY", "small-heavy")',
    'right = Card([TextContent("LIGHT", "small-heavy"), lux, uptime], null, "column", "s")',
    'lux = Readout("AMBIENT", 260, " lx")',
    'uptime = Readout("SESSION", 54, " min")',
    'samples = History("RECENT AIRFLOW", [22, 38, 56, 44, 35, 50, 78, 69])',
    'note = TextContent("Local demo readings")'
  ].join('\n')
});

const safe = value=>String(value??'').replace(/[^ -~]/g,' ').replaceAll('|',' ').slice(0,64);
const percent = n=>Number.isFinite(n)?Math.max(0,Math.min(100,Math.round(n))):0;

const badgeTones = new Set(['neutral','success','warning','danger']);
const minNormal = 2.2250738585072014e-308;
const maxFrameBytes = 8192;
const maxImagePngBytes = 3000;
const maxImageBase64Bytes = 4000;
const maxImageDim = 240;
const pngDataUriPrefix = 'data:image/png;base64,';
const pngSignature = [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a];
const b64Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const b64Lookup = new Int8Array(128).fill(-1);
for(let i=0;i<b64Alphabet.length;i++)b64Lookup[b64Alphabet.charCodeAt(i)]=i;
function decodeStrictBase64(b64){
  if(typeof b64!=='string'||!b64.length||b64.length>maxImageBase64Bytes||b64.length%4!==0)
    return null;
  let pad=0;
  if(b64.endsWith('=='))pad=2;
  else if(b64.endsWith('='))pad=1;
  const outLen=(b64.length/4)*3-pad;
  if(outLen<=0||outLen>maxImagePngBytes)return null;
  const out=new Uint8Array(outLen);
  let oi=0;
  for(let i=0;i<b64.length;i+=4){
    const last=i+4===b64.length;
    const c0=b64.charCodeAt(i),c1=b64.charCodeAt(i+1),c2=b64.charCodeAt(i+2),c3=b64.charCodeAt(i+3);
    if(c0>127||c1>127||c2>127||c3>127)return null;
    const v0=b64Lookup[c0],v1=b64Lookup[c1];
    const v2=last&&pad===2?0:b64Lookup[c2];
    const v3=last&&pad>=1?0:b64Lookup[c3];
    if(v0<0||v1<0||v2<0||v3<0)return null;
    if(!last&&(c2===61||c3===61))return null;
    if(last&&pad===2&&(c2!==61||c3!==61||(v1&0x0f)!==0))return null;
    if(last&&pad===1&&(c3!==61||(v2&0x03)!==0))return null;
    const n=(v0<<18)|(v1<<12)|(v2<<6)|v3;
    out[oi++]=(n>>16)&0xff;
    if(oi<outLen)out[oi++]=(n>>8)&0xff;
    if(oi<outLen)out[oi++]=n&0xff;
  }
  return out;
}
function parseImageSpec(v){
  if(typeof v.alt!=='string'||v.alt.length>64||!v.alt.trim()||safe(v.alt)!==v.alt)
    throw Error('Image alt must be 1 to 64 bytes of printable ASCII without pipe separators');
  if(typeof v.src!=='string'||!v.src.startsWith(pngDataUriPrefix))
    throw Error('Image src must be an inline data:image/png;base64,... URI');
  const b64=v.src.slice(pngDataUriPrefix.length);
  if(!b64.length)throw Error('Image src base64 payload is empty');
  if(b64.length>maxImageBase64Bytes)
    throw Error(`Image src base64 payload exceeds ${maxImageBase64Bytes} bytes`);
  const bytes=decodeStrictBase64(b64);
  if(!bytes)throw Error('Image src must contain valid base64 PNG data within 3000 decoded bytes');
  if(bytes.length<33)throw Error('Image src PNG data is truncated');
  for(let i=0;i<8;i++)if(bytes[i]!==pngSignature[i])
    throw Error('Image src must contain a valid PNG signature');
  const ihdrLen=((bytes[8]<<24)|(bytes[9]<<16)|(bytes[10]<<8)|bytes[11])>>>0;
  if(ihdrLen!==13||bytes[12]!==0x49||bytes[13]!==0x48||bytes[14]!==0x44||bytes[15]!==0x52)
    throw Error('Image src PNG is missing a valid IHDR chunk');
  const intrinsicW=((bytes[16]<<24)|(bytes[17]<<16)|(bytes[18]<<8)|bytes[19])>>>0;
  const intrinsicH=((bytes[20]<<24)|(bytes[21]<<16)|(bytes[22]<<8)|bytes[23])>>>0;
  if(intrinsicW<1||intrinsicW>maxImageDim||intrinsicH<1||intrinsicH>maxImageDim)
    throw Error(`Image PNG dimensions must be between 1x1 and ${maxImageDim}x${maxImageDim}`);
  const width=v.width==null?intrinsicW:v.width;
  const height=v.height==null?intrinsicH:v.height;
  if(!Number.isInteger(width)||width<1||width>maxImageDim||!Number.isInteger(height)||height<1||height>maxImageDim)
    throw Error(`Image width and height must be integers between 1 and ${maxImageDim}`);
  return {record:'IMAGE|'+v.alt+'|'+width+'|'+height+'|'+b64,width,height};
}
function formatImage(v){return parseImageSpec(v).record;}
const checkStaticText = (value, field, limit=64) => {
  if(typeof value!=='string'||value.length>limit||!value.trim()||safe(value)!==value)
    throw Error(`${field} must be 1 to ${limit} bytes of printable ASCII without pipe separators`);
  return value;
};
const nativeNumber = value => Number.isFinite(value)&&(value===0||Math.abs(value)>=minNormal);
function checkReadout(v){
  if(!nativeNumber(v.value))
    throw Error('Readout value must be zero or a finite number with absolute value at least 2.2250738585072014e-308');
}
function formatBadge(v){
  const label=checkStaticText(v.label,'Badge label',32);
  const tone=v.tone==null?'neutral':v.tone;
  if(typeof tone!=='string'||!badgeTones.has(tone))
    throw Error('Badge tone must be neutral, success, warning, or danger');
  return 'BADGE|'+label+'|'+tone;
}
function formatProgress(v){
  const label=checkStaticText(v.label,'Progress label');
  const maxVal=v.max==null?100:v.max;
  if(typeof v.value!=='number'||!Number.isFinite(v.value))
    throw Error('Progress value must be a finite number');
  if(typeof maxVal!=='number'||!Number.isFinite(maxVal)||maxVal<minNormal)
    throw Error('Progress max must be a positive finite number');
  let clamped=Math.max(0,Math.min(maxVal,v.value));
  if(clamped<minNormal)clamped=0;
  return 'PROGRESS|'+label+'|'+String(clamped)+'|'+String(maxVal);
}

const fixtureTagColors=Object.freeze({gray:'neutral',green:'success',red:'danger'});
const tagVariants=new Set(['neutral','info','success','warning','danger']);
const staticTagSizes=new Set(['sm','md','lg']);
const calloutVariants=new Set(['info','warning','error','success','neutral']);
function staticField(component,field,value,limit){
  if(typeof value!=='string'||value.length>limit||!value.trim()||!/^[ -~]+$/.test(value)||value.includes('|'))
    throw Error(`${component} ${field} must be 1 to ${limit} bytes of printable ASCII without pipe separators`);
  return value;
}
function staticTagSize(component,v){
  const size=v??'md';
  if(!staticTagSizes.has(size))throw Error(`${component} size must be sm, md, or lg`);
  return size;
}
function formatTag(v){
  const text=staticField('Tag','text',v.text,32);
  let variant=v.variant??'neutral';
  if(v.iconOrColor!=null){
    if(!Object.hasOwn(fixtureTagColors,v.iconOrColor)||v.size!=null||v.variant!=null)
      throw Error('Tag color must be gray, green, or red in the fixture signature; React Tag icons are not supported');
    variant=fixtureTagColors[v.iconOrColor];
  }
  if(!tagVariants.has(variant))throw Error('Tag variant must be neutral, info, success, warning, or danger');
  return 'TAG|'+text+'|'+staticTagSize('Tag',v.size)+'|'+variant;
}
function formatTagBlock(v){
  if(!Array.isArray(v.tags)||v.tags.length<1||v.tags.length>5)
    throw Error('TagBlock tags must contain 1 to 5 labels');
  return ['TAGS',staticTagSize('TagBlock',v.size),...v.tags.map((name,i)=>
    staticField('TagBlock','tags['+i+']',name,32))].join('|');
}
function formatCallout(v){
  if(!calloutVariants.has(v.variant))throw Error('Callout variant must be info, warning, error, success, or neutral');
  if(v.visible!=null)throw Error('Callout visible is unsupported; only a static Callout is rendered');
  const title=staticField('Callout','title',v.title,48);
  return 'CALLOUT|'+title+'|'+v.variant+'|'+staticField('Callout','description',v.description,64);
}
function parseCodeBlock(v){
  const language=staticField('CodeBlock','language',v.language,20);
  if(typeof v.codeString!=='string'||!v.codeString.trim())
    throw Error('CodeBlock codeString needs at least one non-blank source line');
  const lines=v.codeString.split('\n');
  if(lines.length>5||lines.some(line=>line.length>48||!/^[ -~]*$/.test(line)))
    throw Error('CodeBlock codeString must contain 1 to 5 printable ASCII lines of up to 48 bytes each');
  // Hex keeps pipes, spaces and backslashes lossless without changing the V1
  // newline- and pipe-delimited record syntax.
  const fields=lines.map(line=>Array.from(line,c=>c.charCodeAt(0).toString(16)).join(''));
  return {record:['CODE',language,...fields].join('|'),height:42+18*lines.length};
}
const staticFormatters={Tag:formatTag,TagBlock:formatTagBlock,Callout:formatCallout,CodeBlock:v=>parseCodeBlock(v).record};

// Row footprints include spacing in panel.cpp. Reject unsupported final
// layouts instead of arming a panel whose controls were silently omitted.
const rowHeight={Readout:57,History:82,Level:68,Apply:41,Divider:12,Badge:30,Progress:48,Image:0,Tag:34,TagBlock:34,Callout:76,CodeBlock:0};
function validateLayout(title,nodes){
  if(!safe(title).trim())throw Error('Panel title must not be empty after conversion to printable ASCII');
  if(!nodes.length)throw Error('Panel widgets must contain at least one visible component');
  let levels=0,buttons=0,height=77;
  for(const n of nodes){
    if(n?.type!=='element'||n.partial||n.hasDynamicProps||!Object.hasOwn(rowHeight,n.typeName))
      throw Error(`Panel widgets support only complete, static components${n?.typeName?'; check '+n.typeName:''}`);
    if(n.typeName==='Badge')formatBadge(n.props);
    else if(n.typeName==='Progress')formatProgress(n.props);
    else if(n.typeName==='Image')height+=parseImageSpec(n.props).height+8;
    else if(n.typeName==='CodeBlock')height+=parseCodeBlock(n.props).height;
    else if(Object.hasOwn(staticFormatters,n.typeName))staticFormatters[n.typeName](n.props);
    else if(n.typeName!=='Divider'&&!safe(n.props.label).trim())throw Error(`${n.typeName} label must not be empty after conversion to printable ASCII`);
    if(n.typeName==='Readout')checkReadout(n.props);
    if(n.typeName==='Level')levels++;
    if(n.typeName==='Apply')buttons++;
    if(n.typeName==='History'&&(!n.props.values?.length||n.props.values.length>18))
      throw Error('History values must contain 1 to 18 samples');
    height+=rowHeight[n.typeName];
  }
  if(levels>1||buttons>1||buttons>levels)throw Error('Panel widgets allow at most one Level and one Apply; Apply requires Level');
  if(height>360)throw Error('Panel widgets exceed the 480x360 display; reduce the number or height of widgets');
}
const groupGap={none:0,xs:4,s:6,m:10,l:14,xl:18};
const sizeMap={default:0,small:0,'small-heavy':0,medium:0,'medium-heavy':1,large:1,'large-heavy':2};
const cardVariants={default:'default',outline:'outline',ghost:'ghost',card:'default',sunk:'outline',clear:'ghost'};
const buttonVariants=new Set(['primary','secondary','tertiary','outline','ghost']);
const tableOps=new Set(['+','-','*','/','%']);
const safeTableKey=key=>typeof key==='string'&&key.length<=64&&key!=='prototype'&&!Object.hasOwn(Object.prototype,key);
const rejectTableLookup=()=>{throw Error('Table cell attempted a runtime lookup');};
const tableEvalCtx=Object.freeze({getState:rejectTableLookup,resolveRef:rejectTableLookup});
// Read and parse the original prop expression from the official parser's
// provenance. Never treat a materialized user object as an internal AST.
function tableConstants(expr,formulas,budget){
  function parse(text){return parseExpression(tokenize(text));}
  const visiting=new Set();
  function checked(node,depth=0){
    if(!node||++budget.nodes>192||depth>8)
      throw Error('Table cell expression exceeds the supported static subset');
    const child=next=>checked(next,depth+1);
    switch(node.k){
      case 'Null': return node;
      case 'Num': if(Number.isFinite(node.v))return node;break;
      case 'Bool': if(typeof node.v==='boolean')return node;break;
      case 'Str': if(typeof node.v==='string'&&node.v.length<=64)return node;break;
      case 'Ref': {
        if(visiting.has(node.n)||!Object.hasOwn(formulas,node.n))break;
        visiting.add(node.n);
        const target=child(parse(formulas[node.n]));
        visiting.delete(node.n);
        return target;
      }
      case 'Arr':
        if(node.els.length>12)break;
        return {...node,els:node.els.map(child)};
      case 'Obj':
        if(node.entries.length>12||!node.entries.every(([key])=>safeTableKey(key)))break;
        return {...node,entries:node.entries.map(([key,v])=>[key,child(v)])};
      case 'UnaryOp':
        if(node.op!=='-')break;
        return {...node,operand:child(node.operand)};
      case 'BinOp':
        if(!tableOps.has(node.op))break;
        return {...node,left:child(node.left),right:child(node.right)};
      case 'Member':
        if(!safeTableKey(node.field))break;
        return {...node,obj:child(node.obj)};
      case 'Index': {
        const index=child(node.index);
        if(!['Num','Str','Null'].includes(index.k)||(index.k==='Str'&&!safeTableKey(index.v)))break;
        return {...node,obj:child(node.obj),index};
      }
    }
    throw Error('Table cells accept static literals, arithmetic, or literal property access only');
  }
  // Validate all expression nodes before evaluating. No function, binding,
  // action, runtime reference, prototype key or callback can execute here.
  return evaluate(checked(parse(expr)),tableEvalCtx);
}
const modelAction=n=>n?.k==='Comp'&&n.name==='ApplyLevel'&&n.fn===true&&n.args?.length===0;

function compose(root,done,readSources){
  let provenance;
  let count=0,levels=0,applies=0,leaves=0;
  const records=[];
  const require=(test,message)=>{if(!test)throw Error(message);};
  const countNode=(depth)=>require(depth<=5&&++count<=30,'Layout children exceed 5 nested levels or 30 widgets');
  function walk(n,depth,buttonsOnly=false,readOnly=false){
    if(n?.type!=='element'||n.partial){
      if(done)throw Error('Unsupported or incomplete LVGL component');
      return;
    }
    countNode(depth);
    const v=n.props;
    if(buttonsOnly)require(['Apply','Button'].includes(n.typeName),'Buttons may only contain buttons');
    switch(n.typeName){
      case 'Table': {
        // The streaming parser may temporarily omit unresolved columns.
        // Publish the entire table in the validated final frame only.
        if(!done)return;
        require(Array.isArray(v.columns)&&v.columns.length>0&&v.columns.length<=3,'Table columns must contain 1 to 3 Col widgets');
        require(v.columns.every(c=>c?.type==='element'&&!c.partial),'Expected complete Col widgets');
        const expressionBudget={nodes:0};
        provenance??=readSources();
        const columnIds=provenance?.components[n.componentId]?.props.columns?.components;
        require(Array.isArray(columnIds)&&columnIds.length===v.columns.length,
          'Table needs real Col components, not data objects');
        const columns=v.columns.map((c,index)=>{
          require(c.typeName==='Col'&&columnIds[index]===c.componentId,'Use only Col widgets in a table');
          const columnSource=provenance.components[c.componentId]?.props;
          require(columnSource?.label,'Missing Col source');
          const label=checkStaticText(c.props.label,'Col label',24);
          const data=columnSource.data?tableConstants(columnSource.data.expr,provenance.formulas,expressionBudget):[];
          require(Array.isArray(data)&&data.length<=6,'Col data accepts at most 6 cells');
          const cells=Array.from(data,value=>{
            if(value===null)return '[null]';
            if(typeof value==='boolean')return String(value);
            if(typeof value==='number'){
              require(Number.isFinite(value),'Col data numbers must be finite');
              return Object.is(value,-0)?'-0':String(value);
            }
            require(typeof value==='string','Col data cells must be strings, finite numbers, booleans, or null');
            require(safe(value)===value,'Col data strings must be at most 64 bytes of printable ASCII without pipe separators');
            return JSON.stringify(value);
          });
          return {label,cells};
        });
        require(new Set(columns.map(c=>c.label.trim().toLowerCase())).size===columns.length,'Table column labels must be unique');
        records.push('GROUP|Stack|column|6|');
        const rowCount=Math.max(...columns.map(c=>c.cells.length));
        if(!rowCount){
          for(const c of columns){
            countNode(depth+1);
            records.push('TEXT|'+c.label+'|1');
            leaves++;
          }
          countNode(depth+1);
          records.push('TEXT|No rows|0');
          leaves++;
        }
        for(let index=0;index<rowCount;index++){
          countNode(depth+1);
          records.push('GROUP|Card|column|4|outline');
          countNode(depth+2);
          records.push('TEXT|Row '+(index+1)+'|1');
          leaves++;
          for(const c of columns){
            countNode(depth+2);
            const text=checkStaticText(c.label+': '+(c.cells[index]??'[not supplied]'),'Col label plus displayed cell');
            records.push('TEXT|'+text+'|0');
            leaves++;
          }
          records.push('CLOSE');
        }
        records.push('CLOSE');
        return;
      }
      case 'Col': throw Error('A Col must be inside Table');
      case 'Metric': case 'Stat': {
        require(!n.hasDynamicProps,`${n.typeName} value does not support reactive bindings`);
        let value=v.value;
        if(typeof value==='string'){
          require(value.length<=32&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value),
            'Stat value needs a finite number or decimal text of at most 32 bytes');
          const nonzero=/[1-9]/.test(value.split(/[eE]/,1)[0]);
          value=Number(value);
          require(value!==0||!nonzero,'Stat value underflows the native readout');
        }
        // The host's decimal parser rejects subnormal numbers. Reject here
        // rather than producing wire that the embedded renderer can't load.
        require(nativeNumber(value),
          `${n.typeName} value must be zero or a finite number with absolute value at least 2.2250738585072014e-308`);
        records.push('READOUT|'+checkStaticText(v.label,n.typeName+' label')+'|'+(Object.is(value,-0)?'-0':String(value))+'|');
        break;
      }
      case 'ListBlock': {
        require(!n.hasDynamicProps,'ListBlock items do not support reactive bindings');
        require(!v.variant||v.variant==='number','ListBlock variant supports only numbered, read-only lists (number)');
        require(Array.isArray(v.items)&&v.items.length<=6,'ListBlock items must contain 1 to 6 ListItem widgets');
        if(done)require(v.items.length>0,'ListBlock items must contain 1 to 6 ListItem widgets');
        records.push('GROUP|Stack|column|'+(v.size==='small'?4:6)+'|');
        let idx=0;
        for(const item of v.items){
          if(item?.type!=='element'||item.partial){
            if(done)throw Error('Expected a valid ListItem');
            continue;
          }
          require(item.typeName==='ListItem'&&!item.hasDynamicProps,'Use only static ListItem widgets in a list');
          const p=item.props;
          require(p.image==null&&p.actionLabel==null&&p.action==null,'ListItem image, actionLabel, and action are not supported');
          const prefix=String(++idx)+'. ';
          countNode(depth+1);
          records.push('GROUP|Card|column|4|ghost');
          countNode(depth+2);
          records.push('TEXT|'+prefix+checkStaticText(p.title,'ListItem title',64-prefix.length)+'|1');
          leaves++;
          if(p.subtitle!=null){
            countNode(depth+2);
            records.push('TEXT|'+checkStaticText(p.subtitle,'ListItem subtitle')+'|0');
            leaves++;
          }
          records.push('CLOSE');
        }
        records.push('CLOSE');
        return;
      }
      case 'ListItem': throw Error('A ListItem must be inside ListBlock');
      case 'Stack': case 'Card': case 'Buttons': {
        if(n.typeName==='Card'&&typeof v.children==='string'){
          require(!n.hasDynamicProps,'Reactive cards are not supported');
          require(Array.isArray(v.variant)&&v.direction==null&&v.gap==null,
            'Titled Card expects title and children only (no direction or gap)');
          if(done)require(v.variant.length>0,'Card children must contain at least one widget');
          records.push('GROUP|Card|column|8|outline');
          countNode(depth+1);
          records.push('TEXT|'+checkStaticText(v.children,'Card title')+'|1');
          leaves++;
          for(const child of v.variant)walk(child,depth+1,false,true);
          records.push('CLOSE');
          return;
        }
        if(n.typeName==='Stack'&&depth>0)require(v.title==null,'Only the root Stack can have a display title');
        const children=n.typeName==='Buttons'?v.buttons:v.children;
        require(Array.isArray(children),`${n.typeName} ${n.typeName==='Buttons'?'buttons':'children'} must be an array of widgets`);
        if(done)require(children.length>0,`${n.typeName} ${n.typeName==='Buttons'?'buttons':'children'} must contain at least one widget`);
        const variant=n.typeName==='Card'&&v.variant!=null?v.variant:'';
        require(variant===''||(typeof variant==='string'&&Object.hasOwn(cardVariants,variant)),'Card variant must be default, outline, ghost, card, sunk, or clear');
        records.push('GROUP|'+n.typeName+'|'+(v.direction==='row'?'row':'column')+'|'+(groupGap[v.gap]??8)+'|'+(cardVariants[variant]??''));
        for(const c of children)walk(c,depth+1,n.typeName==='Buttons',readOnly);
        records.push('CLOSE');
        return;
      }
      case 'Button': {
        if(v.variant!=null)require(buttonVariants.has(v.variant),'Button variant must be primary, secondary, tertiary, outline, or ghost');
        require(!v.type||v.type==='button','Button type must be button; other types are not supported');
        require(!v.size||['s','m','l','sm','md','lg'].includes(v.size),'Button size must be s, m, l, sm, md, or lg');
        require(!v.action||(!readOnly&&modelAction(v.action)),'Button action supports only local @ApplyLevel() in interactive panels');
        require(safe(v.label).trim(),'Button label must not be empty after conversion to printable ASCII');
        if(v.action){applies++;records.push('APPLY|'+safe(v.label));}
        else records.push('INERT|'+safe(v.label));
        break;
      }
      default: {
        require(!n.hasDynamicProps,`${n.typeName} fields do not support reactive bindings`);
        switch(n.typeName){
          case 'CardHeader':
            records.push('TEXT|'+checkStaticText(v.title,'CardHeader title')+'|1');
            break;
          case 'Divider':
            records.push('DIVIDER');
            break;
          case 'Badge':
            records.push(formatBadge(v));
            break;
          case 'Progress':
            records.push(formatProgress(v));
            break;
          case 'Image':
            if(!done){
              try{records.push(formatImage(v));}catch{return;}
            }else records.push(formatImage(v));
            break;
          case 'Tag': case 'TagBlock': case 'Callout': case 'CodeBlock':
            records.push(staticFormatters[n.typeName](v));
            break;
          case 'Text':
            records.push('TEXT|'+checkStaticText(v.text,'Text text')+'|'+(v.variant==='heading'?1:0));
            break;
          case 'TextContent':
            require(safe(v.text).trim(),'TextContent text must not be empty after conversion to printable ASCII');
            require(!v.size||Object.hasOwn(sizeMap,v.size),'TextContent size must be default, small, small-heavy, medium, medium-heavy, large, or large-heavy');
            records.push('TEXT|'+safe(v.text)+'|'+(sizeMap[v.size]??0));
            break;
          case 'Readout': case 'History': case 'Level': case 'Apply':
            require(safe(v.label).trim(),`${n.typeName} label must not be empty after conversion to printable ASCII`);
            require(!readOnly||!(n.typeName==='Level'||n.typeName==='Apply'),'Titled Cards are read-only');
            if(n.typeName==='History')require(v.values?.length>0&&v.values.length<=18,'History values must contain 1 to 18 samples');
            if(n.typeName==='Level')levels++;
            if(n.typeName==='Apply')applies++;
            if(n.typeName==='Readout'&&done)checkReadout(v);
            const record=widgetRecord(n);
            if(record==null)return;
            records.push(record);
            break;
          default: throw Error('Unknown LVGL component: '+n.typeName);
        }
      }
    }
    leaves++;
  }
  const cardRoot=root.typeName==='Card';
  if(cardRoot){
    // Frame V1 keeps its single root Stack. Card is native; this only adds
    // its column parent without changing the uploaded OpenUI document.
    countNode(0);
    records.push('GROUP|Stack|column|0|');
    walk(root,1);
    records.push('CLOSE');
  }else walk(root,0);
  if(done){
    require(leaves>0,'Expected a visible widget');
    require(levels<=1&&applies<=levels,'At most one Level and one Apply; Apply requires Level');
  }
  const title=cardRoot?'OPENUI CARD':root.props.title==null?'SPECTRE DESK':checkStaticText(root.props.title,'Stack title');
  const frame=['BEGIN|'+title,'COMPOSE',...records,'END|'+Number(done)].join('\n')+'\n';
  if(frame.length>maxFrameBytes){
    if(done)throw Error(`${root.typeName} native frame exceeds ${maxFrameBytes} bytes; reduce widget count or inline image data`);
    return null;
  }
  return frame;
}

function widgetRecord(n){
  const v=n.props;
  switch(n.typeName){
    case 'Readout':
      if(!nativeNumber(v.value))return null;
      return 'READOUT|'+safe(v.label)+'|'+String(v.value)+'|'+safe(v.unit);
    case 'History': return 'HISTORY|'+safe(v.label)+'|'+(Array.isArray(v.values)?v.values.slice(0,18).map(percent).join('|'):'');
    case 'Level': return 'LEVEL|'+safe(n.componentId??n.statementId??v.label)+'|'+safe(v.label)+'|'+percent(v.initial);
    case 'Apply': return 'APPLY|'+safe(v.label);
    case 'Divider': return 'DIVIDER';
    case 'Badge': try{return formatBadge(v);}catch{return null;}
    case 'Progress': try{return formatProgress(v);}catch{return null;}
    case 'Image': try{return formatImage(v);}catch{return null;}
    case 'Tag': case 'TagBlock': case 'Callout': case 'CodeBlock':
      try{return staticFormatters[n.typeName](v);}catch{return null;}
  }
}

export function decoder(){
  const p=createStreamingParser(library.toJSONSchema(),'Panel');
  const q=createStreamingParser(stackLibrary.toJSONSchema(),'Stack');
  return (source,done=false)=>{
    const namedRoot=/(?:^|\r?\n)\s*root\s*=\s*([A-Za-z_][A-Za-z_0-9]*)\s*\(/.exec(source)?.[1];
    const composedRoot=namedRoot==='Stack'||namedRoot==='Card'?namedRoot:null;
    const parsed=(composedRoot?q:p).set(source,done);
    const {root,meta,stateDeclarations,queryStatements,mutationStatements}=parsed;
    if(done){
      if(namedRoot&&!['Panel','Stack','Card'].includes(namedRoot))
        throw Error(`Missing Panel, Stack, or Card root: root uses unsupported component "${namedRoot}"`);
      if(queryStatements?.length)throw Error('Query statements are not supported; use static values');
      if(mutationStatements?.length)throw Error('Mutation statements are not supported; use static values');
      const state=Object.keys(stateDeclarations??{})[0];
      if(state)throw Error(`State declaration "${state}" is not supported; use a static value`);
      const e=meta.errors?.[0];
      if(e?.code==='unknown-component')
        throw Error(`Unsupported OpenUI component "${e.component}"${e.statementId?` in "${e.statementId}"`:''}`);
      if(e?.message)throw Error(`Invalid OpenUI: ${e.component?e.component+' ':''}${e.message}`);
      if(meta.incomplete)throw Error('Incomplete OpenUI source: check for a missing quote, bracket, or parenthesis');
      if(meta.unresolved?.length)
        throw Error(`Unresolved OpenUI reference "${meta.unresolved[0]}"; define it or correct its name`);
    }
    if(!root||root.typeName!==(composedRoot??'Panel')){
      if(done)throw Error('Missing Panel, Stack, or Card root: define it with root = Component(...)');
      return null;
    }
    if(composedRoot){
      try{return compose(root,done,()=>dataSources(parsed));}catch(error){if(done)throw error;return null;}
    }
    const nodes=Array.isArray(root.props.widgets)?root.props.widgets:[];
    if(done)validateLayout(root.props.title,nodes);
    // Keep the bounded incremental preview, but never silently omit a
    // validated widget from a final frame that fits the native viewport.
    const visible=done?nodes:nodes.slice(0,8);
    const frame=['BEGIN|'+safe(root.props.title),...visible.flatMap(n=>{
      if(!n || n.type!=='element' || n.partial) return [];
      const rec=widgetRecord(n);
      return rec?[rec]:[];
    }),'END|'+Number(done)].join('\n')+'\n';
    if(frame.length>maxFrameBytes){
      if(done)throw Error(`${root.typeName} native frame exceeds ${maxFrameBytes} bytes; reduce widget count or inline image data`);
      return null;
    }
    return frame;
  };
}
