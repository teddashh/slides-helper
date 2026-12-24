import {validateDeck} from './deck.js';
import {replaceWorkflowSlides,saveSlideVersion,syncItemText} from './workflow.js';
import {WorkflowError} from './workflow-schema.js';

// Keep speaker timings, rehearsal sections, drawings, sources and project settings local.
const fields=['title','body','notes','layout','design','icons','image','regions','lockedRegions'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const geometry=slide=>slide.regions?.map(({text:_text,...region})=>region);
const layout=slide=>[slide.layout,slide.design?.composition,slide.design?.pictureLayout];

/** Review exactly what the studio would import, in the local reading order. */
export function compareRevision(value,revision){
 const current=validateDeck(value),incoming=validateDeck(revision);
 if(!current.workflow||current.workflow.stage==='outline'||current.id!==incoming.id||incoming.workflow?.stage==='outline'){
  throw new WorkflowError('Select a revision of this project.');
 }
 const byId=new Map(incoming.slides.map(s=>[s.id,s]));
 if(byId.size!==current.slides.length||current.slides.some(slide=>!byId.has(slide.id))){
  throw new WorkflowError('Slide IDs differ. Import this revision as a separate deck.');
 }
 const changes=[];
 for(const [index,before] of current.slides.entries()){
  const id=before.id,proposal=byId.get(id),after={...before};
  for(const field of fields){
   if(proposal[field]===undefined)delete after[field];
   else after[field]=proposal[field];
  }
  syncItemText(after,before);
  const changed=fields.filter(field=>!same(before[field],after[field]));
  if(!changed.length)continue;
  const plan=current.workflow.outline.find(p=>p.id===id);
  const locked=Boolean(plan?.pinned&&!same(layout(before),layout(after)))||
   before.image!==after.image||before.lockedRegions!==after.lockedRegions||!same(geometry(before),geometry(after));
  // The offline editor snapshots the pre-edit slide. Missing or divergent
  // ancestry requires the author's explicit per-page overwrite decision.
  const baseline=incoming.workflow?.versions[id]?.findLast(entry=>entry.label==='Before AI design')?.slide;
  const conflict=!baseline||!fields.every(field=>same(baseline[field],before[field]));
  changes.push({id,index,before,after,fields:changed,locked,conflict});
 }
 return changes;
}

/** Apply one atomic choice set. No incoming metadata can approve or unblock a page. */
export function acceptRevision(value,revision,selected,overrides=[]){
 const choices=new Set(selected);
 const accepted=compareRevision(value,revision).filter(change=>choices.has(change.id));
 if(!accepted.length||accepted.length!==choices.size)throw new WorkflowError('Select changed slides to apply.');
 if(accepted.some(change=>change.locked))throw new WorkflowError('A selected change modifies a locked layout or imported background.');
 if(accepted.some(change=>change.conflict&&!overrides.includes(change.id)))throw new WorkflowError('Resolve each selected slide conflict first.');
 let deck=value;
 const slides=value.slides.slice();
 for(const {index,after} of accepted){
  deck=saveSlideVersion(deck,index,'Before agent revision');
  slides[index]=after;
 }
 const next=replaceWorkflowSlides(deck,slides);
 if(next.workflow.sourceCoverage.some(s=>!s.covered))throw new WorkflowError('The proposed edits hide required sources. The original is unchanged.');
 return next;
}
