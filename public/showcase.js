import {renderSlide,drawTracks} from './render.js';
import {samplesFor,requestedLanguage,loadSample,sampleAudio,sampleTrack} from './samples.js';
import {brandTheme} from './core/brand.js';
import {wavDurationMs} from './core/pptx-narration.js';
import {browserPowerPoint} from './browser-pptx.js';

const namespace=document.querySelector('meta[name="storage-namespace"]')?.getAttribute('content')||'slides-helper';
const languageKey=namespace+'.language';
const toggle=/** @type {HTMLButtonElement} */(document.getElementById('language'));
let english=false;
try{english=JSON.parse(localStorage.getItem(languageKey))==='en';}catch{/* Storage is optional. */}
if(requestedLanguage())english=requestedLanguage()==='en';
const failure=document.getElementById('language-error');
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
 for(const node of document.querySelectorAll('a[data-en-href]')){
  if(!(node instanceof HTMLAnchorElement))continue;
  node.dataset.zhHref??=node.getAttribute('href');
  node.href=english?node.dataset.enHref:node.dataset.zhHref;
 }
 for(const node of document.querySelectorAll('[data-en-label]')){
  if(!(node instanceof HTMLElement))continue;
  node.dataset.zhLabel??=node.ariaLabel;
  node.ariaLabel=english?node.dataset.enLabel:node.dataset.zhLabel;
 }
}

let active;
function player(id){
 const get=key=>/** @type {any} */(document.getElementById(id+'-'+key));
 const scene=get('scene'),ink=get('ink'),play=get('play'),message=get('message');
 const prev=get('prev'),next=get('next'),pptx=get('pptx'),editable=get('editable');
 const audio=new Audio();
 audio.preload='none';
 let sample,deck,theme,count,exporting=false;
 let index=0,frame,finished=false,request=0;
 function show(i,position=0){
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
  audio.src=sampleTrack(sample.folder,i);
  audio.onloadedmetadata=null;
  if(position>0){
   audio.onloadedmetadata=()=>{
    audio.onloadedmetadata=null;
    if(Number.isFinite(audio.duration)){
     audio.currentTime=position*audio.duration;
     drawTracks(ink,slide.drawings,audio.currentTime*1000);
    }
   };
   audio.preload='metadata';
   label(play,'繼續','Resume');
  }else audio.preload='none';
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
  // Snapshot the language here even if the reader switches while the worker runs.
  const {name,folder}=sample,source=deck;
  exporting=pptx.disabled=editable.disabled=true;label(message,'製作中…','Exporting…');
  try{
   const pages=withAudio?await Promise.all(source.slides.map(async(_,i)=>{
    const wav=await sampleAudio(folder,i);
    return {wav,durationMs:wavDurationMs(wav)};
   })):null;
   const blob=await browserPowerPoint(source,{narration:pages?{pages,autoAdvance:true}:null});
   const a=document.createElement('a');
   a.download=name+(pages?'':'-editable')+'.pptx';a.href=URL.createObjectURL(blob);a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);label(message,'','');
  }catch{label(message,'匯出失敗，請重試。','Export failed. Please retry.');}
  finally{exporting=pptx.disabled=editable.disabled=false;}
 }
 pptx.onclick=()=>download(true);editable.onclick=()=>download(false);
 return (edition,content)=>{
  const restart=!audio.paused;
  const fraction=audio.duration&&!audio.ended?audio.currentTime/audio.duration:0;
  const replay=finished;
  sample=edition;deck=content;
  const section=document.getElementById(id);
  get('edit').href=(english?'./?lang=en#':'./#')+id;
  const project=section.querySelector('a[download]');
  project.setAttribute('href',sample.folder+sample.project);
  project.setAttribute('download',sample.name+'.json');
  const brand=section.querySelector('a[download$="brand.json"]');
  if(brand){
   brand.setAttribute('href',sample.folder+'brand.json');
   brand.setAttribute('download',(id==='ai'?'OrgSlave':'Office-cinema')+(english?'-en':'')+'-brand.json');
  }
  section.querySelector('.files').removeAttribute('hidden');
  if(!deck){
   label(message,'範例載入失敗，請重新整理。','Reload to retry this example.');
   return;
  }
  theme=brandTheme({},deck.brand);
  count=deck.slides.length;
  show(Math.min(index,count-1),fraction);
  play.disabled=false;
  pptx.disabled=editable.disabled=exporting;
  if(restart)resume();
  else if(replay){
   finished=true;
   label(play,'重播','Replay');
   drawTracks(ink,deck.slides[index].drawings);
  }
 };
}
const template=/** @type {HTMLTemplateElement} */(document.getElementById('player'));
const players=samplesFor('zh').map(({id})=>{
 const section=document.getElementById(id);
 const fragment=document.importNode(template.content,true);
 for(const node of fragment.querySelectorAll('[data-id]')){
  if(node instanceof HTMLElement)node.id=id+'-'+node.dataset.id;
 }
 section.prepend(fragment.querySelector('.player'));
 section.querySelector('.files').before(fragment);
 section.querySelector('.files').setAttribute('hidden','');
 return player(id);
});

// Fetch before switching. A network failure must never pair a new script with
// a recording or a download from the previous language.
const cache=new Map();
async function loadGallery(en){
 toggle.disabled=true;
 failure.textContent='';
 try{
  const samples=samplesFor(en?'en':'zh');
  const decks=await Promise.all(samples.map(async sample=>{
   if(cache.has(sample.folder))return cache.get(sample.folder);
   try{
    const result=await loadSample(sample);
    cache.set(sample.folder,result);
    return result;
   }catch(error){
    // On first visit, one missing example should not disable the others.
    if(en!==english)throw error;
    return null;
   }
  }));
  english=en;
  translate();
  players.forEach((update,i)=>update(samples[i],decks[i]));
  const url=new URL(location.href);
  if(en)url.searchParams.set('lang','en');
  else url.searchParams.delete('lang');
  history.replaceState(null,'',url);
  try{localStorage.setItem(languageKey,JSON.stringify(en?'en':'zh'));}catch{/* Storage is optional. */}
 }catch{
  failure.textContent=english?'Could not load the examples. Please try again.':'範例載入失敗，請重試。';
 }finally{toggle.disabled=false;}
}
toggle.onclick=()=>loadGallery(!english);
translate();
loadGallery(english);
