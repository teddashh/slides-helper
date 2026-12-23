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
export function setupSlideExport({getDeck,getSelected,available,notify,getLanguage}){
 const button=document.createElement('button');button.id='export-slide-pptx';button.textContent=getLanguage()==='zh'?'匯出此頁 PPTX':'Export this slide';document.querySelector('.preview-top>div').append(button);
 button.addEventListener('click',async()=>{
  if(!available())return notify(getLanguage()==='zh'?'此功能需要啟動本機版。':'Start the local app to export PowerPoint.');
  const original=getDeck(),slide=original?.slides[getSelected()];if(!slide)return;button.disabled=true;
  try{const deck={schemaVersion:1,id:crypto.randomUUID(),title:slide.title,theme:original.theme,revision:0,slides:[slide]};const response=await fetch('./api/export/pptx',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(deck),signal:AbortSignal.timeout(35000)});if(!response.ok){const e=await response.json();throw new Error(e.error);}
   const url=URL.createObjectURL(await response.blob());const a=document.createElement('a');a.href=url;a.download=`slide-${getSelected()+1}.pptx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(error){notify(error.message);}finally{button.disabled=false;}
 });return {render:()=>{button.textContent=getLanguage()==='zh'?'匯出此頁 PPTX':'Export this slide';button.disabled=!available();}};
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
