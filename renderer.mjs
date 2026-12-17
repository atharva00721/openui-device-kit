import { createLibrary, createStreamingParser, defineComponent, defineAction, action } from '@openuidev/lang-core';
import { z } from 'zod';

const widget = (name, description, props) =>
  defineComponent({name, description, props:z.object(props), component:null});
const readout = widget('Readout','A large numerical readout with a unit',{label:z.string(),value:z.number(),unit:z.string()});
const spark = widget('History','Recent percentage values for a bar chart',{label:z.string(),values:z.array(z.number())});
const slider = widget('Level','A local interactive percentage control',{label:z.string(),initial:z.number()});
const button = widget('Apply','Commit the selected level locally',{label:z.string()});
export const library = createLibrary({id:'spectre-lvgl',root:'Panel',components:[
  widget('Panel','An LVGL panel made of a short vertical list of native widgets',{
    title:z.string(), widgets:z.array(z.union([readout.ref,spark.ref,slider.ref,button.ref]))
  }),readout,spark,slider,button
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
const stackProps={children,direction,gap};
const stack=widget('Stack','Lay out children in a row or column',stackProps);
const card=widget('Card','A grouped section with a native LVGL background',{
  children,variant:z.string().nullish(),direction,gap
});
const text=widget('TextContent','A text label or heading',{text:z.string(),size:z.string().nullish()});
const buttons=widget('Buttons','A group of buttons',{buttons:children,direction});
const compatButton=widget('Button','Button with an optional local simulator action',{
  label:z.string(),action:action().optional(),variant:z.string().nullish(),type:z.string().nullish(),size:z.string().nullish()
});
const applyLevel=defineAction({name:'ApplyLevel',description:'Commit the current simulator level only',params:z.object({})});
export const stackLibrary=createLibrary({
  id:'spectre-lvgl-stack',root:'Stack',components:[stack,card,text,buttons,compatButton,readout,spark,slider,button],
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

// Row footprints include spacing in panel.cpp. Reject unsupported final
// layouts instead of arming a panel whose controls were silently omitted.
const rowHeight={Readout:57,History:82,Level:68,Apply:41};
function validateLayout(title,nodes){
  if(!safe(title).trim()||!nodes.length)throw Error('Expected a named, non-empty panel');
  let levels=0,buttons=0,height=77;
  for(const n of nodes){
    if(n?.type!=='element'||n.partial||n.hasDynamicProps||!Object.hasOwn(rowHeight,n.typeName))
      throw Error('Only static panel widgets are supported');
    if(!safe(n.props.label).trim())throw Error('Empty widget label');
    if(n.typeName==='Level')levels++;
    if(n.typeName==='Apply')buttons++;
    if(n.typeName==='History'&&(!n.props.values?.length||n.props.values.length>18))
      throw Error('History requires 1 to 18 samples');
    height+=rowHeight[n.typeName];
  }
  if(levels>1||buttons>1||buttons>levels)throw Error('At most one Level and one Apply; Apply requires Level');
  if(height>360)throw Error('Panel exceeds the 480x360 display');
}
const groupGap={none:0,xs:4,s:6,m:10,l:14,xl:18};
const sizeMap={small:0,'small-heavy':0,medium:0,'medium-heavy':1,large:1,'large-heavy':2};
const buttonVariants=new Set(['primary','secondary','tertiary','outline','ghost']);
const modelAction=n=>n?.k==='Comp'&&n.name==='ApplyLevel'&&n.fn===true&&n.args?.length===0;

function compose(root,done){
  let count=0,levels=0,applies=0,leaves=0;
  const records=[];
  const require=(test,message)=>{if(!test)throw Error(message);};
  function walk(n,depth,buttonsOnly=false){
    if(n?.type!=='element'||n.partial){
      if(done)throw Error('Unsupported or incomplete LVGL component');
      return;
    }
    require(depth<=5&&++count<=30,'Layout exceeds 5 levels or 30 widgets');
    const v=n.props;
    if(buttonsOnly)require(['Apply','Button'].includes(n.typeName),'Buttons may only contain buttons');
    switch(n.typeName){
      case 'Stack': case 'Card': case 'Buttons': {
        const children=n.typeName==='Buttons'?v.buttons:v.children;
        require(Array.isArray(children),'Expected layout children');
        if(done)require(children.length>0,'Empty layout group');
        if(n.typeName==='Card')require(!v.variant||['default','outline','ghost'].includes(v.variant),'Unsupported Card variant');
        records.push('GROUP|'+n.typeName+'|'+(v.direction==='row'?'row':'column')+'|'+(groupGap[v.gap]??8)+'|'+(v.variant??''));
        for(const c of children)walk(c,depth+1,n.typeName==='Buttons');
        records.push('CLOSE');
        return;
      }
      case 'Button': {
        if(v.variant!=null)require(buttonVariants.has(v.variant),'Unsupported Button variant');
        require(!v.type||v.type==='button','Only ordinary Button type is supported');
        require(!v.size||['s','m','l','sm','md','lg'].includes(v.size),'Unsupported Button size');
        require(!v.action||modelAction(v.action),'Only the local @ApplyLevel() action is supported');
        require(safe(v.label).trim(),'Empty button label');
        if(v.action){applies++;records.push('APPLY|'+safe(v.label));}
        else records.push('INERT|'+safe(v.label));
        break;
      }
      default: {
        require(!n.hasDynamicProps,'Reactive bindings are not supported');
        switch(n.typeName){
          case 'TextContent':
            require(safe(v.text).trim(),'Empty text');
            require(!v.size||Object.hasOwn(sizeMap,v.size),'Unsupported TextContent size');
            records.push('TEXT|'+safe(v.text)+'|'+(sizeMap[v.size]??0));
            break;
          case 'Readout': case 'History': case 'Level': case 'Apply':
            require(safe(v.label).trim(),'Empty widget label');
            if(n.typeName==='History')require(v.values?.length>0&&v.values.length<=18,'History requires 1 to 18 samples');
            if(n.typeName==='Level')levels++;
            if(n.typeName==='Apply')applies++;
            records.push(widgetRecord(n));
            break;
          default: throw Error('Unknown LVGL component: '+n.typeName);
        }
      }
    }
    leaves++;
  }
  walk(root,0);
  if(done){
    require(leaves>0,'Expected a visible widget');
    require(levels<=1&&applies<=levels,'At most one Level and one Apply; Apply requires Level');
  }
  return ['BEGIN|SPECTRE DESK','COMPOSE',...records,'END|'+Number(done)].join('\n')+'\n';
}

function widgetRecord(n){
  const v=n.props;
  switch(n.typeName){
    case 'Readout': return 'READOUT|'+safe(v.label)+'|'+safe(v.value)+'|'+safe(v.unit);
    case 'History': return 'HISTORY|'+safe(v.label)+'|'+(Array.isArray(v.values)?v.values.slice(0,18).map(percent).join('|'):'');
    case 'Level': return 'LEVEL|'+safe(n.componentId??n.statementId??v.label)+'|'+safe(v.label)+'|'+percent(v.initial);
    case 'Apply': return 'APPLY|'+safe(v.label);
  }
}

export function decoder(){
  const p=createStreamingParser(library.toJSONSchema(),'Panel');
  const q=createStreamingParser(stackLibrary.toJSONSchema(),'Stack');
  return (source,done=false)=>{
    const stackMode=/(?:^|\r?\n)\s*root\s*=\s*Stack\s*\(/.test(source);
    const {root,meta,stateDeclarations,queryStatements,mutationStatements}=(stackMode?q:p).set(source,done);
    if(!root || root.typeName!==(stackMode?'Stack':'Panel')) {if(done)throw Error('Missing Panel or Stack root');return null;}
    if(done&&(meta.unresolved?.length||meta.errors?.length||meta.incomplete)) throw Error('Incomplete or invalid OpenUI program');
    if(stackMode){
      if(done&&(Object.keys(stateDeclarations??{}).length||queryStatements?.length||mutationStatements?.length))
        throw Error('State, queries and mutations are not supported');
      try{return compose(root,done);}catch(error){if(done)throw error;return null;}
    }
    const nodes=Array.isArray(root.props.widgets)?root.props.widgets:[];
    if(done)validateLayout(root.props.title,nodes);
    return ['BEGIN|'+safe(root.props.title),...nodes.slice(0,8).flatMap(n=>{
      if(!n || n.type!=='element' || n.partial) return [];
      const rec=widgetRecord(n);
      return rec?[rec]:[];
    }),'END|'+Number(done)].join('\n')+'\n';
  };
}
