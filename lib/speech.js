import {spawn} from 'node:child_process';
import {access,constants} from 'node:fs/promises';
import path from 'node:path';
import {parentPort} from 'node:worker_threads';
export const NARRATION_VOICES=Object.freeze([{id:'en-us',label:'English (US)'},{id:'en-gb',label:'English (UK)'},{id:'cmn',label:'中文（普通話）'},{id:'yue',label:'中文（粵語）'},{id:'es',label:'Español'},{id:'fr',label:'Français'},{id:'de',label:'Deutsch'}]);
const failure=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
let resolved;
async function executable(){
 if(resolved)return resolved;const configured=process.env.SLIDES_ESPEAK;
 const candidates=configured?[configured]:(process.env.PATH||'').split(path.delimiter).flatMap(directory=>['espeak-ng','espeak'].map(name=>path.join(directory,name)));
 for(const candidate of candidates){try{await access(candidate,constants.X_OK);resolved=candidate;return candidate;}catch{/* Try the next local executable. */}}
 throw failure('Install eSpeak NG for CPU narration, or use the device voice controls.',503);
}
export async function narrationCapabilities(){try{await executable();return {available:true,voices:NARRATION_VOICES,maxCharacters:6000,format:'audio/wav'};}catch{return {available:false,voices:NARRATION_VOICES,maxCharacters:6000,format:'audio/wav'};}}
export function validateNarration(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['text','voice','rate'].includes(key)))throw failure('Narration requires text, voice and rate only');
 if(typeof value.text!=='string'||!value.text.trim()||value.text.length>6000||[...value.text].some(c=>c.charCodeAt(0)<32&&![9,10,13].includes(c.charCodeAt(0))))throw failure('Narration text must contain 1 to 6000 characters');
 const voice=value.voice||'en-us',rate=value.rate??175;
 if(!NARRATION_VOICES.some(item=>item.id===voice))throw failure('Choose a supported local narration voice');
 if(!Number.isSafeInteger(rate)||rate<80||rate>300)throw failure('Narration speed must be 80 to 300 words per minute');return {text:value.text,voice,rate};
}
export async function synthesizeNarration(value,{timeoutMs=20000,maxBytes=20*1024*1024}={}){
 const request=validateNarration(value),binary=await executable();
 return new Promise((resolve,reject)=>{
  const child=spawn(binary,['--stdout','--stdin','-v',request.voice,'-s',String(request.rate)],{stdio:['pipe','pipe','ignore'],detached:process.platform!=='win32'});if(child.pid)parentPort?.postMessage({childStarted:child.pid});
  let size=0,settled=false;const chunks=[];
  const kill=()=>{if(child.pid)try{process.kill(process.platform==='win32'?child.pid:-child.pid,'SIGKILL');}catch{/* The child already exited. */}};
  const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);if(child.pid)parentPort?.postMessage({childEnded:child.pid});error?reject(error):resolve(result);};
  const timer=setTimeout(()=>{kill();finish(failure('Narration timed out. Split this script into shorter sections.',504));},timeoutMs);timer.unref();
  child.stdout.on('data',chunk=>{size+=chunk.length;if(size>maxBytes){kill();finish(failure('Narration exceeds the audio budget. Split this script into shorter sections.',413));}else chunks.push(chunk);});child.stdin.on('error',()=>{});
  child.once('error',()=>finish(failure('The local narration engine could not start.',503)));
  child.once('close',code=>{
   if(settled)return;if(code!==0)return finish(failure('The local voice could not synthesize this script.',422));
   const wav=Buffer.concat(chunks);if(wav.length<44||wav.subarray(0,4).toString()!=='RIFF'||wav.subarray(8,12).toString()!=='WAVE')return finish(failure('The narration engine returned invalid audio.',422));
   wav.writeUInt32LE(wav.length-8,4);let found=false;
   for(let offset=12;offset+8<=wav.length;){const length=wav.readUInt32LE(offset+4);if(wav.subarray(offset,offset+4).toString()==='data'){wav.writeUInt32LE(wav.length-offset-8,offset+4);found=true;break;}offset+=8+length+(length%2);}
   if(!found)return finish(failure('The narration engine returned an incomplete WAV file.',422));finish(null,wav);
  });child.stdin.end(request.text);
 });
}
