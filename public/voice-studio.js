import {HIGHLIGHTER,LIMITS} from './core/deck.js';
import {setupCloudVoice} from './voice-cloud.js';
import {setupVoiceClone} from './voice-clone-controls.js';
import {renderSlide,drawTracks} from './render.js';
import {startVoiceCapture,normalizeVoice} from './voice-capture.js';
import {voiceSlots,voiceSignature} from './core/voice-timeline.js';
import {voiceSlot,saveVoice,exportVoice} from './voice-session.js';

export function openVoiceStudio(context){
 const {db,tr,theme,download,confirmAction}=context;
 let {deck,index}=context;
 const dialog=document.createElement('dialog');
 dialog.id='voice-studio';
 dialog.setAttribute('aria-labelledby','voice-heading');
 // Only local interface strings go in this template. All authored text is
 // assigned to input values, option labels or the existing slide renderer.
 dialog.innerHTML=`
  <div class="voice-heading">
   <h2 id="voice-heading">${tr('我的聲音與畫記','Voice & ink')}</h2>
   <button id="voice-close">${tr('完成','Done')}</button>
  </div>
  <div class="voice-grid">
   <div class="voice-work">
    <div class="voice-bar">
     <button id="voice-prev" aria-label="${tr('上一頁','Previous slide')}">←</button>
     <select id="voice-page" aria-label="${tr('投影片','Slide')}"></select>
     <button id="voice-next" aria-label="${tr('下一頁','Next slide')}">→</button>
    </div>
    <div class="voice-stage">
     <div class="slide-frame" id="voice-frame"></div>
     <canvas width="1600" height="900" id="voice-ink" aria-label="${tr('在投影片上畫重點','Draw on the slide')}"></canvas>
    </div>
    <div class="voice-bar">
     <button id="voice-play"></button>
     <input type="range" id="voice-seek" min="0" step="0.01" value="0" aria-label="${tr('播放位置','Seek')}">
     <output id="voice-time"></output>
    </div>
    <div class="voice-bar" id="voice-brush">
     <button id="voice-pen" aria-pressed="true">${tr('畫筆','Pen')}</button>
     <button id="voice-highlighter" aria-pressed="false">${tr('螢光筆','Highlighter')}</button>
     <input id="voice-color" type="color" value="#d64224" aria-label="${tr('畫筆顏色','Pen color')}">
     <button id="voice-undo">${tr('復原一筆','Undo stroke')}</button>
     <button id="voice-clear">${tr('清除畫記','Clear ink')}</button>
     <button id="voice-reuse">${tr('沿用試講畫記','Use rehearsal ink')}</button>
    </div>
    <label for="voice-script">${tr('講稿','Speaker notes')}</label>
    <select id="voice-section" aria-label="${tr('講稿段落','Section')}"></select>
    <textarea id="voice-script" rows="4" maxlength="20000" placeholder="${tr('可先寫講稿，錄音時照著念。','Write what you want to say here.')}"></textarea>
   </div>
   <div class="voice-options">
    <h3>${tr('這一頁怎麼講？','Narrate this slide')}</h3>
    <div id="voice-status" role="status"></div>
    <div class="voice-bar">
     <button id="voice-record" class="primary"></button>
     <button id="voice-import">${tr('匯入音檔','Import audio')}</button>
     <input hidden type="file" accept="audio/*" id="voice-upload">
     <button id="voice-stop" class="primary"></button>
     <button id="voice-cancel">${tr('取消','Cancel')}</button>
    </div>
    <p class="small" id="voice-help"></p>
    <button id="voice-paint">${tr('播放錄音，補畫重點','Play and draw highlights')}</button>
    <div class="voice-bar">
     <button id="voice-download" class="quiet">${tr('下載 WAV','Save WAV')}</button>
     <button id="voice-delete" class="quiet danger">${tr('刪除錄音','Delete recording')}</button>
    </div>
    <div id="voice-cloud-host"></div>
    <div id="voice-clone-host"></div>
    <hr>
    <h3>${tr('帶著聲音交付','Share with narration')}</h3>
    <label class="voice-auto"><input type="checkbox" checked id="voice-auto">${tr('播完自動換頁','Advance after playback')}</label>
    <button id="voice-export">${tr('下載有聲 PPTX','Download narrated PPTX')}</button>
    ${deck.slides.some(s=>s.design?.nativeData)?'<p class="small">'+tr('畫過重點的圖表與表格會使用可編輯文字與圖形對齊筆跡。另存一般 PPTX 可保留原生資料。','Marked charts and tables use editable text and shapes to keep ink aligned. Download a standard PPTX for native data.')+'</p>':''}
    <p class="small">${tr('聲音與畫記只存本機瀏覽器。只有有聲版會嵌入錄音與同步筆跡，不含講稿。請用 PowerPoint 投影片放映播放。','Takes stay in this browser. Only this file embeds recordings and timed ink. Notes are excluded. Use PowerPoint Slide Show.')}</p>
   </div>
  </div>`;
 document.body.append(dialog);
 const el=id=>/** @type {any} */(dialog.querySelector('#voice-'+id));
 const page=el('page'),section=el('section'),notes=el('script'),canvas=el('ink'),seek=el('seek');
 const audio=new Audio();
 let sectionIndex=Math.max(0,voiceSlots(deck.slides[index]).findIndex(s=>s?.id===context.section?.id));
 let cloudPanel,clonePanel,slot,loading=true,url='',mode='',operation,recorder,started=0,frame=0,tracks=[],pen=null,version=0;
 const slide=()=>deck.slides[index],part=()=>voiceSlots(slide())[sectionIndex];
 const active=()=>mode==='mic'||mode==='paint';
 const valid=()=>!!slot?.take&&!slot.stale;
 const clock=()=>mode==='mic'?(performance.now()-started)/1000:audio.currentTime;
 const time=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
 const notify=message=>{el('status').textContent=message;};
 const fail=error=>notify(error?.message||tr('操作失敗，請再試一次。','Please try again.'));
 function updateTime(){
  const seconds=clock();
  seek.value=seconds;
  el('time').textContent=time(seconds)+(valid()&&mode!=='mic'?' / '+time(slot.take.durationMs/1000):'');
 }
 function paint(){
  cancelAnimationFrame(frame);
  drawTracks(canvas,tracks,clock()*1000);
  updateTime();
  if(mode==='mic'||!audio.paused)frame=requestAnimationFrame(paint);
 }
 function resetAudio(){
  audio.pause();cancelAnimationFrame(frame);
  audio.removeAttribute('src');audio.load();
  if(url)URL.revokeObjectURL(url);
  url='';
 }
 function controls(){
  const busy=!!operation;
  clonePanel?.busy(busy||loading);cloudPanel?.busy(busy||loading);
  for(const name of ['page','section','script','prev','next','export','import','record','close'])el(name).disabled=busy||loading;
  el('close').disabled=busy;
  el('prev').disabled||=index===0;
  el('next').disabled||=index===deck.slides.length-1;
  el('record').textContent=slot?.take?tr('重新錄音','Record again'):tr('開始錄音','Record voice');
  el('record').hidden=el('import').hidden=busy;
  el('stop').hidden=!active();el('cancel').hidden=!busy||mode==='saving';
  el('stop').textContent=mode==='mic'?tr('停止並儲存','Stop and save'):tr('儲存畫記','Save ink');
  el('brush').hidden=!active();
  el('reuse').hidden=!slide().drawings.length;
  el('download').disabled=el('delete').disabled=busy||!slot?.take;
  el('paint').disabled=busy||!valid();
  el('play').disabled=seek.disabled=!valid()||(busy&&mode!=='paint');
  el('play').textContent=audio.paused?tr('播放','Play'):tr('暫停','Pause');
  el('help').textContent=active()?tr('選畫筆或半透明螢光筆，直接在投影片上畫。取消可保留舊版本。','Use the pen or translucent highlighter on the slide. Cancel to keep the previous take.'):
   tr('可邊講邊畫，也可先錄好再補畫。每段最多 5 分鐘，匯入上限 32 MiB。','Draw while speaking or add ink later. Up to 5 minutes per take, 32 MiB per import.');
  canvas.style.pointerEvents=active()?'auto':'none';
 }
 function showTake(){
  resetAudio();
  tracks=valid()?structuredClone(slot.take.drawings):[];
  if(valid()){
   url=URL.createObjectURL(new Blob([slot.take.wav],{type:'audio/wav'}));audio.src=url;
  }
  seek.max=valid()?slot.take.durationMs/1000:0;
  updateTime();drawTracks(canvas,tracks);
  const count=tracks.length;
  notify(slot?.stale?tr('講稿或版面已變更。請重新配音，舊錄音仍可下載。','Notes or layout changed. Record again or save the previous WAV.'):
   valid()?tr('已儲存 · '+count+' 筆畫記','Saved · '+count+' strokes'):tr('尚未錄音','No recording yet'));
  controls();
 }
 async function load(){
  const ticket=++version;
  resetAudio();slot=null;loading=true;
  page.value=String(index);
  const slots=voiceSlots(slide());
  section.hidden=!slots[0];
  section.replaceChildren(...slots.map((s,i)=>new Option((i+1)+' · '+(s?.title||''),String(i))));
  section.value=String(sectionIndex);
  notes.value=part()?.script??slide().notes;
  renderSlide(el('frame'),slide(),theme,index,deck.slides.length,deck.title);
  notify(tr('讀取中…','Loading…'));controls();drawTracks(canvas,[]);
  try{
   const result=await voiceSlot(db,deck,slide(),part());
   if(ticket!==version)return;
   slot=result;loading=false;showTake();
  }catch(error){if(ticket===version)fail(error);}
 }
 function begin(kind='reference'){
  if(operation||loading||!dialog.open)throw new Error(tr('請等候目前操作。','Wait for the current action.'));
  audio.pause();pen=null;
  operation=new AbortController();mode=kind;controls();
  return operation.signal;
 }
 function finish(){
  recorder=null;operation=null;mode='';pen=null;
  if(dialog.open)showTake();
 }
 function cancel(){
  operation?.abort();recorder?.cancel();finish();
 }
 function run(action){
  return async()=>{
   try{await action();}
   catch(error){
    if(error?.name==='AbortError')return;
    if(operation)cancel();
    fail(error);
   }
  };
 }
 async function commit(signal,take){
  signal.throwIfAborted();
  mode='saving';controls();
  const signature=await voiceSignature(deck,slide(),part());
  signal.throwIfAborted();
  slot=await saveVoice(context,{...slot,signature},take);finish();
 }
 async function replace(){
  return !slot?.take||await confirmAction(tr('取代這段錄音？','Replace this take?'),tr('成功後會一併取代這段舊畫記。','The new take replaces the old recording and its ink on success.'),tr('取代','Replace'));
 }
 const stop=run(async()=>{
  if(!active())return;
  const signal=operation.signal,recording=mode==='mic';
  mode='saving';controls();audio.pause();cancelAnimationFrame(frame);
  const captured=recording?await recorder.stop():slot.take;
  const drawings=tracks.map(t=>({...t,points:t.points.map(p=>({...p,t:Math.min(p.t,captured.durationMs)}))}));
  await commit(signal,{...captured,drawings});
 });
 el('stop').onclick=stop;
 el('cancel').onclick=cancel;
 el('record').onclick=run(async()=>{
  if(!await replace())return;
  const signal=begin('permission');
  notify(tr('請允許使用麥克風…','Allow microphone access…'));
  const input=await startVoiceCapture({signal,onLimit:stop,onError:error=>{if(!signal.aborted){cancel();fail(error);}}});
  if(signal.aborted){input.cancel();return;}
  recorder=input;mode='mic';started=performance.now();tracks=[];
  notify(tr('● 錄音中，請照著講稿念','● Recording. Read your notes aloud.'));
  controls();paint();
 });
 el('import').onclick=()=>el('upload').click();
 el('upload').onchange=run(async()=>{
  const file=el('upload').files[0];el('upload').value='';
  if(!file||!await replace())return;
  const signal=begin('import');notify(tr('讀取錄音…','Reading audio…'));
  const data=await normalizeVoice(file);
  await commit(signal,{...data,drawings:[]});
 });
 el('delete').onclick=run(async()=>{
  if(await confirmAction(tr('刪除這段聲音與畫記？','Delete this take and its ink?'),tr('不影響講稿與其他頁。','Your notes and other slides are unaffected.'),tr('刪除','Delete')))
   await commit(begin('saving'),null);
 });
 el('download').onclick=()=>download(new Blob([slot.take.wav],{type:'audio/wav'}),'voice-'+(index+1)+'-'+(sectionIndex+1)+'.wav');
 el('paint').onclick=run(async()=>{
  begin('paint');audio.currentTime=0;paint();
  notify(tr('跟著聲音畫重點，可暫停再畫。','Draw with the audio. Pause to mark a specific moment.'));
  await audio.play();
 });
 el('play').onclick=run(async()=>{if(audio.paused)await audio.play();else audio.pause();});
 audio.onplay=()=>{controls();paint();};
 audio.onpause=()=>{controls();paint();};
 audio.onseeked=paint;
 seek.oninput=()=>{pen=null;audio.currentTime=Number(seek.value);paint();};
 const colors={pen:el('color').value,highlighter:HIGHLIGHTER.color};
 let tool='pen';
 for(const name of Object.keys(colors)){
  el(name).onclick=()=>{
   colors[tool]=el('color').value;
   el(tool).setAttribute('aria-pressed','false');
   tool=name;
   el(tool).setAttribute('aria-pressed','true');
   el('color').value=colors[tool];
   el('color').ariaLabel=tool==='pen'?tr('畫筆顏色','Pen color'):tr('螢光筆顏色','Highlighter color');
  };
 }
 const full=extra=>tracks.reduce((n,t)=>n+t.points.length,extra)>LIMITS.points;
 const inkLimit=()=>notify(tr('畫記已達上限。','Ink limit reached.'));
 function point(e){
  const rect=canvas.getBoundingClientRect(),unit=v=>Math.max(0,Math.min(1,v));
  return {x:unit((e.clientX-rect.left)/rect.width),y:unit((e.clientY-rect.top)/rect.height),t:Math.max(0,Math.floor(clock()*1000))};
 }
 canvas.onpointerdown=e=>{
  if(!active()||pen||!e.isPrimary)return;
  if(tracks.length>=LIMITS.strokes)return notify(tr('每頁最多 160 筆畫記。','Up to 160 strokes per page.'));
  if(full(2))return inkLimit();
  const start=point(e),marker=tool==='highlighter';
  // A tap needs a short path even with a flat marker tip.
  const epsilon=marker?.008:.0001;
  const dot={...start,x:start.x<=1-epsilon?start.x+epsilon:start.x-epsilon};
  pen={color:el('color').value,width:marker?HIGHLIGHTER.width:7,...(marker?{tool}:{}),points:[start,dot]};
  tracks.push(pen);canvas.setPointerCapture(e.pointerId);e.preventDefault();paint();
 };
 canvas.onpointermove=e=>{
  if(!pen||!e.isPrimary)return;
  if(full(1)){pen=null;return inkLimit();}
  const p=point(e);p.t=Math.max(p.t,pen.points.at(-1).t);pen.points.push(p);
  if(mode==='paint'&&audio.paused)paint();
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{pen=null;};
 el('undo').onclick=()=>{pen=null;tracks.pop();paint();};
 el('clear').onclick=()=>{pen=null;tracks=[];paint();};
 el('reuse').onclick=()=>{pen=null;tracks=structuredClone(slide().drawings);paint();};
 notes.onchange=()=>{
  try{
   deck=context.onScript(index,sectionIndex,notes.value);context.deck=deck;
   if(slot?.take){slot.stale=true;showTake();}
  }catch(error){notes.value=part()?.script??slide().notes;fail(error);}
 };
 const jump=i=>{index=i;sectionIndex=0;void load();};
 page.replaceChildren(...deck.slides.map((s,i)=>new Option((i+1)+' / '+deck.slides.length+'  '+s.title,String(i))));
 page.onchange=()=>jump(Number(page.value));
 section.onchange=()=>{sectionIndex=Number(section.value);void load();};
 el('prev').onclick=()=>jump(index-1);el('next').onclick=()=>jump(index+1);
 el('export').onclick=run(async()=>{
  const signal=begin('export');
  const done=await exportVoice(context,el('auto').checked,signal,notify);
  signal.throwIfAborted();finish();
  if(done)notify(tr('已匯出有聲簡報。','Narrated slides exported.'));
 });
 function close(){
  if(!dialog.open)return;
  ++version;operation?.abort();recorder?.cancel();clonePanel?.dispose();
  cancelAnimationFrame(frame);audio.onpause=audio.onplay=audio.onseeked=null;
  resetAudio();dialog.close();dialog.remove();
  window.removeEventListener('pagehide',close);context.onExit(index);
 }
 dialog.oncancel=e=>{e.preventDefault();if(!operation)close();else if(mode!=='saving')cancel();};
 el('close').onclick=close;
 window.addEventListener('pagehide',close);
 async function generate(synthesize,all,approve=null){
  if(!approve&&!all&&!await replace())return;
  const signal=begin('generate');
  const pending=[];
  let count=0,skipped=0;
  try{
   for(const [i,item] of deck.slides.entries()){
    for(const [j,section] of voiceSlots(item).entries()){
     const here=i===index&&j===sectionIndex;
     if(!all&&!here)continue;
     const script=(section?.script??item.notes).trim();
     if(all&&(!script||script.length>600||section?.kind==='demo')){skipped++;continue;}
     signal.throwIfAborted();
     const target=here?{...slot,signature:await voiceSignature(deck,item,section)}:await voiceSlot(db,deck,item,section);
     if(all&&target.take){skipped++;continue;}
     signal.throwIfAborted();
     pending.push({target,script,i,j,here});
    }
   }
   if(approve&&pending.length&&!await approve(pending,signal))return;
   for(const {target,script,i,j,here} of pending){
    signal.throwIfAborted();
    notify(tr('正在朗讀第 '+(i+1)+' 頁，第 '+(j+1)+' 段…','Generating slide '+(i+1)+', part '+(j+1)+'…'));
    const audio=await synthesize(script,signal);
    signal.throwIfAborted();
    mode='saving';controls();
    const saved=await saveVoice(context,target,{...audio,drawings:[]});
    if(here)slot=saved;
    count++;mode='generate';controls();
   }
  }catch(error){
   if(!signal.aborted)throw error;
  }finally{if(!signal.aborted)finish();}
  if(!signal.aborted)notify(tr('已產生 '+count+' 段，略過 '+skipped+' 段。','Generated '+count+' · skipped '+skipped+'.'));
 }
 dialog.showModal();
 if(context.voiceSettings)cloudPanel=setupCloudVoice({host:el('cloud-host'),tr,settings:context.voiceSettings,generate,confirmAction,fail});
 if(context.local)clonePanel=setupVoiceClone({host:el('clone-host'),tr,notify,begin,finish,generate});
 void load();
}
