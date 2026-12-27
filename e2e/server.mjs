// Real application and SQLite, with a local HTTP-only generation provider fixture.
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createApp} from '../server.js';
import {startWorkflow} from '../core/workflow.js';
import {fileURLToPath} from 'node:url';

const origins=new Map([
 ['https://openrouter.ai','openrouter'],
 ['https://api.openai.com','openai'],
 ['https://api.grok.com','xai'],
 ['https://compatible.test','compatible'],
 ['https://api.anthropic.com','anthropic'],
 ['https://generativelanguage.googleapis.com','gemini']
]);

function normalize(payload,provider){
 if(provider==='gemini')return {
  system:payload.systemInstruction.parts[0].text,
  parts:payload.contents[0].parts.map(part=>part.inlineData?
   {type:'image_url',image_url:{url:'data:'+part.inlineData.mimeType+';base64,'+part.inlineData.data}}:{type:'text',text:part.text})
 };
 if(provider==='anthropic')return {
  system:payload.system,
  parts:payload.messages[0].content.map(part=>part.type==='image'?
   {type:'image_url',image_url:{url:'data:'+part.source.media_type+';base64,'+part.source.data}}:part)
 };
 return {system:payload.messages[0].content,parts:payload.messages[1].content};
}

function envelope(provider,text){
 if(provider==='gemini')return {candidates:[{content:{role:'model',parts:[{text}]},finishReason:'STOP'}]};
 if(provider==='anthropic')return {role:'assistant',stop_reason:'end_turn',content:[{type:'text',text}]};
 return {choices:[{message:{content:text}}]};
}

function handle(request,response,raw,calls){
 const reject=status=>{response.writeHead(status);response.end('{}');};
 const [,provider,pathModel]=request.url.split('/');
 const header=provider==='gemini'?'x-goog-api-key':provider==='anthropic'?'x-api-key':'authorization';
 const auth=request.headers[header];
 const key=header==='authorization'?auth?.match(/^Bearer (.+)$/)?.[1]:auth;
 if(!key||key.startsWith('test-invalid-')||raw.includes(key))return reject(401);
 if((provider!=='openrouter'||key.startsWith('test-direct-'))&&key!=='test-direct-'+provider)return reject(401);
 if(provider==='anthropic'&&request.headers['anthropic-version']!=='2023-06-01')return reject(400);
 response.setHeader('Content-Type','application/json');
 if(request.method==='GET'){
  if(raw)return reject(400);
  if(provider==='compatible')return response.end(JSON.stringify({data:[{id:'studio/text'}]}));
  return response.end(JSON.stringify(provider==='openrouter'?{data:{is_free_tier:true}}:{id:pathModel,name:'models/'+pathModel}));
 }
 const payload=JSON.parse(raw),model=pathModel||payload.model;
 if(pathModel==='voice'){
  const google=provider==='gemini';
  const text=google?payload.input[0].content[0].text:payload.text;
  const voice=google?payload.generation_config.speech_config[0].voice:payload.voice_id;
  if(!text||!voice||google&&(payload.store!==false||payload.model!=='gemini-3.8-flash-tts'))return reject(400);
  calls.push({provider,kind:'voice',voice,text});
  const wav=readFileSync(new URL('../public/showcase/1.wav',import.meta.url));
  if(text==='MOCK_ERROR')return reject(429);
  if(text==='MOCK_SLOW'){
   const timer=setTimeout(()=>reject(408),8000);response.on('close',()=>clearTimeout(timer));return;
  }
  if(google)return response.end(JSON.stringify({status:'completed',steps:[{type:'model_output',content:[{type:'audio',data:wav.toString('base64')}]}]}));
  response.setHeader('Content-Type','audio/wav');response.end(wav);return;
 }
 if(provider==='openrouter'){
  const maxPrice=payload.provider?.max_price;
  if(model==='openrouter/free'){
   if(maxPrice?.prompt!==0||maxPrice?.completion!==0)return reject(400);
  }else if(!model||key!=='test-direct-openrouter'||maxPrice)return reject(400);
 }
 const {system,parts}=normalize(payload,provider);
 const content=typeof parts==='string'?parts:parts.find(part=>part.type==='text')?.text||'';
 const kind=system.includes('Compare your outline with the alternative')?'critique':system.includes('presentation strategist')?'proposal':system.includes('presentation editor')?'synthesis':system.startsWith('Revise the existing outline')?'revise-outline':system.startsWith('Translate the deck')?'translate':system.includes('Author a specific visual composition')?'design':system.includes('Review the rendered slide image')?'review':'draft';
 const images=Array.isArray(parts)?parts.filter(p=>p.type==='image_url'):[];
 calls.push({provider,kind,images:images.length,jpeg:images[0]?.image_url.url.startsWith('data:image/jpeg;'),priorFinding:content.includes('Move the crowded heading'),model,maxPrice:payload.provider?.max_price,multimodal:Array.isArray(parts)});
 let answer;
 if(system.includes('Review the rendered slide image')){if(!Array.isArray(parts)||!parts.some(p=>p.type==='image_url'&&/^data:image\/(png|jpeg);base64,/.test(p.image_url.url))){response.writeHead(400);response.end('{}');return;}answer={pass:true,scores:{content:5,style:4,coherence:5},issues:[]};}
 else if(system.includes('strategist')||system.includes('presentation editor')||system.startsWith('Revise the existing outline')){const context=JSON.parse(content),input=context.input||context.material?.input;const draft=startWorkflow(input);answer={title:draft.title,slides:draft.workflow.outline};}
 else if(system.startsWith('Translate the deck')){const c=JSON.parse(content),translated=value=>'ZH · '+value;answer={language:c.language,title:'Translated edition',slides:c.slides.map(s=>({id:s.id,title:translated(s.title),body:translated(s.body),notes:translated(s.notes),items:s.design?.items?.map(i=>({label:translated(i.label),detail:translated(i.detail)})),columns:s.design?.columns?.map(translated),rows:s.design?.rows?.map(row=>row.map(translated)),designText:{eyebrow:translated(s.design?.eyebrow||''),summary:translated(s.design?.summary||''),caption:translated(s.design?.caption||'')},sections:(s.sections||[]).map(v=>({id:v.id,title:translated(v.title),script:translated(v.script)}))}))};}
 else if(system.includes('Author a specific visual composition')){const c=JSON.parse(content),original=c.context||c;answer={slides:original.slides.map(s=>({title:s.title,body:s.body,notes:s.notes,design:{...s.design,eyebrow:'Refined design'}}))};}
 if(kind==='review'&&JSON.parse(content).instructions==='MOCK_VISUAL_FAILURE')answer={pass:false,scores:{content:5,style:1,coherence:4},issues:['Move the crowded heading']};
 if(content.includes('MOCK_ERROR')){response.writeHead(429);response.end('{}');return;}
 const text=JSON.stringify(answer||{title:'Generated example',slides:[{layout:'title',title:'A useful idea',body:'One clear takeaway',notes:'Generated notes',duration:60},{layout:'bullets',title:'Next steps',body:'Review\nRehearse',notes:'Invite questions',duration:60}]});
 const send=()=>{if(!response.destroyed)response.end(JSON.stringify(envelope(provider,text)));};
 if(content.includes('MOCK_SLOW')){const timer=setTimeout(send,3000);response.on('close',()=>clearTimeout(timer));}else send();
}

export async function startFixture(port=0,{compatible=false}={}){
 const calls=[];
 const upstream=http.createServer(async(request,response)=>{
  try{
   let raw='';for await(const chunk of request)raw+=chunk;
   handle(request,response,raw,calls);
  }catch{response.writeHead(400);response.end('{}');}
 });
 await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
 const address=upstream.address();
 const compatibleBase=compatible?'https://compatible.test/v1':'';
 const app=createApp({database:':memory:',compatibleBase,generationFetch:(url,options)=>{
  const {origin,pathname}=new URL(url),provider=origins.get(origin);
  if(!provider||(!compatible&&provider==='compatible')||origin+pathname!==url||options.redirect!=='error')throw new Error('Unexpected provider URL or redirect policy');
  if(options.method==='POST'&&pathname===({gemini:'/v1beta/interactions',xai:'/v1/tts'})[provider])
   return fetch('http://127.0.0.1:'+address.port+'/'+provider+'/voice',options);
  const probe=options.method==='GET';
  const model=pathname.match(/^\/v1(?:beta)?\/models\/([a-zA-Z0-9_.-]+)(?::generateContent)?$/)?.[1]||'';
  const path=probe?({
   openrouter:'/api/v1/key',compatible:'/v1/models',gemini:'/v1beta/models/'+model
  }[provider]||'/v1/models/'+model):{
   openrouter:'/api/v1/chat/completions',openai:'/v1/chat/completions',xai:'/v1/chat/completions',compatible:'/v1/chat/completions',
   anthropic:'/v1/messages',gemini:'/v1beta/models/'+model+':generateContent'
  }[provider];
  if(pathname!==path||!['GET','POST'].includes(options.method))throw new Error('Unexpected provider operation');
  return fetch('http://127.0.0.1:'+address.port+'/'+provider+'/'+model,options);
 }});
 // Fixture diagnostics exist only in this test server, never in the production app.
 const handlers=app.listeners('request');app.removeAllListeners('request');
 app.on('request',(request,response)=>{
  if(request.url==='/__fixture__/provider'){response.end('loopback-generation-v1');return;}
  if(request.url==='/__fixture__/calls'){if(request.method==='DELETE')calls.length=0;response.setHeader('Content-Type','application/json');response.end(JSON.stringify(calls));return;}
  for(const handler of handlers)handler.call(app,request,response);
 });
 app.once('close',()=>upstream.close());
 await new Promise(resolve=>app.listen(port,'127.0.0.1',resolve));
 return app;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const app=await startFixture(Number(process.env.PORT||4173));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close());
}
