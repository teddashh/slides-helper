import {compositionLabel} from './core/design.js';
import {renderSlide} from './render.js';
import {changedFields,readPageHistory,removedPages,PAGE_LIMIT} from './storage.js';

const labels={
 title:['標題','Title'],body:['內文','Body'],layout:['版面','Layout'],design:['設計','Design'],
 notes:['講稿','Notes'],duration:['時間','Timing'],icons:['圖示','Icons'],sections:['講稿段落','Sections'],
 drawings:['畫記','Ink'],image:['背景','Background'],photo:['圖片','Photo'],regions:['文字區塊','Text regions'],
 lockedRegions:['鎖定區塊','Locked regions'],removed:['移除頁面','Deleted']
};
function element(tag,text='',className=''){
 const node=document.createElement(tag);
 node.textContent=text;node.className=className;
 return node;
}
function visibleValue(slide,key,language){
 const value=slide[key];
 switch(key){
 case 'sections':return value?.map(s=>s.title+' · '+s.duration+'s\n'+s.script).join('\n');
 case 'icons':return value?.map(icon=>icon.icon.split('/').at(-1)).join(', ');
 case 'regions':return value?.map(area=>area.text).join('\n');
 case 'drawings':return value.length;
 case 'duration':return value+'s';
 case 'image':case 'photo':return;
 case 'design':return value&&[compositionLabel(value.composition,language),value.eyebrow,value.summary,
  ...value.items.map(item=>[item.label,item.detail,item.value,item.icon].filter(x=>x!=null&&x!=='').join(' · ')),
  value.columns?.join(' · '),...value.rows?.map(row=>row.join(' · '))||[]].filter(Boolean).join('\n');
 default:return typeof value==='object'?undefined:value;
 }
}

export function setupPageHistory({database,getDeck,getSelected,getTheme,getLanguage,waitForSave,restore,notify}){
 const tr=(zh,en)=>getLanguage()==='zh'?zh:en;
 const label=key=>labels[key]?.[getLanguage()==='zh'?0:1]||key;
 const title=()=>tr('此頁修改紀錄','Slide change log');
 const button=element('button',title());
 button.id='page-history';
 document.getElementById('version-list').closest('label').before(button);
 document.getElementById('language').parentElement.addEventListener('click',()=>{button.textContent=title();});
 button.onclick=()=>open(getSelected());
 async function open(index,refresh=null){
  if(!database)return notify(tr('瀏覽器儲存空間無法使用。','Browser storage is unavailable.'));
  const deck=getDeck(),current=deck?.slides[index];
  if(!current||document.getElementById('page-history-dialog'))return;
  const dialog=element('dialog','','style-gallery'),main=element('div','','page-summary');
  dialog.id='page-history-dialog';dialog.ariaLabel=title();
  const head=element('div','','studio-head'),close=element('button',tr('關閉','Close'));
  head.append(element('h2',title()),close);close.onclick=()=>dialog.close();
  dialog.append(head,main);document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  main.textContent=tr('讀取中…','Loading…');dialog.showModal();
  const fail=()=>{main.textContent=tr('讀取紀錄失敗，請重新開啟。','Could not read slide history. Reopen to retry.');};
  const stale=()=>{dialog.close();notify(tr('簡報已變更，請重新開啟紀錄。','The deck changed. Reopen the log.'));};
  try{
   await waitForSave();
   if(!dialog.open)return;
   if(getDeck()!==deck)return stale();
   const pages=refresh?[]:(await removedPages(database,deck.id)).filter(p=>!deck.slides.some(s=>s.id===p.id));
   const details=element('section'),pageChoice=element('select');
   pageChoice.ariaLabel=tr('選擇本頁或已刪除頁面','Current or deleted slide');
   pageChoice.add(new Option(`${index+1} · ${current.title}`,current.id));
   for(const p of pages)pageChoice.add(new Option(tr('已刪除','Deleted')+` · ${p.index+1} · ${p.title}`,p.id));
   main.replaceChildren(element('p',tr(
    `自動保留此裝置上最近 ${PAGE_LIMIT} 次修改前的內容，大型圖片與畫記可能縮短紀錄。使用目前主題預覽，還原只會影響這一頁。`,
    `Keeps up to ${PAGE_LIMIT} previous versions on this device. Large images and ink may shorten history. Preview uses the current theme. Restoring affects only this slide.`
   ),'small'));
   if(pages.length)main.append(pageChoice);
   main.append(details);
   async function load(){
    const id=pageChoice.value;
    details.replaceChildren();
    const rows=await readPageHistory(database,deck.id,id);
    if(!dialog.open||pageChoice.value!==id)return;
    if(!rows.length){details.textContent=tr('這一頁還沒有修改紀錄。','This slide has no changes yet.');return;}
    const active=id===current.id?current:null;
    const select=element('select'),preview=element('div','','page-compare'),actions=element('div','','workflow-actions');
    select.ariaLabel=tr('修改時間與項目','Time and changes');
    const locale=getLanguage()==='zh'?'zh-TW':'en-US';
    const date=new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'medium'});
    for(const [n,row] of rows.entries())select.add(new Option(date.format(row.at)+' · '+row.fields.map(label).join(' / '),String(n)));
    const use=element('button',active?tr('只還原這一頁','Restore just this slide'):tr('放回已刪除的頁面','Recover deleted slide'),'primary');
    actions.append(use);
    function compare(){
     const {slide,index:prior}=rows[select.selectedIndex];
     const slot=active?index:Math.min(prior,deck.slides.length);
     const fields=changedFields(slide,active);
     use.disabled=!fields.length;
     const pair=element('div','','page-pair');
     preview.replaceChildren(pair);
     for(const page of [slide,active]){
      if(!page)continue;
      const caption=page===active?tr('目前內容','Current'):tr('修改前','Before change');
      const figure=element('div'),frame=element('div','','slide-frame');
      figure.append(element('strong',caption),frame);pair.append(figure);
      renderSlide(frame,page,getTheme(),slot,deck.slides.length+(active?0:1),deck.title);
     }
     if(!fields.length)preview.append(element('p',tr('已與目前內容相同。','Already matches the current slide.')));
     else if(active){
      preview.append(element('p',tr('與目前版本的差異','Compared with current')+' · '+fields.map(label).join(' / '),'small'));
      for(const key of fields){
       const before=visibleValue(slide,key,getLanguage()),after=visibleValue(active,key,getLanguage());
       if(before===after)continue;
       const change=element('div');
       change.append(element('strong',label(key)),element('del',before??'—'),element('ins',after??'—'));
       preview.append(change);
      }
     }
     use.onclick=()=>{
      if(getDeck()!==deck)return stale();
      const slides=deck.slides.slice();
      slides.splice(slot,active?1:0,slide);
      if(restore(slides,slot))refresh?.();
      dialog.close();
     };
    }
    select.onchange=compare;
    details.replaceChildren(select,preview,actions);
    compare();
   }
   pageChoice.onchange=()=>load().catch(fail);
   await load();
  }catch{fail();}
 }
 return open;
}
