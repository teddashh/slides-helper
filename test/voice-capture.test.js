import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeVoice,startVoiceCapture} from '../public/voice-capture.js';

function fakeDevice(t){
 const track=Object.assign(new EventTarget(),{stop(){this.stopped=true;},stopped:false,readyState:'live'});
 const stream={getTracks:()=>[track]};
 const devices={getUserMedia:async()=>stream};
 const original=Object.getOwnPropertyDescriptor(navigator,'mediaDevices');
 const previous=Object.getOwnPropertyDescriptor(globalThis,'MediaRecorder');
 Object.defineProperty(navigator,'mediaDevices',{value:devices,configurable:true});
 class Recorder extends EventTarget{
  start(){this.state='recording';}
  stop(){this.state='inactive';queueMicrotask(()=>this.dispatchEvent(new Event('stop')));}
 }
 Object.defineProperty(globalThis,'MediaRecorder',{value:Recorder,configurable:true,writable:true});
 t.after(()=>{
  if(original)Object.defineProperty(navigator,'mediaDevices',original);else delete navigator.mediaDevices;
  if(previous)Object.defineProperty(globalThis,'MediaRecorder',previous);else delete globalThis.MediaRecorder;
 });
 return {track,stream,devices};
}

test('oversized or empty recordings never reach a decoder',async()=>{
 await assert.rejects(normalizeVoice(new Blob()),/empty/);
 class Large extends Blob{get size(){return 32*1024*1024+1;}arrayBuffer(){throw new Error('unexpected allocation');}}
 await assert.rejects(normalizeVoice(new Large()),/32 MiB/);
});
test('cancelling an unanswered permission prompt rejects immediately and closes a late stream',async t=>{
 const {track,stream,devices}=fakeDevice(t);
 const controller=new AbortController();
 let allow;
 devices.getUserMedia=()=>new Promise(resolve=>{allow=resolve;});
 const pending=startVoiceCapture({signal:controller.signal});
 controller.abort();
 await assert.rejects(pending,{name:'AbortError'});
 allow(stream);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(track.stopped,true);
});
test('a denied microphone prompt and a failed recorder offer a file fallback',async t=>{
 const {track,devices}=fakeDevice(t);
 globalThis.MediaRecorder=class{constructor(){throw new Error('codec');}};
 await assert.rejects(startVoiceCapture(),/import/i);
 assert.equal(track.stopped,true);
 devices.getUserMedia=async()=>{throw new DOMException('blocked','NotAllowedError');};
 await assert.rejects(startVoiceCapture(),/permission/i);
});
test('unexpected microphone loss ends a take without silently saving a partial file',async t=>{
 const {track}=fakeDevice(t);
 const errors=[];
 const take=await startVoiceCapture({onError:error=>errors.push(error.message)});
 track.dispatchEvent(new Event('ended'));
 assert.equal(track.stopped,true);
 assert.equal(errors.length,1);
 await assert.rejects(take.stop(),/interrupted/i);
});
test('one limit callback at five minutes and no timer after cancellation',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {track}=fakeDevice(t);
 let limits=0;
 const take=await startVoiceCapture({onLimit:()=>{limits++;}});
 t.mock.timers.tick(299999);assert.equal(limits,0);
 t.mock.timers.tick(1);assert.equal(limits,1);
 assert.equal(track.stopped,true);
 take.cancel();
 t.mock.timers.tick(300000);assert.equal(limits,1);
});

test('aborting active capture never fires a later limit or device error',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {track}=fakeDevice(t),controller=new AbortController();
 const events=[];
 const take=await startVoiceCapture({signal:controller.signal,onLimit:()=>events.push('limit'),onError:()=>events.push('error')});
 controller.abort();
 track.dispatchEvent(new Event('ended'));
 t.mock.timers.tick(300000);
 assert.deepEqual(events,[]);
 assert.equal(track.stopped,true);
 await assert.rejects(take.stop(),{name:'AbortError'});
});

test('a stalled prompt expires and releases a late grant',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {track,stream,devices}=fakeDevice(t);
 let allow;
 devices.getUserMedia=()=>new Promise(resolve=>{allow=resolve;});
 const pending=startVoiceCapture();
 t.mock.timers.tick(60000);
 await assert.rejects(pending,/permission/);
 allow(stream);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(track.stopped,true);
});
