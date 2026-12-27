import {iconTool,iconMessages} from './icon-search.js';
import {prepareWorkflowRequest,runWorkflowRequest,proofWorkflow} from './workflow-generation.js';
import {createDeck,createSlide,validateDeck,LAYOUTS} from '../core/deck.js';
import {adoptWorkflow,isFinalized} from '../core/workflow.js';

import {providers} from '../core/providers.js';
import {wavDurationMs} from '../core/pptx-narration.js';
import {createConversation,probeRequest,speechRequest,validModel} from './provider-wire.js';
const MODEL=providers[0].model;
const DAY=24*60*60*1000;
const DAILY_LIMIT=20;
const SYSTEM='Create a presentation as one JSON object with title and slides. Return 1 to 20 slides. Each slide has layout (title, bullets, split, quote, section), title, body (plain text), notes (speaker notes), duration (seconds, 0 to 3600). No markdown fences or HTML. Use the language requested by the user. Revise the supplied draft if present. Return only the finished presentation, without reasoning or analysis.';
export class GenerationError extends Error {
  constructor(message,statusCode=400){super(message);this.name='GenerationError';this.statusCode=statusCode;}
}
// The optional compatible base belongs to the local process, not the caller.
export function compatibleURL(value){
  if(!value)return '';
  let url;
  try{url=new URL(value);}catch{throw new Error('Invalid compatible base URL');}
  if(url.username||url.password||url.search||url.hash||
     (url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))||
     !/^\/[a-zA-Z0-9_./-]*$/.test(url.pathname))throw new Error('Invalid compatible base URL');
  return url.origin+url.pathname.replace(/\/+$/,'');
}
function destination(value,direct,base){
  const {provider='openrouter',apiKey}=value;
  if(value.model!==undefined&&value.provider===undefined)throw new GenerationError('Unsupported model without a provider');
  const config=providers.find(item=>item.id===provider);
  if(!config||(provider==='compatible'&&!base))throw new GenerationError('Unsupported provider');
  const model=value.model===undefined?config.model:value.model;
  const standard=provider==='openrouter'&&model===MODEL;
  if(!standard&&!direct)throw new GenerationError('Direct models are disabled on this host',403);
  if(!validModel(provider==='compatible'?'openai':provider,model,provider==='openai'))throw new GenerationError('Enter a valid model ID');
  if(typeof apiKey!=='string'||!/^([!-~]){8,1024}$/.test(apiKey)||/^sk-ant-oat/i.test(apiKey)||model.includes(apiKey))
    throw new GenerationError('Enter an API key, not an account or login token');
  // Catch a key pasted into the wrong provider before making a network call.
  const issuer=apiKey.startsWith('sk-ant-')?'anthropic':apiKey.startsWith('sk-or-')?'openrouter':
    apiKey.startsWith('xai-')?'xai':apiKey.startsWith('sk-proj-')?'openai':apiKey.startsWith('AIza')?'gemini':'';
  if(issuer&&issuer!==provider&&provider!=='compatible')throw new GenerationError('This key appears to belong to a different provider');
  return {provider,model,standard,apiKey};
}
async function rejectResponse(response){
  await response.body?.cancel().catch(()=>{});
  const message={
    401:'The provider rejected the API key',402:'Check your provider billing or credit balance',
    403:'The provider denied access to this model',404:'The selected model or API path was not found',
    429:'The provider is busy or its rate limit was reached'
  }[response.status];
  throw new GenerationError(message||'The provider could not complete this request',message?response.status:502);
}
function prepare(value,direct,base){
  if(!value||typeof value!=='object'||Array.isArray(value))throw new GenerationError('Generation request must be an object');
  if(Object.keys(value).some(key=>!['prompt','apiKey','provider','model','deck','theme','stage','input','slideIndex','language','options'].includes(key)))throw new GenerationError('Unsupported generation setting.');
  if(typeof value.prompt!=='string'||!value.prompt.trim()||value.prompt.length>6000)throw new GenerationError('Instructions must contain 1 to 6000 characters');
  const target=destination(value,direct,base);
  let existing=value.deck===undefined?null:validateDeck(value.deck);
  if(isFinalized(existing)&&(!value.stage||['design','redesign'].includes(value.stage)))throw new GenerationError('Reopen the finalized deck before redesigning it');
  if(existing&&!existing.workflow&&(existing.brand||existing.slides.some(slide=>slide.photo||slide.image||slide.regions||slide.design||slide.icons||slide.sections)))existing=adoptWorkflow(existing);
  const stage=value.stage||(existing?.workflow?(existing.workflow.stage==='outline'?'revise-outline':'design'):null);
  if(stage)return {...prepareWorkflowRequest({...value,stage,...(existing?{deck:existing}:{})}),...target};
  if(existing&&existing.slides.length>20)throw new GenerationError('AI revision supports at most 20 slides');
  const theme=value.theme||existing?.theme||'editorial';createDeck('',theme);
  const draft=existing?{title:existing.title,slides:existing.slides.map(({layout,title,body,notes,duration})=>({layout,title,body,notes,duration}))}:null;
  const content=JSON.stringify({instructions:value.prompt,draft});
  if(new TextEncoder().encode(content).length>64000)throw new GenerationError('The draft and instructions exceed the 64 KB text budget');
  return {stage:null,verifyOutput:false,iconTools:false,content,...target,theme,id:existing?.id,revision:existing?.revision};
}
function normalize(value,request){
  if(!value||typeof value.title!=='string'||!Array.isArray(value.slides)||!value.slides.length||value.slides.length>20)throw new GenerationError('The provider did not return a title and 1 to 20 slides',422);
  const deck=createDeck(value.title,request.theme);
  if(request.id){deck.id=request.id;deck.revision=request.revision;}
  deck.slides=value.slides.map((slide,index)=>{
    if(!slide||typeof slide!=='object'||!LAYOUTS.includes(slide.layout||'bullets'))throw new GenerationError('The provider returned an unsupported slide layout',422);
    return {...createSlide(slide.title,index===0?'title':'bullets'),layout:slide.layout||'bullets',body:slide.body??'',notes:slide.notes??'',duration:slide.duration??60};
  });
  try{return validateDeck(deck);}catch{throw new GenerationError('The provider returned slide content outside the supported limits',422);}
}
async function responseBytes(response,limit){
  if(!response.body)throw new GenerationError('The provider returned an empty response',502);
  const reader=response.body.getReader();const chunks=[];let length=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>limit){await reader.cancel();throw new GenerationError('The provider response exceeded '+limit/(1024*1024)+' MB',502);}chunks.push(value);}
  }finally{reader.releaseLock();}
  return Buffer.concat(chunks);
}
async function responseJson(response){
  const data=await responseBytes(response,1024*1024);
  try{return JSON.parse(data.toString('utf8'));}catch{throw new GenerationError('The provider returned invalid JSON',422);}
}

function speechWave(bytes,provider,mime,apiKey){
  // Reject incomplete, mixed and malformed responses before any audio is saved.
  try{
    let wav=bytes;
    if(provider==='gemini'){
      const envelope=JSON.parse(bytes.toString('utf8'));
      if(envelope.status&&envelope.status!=='completed')throw new Error();
      const parts=envelope.steps.filter(s=>s.type==='model_output').flatMap(s=>s.content).filter(p=>p.type==='audio');
      if(parts.length!==1||typeof parts[0].data!=='string')throw new Error();
      wav=Buffer.from(parts[0].data,'base64');
      if(wav.toString('base64')!==parts[0].data)throw new Error();
    }else if(mime?.split(';')[0]!=='audio/wav')throw new Error();
    if(wavDurationMs(wav)>300000||wav.includes(apiKey))throw new Error();
    return wav;
  }catch{throw new GenerationError('The provider did not return a complete WAV recording',422);}
}

export class GenerationService {
  /** @param {{database:import('node:sqlite').DatabaseSync,fetchImpl?:typeof fetch,now?:()=>number,render?:(deck:any,signal:AbortSignal)=>Promise<any>,compatibleBase?:string,timeoutMs?:number}} options */
  constructor({database,fetchImpl=globalThis.fetch,now=Date.now,timeoutMs=60000,render=undefined,compatibleBase=''}){
    this.compatibleBase=compatibleBase;this.probe=null;
    this.render=render;this.database=database;this.fetchImpl=fetchImpl;this.now=now;this.timeoutMs=timeoutMs;this.active=null;this.closed=false;
    database.exec('CREATE TABLE IF NOT EXISTS generation_attempts (started_at INTEGER NOT NULL) STRICT');
  }
  status(){
    if(this.closed)return {...this.lastStatus,active:false};
    const now=this.now();this.database.prepare('DELETE FROM generation_attempts WHERE started_at<=?').run(now-DAY);
    const row=this.database.prepare('SELECT COUNT(*) AS used,MIN(started_at) AS oldest FROM generation_attempts').get();
    const used=Number(row.used);
    return {limit:DAILY_LIMIT,used,remaining:Math.max(0,DAILY_LIMIT-used),active:Boolean(this.active),resetAt:used?new Date(Number(row.oldest)+DAY).toISOString():null,model:MODEL};
  }
  async check(value,signal=undefined,direct=true){
    if(this.closed)throw new GenerationError('Generation is shutting down',503);
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['provider','apiKey','model'].includes(k)))throw new GenerationError('Invalid key check');
    const target=destination(value,direct,this.compatibleBase);
    if(this.probe)throw new GenerationError('A key check is already running',429);
    const controller=new AbortController();
    this.probe=controller;
    const deadline=AbortSignal.timeout(10000);
    const combined=AbortSignal.any([controller.signal,deadline,...(signal?[signal]:[])]);
    try{
      combined.throwIfAborted();
      const {url,headers}=target.provider==='compatible'
        ?{url:this.compatibleBase+'/models',headers:{Authorization:'Bearer '+target.apiKey}}:probeRequest(target);
      const response=await this.fetchImpl(url,{method:'GET',redirect:'error',signal:combined,headers});
      if(!response.ok)await rejectResponse(response);
      await response.body?.cancel();
      combined.throwIfAborted();
      return {ok:true,provider:target.provider,model:target.model};
    }catch(error){
      if(combined.aborted)throw new GenerationError('Key check interrupted',deadline.aborted?504:499);
      if(error instanceof GenerationError)throw error;
      throw new GenerationError('Unable to check the provider',502);
    }finally{
      target.apiKey='';this.probe=null;
    }
  }
  #reserve(){
    if(this.active)throw new GenerationError('A generation is already running. Wait or cancel it first.',429);
    this.database.exec('BEGIN IMMEDIATE');
    try{
      if(this.status().remaining<1)throw new GenerationError('The 20-attempt rolling daily limit has been reached',429);
      this.database.prepare('INSERT INTO generation_attempts VALUES(?)').run(this.now());this.database.exec('COMMIT');
    }catch(error){this.database.exec('ROLLBACK');throw error;}
    const controller=new AbortController();this.active=controller;
    return controller;
  }
  async speech(value,signal,direct=false){
    if(this.closed)throw new GenerationError('Generation is shutting down',503);
    if(!direct)throw new GenerationError('Direct speech is disabled on this host',403);
    if(!value||Object.keys(value).some(k=>!['provider','apiKey','text','voice','confirmCharge'].includes(k))||
       !['gemini','xai'].includes(value.provider)||value.confirmCharge!==true)
      throw new GenerationError('Choose a speech provider and confirm possible charges');
    const {voice,text}=value;
    const key=destination(value,direct,this.compatibleBase).apiKey;
    if(typeof text!=='string'||!text.trim()||text.length>600||text.includes(key)||
       typeof voice!=='string'||!/^[-A-Za-z0-9_]{1,160}$/.test(voice)||voice.includes(key))
      throw new GenerationError('Enter a voice ID and a script of up to 600 characters');
    const {url,headers,body}=speechRequest(value);
    signal?.throwIfAborted();
    const controller=this.#reserve();
    const deadline=AbortSignal.timeout(this.timeoutMs);
    const combined=AbortSignal.any([controller.signal,deadline,...(signal?[signal]:[])]);
    try{
      const res=await this.fetchImpl(url,{method:'POST',headers,body:JSON.stringify(body),signal:combined,redirect:'error'});
      if(!res.ok)await rejectResponse(res);
      // Five minutes of mono 24 kHz PCM including a base64 envelope.
      const bytes=await responseBytes(res,20*1024*1024);
      combined.throwIfAborted();
      return speechWave(bytes,value.provider,res.headers.get('content-type'),key);
    }catch(error){
      if(combined.aborted)throw new GenerationError('Speech interrupted',deadline.aborted?504:499);
      if(error instanceof GenerationError)throw error;
      throw new GenerationError('Unable to reach the speech provider',502);
    }finally{this.active=null;}
  }
  begin(value,direct=true){
    if(this.closed)throw new GenerationError('Generation is shutting down',503);
    const request=prepare(value,direct,this.compatibleBase);
    if(request.verifyOutput&&!this.render)throw new GenerationError('A local PowerPoint renderer is required',503);
    const controller=this.#reserve();let started=false;
    return {
      cancel:()=>controller.abort(),
      run:async(onStatus=(_status)=>{})=>{
        if(started)throw new GenerationError('This generation was already started',409);started=true;
        let timedOut=false;
        const deadline=this.timeoutMs*(request.verifyOutput?15:request.stage?3:1);
        const timeout=setTimeout(()=>{timedOut=true;controller.abort();},deadline);timeout.unref();
        try{
          controller.signal.throwIfAborted();onStatus({stage:'requesting',message:'Requesting '+request.provider});
          const ask=async(system,content,referenceImage=undefined)=>{
            controller.signal.throwIfAborted();
            try {
              const custom=request.provider==='compatible';
              const chat=createConversation({provider:custom?'openai':request.provider,model:request.model,system,content,referenceImage});
              for(let round=0; ;round++){
                controller.signal.throwIfAborted();
                const tools=request.iconTools&&round<2?[iconTool]:undefined;
                const {url,body,headers}=chat.request({apiKey:request.apiKey,maxTokens:request.stage?16000:8000,tools});
                const response=await this.fetchImpl(custom?this.compatibleBase+'/chat/completions':url,{
                  method:'POST',redirect:'error',signal:controller.signal,headers,body:JSON.stringify(body)
                });
                if(!response.ok)await rejectResponse(response);
                const envelope=await responseJson(response);controller.signal.throwIfAborted();
                let message;
                try{
                  message=chat.read(envelope);
                  if(JSON.stringify(message).includes(request.apiKey))throw new Error();
                }catch{throw new GenerationError('Incomplete or invalid model response',422);}
                if(message?.tool_calls?.length){
                  if(!tools)throw new GenerationError('Unexpected or excessive icon search calls',422);
                  onStatus({stage:'icons',message:'Matching editable vectors in the local icon library'});
                  chat.append(iconMessages(message.tool_calls));continue;
                }
                const result=message?.content;
                if(typeof result!=='string')throw new GenerationError('The provider did not return presentation content',422);
                // Decode the nested JSON before inspecting text. Escaped forms
                // must not carry a credential into a saved slide or speaker note.
                let value;
                try{value=JSON.parse(result);}catch{throw new GenerationError('The provider returned invalid presentation JSON',422);}
                if(JSON.stringify(value).includes(JSON.stringify(request.apiKey).slice(1,-1)))throw new GenerationError('Invalid model response',422);
                return value;
              }
            } catch(error) {
              if(controller.signal.aborted)throw new GenerationError(timedOut?'Generation timed out':'Generation was cancelled',timedOut?504:499);
              throw error;
            }
          };
          if('deck' in request){
            let deck=request.stage==='proof'?request.deck:await runWorkflowRequest(request,ask,onStatus);
            if(request.verifyOutput)deck=await proofWorkflow(deck,request,ask,onStatus,d=>{
              controller.signal.throwIfAborted();return this.render(d,controller.signal);
            });
            if(!request.standard)deck.workflow.engine='direct-ai';
            return deck;
          }
          const value=await ask(SYSTEM,request.content);
          onStatus({stage:'validating',message:'Checking the slide structure'});
          return normalize(value,request);
        }catch(error){
          if(controller.signal.aborted)throw new GenerationError(timedOut?`Generation timed out after ${Math.round((deadline)/1000)} seconds`:'Generation was cancelled',timedOut?504:499);
          if(error instanceof GenerationError)throw error;
          if(error.statusCode&&error.statusCode<500)throw new GenerationError(error.message,error.statusCode);
          throw new GenerationError('The provider could not be reached',502);
        }finally{clearTimeout(timeout);request.apiKey='';if(this.active===controller)this.active=null;}
      }
    };
  }
  close(){if(this.closed)return;this.lastStatus=this.status();this.closed=true;this.active?.abort();this.probe?.abort();}
}
