import {searchIcons} from '../core/icons.js';
import {WorkflowError} from '../core/workflow-schema.js';

export const iconTool={type:'function',function:{
 name:'search_icons',description:'Find local editable vector IDs. Use short English nouns or Chinese keywords, in one batch.',
 parameters:{type:'object',properties:{queries:{type:'array',minItems:1,maxItems:24,items:{type:'string',maxLength:64}}},required:['queries'],additionalProperties:false}
}};
function matches(query){
 if(typeof query!=='string'||!query.trim()||query.length>64)throw new WorkflowError('Use an icon query of 1 to 64 characters');
 return searchIcons(query,'',5,0,true).map(icon=>icon.id);
}
export function iconMessages(calls){
 if(!Array.isArray(calls)||calls.length<1||calls.length>4)throw new WorkflowError('Use at most four icon searches per round');
 const seen=new Set();
 const safe=calls.map(call=>{
  if(call?.type!=='function'||call.function?.name!=='search_icons'||typeof call.id!=='string'||!/^[\w.-]{1,128}$/.test(call.id)||seen.has(call.id))throw new WorkflowError('Invalid icon tool call');
  seen.add(call.id);
  let args;
  try{args=JSON.parse(call.function.arguments);}catch{throw new WorkflowError('Invalid icon search JSON');}
  if(!Array.isArray(args?.queries)||!args.queries.length||args.queries.length>24)throw new WorkflowError('Use 1 to 24 icon queries');
  return {id:call.id,type:'function',function:{name:'search_icons',arguments:JSON.stringify({queries:args.queries})}};
 });
 return [{role:'assistant',content:null,tool_calls:safe},...safe.map(call=>({
  role:'tool',tool_call_id:call.id,
  content:JSON.stringify(JSON.parse(call.function.arguments).queries.map(query=>({query,icons:matches(query)})))
 }))];
}
export function resolveIcons(answer){
 const cache=new Map();
 for(const slide of Array.isArray(answer?.slides)?answer.slides:[answer]){
  const items=slide?.design?.items;
  if(!Array.isArray(items))continue;
  for(const item of items){
   if(item?.iconQuery===undefined)continue;
   const query=item.iconQuery;
   if(!cache.has(query)){
    if(cache.size>=96)throw new WorkflowError('Too many distinct icon requests');
    cache.set(query,matches(query)[0]);
   }
   if(cache.get(query))item.icon=cache.get(query);
   delete item.iconQuery;
  }
 }
 return answer;
}
