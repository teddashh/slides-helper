import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server.js';
import {GenerationService} from '../lib/generation.js';
import {DatabaseSync} from 'node:sqlite';

const key='example-key-with.dot_and+more==';
const draft={provider:'openai',prompt:'Draft a proposal',apiKey:key};
const reply=()=>Response.json({choices:[{message:{content:JSON.stringify({title:'Test',slides:[{title:'Result'}]})}}]});
async function start(t,options={}){
 const calls=[];
 const server=createApp({database:':memory:',generationFetch:async(url,opts)=>{
  calls.push({url,...opts});return opts.method==='GET'?Response.json({id:'test'}):reply();
 },...options});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port;
 const post=(body,path='/api/generate')=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const check=body=>post(body,'/api/generation/check');
 return {post,check,calls,home:async()=> (await fetch(url)).text(),status:async()=> (await fetch(url+'/api/generation/status')).json()};
}

test('explicit provider can use a custom model and the free default is unchanged',async t=>{
 const {home,check,post,status,calls}=await start(t);
 assert.match(await home(),/name="direct-ai" content="enabled"/);
 const config={provider:'openai',apiKey:key,model:'gpt-5-mini'};
 assert.deepEqual(await(await check(config)).json(),{ok:true,provider:'openai',model:'gpt-5-mini'});
 assert.equal((await status()).used,0);
 for(const opts of [{...config},{provider:'openrouter',model:'vendor/other'},{provider:'openrouter'}]){
  const result=await(await post({...draft,...opts})).text();assert.match(result,/event: complete/);assert.ok(!result.includes(key));
 }
 const [probe,...requests]=calls;
 assert.equal(probe.method,'GET');assert.equal(probe.body,undefined);
 assert.ok(calls.every(c=>!c.url.includes(key)&&!c.body?.includes(key)&&c.redirect==='error'));
 const sent=requests.map(c=>JSON.parse(c.body));
 assert.deepEqual(sent.map(r=>r.model),['gpt-5-mini','vendor/other','openrouter/free']);
 assert.equal(sent[1].provider.max_price,undefined);
 assert.equal(sent[2].provider.max_price.prompt,0);
 assert.equal((await status()).used,3);
});

test('invalid and ambiguous settings rejected before quota or outbound calls',async t=>{
 const {post,check,status,calls}=await start(t);
 for(const patch of [{provider:'__proto__'},{provider:null},{provider:['openai']},{apiKey:'header\ninjection'},{apiKey:'sk-ant-oat01-fake-only'},{apiKey:'sk-ant-api03-fixture'},{apiKey:'xai-abcdefgh'},{model:'../../admin'},{provider:'gemini',model:'foo?key=bar'},{model:'https://host.test/'},{provider:'compatible'},{provider:undefined,model:'any'},{endpoint:'https://example.invalid'}]){
  const response=await post({...draft,...patch});assert.equal(response.status,400,JSON.stringify(patch));
 }
 assert.equal((await check({...draft})).status,400);
 assert.equal((await check({provider:'openai',apiKey:key,url:'https://host.test'})).status,400);
 assert.equal((await status()).used,0);assert.equal(calls.length,0);
});

test('offline, free-only and legacy embedded hosts cannot route personal keys to direct models',async t=>{
 for(const options of [{externalServices:false},{externalServices:false,allowFreeAI:true},{embedded:true}]){
  const {home,post,check,calls}=await start(t,options);
  assert.doesNotMatch(await home(),/name="direct-ai"/);
  for(const config of [{provider:'openai',apiKey:key},{provider:'openrouter',apiKey:key,model:'paid/other'}]){
   assert.equal((await post({...draft,...config})).status,403);assert.equal((await check(config)).status,403);
  }
  assert.equal(calls.length,0);
 }
 const opted=await start(t,{embedded:true,externalServices:false,allowDirectAI:true});
 assert.match(await opted.home(),/name="direct-ai"/);
 assert.equal((await opted.check({provider:'anthropic',apiKey:key})).status,200);
 assert.equal((await opted.post({},'/api/notebooks/connections')).status,403);
});

test('only trusted startup configuration can set a compatible provider base',async t=>{
 for(const url of ['http://remote.test/v1','https://user:pass@remote.test','https://remote.test/?token=oops','not a URL']){
  assert.throws(()=>createApp({database:':memory:',compatibleBase:url}),/base URL/);
 }
 const {home,post,check,calls}=await start(t,{compatibleBase:'https://example.test/path/v1/'});
 assert.match(await home(),/https:\/\/example.test\/path\/v1/);
 const config={provider:'compatible',model:'my-model',apiKey:key};
 assert.equal((await check(config)).status,200);
 assert.match(await (await post({...draft,...config})).text(),/event: complete/);
 assert.equal(calls[0].url,'https://example.test/path/v1/models');
 assert.equal(calls[1].url,'https://example.test/path/v1/chat/completions');
 assert.equal(JSON.parse(calls[1].body).model,config.model);
});

test('failed probes and provider echo never leak key material or consume generation quota',async t=>{
 const {post,check,status}=await start(t,{generationFetch:async(url,opts)=>opts.method==='GET'?new Response(key,{status:401}):Response.json({choices:[{message:{content:JSON.stringify({title:key,slides:[{title:'Report'}]})}}]})});
 const probe=await check({provider:'openai',apiKey:key});
 assert.equal(probe.status,401);assert.ok(!(await probe.text()).includes(key));
 assert.equal((await status()).used,0);
 const stream=await(await post(draft)).text();assert.ok(!stream.includes(key));assert.match(stream,/event: error/);
});

test('a pending key check is bounded, cancellable and releases its slot',async t=>{
 const database=new DatabaseSync(':memory:');
 const service=new GenerationService({database,fetchImpl:(_url,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true}))});
 t.after(()=>{service.close();database.close();});
 const keyData={provider:'openai',apiKey:key},abort=new AbortController();
 const pending=service.check(keyData,abort.signal);
 await assert.rejects(service.check(keyData),e=>e.statusCode===429);
 abort.abort();await assert.rejects(pending,e=>e.statusCode===499);
 const retry=service.check(keyData);service.close();
 await assert.rejects(retry,e=>e.statusCode===499);
});

test('escapes in a nested model response cannot carry credentials into saved text',async t=>{
 const apiKey='sample!"key\\app';
 const {post}=await start(t,{generationFetch:async()=>Response.json({choices:[{message:{
  content:JSON.stringify({title:'Example',slides:[{title:'Example',notes:apiKey}]}).replace('sample','sam\\u0070le')
 }}]})});
 const stream=await(await post({...draft,apiKey})).text();
 assert.match(stream,/event: error/);
 assert.doesNotMatch(stream,/event: complete/);
});

test('model ID validation for checking and running agrees before quota or outbound calls',async t=>{
 const {post,check,calls,status}=await start(t);
 const value={apiKey:key,model:'vendor/model',provider:'openai'};
 assert.equal((await check(value)).status,400);
 assert.equal((await post({...value,prompt:'Title'})).status,400);
 assert.equal((await status()).used,0);
 assert.equal(calls.length,0);
});
