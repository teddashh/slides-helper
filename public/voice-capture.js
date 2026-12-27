// Keep audio on this device. Web Audio resamples both microphone takes and
// imported files before we write a portable mono PCM WAV for PowerPoint.
const rate=16000,maxSeconds=300,maxBytes=32*1024*1024;
const fileError='無法讀取音訊，請改用 WAV 或 MP3。 / Cannot read the recording. Try WAV or MP3.';
const durationError='每頁錄音最多 5 分鐘。 / Each recording can be up to 5 minutes.';
const sizeError='錄音檔上限為 32 MiB。 / Recordings must be at most 32 MiB.';
const unavailable='請使用 HTTPS 或 localhost，或匯入錄音。 / Use HTTPS or localhost, or import an audio file.';
const interrupted='錄音已中斷，請檢查麥克風後重錄。 / Recording interrupted. Check your microphone and try again.';
const cancelled=()=>new DOMException('Recording cancelled','AbortError');

function waveHeader(frames){
 const pcm=new Uint8Array(44),header=new DataView(pcm.buffer);
 const tag=(at,text)=>pcm.set(new TextEncoder().encode(text),at);
 tag(0,'RIFF');header.setUint32(4,36+frames*2,true);tag(8,'WAVEfmt ');
 header.setUint32(16,16,true);header.setUint16(20,1,true);header.setUint16(22,1,true);
 header.setUint32(24,rate,true);header.setUint32(28,rate*2,true);
 header.setUint16(32,2,true);header.setUint16(34,16,true);
 tag(36,'data');header.setUint32(40,frames*2,true);
 return pcm;
}
function monoWave(buffer,frames){
 const pcm=new Uint8Array(44+frames*2),header=new DataView(pcm.buffer);
 pcm.set(waveHeader(frames));
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
 for(let i=0;i<frames;i++){
  let sum=0;
  for(const channel of channels)sum+=channel[i];
  header.setInt16(44+2*i,Math.min(32767,Math.max(-32768,Math.round(sum*32768/channels.length))),true);
 }
 return {wav:pcm,durationMs:Math.max(1,Math.round(frames*1000/rate))};
}

// Reject overlong compressed files before decoding a potentially large PCM
// buffer. Microphone WebM chunks may lack a duration and have a separate timer.
async function inspectImport(blob){
 // Never ask the media player to open a playlist, including renamed files.
 const prefix=new Uint8Array(await blob.slice(0,44).arrayBuffer());
 // Compare every header byte against the encoder, including both lengths.
 // Web Audio may otherwise change full-scale samples on a second import.
 const frames=(blob.size-44)/2;
 if(frames>0&&Number.isInteger(frames)&&waveHeader(frames).every((b,i)=>prefix[i]===b)){
  if(frames>maxSeconds*rate)throw new Error(durationError);
  return {wav:new Uint8Array(await blob.arrayBuffer()),durationMs:Math.max(1,Math.round(frames*1000/rate))};
 }
 const tag=String.fromCharCode(...prefix);
 const webm=tag.startsWith('\x1aE\xdf\xa3');
 const mpeg=prefix[0]===255&&prefix[1]>=224;
 if(!webm&&!mpeg&&!/^(RIFF|FORM|OggS|fLaC|ID3|....ftyp)/s.test(tag))throw new Error(fileError);
 const audio=new Audio(),url=URL.createObjectURL(blob);
 let timer;
 try{
  await new Promise((resolve,reject)=>{
   const fail=()=>reject(new Error(fileError));
   timer=setTimeout(fail,10000);
   audio.preload='metadata';
   audio.onloadedmetadata=()=>resolve(undefined);
   audio.onerror=fail;
   audio.src=url;
  });
  if(!Number.isFinite(audio.duration))throw new Error(fileError);
  if(audio.duration>maxSeconds)throw new Error(durationError);
 }finally{
  clearTimeout(timer);
  audio.onloadedmetadata=audio.onerror=null;
  audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);
 }
}

async function decodeVoice(blob,recorded){
 if(!blob?.size)throw new Error('沒有錄到聲音，請再試一次。 / The recording is empty. Please try again.');
 if(blob.size>maxBytes)throw new Error(sizeError);
 if(!recorded){
  const original=await inspectImport(blob);
  if(original)return original;
 }
 let decoded;
 try{
  const context=new OfflineAudioContext(1,1,rate);
  decoded=await context.decodeAudioData(await blob.arrayBuffer());
 }catch{throw new Error(fileError);}
 if(!decoded.length||!decoded.numberOfChannels)throw new Error(fileError);
 if(!recorded&&decoded.duration>maxSeconds)throw new Error(durationError);
 // A recorder's last packet can straddle the cut-off. Keep exactly five minutes.
 return monoWave(decoded,Math.min(decoded.length,maxSeconds*rate));
}

/** @param {Blob} blob */
export function normalizeVoice(blob){return decodeVoice(blob,false);}

function closeStream(stream){for(const track of stream.getTracks())track.stop();}

async function microphone(signal){
 if(signal?.aborted)throw cancelled();
 if(!globalThis.navigator?.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw new Error(unavailable);
 return new Promise((resolve,reject)=>{
  // Permission requests cannot be cancelled by getUserMedia. A late grant
  // still returns hardware access and must be shut down immediately.
  let expired=false;
  const abort=()=>end(cancelled());
  const deny=()=>end(new Error('請允許麥克風並確認裝置可用，或匯入錄音。 / Check microphone permission and device availability, or import an audio file.'));
  const timer=setTimeout(deny,60000);
  function cleanup(){
   clearTimeout(timer);
   signal?.removeEventListener('abort',abort);
   globalThis.removeEventListener?.('pagehide',abort);
  }
  function end(error){expired=true;cleanup();reject(error);}
  signal?.addEventListener('abort',abort,{once:true});
  globalThis.addEventListener?.('pagehide',abort,{once:true});
  try{
   navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false}).then(stream=>{
    cleanup();
    if(expired)closeStream(stream);
    else resolve(stream);
   },deny);
  }catch{deny();}
 });
}

/** @param {{signal?:AbortSignal,onLimit?:()=>void,onError?:(error:Error)=>void}} [options] */
export async function startVoiceCapture({signal,onLimit,onError}={}){
 const stream=await microphone(signal);
 if(signal?.aborted){closeStream(stream);throw cancelled();}
 let recorder;
 try{recorder=new MediaRecorder(stream,{audioBitsPerSecond:64000});}
 catch{closeStream(stream);throw new Error(unavailable);}
 const parts=[];
 let bytes=0,limit,timeout,failure=null,stopping=false,result,finish;
 const ended=new Promise(resolve=>{finish=resolve;});
 const disconnect=()=>fail(new Error(interrupted));
 function cleanup(){
  clearTimeout(limit);clearTimeout(timeout);
  signal?.removeEventListener('abort',cancel);
  globalThis.removeEventListener?.('pagehide',cancel);
  for(const track of stream.getTracks())track.removeEventListener('ended',disconnect);
  closeStream(stream);
 }
 function fail(error){
  if(failure)return;
  failure=error;
  parts.length=0;
  cleanup();finish();
  if(!stopping&&error.name!=='AbortError')onError?.(error);
 }
 function cancel(){fail(cancelled());}
 function requestEnd(){
  if(stopping||failure)return;
  stopping=true;
  clearTimeout(limit);
  timeout=setTimeout(disconnect,5000);
  try{recorder.stop();}catch{disconnect();}
  closeStream(stream);
 }
 recorder.addEventListener('dataavailable',event=>{
  if(failure||!event.data?.size)return;
  bytes+=event.data.size;
  if(bytes>maxBytes){fail(new Error(sizeError));return;}
  parts.push(event.data);
 });
 recorder.addEventListener('error',disconnect);
 recorder.addEventListener('stop',()=>{
  if(!stopping){disconnect();return;}
  clearTimeout(timeout);finish();
  if(!result)cleanup();
 });
 for(const track of stream.getTracks())track.addEventListener('ended',disconnect);
 signal?.addEventListener('abort',cancel,{once:true});
 globalThis.addEventListener?.('pagehide',cancel,{once:true});
 try{recorder.start(1000);}
 catch{cancel();throw new Error(unavailable);}
 limit=setTimeout(()=>{requestEnd();if(!failure)onLimit?.();},maxSeconds*1000);
 async function collect(){
  requestEnd();await ended;
  try{
   if(failure)throw failure;
   const data=await decodeVoice(new Blob(parts,{type:recorder.mimeType}),true);
   if(failure)throw failure;
   return data;
  }finally{parts.length=0;cleanup();}
 }
 return {stop:()=>result??=collect(),cancel};
}
