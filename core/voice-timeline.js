import {wavDurationMs} from './pptx-narration.js';
import {LIMITS} from './deck.js';

// A sectioned slide uses the individual scripts, never both them and its notes.
export const voiceSlots=slide=>slide.sections?.length?slide.sections:[null];
export const voicePrefix=id=>'voice:'+JSON.stringify(id)+':';
export const voiceKey=(deck,slide,section)=>voicePrefix(deck.id)+JSON.stringify([slide.id,section?.id??null]);

export async function voiceSignature(deck,slide,section){
 const {theme,title}=deck;
 const {layout,title:heading,body,design,icons,image,regions}=slide;
 const source=JSON.stringify([theme,...(deck.brand?[deck.brand]:[]),title,layout,heading,body,design,icons,image,regions,...(slide.photo?[slide.photo]:[]),section?.kind,section?.script??slide.notes]);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}

export const maxVoiceBytes=128*1024*1024;
export function joinTakes(takes){
 const drawings=[];
 let bytes=0,points=0;
 if(!takes.length)throw new Error('Missing narration');
 for(const take of takes){
  const {wav}=take,duration=wavDurationMs(wav);
  const info=new DataView(wav.buffer,wav.byteOffset,wav.byteLength);
  if(info.getUint32(24,true)!==16000||info.getUint16(22,true)!==1||duration>300000)
   throw new Error('錄音格式或長度不符。 / Invalid recording format or length.');
  const offset=Math.round(bytes/32);
  for(const track of take.drawings){
   points+=track.points.length;
   if(points>LIMITS.points||drawings.length>=LIMITS.strokes)throw new Error('此頁畫記過多，請減少筆畫。 / Reduce the ink on this slide.');
   drawings.push({...track,points:track.points.map(p=>({...p,t:offset+Math.min(duration,p.t)}))});
  }
  bytes+=wav.length-44;
  if(bytes>1800000*32)throw new Error('每頁連續配音上限 30 分鐘。 / Split slides longer than 30 minutes.');
 }
 if(takes.length===1)return {wav:takes[0].wav,durationMs:wavDurationMs(takes[0].wav),drawings};
 const wav=new Uint8Array(bytes+44);
 wav.set(takes[0].wav.subarray(0,44));
 const header=new DataView(wav.buffer);
 header.setUint32(4,bytes+36,true);header.setUint32(40,bytes,true);
 let position=44;
 for(const take of takes){wav.set(take.wav.subarray(44),position);position+=take.wav.length-44;}
 return {wav,durationMs:wavDurationMs(wav),drawings};
}
