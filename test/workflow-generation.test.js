import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import http from 'node:http';
import {GenerationService} from '../lib/generation.js';
import {startWorkflow,approveOutline} from '../core/workflow.js';
import {createApp} from '../server.js';
const input={brief:'Pilot review. Explain the measured outcomes. Recommend the next step.',targetLength:3,sources:[{id:'facts',title:'Facts',text:'The pilot covered 18 sites. Response time reached 30 minutes.',priority:'must'}]};
const source=startWorkflow(input),approved=approveOutline(source);
const outline={title:'Pilot review',slides:source.workflow.outline};
function fixture(t,handler){const db=new DatabaseSync(':memory:');const requests=[];const service=new GenerationService({database:db,fetchImpl:async(url,options)=>{assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');const request=JSON.parse(options.body);requests.push(request);assert.deepEqual(request.provider.max_price,{prompt:0,completion:0});const result=await handler(request,requests.length);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(result),reasoning:'MUST NOT STORE'}}]}));}});t.after(()=>{service.close();db.close();});return {service,requests};}
const base={prompt:'Preserve all evidence and create a clear slide design',apiKey:'test-key-not-a-real-secret'};
test('outline stage compares independent proposals and synthesizes with one durable attempt',async t=>{
 const {service,requests}=fixture(t,()=>outline);const events=[];const result=await service.begin({...base,stage:'outline',input}).run(event=>events.push(event.stage));
 assert.equal(requests.length,5);assert.equal(result.workflow.stage,'outline');assert.equal(result.workflow.proposals.length,3);assert.equal(result.workflow.engine,'free-ai');assert.equal(service.status().used,1);assert.ok(events.includes('synthesizing'));assert.ok(events.includes('critiquing'));assert.ok(!JSON.stringify(result).includes('MUST NOT STORE'));assert.ok(!JSON.stringify(result).includes(base.apiKey));
});
test('failed outline strategy retains valid alternatives; missing mandatory content cannot replace draft',async t=>{
 const {service,requests}=fixture(t,(_request,n)=>n===1?{slides:[]} : outline);const result=await service.begin({...base,stage:'outline',input}).run();assert.equal(requests.length,3);assert.equal(result.workflow.proposals.length,2);
 const bad=fixture(t,()=>({title:'Incomplete',slides:source.workflow.outline.map(slide=>({...slide,keyPoints:[],title:'Missing'}))}));await assert.rejects(bad.service.begin({...base,stage:'revise-outline',deck:source}).run(),/mandatory/i);assert.equal(source.workflow.outline[1].title,outline.slides[1].title);
});
test('design and selected-slide redesign preserve identity, other slides and actual image assets',async t=>{
 const {service}=fixture(t,request=>{
  const context=JSON.parse(request.messages[1].content);
  return {slides:context.slides.map(slide=>({title:slide.title,body:slide.body,notes:slide.notes,design:{...slide.design,composition:'editorial'}}))};
 });
 const designed=await service.begin({...base,stage:'design',deck:source}).run();assert.equal(designed.id,source.id);assert.equal(designed.workflow.stage,'design');
 const before=structuredClone(designed);const changed=await service.begin({...base,stage:'redesign',deck:designed,slideIndex:1}).run();assert.deepEqual(changed.slides[0],before.slides[0]);assert.deepEqual(changed.slides[2],before.slides[2]);assert.ok(changed.workflow.versions[changed.slides[1].id].length>before.workflow.versions[before.slides[1].id].length);
});
test('translation is a structured separate edition and invalid stage settings consume no attempt',async t=>{
 const {service}=fixture(t,()=>({language:'zh',title:'試點報告',slides:approved.slides.map(slide=>({id:slide.id,title:slide.title,body:slide.body,notes:slide.notes,items:slide.design.items.map(item=>({label:item.label,detail:item.detail}))}))}));
 const result=await service.begin({...base,stage:'translate',deck:approved,language:'zh'}).run();assert.equal(result.workflow.variants[0].language,'zh');assert.deepEqual(result.slides,approved.slides);
 const used=service.status().used;assert.throws(()=>service.begin({...base,stage:'redesign',deck:approved,slideIndex:99}),/Choose a slide/);assert.throws(()=>service.begin({...base,stage:'translate',deck:approved,language:'invalid'}),/English/);assert.equal(service.status().used,used);
});
test('real HTTP staged generation emits progress and preserves source state through SQLite',async t=>{
 let calls=0;const upstream=http.createServer(async(req,res)=>{for await(const part of req)void part;calls++;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(outline)}}]}));});await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
 const app=createApp({database:':memory:',generationFetch:(_url,options)=>fetch(`http://127.0.0.1:${upstream.address().port}`,options)});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));t.after(async()=>{app.closeAllConnections();upstream.closeAllConnections();await new Promise(resolve=>app.close(resolve));await new Promise(resolve=>upstream.close(resolve));});const url=`http://127.0.0.1:${app.address().port}`;
 const options=value=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
 const response=await fetch(url+'/api/generate',options({...base,stage:'outline',input}));const stream=await response.text();assert.equal(calls,5);assert.match(stream,/critiquing/);assert.match(stream,/synthesizing/);const event=stream.split('\n\n').find(block=>block.startsWith('event: complete'));assert.ok(event);const {deck}=JSON.parse(event.split('data: ')[1]);const stored=await(await fetch(url+'/api/decks',options(deck))).json();const loaded=await(await fetch(url+'/api/decks/'+stored.id)).json();assert.deepEqual(loaded.workflow.input.sources,source.workflow.input.sources);assert.equal(loaded.workflow.proposals.length,3);
});
test('visual review uses actual image input and cannot be bypassed by finalization',async t=>{
 const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
 const {service,requests}=fixture(t,()=>({pass:false,scores:{content:4,style:2,coherence:4},issues:['The title is clipped.']}));
 const deck=await service.begin({...base,stage:'review',deck:approved,slideIndex:1,options:{referenceImage:pixel}}).run();
 assert.equal(requests[0].messages[1].content[1].image_url.url,pixel);assert.equal(deck.workflow.reports.find(report=>report.slideId===deck.slides[1].id).passed,false);
 const {finalizeWorkflow}=await import('../core/workflow.js');assert.throws(()=>finalizeWorkflow(deck),/blocking/);
 assert.throws(()=>service.begin({...base,stage:'review',deck:approved,slideIndex:1}),/actual rendered/);
});
test('reference redesign options reach the provider and preserve chosen current-slide aspects',async t=>{
 const {service,requests}=fixture(t,request=>{const context=JSON.parse(Array.isArray(request.messages[1].content)?request.messages[1].content[0].text:request.messages[1].content);const slide=context.slides[0];return {slides:[{title:'Changed title',body:'Changed body',notes:'Changed notes',design:{...slide.design,composition:'comparison',items:[{label:'Changed content',detail:''}]}}]};});
 const result=await service.begin({...base,stage:'redesign',deck:approved,slideIndex:1,options:{referenceImage:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',takeFrom:['style'],keepFrom:['content','layout']}}).run();
 assert.deepEqual(JSON.parse(requests[0].messages[1].content[0].text).options.keepFrom,['content','layout']);assert.equal(result.slides[1].title,approved.slides[1].title);assert.equal(result.slides[1].body,approved.slides[1].body);assert.deepEqual(result.slides[1].design.items,approved.slides[1].design.items);assert.equal(result.slides[1].design.composition,approved.slides[1].design.composition);
});
test('resumed redesign identifies the actual page, review, style and images on its first call',async t=>{
 const deck=structuredClone(approved),pixel='data:image/png;base64,YWJj';
 deck.theme='swiss';deck.slides[0].notes='';
 deck.workflow.reports[1].issues.push({code:'visual-review',severity:'error',message:'Fix overlap'});
 const {service,requests}=fixture(t,()=>({slides:[deck.slides[1]]}));
 const next=await service.begin({...base,stage:'redesign',deck,slideIndex:1,options:{currentImage:pixel,referenceImage:pixel,takeFrom:['style']}}).run();
 const parts=requests[0].messages[1].content,ctx=JSON.parse(parts[0].text);
 assert.equal(ctx.theme.id,'swiss');assert.equal(ctx.theme.font,'Arial');assert.equal(ctx.title,deck.title);
 assert.equal(ctx.page,2);assert.equal(ctx.sequence[2].id,deck.slides[2].id);
 assert.equal(ctx.issues.at(-1).message,'Fix overlap');
 assert.deepEqual(ctx.images,['current','reference']);assert.equal(parts.length,3);
 assert.deepEqual(next.slides[0],deck.slides[0]);assert.deepEqual(next.slides[2],deck.slides[2]);
 assert.doesNotMatch(JSON.stringify(next),/YWJj/);
});
test('AI can search the real icon library, see ranked results and place an editable vector',async t=>{
 const db=new DatabaseSync(':memory:');let count=0;
 const service=new GenerationService({database:db,fetchImpl:async(_,init)=>{
  const payload=JSON.parse(init.body);count++;
  if(count===1){
   assert.equal(payload.tools[0].function.name,'search_icons');
   return Response.json({choices:[{message:{tool_calls:[{id:'lookup',type:'function',function:{name:'search_icons',arguments:'{"queries":["book","團隊"]}'}}]}}]});
  }
  const last=payload.messages.at(-1);assert.equal(last.role,'tool');assert.equal(last.tool_call_id,'lookup');
  const matches=JSON.parse(last.content);
  const slide=structuredClone(approved.slides[1]);slide.design.composition='icon-grid';
  slide.design.items[0].icon=matches[0].icons[0];
  return Response.json({choices:[{message:{content:JSON.stringify({slides:[slide]})}}]});
 }});
 t.after(()=>{service.close();db.close();});
 const out=await service.begin({...base,stage:'redesign',deck:approved,slideIndex:1,options:{iconTools:true,keepContent:true}}).run();
 assert.match(out.slides[1].design.items[0].icon,/\/book$/);assert.equal(out.slides[1].body,approved.slides[1].body);assert.equal(count,2);assert.equal(service.status().used,1);
});
test('JSON-only model can search by phrase without provider tool support',async t=>{
 const slide=structuredClone(approved.slides[1]);slide.design.composition='icon-grid';slide.design.items[0].iconQuery='calendar';
 const {service}=fixture(t,()=>({slides:[slide]}));
 const out=await service.begin({...base,stage:'redesign',deck:approved,slideIndex:1}).run();
 assert.match(out.slides[1].design.items[0].icon,/\/calendar$/);
});
test('failed proofs stop after two repairs, keep the visual blocker and never release a changed page unchecked',async t=>{
 const db=new DatabaseSync(':memory:');let renders=0,calls=0;
 const service=new GenerationService({database:db,render:async deck=>{renders++;return deck.slides.map(()=>'data:image/jpeg;base64,YWJj');},fetchImpl:async(_,init)=>{
  const request=JSON.parse(init.body);calls++;
  const review=request.messages[0].content.startsWith('Review the rendered');
  const answer=review?{pass:false,issues:['Overlap'],scores:{style:1,content:4,coherence:4}}:{slides:[{design:{...approved.slides[1].design,composition:calls===2?'comparison':'quote'}}]};
  return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});
 }});
 t.after(()=>{service.close();db.close();});
 const result=await service.begin({...base,stage:'proof',deck:approved,slideIndex:1}).run();
 assert.equal(renders,3);assert.equal(calls,5);
 const {finalizeWorkflow}=await import('../core/workflow.js');
 assert.throws(()=>finalizeWorkflow(result),/blocking/);
 assert.equal(result.workflow.reports.find(r=>r.slideId===result.slides[1].id).passed,false);
});
test('proof scopes do not send or preflight unrelated private speaker notes',async t=>{
 const deck=approveOutline(startWorkflow({brief:'Read. '.repeat(40),targetLength:15}));
 for(const slide of deck.slides.slice(1))slide.notes='Private appendix. '.repeat(1000);
 const db=new DatabaseSync(':memory:');let sent;
 const service=new GenerationService({database:db,render:async d=>d.slides.map(()=>'data:image/jpeg;base64,YWJj'),fetchImpl:async(_,init)=>{
  sent=init.body;return Response.json({choices:[{message:{content:JSON.stringify({pass:true,issues:[],scores:{style:5,content:4,coherence:4}})}}]});
 }});
 t.after(()=>{service.close();db.close();});
 await service.begin({...base,stage:'proof',deck,slideIndex:0}).run();
 assert.doesNotMatch(sent,/Private appendix/);
});
test('a labeled storyboard gives visual continuity without becoming a borrowed image',async t=>{
 const pixel='data:image/jpeg;base64,YWJj';
 const {service,requests}=fixture(t,()=>({slides:[approved.slides[1]]}));
 const deck=await service.begin({...base,stage:'redesign',deck:approved,slideIndex:1,options:{currentImage:pixel,storyboard:pixel}}).run();
 const parts=requests[0].messages[1].content,ctx=JSON.parse(parts[0].text);
 assert.deepEqual(ctx.images,['current','storyboard']);assert.deepEqual(ctx.storyboardPages,[1,3]);
 assert.equal(parts[2].image_url.url,pixel);assert.ok(!JSON.stringify(deck).includes(pixel));
});
test('an untrusted provider cannot loop through unlimited searches or execute other tools',async t=>{
 const db=new DatabaseSync(':memory:');let count=0,name='search_icons';
 const service=new GenerationService({database:db,fetchImpl:async()=>{
  count++;
  return Response.json({choices:[{message:{tool_calls:[{id:'lookup',type:'function',function:{name,arguments:'{"queries":["book"]}'}}]}}]});
 }});
 t.after(()=>{service.close();db.close();});
 const task={...base,stage:'redesign',deck:approved,slideIndex:1,options:{iconTools:true}};
 await assert.rejects(service.begin(task).run(),/excessive/);assert.equal(count,3);
 name='open_url';
 await assert.rejects(service.begin(task).run(),/Invalid icon tool/);assert.equal(count,4);
 assert.equal(service.status().active,false);
});
test('cancelling during conversion reclaims the proof task and never sends the captured pages',async t=>{
 const db=new DatabaseSync(':memory:');let sent=false;
 const service=new GenerationService({database:db,render:(_,signal)=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true})),fetchImpl:async()=>{sent=true;throw new Error('Unexpected');}});
 t.after(()=>{service.close();db.close();});
 const task=service.begin({...base,stage:'proof',deck:approved});
 const operation=task.run();task.cancel();
 await assert.rejects(operation,/cancelled/);assert.equal(sent,false);assert.equal(service.status().active,false);
});
test('adopted notes on other pages never reach single-slide review, repair, recheck or redesign',async t=>{
 const {adoptWorkflow}=await import('../core/workflow.js');
 const {fromMarkdown}=await import('../core/deck.js');
 const deck=adoptWorkflow(fromMarkdown('# First\nVisible note\n???\nMy introduction\n---\n## Other\nVisible summary\n???\nPRIVATE_SECOND_SPEAKER'));
 assert.match(deck.workflow.outline[1].intent,/PRIVATE_SECOND_SPEAKER/);
 const db=new DatabaseSync(':memory:'),sent=[];
 const service=new GenerationService({database:db,render:async d=>d.slides.map(()=>'data:image/jpeg;base64,YWJj'),fetchImpl:async(_,init)=>{
  sent.push(init.body);
  const review=JSON.parse(init.body).messages[0].content.startsWith('Review the rendered');
  const answer=review?{pass:sent.length>1,issues:sent.length===1?['Improve positioning']:[],scores:{style:4,content:4,coherence:4}}:{slides:[{design:{composition:'cover',eyebrow:'A talk',items:[]}}]};
  return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});
 }});
 t.after(()=>{service.close();db.close();});
 const result=await service.begin({...base,stage:'proof',deck,slideIndex:0}).run();
 await service.begin({...base,stage:'redesign',deck:result,slideIndex:0}).run();
 assert.equal(sent.length,4);
 assert.ok(sent.every(body=>!body.includes('PRIVATE_SECOND_SPEAKER')));
 assert.match(result.workflow.outline[1].intent,/PRIVATE_SECOND_SPEAKER/);
});
test('only a fresh native proof of the failed page clears its PowerPoint blocker',async t=>{
 const {replaceWorkflowSlides,finalizeWorkflow}=await import('../core/workflow.js');
 const db=new DatabaseSync(':memory:');let rejectPage=true;
 const service=new GenerationService({database:db,render:async d=>d.slides.map(()=>'data:image/jpeg;base64,YWJj'),fetchImpl:async(_,init)=>{
  const review=JSON.parse(init.body).messages[0].content.startsWith('Review the rendered');
  const answer=review?{pass:!rejectPage,scores:{content:4,style:4,coherence:4},issues:rejectPage?['Native clipping']:[]}:{slides:[approved.slides[1]]};
  return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});
 }});
 t.after(()=>{service.close();db.close();});
 const run=(deck,slideIndex,stage='proof')=>service.begin({...base,stage,deck,slideIndex,...(stage==='review'?{options:{referenceImage:'data:image/png;base64,YWJj'}}:{})}).run();
 let deck=await run(approved,1);
 assert.throws(()=>finalizeWorkflow(deck),/blocking/);
 rejectPage=false;
 deck=await run(deck,1,'review');
 assert.throws(()=>finalizeWorkflow(deck),/blocking/);
 const slides=structuredClone(deck.slides);slides[1].notes='Changed notes';
 deck=replaceWorkflowSlides(deck,slides);
 assert.throws(()=>finalizeWorkflow(deck),/blocking/);
 deck=await run(deck,0);
 assert.throws(()=>finalizeWorkflow(deck),/blocking/);
 deck=await run(deck,1);
 assert.equal(finalizeWorkflow(deck).workflow.stage,'ready');
});
test('AI sees brand constraints without receiving kit names or embedded assets in text',async t=>{
 const deck=structuredClone(approved);
 const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAAYCAYAAACvKj4oAAAAYUlEQVR4AezYMQ4AIAhDUfT+d1YcmboW/IkMJgzQ5+SOiDO44i2Y+809LNjdFkEEzRPgiZoDyfEQlBGZNyBoDiTHQ1BGZN6AoDmQHA/BElHDC4IN0crIXwiuXHlqzf9VuwAAAP//b5oS2AAAAAZJREFUAwBXaDcxZ6Vm4wAAAABJRU5ErkJggg==';
 deck.brand={name:'Do not transmit',theme:deck.theme,font:'Noto Sans TC',titlePt:28,bodyPt:16,captionPt:10,background:'#FAF5EA',foreground:'#212121',accent:'#229933',logo};
 deck.slides[1].photo={image:logo,x:415,y:135,w:160,h:100};
 const {service,requests}=fixture(t,()=>({slides:[deck.slides[1]]}));
 const next=await service.begin({...base,stage:'redesign',deck,slideIndex:1}).run();
 const message=requests[0].messages[1].content;
 assert.doesNotMatch(message,/Do not transmit|base64/);
 const ctx=JSON.parse(message);
 assert.equal(ctx.theme.font,'Noto Sans TC');assert.equal(ctx.theme.titlePt,28);
 assert.equal(ctx.theme.accent,'#229933');assert.equal(ctx.theme.locked,true);
 assert.deepEqual(next.brand,deck.brand);assert.deepEqual(next.slides[1].photo,deck.slides[1].photo);
});
