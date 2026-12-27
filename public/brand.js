import {brandTheme,validateBrand} from './core/brand.js';
import {officeFile} from './source-files.js';
import {inspectArtwork} from './artwork.js';
import {composeSlide,reviewDesign} from './core/design.js';
import {renderSlide} from './render.js';

const format='slides-helper/brand/1';
const make=(tag,text='',cls='')=>{
 const el=/** @type {any} */(document.createElement(tag));
 el.textContent=text;el.className=cls;return el;
};

async function checkImage(src,master){
 const ratio=await inspectArtwork(src,master?3145728:524288);
 if(master&&Math.abs(ratio-16/9)>.01)throw new Error();
}

export function openBrand({deck,index,theme,themes,language,download,save}){
 const tr=(zh,en)=>language==='zh'?zh:en;
 const dialog=document.createElement('dialog');dialog.id='brand-dialog';dialog.setAttribute('aria-labelledby','brand-heading');
 const button=(id,text,click)=>{
  const node=document.createElement('button');node.type='button';node.id='brand-'+id;node.textContent=text;node.onclick=click;return node;
 };
 const header=make('header'),heading=make('h2',tr('品牌規範','Brand standards'));heading.id='brand-heading';
 header.append(heading,button('close',tr('取消','Cancel'),()=>dialog.close()));
 const grid=make('div','','brand-grid'),form=document.createElement('fieldset'),example=make('section');
 const status=make('div','','brand-status');status.setAttribute('role','status');
 const frame=make('div','','slide-frame'),caption=make('p','','small');
 const footer=make('footer'),fields=new Map(),uploads=new Map();
 let current=index,kit=deck.brand||{name:tr('我的品牌','My brand'),theme:deck.theme,
   font:theme.font?.split(',')[0]||'Arial',background:theme.background,foreground:theme.foreground,
   accent:theme.accent,titlePt:30,bodyPt:16,captionPt:10};
 const closed=new AbortController(),review=make('p','','small');
 review.id='brand-review';review.setAttribute('aria-live','polite');review.hidden=true;
 const fonts=document.createElement('datalist');fonts.id='brand-font-options';
 let locked=Boolean(deck.brand),reading=false;
 function field(key,zh,en,min=0,max=0){
  const label=make('label',tr(zh,en)),input=document.createElement('input');
  input.id='brand-'+key;input.maxLength=key==='font'?80:64;
  if(min){input.type='number';input.min=String(min);input.max=String(max);}
  input.oninput=()=>{kit={...kit,[key]:min?input.valueAsNumber:input.value};preview();};
  label.append(input);fields.set(key,input);return label;
 }
 function group(...items){const row=make('div','','brand-row');row.append(...items);return row;}
 function color(key,zh,en){
  const label=field(key,zh,en),input=fields.get(key);
  input.maxLength=7;input.spellcheck=false;
  const picker=document.createElement('input');picker.type='color';picker.setAttribute('aria-label',tr(zh+'選色',en+' picker'));
  picker.oninput=()=>{input.value=picker.value;input.dispatchEvent(new Event('input'));};
  input.addEventListener('input',()=>{if(/^#[a-f0-9]{6}$/i.test(input.value))picker.value=input.value;});
  label.append(picker);return label;
 }
 function upload(key,title,accept,receive){
  const box=make('div','','brand-file'),file=document.createElement('input');file.id='brand-'+key;file.type='file';file.accept=accept;file.hidden=true;
  const choose=button('choose-'+key,title,()=>file.click());
  file.onchange=async()=>{
   const selected=file.files[0];file.value='';if(!selected||reading)return;
   if(locked)return;
   reading=true;form.disabled=true;apply.disabled=true;exportKit.disabled=true;remove.disabled=true;
   status.textContent=tr('正在本機讀取…','Reading locally…');
   try{await receive(selected);refresh();}
   catch{status.textContent=key==='office'?tr('無法讀取 PowerPoint 主題。請選擇未加密的 PPTX、POTX 或 THMX，檔案上限 20 MiB。','Choose an unencrypted PPTX, POTX or THMX with a readable PowerPoint theme up to 20 MiB.'):
    key==='import'?tr('無法讀取，請使用本工具匯出的品牌檔。','Choose a valid brand file exported by this tool.'):
    tr('請檢查圖片。標誌上限 384 KB，底圖需為 16:9 且不超過 2.25 MB。','Check the image. Logo up to 384 KB. Use 16:9 artwork up to 2.25 MB.');}
   finally{reading=false;form.disabled=locked;apply.disabled=false;exportKit.disabled=false;remove.disabled=false;}
  };
  box.append(choose,file);return box;
 }
 function artwork(key,title){
  const master=key==='master',box=upload(key,title,'image/png,image/jpeg',async file=>{
   if(file.size>(master?2359232:393184))throw new Error();
   const reader=new FileReader();
   const src=await new Promise((resolve,reject)=>{
    reader.onload=()=>resolve(String(reader.result));reader.onerror=reader.onabort=reject;reader.readAsDataURL(file);
   });
   await checkImage(src,master);kit={...kit,[key]:src};
  });
  const erase=button('clear-'+key,tr('移除','Remove'),()=>{kit={...kit};delete kit[key];refresh();});
  erase.setAttribute('aria-label',tr('移除','Remove ')+title);uploads.set(key,erase);box.append(erase);return box;
 }
 const invalid=tr('請確認名稱、字型、字級與六位 HEX 色碼。文字與主色需和背景不同。','Check name, font, point sizes and six-digit HEX colors. Text and accent must differ from the background.');
 function preview(){
  let brand;
  try{brand=validateBrand(kit);}catch{status.textContent=invalid;return;}
  const style=brandTheme(theme,brand),slide=deck.slides[current];
  renderSlide(frame,slide,style,current,deck.slides.length,deck.title);
  caption.textContent=(current+1)+' / '+deck.slides.length;
  const fit=reviewDesign(composeSlide(slide,style,current,deck.slides.length,deck.title));
  status.textContent=fit.issues.some(i=>i.code==='text-overflow')?tr('本頁文字放不下。字級會保留，請調整文字或版面。','Text exceeds its box. Edit the text or layout to keep the specified sizes.'):
    slide.image?tr('原稿圖片內的字與顏色會保留。','Text and colors baked into the original artwork stay unchanged.'):
    tr('字級不會自動縮小。播放裝置也要有這款字型。','Sizes stay fixed. Install the font on the presenting device too.');
 }
 function refresh(){
  for(const [key,input]of fields){
   input.value=kit[key];if(input.nextSibling)input.nextSibling.value=kit[key];
  }
  for(const [key,erase]of uploads)erase.hidden=!kit[key];
  form.disabled=locked;unlock.hidden=!locked;apply.hidden=locked;remove.hidden=locked||!deck.brand;
  preview();
 }
 const transfer=upload('import',tr('載入品牌檔','Load brand file'),'.json,application/json',async file=>{
  if(file.size>4*1024*1024)throw new Error();
  const value=JSON.parse(await file.text()),brand=validateBrand(value.brand);
  if(value.format!==format||!themes.some(item=>item.id===brand.theme))throw new Error();
  if(brand.logo)await checkImage(brand.logo,false);
  if(brand.master)await checkImage(brand.master,true);
  kit=brand;review.hidden=true;fonts.replaceChildren();
 });
 const office=upload('office',tr('匯入 PowerPoint 範本','Import PowerPoint theme'),'.pptx,.potx,.thmx',async file=>{
  if(file.size>20*1024*1024)throw new Error();
  const signal=AbortSignal.any([closed.signal,AbortSignal.timeout(20000)]);
  const {fields:values,fonts:choices}=await officeFile(file,signal,{brand:true});
  // New identities must not silently inherit the old company's artwork.
  const next={...kit};
  delete next.logo;delete next.master;
  for(const key of ['logo','master']){
   if(!values[key])continue;
   try{await checkImage(values[key],key==='master');}catch{delete values[key];}
  }
  signal.throwIfAborted();
  const name=file.name.replace(/\.[^.]+$/,'').trim().slice(0,64);
  kit={...next,...values,name:name||tr('我的品牌','My brand')};
  fonts.replaceChildren(...choices.map(font=>new Option(font,font)));
  const labels={background:tr('背景','Paper'),foreground:tr('文字','Text'),accent:tr('主色','Accent'),
   font:tr('字型','Font'),titlePt:tr('標題','Title'),bodyPt:tr('內文','Body'),captionPt:tr('小字','Small'),
   logo:tr('標誌','Logo'),master:tr('底圖','Artwork')};
  const missing=Object.keys(labels).filter(key=>!(key in values)).map(key=>labels[key]).join(tr('、',', '));
  review.textContent=(/\.thmx$/i.test(file.name)?tr('已讀取主題。','Theme imported. '):tr('已讀取主題與第一組母片的可用規範。','Read available styles from the theme and first master. '))+
    (missing?tr('請手動確認'+missing+'。','Check '+missing+'. '):tr('已讀取所有品牌欄位。','All brand fields were read. '))+
    tr('不會複製整頁版面。','Full slide layouts are not copied.')+
    (choices.length>1?tr('字型欄可選擇來源字型，全篇共用一種。',' Choose one source font for the whole deck in the Font field.'):'');
  review.hidden=false;
 });
 const exportKit=button('export',tr('下載品牌檔','Save brand file'),()=>{
  try{download(new Blob([JSON.stringify({format,brand:validateBrand(kit)})],{type:'application/json'}),'brand.json');}
  catch{status.textContent=invalid;}
 });
 function commit(brand){
  try{
   if(save(brand)===false)throw new Error(tr('簡報已變更，請重新開啟。','The deck has changed. Reopen the dialog.'));
   dialog.close();
  }catch(error){status.textContent=error.message;}
 }
 const apply=button('apply',tr('套用並鎖定全篇','Apply & lock deck'),()=>{
  try{commit(validateBrand(kit));}catch{status.textContent=invalid;}
 });apply.className='primary';
 const unlock=button('unlock',tr('解除鎖定以編輯','Unlock to edit'),()=>{locked=false;refresh();});
 const remove=button('remove',tr('移除規範','Remove lock'),()=>commit(undefined));remove.className='danger';
 form.append(group(office,transfer),
  make('p',tr('PPTX / POTX / THMX 或品牌 JSON。在此裝置讀取，確認後才會套用。','PPTX / POTX / THMX or brand JSON. Read locally and preview before applying.'),'small'),
  review,fonts,group(field('name','規範名稱','Name'),field('font','字型','Font')),
  group(color('background','背景','Paper'),color('foreground','文字','Text'),color('accent','主色','Accent')),
  group(field('titlePt','標題 pt','Title pt',12,72),field('bodyPt','內文 pt','Body pt',8,36),field('captionPt','小字 pt','Small pt',6,16)),
  group(artwork('logo',tr('原始標誌','Original logo')),artwork('master',tr('16:9 底圖','16:9 artwork'))),
  make('p',tr('PNG / JPEG。標誌固定在左下角。底圖請預留文字區。','PNG / JPEG. Logo at bottom left. Leave room for text on the artwork.'),'small'));
 fields.get('font').setAttribute('list',fonts.id);
 function step(by){current=(current+by+deck.slides.length)%deck.slides.length;preview();}
 const nav=group(button('prev',tr('上一頁','Previous'),()=>step(-1)),caption,button('next',tr('下一頁','Next'),()=>step(1)));
 nav.hidden=deck.slides.length===1;
 example.append(frame,nav,status,make('p',tr('品牌檔只含樣式、標誌和底圖，沒有簡報文字與講稿。分享前請確認素材可外傳。','Brand files include styles and artwork. Check sharing permissions before sending. Slide text and notes stay out.'),'small'));
 grid.append(form,example);footer.append(exportKit,remove,unlock,apply);
 dialog.append(header,grid,footer);dialog.onclose=()=>{closed.abort();dialog.remove();};document.body.append(dialog);refresh();dialog.showModal();
}

// Keep only a local source id in the writing draft. Copy the validated identity
// into the new deck, without carrying over a page, a note or a recording.
export function brandChoices(select,decks,language){
 const choices=new Map(),group=document.createElement('optgroup');
 group.label=language==='zh'?'沿用品牌規範':'Reuse brand standards';
 for(const {id,title,brand} of decks){
  if(!brand)continue;
  const key='brand:'+id;
  choices.set(key,brand);
  group.append(new Option(brand.name+' · '+title.slice(0,38),key));
 }
 if(choices.size)select.prepend(group);
 return choices;
}
