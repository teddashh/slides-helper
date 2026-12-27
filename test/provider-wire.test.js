import test from 'node:test';
import assert from 'node:assert/strict';
import {createConversation,probeRequest} from '../lib/provider-wire.js';
import {iconMessages,iconTool} from '../lib/icon-search.js';

const apiKey='placeholder-for-protocol-tests';
const initial={system:'Check the rendered slide.',content:'{"page":2}',referenceImage:['data:image/png;base64,YWJj','data:image/jpeg;base64,ZGVm']};
const models={
 openrouter:['openrouter/free','https://openrouter.ai/api/v1','Authorization'],
 openai:['gpt-5.4-mini','https://api.openai.com/v1','Authorization'],
 xai:['grok-4.7','https://api.grok.com/v1','Authorization'],
 gemini:['gemini-3.1-flash-lite','https://generativelanguage.googleapis.com/v1beta','x-goog-api-key'],
 anthropic:['claude-haiku-4-5','https://api.anthropic.com/v1','x-api-key']
};
const tools=[iconTool],opts={apiKey,maxTokens:8000,tools};
const answer='{"title":"Quarterly results"}';
const call={name:'search_icons',args:{queries:['sun']}};
const chatCall={id:'c1',type:'function',function:{name:call.name,arguments:JSON.stringify(call.args)}};

for(const [provider,[model,base,header]] of Object.entries(models)){
 test(provider+' keeps credentials in one header, reads model access and sends the correct multimodal envelope',()=>{
  const probe=probeRequest({provider,model,apiKey});
  const request=createConversation({...initial,provider,model}).request(opts);
  assert.equal(probe.url,base+(provider==='openrouter'?'/key':'/models/'+model));
  for(const {headers,url,body} of [request,probe]){
   assert.equal(headers[header],header==='Authorization'?'Bearer '+apiKey:apiKey);
   assert.equal(Object.values(headers).filter(v=>v.includes(apiKey)).length,1);
   assert.ok(!JSON.stringify({url,body}).includes(apiKey));
  }
  assert.equal(request.headers['Content-Type'],'application/json');
  const {body}=request;
  if(provider==='gemini'){
   assert.equal(request.url,probe.url+':generateContent');
   assert.equal(body.generationConfig.maxOutputTokens,8000);
   assert.equal(body.generationConfig.responseMimeType,undefined);
   assert.equal(body.tools[0].functionDeclarations[0].name,'search_icons');
   assert.deepEqual(body.contents[0].parts,[{text:initial.content},{inlineData:{mimeType:'image/png',data:'YWJj'}},{inlineData:{mimeType:'image/jpeg',data:'ZGVm'}}]);
  }else if(provider==='anthropic'){
   assert.equal(request.url,base+'/messages');
   assert.equal(request.headers['anthropic-version'],'2023-06-01');
   assert.equal(body.model,model);
   assert.equal(body.max_tokens,8000);
   assert.deepEqual(body.tools[0].input_schema,iconTool.function.parameters);
   assert.deepEqual(body.messages[0].content,[{type:'text',text:initial.content},{type:'image',source:{type:'base64',media_type:'image/png',data:'YWJj'}},{type:'image',source:{type:'base64',media_type:'image/jpeg',data:'ZGVm'}}]);
  }else{
   assert.equal(request.url,base+'/chat/completions');
   assert.equal(body.model,model);
   assert.equal(body.response_format.type,'json_object');
   assert.deepEqual(body.tools,tools);
   assert.deepEqual(body.messages[1].content,[{type:'text',text:initial.content},...initial.referenceImage.map(url=>({type:'image_url',image_url:{url}}))]);
   if(provider==='openrouter'){
    assert.deepEqual(body.provider,{max_price:{prompt:0,completion:0},require_parameters:true});
    assert.equal(body.max_tokens,8000);
   }else{
    assert.equal(body.provider,undefined);
    assert.equal(body.max_completion_tokens,8000);
   }
  }
 });
}

test('Gemini returns original signed parts in exact order, matching parallel results to opaque and absent IDs',()=>{
 const c=createConversation({...initial,provider:'gemini',model:models.gemini[0]});
 const parts=[{text:'internal',thought:true},{functionCall:{...call,id:'opaque/id+1'},thoughtSignature:'token'},{functionCall:call}];
 const msg=c.read({candidates:[{content:{parts}}]});
 assert.ok(!JSON.stringify(msg).includes('internal'));
 assert.ok(!JSON.stringify(msg).includes('token'));
 c.append(iconMessages(msg.tool_calls));
 const {contents,generationConfig}=c.request({...opts,tools:undefined}).body;
 assert.deepEqual(contents[1],{role:'model',parts});
 assert.equal(contents[2].role,'user');
 const [first,second]=contents[2].parts.map(p=>p.functionResponse);
 assert.equal(first.id,'opaque/id+1');assert.ok(!Object.hasOwn(second,'id'));
 assert.equal(first.name,call.name);assert.ok(JSON.stringify(first.response).includes('sun'));
 assert.equal(generationConfig.responseMimeType,'application/json');
 assert.equal(c.read({candidates:[{content:{parts:[{text:'private',thought:true},{text:answer}]}}]}).content,answer);
});

test('Claude tool use and results are paired without forwarding provider thoughts to the user',()=>{
 const c=createConversation({...initial,provider:'anthropic',model:models.anthropic[0]});
 const block={type:'tool_use',id:'toolu_23',name:call.name,input:call.args};
 const msg=c.read({content:[block],stop_reason:'tool_use'});
 c.append(iconMessages(msg.tool_calls));
 const {messages}=c.request(opts).body;
 assert.deepEqual(messages[1],{role:'assistant',content:[block]});
 assert.equal(messages[2].role,'user');
 assert.equal(messages[2].content[0].type,'tool_result');
 assert.equal(messages[2].content[0].tool_use_id,block.id);
 assert.ok(messages[2].content[0].content.includes('sun'));
 const result=c.read({content:[{type:'thinking',thinking:'internal'},{type:'text',text:'\x60\x60\x60json\n'+answer+'\n\x60\x60\x60'}]});
 assert.deepEqual(result,{content:answer});
});

test('Chat Completions only forwards validated local calls and explicitly requests JSON even for proofing',()=>{
 const c=createConversation({...initial,provider:'openai',model:models.openai[0],referenceImage:undefined});
 const msg=c.read({choices:[{message:{tool_calls:[chatCall],reasoning_content:'private'}}]});
 c.append(iconMessages(msg.tool_calls));
 const {messages}=c.request(opts).body;
 assert.match(messages[0].content,/JSON/);assert.equal(messages[1].content,initial.content);
 assert.deepEqual(messages[2].tool_calls,[chatCall]);
 assert.equal(messages[3].tool_call_id,'c1');
 assert.ok(!JSON.stringify(messages).includes('private'));
 assert.deepEqual(c.read({choices:[{message:{content:answer,reasoning_content:'private'}}]}),{content:answer});
});

test('No external references, unrecognized providers, model path escapes or blocked output',()=>{
 for(const cfg of [{provider:'constructor',model:'abc'},{provider:'gemini',model:'../endpoint'}]){
  assert.throws(()=>probeRequest({...cfg,apiKey}));
  assert.throws(()=>createConversation({...cfg,...initial}).request(opts));
 }
 for(const [provider,[model]] of Object.entries(models)){
  assert.throws(()=>createConversation({...initial,provider,model,referenceImage:'https://example.invalid/image'}).request(opts));
  const c=createConversation({...initial,provider,model});
  for(const envelope of [null,{error:{message:apiKey}},{choices:[{finish_reason:'length',message:{content:answer}}]},{content:[{type:'text',text:answer}],stop_reason:'refusal'},{candidates:[{finishReason:'SAFETY',content:{parts:[{text:answer}]}}]}]){
   assert.throws(()=>c.read(envelope),e=>!e.message.includes(apiKey));
  }
 }
});

test('explicit OpenRouter models do not inherit the free-only routing constraint',()=>{
 const {body}=createConversation({...initial,provider:'openrouter',model:'vendor/explicit-model'}).request(opts);
 assert.equal(body.model,'vendor/explicit-model');
 assert.deepEqual(body.provider,{require_parameters:true});
});

test('fine-tune and compatible model names are data only and cannot rewrite a URL',()=>{
 for(const model of ['ft:gpt-4o-mini-2024-07-18:org::abc','org/vision-model']){
  const cfg={provider:'openai',model};
  const {url,body}=createConversation({...initial,...cfg}).request(opts);
  assert.equal(url,'https://api.openai.com/v1/chat/completions');
  assert.equal(body.model,model);
  if(model.includes('/'))assert.throws(()=>probeRequest({...cfg,apiKey}));
 }
 for(const model of ['../other','org/../other','https://example.invalid','vendor/model?arg=2']){
  assert.throws(()=>createConversation({...initial,provider:'openai',model}).request(opts));
 }
});
