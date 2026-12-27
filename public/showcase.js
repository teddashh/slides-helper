import {renderSlide,drawTracks} from './render.js';
import {samples,loadSample,sampleAudio} from './samples.js';
import {brandTheme} from './core/brand.js';
import {wavDurationMs} from './core/pptx-narration.js';
import {browserPowerPoint} from './browser-pptx.js';

const namespace=document.querySelector('meta[name="storage-namespace"]')?.getAttribute('content')||'slides-helper';
const languageKey=namespace+'.language';
const toggle=document.getElementById('language');
let english=false;
try{english=JSON.parse(localStorage.getItem(languageKey))==='en';}catch{/* Storage is optional. */}
function label(node,zh,en){
 node.dataset.zh=zh;
 node.dataset.en=en;
 node.textContent=english?en:zh;
}
function translate(){
 document.documentElement.lang=english?'en':'zh-Hant';
 toggle.textContent=english?'繁體中文':'English';
 toggle.lang=english?'zh-Hant':'en';
 for(const node of document.querySelectorAll('[data-en]')){
  if(node instanceof HTMLElement)label(node,node.dataset.zh??node.textContent,node.dataset.en);
 }
 for(const node of document.querySelectorAll('[data-en-label]')){
  if(!(node instanceof HTMLElement))continue;
  node.dataset.zhLabel??=node.ariaLabel;
  node.ariaLabel=english?node.dataset.enLabel:node.dataset.zhLabel;
 }
}
toggle.onclick=()=>{
 english=!english;
 translate();
 try{localStorage.setItem(languageKey,JSON.stringify(english?'en':'zh'));}catch{/* Keep this page usable. */}
};

let active;
async function start(sample){
 const {id,folder,name}=sample;
 const get=key=>/** @type {any} */(document.getElementById(id+'-'+key));
 const scene=get('scene'),ink=get('ink'),play=get('play'),message=get('message');
 const prev=get('prev'),next=get('next'),pptx=get('pptx'),editable=get('editable');
 const audio=new Audio();
 audio.preload='none';
 const file=i=>folder+(i+1)+'.wav';
 const deck=await loadSample(sample);
 const theme=brandTheme({},deck.brand),count=deck.slides.length;
 let index=0,frame,finished=false,request=0;
 function show(i){
  ++request;
  audio.pause();cancelAnimationFrame(frame);
  index=i;finished=false;label(message,'','');
  label(play,'播放','Play');
  const slide=deck.slides[i];
  get('number').textContent=(i+1)+' / '+count;
  get('script').textContent=slide.notes;
  prev.disabled=i===0;
  next.disabled=i===count-1;
  renderSlide(scene,slide,theme,i,count,deck.title);
  drawTracks(ink,[],0);
  audio.src=file(i);
 }
 function tick(){
  drawTracks(ink,deck.slides[index].drawings,audio.currentTime*1000);
  if(!audio.paused)frame=requestAnimationFrame(tick);
 }
 function resume(){
  if(active!==audio)active?.pause();
  active=audio;
  const current=++request;
  label(message,'','');
  audio.play().catch(()=>{
   if(request===current&&active===audio&&audio.paused)
    label(message,'播放失敗，請重試或下載簡報。','Retry playback or download the show.');
  });
 }
 audio.onplaying=()=>{
  if(audio.paused||active!==audio)return;
  label(play,'暫停','Pause');cancelAnimationFrame(frame);tick();
 };
 audio.onpause=()=>{
  if(!audio.paused||audio.ended||finished||!audio.currentTime)return;
  cancelAnimationFrame(frame);
  label(play,'繼續','Resume');
 };
 audio.onended=()=>{
  if(!audio.ended||active!==audio)return;
  drawTracks(ink,deck.slides[index].drawings);
  if(index+1<count){show(index+1);resume();}
  else{finished=true;label(play,'重播','Replay');}
 };
 function move(step){
  const restart=!audio.paused;
  show(index+step);
  if(restart)resume();
 }
 next.onclick=()=>move(1);
 prev.onclick=()=>move(-1);
 play.onclick=()=>{
  if(!audio.paused){audio.pause();return;}
  if(finished)show(0);
  resume();
 };
 window.addEventListener('pagehide',()=>{++request;audio.pause();cancelAnimationFrame(frame);});
 async function download(withAudio){
  pptx.disabled=editable.disabled=true;label(message,'製作中…','Exporting…');
  try{
   const pages=withAudio?await Promise.all(deck.slides.map(async(_,i)=>{
    const wav=await sampleAudio(folder,i);
    return {wav,durationMs:wavDurationMs(wav)};
   })):null;
   const blob=await browserPowerPoint(deck,{narration:pages?{pages,autoAdvance:true}:null});
   const a=document.createElement('a');
   a.download=name+(pages?'':'-editable')+'.pptx';a.href=URL.createObjectURL(blob);a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);label(message,'','');
  }catch{label(message,'匯出失敗，請重試。','Export failed. Please retry.');}
  finally{pptx.disabled=editable.disabled=false;}
 }
 pptx.onclick=()=>download(true);editable.onclick=()=>download(false);
 show(0);play.disabled=pptx.disabled=editable.disabled=false;
}
const template=/** @type {HTMLTemplateElement} */(document.getElementById('player'));
for(const sample of samples){
 const section=document.getElementById(sample.id);
 const fragment=document.importNode(template.content,true);
 for(const node of fragment.querySelectorAll('[data-id]'))if(node instanceof HTMLElement)node.id=sample.id+'-'+node.dataset.id;
 fragment.querySelector('a').href='./#'+sample.id;
 section.prepend(fragment.querySelector('.player'));
 section.querySelector('.files').before(fragment);
 start(sample).catch(()=>{
  label(document.getElementById(sample.id+'-message'),'範例載入失敗，請重新整理。','Reload to retry the sample.');
 });
}
translate();
