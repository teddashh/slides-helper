import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {GenerationService} from '../lib/generation.js';
import {createApp} from '../server.js';
import {createDeck,validateDeck} from '../core/deck.js';
import {adoptWorkflow} from '../core/workflow.js';

const answer={title:'A clear talk',slides:[{layout:'title',title:'A clear talk',body:'A focused argument',notes:'Welcome',duration:60}]};
const response=value=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)}}]}),{headers:{'Content-Type':'application/json'}});
function service(t,fetchImpl,options={}){const database=new DatabaseSync(':memory:');const api=new GenerationService({database,fetchImpl,...options});t.after(()=>{api.close();database.close();});return api;}
const input={prompt:'Make a short presentation about urban trees',apiKey:'test-key-never-real'};

test('generation only calls the fixed zero-price router and normalizes slide ids',async t=>{
  let sent;const api=service(t,async(url,options)=>{sent={url,options};return response(answer);});
  const result=await api.begin(input).run();
  assert.equal(sent.url,'https://openrouter.ai/api/v1/chat/completions');
  const payload=JSON.parse(sent.options.body);assert.equal(payload.model,'openrouter/free');assert.deepEqual(payload.provider.max_price,{prompt:0,completion:0});
  assert.equal(result.slides[0].notes,'Welcome');assert.match(result.id,/^[a-zA-Z0-9_-]+$/);assert.equal(result.revision,0);
  assert.throws(()=>api.begin({...input,model:'paid/model'}),/Unsupported/);
});
test('bad output, provider errors and cancellation preserve the original deck and consume attempt quota',async t=>{
  const original=createDeck('Keep me');const copy=structuredClone(original);
  const api=service(t,async()=>response({title:'Broken',slides:[]}));
  await assert.rejects(api.begin({...input,deck:original}).run(),/slides/);assert.deepEqual(original,copy);assert.equal(api.status().used,1);
  const limited=service(t,async()=>new Response('secret provider text',{status:429}));
  await assert.rejects(limited.begin(input).run(),error=>error.statusCode===429&&!error.message.includes('secret'));
});

test('rolling quota persists across instances and expired attempts are released',async t=>{
  const database=new DatabaseSync(':memory:');t.after(()=>database.close());let now=1700000000000;
  let api=new GenerationService({database,fetchImpl:async()=>response(answer),now:()=>now});
  for(let i=0;i<20;i++)await api.begin(input).run();
  assert.equal(api.status().remaining,0);assert.throws(()=>api.begin(input),error=>error.statusCode===429);
  api.close();api=new GenerationService({database,fetchImpl:async()=>response(answer),now:()=>now});
  assert.equal(api.status().used,20);now+=24*60*60*1000+1;assert.equal(api.status().remaining,20);api.close();
});
test('revision excludes image bytes from remote context while preserving the original visual slide',async t=>{
  const deck=createDeck('Original');deck.revision=3;deck.slides[0].image='data:image/jpeg;base64,/9j/AA==';
  let payload;const api=service(t,async(_url,options)=>{payload=JSON.parse(options.body);return response(answer);});
  const changed=await api.begin({...input,deck}).run();assert.equal(changed.id,deck.id);assert.equal(changed.revision,3);
  assert.ok(!payload.messages[1].content.includes('base64'));assert.deepEqual(changed.slides[0],deck.slides[0]);
});
test('direct revision adopts rich templates and preserves design icons sections and slide identity',async t=>{
  const example=JSON.parse(await readFile(new URL('../templates/examples.json',import.meta.url),'utf8'))[0];
  example.slides[0].icons=[{id:'existing-icon',icon:'tabler-outline/book',x:80,y:70,w:8,h:8,color:'#123456',rotation:0}];
  example.slides[0].sections=[{id:'talk',title:'Opening',script:'Preserve this introduction.',duration:45,kind:'talk'}];
  const deck=validateDeck(example),before=structuredClone(deck);let context;
  const api=service(t,async(_url,options)=>{context=JSON.parse(JSON.parse(options.body).messages[1].content);return response({slides:context.slides});});
  const result=await api.begin({...input,deck}).run();assert.equal(result.workflow.stage,'design');assert.equal(result.workflow.engine,'free-ai');assert.equal(result.id,before.id);assert.equal(result.revision,before.revision);assert.deepEqual(result.slides,before.slides);assert.deepEqual(deck,before);
  assert.ok(context.outline.every(plan=>plan.pinned));assert.deepEqual(result.workflow.versions[deck.slides[0].id][0].slide,before.slides[0]);assert.equal(api.status().used,1);
});
test('oversized rich decks and finalized design revisions fail before provider calls or quota consumption',t=>{
  const api=service(t,async()=>{assert.fail('Invalid requests must not call the provider');});
  const deck=createDeck('Existing deck');deck.slides[0].sections=[{id:'talk',title:'Opening',script:'Original content',duration:45,kind:'talk'}];
  const oversized={...deck,slides:Array.from({length:31},(_,index)=>({...structuredClone(deck.slides[0]),id:`existing-${index}`}))},before=JSON.stringify(oversized);
  assert.throws(()=>api.begin({...input,deck:oversized}),/30 slides/);assert.equal(JSON.stringify(oversized),before);
  const ready=adoptWorkflow(deck);ready.workflow.stage='ready';for(const stage of [undefined,'design','redesign'])assert.throws(()=>api.begin({...input,deck:ready,stage,slideIndex:0}),/Reopen/);
  assert.equal(api.status().used,0);assert.equal(api.status().active,false);
});
test('concurrency, timeout, cancellation and quota accounting are bounded',async t=>{
  let aborted=false;
  const api=service(t,(_url,{signal})=>new Promise((_resolve,reject)=>{signal.addEventListener('abort',()=>{aborted=true;reject(new DOMException('Aborted','AbortError'));},{once:true});}),{timeoutMs:20});
  const task=api.begin(input);assert.throws(()=>api.begin(input),error=>error.statusCode===429);
  // Keep the event loop alive while the production timer is deliberately unrefed.
  const keepAlive=setTimeout(()=>{},1000);t.after(()=>clearTimeout(keepAlive));
  await assert.rejects(task.run(),error=>error.statusCode===504);assert.equal(aborted,true);assert.equal(api.status().used,1);assert.equal(api.status().active,false);
  const cancelled=api.begin(input);cancelled.cancel();await assert.rejects(cancelled.run(),error=>error.statusCode===499);assert.equal(api.status().used,2);
});
async function httpFixture(t,handler){
  const upstream=http.createServer(handler);await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const app=createApp({database:':memory:',generationFetch:(url,options)=>{assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');return fetch(`http://127.0.0.1:${upstream.address().port}`,options);}});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{app.closeAllConnections();upstream.closeAllConnections();await new Promise(resolve=>app.close(resolve));await new Promise(resolve=>upstream.close(resolve));});
  return `http://127.0.0.1:${app.address().port}`;
}
const request=value=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
test('real HTTP mock produces SSE status and a validated deck without exposing keys or reasoning',async t=>{
  let sent;
  const base=await httpFixture(t,async(req,res)=>{const parts=[];for await(const chunk of req)parts.push(chunk);sent=JSON.parse(Buffer.concat(parts).toString());res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(answer),reasoning:'private provider reasoning'}}]}));});
  const result=await fetch(base+'/api/generate',request(input));assert.match(result.headers.get('content-type'),/text\/event-stream/);
  const events=await result.text();assert.match(events,/event: status/);assert.match(events,/event: complete/);assert.ok(!events.includes(input.apiKey));assert.ok(!events.includes('private provider reasoning'));
  assert.equal(sent.model,'openrouter/free');assert.deepEqual(sent.provider.max_price,{prompt:0,completion:0});
  assert.equal((await (await fetch(base+'/api/generation/status')).json()).used,1);
  assert.equal((await fetch(base+'/api/generate',request({...input,url:'https://paid.invalid'}))).status,400);
  assert.equal((await (await fetch(base+'/api/decks')).json()).decks.length,0);
});
test('disconnect cancels the actual upstream HTTP request and retains attempt quota',async t=>{
  let started;const upstreamStarted=new Promise(resolve=>started=resolve);
  let ended;const upstreamEnded=new Promise(resolve=>ended=resolve);
  const base=await httpFixture(t,async(req,res)=>{for await(const chunk of req){void chunk;}res.once('close',()=>ended());started();});
  const result=await fetch(base+'/api/generate',request(input));await upstreamStarted;await result.body.cancel();
  await upstreamEnded;
  const status=await (await fetch(base+'/api/generation/status')).json();assert.equal(status.active,false);assert.equal(status.used,1);
});
test('malformed provider output and provider 429 become safe SSE errors',async t=>{
  let failWith429=false;
  const base=await httpFixture(t,(req,res)=>{req.resume();res.writeHead(failWith429?429:200,{'Content-Type':'application/json'});res.end(failWith429?'DO NOT EXPOSE raw provider error':JSON.stringify({choices:[{message:{content:'not valid JSON'}}]}));});
  let result=await (await fetch(base+'/api/generate',request(input))).text();assert.match(result,/event: error/);assert.match(result,/"status":422/);
  failWith429=true;result=await (await fetch(base+'/api/generate',request(input))).text();assert.match(result,/"status":429/);assert.ok(!result.includes('DO NOT EXPOSE'));
});
test('generation input and output bounds reject before a draft replaces user work',async t=>{
  let calls=0;const api=service(t,async()=>{calls++;return response({...answer,slides:Array.from({length:21},()=>answer.slides[0])});});
  assert.throws(()=>api.begin({...input,prompt:'x'.repeat(6001)}));
  assert.throws(()=>api.begin({...input,apiKey:'bad\r\nheader'}));
  assert.equal(calls,0);assert.equal(api.status().used,0);
  await assert.rejects(api.begin(input).run(),/1 to 20 slides/);
  const huge=service(t,async()=>new Response('x'.repeat(1024*1024+1)));
  await assert.rejects(huge.begin(input).run(),/exceeded 1 MB/);
});

test('a restricted host rejects cloud work before reading credentials but keeps local editing',async t=>{
  let sent=0;
  const server=createApp({database:':memory:',externalServices:false,generationFetch:async()=>{sent++;return response(answer);}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const home=await (await fetch(base)).text();
  assert.match(home,/name="external-services" content="disabled"/);
  for(const route of ['/api/generate','/api/notebooks/connections','/api/notebooks/connections/a/notebooks/b/tasks']){
    const result=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    assert.equal(result.status,403,route);
  }
  assert.equal((await fetch(base+'/api/generation/status')).status,403);
  assert.equal((await fetch(base+'/api/notebooks')).status,403);
  assert.equal((await fetch(base+'/api/decks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(createDeck('Local'))})).status,201);
  assert.equal(sent,0);
});

test('manual approval also blocks direct AI revisions before conversion or quota use',t=>{
 const api=service(t,async()=>{assert.fail('The provider must not receive an approved deck');});
 const deck=createDeck('Approved copy');
 deck.finalized=true;
 for(const rich of [false,true]){
   if(rich)deck.slides[0].sections=[{id:'talk',title:'Notes',script:'Text',duration:45,kind:'talk'}];
   for(const stage of [undefined,'design','redesign']){
     assert.throws(()=>api.begin({...input,deck,stage,slideIndex:0}),/Reopen/);
   }
   assert.equal(adoptWorkflow(deck).workflow.stage,'ready');
 }
 assert.equal(api.status().used,0);
});

test('the independent free model switch leaves NotebookLM blocked on a restricted host',async t=>{
  let requests=0;
  const app=createApp({database:':memory:',externalServices:false,allowFreeAI:true,generationFetch:async()=>{requests++;return response(answer);}});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const url='http://127.0.0.1:'+app.address().port;
  assert.equal((await fetch(url+'/api/notebooks/connections')).status,403);
  assert.equal((await fetch(url+'/api/generation/status')).status,200);
  const home=await(await fetch(url)).text();
  assert.match(home,/name="external-services" content="disabled"/);
  assert.match(home,/name="free-ai" content="enabled"/);
  assert.equal(requests,0);
  const result=await fetch(url+'/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
  assert.match(await result.text(),/event: complete/);
  assert.equal(requests,1);
});
