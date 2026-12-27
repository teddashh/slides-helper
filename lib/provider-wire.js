import {imageData} from '../core/workflow-schema.js';

// Only the serving process chooses a destination. Probe the same origin without
// sending instructions, examples or presentation data.
const bases=new Map([
 ['openrouter','https://openrouter.ai/api/v1'],
 ['openai','https://api.openai.com/v1'],
 ['xai','https://api.grok.com/v1'],
 ['gemini','https://generativelanguage.googleapis.com/v1beta'],
 ['anthropic','https://api.anthropic.com/v1']
]);
export function validModel(provider,model,probe=false){
 const namespaced=provider==='openrouter'||provider==='openai'&&!probe;
 const pattern=namespaced?/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9_.:-]*)*$/:
  provider==='openai'?/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/:/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
 return typeof model==='string'&&model.length<=160&&!model.includes('..')&&pattern.test(model);
}
function endpoint(provider,model,probe=false){
 const base=bases.get(provider);
 if(!base||!validModel(provider,model,probe))throw new Error('Invalid provider or model');
 return base;
}
function auth(provider,apiKey){
 if(provider==='gemini')return {'x-goog-api-key':apiKey};
 if(provider==='anthropic')return {'x-api-key':apiKey,'anthropic-version':'2023-06-01'};
 return {Authorization:'Bearer '+apiKey};
}
export function probeRequest({provider,model,apiKey}){
 const url=endpoint(provider,model,true)+(provider==='openrouter'?'/key':'/models/'+model);
 return {url,headers:auth(provider,apiKey)};
}

function invalid(){throw new Error('Incomplete or invalid model response');}
function answer(content){
 if(typeof content!=='string'||!content.trim())return invalid();
 // Without native JSON mode, accept a single fenced response but never prose
 // around it. The generation service still parses and validates the JSON.
 const text=content.trim();
 if(text.startsWith('```')&&text.endsWith('```')){
  return {content:text.slice(3,-3).replace(/^json\s*/i,'').trim()};
 }
 return {content:text};
}
function call(id,name,args){
 return {id,type:'function',function:{name,arguments:JSON.stringify(args)}};
}
function chat(provider,model,system,content,images){
 const user=images.length?[{type:'text',text:content},...images.map(url=>({type:'image_url',image_url:{url}}))]:content;
 const messages=/** @type {any[]} */([{role:'system',content:system},{role:'user',content:user}]);
 return {
  path:'/chat/completions',
  body(maxTokens,tools){
   const limits=provider==='openrouter'?{
    provider:{require_parameters:true,...(model==='openrouter/free'?{max_price:{prompt:0,completion:0}}:{})},
    max_tokens:maxTokens
   }:{max_completion_tokens:maxTokens};
   return {model,...limits,stream:false,response_format:{type:'json_object'},messages:[...messages],...(tools?{tools}:{})};
  },
  read(envelope){
   const choice=envelope?.choices?.[0],message=choice?.message;
   if(!message||message.refusal||choice.finish_reason&&!['stop','tool_calls'].includes(choice.finish_reason))return invalid();
   if(message.tool_calls?.length)return {content:null,tool_calls:message.tool_calls};
   return answer(message.content);
  },
  append(turn){messages.push(...turn);}
 };
}
function claude(model,system,content,images){
 const blocks=[{type:'text',text:content},...images.map(url=>({
  type:'image',source:{type:'base64',media_type:url.slice(5,url.indexOf(';')),data:url.split(',')[1]}
 }))];
 const messages=/** @type {any[]} */([{role:'user',content:blocks}]);
 let previous;
 return {
  path:'/messages',
  body(maxTokens,tools){
   const definitions=tools?.map(({function:{name,description,parameters}})=>({name,description,input_schema:parameters}));
   return {model,system,messages:[...messages],max_tokens:maxTokens,...(definitions?{tools:definitions}:{})};
  },
  read(envelope){
   const parts=envelope?.content;
   if(!Array.isArray(parts)||envelope.stop_reason&&!['end_turn','tool_use'].includes(envelope.stop_reason))return invalid();
   const calls=parts.filter(p=>p?.type==='tool_use').map(p=>call(p.id,p.name,p.input));
   if(calls.length){
    previous=parts;
    return {content:null,tool_calls:calls};
   }
   return answer(parts.filter(p=>p?.type==='text'&&typeof p.text==='string').map(p=>p.text).join(''));
  },
  append([, ...results]){
   if(!previous)return invalid();
   messages.push({role:'assistant',content:previous},{role:'user',content:results.map(r=>({type:'tool_result',tool_use_id:r.tool_call_id,content:r.content}))});
   previous=undefined;
  }
 };
}
function gemini(model,system,content,images){
 const parts=[{text:content},...images.map(url=>({inlineData:{mimeType:url.slice(5,url.indexOf(';')),data:url.split(',')[1]}}))];
 const contents=/** @type {any[]} */([{role:'user',parts}]);
 let previous;
 return {
  path:'/models/'+model+':generateContent',
  body(maxTokens,tools){
   const generationConfig={maxOutputTokens:maxTokens,...(tools?{}:{responseMimeType:'application/json'})};
   const functionDeclarations=tools?.map(({function:{name,description,parameters}})=>({name,description,parametersJsonSchema:parameters}));
   return {systemInstruction:{parts:[{text:system}]},contents:[...contents],generationConfig,...(tools?{tools:[{functionDeclarations}]}:{})};
  },
  read(envelope){
   const candidate=envelope?.candidates?.[0],parts=candidate?.content?.parts;
   if(!Array.isArray(parts)||candidate.finishReason&&candidate.finishReason!=='STOP')return invalid();
   const calls=parts.filter(p=>p?.functionCall).map(({functionCall:f},i)=>call('local_'+i,f.name,f.args));
   if(calls.length){
    // Keep signed parts in order for the next request only. The local icon
    // engine needs neither thought signatures nor opaque provider call IDs.
    previous=parts;
    return {content:null,tool_calls:calls};
   }
   return answer(parts.filter(p=>!p?.thought&&typeof p?.text==='string').map(p=>p.text).join(''));
  },
  append([, ...results]){
   if(!previous)return invalid();
   const calls=previous.filter(p=>p?.functionCall);
   if(calls.length!==results.length)return invalid();
   const parts=results.map((r,i)=>{
    const {name,id}=calls[i].functionCall;
    return {functionResponse:{name,...(id?{id}:{}),response:{output:JSON.parse(r.content)}}};
   });
   contents.push({role:'model',parts:previous},{role:'user',parts});
   previous=undefined;
  }
 };
}

export function createConversation({provider,model,system,content,referenceImage=undefined}){
 const base=endpoint(provider,model);
 const images=referenceImage?[referenceImage].flat().map(imageData):[];
 const instruction=provider==='openrouter'?system:system+'\nReturn only the requested JSON object without Markdown.';
 const wire=provider==='gemini'?gemini(model,instruction,content,images):
  provider==='anthropic'?claude(model,instruction,content,images):chat(provider,model,instruction,content,images);
 return {
  request({apiKey,maxTokens,tools=undefined}){
   return {url:base+wire.path,headers:{'Content-Type':'application/json',...auth(provider,apiKey)},body:wire.body(maxTokens,tools)};
  },
  read:wire.read,append:wire.append
 };
}

// Speech has its own protocol and model. Authoring model overrides never apply.
export function speechRequest({provider,apiKey,voice,text}){
 const headers={...auth(provider,apiKey),'Content-Type':'application/json'};
 if(provider==='gemini')return {
  url:bases.get(provider)+'/interactions',headers,
  body:{model:'gemini-3.8-flash-tts',store:false,
   input:[{type:'user_input',content:[{type:'text',text}]}],
   response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}}
 };
 if(provider==='xai')return {
  url:bases.get(provider)+'/tts',headers,
  body:{voice_id:voice,language:'auto',text,output_format:{codec:'wav',sample_rate:24000}}
 };
 throw new Error('Unsupported speech provider');
}
