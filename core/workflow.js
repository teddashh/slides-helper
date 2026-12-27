import {availableLayouts,planReferences,DIRECTIONS} from './direction.js';
export {availableLayouts} from './direction.js';
import {createDeck,createSlide,validateDeck} from './deck.js';
import {brandTheme} from './brand.js';
import {lineMarker,dataBody,supportsNativeData,compositionLabel,setComposition,COMPOSITIONS,designSlide,reviewDesign,composeSlide,updateSlideBody} from './design.js';
import {WORKFLOW_LIMITS,WorkflowError,validateInput,validateOutline,validateVariant,sourceUnits as units,normalizeRedesignOptions} from './workflow-schema.js';
export {normalizeRedesignOptions} from './workflow-schema.js';
const clone=value=>structuredClone(value);
const compositionIds=()=>COMPOSITIONS;
const normalize=text=>text.replace(/\s+/g,' ').trim().toLocaleLowerCase();
function log(workflow,stage,message){delete workflow.failure;workflow.log.push({stage,message,at:new Date().toISOString()});workflow.log=workflow.log.slice(-50);}
function editable(deck,stages=['design']){const result=validateDeck(deck);if(!result.workflow||!stages.includes(result.workflow.stage))throw new WorkflowError(`This action requires the ${stages.join(' or ')} stage`);return result;}
function materialUnits(input){return [...units(input.brief).map(text=>({text,sourceId:null})),...['must','reference'].flatMap(priority=>input.sources.filter(s=>s.priority===priority).flatMap(source=>(source.text.trim()?units(source.text):source.image?[source.title||'Source image']:[]).map(text=>({text,sourceId:source.id}))))];}
function suggestLayout(text,index){
 if(/\b\d+(\.\d+)?\s*%|百分|成長|growth|revenue|metric|營收|指標/i.test(text))return 'metrics';
 if(/compare|versus|比較|優缺|選擇|方案/i.test(text))return 'comparison';
 if(/step|process|步驟|流程|首先|接著/i.test(text))return 'process';
 if(/roadmap|timeline|時程|里程碑|季度|月份/i.test(text))return 'timeline';
 return ['editorial','icon-grid','comparison'][index%3];
}
// Preserve the author's sections when the page count is automatic. Keep each
// heading with its evidence when comparing different narrative orders.
function noteGroups(input){
 if(input.lengthMode!=='auto'||input.sources.length)return;
 const raw=input.brief.trim();
 const prose=!raw.includes('\n')&&units(raw).length>=3;
 const [first,...lines]=prose?units(raw):raw.split(/\r?\n/).map(line=>line.trim());
 if(prose&&first.length>105)return;
 if(!lines.length||first.length>180||/^([-*]\s|•)/.test(first))return;
 const title=first.replace(/^#{1,6}\s+/,'');
 const groups=[];
 let heading='',points=[],weight=0;
 function flush(){
  if(points.length)groups.push({heading,points});
  points=[];weight=0;
 }
 const zh=input.language==='zh'||(input.language!=='en'&&/\p{Script=Han}/u.test(raw));
 for(const [i,line] of lines.entries()){
  // Promote only a direct request at the end of prose. Preserve its entire
  // sentence, including qualifiers and dates, on a dedicated decision page.
  if(prose&&i===lines.length-1&&/(?:^|[，,；;]\s*)(?:請(?:主管|大家|各位|您|團隊|董事會)?(?:同意|批准|決定|核准|確認|核定)|please (?:approve|confirm|decide|authorize|sign off)\b)/iu.test(line)){
   flush();heading=zh?'需要的決定':'Decision requested';
  }
  const section=line.match(/^#{1,6}\s+(.{1,180})$/)||line.match(/^([^：:]{1,45})[：:]$/);
  if(section){
   if(heading&&!points.length)return;
   flush();heading=section[1];continue;
  }
  if(!line){flush();continue;}
  const clean=line.replace(lineMarker,'');
  if(!clean||clean.length>1500)return;
  const entries=clean.length>160?units(clean):[clean];
  for(const point of entries){
   if(points.length===4||weight+point.length>280)flush();
   points.push(point);weight+=point.length;
  }
 }
 if(heading&&!points.length)return;
 flush();
 if(!groups.length||groups.length>=WORKFLOW_LIMITS.slides)return;
 return {title,groups};
}

function noteLayout(heading,points,purpose){
 if(points.every(point=>/^[^:：]{1,120}(?:：\s*|:\s+)-?\d+(?:\.\d+)?\s*[%％]?$/.test(point)))return 'metrics';
 if(points.length===1||points.some(point=>point.length>70))return 'editorial';
 if(/時程|季度|里程碑|timeline|roadmap/i.test(heading))return 'timeline';
 if(/下一步|流程|步驟|next steps|process/i.test(heading)||purpose==='training')return 'process';
 if(points.length===2&&/對照|比較|選擇|方案|compare|options/i.test(heading))return 'comparison';
 return 'icon-grid';
}

function makeOutline(input,ordered,notes=null,strategy='narrative'){
 const cover=input.targetLength>1,count=input.targetLength-(cover?1:0);
 const topic=notes?.title||units(input.brief)[0];
 const title=(topic||input.sources[0]?.title||'Untitled presentation').slice(0,180);
 const zh=input.language==='zh'||(input.language!=='en'&&/\p{Script=Han}/u.test(input.brief||ordered[0]?.text||title));
 const useOriginal=name=>zh?`保留「${name}」原圖與原始數據。`:`Use the supplied image unchanged: ${name}`;
 // A short opening topic already occupies the cover. Keep numbers, source
 // evidence and anything needed to fill the requested page count in the body.
 const sections=notes?.groups.slice();
 if(sections&&strategy!=='narrative'){
  const lead=strategy==='action'?/next|action|should|decision|決定|決策|行動|下一步|做法|試行/i:/\d/;
  const rank=section=>strategy==='action'&&/決定|decision/i.test(section.heading)?2:Number(lead.test([section.heading,...section.points].join(' ')));
  sections.sort((a,b)=>rank(b)-rank(a));
 }
 const groups=Array.from({length:count},()=>[]);
 ordered.forEach((unit,index)=>groups[Math.floor(index*count/ordered.length)].push(unit));
 if(cover&&topic&&topic.length<=64&&!/[\d%％]/.test(topic)){
  // Preserve all page boundaries, especially multi-sentence source evidence.
  for(const group of groups){
   const first=group.findIndex(unit=>!unit.sourceId&&unit.text===topic);
   if(first===-1)continue;
   if(group.length>1)group.splice(first,1);
   break;
  }
 }
 const result=[];
 if(cover)result.push({
  id:globalThis.crypto.randomUUID(),title,intent:title,keyPoints:[],visual:'diagram',imagePlan:'',
  diagramPlan:zh?'以大標題開場，署名與日期放在副標。':'Open with the topic and place the byline below it.',
  layout:'cover',pinned:true,sourceIds:[]
 });
 for(let i=0;i<count;i++){
  const group=groups[i],section=sections?.[i];
  const points=section?.points??group.map(unit=>unit.text);
  const heading=section?(section.heading||(zh?'重點整理':'Key points')+(count>1?' · '+(i+1):'')):(points[0]||title).replace(/^#+\s*/,'').slice(0,120);
  const sourceIds=[...new Set(group.map(unit=>unit.sourceId).filter(Boolean))];
  const imageSource=input.sources.find(source=>source.image&&sourceIds.includes(source.id));
  const layout=imageSource?'image':section?noteLayout(heading,points,input.purpose):suggestLayout(points.join(' '),i);
  const diagram=compositionLabel(imageSource?'editorial':layout,zh?'zh':'en');
  result.push({
   id:globalThis.crypto.randomUUID(),title:heading,intent:points.join(' ').slice(0,1000),
   keyPoints:points,visual:imageSource?'image':'diagram',layout,pinned:false,sourceIds,
   imagePlan:imageSource?useOriginal(imageSource.title):zh?`為「${heading}」選一張素材原圖或圖示。`:`Choose a supplied image or icon for ${heading}`,
   diagramPlan:zh?`用「${diagram}」安排重點，保留原始數據。`:`Use ${diagram} to organize the key points. Preserve all values.`
  });
 }
 const assignedImages=new Set();
 for(const source of input.sources.filter(source=>source.priority==='must'&&source.image)){
  let target=result.find(slide=>slide.sourceIds.includes(source.id)&&!assignedImages.has(slide.id));
  if(!target)target=result.find(slide=>slide.layout!=='cover'&&!assignedImages.has(slide.id));
  if(!target)throw new WorkflowError('Add more slides to retain every mandatory image');
  if(!target.sourceIds.includes(source.id))target.sourceIds.push(source.id);
  assignedImages.add(target.id);target.imageSourceId=source.id;target.visual='image';target.layout='image';target.imagePlan=useOriginal(source.title);
 }
 return validateOutline(result,compositionIds());
}
export function startWorkflow(value,theme='editorial'){
 const input=validateInput(value);if(!input.brief.trim()&&!input.sources.some(source=>source.text.trim()||source.image))throw new WorkflowError('Add a brief or source material');
 const notes=noteGroups(input);
 if(notes)input.targetLength=notes.groups.length+1;
 const all=notes?[]:materialUnits(input),pages=input.targetLength-(input.targetLength>1?1:0);
 if(!notes&&all.length<pages){const phrases=all.flatMap(unit=>unit.text.split(/(?<=[,，;；:：])\s*/u).filter(Boolean).map(text=>({...unit,text})));if(phrases.length>=pages)all.splice(0,all.length,...phrases);}
 if(!notes&&all.length<pages)throw new WorkflowError(`The source supports ${Math.max(1,all.length)} content pages. Add material or choose at most ${Math.max(1,all.length)+(input.targetLength>1?1:0)} slides.`);
 const strategies=[{id:'narrative',label:'Narrative',summary:'Follow the supplied material in its original order.',ordered:all},{id:'evidence',label:'Evidence first',summary:'Lead with mandatory evidence and numeric facts, then supporting context.',ordered:[...all].sort((a,b)=>Number(Boolean(b.sourceId&&input.sources.find(s=>s.id===b.sourceId)?.priority==='must'))-Number(Boolean(a.sourceId&&input.sources.find(s=>s.id===a.sourceId)?.priority==='must'))||Number(/\d/.test(b.text))-Number(/\d/.test(a.text)))},{id:'action',label:'Action first',summary:'Lead with decisions and actions, keeping all source content.',ordered:[...all].sort((a,b)=>Number(/next|action|should|must|plan|應|必須|建議|下一步|計畫/i.test(b.text))-Number(/next|action|should|must|plan|應|必須|建議|下一步|計畫/i.test(a.text)))}];
 const proposals=strategies.map(strategy=>({id:strategy.id,label:strategy.label,summary:strategy.summary,slides:makeOutline(input,strategy.ordered,notes,strategy.id)})),deck=createDeck(proposals[0].slides[0].title,theme);
 deck.workflow={version:1,stage:'outline',engine:'local',input,proposals,selectedProposal:0,outline:clone(proposals[0].slides),reports:[],sourceCoverage:[],versions:{},variants:[],log:[]};
 log(deck.workflow,'outline','Created three rules-based proposals from the supplied material.');return validateDeck(deck);
}
function itemText(item){return item.detail?item.label+': '+item.detail:item.label;}
// Rebuild only text that was mechanically parsed into editable items. Preserve
// independent source prose on imported designs and original table structure.
export function syncItemText(slide,before){
 if(slide.design?.nativeData){slide.body=dataBody(slide.design);return;}
 if(!before?.design||!slide.design||before.body!==slide.body||before.design.composition!==slide.design.composition)return;
 if(['cover','quote','image','section'].includes(slide.design.composition))return;
 if(slide.design.composition==='table'&&(slide.design.columns?.length||slide.design.rows?.length))return;
 const previous=before.design.items,items=slide.design.items;
 if(previous.length!==items.length||items.every((item,i)=>itemText(item)===itemText(previous[i])))return;
 const lines=before.body.split('\n');
 const parsed=designSlide(before).items;
 if(lines.length!==items.length||parsed.length!==items.length||!parsed.every((item,i)=>itemText(item)===itemText(previous[i])))return;
 const body=lines.map((line,i)=>{
  const item=items[i];
  if(itemText(item)===itemText(previous[i]))return line;
  const prefix=line.match(lineMarker)?.[0]||'';
  const separator=line.includes('：')?'：':': ';
  return prefix+item.label+(item.detail?separator+item.detail:'');
 }).join('\n');
 if(body.length<=8000)slide.body=body;
}
// Keep the 40-point wire format. Adjacent lines in a long body share a
// point, with the original line break retained for editing and export.
export function packOutlinePoints(lines){
 if(lines.length<=40)return lines;
 const packed=lines.slice(0,31);
 for(const line of lines.slice(31)){
  const last=packed.length-1;
  if(last>=31&&packed[last].length+1+line.length<=2000)packed[last]+='\n'+line;
  else packed.push(line);
 }
 return packed;
}

// Older adopted outlines stored only the first 40 source units. Restore
// the omitted suffix only for an exact match, never for a custom outline.
export function completeOutlinePoints(slide,previous,points){
 if(!slide||previous?.keyPoints.length!==40)return points;
 const body=units(slide.body);
 if(body.length<=40||!previous.keyPoints.every((line,i)=>line===body[i]))return points;
 const tail=body.slice(40);
 if(points.join('\n').endsWith('\n'+tail.join('\n')))return points;
 return packOutlinePoints([...points,...tail]);
}

function outlineFromSlide(slide){
 const legacyLayouts={title:'cover',bullets:'editorial',split:'comparison',quote:'quote',section:'section'};
 const layout=slide.design?.composition||legacyLayouts[slide.layout],hasImage=Boolean(slide.image||slide.design?.image);
 const design=slide.design;
 const table=design?.composition==='table'&&design.columns?.length?[design.columns,...(design.rows||[])].map(row=>row.join(' | ')):[];
 const content=table.length?table.join('\n'):slide.body||design?.items.map(itemText).join('\n')||design?.summary||'';
 return {id:slide.id,title:slide.title,intent:slide.notes.slice(0,1000),keyPoints:packOutlinePoints(units(content)),visual:hasImage?'image':'diagram',imagePlan:hasImage?'Retain the existing supplied image unchanged.':'Keep the existing icon and visual assets.',diagramPlan:`Retain the existing ${layout} composition and editable elements.`,layout,pinned:true,sourceIds:[]};
}
/** Attach review controls to existing slides without recomposing their content or assets. */
export function adoptWorkflow(value){
 const deck=validateDeck(value);if(deck.workflow)return deck;
 if(deck.slides.length>WORKFLOW_LIMITS.slides)throw new WorkflowError(`The design workflow supports at most ${WORKFLOW_LIMITS.slides} slides. Split a copy of this deck before entering design review; the original deck is unchanged.`);
 const outline=deck.slides.map(outlineFromSlide);
 // Keep assets only in the slides; duplicating every imported image into initial
 // versions or sources would reject valid image-heavy decks at the storage limit.
 deck.workflow={version:1,stage:isFinalized(deck)?'ready':'design',engine:'local',input:validateInput({brief:deck.title,targetLength:deck.slides.length,sources:[]}),proposals:[],selectedProposal:0,outline,versions:{},reports:[],sourceCoverage:[],variants:[],log:[]};
 log(deck.workflow,'design','Adopted existing slides without regeneration. Versions are captured before subsequent redesigns.');
 return reviewDeck(deck,{repair:false});
}
/** Apply editor slide changes while retaining source plans and surviving histories. */
function alignPlan(plan,slide,before,pin=false){
 syncItemText(slide,before);
 const derived=outlineFromSlide(slide),old=outlineFromSlide(before);
 for(const field of ['title','intent','keyPoints','layout','visual']){
  if(JSON.stringify(derived[field])!==JSON.stringify(old[field]))plan[field]=derived[field];
 }
 if(pin&&derived.layout!==old.layout)plan.pinned=true;
}
export function replaceWorkflowSlides(value,slides){
 const deck=validateDeck(value),{workflow,...base}=deck;
 if(workflow&&Array.isArray(slides)&&slides.length>WORKFLOW_LIMITS.slides)throw new WorkflowError(`The design workflow supports at most ${WORKFLOW_LIMITS.slides} slides. The original deck is unchanged.`);
 const result=validateDeck({...base,slides});
 if(JSON.stringify(result.slides)===JSON.stringify(deck.slides))return deck;
 if(!workflow){delete result.finalized;return result;}
 const previous=new Map(deck.slides.map(slide=>[slide.id,slide])),plans=new Map(workflow.outline.map(plan=>[plan.id,plan]));
 const retained=new Set(result.slides.map(slide=>slide.id)),changed=new Set(result.slides.filter(slide=>JSON.stringify(slide)!==JSON.stringify(previous.get(slide.id))).map(slide=>slide.id));
 workflow.outline=result.slides.map(slide=>{
  const plan=plans.get(slide.id),before=previous.get(slide.id);
  if(plan&&before&&!changed.has(slide.id))return plan;
  if(!plan||!before)return outlineFromSlide(slide);
  alignPlan(plan,slide,before,true);
  return plan;
 });
 workflow.input.targetLength=result.slides.length;
 workflow.versions=Object.fromEntries(Object.entries(workflow.versions).filter(([id])=>retained.has(id)));
 workflow.reports=workflow.reports.filter(report=>retained.has(report.slideId));
 for(const report of workflow.reports){
  if(changed.has(report.slideId))report.issues=report.issues.filter(issue=>issue.code==='powerpoint-review');
 }
 workflow.variants=[];if(workflow.stage==='ready')workflow.stage='design';result.workflow=workflow;
 if(workflow.stage==='outline'){workflow.sourceCoverage=outlineCoverage(workflow);log(workflow,'outline','Reconciled manual slide edits with the outline.');return validateDeck(result);}
 return reviewDeck(result,{repair:false});
}
function exactPageShape(slides){
 if(slides.length===1&&['cover','section'].includes(slides[0].layout)){slides[0].layout=slides[0].visual==='image'?'image':'editorial';slides[0].pinned=false;}
 if(slides.length===2){
  const first=slides[0],content=slides[1];
  if(first.keyPoints.length||first.sourceIds.length||first.imageSourceId){
   content.keyPoints=[...first.keyPoints,...content.keyPoints];content.sourceIds=[...new Set([...first.sourceIds,...content.sourceIds])];
   if(first.imageSourceId){if(content.imageSourceId&&content.imageSourceId!==first.imageSourceId)throw new WorkflowError('Add more slides to retain every mandatory image');content.imageSourceId=first.imageSourceId;content.visual='image';content.layout='image';}
  }
  first.layout='cover';first.visual='diagram';first.keyPoints=[];first.sourceIds=[];delete first.imageSourceId;first.pinned=true;
  if(['cover','section'].includes(content.layout)){content.layout=content.visual==='image'?'image':'editorial';content.pinned=false;}
 }
 return slides;
}
export function selectProposal(value,index){const deck=editable(value,['outline']);if(!Number.isInteger(index)||!deck.workflow.proposals[index])throw new WorkflowError('Outline proposal not found');const followCover=deck.title===deck.workflow.outline[0]?.title;deck.workflow.outline=exactPageShape(clone(deck.workflow.proposals[index].slides));deck.workflow.input.targetLength=deck.workflow.outline.length;deck.workflow.selectedProposal=index;if(followCover)deck.title=deck.workflow.outline[0].title;log(deck.workflow,'outline',`Selected ${deck.workflow.proposals[index].label}`);return validateDeck(deck);}
// A later outline pass should not regenerate a finished layout, image or
// speaker script just because another page moved.
export function revisePlannedSlide(slide,previous,plan,input){
 if(!slide||!previous)return designFromPlan(plan,input);
 const pointsChanged=JSON.stringify(previous.keyPoints)!==JSON.stringify(plan.keyPoints);
 const layoutChanged=plan.layout!==previous.layout||plan.visual!==previous.visual||
   plan.imageSourceId!==previous.imageSourceId;
 if(slide.design?.nativeData&&(pointsChanged||layoutChanged))throw new WorkflowError('請回逐頁設計編輯試算表。 / Edit the spreadsheet in slide design.');
 if(slide.image&&(pointsChanged||layoutChanged))throw new WorkflowError('Convert the image slide to an editable slide first.');
 let next={...slide,title:plan.title};
 if(slide.regions?.length && slide.title!==plan.title)next.regions=mapAreaText(slide,next,false);
 if(previous.intent!==plan.intent&&slide.notes===previous.intent)next.notes=plan.intent;
 if(layoutChanged){
  const generated=designFromPlan(plan,input);
  const design={...generated.design,...slide.design,composition:generated.design.composition};
  if(generated.design.image){
   design.image=generated.design.image;
   design.caption=generated.design.caption;
  }
  if(!pointsChanged&&['table','bar-chart','metrics'].includes(plan.layout)){
   for(const key of ['rows','columns'])if(generated.design[key]&&!design[key])design[key]=generated.design[key];
   design.items=design.items.map((item,i)=>({...generated.design.items[i],...item}));
  }
  setComposition(design,design.composition);
  next={...next,layout:generated.layout,design:stampMetadata(design,input)};
 }
 if(pointsChanged)next=updateSlideBody(next,plan.keyPoints.join('\n'));
 return next;
}

export function updateOutline(value,patch){
 const deck=editable(value,['outline','design']),w=deck.workflow;
 if(!patch||typeof patch!=='object')throw new WorkflowError('Outline patch must be an object');
 if(patch.title!==undefined)deck.title=patch.title;
 if(patch.audience!==undefined)w.input.audience=patch.audience;
 if(patch.slides!==undefined){
  const slides=validateOutline(patch.slides,compositionIds());
  if(!slides.length)throw new WorkflowError('The outline needs at least one slide');
  const previous=new Map(w.outline.map(plan=>[plan.id,plan]));
  for(const slide of slides){
   const old=previous.get(slide.id);
   if(old&&old.visual!==slide.visual){slide.pinned=false;slide.layout=availableLayouts(slide)[0].id;}
  }
  w.input.targetLength=slides.length;
  if(w.stage==='outline'){
   w.outline=exactPageShape(slides);
   const proposal=w.proposals[w.selectedProposal];
   if(proposal)proposal.slides=clone(w.outline);
  }else{
   const byId=new Map(deck.slides.map(slide=>[slide.id,slide]));
   if(!patch.completePoints)for(const plan of slides){
    plan.keyPoints=completeOutlinePoints(byId.get(plan.id),previous.get(plan.id),plan.keyPoints);
   }
   const revised=slides.map(plan=>revisePlannedSlide(byId.get(plan.id),previous.get(plan.id),plan,w.input));
   const changed=replaceWorkflowSlides(deck,revised);
   changed.workflow.outline=slides;
   if(deck.title!==value.title)changed.workflow.variants=[];
   return validateDeck(changed);
  }
 }
 if(deck.title!==value.title)w.variants=[];
 return validateDeck(deck);
}
export function chooseDirection(value,direction,theme){
 const deck=editable(value,['outline']);
 if(!DIRECTIONS.includes(direction))throw new WorkflowError('Unknown visual direction');
 const plans=deck.workflow.outline,refs=planReferences(plans,direction);
 const next=updateOutline(deck,{slides:plans.map((plan,i)=>({...plan,layout:refs[i].layout}))});
 next.workflow.direction=direction;
 next.theme=next.brand?.theme||theme;
 log(next.workflow,'direction',direction+' / '+theme);
 return validateDeck(next);
}
function outlineCoverage(workflow){const text=normalize(workflow.outline.flatMap(slide=>[slide.title,...slide.keyPoints]).join(' '));return workflow.input.sources.filter(source=>source.priority==='must').map(source=>({sourceId:source.id,covered:units(source.text).every(part=>text.includes(normalize(part)))&&(!source.image||workflow.outline.some(slide=>(slide.imageSourceId===source.id||(!slide.imageSourceId&&slide.sourceIds.includes(source.id)))&&slide.visual==='image')),missing:units(source.text).filter(part=>!text.includes(normalize(part)))}));}
function coverage(deck){
 const scenes=deck.slides.map((slide,index)=>composeSlide(slide,{},index,deck.slides.length,deck.title));
 const fact=part=>normalize(String(part).replace(/[:：]/g,' '));
 const visible=fact(scenes.flatMap(scene=>scene.nodes.filter(node=>node.type==='text').map(node=>node.text)).join(' '));
 return deck.workflow.input.sources.filter(source=>source.priority==='must').map(source=>{
  const missing=units(source.text).filter(part=>!visible.includes(fact(part.replace(lineMarker,''))));
  if(source.image&&!scenes.some(scene=>scene.nodes.some(node=>node.type==='image'&&node.image===source.image)))missing.push('Required source image is missing');
  return {sourceId:source.id,covered:missing.length===0,missing};
 });
}
function stampMetadata(design,input){
 if(input.footer)design.footer=input.footer;
 if(design.composition==='cover'){const summary=String(design.summary||'');design.summary=[summary,...[input.author,input.reportDate].filter(value=>value&&!summary.includes(value))].filter(Boolean).join(' · ');}
 return design;
}
function designFromPlan(plan,input){const slide={...createSlide(plan.title,plan.layout==='cover'?'title':plan.layout==='section'?'section':plan.layout==='quote'?'quote':'bullets'),id:plan.id,body:plan.keyPoints.join('\n'),notes:plan.intent,duration:60};slide.design=designSlide(slide,plan.layout);const source=input.sources.find(source=>source.image&&(plan.imageSourceId?source.id===plan.imageSourceId:plan.sourceIds.includes(source.id)));if(plan.visual==='image'&&source){slide.design.image=source.image;slide.design.caption=source.title;slide.design.composition='image';}if(plan.layout==='cover')slide.design.summary=input.audience;stampMetadata(slide.design,input);return slide;}
export function approveOutline(value){const deck=editable(value,['outline']);if(!deck.workflow.outline.length)throw new WorkflowError('The outline needs at least one slide');if(deck.workflow.outline.length!==deck.workflow.input.targetLength)throw new WorkflowError('Outline slide count must match the chosen length');const missing=outlineCoverage(deck.workflow).filter(result=>!result.covered);if(missing.length)throw new WorkflowError(`Mandatory source content is missing from the outline: ${missing.map(c=>deck.workflow.input.sources.find(s=>s.id===c.sourceId)?.title).join(', ')}`);deck.slides=deck.workflow.outline.map(plan=>designFromPlan(plan,deck.workflow.input));deck.workflow.stage='design';deck.workflow.versions={};log(deck.workflow,'design','Approved outline and composed editable slide designs.');const result=reviewDeck(deck,{repair:true});
 for(const slide of result.slides)appendVersion(result.workflow,slide,'Initial design');
 return validateDeck(result);}
function normalizeIssue(issue){return typeof issue==='string'?{code:'design',severity:'warning',message:issue}:{code:String(issue.code||'design'),severity:issue.severity==='error'?'error':'warning',message:String(issue.message||issue.code||'Review the slide')};}
export function reviewDeck(value,{repair=false,only=undefined}={}){
 const deck=editable(value,['design','ready']);
 for(const slide of deck.slides){
  if(only!==undefined&&slide.id!==only)continue;
  if(repair&&!slide.notes.trim())slide.notes=slide.body;
  const plan=deck.workflow.outline.find(item=>item.id===slide.id);
  if(repair&&slide.design&&!slide.design.nativeData&&!plan?.pinned){
   let best=checkLayout(deck,slide,deck.slides.indexOf(slide));const candidates=['editorial','table'].filter(composition=>composition!==slide.design.composition);
   for(const composition of candidates){
    if(best.pass)break;
    const candidate={...slide,design:{...slide.design,composition}};
    const result=checkLayout(deck,candidate,deck.slides.indexOf(slide));
    if(result.issues.filter(issue=>issue.severity==='error').length<best.issues.filter(issue=>issue.severity==='error').length){slide.design=candidate.design;best=result;log(deck.workflow,'repair',`Changed slide ${deck.slides.indexOf(slide)+1} to ${composition} after checking text fit.`);}
   }
  }
 }
 deck.workflow.reports=pageReports(deck);
 deck.workflow.sourceCoverage=coverage(deck);
 for(const result of deck.workflow.sourceCoverage.filter(result=>!result.covered)){const report=deck.workflow.reports[0];if(report){report.passed=false;report.issues.push({code:'missing-source',severity:'error',message:`Required source is incomplete: ${deck.workflow.input.sources.find(source=>source.id===result.sourceId)?.title}`});}}
 log(deck.workflow,'review',`Reviewed ${deck.slides.length} slides; ${deck.workflow.reports.filter(report=>!report.passed).length} blocking reports.`);return validateDeck(deck);
}
// Batch operations own a validated copy. Check the combined size and schema
// once at the transaction boundary, after recording all page versions.
function appendVersion(workflow,slide,label){
 const entries=workflow.versions[slide.id]||[];
 entries.push({id:globalThis.crypto.randomUUID(),label:label||`Version ${entries.length+1}`,savedAt:new Date().toISOString(),slide:clone(slide)});
 workflow.versions[slide.id]=entries.slice(-WORKFLOW_LIMITS.versions);
}
export function saveSlideVersion(value,index,label=''){
 const deck=editable(value,['design','ready']),slide=deck.slides[index];
 if(!slide)throw new WorkflowError('Slide not found');
 appendVersion(deck.workflow,slide,label);
 return validateDeck(deck);
}
export function restoreSlideVersion(value,index,versionId){const deck=editable(value,['design']),slide=deck.slides[index];if(!slide)throw new WorkflowError('Slide not found');const version=(deck.workflow.versions[slide.id]||[]).find(entry=>entry.id===versionId);if(!version)throw new WorkflowError('Slide version not found');const slides=deck.slides.slice();slides[index]=clone(version.slide);
 const restored=replaceWorkflowSlides(deck,slides);
 log(restored.workflow,'design',`Restored ${version.label} on slide ${index+1}.`);
 return restored;}
function preserveDesign(design,old,keep){
 const chosenIcons=design.items?.map?.(item=>item?.icon);
 if(keep.has('content')&&old){
  for(const field of ['items','columns','rows','summary','caption','eyebrow']){
   if(old[field]!==undefined)design[field]=clone(old[field]);else delete design[field];
  }
 }
 for(const [j,item] of (design.items||[]).entries()){
  if(keep.has('style')&&old?.items?.[j]?.icon)item.icon=old.items[j].icon;
  else if(chosenIcons?.[j])item.icon=chosenIcons[j];
 }
}
/** @param {any} value @param {number} index @param {any} [options] */
export function redesignSlide(value,index,options={}){
 let deck=editable(value,['design']);const current=deck.slides[index];if(!current)throw new WorkflowError('Slide not found');
 if(current.design?.nativeData)throw new WorkflowError('請使用試算表變更版型。 / Change the layout in the spreadsheet editor.');
 if(current.image)throw new WorkflowError('Reflow the imported page as text before changing the layout.');
 const settings=normalizeRedesignOptions(options),keep=new Set(settings.keepFrom),take=new Set(settings.takeFrom);
 if(settings.referenceImage&&settings.takeFrom.some(aspect=>aspect!=='images'))throw new WorkflowError('Use a vision model to borrow reference layout, concept, content or style. Local redesign can place the supplied image only.');
 const directives=settings.directives;
 const composition=keep.has('layout')?current.design?.composition:(settings.composition||(directives.includes('flowchart')?'process':directives.includes('icons')?'icon-grid':directives.includes('image')?'image':directives.includes('change-layout')?availableLayouts({title:current.title,keyPoints:units(current.body),visual:'diagram'}).find(choice=>choice.id!==current.design?.composition)?.id:undefined)||'editorial');
 if(!compositionIds().includes(composition))throw new WorkflowError('Unknown design composition');
 deck=saveSlideVersion(deck,index,'Before redesign');const slide=deck.slides[index];let design=designSlide(slide,composition);
 if(current.design?.pictureLayout)design.pictureLayout=current.design.pictureLayout;
 if(settings.referenceImage&&take.has('images'))design.image=settings.referenceImage;else if(current.design?.image)design.image=current.design.image;
 if(composition==='image'&&!design.image)throw new WorkflowError('Add an image before choosing the image composition');
 if(directives.includes('less-text')&&!keep.has('content')){const points=units(slide.body);slide.notes=[slide.notes,slide.body].filter(Boolean).join('\n\n');slide.body=points.map(point=>point.split(/[，,;；]/)[0]).join('\n');design={...designSlide(slide,composition),...(design.image?{image:design.image}:{})};}
 preserveDesign(design,current.design,keep);
 setComposition(design,composition);
 stampMetadata(design,deck.workflow.input);
 slide.design=design;const plan=deck.workflow.outline.find(plan=>plan.id===slide.id);if(plan){plan.layout=composition;plan.visual=composition==='image'?'image':'diagram';plan.pinned=keep.has('layout')?plan.pinned:Boolean(settings.composition);}
 log(deck.workflow,'design',`Recomposed slide ${index+1} as ${composition}.`);
 if(settings.comment)log(deck.workflow,'instruction',(slide.id+' '+settings.comment).slice(0,1000));
 if(plan)alignPlan(plan,slide,current);
 deck.workflow.variants=[];
 deck=reviewDeck(deck,{repair:true,only:slide.id});if(deck.workflow.sourceCoverage.some(source=>!source.covered))throw new WorkflowError('Redesign would hide mandatory source content; the previous design is retained');return saveSlideVersion(deck,index,'Redesign');
}
export function recordWorkflowFailure(value,stage,message){const deck=editable(value,['outline','design','ready']);log(deck.workflow,'failed',`The ${stage} stage failed; existing artifacts are retained.`);deck.workflow.failure={stage,message:String(message).slice(0,1000),at:new Date().toISOString()};return validateDeck(deck);}
export function resumeWorkflow(value){const deck=editable(value,['outline','design','ready']);log(deck.workflow,'resume',`Resumed ${deck.workflow.failure?.stage||deck.workflow.stage} with saved artifacts.`);return validateDeck(deck);}
// Guided decks have one authoritative stage. Plain decks have no outline or
// source metadata and can contain up to 200 slides, including imported images.
export function isFinalized(deck){
 return deck?.workflow ? deck.workflow.stage==='ready' : deck?.finalized===true;
}
// A small change detector for saved manual reviews. Include the running
// title, theme and complete page order. Presenter-only edits do not affect PPTX visuals.
function proofStamp(deck,index){
 const visual={...deck.slides[index]};
 for(const field of ['notes','duration','sections','drawings'])delete visual[field];
 const source=JSON.stringify([deck.theme,...(deck.brand?[deck.brand]:[]),deck.title,deck.slides.map(s=>s.id),index,visual]);
 let a=2166136261,b=5381;
 for(let i=0;i<source.length;i++){
  const c=source.charCodeAt(i);
  a=Math.imul(a^c,16777619);
  b=Math.imul(b,33)^c;
 }
 return [source.length,a>>>0,b>>>0].join('-');
}

/** The review UI supplies the exact request body whose rendered page the author inspected. */
export function signOffPowerPoint(value,index,renderedSource,reason){
 if(JSON.stringify(value)!==renderedSource)throw new WorkflowError('The deck changed. Inspect the exported PowerPoint again.');
 if(typeof reason!=='string'||!reason.trim()||reason.trim().length>500)throw new WorkflowError('Enter a review reason of up to 500 characters.');
 const deck=reviewDeck(editable(value,['design']));
 const report=Number.isInteger(index)&&deck.workflow.reports[index];
 const failures=report&&report.issues.filter(issue=>issue.code==='powerpoint-review'&&issue.severity==='error');
 if(!failures?.length)throw new WorkflowError('Choose a failed PowerPoint page.');
 const stamp=proofStamp(deck,index);
 for(const issue of failures){issue.severity='warning';issue.manualProof=stamp;}
 report.passed=!report.issues.some(issue=>issue.severity==='error');
 log(deck.workflow,'manual-proof',`PPTX · ${index+1} / ${deck.slides.length} · ${deck.slides[index].title} — ${reason.trim()}`);
 return validateDeck(deck);
}

function checkLayout(deck,slide,index){
 return reviewDesign(deck.brand?composeSlide(slide,brandTheme({},deck.brand),index,deck.slides.length,deck.title):slide);
}
function pageReports(deck){
 const previous=new Map(deck.workflow?.reports.map(report=>[report.slideId,report.issues]));
 return deck.slides.map((slide,index)=>{
  const issues=slide.image&&!slide.regions?.length?[]:checkLayout(deck,slide,index).issues.map(normalizeIssue);
  let stamp;
  for(const issue of previous.get(slide.id)||[]){
   if(issue.code!=='visual-review'&&issue.code!=='powerpoint-review')continue;
   if(issue.manualProof&&issue.manualProof!==(stamp??=proofStamp(deck,index))){
    delete issue.manualProof;
    issue.severity='error';
   }
   issues.push(issue);
  }
  if(!slide.image&&!slide.title.trim())issues.push({code:'missing-title',severity:'error',message:'Add a slide title.'});
  if(slide.body.length>5000)issues.push({code:'dense-content',severity:'warning',message:'Split dense content across additional slides or move detail into speaker notes.'});
  return {slideId:slide.id,passed:!issues.some(issue=>issue.severity==='error'),issues};
 });
}
export function deliveryReports(value){
 return value.workflow?reviewDeck(value).workflow.reports:pageReports(validateDeck(value));
}
export function finalizeWorkflow(value){
 const deck=value.workflow?reviewDeck(editable(value,['design'])):validateDeck(value);
 if(!deck.title.trim()||(deck.workflow?.reports??pageReports(deck)).some(report=>!report.passed))throw new WorkflowError('Resolve blocking design or source-coverage issues before finalizing');
 if(!deck.workflow)return validateDeck({...deck,finalized:true});
 deck.workflow.stage='ready';
 log(deck.workflow,'ready','Finalized the reviewed slide designs for presentation.');
 return validateDeck(deck);
}
export function reopenWorkflow(value){
 if(!value.workflow){const deck=validateDeck(value);delete deck.finalized;return deck;}
 const deck=editable(value,['ready','design']);
 deck.workflow.stage='design';
 log(deck.workflow,'design','Reopened the finalized design.');
 return validateDeck(deck);
}
export function updateSpeaker(value,index,patch){
 if(!isFinalized(value))throw new WorkflowError('Finalize the deck before preparing a talk');
 if(!value.slides[index]||Object.keys(patch).some(key=>!['duration','notes','sections'].includes(key)))throw new WorkflowError('Only speaker settings can change during rehearsal');
 const slides=value.slides.slice();
 slides[index]={...slides[index],...patch};
 return validateDeck({...value,slides});
}
function numericEvidence(slide){
 const content=[slide.title,slide.body,slide.notes,...(slide.items||slide.design?.items||[]).flatMap(item=>[item.label,item.detail]),...(slide.rows||slide.design?.rows||[]).flat(),...(slide.sections||[]).flatMap(section=>[section.title,section.script])].join(' ');
 return [...new Set((content.match(/\d+(?:[.,]\d+)*/g)||[]).map(token=>token.replaceAll(',','')))].sort().join('|');
}
// A line boundary in the extracted text may separate two unrelated cells.
// Refuse ambiguous remapping rather than shifting translated numbers across columns.
function mapAreaText(slide,copy,protectData=true){
 const lines=copy.body.split('\n');
 let used=0;
 const areas=slide.regions.map(region=>{
  if(region.role==='title')return {...region,text:copy.title};
  const start=used;
  used+=region.text.split('\n').length;
  const text=lines.slice(start,used).join('\n');
  if(text.length>2000)throw new WorkflowError('The revised text exceeds the limit for this PowerPoint area.');
  return {...region,text};
 });
 if((used||copy.body)&&used!==lines.length)throw new WorkflowError('Keep the original line breaks for imported PowerPoint areas.');
 if(protectData){
  const numbers=value=>(value.match(/[+−-]?\d+(?:[.,]\d+)*[%％]?/g)||[]).map(token=>token.replaceAll(',','').replace('−','-').replace('％','%')).join('|');
  if(areas.some((area,i)=>numbers(area.text)!==numbers(slide.regions[i].text)))throw new WorkflowError('Keep numeric evidence in its original PowerPoint area.');
 }
 return areas;
}
function translatedData(design,slide){
 const {columns=[],rows=[],items=[]}=slide;
 const numbers=text=>(text.match(/[+−-]?\d+(?:[.,]\d+)*\s*[%％]?/g)||[]).map(n=>n.replace(/\s/g,'').replace('％','%').replace('−','-')).join('|');
 const changed=(a,b)=>numbers(a)!==numbers(b);
 if(columns.length!==(design.columns?.length||0)||rows.length!==(design.rows?.length||0)||rows.some((row,i)=>row.length!==design.rows[i].length)||items.length!==design.items.length)throw new WorkflowError('Translate every table column and row');
 const result={...design,columns,rows,items:items.map((item,i)=>({...design.items[i],...item}))};
 if(!supportsNativeData(result)||columns.some((c,i)=>changed(c,design.columns[i]))||rows.some((row,i)=>row.some((cell,j)=>changed(cell,design.rows[i][j])))||
   items.some((item,i)=>changed(item.label,design.items[i].label)||changed(item.detail,design.items[i].detail)))
  throw new WorkflowError('Keep the original numeric evidence in each cell and chart label.');
 return dataBody(result);
}
export function setLanguageVariant(value,variant){
 const deck=editable(value,['design','ready']),parsed=validateVariant(variant);
 if(parsed.slides.length!==deck.slides.length||parsed.slides.some((slide,index)=>slide.id!==deck.slides[index].id))throw new WorkflowError('A language edition must match every original slide in order');
 parsed.slides.forEach((slide,index)=>{
  const original=deck.slides[index];
  if(original.regions?.length)mapAreaText(original,slide);
  if((original.design?.items?.length||0)!==(slide.items?.length||0))throw new WorkflowError('Translate all design items in their original order');
  if(original.design?.nativeData)slide.body=translatedData(original.design,slide);
  else if(original.design?.columns&&(slide.columns?.length!==original.design.columns.length||(slide.rows?.length||0)!==(original.design.rows?.length||0)))throw new WorkflowError('Translate every table column and row');
  if((original.sections?.length||0)!==(slide.sections?.length||0)||slide.sections?.some((section,i)=>section.id!==original.sections[i].id))throw new WorkflowError('Translate every speaker section in its original order');
  if(numericEvidence(original)!==numericEvidence(slide))throw new WorkflowError('A translated edition must preserve the numeric evidence on each slide');
 });
 deck.workflow.variants=deck.workflow.variants.filter(entry=>entry.language!==parsed.language);deck.workflow.variants.push(parsed);return validateDeck(deck);
}
export function getLanguageVariant(value,language){
 const deck=editable(value,['design','ready']),edition=deck.workflow.variants.find(entry=>entry.language===language);if(!edition)throw new WorkflowError('Create or import this translated edition first');deck.id=globalThis.crypto.randomUUID();deck.revision=0;deck.title=edition.title;
 deck.slides=deck.slides.map((slide,index)=>{const translated=edition.slides[index],result={...slide,title:translated.title,body:translated.body,notes:translated.notes};if(slide.design?.nativeData)result.body=translatedData(slide.design,translated);
  if(slide.regions?.length)result.regions=mapAreaText(slide,result);
  if(result.design){result.design=clone(result.design);if(translated.items)result.design.items=result.design.items.map((item,i)=>({...item,...translated.items[i]}));if(translated.columns)result.design.columns=translated.columns;if(translated.rows)result.design.rows=translated.rows;if(translated.designText)Object.assign(result.design,translated.designText);}if(translated.sections&&slide.sections){
   const byId=new Map(translated.sections.map(section=>[section.id,section]));
   result.sections=slide.sections.map(section=>({...section,...byId.get(section.id)}));
  }return result;});delete deck.workflow;return validateDeck(deck);
}
export function applyAIOutline(value,answer,{replaceProposals=true}={}){
 const deck=editable(value,['outline']);if(!answer||!Array.isArray(answer.slides))throw new WorkflowError('AI outline must include slides');
 const slides=exactPageShape(validateOutline(answer.slides.map((slide,index)=>({...deck.workflow.outline[index],...slide,id:deck.workflow.outline[index]?.id||globalThis.crypto.randomUUID(),sourceIds:slide.sourceIds||deck.workflow.outline[index]?.sourceIds||[]})),compositionIds()));deck.title=answer.title||deck.title;deck.workflow.outline=slides;deck.workflow.engine='free-ai';
 if(replaceProposals)deck.workflow.proposals=[{id:'ai-synthesis',label:'AI synthesis',summary:'A synthesis of independent narrative and evidence proposals.',slides:clone(slides)}];
 if(slides.length!==deck.workflow.input.targetLength)throw new WorkflowError('AI outline does not match the requested slide count');if(outlineCoverage(deck.workflow).some(result=>!result.covered))throw new WorkflowError('AI outline omitted mandatory source material; the previous outline is retained');log(deck.workflow,'outline','Validated AI outline against the requested length and mandatory sources.');return validateDeck(deck);
}
export function applyAIDesign(value,answer,index,options={}){
 if(!answer||typeof answer!=='object'||Array.isArray(answer))throw new WorkflowError('AI design must be an object');
 let deck=editable(value,['design']);const designs=Array.isArray(answer.slides)?answer.slides:[answer],targets=index===undefined?deck.slides.map((_,i)=>i):[index];if(designs.length!==targets.length)throw new WorkflowError('AI design response has an unexpected slide count');
 const settings=normalizeRedesignOptions(options),keep=new Set(settings.keepFrom),take=new Set(settings.takeFrom);
 for(let i=0;i<targets.length;i++){const target=targets[i],old=deck.slides[target];if(!old)throw new WorkflowError('Slide not found');appendVersion(deck.workflow,old,'Before AI design');const proposal=designs[i];deck.slides[target]={...old,...(!keep.has('content')&&proposal.title!==undefined?{title:proposal.title}:{}),...(!keep.has('content')&&proposal.body!==undefined?{body:proposal.body}:{}),...(!keep.has('content')&&!keep.has('concept')&&proposal.notes!==undefined?{notes:proposal.notes}:{}),design:proposal.design?{...proposal.design,...(old.design?.image?{image:old.design.image}:{})}:clone(old.design)};
 if(old.image){
  if(!old.regions?.length){deck.slides[target]=old;continue;}
  const next=deck.slides[target];
  deck.slides[target]={...old,title:next.title,body:next.body,notes:next.notes,regions:mapAreaText(old,next)};
  continue;
 }
 if(old.design?.nativeData){
  const {title,notes}=deck.slides[target];
  deck.slides[target]={...old,title,notes};
  continue;
 }
 if(!proposal.design&&proposal.body!==undefined&&!keep.has('content'))deck.slides[target]=updateSlideBody(deck.slides[target],proposal.body);
 const design=deck.slides[target].design,plan=deck.workflow.outline.find(plan=>plan.id===old.id);
 if(!design)throw new WorkflowError('AI design must include a design composition for this legacy slide');
 if(keep.has('layout')||(plan?.pinned&&!settings.composition&&!settings.directives.some(directive=>['flowchart','icons','image','infographic','change-layout'].includes(directive))))design.composition=old.design?.composition||plan?.layout||'editorial';
 preserveDesign(design,old.design,keep);
 if(old.design?.pictureLayout&&(keep.has('layout')||!design.pictureLayout))design.pictureLayout=old.design.pictureLayout;
 if(settings.referenceImage&&take.has('images'))design.image=settings.referenceImage;else if(old.design?.image)design.image=old.design.image;else delete design.image;
 stampMetadata(design,deck.workflow.input);
 const knownNumbers=new Set((old.body+' '+old.notes+' '+deck.workflow.input.sources.map(source=>source.text).join(' ')).match(/-?\d+(?:\.\d+)?/g)||[]);
 for(const item of deck.slides[target].design?.items||[])if(item.value!==undefined&&!knownNumbers.has(String(item.value)))throw new WorkflowError('AI design introduced a numeric value absent from the supplied material');
 }
 deck.workflow.engine='free-ai';deck=reviewDeck(deck,{repair:true,only:deck.slides[index]?.id});
 for(const target of targets){
  const slide=deck.slides[target],before=value.slides[target];
  if(JSON.stringify(slide)===JSON.stringify(before))continue;
  const plan=deck.workflow.outline.find(p=>p.id===slide.id);
  if(plan)alignPlan(plan,slide,before);
  deck.workflow.variants=[];
 }
 if(deck.workflow.sourceCoverage.some(result=>!result.covered))throw new WorkflowError('AI design omitted mandatory source material; the previous design is retained');for(const target of targets)appendVersion(deck.workflow,deck.slides[target],'AI design');return validateDeck(deck);
}
