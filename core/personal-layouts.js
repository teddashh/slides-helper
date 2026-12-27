import {COMPOSITIONS,designSlide,reviewDesign} from './design.js';
import {updateOutline} from './workflow.js';
const format='slides-helper/layouts-v1';

// A template is deliberately a small allowlist, never a copy of a project.
function validate(value,themes){
 const layouts=value?.layouts;
 if(value?.format!==format||Object.keys(value).length!==3||!themes.some(t=>t.id===value.theme)||
    !Array.isArray(layouts)||!layouts.length||layouts.length>200||!layouts.every(id=>COMPOSITIONS.includes(id)))
   throw new Error('請選擇簡報小幫手的版型檔。 / Choose a Slides Helper layout file.');
 return {format,theme:value.theme,layouts};
}
export function layoutTemplate(deck,themes){
 const layouts=deck.slides.map(slide=>{
  if(slide.image)return 'image';
  return slide.design?.composition||({title:'cover',split:'comparison',quote:'quote',section:'section'})[slide.layout]||'editorial';
 });
 return validate({format,theme:deck.theme,layouts},themes);
}
export function readTemplate(text,themes){
 if(typeof text!=='string'||text.length>8192)throw new Error('版型檔過大。 / Layout file is too large.');
 let value;
 try{value=JSON.parse(text);}catch{throw new Error('無法讀取版型檔。 / Invalid layout file.');}
 return validate(value,themes);
}

function fits(plan,layout){
 if(['cover','image','section'].includes(layout))return false;
 const body=plan.keyPoints.join('\n'),count=plan.keyPoints.length;
 if(layout==='table'&&!body.includes('|')||layout==='quote'&&count>2)return false;
 const slide={title:plan.title,body};
 const design=designSlide(slide,layout);
 if(layout==='metrics'&&!design.items.every(item=>Number.isFinite(item.value)))return false;
 if(layout==='table'&&(!design.rows||design.rows.length!==count-1||design.rows.some(row=>row.length!==design.columns.length)))return false;
 return reviewDesign({...slide,design}).pass;
}

// Align body slides by their role rather than applying a cover to page one of
// a one-page report. Never substitute a sample's text for missing content.
export function planWithTemplate(draft,template){
 if(draft.workflow?.stage!=='outline')throw new Error('Open the outline before applying a layout.');
 const body=template.layouts.filter(id=>!['cover','image','section'].includes(id));
 let position=0;
 const slides=draft.workflow.outline.map(plan=>{
  if(plan.visual==='image'||['cover','section'].includes(plan.layout)||!body.length)return plan;
  const layout=body[position++%body.length];
  return plan.pinned||!fits(plan,layout)?plan:{...plan,layout};
 });
 const next=updateOutline(draft,{slides});
 next.theme=next.brand?.theme||template.theme;
 return next;
}
