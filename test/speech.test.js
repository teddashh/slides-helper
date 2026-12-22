import test from 'node:test';
import assert from 'node:assert/strict';
import {synthesizeNarration,validateNarration,narrationCapabilities} from '../lib/speech.js';
import {createApp} from '../server.js';
test('local CPU narration produces a complete finite WAV file',async()=>{
 assert.equal((await narrationCapabilities()).available,true,'eSpeak NG is required for narration verification');
 const wav=await synthesizeNarration({text:'A clear presentation starts with one useful idea.',voice:'en-us',rate:175});assert.ok(wav.length>1000);assert.equal(wav.subarray(0,4).toString(),'RIFF');assert.equal(wav.subarray(8,12).toString(),'WAVE');assert.equal(wav.readUInt32LE(4),wav.length-8);
});
test('narration rejects executable options, invalid voices and script budgets',()=>{
 for(const request of [{text:'Hi',voice:'../../secret'},{text:'Hi',command:'id'},{text:'x'.repeat(6001)},{text:'Hi',rate:0},{text:'\u0000'}])assert.throws(()=>validateNarration(request));
});
test('bounded narration kills excessive output instead of exhausting memory',async()=>{
 await assert.rejects(synthesizeNarration({text:'Hello everyone. '.repeat(100),voice:'en-us',rate:175},{maxBytes:1000}),error=>error.statusCode===413);
});
test('real local HTTP serves WAV narration without storing speaker scripts',async t=>{
 const app=createApp({database:':memory:'});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));t.after(async()=>{app.closeAllConnections();await new Promise(resolve=>app.close(resolve));});const base=`http://127.0.0.1:${app.address().port}`;
 const response=await fetch(base+'/api/narration',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'The project is ready for review.',voice:'en-us',rate:175})});assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'audio/wav');const wav=Buffer.from(await response.arrayBuffer());assert.equal(wav.subarray(0,4).toString(),'RIFF');assert.equal((await(await fetch(base+'/api/decks')).json()).decks.length,0);
});
test('CPU narration supports Chinese and enforces synthesis timeout',async()=>{
 const wav=await synthesizeNarration({text:'請確認這一頁的資料，再開始下一段示範。',voice:'cmn',rate:175});assert.ok(wav.length>1000);
 await assert.rejects(synthesizeNarration({text:'This script must not hold a worker after its deadline.',voice:'en-us',rate:175},{timeoutMs:1}),error=>error.statusCode===504);
});
