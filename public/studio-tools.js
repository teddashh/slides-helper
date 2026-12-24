import {parsePageRange,selectExport} from './core/export-selection.js';
import {renderSlide} from './render.js';
export async function captureSlide(slide,theme,index=0,total=1,title=''){
 const host=document.createElement('div');host.className='render-audit';const frame=document.createElement('div');frame.className='slide-frame';host.append(frame);document.body.append(host);
 let url='';
 try{
  await document.fonts.ready;renderSlide(frame,slide,theme,index,total,title);
  const start=performance.now();while(frame.querySelector('[data-render-ready="pending"]')){if(performance.now()-start>10000)throw new Error('Slide icons did not finish loading');await new Promise(resolve=>setTimeout(resolve,40));}
  if(frame.querySelector('[data-render-ready="error"]'))throw new Error('Slide icons could not be rendered');
  const svg=frame.querySelector('svg');let source;
  if(svg){const copy=/** @type {SVGSVGElement} */(svg.cloneNode(true));copy.setAttribute('width','1280');copy.setAttribute('height','720');
   // SVG decoded as an image cannot load external resources, including local artwork.
   for(const node of copy.querySelectorAll('image')){
    const href=node.getAttribute('href');if(!href||href.startsWith('data:'))continue;
    const asset=new URL(href,location.href);if(asset.origin!==location.origin)throw new Error('Slide artwork must use a local asset');
    const response=await fetch(asset,{signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error('Slide artwork could not be loaded');const blob=await response.blob();if(blob.size>8*1024*1024)throw new Error('Slide artwork exceeds the preview budget');
    const embedded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Slide artwork could not be embedded'));reader.readAsDataURL(blob);});node.setAttribute('href',embedded);
   }
   source=new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'});}
  else{const image=frame.querySelector('img');if(!image)throw new Error('Slide preview is missing');const response=await fetch(image.src);source=await response.blob();}
  url=URL.createObjectURL(source);const image=new Image();await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Preview image timed out')),10000);image.onload=()=>{clearTimeout(timer);resolve(undefined);};image.onerror=()=>{clearTimeout(timer);reject(new Error('Preview image could not be loaded'));};image.src=url;});
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const context=canvas.getContext('2d');context.fillStyle=theme.background||'#ffffff';context.fillRect(0,0,1280,720);const scale=Math.min(1280/image.naturalWidth,720/image.naturalHeight);const w=image.naturalWidth*scale,h=image.naturalHeight*scale;context.drawImage(image,(1280-w)/2,(720-h)/2,w,h);
  return canvas.toDataURL('image/png');
 }finally{if(url)URL.revokeObjectURL(url);host.remove();}
}
export function setupSlideExport({getDeck,getSelected,powerPointBlob,download,filename,available,notify,getLanguage}){
 const tr=(zh,en)=>getLanguage()==='zh'?zh:en;
 const button=document.createElement('button'),audience=document.createElement('button');
 button.id='export-slide-pptx';audience.id='export-audience-pptx';
 document.getElementById('editor-downloads').prepend(button,audience);
 const dialog=/** @type {HTMLDialogElement} */(document.getElementById('export-options'));
 const range=/** @type {HTMLInputElement} */(document.getElementById('export-range'));
 const notes=/** @type {HTMLInputElement} */(document.getElementById('export-include-notes'));
 const confirm=/** @type {HTMLButtonElement} */(document.getElementById('export-selected'));
 const status=document.getElementById('export-status');
 let exporting=false,source;
 function render(){
  button.textContent=tr('匯出此頁 PPTX','Export this slide');
  audience.textContent=tr('觀眾版與選頁…','Audience copy…');
  const hint=tr('包含講者筆記','Includes speaker notes');
  button.title=hint;document.getElementById('export-pptx').title=hint;
  button.disabled=audience.disabled=exporting||!available();
 }
 button.addEventListener('click',async()=>{
  if(exporting||!available())return;
  const original=getDeck(),page=getSelected()+1;
  exporting=true;render();
  try{
   const copy=selectExport(original,String(page),{includeNotes:true});
   download(await powerPointBlob(copy),`slide-${page}.pptx`);
  }catch(error){notify(error.message);}finally{exporting=false;render();}
 });
 function preview(){
  const total=source.slides.length;
  let count=0;
  try{count=parsePageRange(range.value,total).length;}catch{ /* Explain the range in the active language below. */ }
  range.setAttribute('aria-invalid',String(!count));
  confirm.disabled=!count||exporting;
  confirm.textContent=notes.checked?tr('下載講者版','Download speaker copy'):tr('下載觀眾版','Download audience copy');
  status.textContent=!count?tr(`請輸入 1 到 ${total} 之間的有效頁碼或範圍。`,`Enter valid slide numbers or ranges from 1 to ${total}.`):
   tr(`共選取 ${count} / ${total} 頁，保留原頁碼。`,`${count} of ${total} slides selected. Original page numbers are kept.`);
 }
 const quick=document.createElement('div');
 quick.className='export-quick';
 const all=document.createElement('button'),current=document.createElement('button');
 all.type=current.type='button';current.id='export-current';all.id='export-all';
 quick.append(all,current);range.closest('label').after(quick);
 audience.addEventListener('click',()=>open(getSelected()));
 function open(index=undefined){
  if(exporting||!available()){
   notify(exporting?tr('正在準備另一份檔案。','Another export is in progress.'):tr('伺服器無法連線，請稍後重試。','The server is unavailable. Try again later.'));
   return;
  }
  source=getDeck();
  const total=source.slides.length;
  document.getElementById('export-heading').textContent=tr('下載 PowerPoint','Download PowerPoint');
  document.getElementById('export-range-label').textContent=tr('頁碼','Slide numbers');
  document.getElementById('export-range-hint').textContent=tr('例如 1, 3-5。依原簡報順序匯出，重複頁只保留一次。','Use 1, 3-5 for individual slides and ranges. Each slide appears once in deck order.');
  document.getElementById('export-notes-label').textContent=tr('包含所選頁面的講者筆記','Include speaker notes for selected slides');
  document.getElementById('export-privacy').textContent=tr('觀眾版不含筆記。兩種版本均不含演練分段講稿。一般匯出與單頁匯出會保留筆記。','The audience copy omits notes. Both copies exclude rehearsal scripts. The regular and single-slide exports keep notes.');
  document.getElementById('export-cancel').textContent=tr('取消','Cancel');
  const full=total===1?'1':'1-'+total;
  range.value=full;notes.checked=false;
  quick.hidden=total===1||index===undefined;
  if(!quick.hidden){
   all.textContent=tr('全部頁面','All slides');
   current.textContent=tr(`僅第 ${index+1} 頁`,`Only slide ${index+1}`);
   all.onclick=()=>{range.value=full;preview();};
   current.onclick=()=>{range.value=String(index+1);preview();};
  }
  preview();dialog.showModal();confirm.focus();
 }
 range.addEventListener('input',preview);notes.addEventListener('change',preview);
 document.getElementById('export-cancel').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{source=undefined;});
 dialog.querySelector('form').onsubmit=async event=>{
  event.preventDefault();
  if(exporting||confirm.disabled)return;
  exporting=true;render();
  all.disabled=current.disabled=confirm.disabled=range.disabled=notes.disabled=true;
  status.textContent=tr('正在準備 PowerPoint…','Preparing PowerPoint…');
  try{
   const copy=selectExport(source,range.value,{includeNotes:notes.checked});
   const name=filename(notes.checked?'speaker.pptx':'audience.pptx');
   const blob=await powerPointBlob(copy);
   if(dialog.open){download(blob,name);dialog.close();}
  }catch(error){status.textContent=error.message;}
  finally{exporting=false;all.disabled=current.disabled=confirm.disabled=range.disabled=notes.disabled=false;render();}
 };
 return {render,open};
}

export async function captureStoryboard(deck,theme,pages,signal){
 const canvas=document.createElement('canvas');
 const columns=Math.min(pages.length,3);
 canvas.width=448*columns;canvas.height=Math.ceil(pages.length/columns)*280;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#252629';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#ffffff';ctx.font='16px sans-serif';
 for(const [cell,index] of pages.entries()){
  signal.throwIfAborted();
  const image=new Image();
  image.src=await captureSlide(deck.slides[index],theme,index,deck.slides.length,deck.title);
  await image.decode();signal.throwIfAborted();
  const x=cell%columns*448+8,y=Math.floor(cell/columns)*280+8;
  ctx.drawImage(image,x,y,432,243);ctx.fillText(String(index+1),x,y+263);
 }
 return canvas.toDataURL('image/jpeg',0.85);
}
