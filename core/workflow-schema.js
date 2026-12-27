import {DIRECTIONS} from './direction.js';
export class WorkflowError extends Error {
  constructor(message){super(message);this.name='WorkflowError';this.statusCode=400;}
}
export const WORKFLOW_LIMITS=Object.freeze({slides:30,sources:24,sourceText:20000,totalSourceText:120000,versions:10});
const IDENTIFIER=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
function object(value,name){if(!value||typeof value!=='object'||Array.isArray(value))throw new WorkflowError(`${name} must be an object`);return value;}
function text(value,name,max=8000){if(typeof value!=='string'||value.length>max||[...value].some(c=>c.charCodeAt(0)<32&&![9,10,13].includes(c.charCodeAt(0))))throw new WorkflowError(`${name} must be text of at most ${max} characters`);return value;}
function id(value){if(typeof value!=='string'||!IDENTIFIER.test(value))throw new WorkflowError('Invalid workflow identifier');return value;}
function list(value,name,max){if(!Array.isArray(value)||value.length>max)throw new WorkflowError(`${name} exceeds ${max} items`);return value;}
export function imageData(value){if(typeof value!=='string'||value.length>3*1024*1024||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw new WorkflowError('Image must be a PNG or JPEG data URL under 3 MB');return value;}
export function sourceUnits(value){return String(value).split(/\n+|(?<=[。！？.!?])\s+|(?<=[。！？])/u).map(s=>s.trim()).filter(Boolean).flatMap(line=>{const out=[];for(let i=0;i<line.length;i+=1500)out.push(line.slice(i,i+1500));return out;});}
function automaticLength(brief,sources){
 const material=[brief,...sources.map(source=>source.text)].join('\n');
 const parts=sourceUnits(material).length,images=sources.filter(source=>source.priority==='must'&&source.image).length;
 const words=(material.match(/[\p{Script=Han}]|[\p{L}\p{N}]+/gu)||[]).length;
 const pages=Math.max(1,images,Math.min(Math.max(1,parts),Math.max(Math.ceil(words/90),Math.ceil(parts/5))));
 return Math.min(30,pages===1?1:pages+1);
}
export function validateInput(value){
  object(value,'Workflow input');
  const requestedLength=value.targetLength??6,automatic=requestedLength===0||requestedLength==='auto';
  if(!automatic&&(!Number.isSafeInteger(requestedLength)||requestedLength<1||requestedLength>30))throw new WorkflowError('Choose automatic length or 1 to 30 slides');
  const language=value.language??'auto';if(!['auto','en','zh','both'].includes(language))throw new WorkflowError('Unsupported presentation language');
  let total=0;const seen=new Set();
  const sources=list(value.sources??[],'Sources',24).map(source=>{
    object(source,'Source');const sourceId=id(source.id||globalThis.crypto.randomUUID());if(seen.has(sourceId))throw new WorkflowError('Source identifiers must be unique');seen.add(sourceId);
    const sourceText=text(source.text??'','Source text',20000);total+=sourceText.length;
    if(!['must','reference'].includes(source.priority))throw new WorkflowError('Source priority must be must or reference');
    return {id:sourceId,title:text(source.title??'','Source title',300),text:sourceText,priority:source.priority,...(source.image!==undefined?{image:imageData(source.image)}:{})};
  });
  if(total>120000)throw new WorkflowError('Source text exceeds 120,000 characters');
  const brief=text(value.brief??'','Brief',6000),targetLength=automatic?automaticLength(brief,sources):requestedLength;
  if(value.confidential!==undefined&&typeof value.confidential!=='boolean')throw new WorkflowError('Confidential must be a boolean');
  return {brief,audience:text(value.audience??'','Audience',500),purpose:text(value.purpose??'general','Purpose',100),language,targetLength,lengthMode:automatic||value.lengthMode==='auto'?'auto':'fixed',author:text(value.author??'','Author',300),reportDate:text(value.reportDate??'','Report date',40),confidential:Boolean(value.confidential),footer:text(value.footer??(value.confidential?'Confidential':''),'Footer',300),sources};
}
export function normalizeRedesignOptions(value={}){
 object(value,'Redesign options');const aspects=['layout','concept','content','images','style'];
 const parseAspects=(items,name)=>[...new Set(list(items,name,5).map(item=>{if(!aspects.includes(item))throw new WorkflowError(`Unknown ${name} aspect`);return item;}))];
 const keepFrom=parseAspects(value.keepFrom??[],'keepFrom');
 for(const [flag,aspect] of [['keepLayout','layout'],['keepContent','content']]){if(value[flag]!==undefined&&typeof value[flag]!=='boolean')throw new WorkflowError(`${flag} must be a boolean`);if(value[flag]&&!keepFrom.includes(aspect))keepFrom.push(aspect);}
 const takeFrom=parseAspects(value.takeFrom??(value.referenceImage?['images']:[]),'takeFrom').filter(aspect=>!keepFrom.includes(aspect));
 const directives=[...new Set(list(value.directives??[],'Redesign directives',12).map(item=>{
  if(typeof item!=='string')throw new WorkflowError('Invalid redesign directive');const normalized=item.replaceAll('_','-').replace(/^more-image$/,'image');
  if(!['icons','less-text','flowchart','image','infographic','change-layout'].includes(normalized))throw new WorkflowError('Unknown redesign directive');return normalized;
 }))];
 return {comment:text(value.comment??'','Redesign instruction',1000),directives,takeFrom,keepFrom,...(value.composition!==undefined?{composition:text(value.composition,'Composition',40)}:{}),...(value.referenceImage!==undefined?{referenceImage:imageData(value.referenceImage)}:{})};
}
export function validateOutline(value,compositions){
  const seen=new Set();
  return list(value,'Outline',30).map(slide=>{
    object(slide,'Outline slide');const slideId=id(slide.id);if(seen.has(slideId))throw new WorkflowError('Outline slide identifiers must be unique');seen.add(slideId);
    if(!['image','diagram'].includes(slide.visual))throw new WorkflowError('Choose image or diagram treatment');
    if(!compositions.includes(slide.layout))throw new WorkflowError('Unknown design composition');
    return {id:slideId,...(slide.referenceId?{referenceId:id(slide.referenceId)}:{}),title:text(slide.title,'Slide title',300),intent:text(slide.intent??'','Slide intent',1000),keyPoints:list(slide.keyPoints??[],'Key points',40).map(p=>text(p,'Key point',2000)),visual:slide.visual,imagePlan:text(slide.imagePlan??'','Image plan',2000),diagramPlan:text(slide.diagramPlan??'','Diagram plan',2000),layout:slide.layout,pinned:Boolean(slide.pinned),sourceIds:list(slide.sourceIds??[],'Source references',24).map(id),...(slide.imageSourceId?{imageSourceId:id(slide.imageSourceId)}:{})};
  });
}
export function validateVariant(value){
  object(value,'Language edition');if(!['en','zh'].includes(value.language))throw new WorkflowError('Language edition must be en or zh');
  const seen=new Set();
  return {language:value.language,title:text(value.title,'Edition title',300),slides:list(value.slides,'Edition slides',200).map(slide=>{
    object(slide,'Edition slide');const slideId=id(slide.id);if(seen.has(slideId))throw new WorkflowError('Edition slide identifiers must be unique');seen.add(slideId);
    return {id:slideId,...(slide.referenceId?{referenceId:id(slide.referenceId)}:{}),title:text(slide.title,'Edition slide title',300),body:text(slide.body,'Edition body',8000),notes:text(slide.notes??'','Edition notes',20000),...(slide.items?{items:list(slide.items,'Edition items',40).map(item=>({label:text(item.label,'Edition item label',300),detail:text(item.detail??'','Edition item detail',2000)}))}:{}),...(slide.designText?{designText:{eyebrow:text(slide.designText.eyebrow??'','Edition eyebrow',300),summary:text(slide.designText.summary??'','Edition summary',8000),caption:text(slide.designText.caption??'','Edition caption',1000)}}:{}),...(slide.sections?{sections:list(slide.sections,'Edition sections',50).map(section=>({id:id(section.id),title:text(section.title,'Edition section title',300),script:text(section.script,'Edition section script',20000)}))}:{}),...(slide.columns?{columns:list(slide.columns,'Edition columns',12).map(v=>text(v,'Column',300))}:{}),...(slide.rows?{rows:list(slide.rows,'Edition rows',30).map(row=>list(row,'Row',12).map(v=>text(v,'Cell',1000)))}:{})};
  })};
}
export function validateWorkflow(value,validateSlide,compositions){
  object(value,'Workflow');if(value.version!==1||!['outline','design','ready'].includes(value.stage))throw new WorkflowError('Unsupported workflow stage');
  const input=validateInput(value.input);const sourceIds=new Set(input.sources.map(s=>s.id));
  const checkOutline=outline=>{const out=validateOutline(outline,compositions);for(const slide of out)if(slide.sourceIds.some(key=>!sourceIds.has(key))||(slide.imageSourceId&&!sourceIds.has(slide.imageSourceId)))throw new WorkflowError('Outline references an unknown source');return out;};
  const versions={};for(const [slideId,entries] of Object.entries(object(value.versions??{},'Slide versions'))){
    id(slideId);if(Object.keys(versions).length>=200)throw new WorkflowError('Too many slide histories');
    versions[slideId]=list(entries,'Slide history',10).map(entry=>{object(entry,'Slide version');const slide=validateSlide(entry.slide);if(slide.id!==slideId)throw new WorkflowError('Version belongs to another slide');return {id:id(entry.id),label:text(entry.label,'Version label',100),savedAt:text(entry.savedAt,'Saved date',40),slide};});
  }
  const reports=list(value.reports??[],'Quality reports',201).map(report=>({
    slideId:id(report.slideId),passed:Boolean(report.passed),
    issues:list(report.issues??[],'Quality issues',100).map(issue=>({
      code:text(issue.code,'Issue code',100),severity:issue.severity==='error'?'error':'warning',
      message:text(issue.message,'Issue message',2000),
      ...(issue.code==='powerpoint-review'&&issue.manualProof!==undefined?{manualProof:text(issue.manualProof,'Manual proof',40)}:{})
    }))
  }));
  const result={version:1,stage:value.stage,engine:['free-ai','direct-ai'].includes(value.engine)?value.engine:'local',input,proposals:list(value.proposals??[],'Outline proposals',5).map(p=>({id:id(p.id),label:text(p.label,'Proposal label',100),summary:text(p.summary,'Proposal summary',1000),slides:checkOutline(p.slides)})),selectedProposal:Number.isInteger(value.selectedProposal)?value.selectedProposal:0,outline:checkOutline(value.outline),reports,sourceCoverage:list(value.sourceCoverage??[],'Source coverage',24).map(c=>({sourceId:id(c.sourceId),covered:Boolean(c.covered),missing:list(c.missing??[],'Missing content',200).map(s=>text(s,'Missing content',2000))})),versions,variants:list(value.variants??[],'Language editions',2).map(validateVariant),log:list(value.log??[],'Workflow log',50).map(e=>({stage:text(e.stage,'Log stage',80),message:text(e.message,'Log message',1000),at:text(e.at,'Log date',40)}))};
  if(value.direction!==undefined){
   if(!DIRECTIONS.includes(value.direction))throw new WorkflowError('Unknown visual direction');
   Object.assign(result,{direction:value.direction});
  }
  if(value.failure!==undefined){object(value.failure,'Failed stage');const stage=value.failure.stage;if(!['outline','revise-outline','design','redesign','translate','review','proof','finalize'].includes(stage))throw new WorkflowError('Unsupported failed stage');return {...result,failure:{stage,message:text(value.failure.message,'Stage failure',1000),at:text(value.failure.at,'Failure date',40)}};}
  return result;
}
