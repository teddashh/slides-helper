import {LIMITS,validateDeck} from './deck.js';
import {brandTheme} from './brand.js';
import {composeSlide,reviewDesign,sameProofContent} from './design.js';
import {adoptWorkflow} from './workflow.js';
import {WORKFLOW_LIMITS,WorkflowError} from './workflow-schema.js';

// The suggested cut uses only slide content. Never rank by a presenter's private notes.
const profiles={
 executive_report:{limit:3,lead:/決策|決議|結論|建議|核准|decision|recommend|approv|conclusion/i,detail:/預算|營收|成本|效益|風險|budget|revenue|cost|impact|risk|ROI/i,layout:'comparison'},
 project_report:{limit:6,lead:/進度|里程碑|時程|成果|progress|milestone|status|results?/i,detail:/風險|阻礙|下一步|行動|risk|blocker|next steps?|action/i,layout:'editorial'},
 training:{limit:WORKFLOW_LIMITS.slides,lead:/步驟|操作|練習|示範|how to|steps?|exercise|demo/i,detail:/範例|教學|流程|入門|example|tutorial|process|intro/i,layout:'process'}
};
function profile(purpose){
 if(!Object.hasOwn(profiles,purpose))throw new WorkflowError('Unknown presentation purpose');
 return profiles[purpose];
}

/** Recommend one-based page numbers. Keep original sequence except for a decision up front. */
export function suggestPages(slides,purpose,count){
 const {limit,lead,detail}=profile(purpose);
 const max=Math.min(slides.length,WORKFLOW_LIMITS.slides);
 count??=Math.min(max,limit);
 if(!Number.isInteger(count)||count<1||count>max)throw new WorkflowError('Invalid page count');
 const ranked=slides.map(({title,body,layout,design},i)=>{
  const cover=i===0&&(design?design.composition==='cover':layout==='title');
  const score=cover&&count>1?10:lead.test(title)?6:detail.test(title)?5:lead.test(body)?3:detail.test(body)?2:0;
  return {page:i+1,score};
 }).sort((a,b)=>b.score-a.score).slice(0,count);
 if(purpose!=='executive_report')ranked.sort((a,b)=>a.page-b.page);
 return ranked.map(item=>item.page);
}

// Limit reflow to plain text. Positioned art, speaker ink and native data depend on geometry.
export function editionSlide(slide,purpose,format,brand){
 if(format==='original'||slide.image||slide.photo||slide.regions?.length||slide.drawings.length||slide.icons?.length||
   slide.design?.image||slide.design?.nativeData||!['bullets','split'].includes(slide.layout))return slide;
 const composition=profile(purpose).layout;
 const theme=brandTheme({},brand);
 const before=composeSlide(slide,theme),{items}=before.source;
 if(!['editorial','comparison'].includes(before.composition)||before.composition===composition||
    items.length<2||items.length>5||items.some(item=>item.icon||item.value!==undefined))return slide;
 const candidate={...slide,layout:composition==='comparison'?'split':'bullets',design:{...before.source,composition}};
 const after=composeSlide(candidate,theme);
 return reviewDesign(after).pass&&sameProofContent(before,after)?candidate:slide;
}

export function editionTitle(title,audience){
 const suffix=' · '+audience.trim();
 return title.slice(0,LIMITS.title-suffix.length).replace(/[\uD800-\uDBFF]$/,'')+suffix;
}

export function createEdition(value,{audience,purpose,pages,format='adapt'}){
 const source=validateDeck(value);
 profile(purpose);
 if(typeof audience!=='string'||!audience.trim()||audience.length>100)throw new WorkflowError('Enter an audience of up to 100 characters');
 if(!['original','adapt'].includes(format))throw new WorkflowError('Invalid layout choice');
 if(!Array.isArray(pages)||!pages.length||pages.length>WORKFLOW_LIMITS.slides||new Set(pages).size!==pages.length||
    pages.some(page=>!Number.isInteger(page)||page<1||page>source.slides.length))throw new WorkflowError('Choose unique pages from this presentation');
 // Start review afresh. Omitted pages must not be recoverable via proposals, versions or raw sources.
 const {workflow,...base}=source;
 delete base.finalized;
 const slides=pages.map(page=>editionSlide(source.slides[page-1],purpose,format,source.brand));
 const copy=adoptWorkflow({...base,slides,id:crypto.randomUUID(),revision:0,title:editionTitle(source.title,audience)});
 const input=copy.workflow.input;
 Object.assign(input,{audience:audience.trim(),purpose});
 for(const key of ['language','author','reportDate','confidential','footer']){
  if(workflow)input[key]=workflow.input[key];
 }
 copy.workflow.log.push({stage:'edition',at:new Date().toISOString(),
  message:`Source ${source.id} r${source.revision} · ${purpose} · ${format} · pages ${pages.join(',')}`});
 return validateDeck(copy);
}
