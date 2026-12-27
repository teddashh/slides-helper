import {voiceSlot} from './voice-session.js';
import {drawTracks} from './render.js';

// The speaker is the only audio source. Audience windows receive an ink
// snapshot once and lightweight clock events while the recording plays.
export function setupLiveVoice({db,tr,canvas,reset,announce,sendTime,advance}){
 const host=document.createElement('div');
 host.id='live-voice';
 host.innerHTML='<div class="speaker-controls"><button id="live-voice-play" class="primary"></button><button id="live-voice-stop"></button></div><label class="voice-auto"><input type="checkbox" id="live-voice-auto"><span></span></label><span class="small" role="status"></span>';
 document.querySelector('.speaker-panel').prepend(host);
 const button=host.querySelector('button'),stopButton=host.querySelectorAll('button')[1];
 const auto=host.querySelector('input'),status=host.querySelector('[role=status]');
 const player=new Audio();
 let frame=0,ticket=0,active=false,source='',last=0,take=null,original=[];
 const snapshot=()=>active?{drawings:take.drawings,until:player.currentTime*1000}:null;
 function controls(){
  const playing=active&&!player.paused;
  button.textContent=playing?tr('暫停','Pause'):active&&!player.ended?tr('繼續','Resume'):tr('播放我的聲音','Play my voice');
  button.setAttribute('aria-pressed',String(playing));
  stopButton.disabled=!active;
 }
 function stop(){
  cancelAnimationFrame(frame);player.pause();
  if(!active)return;
  active=false;player.currentTime=0;
  drawTracks(canvas,original);announce();controls();
 }
 function release(){
  ticket++;stop();take=null;host.hidden=true;
  if(source){
   player.removeAttribute('src');player.load();URL.revokeObjectURL(source);source='';
  }
 }
 function tick(){
  if(!active)return;
  const until=player.currentTime*1000;
  if(until-last>=32||until<last||player.paused||player.ended){
   drawTracks(canvas,take.drawings,until);sendTime(until);last=until;
  }
  if(!player.paused)frame=requestAnimationFrame(tick);
 }
 async function play(){
  const version=ticket;
  if(!take)return;
  if(!player.paused){player.pause();cancelAnimationFrame(frame);tick();controls();return;}
  if(!active||player.ended){
   reset();active=true;player.currentTime=0;last=-100;
   drawTracks(canvas,take.drawings,0);announce();
  }
  try{
   await player.play();
   if(ticket!==version||!active)return;
   controls();cancelAnimationFrame(frame);tick();
  }catch{
   if(ticket===version&&active){stop();status.textContent=tr('請點播放重試。','Press Play to retry.');}
  }
 }
 button.onclick=()=>void play();stopButton.onclick=stop;
 player.onended=()=>{
  if(!active||!player.ended)return;
  cancelAnimationFrame(frame);tick();controls();
  if(auto.checked)advance();
 };
 async function render(deck,slide,section,continuePlaying=false){
  release();
  if(!db)return;
  const version=ticket;
  try{
   const result=await voiceSlot(db,deck,slide,section);
   if(ticket!==version)return;
   if(!result.take&&!continuePlaying)return;
   host.hidden=false;
   status.textContent=result.stale?tr('講稿或版面已變更，請重新錄音。','Notes or layout changed. Record again.'):
    !result.take?tr('此段沒有錄音，已停下。','Stopped here. No recording.'):'';
   const ready=result.take&&!result.stale;
   button.disabled=!ready;
   stopButton.textContent=tr('停止','Stop');
   host.querySelector('label span').textContent=tr('接續播放並換頁','Continue across slides');
   controls();
   if(!ready)return;
   take=result.take;original=slide.drawings;
   source=URL.createObjectURL(new Blob([take.wav],{type:'audio/wav'}));player.src=source;
   if(continuePlaying&&section?.kind!=='demo')await play();
  }catch{
   if(ticket!==version)return;
   host.hidden=false;button.disabled=true;controls();
   status.textContent=tr('無法讀取本機錄音。','Could not load this recording.');
  }
 }
 return {stop,release,render,snapshot};
}
