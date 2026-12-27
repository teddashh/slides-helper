import {voiceKey,voiceSlots,voiceSignature,joinTakes,maxVoiceBytes} from './core/voice-timeline.js';
import {readDocument,writeVoiceTake} from './storage.js';
import {selectExport} from './core/export-selection.js';
import {browserPowerPoint} from './browser-pptx.js';

export async function voiceSlot(db,deck,slide,section){
 const key=voiceKey(deck,slide,section);
 const [take,signature]=await Promise.all([readDocument(db,key),voiceSignature(deck,slide,section)]);
 return {key,take,signature,stale:!!take&&take.signature!==signature};
}

export async function saveVoice({db,projectVersion},slot,recording){
 const take=recording?{...recording,id:crypto.randomUUID(),signature:slot.signature}:null;
 await writeVoiceTake(db,await projectVersion(),slot.key,slot.take,take);
 return {...slot,take,stale:false};
}

// Never send the speaker's WAV to the document conversion service. Keep the
// visible content and approved ink, dropping speaker scripts and source data.
export async function exportVoice({db,deck,tr,confirmAction,download,filename},autoAdvance,signal,progress){
 const pages=[],missing=[];
 const copy=selectExport(deck,'1-'+deck.slides.length);
 let bytes=0;
 for(const [i,slide] of deck.slides.entries()){
  signal.throwIfAborted();
  progress((i+1)+' / '+deck.slides.length);
  const takes=[];
  for(const section of voiceSlots(slide)){
   const {take,stale}=await voiceSlot(db,deck,slide,section);
   if(!take||stale){takes.length=0;break;}
   if(bytes+take.wav.byteLength>maxVoiceBytes)throw new Error(tr('配音超過 128 MiB，請分成較短的簡報。','Audio exceeds 128 MiB. Split the presentation.'));
   bytes+=take.wav.byteLength;
   takes.push(take);
  }
  if(takes.length){
   const {wav,durationMs,drawings}=joinTakes(takes);
   copy.slides[i].drawings=drawings;
   pages.push({wav,durationMs});
  }else{missing.push(i+1);pages.push(null);}
 }
 if(missing.length===pages.length)throw new Error(tr('請先完成至少一頁的配音。分段講稿需要每段都有錄音。','First record at least one complete slide, including all its sections.'));
 signal.throwIfAborted();
 if(missing.length){
  const list=missing.join(', ');
  if(!await confirmAction(tr('部分頁面沒有完整配音','Incomplete recordings'),
   tr('第 '+list+' 頁缺少錄音或內容已變更，將靜音、略過這些頁面的畫記並手動換頁。','Slides '+list+' have missing or outdated audio. They will play without audio or ink and require manual advance.'),
   tr('仍要匯出','Export anyway')))return false;
 }
 progress(tr('正在這台裝置打包…','Packaging on this device…'));
 const blob=await browserPowerPoint(copy,{narration:{pages,autoAdvance},cancel:signal});
 signal.throwIfAborted();
 download(blob,filename('narrated.pptx'));
 return true;
}
