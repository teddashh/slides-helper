import test from 'node:test';
import assert from 'node:assert/strict';
import {wavDurationMs} from '../core/pptx-narration.js';

function recording(frames=16000,rate=16000,channels=1){
 const data=Buffer.alloc(44+frames*channels*2);
 data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);
 data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(channels,22);
 data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*channels*2,28);
 data.writeUInt16LE(channels*2,32);data.writeUInt16LE(16,34);data.write('data',36);
 data.writeUInt32LE(data.length-44,40);data.writeInt16LE(500,44);
 return new Uint8Array(data);
}

test('narration duration comes from complete PCM frames including sliced arrays',()=>{
 assert.equal(wavDurationMs(recording()),1000);
 const stereo=recording(66180,44100,2),wrapped=new Uint8Array(stereo.length+13);
 wrapped.set(stereo,10);
 assert.equal(wavDurationMs(wrapped.subarray(10,-3)),1501);
});
test('reject malformed, truncated, mislabeled and unsupported audio before export',()=>{
 for(const audio of [null,'audio',new Uint8Array(44),recording().subarray(0,-1),recording(20,4000),recording(60,8000,3)]){
  assert.throws(()=>wavDurationMs(audio),/WAV/);
 }
 for(const offset of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
  const audio=recording();
  audio[offset]^=1;
  assert.throws(()=>wavDurationMs(audio),/WAV/);
 }
});
