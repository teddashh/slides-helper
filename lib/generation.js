import {iconTool,iconMessages} from './icon-search.js';
import {prepareWorkflowRequest,runWorkflowRequest,proofWorkflow} from './workflow-generation.js';
import {createDeck,createSlide,validateDeck,LAYOUTS} from '../core/deck.js';
import {adoptWorkflow,isFinalized} from '../core/workflow.js';

const ENDPOINT='https://openrouter.ai/api/v1/chat/completions';
const MODEL='openrouter/free';
const DAY=24*60*60*1000;
const DAILY_LIMIT=20;
const SYSTEM='Create a presentation as one JSON object with title and slides. Return 1 to 20 slides. Each slide has layout (title, bullets, split, quote, section), title, body (plain text), notes (speaker notes), duration (seconds, 0 to 3600). No markdown fences or HTML. Use the language requested by the user. Revise the supplied draft if present. Return only the finished presentation, without reasoning or analysis.';
export class GenerationError extends Error {
  constructor(message,statusCode=400){super(message);this.name='GenerationError';this.statusCode=statusCode;}
}
function prepare(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw new GenerationError('Generation request must be an object');
  if(Object.keys(value).some(key=>!['prompt','apiKey','deck','theme','stage','input','slideIndex','language','options'].includes(key)))throw new GenerationError('Unsupported generation setting. Only the free router is available.');
  if(typeof value.prompt!=='string'||!value.prompt.trim()||value.prompt.length>6000)throw new GenerationError('Instructions must contain 1 to 6000 characters');
  if(typeof value.apiKey!=='string'||!/^[a-zA-Z0-9._-]{8,256}$/.test(value.apiKey))throw new GenerationError('Enter a valid OpenRouter API key');
  let existing=value.deck===undefined?null:validateDeck(value.deck);
  if(isFinalized(existing)&&(!value.stage||['design','redesign'].includes(value.stage)))throw new GenerationError('Reopen the finalized deck before redesigning it');
  if(existing&&!existing.workflow&&(existing.brand||existing.slides.some(slide=>slide.photo||slide.image||slide.regions||slide.design||slide.icons||slide.sections)))existing=adoptWorkflow(existing);
  const stage=value.stage||(existing?.workflow?(existing.workflow.stage==='outline'?'revise-outline':'design'):null);
  if(stage)return {...prepareWorkflowRequest({...value,stage,...(existing?{deck:existing}:{})}),apiKey:value.apiKey};
  if(existing&&existing.slides.length>20)throw new GenerationError('AI revision supports at most 20 slides');
  const theme=value.theme||existing?.theme||'editorial';createDeck('',theme);
  const draft=existing?{title:existing.title,slides:existing.slides.map(({layout,title,body,notes,duration})=>({layout,title,body,notes,duration}))}:null;
  const content=JSON.stringify({instructions:value.prompt,draft});
  if(new TextEncoder().encode(content).length>64000)throw new GenerationError('The draft and instructions exceed the 64 KB text budget');
  return {stage:null,verifyOutput:false,iconTools:false,content,apiKey:value.apiKey,theme,id:existing?.id,revision:existing?.revision};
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
async function responseJson(response){
  if(!response.body)throw new GenerationError('The provider returned an empty response',502);
  const reader=response.body.getReader();const chunks=[];let length=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>1024*1024){await reader.cancel();throw new GenerationError('The provider response exceeded 1 MB',502);}chunks.push(value);}
  }finally{reader.releaseLock();}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new GenerationError('The provider returned invalid JSON',422);}
}

export class GenerationService {
  /** @param {{database:import('node:sqlite').DatabaseSync,fetchImpl?:typeof fetch,now?:()=>number,render?:(deck:any,signal:AbortSignal)=>Promise<any>,timeoutMs?:number}} options */
  constructor({database,fetchImpl=globalThis.fetch,now=Date.now,timeoutMs=60000,render=undefined}){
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
  begin(value){
    if(this.closed)throw new GenerationError('Generation is shutting down',503);
    const request=prepare(value);
    if(request.verifyOutput&&!this.render)throw new GenerationError('A local PowerPoint renderer is required',503);
    if(this.active)throw new GenerationError('A generation is already running. Wait or cancel it first.',429);
    this.database.exec('BEGIN IMMEDIATE');
    try{
      if(this.status().remaining<1)throw new GenerationError('The 20-attempt rolling daily limit has been reached',429);
      this.database.prepare('INSERT INTO generation_attempts VALUES(?)').run(this.now());this.database.exec('COMMIT');
    }catch(error){this.database.exec('ROLLBACK');throw error;}
    const controller=new AbortController();this.active=controller;let started=false;
    return {
      cancel:()=>controller.abort(),
      run:async(onStatus=(_status)=>{})=>{
        if(started)throw new GenerationError('This generation was already started',409);started=true;
        let timedOut=false;
        const deadline=this.timeoutMs*(request.verifyOutput?15:request.stage?3:1);
        const timeout=setTimeout(()=>{timedOut=true;controller.abort();},deadline);timeout.unref();
        try{
          controller.signal.throwIfAborted();onStatus({stage:'requesting',message:'Requesting a free model'});
          const ask=async(system,content,referenceImage=undefined)=>{
            controller.signal.throwIfAborted();
            try {
              const messages=/** @type {any[]} */([{role:'system',content:system},{role:'user',content:referenceImage?[{type:'text',text:content},...[referenceImage].flat().map(url=>({type:'image_url',image_url:{url}}))]:content}]);
              for(let round=0; ;round++){
               controller.signal.throwIfAborted();
               const tools=request.iconTools&&round<2?{tools:[iconTool]}:{};
              const response=await this.fetchImpl(ENDPOINT,{method:'POST',redirect:'error',signal:controller.signal,headers:{'Content-Type':'application/json',Authorization:`Bearer ${request.apiKey}`},body:JSON.stringify({model:MODEL,provider:{max_price:{prompt:0,completion:0},require_parameters:true},max_tokens:request.stage?16000:8000,stream:false,response_format:{type:'json_object'},messages,...tools})});
              if(!response.ok){await response.body?.cancel();throw new GenerationError(response.status===401?'The provider rejected the API key':response.status===429?'Free models are busy or the provider rate limit was reached':'The free provider could not complete this request',response.status===401?401:response.status===429?429:502);}
              const envelope=await responseJson(response);controller.signal.throwIfAborted();
              const message=envelope.choices?.[0]?.message;
              if(message?.tool_calls?.length){
                if(!tools.tools)throw new GenerationError('Unexpected or excessive icon search calls',422);
                onStatus({stage:'icons',message:'Matching editable vectors in the local icon library'});
                messages.push(...iconMessages(message.tool_calls));continue;
              }
              const result=message?.content;
              if(typeof result!=='string')throw new GenerationError('The provider did not return presentation content',422);
              try{return JSON.parse(result);}catch{throw new GenerationError('The provider returned invalid presentation JSON',422);}
              }
            } catch(error) {
              if(controller.signal.aborted)throw new GenerationError(timedOut?'Free generation timed out':'Generation was cancelled',timedOut?504:499);
              throw error;
            }
          };
          if('deck' in request){
            const deck=request.stage==='proof'?request.deck:await runWorkflowRequest(request,ask,onStatus);
            if(!request.verifyOutput)return deck;
            return await proofWorkflow(deck,request,ask,onStatus,d=>{
              controller.signal.throwIfAborted();return this.render(d,controller.signal);
            });
          }
          const value=await ask(SYSTEM,request.content);
          onStatus({stage:'validating',message:'Checking the slide structure'});
          return normalize(value,request);
        }catch(error){
          if(controller.signal.aborted)throw new GenerationError(timedOut?`Free generation timed out after ${Math.round((deadline)/1000)} seconds`:'Generation was cancelled',timedOut?504:499);
          if(error instanceof GenerationError)throw error;
          if(error.statusCode&&error.statusCode<500)throw new GenerationError(error.message,error.statusCode);
          throw new GenerationError('The free provider could not be reached',502);
        }finally{clearTimeout(timeout);request.apiKey='';if(this.active===controller)this.active=null;}
      }
    };
  }
  close(){if(this.closed)return;this.lastStatus=this.status();this.closed=true;this.active?.abort();}
}
