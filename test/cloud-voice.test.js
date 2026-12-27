import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createApp} from '../server.js';
import {GenerationService} from '../lib/generation.js';

const wav=readFileSync(new URL('../public/showcase/1.wav',import.meta.url));
const gemini={provider:'gemini',voice:'Kore',text:'只讀這一段。',apiKey:'AIza-fixture-only',confirmCharge:true};
const grok={...gemini,provider:'xai',apiKey:'xai-fixture-only',voice:'my-voice_300'};
const result=data=>Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'audio',mime_type:'audio/wav',data:data.toString('base64')}]}]});

async function start(t,options={}){
 const calls=[];
 const app=createApp({database:':memory:',generationFetch:async(url,opts)=>{
  calls.push({url,...opts,body:JSON.parse(opts.body)});
  return url.endsWith('/tts')?new Response(wav,{headers:{'Content-Type':'audio/wav'}}):result(wav);
 },...options});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>app.close());
 const root='http://127.0.0.1:'+app.address().port+'/api/generation/';
 return {calls,send:body=>fetch(root+'voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
  usage:async()=>(await(await fetch(root+'status')).json()).used};
}

test('voice uses native speech APIs, provider-specific keys, no storage and shared usage',async t=>{
 const {calls,send,usage}=await start(t);
 for(const request of [gemini,grok]){
  const res=await send(request);
  assert.equal(res.status,200);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.equal(res.headers.get('content-type'),'audio/wav');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),wav);
  const call=calls.at(-1);
  assert.equal(call.redirect,'error');
  assert.ok(!JSON.stringify(call.body).includes(request.apiKey));
 }
 assert.equal(await usage(),2);
 const [g,x]=calls;
 assert.equal(g.url,'https://generativelanguage.googleapis.com/v1beta/interactions');
 assert.equal(g.headers['x-goog-api-key'],gemini.apiKey);
 assert.equal(g.body.store,false);
 assert.equal(g.body.input[0].content[0].text,gemini.text);
 assert.equal(g.body.model,'gemini-3.8-flash-tts');
 assert.equal(g.body.generation_config.speech_config[0].voice,'Kore');
 assert.equal(x.url,'https://api.grok.com/v1/tts');
 assert.equal(x.headers.Authorization,'Bearer '+grok.apiKey);
 assert.equal(x.body.voice_id,grok.voice);
 assert.equal(x.body.output_format.codec,'wav');
});

test('no cloud synthesis with disabled direct access, wrong key, custom URL or missing consent',async t=>{
 for(const opts of [{embedded:true,allowFreeAI:true},{externalServices:false},{allowDirectAI:false}]){
  const {calls,send}=await start(t,opts);
  assert.equal((await send(gemini)).status,403);
  assert.equal(calls.length,0);
 }
 const {calls,send,usage}=await start(t);
 for(const patch of [{provider:'compatible'},{provider:'openrouter'},{confirmCharge:false},{confirmCharge:'true'},{voice:'../x'},{apiKey:grok.apiKey},{text:' '},{text:'a'.repeat(601)},{model:'url'},{deck:{}},{text:gemini.apiKey},{voice:gemini.apiKey}]){
  const res=await send({...gemini,...patch});
  assert.equal(res.status,400);
  assert.ok(!(await res.text()).includes(gemini.apiKey));
 }
 assert.equal(await usage(),0);
 assert.equal(calls.length,0);
});

test('bad, oversized or key-echoing audio cannot escape into playback, including after base64 decode',async t=>{
 const echo=Buffer.from(wav);echo.write(gemini.apiKey,50);
 const upstream=[new Response(gemini.apiKey,{status:401}),new Response(wav),Response.json({steps:[]}),result(wav.subarray(0,120)),result(echo),
  new Response(new Uint8Array(21*1024*1024)),new Error(gemini.apiKey)];
 const {send}=await start(t,{generationFetch:async()=>{
  const next=upstream.shift();if(next instanceof Error)throw next;return next;
 }});
 for(const status of [401,422,422,422,422,502,502]){
  const r=await send(gemini);assert.equal(r.status,status);
  assert.ok(!(await r.text()).includes(gemini.apiKey));
 }
});

test('speech releases the shared lock after cancellation and timeouts and observes the same daily quota',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const svc=new GenerationService({database:db,timeoutMs:30,fetchImpl:async(_url,{signal})=>new Promise((_resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('never reached')),1000);
  signal.addEventListener('abort',()=>{clearTimeout(timer);reject(signal.reason);},{once:true});
 })});
 const stop=new AbortController();
 const pending=svc.speech(gemini,stop.signal,true);
 await assert.rejects(svc.speech(gemini,undefined,true),{statusCode:429});
 stop.abort();await assert.rejects(pending,{statusCode:499});
 await assert.rejects(svc.speech(gemini,undefined,true),{statusCode:504});
 assert.equal(svc.status().active,false);
 svc.fetchImpl=async()=>result(wav);
 for(let i=2;i<20;i++)await svc.speech(gemini,undefined,true);
 await assert.rejects(svc.speech(gemini,undefined,true),{statusCode:429});
 assert.equal(svc.status().used,20);
 svc.close();
});
