import {raster} from './core/brand.js';
import {renderSlide} from './render.js';

const W=1280,H=720;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,Math.round(n)));

async function original(file){
 if(!['image/png','image/jpeg'].includes(file.type)||file.size>2359296)throw new Error();
 const reader=new FileReader();
 const data=await new Promise((resolve,reject)=>{
  reader.onload=()=>resolve(String(reader.result));reader.onerror=reader.onabort=reject;
  reader.readAsDataURL(file);
 });
 const img=new Image();
 img.src=raster(data);
 await img.decode();
 return {image:data,ratio:img.naturalWidth/img.naturalHeight};
}

export function openPhoto({slide,theme,index,total,title,language,save}){
 const tr=(zh,en)=>language==='zh'?zh:en;
 const dialog=document.createElement('dialog');dialog.id='photo-dialog';
 const heading=document.createElement('h2');heading.id='photo-heading';heading.textContent=tr('圖片位置與大小','Position a picture');
 dialog.setAttribute('aria-labelledby',heading.id);
 const frame=document.createElement('div');frame.className='slide-frame';frame.id='photo-preview';
 frame.role='group';frame.ariaLabel=tr('移動圖片','Move picture');frame.setAttribute('aria-describedby','photo-hint');
 const hint=document.createElement('p');hint.id='photo-hint';
 hint.textContent=tr('在預覽上拖曳或按方向鍵微調，按住 Shift 每次移動 10 像素。','Drag on the preview or use arrow keys. Hold Shift to move 10 pixels at a time.');
 const error=document.createElement('p');error.id='photo-error';error.role='alert';
 const controls=document.createElement('div');controls.className='photo-controls';
 const upload=document.createElement('label'),input=document.createElement('input');
 input.id='photo-input';input.type='file';input.accept='image/png,image/jpeg';
 upload.append(tr('加入或替換圖片','Add or replace picture'),input);
 const size=document.createElement('label'),scale=document.createElement('input');
 scale.type='range';scale.id='photo-scale';size.append(tr('等比例縮放','Scale'),scale);
 const output=document.createElement('output');output.htmlFor.add(scale.id);
 controls.append(upload,size,output);
 const actions=document.createElement('div');actions.className='dialog-actions';
 const action=(id,text,click)=>{
  const b=document.createElement('button');b.id='photo-'+id;b.textContent=text;b.onclick=click;
  actions.append(b);return b;
 };
 const remove=action('remove',tr('移除圖片','Remove picture'),()=>commit(undefined));
 action('cancel',tr('取消','Cancel'),()=>dialog.close());
 const apply=action('save',tr('套用','Apply'),()=>commit(photo));apply.className='primary';
 dialog.append(heading,frame,hint,controls,error,actions);

 // Keep edits local until Apply. Moving an image must not recompose the page or reload its assets.
 let photo=slide.photo&&{...slide.photo},ratio=photo?photo.w/photo.h:1,drag=null,generation=0,loading=false,layer;
 function commit(value){
  if(loading)return;
  try{if(save(value)!==false)dialog.close();else error.textContent=tr('無法套用，請確認簡報仍可編輯。','Could not apply. Check that the slide is still editable.');}
  catch(e){error.textContent=e.message;}
 }
 function move(x,y){
  const {w,h}=photo;
  photo.x=clamp(x,0,W-w);photo.y=clamp(y,0,H-h);
  for(const [key,value] of Object.entries({x:photo.x,y:photo.y,width:w,height:h}))layer.setAttribute(key,String(value));
  output.value=`${w} × ${h} px`;
 }
 function enable(){
  scale.disabled=apply.disabled=!photo||loading;
  frame.tabIndex=scale.disabled?-1:0;frame.classList.toggle('movable',!scale.disabled);
  remove.hidden=!slide.photo;remove.disabled=loading;
 }
 function render(){
  renderSlide(frame,{...slide,photo},theme,index,total,title);enable();
  if(!photo)return;
  layer=frame.querySelector('[data-asset=photo]');
  scale.min=String(Math.ceil(Math.max(8,8*ratio)));
  scale.max=String(Math.floor(Math.min(W,H*ratio)));
  scale.value=String(photo.w);move(photo.x,photo.y);
 }
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  const run=++generation;loading=true;drag=null;enable();output.value=tr('讀取中…','Loading…');error.textContent='';
  try{
   const result=await original(file);
   if(run!==generation||!dialog.open)return;
   if(photo)photo.image=result.image;
   else{
    const w=clamp(Math.min(440,340*result.ratio),8,440),h=clamp(w/result.ratio,8,340);
    ratio=w/h;photo={image:result.image,x:W-w-64,y:Math.round((H-h)/2),w,h};
   }
   render();
  }catch{
   if(run!==generation)return;
   input.value='';output.value=photo?`${photo.w} × ${photo.h} px`:'';
   error.textContent=tr('請選擇可開啟且小於 2.25 MiB 的 PNG 或 JPEG。','Choose a valid PNG or JPEG smaller than 2.25 MiB.');
  }finally{
   if(run===generation){loading=false;enable();}
  }
 };
 scale.oninput=()=>{
  const {x,y,w,h}=photo;
  photo.w=scale.valueAsNumber;photo.h=clamp(photo.w/ratio,8,H);
  move(x+(w-photo.w)/2,y+(h-photo.h)/2);
 };
 frame.onpointerdown=e=>{
  if(!photo||loading||!e.isPrimary||e.button!==0)return;
  frame.focus({preventScroll:true});frame.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:photo.x,top:photo.y};
 };
 frame.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const rect=frame.getBoundingClientRect();
  move(drag.left+(e.clientX-drag.x)*W/rect.width,drag.top+(e.clientY-drag.y)*H/rect.height);
 };
 frame.onlostpointercapture=()=>{drag=null;};
 frame.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta||!photo||loading)return;
  e.preventDefault();e.stopPropagation();const step=e.shiftKey?10:1;
  move(photo.x+delta[0]*step,photo.y+delta[1]*step);
 };
 dialog.onclose=()=>{generation++;dialog.remove();};
 render();document.body.append(dialog);dialog.showModal();
}
