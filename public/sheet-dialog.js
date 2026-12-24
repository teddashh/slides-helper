import {formatSheet,sheetDesign,placeDataSlide,dataBody} from './core/sheet.js';
import {renderSlide} from './render.js';
import {reviewDesign} from './core/design.js';

export function editData({make,field,tr,getDeck,getTheme,index,apply}){
 const deck=getDeck(),current=deck.slides[index],existing=formatSheet(current.design);
 const dialog=make('dialog','','data-dialog');
 const heading=tr('從試算表製作投影片','Create a slide from data');
 dialog.ariaLabel=heading;
 const head=make('div','','studio-head'),cancel=make('button',tr('取消','Cancel'));
 cancel.onclick=()=>dialog.close();
 head.append(make('h2',heading),cancel);
 const body=make('div','','sheet-grid'),fields=make('div','','sheet-fields');
 const title=field(tr('投影片標題','Slide title'),existing?current.title:'');title.input.maxLength=300;title.input.id='data-title';
 const raw=field(tr('貼上資料，第一列為欄名','Paste data with column headers'),'','textarea');
 raw.input.id='data-source';raw.input.rows=6;raw.input.value=existing;
 raw.input.placeholder=tr('地區，月增率','Region,Change').replace('，',',')+'\n'+tr('北區,12.5%\n南區,-4%','North,12.5%\nSouth,-4%');
 const hint=make('p',tr('從 Excel 複製或貼上 CSV。最多 10 列、6 欄。橫條圖使用名稱與數值兩欄。','Copy from Excel or paste CSV. Up to 10 rows and 6 columns. For bars use labels and values.'),'small');
 const mode=field(tr('顯示方式','Display as'),'','select');mode.input.id='data-mode';
 for(const [value,label] of [['table',tr('表格','Table')],['bar-chart',tr('橫條圖','Bar chart')]]){
  const option=make('option',label);option.value=value;mode.input.append(option);
 }
 mode.input.value=existing?current.design.composition:'table';
 const native=make('input');native.type='checkbox';native.id='data-native';native.checked=true;
 const check=make('label','','inline-label');
 check.append(native,make('span',tr('可在 PowerPoint 編輯資料','Edit data in PowerPoint')));
 const right=make('div','','sheet-result'),preview=make('div','','slide-frame');preview.id='data-preview';
 const summary=make('p','','small');summary.setAttribute('aria-live','polite');
 const empty=make('p',tr('貼上資料後，這裡會顯示投影片。','Paste data to preview the slide.'),'sheet-empty');
 const error=make('p');error.id='data-error';error.setAttribute('role','alert');
 const position=field(tr('插入位置','Destination'),'','select');
 position.input.id='data-position';
 for(const [value,label] of [['insert',tr('在本頁之後新增','Insert after this slide')],['replace',tr('保留版本，取代本頁','Save a version and replace this slide')]]){
  const option=make('option',label);option.value=value;position.input.append(option);
 }
 position.input.value=existing?'replace':'insert';
 const save=make('button',tr('套用資料','Apply data'),'primary');save.id='data-save';
 fields.append(raw.wrap,hint,title.wrap,mode.wrap,check);
 const footer=make('div','','sheet-confirm');footer.append(position.wrap,save);
 right.append(preview,summary,error,footer);body.append(fields,right);dialog.append(head,body);
 function prepare(){
  const design=sheetDesign(raw.input.value,mode.input.value,native.checked,tr);
  const replace=position.input.value==='replace';
  const name=title.input.value.trim()||(replace?current.title:design.columns.join(' · '));
  return {design,replace,name};
 }
 function show(){
  error.textContent='';summary.textContent='';save.disabled=true;
  preview.replaceChildren(empty);
  if(!raw.input.value.trim())return;
  try{
   const {design,replace,name}=prepare();
   const delta=replace?0:1;
   const draft={...(replace?current:{}),title:name,layout:'bullets',body:dataBody(design),design:{...design,
    eyebrow:replace?current.design?.eyebrow:'',summary:replace?current.design?.summary:'',footer:current.design?.footer??deck.workflow.input.footer}};
   renderSlide(preview,draft,getTheme(),index+delta,deck.slides.length+delta,deck.title);
   const count=design.rows?.length??design.items.length;
   summary.textContent=tr(`${count} 列 · ${design.columns.length} 欄`,`${count} rows · ${design.columns.length} columns`)+
    (design.nativeData?tr('　PowerPoint 原生物件，字距與標籤位置可能不同。',' · Native object. Label positions may vary in PowerPoint.'):tr('　文字與圖形',' · Text and shapes'));
   if(!reviewDesign(draft).pass)throw new Error(tr('目前版面放不下，請縮短文字或減少列數。','Shorten the text or reduce the row count to fit this slide.'));
   save.disabled=false;
  }catch(e){error.textContent=e.message;}
 }
 save.onclick=()=>{
  try{
   const {design,replace,name}=prepare();
   const latest=getDeck();
   if(latest.id!==deck.id||JSON.stringify(latest.slides[index])!==JSON.stringify(current))throw new Error(tr('原頁已變更，請重新開啟。','Slide changed. Reopen this editor.'));
   const next=placeDataSlide(latest,index,name,design,replace);
   apply(next,index+(replace?0:1));dialog.close();
  }catch(e){error.textContent=e.message;}
 };
 dialog.addEventListener('input',show);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);dialog.showModal();show();raw.input.focus();
}
