// Real application and SQLite, with a local HTTP-only generation provider fixture.
import http from 'node:http';
import {createApp} from '../server.js';
import {startWorkflow} from '../core/workflow.js';
const calls=[];
const upstream=http.createServer(async(request,response)=>{
 let raw='';for await(const chunk of request)raw+=chunk;
 const payload=JSON.parse(raw);
 if(payload.model!=='openrouter/free'||payload.provider.max_price.prompt!==0||payload.provider.max_price.completion!==0){response.writeHead(400);response.end('{}');return;}
 const parts=payload.messages.at(-1).content;
 const content=typeof parts==='string'?parts:parts.find(part=>part.type==='text')?.text||'';
 const system=payload.messages[0].content;
 const kind=system.includes('Compare your outline with the alternative')?'critique':system.includes('presentation strategist')?'proposal':system.includes('presentation editor')?'synthesis':system.startsWith('Revise the existing outline')?'revise-outline':system.startsWith('Translate the deck')?'translate':system.includes('Author a specific visual composition')?'design':system.includes('Review the rendered slide image')?'review':'draft';
 const images=Array.isArray(parts)?parts.filter(p=>p.type==='image_url'):[];
 calls.push({kind,images:images.length,jpeg:images[0]?.image_url.url.startsWith('data:image/jpeg;'),priorFinding:content.includes('Move the crowded heading'),model:payload.model,maxPrice:payload.provider.max_price,multimodal:Array.isArray(parts)});
 let answer;
 if(system.includes('Review the rendered slide image')){if(!Array.isArray(parts)||!parts.some(p=>p.type==='image_url'&&/^data:image\/(png|jpeg);base64,/.test(p.image_url.url))){response.writeHead(400);response.end('{}');return;}answer={pass:true,scores:{content:5,style:4,coherence:5},issues:[]};}
 else if(system.includes('strategist')||system.includes('presentation editor')||system.startsWith('Revise the existing outline')){const context=JSON.parse(content),input=context.input||context.material?.input;const draft=startWorkflow(input);answer={title:draft.title,slides:draft.workflow.outline};}
 else if(system.startsWith('Translate the deck')){const c=JSON.parse(content),translated=value=>'ZH · '+value;answer={language:c.language,title:'Translated edition',slides:c.slides.map(s=>({id:s.id,title:translated(s.title),body:translated(s.body),notes:translated(s.notes),items:s.design?.items?.map(i=>({label:translated(i.label),detail:translated(i.detail)})),columns:s.design?.columns?.map(translated),rows:s.design?.rows?.map(row=>row.map(translated)),designText:{eyebrow:translated(s.design?.eyebrow||''),summary:translated(s.design?.summary||''),caption:translated(s.design?.caption||'')},sections:(s.sections||[]).map(v=>({id:v.id,title:translated(v.title),script:translated(v.script)}))}))};}
 else if(system.includes('Author a specific visual composition')){const c=JSON.parse(content),original=c.context||c;answer={slides:original.slides.map(s=>({title:s.title,body:s.body,notes:s.notes,design:{...s.design,eyebrow:'Refined design'}}))};}
 if(kind==='review'&&JSON.parse(content).instructions==='MOCK_VISUAL_FAILURE')answer={pass:false,scores:{content:5,style:1,coherence:4},issues:['Move the crowded heading']};
 if(content.includes('MOCK_ERROR')){response.writeHead(429);response.end('{}');return;}
 const send=()=>{if(response.destroyed)return;response.setHeader('Content-Type','application/json');response.end(JSON.stringify({choices:[{message:{content:JSON.stringify(answer||{title:'Generated example',slides:[{layout:'title',title:'A useful idea',body:'One clear takeaway',notes:'Generated notes',duration:60},{layout:'bullets',title:'Next steps',body:'Review\nRehearse',notes:'Invite questions',duration:60}]})}}]}));};
 if(content.includes('MOCK_SLOW')){const timer=setTimeout(send,3000);response.on('close',()=>clearTimeout(timer));}else send();
});
await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
const address=upstream.address();
const app=createApp({database:':memory:',generationFetch:(url,options)=>{
 if(url!=='https://openrouter.ai/api/v1/chat/completions')throw new Error('Unexpected provider URL');
 return fetch(`http://127.0.0.1:${address.port}/`,options);
}});
// Fixture diagnostics exist only in this test server, never in the production app.
const handlers=app.listeners('request');app.removeAllListeners('request');
app.on('request',(request,response)=>{
 if(request.url==='/__fixture__/provider'){response.end('loopback-generation-v1');return;}
 if(request.url==='/__fixture__/calls'){if(request.method==='DELETE')calls.length=0;response.setHeader('Content-Type','application/json');response.end(JSON.stringify(calls));return;}
 for(const handler of handlers)handler.call(app,request,response);
});
app.listen(4173,'127.0.0.1');
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{app.close();upstream.close();});
