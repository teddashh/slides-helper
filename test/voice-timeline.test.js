import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDeck,validateDeck} from '../core/deck.js';
import {voiceSlots,voiceSignature,joinTakes,voiceKey} from '../core/voice-timeline.js';

const source=()=>createDeck('Words','ink');
function take(samples,value){
 const wav=new Uint8Array(44+samples*2);wav.set(Buffer.from('RIFF'));wav.set(Buffer.from('WAVEfmt '),8);wav.set(Buffer.from('data'),36);
 const view=new DataView(wav.buffer);
 for(const [offset,number] of [[4,wav.length-8],[16,16],[24,16000],[28,32000],[40,samples*2]])view.setUint32(offset,number,true);
 for(const [offset,number] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(offset,number,true);
 wav.fill(value,44);
 return {wav,durationMs:samples/16,drawings:[{width:5,color:'#123456',points:[{x:0.45,y:0.6,t:55}]}]};
}
test('voice belongs to the actual page and section, script or visual change invalidates it',async()=>{
 const deck=source(),slide=deck.slides[0];
 const key=voiceKey(deck,slide,null),sig=await voiceSignature(deck,slide,null);
 assert.deepEqual(voiceSlots(slide),[null]);
 slide.duration=85;slide.drawings=[{color:'#777777',width:3,points:[{x:0,y:1,t:99}]}];
 assert.equal(await voiceSignature(deck,slide,null),sig);
 slide.notes='Changed';assert.notEqual(await voiceSignature(deck,slide,null),sig);
 const section={id:'sec-1',kind:'talk',script:'Changed'};
 slide.sections=[section];assert.deepEqual(voiceSlots(slide),[section]);
 assert.notEqual(key,voiceKey(deck,slide,section));
 const next=await voiceSignature(deck,slide,section);
 slide.notes='Ignored with sections';assert.equal(next,await voiceSignature(deck,slide,section));
 slide.body='New results';assert.notEqual(next,await voiceSignature(deck,slide,section));
 assert.notEqual(voiceKey({...deck,id:'copy'},slide,null),key);
});
test('joined section audio uses sample offsets, retains speech and ink, and never overwrites the originals',()=>{
 const a=take(16000,13),b=take(24000,27);
 const page=joinTakes([a,b]);
 assert.equal(page.durationMs,2500);
 assert.equal(page.drawings[1].points[0].t,1055);
 assert.equal(b.drawings[0].points[0].t,55);
 assert.equal(page.wav.length,80044);
 assert.equal(new DataView(page.wav.buffer).getUint32(40,true),80000);
 assert.ok(page.wav.slice(44,32044).every(x=>x===13));
 assert.ok(page.wav.slice(32044).every(x=>x===27));
 const deck=source();deck.slides[0].drawings=page.drawings;validateDeck(deck);
 assert.throws(()=>joinTakes([{...a,wav:new Uint8Array(44)}]));
 assert.throws(()=>joinTakes([a,{...b,wav:b.wav.slice(0,-5)}]));
});
