import {renderSlide,drawTracks} from './render.js';
import {validateDeck} from './core/deck.js';
import {brandTheme} from './core/brand.js';
import {wavDurationMs} from './core/pptx-narration.js';
import {browserPowerPoint} from './browser-pptx.js';

const get=id=>/** @type {any} */(document.getElementById('folio-'+id));
const scene=get('scene'),ink=get('ink'),play=get('play'),pptx=get('pptx'),message=get('message');
const audio=new Audio();
audio.preload='none';
const files=i=>'./showcase/'+(i+1)+'.wav';
async function asset(path){
 const response=await fetch(path,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error('Unavailable sample');
 return response;
}
async function start(){
 const deck=validateDeck(await(await asset('./showcase/folio.json')).json());
 const theme=brandTheme({},deck.brand),count=deck.slides.length;
 let index=0,frame,finished=false;
 function show(i){
  index=i;
  const slide=deck.slides[i];
  get('number').textContent=(i+1)+' / '+count;
  get('script').textContent=slide.notes;
  renderSlide(scene,slide,theme,i,count,deck.title);
  drawTracks(ink,[],0);
  audio.src=files(i);
 }
 function tick(){
  drawTracks(ink,deck.slides[index].drawings,audio.currentTime*1000);
  if(!audio.paused)frame=requestAnimationFrame(tick);
 }
 function resume(){
  message.textContent='';
  audio.play().catch(()=>{
   if(audio.paused)message.textContent='請再按一次播放，或下載有聲簡報。 / Retry playback or download the show.';
  });
 }
 audio.onplaying=()=>{play.textContent='暫停 / Pause';cancelAnimationFrame(frame);tick();};
 audio.onpause=()=>{cancelAnimationFrame(frame);play.textContent='繼續 / Resume';};
 audio.onended=()=>{
  drawTracks(ink,deck.slides[index].drawings);
  if(index+1<count){show(index+1);resume();}
  else{finished=true;play.textContent='重播 / Replay';}
 };
 play.onclick=()=>{
  if(!audio.paused){audio.pause();return;}
  if(finished){finished=false;show(0);}
  resume();
 };
 window.addEventListener('pagehide',()=>{audio.pause();cancelAnimationFrame(frame);});
 pptx.onclick=async()=>{
  pptx.disabled=true;message.textContent='製作中… / Exporting…';
  try{
   const pages=await Promise.all(deck.slides.map(async(_,i)=>{
    const wav=new Uint8Array(await(await asset(files(i))).arrayBuffer());
    return {wav,durationMs:wavDurationMs(wav)};
   }));
   const blob=await browserPowerPoint(deck,{narration:{pages,autoAdvance:true}});
   const a=document.createElement('a');
   a.download='Folio.pptx';a.href=URL.createObjectURL(blob);a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);message.textContent='';
  }catch{message.textContent='匯出失敗，請重試。 / Export failed. Please retry.';}
  finally{pptx.disabled=false;}
 };
 show(0);play.disabled=pptx.disabled=false;
}
start().catch(()=>{message.textContent='範例載入失敗，請重新整理。 / Reload to retry the sample.';});
