import {renderSlide,drawTracks} from './render.js';
import {validateDeck} from './core/deck.js';
import {brandTheme} from './core/brand.js';
import {wavDurationMs} from './core/pptx-narration.js';
import {browserPowerPoint} from './browser-pptx.js';

async function asset(path){
 const response=await fetch(path,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error('Unavailable sample');
 return response;
}
let active;
async function start(id,project,folder,name){
 const get=key=>/** @type {any} */(document.getElementById(id+'-'+key));
 const scene=get('scene'),ink=get('ink'),play=get('play'),message=get('message');
 const prev=get('prev'),next=get('next'),pptx=get('pptx'),editable=get('editable');
 const audio=new Audio();
 audio.preload='none';
 const file=i=>folder+(i+1)+'.wav';
 const deck=validateDeck(await(await asset(project)).json());
 const theme=brandTheme({},deck.brand),count=deck.slides.length;
 let index=0,frame,finished=false,request=0;
 function show(i){
  ++request;
  audio.pause();cancelAnimationFrame(frame);
  index=i;finished=false;message.textContent='';
  play.textContent='播放 / Play';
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
  message.textContent='';
  audio.play().catch(()=>{
   if(request===current&&active===audio&&audio.paused)
    message.textContent='播放失敗，請重試或下載簡報。 / Retry playback or download the show.';
  });
 }
 audio.onplaying=()=>{
  if(audio.paused||active!==audio)return;
  play.textContent='暫停 / Pause';cancelAnimationFrame(frame);tick();
 };
 audio.onpause=()=>{
  if(!audio.paused||audio.ended||finished||!audio.currentTime)return;
  cancelAnimationFrame(frame);play.textContent='繼續 / Resume';
 };
 audio.onended=()=>{
  if(!audio.ended||active!==audio)return;
  drawTracks(ink,deck.slides[index].drawings);
  if(index+1<count){show(index+1);resume();}
  else{finished=true;play.textContent='重播 / Replay';}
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
  pptx.disabled=editable.disabled=true;message.textContent='製作中… / Exporting…';
  try{
   const pages=withAudio?await Promise.all(deck.slides.map(async(_,i)=>{
    const wav=new Uint8Array(await(await asset(file(i))).arrayBuffer());
    return {wav,durationMs:wavDurationMs(wav)};
   })):null;
   const blob=await browserPowerPoint(deck,{narration:pages?{pages,autoAdvance:true}:null});
   const a=document.createElement('a');
   a.download=name+(pages?'':'-editable')+'.pptx';a.href=URL.createObjectURL(blob);a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);message.textContent='';
  }catch{message.textContent='匯出失敗，請重試。 / Export failed. Please retry.';}
  finally{pptx.disabled=editable.disabled=false;}
 }
 pptx.onclick=()=>download(true);editable.onclick=()=>download(false);
 show(0);play.disabled=pptx.disabled=editable.disabled=false;
}
for(const [id,project,folder,name] of [
 ['ai','./showcase/ai/project.json','./showcase/ai/','AI-support'],
 ['folio','./showcase/folio.json','./showcase/','Folio']
]){
 start(id,project,folder,name).catch(()=>{
  document.getElementById(id+'-message').textContent='範例載入失敗，請重新整理。 / Reload to retry the sample.';
 });
}
