import { createLibrary, createStreamingParser, defineComponent } from '@openuidev/lang-core';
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
export function decoder(){
  const p=createStreamingParser(library.toJSONSchema(),'Panel');
  return (source,done=false)=>{
    const {root,meta}=p.set(source,done);
    if(!root || root.typeName!=='Panel') {if(done)throw Error('Missing Panel root');return null;}
    if(done&&(meta.unresolved?.length||meta.errors?.length||meta.incomplete)) throw Error('Incomplete or invalid OpenUI program');
    const nodes=Array.isArray(root.props.widgets)?root.props.widgets:[];
    if(done)validateLayout(root.props.title,nodes);
    return ['BEGIN|'+safe(root.props.title),...nodes.slice(0,8).flatMap(n=>{
      if(!n || n.type!=='element' || n.partial) return [];
      const v=n.props;
      switch(n.typeName){
        case 'Readout': return ['READOUT|'+safe(v.label)+'|'+safe(v.value)+'|'+safe(v.unit)];
        case 'History': return ['HISTORY|'+safe(v.label)+'|'+(Array.isArray(v.values)?v.values.slice(0,18).map(percent).join('|'):'')];
        case 'Level': return ['LEVEL|'+safe(n.componentId??n.statementId??v.label)+'|'+safe(v.label)+'|'+percent(v.initial)];
        case 'Apply': return ['APPLY|'+safe(v.label)];
        default: return [];
      }
    }),'END|'+Number(done)].join('\n')+'\n';
  };
}
