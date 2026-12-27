import {test,expect} from '@playwright/test';

test.use({launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}});

test('real browser microphone stops, yields a playable local WAV and imports it again without upload',async({page})=>{
 const posts=[];
 page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))posts.push(r.url());});
 await page.goto('http://127.0.0.1:4174/dist/');
 const result=await page.evaluate(async()=>{
  const {startVoiceCapture,normalizeVoice}=await import('./voice-capture.js');
  const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const streams=[];
  navigator.mediaDevices.getUserMedia=async options=>{
   const stream=await original(options);streams.push(stream);return stream;
  };
  const take=await startVoiceCapture();
  await new Promise(resolve=>setTimeout(resolve,900));
  const {wav,durationMs}=await take.stop();
  const header=new DataView(wav.buffer);
  // Positive peaks can gain one bit when passed back through Web Audio.
  header.setInt16(44,27293,true);
  const other=await normalizeVoice(new File([wav],'voice.wav',{type:'audio/wav'}));
  const same=wav.every((value,i)=>value===other.wav[i]);
  const decoded=await new OfflineAudioContext(1,1,16000).decodeAudioData(other.wav.buffer);
  const cancelled=await startVoiceCapture();
  cancelled.cancel();
  let error;
  try{await cancelled.stop();}catch(e){error=e.name;}
  return {same,durationMs,second:other.durationMs,bytes:wav.byteLength,rate:header.getUint32(24,true),bits:header.getUint16(34,true),channels:header.getUint16(22,true),samples:decoded.length,playing:decoded.getChannelData(0).some(n=>n!==0),tracks:streams.flatMap(stream=>stream.getTracks().map(t=>t.readyState)),error};
 });
 expect(result).toMatchObject({channels:1,bits:16,rate:16000,tracks:['ended','ended'],error:'AbortError',playing:true});
 expect(result.same).toBe(true);
 expect(result.durationMs).toBeGreaterThan(400);
 expect(result.second).toBe(result.durationMs);
 expect(result.bytes).toBe(44+result.samples*2);
 expect(posts).toEqual([]);
});
test('browser accepts stereo tracks, preserves silence length and rejects corrupt audio',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {normalizeVoice}=await import('./voice-capture.js');
  const stereo=new Uint8Array(44+32000),h=new DataView(stereo.buffer);
  for(const [offset,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])stereo.set(new TextEncoder().encode(tag),offset);
  for(const [offset,value] of [[4,stereo.length-8],[16,16],[24,8000],[28,32000],[40,32000]])h.setUint32(offset,value,true);
  for(const [offset,value] of [[20,1],[22,2],[32,4],[34,16]])h.setUint16(offset,value,true);
  for(let i=44;i<16044;i+=4)h.setInt16(i,16384,true);
  const {wav,durationMs}=await normalizeVoice(new Blob([stereo],{type:'audio/wav'}));
  const pcm=new DataView(wav.buffer);
  let error='';
  try{await normalizeVoice(new Blob(['broken'],{type:'audio/wav'}));}catch(e){error=e.message;}
  return {durationMs,voice:pcm.getInt16(4044,true),silence:pcm.getInt16(24044,true),error};
 });
 expect(result.durationMs).toBe(1000);
 expect(result.voice).toBeCloseTo(8192,-2);
 expect(result.silence).toBe(0);
 expect(result.error).toMatch(/WAV/);
});

test('an import longer than five minutes is refused before allocating a decoded buffer',async({page})=>{
 await page.goto('/');
 const issue=await page.evaluate(async()=>{
  const {normalizeVoice}=await import('./voice-capture.js');
  const frames=301*8000,bytes=new Uint8Array(44+frames),h=new DataView(bytes.buffer);
  for(const [offset,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])bytes.set(new TextEncoder().encode(tag),offset);
  for(const [offset,value] of [[4,bytes.length-8],[16,16],[24,8000],[28,8000],[40,frames]])h.setUint32(offset,value,true);
  for(const [offset,value] of [[20,1],[22,1],[32,1],[34,8]])h.setUint16(offset,value,true);
  let decoded=false;
  OfflineAudioContext.prototype.decodeAudioData=async()=>{decoded=true;throw new Error('unexpected decoding');};
  try{await normalizeVoice(new Blob([bytes],{type:'audio/wav'}));}catch(e){return {message:e.message,decoded};}
 });
 expect(issue.decoded).toBe(false);
 expect(issue.message).toContain('5 minutes');
});
