import {renderSlide} from './render.js';
import {readRevision} from './core/read-revision.js';
import {compareRevision,acceptRevision} from './core/revision.js';

export function openRevisionDialog({make,tr,getDeck,getTheme,apply}){
 const original=getDeck(),snapshot=JSON.stringify(original);
 const dialog=make('dialog','','style-gallery'),header=make('div','','studio-head');
 dialog.id='revision-dialog';
 dialog.ariaLabel=tr('比較 AI 改稿','Compare agent revision');
 const close=make('button',tr('取消','Cancel'),'quiet');
 close.onclick=()=>dialog.close();
 const submit=make('button','','primary'),choices=new Set(),overrides=new Set();
 submit.id='revision-apply';
 const controls=make('div','','review-actions');
 controls.append(close,submit);
 header.append(make('h2',dialog.ariaLabel),controls);
 const field=make('label',tr('匯入這份作品的改稿 JSON 或交接 ZIP','Open a revised JSON or agent ZIP for this deck'));
 const file=make('input');
 file.id='revision-input';file.type='file';file.accept='.zip,.json';
 field.append(file);
 const intro=make('div','','revision-intro');
 const status=make('p'),error=make('p','','danger'),pages=make('div');
 status.role='status';error.role='alert';
 intro.append(field,make('p',tr('只在本機讀取。勾選要採用的頁面，其他頁面、主題、來源與演練設定保持原樣。採用前會儲存舊版，翻譯版本須重新建立。','Files stay local. Select pages to accept. Keep the others, theme, sources and rehearsal settings. Previous slides are saved before applying. Rebuild translations after changes.'),'small'),status,error);
 dialog.append(header,intro,pages);
 let incoming,reader;

 function update(){
  submit.textContent=tr(`採用 ${choices.size} 頁`,`Apply ${choices.size} selected`);
  submit.disabled=!choices.size;
 }
 function showError(e){
  error.textContent=e.message;
  error.scrollIntoView({block:'center'});
 }
 function row({index,before,after,fields,id,locked,conflict}){
  const card=make('article','','revision-row');
  const label=make('label','','inline-label'),check=make('input');
  check.type='checkbox';check.dataset.takePage=String(index);
  check.disabled=locked||conflict;
  label.append(check,make('strong',tr(`採用第 ${index+1} 頁改稿`,`Accept revised slide ${index+1}`)));
  check.onchange=()=>{if(check.checked)choices.add(id);else choices.delete(id);update();};
  card.append(label);
  if(locked){
   card.append(make('p',tr('改稿變更了鎖定版面或原始背景，已保留本頁。','This revision changes a pinned layout or imported background. Keeping the original.'),'danger'));
  }else if(conflict){
   const confirm=make('input'),message=make('label','','inline-label danger');
   confirm.type='checkbox';confirm.dataset.confirmPage=String(index);
   message.append(confirm,make('span',tr('本頁已另有改動或無法確認原始版本。我已核對差異，允許覆寫此頁。','The page changed locally or has no matching base. I checked the differences and allow replacement.')));
   confirm.onchange=()=>{
    check.disabled=!confirm.checked;
    if(confirm.checked)overrides.add(id);else overrides.delete(id);
    if(check.disabled){check.checked=false;choices.delete(id);update();}
   };
   card.prepend(message);
  }
  const labels={title:tr('標題','Title'),body:tr('內文','Body'),notes:tr('講稿','Notes'),layout:tr('版面','Layout'),design:tr('設計','Design'),icons:tr('圖示','Icons'),image:tr('背景','Background'),regions:tr('文字區塊','Text regions'),lockedRegions:tr('保留區塊','Preserved regions')};
  card.append(make('p',tr('變更項目　','Changes · ')+fields.map(f=>labels[f]).join(' · '),'small'));
  const pair=make('div','','revision-pair');
  for(const [slide,caption] of [[before,tr('目前版本','Current')],[after,tr('改稿預覽','Proposed')]]){
   const view=make('section'),frame=make('div','','slide-frame');
   renderSlide(frame,slide,getTheme(),index,original.slides.length,original.title);
   view.append(make('strong',caption),frame);
   for(const key of ['title','body','notes'])if(fields.includes(key)){
    view.append(make('strong',labels[key],'small'),make('p',slide[key]||'—','revision-text'));
   }
   pair.append(view);
  }
  card.append(pair);
  return card;
 }
 file.onchange=async()=>{
  const selected=file.files[0];if(!selected)return;
  file.value='';
  reader?.abort();reader=new AbortController();
  const {signal}=reader;
  pages.replaceChildren();incoming=null;choices.clear();overrides.clear();error.textContent='';update();
  status.textContent=tr('正在比對…','Comparing…');
  try{
   const parsed=await readRevision(selected,signal);
   if(signal.aborted||!dialog.open)return;
   const changes=compareRevision(original,parsed);
   pages.replaceChildren(...changes.map(row));incoming=parsed;
   status.textContent=changes.length?tr(`共 ${changes.length} 頁有差異，未勾選的頁面會保留。`,`${changes.length} slides differ. Leave a page unchecked to keep it.`):tr('所有頁面內容都相同。','All slide content matches.');
  }catch(e){
   if(signal.aborted)return;
   status.textContent='';
   showError(new Error(tr('請確認檔案來自目前簡報，且未增刪頁面。','Check that the file comes from this deck with no added or deleted pages.')+' '+e.message));
  }
 };
 submit.onclick=()=>{
  if(!incoming||!choices.size)return;
  try{
   if(JSON.stringify(getDeck())!==snapshot)throw new Error(tr('目前簡報已變動，請關閉後重新比對。','The current deck changed. Close and compare again.'));
   apply(acceptRevision(original,incoming,choices,[...overrides]));
   dialog.close();
  }catch(e){showError(e);}
 };
 update();
 dialog.addEventListener('close',()=>{reader?.abort();dialog.remove();},{once:true});
 document.body.append(dialog);dialog.showModal();
}
