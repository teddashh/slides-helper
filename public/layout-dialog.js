import {brandTheme} from './core/brand.js';
import {layoutTemplate,readTemplate,planWithTemplate} from './core/personal-layouts.js';
import {approveOutline} from './core/workflow.js';
import {compositionLabel} from './core/design.js';
import {renderSlide,themeName} from './render.js';

export function compareLayouts({source,library,examples,themes,language,make,tr,apply,getDeck}){
 const dialog=make('dialog','','style-gallery');
 dialog.id='layout-dialog';dialog.ariaLabel=tr('沿用我的版型','Reuse a layout');
 const head=make('div','','studio-head'),cancel=make('button',tr('返回大綱','Back to outline'));
 head.append(make('h2',dialog.ariaLabel),cancel);cancel.onclick=()=>dialog.close();
 const explanation=make('p',tr('預覽使用本次大綱。只沿用主題與構圖順序，保留鎖定頁、原圖與不適合變更的版面。','Preview your current outline. Reuse the theme and layout sequence. Keep pinned pages, assigned photos and incompatible layouts.'));
 const fields=make('div','','layout-sources'),select=make('select'),file=make('input');
 const decks=[];
 const group=(name,candidates,example=false)=>{
  const choices=make('optgroup');choices.label=name;
  for(const d of candidates){
   const theme=themes.find(t=>t.id===d.theme);
   if(!theme||!d.slides?.length||d.id===source.id||d.workflow?.stage==='outline')continue;
   const option=make('option',example?themeName(theme,language):d.title.slice(0,64));
   option.value=String(decks.length);decks.push(d);choices.append(option);
  }
  if(choices.children.length)select.append(choices);
 };
 group(tr('我的簡報','My decks'),library);
 group(tr('內建範例','Examples'),examples,true);
 select.id='layout-source';file.id='layout-file';file.type='file';file.accept='.json,application/json';
 const label=make('label',tr('選擇一份簡報','Choose a deck')),upload=make('label',tr('或開啟版型檔','Or load a layout file'));
 label.append(select);upload.append(file);fields.append(label,upload);
 const status=make('p','','small');status.setAttribute('aria-live','polite');
 const error=make('p','','danger');error.setAttribute('role','alert');
 const grid=make('div','','style-options'),use=make('button',tr('將版型套用至大綱','Apply to this outline'),'primary');
 use.id='use-layouts';grid.id='layout-previews';
 const footer=make('div','','studio-head');footer.append(status,use);
 dialog.append(head,explanation,fields,error,footer,grid);
 const original=getDeck();
 let next=null,request=0;
 function reset(){
  next=null;use.disabled=true;status.textContent=error.textContent='';grid.replaceChildren();
 }
 function preview(template){
  const candidate=planWithTemplate(source,template);
  const composed=approveOutline(candidate),theme=brandTheme(themes.find(t=>t.id===template.theme),composed.brand);
  let changed=0;
  for(const [i,slide] of composed.slides.entries()){
   const old=source.workflow.outline[i],layout=slide.design.composition;
   const card=make('section'),frame=make('div','','slide-frame');
   renderSlide(frame,slide,theme,i,composed.slides.length,composed.title);
   if(old.layout!==layout)changed++;
   const note=old.pinned?tr(' · 已鎖定',' · pinned'):old.layout===layout?tr(' · 保留',' · kept'):'';
   card.append(frame,make('p',`${i+1} · ${compositionLabel(layout,language)}${note}`,'small'));grid.append(card);
  }
  status.textContent=themeName(theme,language)+tr(` · ${changed} 頁變更構圖`,` · Layout changes on ${changed} slides`);
  next=candidate;use.disabled=false;
 }
 select.onchange=()=>{
  request++;reset();file.value='';
  if(select.value==='')return;
  try{preview(layoutTemplate(decks[Number(select.value)],themes));}catch(e){error.textContent=e.message;}
 };
 file.onchange=async()=>{
  const picked=file.files[0];if(!picked)return;
  const ticket=++request;
  select.selectedIndex=-1;reset();
  try{
   if(picked.size>8192)throw new Error(tr('請選擇 8 KB 以內的版型檔。','Choose a layout file up to 8 KB.'));
   const text=await picked.text();
   if(ticket===request&&dialog.open)preview(readTemplate(text,themes));
  }catch(e){if(ticket===request)error.textContent=e.message;}
 };
 use.onclick=()=>{
  if(!next)return;
  if(getDeck()!==original){reset();error.textContent=tr('大綱已變更，請重新開啟。','Outline changed. Open the comparison again.');return;}
  dialog.close();apply(next);
 };
 document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();select.onchange();
}
