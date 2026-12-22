import {createDeck,createSlide,validateDeck} from './deck.js';
import {COMPOSITIONS,designSlide,reviewDesign} from './design.js';
import {WorkflowError,validateInput,validateOutline,validateVariant,imageData} from './workflow-schema.js';
const clone=value=>structuredClone(value);
const compositionIds=()=>COMPOSITIONS;
const normalize=text=>text.replace(/\s+/g,' ').trim().toLocaleLowerCase();
function log(workflow,stage,message){workflow.log.push({stage,message,at:new Date().toISOString()});workflow.log=workflow.log.slice(-50);}
function editable(deck,stages=['design']){const result=validateDeck(deck);if(!result.workflow||!stages.includes(result.workflow.stage))throw new WorkflowError(`This action requires the ${stages.join(' or ')} stage`);return result;}
function units(text){return String(text).split(/\n+|(?<=[。！？.!?])\s+|(?<=[。！？])/u).map(s=>s.trim()).filter(Boolean).flatMap(line=>{const out=[];for(let i=0;i<line.length;i+=1500)out.push(line.slice(i,i+1500));return out;});}
function materialUnits(input){return [...units(input.brief).map(text=>({text,sourceId:null})),...['must','reference'].flatMap(priority=>input.sources.filter(s=>s.priority===priority).flatMap(source=>units(source.text).map(text=>({text,sourceId:source.id}))))];}
function suggestLayout(text,index){
 if(/\b\d+(\.\d+)?\s*%|百分|成長|growth|revenue|metric|營收|指標/i.test(text))return 'metrics';
 if(/compare|versus|比較|優缺|選擇|方案/i.test(text))return 'comparison';
 if(/step|process|步驟|流程|首先|接著/i.test(text))return 'process';
 if(/roadmap|timeline|時程|里程碑|季度|月份/i.test(text))return 'timeline';
 return ['editorial','icon-grid','comparison'][index%3];
}
function makeOutline(input,ordered,style){
 const cover=input.targetLength>1,count=input.targetLength-(cover?1:0),groups=Array.from({length:count},()=>[]);
 ordered.forEach((unit,index)=>groups[Math.min(count-1,Math.floor(index*count/Math.max(1,ordered.length)))].push(unit));
 const title=(units(input.brief)[0]||input.sources[0]?.title||'Untitled presentation').slice(0,180),result=[];
 if(cover)result.push({id:globalThis.crypto.randomUUID(),title,intent:input.audience?`${input.audience} · ${input.purpose}`:input.purpose,keyPoints:[],visual:'diagram',imagePlan:'',diagramPlan:'A title with a concise purpose and author.',layout:'cover',pinned:true,sourceIds:[]});
 for(let i=0;i<count;i++){
  const group=groups[i],points=group.map(unit=>unit.text),heading=(points[0]||title).replace(/^#+\s*/,'').slice(0,120),sourceIds=[...new Set(group.map(unit=>unit.sourceId).filter(Boolean))];
  const imageSource=input.sources.find(source=>source.image&&sourceIds.includes(source.id)),layout=imageSource?'image':suggestLayout(points.join(' '),i);
  result.push({id:globalThis.crypto.randomUUID(),title:heading,intent:`${style}: ${heading}`,keyPoints:points,visual:imageSource?'image':'diagram',imagePlan:imageSource?`Use the supplied image unchanged: ${imageSource.title}`:`Use a relevant supplied image or licensed icon for ${heading}`,diagramPlan:`Use ${layout} to organize the supplied points. Keep all numbers unchanged.`,layout,pinned:false,sourceIds});
 }
 const assignedImages=new Set();
 for(const source of input.sources.filter(source=>source.priority==='must'&&source.image)){
  let target=result.find(slide=>slide.sourceIds.includes(source.id)&&!assignedImages.has(slide.id));
  if(!target)target=result.find(slide=>slide.layout!=='cover'&&!assignedImages.has(slide.id));
  if(!target)throw new WorkflowError('Add more slides to retain every mandatory image');
  if(!target.sourceIds.includes(source.id))target.sourceIds.push(source.id);
  assignedImages.add(target.id);target.imageSourceId=source.id;target.visual='image';target.layout='image';target.imagePlan=`Use the supplied image unchanged: ${source.title}`;
 }
 return validateOutline(result,compositionIds());
}
export function startWorkflow(value,theme='editorial'){
 const input=validateInput(value);if(!input.brief.trim()&&!input.sources.some(source=>source.text.trim()||source.image))throw new WorkflowError('Add a brief or source material');
 const all=materialUnits(input),pages=input.targetLength-(input.targetLength>1?1:0);
 if(all.length<pages){const phrases=all.flatMap(unit=>unit.text.split(/(?<=[,，;；:：])\s*/u).filter(Boolean).map(text=>({...unit,text})));if(phrases.length>=pages)all.splice(0,all.length,...phrases);}
 if(all.length<pages)throw new WorkflowError(`The source supports ${Math.max(1,all.length)} content pages. Add material or choose at most ${Math.max(1,all.length)+(input.targetLength>1?1:0)} slides.`);
 const strategies=[{id:'narrative',label:'Narrative',summary:'Follow the supplied material in its original order.',ordered:all},{id:'evidence',label:'Evidence first',summary:'Lead with mandatory evidence and numeric facts, then supporting context.',ordered:[...all].sort((a,b)=>Number(Boolean(b.sourceId&&input.sources.find(s=>s.id===b.sourceId)?.priority==='must'))-Number(Boolean(a.sourceId&&input.sources.find(s=>s.id===a.sourceId)?.priority==='must'))||Number(/\d/.test(b.text))-Number(/\d/.test(a.text)))},{id:'action',label:'Action first',summary:'Lead with decisions and actions, keeping all source content.',ordered:[...all].sort((a,b)=>Number(/next|action|should|must|plan|應|必須|建議|下一步|計畫/i.test(b.text))-Number(/next|action|should|must|plan|應|必須|建議|下一步|計畫/i.test(a.text)))}];
 const proposals=strategies.map(strategy=>({id:strategy.id,label:strategy.label,summary:strategy.summary,slides:makeOutline(input,strategy.ordered,strategy.label)})),deck=createDeck(proposals[0].slides[0].title,theme);
 deck.workflow={version:1,stage:'outline',engine:'local',input,proposals,selectedProposal:0,outline:clone(proposals[0].slides),reports:[],sourceCoverage:[],versions:{},variants:[],log:[]};
 log(deck.workflow,'outline','Created three rules-based proposals from the supplied material.');return validateDeck(deck);
}
export function selectProposal(value,index){const deck=editable(value,['outline']);if(!Number.isInteger(index)||!deck.workflow.proposals[index])throw new WorkflowError('Outline proposal not found');deck.workflow.outline=clone(deck.workflow.proposals[index].slides);deck.workflow.selectedProposal=index;deck.title=deck.workflow.outline[0].title;log(deck.workflow,'outline',`Selected ${deck.workflow.proposals[index].label}`);return validateDeck(deck);}
export function updateOutline(value,patch){const deck=editable(value,['outline']);if(!patch||typeof patch!=='object')throw new WorkflowError('Outline patch must be an object');if(patch.title!==undefined)deck.title=patch.title;if(patch.audience!==undefined)deck.workflow.input.audience=patch.audience;if(patch.slides!==undefined)deck.workflow.outline=validateOutline(patch.slides,compositionIds());return validateDeck(deck);}
export function availableLayouts(outline){const choices=outline?.visual==='image'?['image','editorial','comparison']:['editorial','comparison','process','timeline','metrics','bar-chart','table','icon-grid','cycle','hub','quote','section','cover'];return choices.map(id=>({id,label:id.replace(/-/g,' '),description:id==='image'?'A supplied image with editable caption and title':`Arrange editable content as ${id.replace(/-/g,' ')}`}));}
function outlineCoverage(workflow){const text=normalize(workflow.outline.flatMap(slide=>[slide.title,...slide.keyPoints]).join(' '));return workflow.input.sources.filter(source=>source.priority==='must').map(source=>({sourceId:source.id,covered:units(source.text).every(part=>text.includes(normalize(part)))&&(!source.image||workflow.outline.some(slide=>(slide.imageSourceId===source.id||(!slide.imageSourceId&&slide.sourceIds.includes(source.id)))&&slide.visual==='image')),missing:units(source.text).filter(part=>!text.includes(normalize(part)))}));}
function coverage(deck){const text=normalize(deck.slides.flatMap(slide=>[slide.title,slide.body,slide.notes,...(slide.design?.items||[]).flatMap(item=>[item.label,item.detail]),...(slide.design?.rows||[]).flat()]).join(' '));return deck.workflow.input.sources.filter(source=>source.priority==='must').map(source=>({sourceId:source.id,covered:units(source.text).every(part=>text.includes(normalize(part)))&&(!source.image||deck.slides.some(slide=>slide.image===source.image||slide.design?.image===source.image)),missing:[...units(source.text).filter(part=>!text.includes(normalize(part))),...(source.image&&!deck.slides.some(slide=>slide.image===source.image||slide.design?.image===source.image)?['Required source image is missing']:[])]}));}
function designFromPlan(plan,input){const slide={...createSlide(plan.title,plan.layout==='cover'?'title':plan.layout==='section'?'section':plan.layout==='quote'?'quote':'bullets'),id:plan.id,body:plan.keyPoints.join('\n'),notes:plan.intent,duration:60};slide.design=designSlide(slide,plan.layout);const source=input.sources.find(source=>source.image&&(plan.imageSourceId?source.id===plan.imageSourceId:plan.sourceIds.includes(source.id)));if(plan.visual==='image'&&source){slide.design.image=source.image;slide.design.caption=source.title;slide.design.composition='image';}if(plan.layout==='cover')slide.design.summary=[input.audience,input.author,input.reportDate].filter(Boolean).join(' · ');return slide;}
export function approveOutline(value){const deck=editable(value,['outline']);if(!deck.workflow.outline.length)throw new WorkflowError('The outline needs at least one slide');if(deck.workflow.outline.length!==deck.workflow.input.targetLength)throw new WorkflowError('Outline slide count must match the chosen length');const missing=outlineCoverage(deck.workflow).filter(result=>!result.covered);if(missing.length)throw new WorkflowError(`Mandatory source content is missing from the outline: ${missing.map(c=>deck.workflow.input.sources.find(s=>s.id===c.sourceId)?.title).join(', ')}`);deck.slides=deck.workflow.outline.map(plan=>designFromPlan(plan,deck.workflow.input));deck.workflow.stage='design';deck.workflow.versions={};log(deck.workflow,'design','Approved outline and composed editable slide designs.');let result=reviewDeck(deck,{repair:true});for(let i=0;i<result.slides.length;i++)result=saveSlideVersion(result,i,'Initial design');return result;}
function normalizeIssue(issue){return typeof issue==='string'?{code:'design',severity:'warning',message:issue}:{code:String(issue.code||'design'),severity:issue.severity==='error'?'error':'warning',message:String(issue.message||issue.code||'Review the slide')};}
export function reviewDeck(value,{repair=false}={}){
 const deck=editable(value,['design','ready']);
 for(const slide of deck.slides){
  if(repair&&!slide.notes.trim())slide.notes=slide.body;
  const plan=deck.workflow.outline.find(item=>item.id===slide.id);
  if(repair&&slide.design&&!plan?.pinned){
   let best=reviewDesign(slide);const candidates=['editorial','table'].filter(composition=>composition!==slide.design.composition);
   for(const composition of candidates){
    if(best.pass)break;
    const candidate={...slide,design:{...slide.design,composition}};
    const result=reviewDesign(candidate);
    if(result.issues.filter(issue=>issue.severity==='error').length<best.issues.filter(issue=>issue.severity==='error').length){slide.design=candidate.design;best=result;log(deck.workflow,'repair',`Changed slide ${deck.slides.indexOf(slide)+1} to ${composition} after checking text fit.`);}
   }
  }
 }
 deck.workflow.reports=deck.slides.map(slide=>{const review=reviewDesign(slide),issues=[...(review.issues||[]).map(normalizeIssue),...(deck.workflow.reports.find(report=>report.slideId===slide.id)?.issues||[]).filter(issue=>issue.code==='visual-review')];if(!slide.title.trim())issues.push({code:'missing-title',severity:'error',message:'Add a slide title.'});if(slide.body.length>5000)issues.push({code:'dense-content',severity:'warning',message:'Split dense content across additional slides or move detail into speaker notes.'});return {slideId:slide.id,passed:!issues.some(issue=>issue.severity==='error'),issues};});
 deck.workflow.sourceCoverage=coverage(deck);
 for(const result of deck.workflow.sourceCoverage.filter(result=>!result.covered)){const report=deck.workflow.reports[0];if(report){report.passed=false;report.issues.push({code:'missing-source',severity:'error',message:`Required source is incomplete: ${deck.workflow.input.sources.find(source=>source.id===result.sourceId)?.title}`});}}
 log(deck.workflow,'review',`Reviewed ${deck.slides.length} slides; ${deck.workflow.reports.filter(report=>!report.passed).length} blocking reports.`);return validateDeck(deck);
}
export function saveSlideVersion(value,index,label=''){const deck=editable(value,['design','ready']),slide=deck.slides[index];if(!slide)throw new WorkflowError('Slide not found');const entries=deck.workflow.versions[slide.id]||[];entries.push({id:globalThis.crypto.randomUUID(),label:label||`Version ${entries.length+1}`,savedAt:new Date().toISOString(),slide:clone(slide)});deck.workflow.versions[slide.id]=entries.slice(-10);return validateDeck(deck);}
export function restoreSlideVersion(value,index,versionId){const deck=editable(value,['design']),slide=deck.slides[index];if(!slide)throw new WorkflowError('Slide not found');const version=(deck.workflow.versions[slide.id]||[]).find(entry=>entry.id===versionId);if(!version)throw new WorkflowError('Slide version not found');deck.slides[index]=clone(version.slide);log(deck.workflow,'design',`Restored ${version.label} on slide ${index+1}.`);return reviewDeck(deck);}
/** @param {any} value @param {number} index @param {{composition?:string,comment?:string,directives?:string[],keepLayout?:boolean,keepContent?:boolean,referenceImage?:string}} [options] */
export function redesignSlide(value,index,options={}){
 let deck=editable(value,['design']);const current=deck.slides[index];if(!current)throw new WorkflowError('Slide not found');
 const composition=options.keepLayout?current.design?.composition:(options.composition||((options.directives||[]).includes('flowchart')?'process':(options.directives||[]).includes('icons')?'icon-grid':(options.directives||[]).includes('image')?'image':undefined)||'editorial');
 if(!compositionIds().includes(composition))throw new WorkflowError('Unknown design composition');
 deck=saveSlideVersion(deck,index,'Before redesign');const slide=deck.slides[index];let design=designSlide(slide,composition);
 if(options.referenceImage)design.image=imageData(options.referenceImage);else if(current.design?.image)design.image=current.design.image;
 if(composition==='image'&&!design.image)throw new WorkflowError('Add an image before choosing the image composition');
 if((options.directives||[]).includes('less-text')){const points=units(slide.body);slide.notes=[slide.notes,slide.body].filter(Boolean).join('\n\n');slide.body=points.map(point=>point.split(/[，,;；]/)[0]).join('\n');design={...designSlide(slide,composition),...(design.image?{image:design.image}:{})};}
 slide.design=design;const instruction=String(options.comment||'').slice(0,1000);log(deck.workflow,'design',`Redesigned slide ${index+1} as ${composition}${instruction?`: ${instruction}`:''}.`);deck=reviewDeck(deck,{repair:true});return saveSlideVersion(deck,index,'Redesign');
}
export function finalizeWorkflow(value){const deck=reviewDeck(editable(value,['design']),{repair:false});if(deck.workflow.reports.some(report=>!report.passed))throw new WorkflowError('Resolve blocking design or source-coverage issues before finalizing');deck.workflow.stage='ready';log(deck.workflow,'ready','Finalized the reviewed slide designs for presentation.');return validateDeck(deck);}
export function reopenWorkflow(value){const deck=editable(value,['ready','design']);deck.workflow.stage='design';log(deck.workflow,'design','Reopened the finalized design.');return validateDeck(deck);}
function numericEvidence(slide){
 const content=[slide.title,slide.body,slide.notes,...(slide.items||slide.design?.items||[]).flatMap(item=>[item.label,item.detail]),...(slide.rows||slide.design?.rows||[]).flat(),...(slide.sections||[]).flatMap(section=>[section.title,section.script])].join(' ');
 return [...new Set((content.match(/\d+(?:[.,]\d+)*/g)||[]).map(token=>token.replaceAll(',','')))].sort().join('|');
}
export function setLanguageVariant(value,variant){
 const deck=editable(value,['design','ready']),parsed=validateVariant(variant);
 if(parsed.slides.length!==deck.slides.length||parsed.slides.some((slide,index)=>slide.id!==deck.slides[index].id))throw new WorkflowError('A language edition must match every original slide in order');
 parsed.slides.forEach((slide,index)=>{
  const original=deck.slides[index];
  if((original.design?.items?.length||0)!==(slide.items?.length||0))throw new WorkflowError('Translate all design items in their original order');
  if(original.design?.columns&&(slide.columns?.length!==original.design.columns.length||slide.rows?.length!==original.design.rows?.length))throw new WorkflowError('Translate every table column and row');
  if((original.sections?.length||0)!==(slide.sections?.length||0)||slide.sections?.some((section,i)=>section.id!==original.sections[i].id))throw new WorkflowError('Translate every speaker section in its original order');
  if(numericEvidence(original)!==numericEvidence(slide))throw new WorkflowError('A translated edition must preserve the numeric evidence on each slide');
 });
 deck.workflow.variants=deck.workflow.variants.filter(entry=>entry.language!==parsed.language);deck.workflow.variants.push(parsed);return validateDeck(deck);
}
export function getLanguageVariant(value,language){
 const deck=editable(value,['design','ready']),edition=deck.workflow.variants.find(entry=>entry.language===language);if(!edition)throw new WorkflowError('Create or import this translated edition first');deck.id=globalThis.crypto.randomUUID();deck.revision=0;deck.title=edition.title;
 deck.slides=deck.slides.map((slide,index)=>{const translated=edition.slides[index],result={...slide,title:translated.title,body:translated.body,notes:translated.notes};if(result.design){result.design=clone(result.design);if(translated.items)result.design.items=result.design.items.map((item,i)=>({...item,...translated.items[i]}));if(translated.columns)result.design.columns=translated.columns;if(translated.rows)result.design.rows=translated.rows;if(translated.designText)Object.assign(result.design,translated.designText);}if(translated.sections)result.sections=slide.sections.map((section,i)=>({...section,...translated.sections[i]}));return result;});delete deck.workflow;return validateDeck(deck);
}
export function applyAIOutline(value,answer,{replaceProposals=true}={}){
 const deck=editable(value,['outline']);if(!answer||!Array.isArray(answer.slides))throw new WorkflowError('AI outline must include slides');
 const slides=validateOutline(answer.slides.map((slide,index)=>({...deck.workflow.outline[index],...slide,id:deck.workflow.outline[index]?.id||globalThis.crypto.randomUUID(),sourceIds:slide.sourceIds||deck.workflow.outline[index]?.sourceIds||[]})),compositionIds());deck.title=answer.title||deck.title;deck.workflow.outline=slides;deck.workflow.engine='free-ai';
 if(replaceProposals)deck.workflow.proposals=[{id:'ai-synthesis',label:'AI synthesis',summary:'A synthesis of independent narrative and evidence proposals.',slides:clone(slides)}];
 if(slides.length!==deck.workflow.input.targetLength)throw new WorkflowError('AI outline does not match the requested slide count');if(outlineCoverage(deck.workflow).some(result=>!result.covered))throw new WorkflowError('AI outline omitted mandatory source material; the previous outline is retained');log(deck.workflow,'outline','Validated AI outline against the requested length and mandatory sources.');return validateDeck(deck);
}
export function applyAIDesign(value,answer,index){
 let deck=editable(value,['design']);const designs=Array.isArray(answer.slides)?answer.slides:[answer],targets=index===undefined?deck.slides.map((_,i)=>i):[index];if(designs.length!==targets.length)throw new WorkflowError('AI design response has an unexpected slide count');
 for(let i=0;i<targets.length;i++){const target=targets[i],old=deck.slides[target];if(!old)throw new WorkflowError('Slide not found');deck=saveSlideVersion(deck,target,'Before AI design');const proposal=designs[i];deck.slides[target]={...old,...(proposal.title!==undefined?{title:proposal.title}:{}),...(proposal.body!==undefined?{body:proposal.body}:{}),...(proposal.notes!==undefined?{notes:proposal.notes}:{}),design:proposal.design?{...proposal.design,...(old.design?.image?{image:old.design.image}:{})}:old.design};
 const knownNumbers=new Set((old.body+' '+old.notes+' '+deck.workflow.input.sources.map(source=>source.text).join(' ')).match(/-?\d+(?:\.\d+)?/g)||[]);
 for(const item of deck.slides[target].design?.items||[])if(item.value!==undefined&&!knownNumbers.has(String(item.value)))throw new WorkflowError('AI design introduced a numeric value absent from the supplied material');
 }
 deck.workflow.engine='free-ai';deck=reviewDeck(deck,{repair:true});if(deck.workflow.sourceCoverage.some(result=>!result.covered))throw new WorkflowError('AI design omitted mandatory source material; the previous design is retained');for(const target of targets)deck=saveSlideVersion(deck,target,'AI design');return validateDeck(deck);
}
