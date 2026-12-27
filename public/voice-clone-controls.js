import {normalizeVoice,startVoiceCapture} from './voice-capture.js';

const endpoint='./api/voice-clone';
const example=['大家好，今天我想分享一個有趣的發現。讓我們先看看第一張圖。','Hello everyone. Today I want to share an interesting discovery. Let’s look at the first chart.'];
function encode(wav){
 let binary='';
 for(let i=0;i<wav.length;i+=16384)binary+=String.fromCharCode(...wav.subarray(i,i+16384));
 return btoa(binary);
}

export function setupVoiceClone({host,tr,notify,begin,finish,generate}){
 const closed=new AbortController();
 const permitted=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&!document.querySelector('meta[name="storage-namespace"],meta[name="slides-mode"][content="static"]');
 if(!permitted)return {busy(){},dispose(){}};
 const root=document.createElement('details');root.id='voice-clone';host.append(root);
 const status=document.createElement('p');
 status.setAttribute('role','status');status.className='small';
 const heading=document.createElement('summary');heading.textContent=tr('用我的聲音讀稿 · 本機 AI','Read in my voice · Local AI');
 root.append(heading,status);
 let reference='',url='',locked=false,stopRecording=null;
 const controls=document.createElement('div');
 const text=document.createElement('textarea');
 text.rows=3;text.id='voice-reference-text';text.maxLength=300;text.autocomplete='off';
 text.placeholder=tr(...example);
 const file=document.createElement('input');
 file.type='file';file.accept='audio/*';file.id='voice-reference-file';
 const consent=document.createElement('input');
 consent.type='checkbox';consent.id='voice-consent';consent.autocomplete='off';
 const player=document.createElement('audio');player.id='voice-reference-player';player.controls=true;player.hidden=true;
 const label=(copy,control)=>{
  const item=document.createElement('label');
  if(control===consent)item.append(control,copy);else item.append(copy,control);
  return item;
 };
 function button(id,copy,click){
  const b=document.createElement('button');b.id='voice-'+id;b.type='button';b.textContent=copy;
  b.onclick=()=>{void click();};return b;
 }
 function report(error){
  if(!closed.signal.aborted&&error.name!=='AbortError')notify(error.message);
 }
 function clear(){
  player.pause();player.removeAttribute('src');player.load();player.hidden=true;
  if(url)URL.revokeObjectURL(url);
  url=reference=file.value=text.value='';consent.checked=false;
  status.textContent='';busy(locked);
 }
 const record=button('reference-record',tr('錄製聲音樣本','Record sample'),()=>take(true));
 const stop=button('reference-stop',tr('停止錄製','Stop recording'),()=>stopRecording?.());
 const remove=button('reference-clear',tr('清除樣本','Clear sample'),clear);
 const current=button('generate',tr('用我的聲音讀這段','Generate this script'),()=>run(false));
 const batch=button('batch',tr('補齊缺少的配音','Fill missing recordings'),()=>run(true));
 function busy(flag){
  locked=flag;
  for(const element of [text,record,file,consent,remove])element.disabled=flag;
  record.hidden=Boolean(stopRecording);stop.hidden=stop.disabled=!stopRecording;
  remove.disabled=flag||(!reference&&!text.value);
  current.disabled=batch.disabled=flag||!reference||!consent.checked||!/[\p{L}\p{N}]/u.test(text.value);
  if(flag)player.pause();
 }
 async function recordSample(signal){
  let end,fail;
  const wait=new Promise((resolve,reject)=>{end=resolve;fail=reject;});
  const capture=await startVoiceCapture({signal,onError:fail});
  signal.throwIfAborted();
  stopRecording=end;busy(true);
  signal.addEventListener('abort',end,{once:true});
  const start=performance.now();
  function tick(){
   const seconds=Math.ceil((15000-performance.now()+start)/1000);
   status.textContent=tr('錄製中，剩餘 '+seconds+' 秒','Recording · '+seconds+'s left');
  }
  tick();const timer=setInterval(tick,250),limit=setTimeout(end,14800);
  try{
   await wait;
   signal.throwIfAborted();
   return await capture.stop();
  }finally{
   clearTimeout(limit);clearInterval(timer);
   signal.removeEventListener('abort',end);
   capture.cancel();if(stopRecording===end){stopRecording=null;busy(locked);}
  }
 }
 async function take(mic){
  const source=file.files?.[0];file.value='';
  if(locked||(!mic&&!source))return;
  let signal,issue;
  try{
   signal=AbortSignal.any([closed.signal,begin()]);
   signal.addEventListener('abort',()=>{status.textContent='';},{once:true});
   const transcript=text.value.trim()||tr(...example);
   if(mic&&reference&&!text.value.trim())throw new Error(tr('請輸入想朗讀的句子。','Enter a sentence to read.'));
   if(mic)text.value=transcript;
   status.textContent=mic?tr('請允許麥克風，照著下方文字朗讀。','Allow microphone access and read the text below.'):tr('讀取樣本中…','Reading sample…');
   const sample=mic?await recordSample(signal):await normalizeVoice(source);
   signal.throwIfAborted();
   const wav=sample.wav;
   if(wav.length<44+3*32000||wav.length>44+15*32000)throw new Error(tr('請提供 3 到 15 秒的聲音。','Use a sample between 3 and 15 seconds.'));
   clear();
   reference=encode(wav);url=URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));
   player.src=url;player.hidden=false;
   text.value=mic?transcript:'';
   if(!mic)text.focus();
  }catch(e){issue=e;}
  finally{
   if(signal&&!signal.aborted){
    status.textContent=reference?tr('樣本已就緒，請核對逐字稿。','Sample ready. Check the transcript.') : '';
    finish();
   }
  }
  if(issue&&!signal?.aborted)report(issue);
 }
 async function synthesize(script,signal){
  if(!reference||!consent.checked||closed.signal.aborted)throw new DOMException('Cancelled','AbortError');
  if(!script.trim()||script.length>600)throw new Error(tr('每段需有講稿且最多 600 字。請先分段。','Provide a script of up to 600 characters per segment.'));
  const active=AbortSignal.any([signal,closed.signal,AbortSignal.timeout(910000)]);
  const response=await fetch(endpoint,{method:'POST',signal:active,redirect:'error',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({text:script,referenceText:text.value.trim(),referenceWav:reference,consent:true})});
  if(!response.ok){
   const detail=await response.json().catch(()=>({}));
   throw new Error(detail.error||tr('產生配音失敗，請重試。','Could not generate speech. Try again.'));
  }
  const audio=await normalizeVoice(await response.blob());
  active.throwIfAborted();return audio;
 }
 async function run(all){
  if(current.disabled)return;
  player.pause();
  try{await generate(synthesize,all);}catch(e){report(e);}
 }
 file.onchange=()=>{void take(false);};
 text.oninput=consent.onchange=()=>busy(locked);
 const hint=document.createElement('p');hint.className='small';
 hint.textContent=tr('錄製 3–15 秒，或匯入自己的錄音。樣本和講稿只交給本機合成，關閉視窗即清除樣本。每段最多 600 字。','Record 3–15 seconds or import your voice. Only the local server receives the sample and script. Closing this window clears the sample. Up to 600 characters per segment.');
 controls.append(hint,label(tr('逐字稿，請照著讀或填入錄音原文','Read this aloud or transcribe your recording'),text),record,stop,
  label(tr('或匯入聲音樣本','Or import a sample'),file),player,remove,
  label(tr('這是我的聲音。我同意在本機合成，僅供非商業使用（ZipVoice CC BY-NC）。','This is my voice. I consent to local synthesis for noncommercial use only (ZipVoice CC BY-NC).'),consent),current,batch);
 busy(false);
 async function load(){
  status.textContent=tr('檢查本機模型中…','Checking the local model…');
  try{
   const r=await fetch(endpoint,{signal:AbortSignal.any([closed.signal,AbortSignal.timeout(6000)]),cache:'no-store',redirect:'error'});
   if(r.ok&&(await r.json()).available===true&&!closed.signal.aborted){status.textContent='';root.append(controls);return;}
  }catch{/* Keep recording available when the optional model is missing. */}
  if(closed.signal.aborted)return;
  status.textContent=tr('本機未啟用 ZipVoice。仍可直接錄音。若同意 CC BY-NC 非商業用途條款，可用 Python 3.12+ 和 uv 安裝模型並啟動本機版。','ZipVoice is unavailable. You can still record your voice. If you accept the CC BY-NC noncommercial terms, install and start locally with Python 3.12+ and uv.');
  const code=document.createElement('pre');
  code.textContent='python3 scripts/install-zipvoice.py --accept-noncommercial\nSLIDES_ZIPVOICE_DIR="$HOME/.local/share/slides-helper/zipvoice" npm start';
  root.append(code);
 }
 void load();
 return {busy,dispose(){closed.abort();clear();root.remove();}};
}
