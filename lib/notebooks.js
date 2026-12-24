import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir,chmod,rename,rm,lstat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {validateInput} from '../core/workflow-schema.js';
const adapterFile=fileURLToPath(new URL('./notebook-adapter.py',import.meta.url));
const identifier=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}$/;
let activeProcesses=0;
class NotebookError extends Error{constructor(message,statusCode=400){super(message);this.statusCode=statusCode;}}
function fail(message,statusCode=400){throw new NotebookError(message,statusCode);}
function text(value,name,max){if(typeof value!=='string'||value.length>max||[...value].some(char=>char.charCodeAt(0)<32&&![9,10,13].includes(char.charCodeAt(0))))fail(`Invalid ${name}`);return value;}
function key(value){if(typeof value!=='string'||!identifier.test(value))fail('Invalid notebook identifier');return value;}
function json(response,status,value){if(response.destroyed)return;response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});response.end(JSON.stringify(value));}
async function readBody(request){
 if(!request.headers['content-type']?.startsWith('application/json'))fail('Content-Type must be application/json',415);
 const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>256*1024)fail('Notebook request exceeds 256 KB',413);chunks.push(chunk);}
 let value;
 try{value=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail('Invalid JSON body');}
 if(!value||typeof value!=='object'||Array.isArray(value))fail('Expected a JSON object');
 return value;
}
function storageState(value){
 if(!value||!Array.isArray(value.cookies)||!value.cookies.length||value.cookies.length>200)fail('Upload a storage_state.json with Google session cookies');
 const cookies=value.cookies.map(cookie=>{
  if(!cookie||typeof cookie!=='object')fail('Invalid session cookie');
  const domain=text(cookie.domain,'cookie domain',200);if(!/^(?:\.?google\.com|(?:[a-zA-Z0-9-]+\.)+google\.com)$/.test(domain))fail('Only Google cookies are accepted');
  const expires=cookie.expires??-1;if(typeof expires!=='number'||!Number.isFinite(expires)||expires< -1)fail('Invalid cookie expiry');
  const sameSite=cookie.sameSite??'Lax';if(!['Lax','None','Strict'].includes(sameSite))fail('Invalid cookie sameSite');
  return {name:text(cookie.name,'cookie name',200),value:text(cookie.value,'cookie value',16000),domain,path:text(cookie.path??'/','cookie path',500),expires,httpOnly:Boolean(cookie.httpOnly),secure:Boolean(cookie.secure),sameSite};
 });return {cookies,origins:[]};
}
function metadata(value){return {id:key(value.id),label:text(value.label,'connection label',100),createdAt:text(value.createdAt,'connection date',40),tasks:Array.isArray(value.tasks)?value.tasks.slice(-20):[]};}
function taskView(value){return {taskId:key(value.taskId),notebookId:key(value.notebookId),kind:value.kind==='study_guide'?'study_guide':'report',state:['running','complete','failed','cancelled'].includes(value.state)?value.state:'running',createdAt:text(value.createdAt,'task date',40)};}
function documents(value){
 const result={summary:text(value.summary??'','notebook summary',20000)};
 for(const group of ['sources','reports','notes','infographics']){if(!Array.isArray(value[group])||value[group].length>1000)fail('Notebook document list exceeds 1000 items',502);result[group]=value[group].map(item=>({id:key(item.id),title:text(item.title??group,'document title',300),ready:item.ready!==false}));}return result;
}
function notebookList(value){if(!Array.isArray(value.notebooks)||value.notebooks.length>1000)fail('Notebook list exceeds 1000 items',502);return {notebooks:value.notebooks.map(item=>({id:key(item.id),title:text(item.title??'Notebook','notebook title',300),sources:Number.isSafeInteger(item.sources)&&item.sources>=0?item.sources:0}))};}
function sources(value,priority){
 if(!Array.isArray(value.sources)||value.sources.length>24)fail('Select at most 24 documents',413);
 const result=[];let images=0;
 for(const source of value.sources){const title=text(source.title??'Notebook material','source title',300),content=text(source.text??'','source text',120000);images+=source.image?.length||0;
  if(!content.trim()&&!source.image)continue;
  const chunks=content.length?Array.from({length:Math.ceil(content.length/20000)},(_,index)=>content.slice(index*20000,(index+1)*20000)):[''];
  for(let index=0;index<chunks.length;index++)result.push({id:randomUUID(),title,text:chunks[index],priority,...(index===0&&source.image?{image:source.image}:{})});
 }
 if(images>12*1024*1024)fail('Selected notebook images exceed 12 MB',413);if(!result.length)fail('The selected documents contain no usable text or images');
 return validateInput({targetLength:1,sources:result}).sources;
}
/** One handler per account-scoped data directory. adapterPath is for trusted local test fixtures only. */
export function createNotebookHandler({directory,python=process.env.SLIDES_NOTEBOOKLM_PYTHON||'python3',adapterPath=adapterFile,timeoutMs=90000,maxOutputBytes=16*1024*1024}={directory:undefined}){
 if(!directory)throw new Error('Notebook storage directory is required');const root=path.resolve(directory),active=new Map(),transactions=new Map();let closed=false,capability=null,initializing;
 async function initialize(){if(!initializing)initializing=(async()=>{await mkdir(root,{recursive:true,mode:0o700});const info=await lstat(root);if(!info.isDirectory()||info.isSymbolicLink())fail('Invalid notebook storage directory',500);await chmod(root,0o700);})();return initializing;}
 async function load(id){key(id);try{const folder=path.join(root,id),info=await lstat(folder);if(!info.isDirectory()||info.isSymbolicLink())fail('Connection not found',404);const result=metadata(JSON.parse(await readFile(path.join(folder,'connection.json'),'utf8')));result.tasks=result.tasks.map(taskView);return result;}catch(error){if(error.code==='ENOENT')fail('Connection not found',404);throw error;}}
 async function save(connection){const file=path.join(root,connection.id,'connection.json'),temporary=file+'.tmp';await writeFile(temporary,JSON.stringify(connection),{mode:0o600});await rename(temporary,file);}
 async function list(){await initialize();const out=[];for(const entry of await readdir(root,{withFileTypes:true})){if(entry.isDirectory()&&identifier.test(entry.name)){try{out.push(await load(entry.name));}catch(error){if(error.statusCode!==404)throw error;}}}return out;}
 async function transaction(id,cancel,operation){
  key(id);const previous=transactions.get(id);
  if(previous){if(!cancel)fail('A notebook operation is already running for this connection',429);active.get(id)?.abort();await previous;}
  if(transactions.has(id))fail('A notebook operation is already running for this connection',429);
  let release;const pending=new Promise(resolve=>{release=resolve;});transactions.set(id,pending);
  try{return await operation();}finally{if(transactions.get(id)===pending)transactions.delete(id);release();}
 }
 function run(command,payload,signal,account='capabilities'){
  if(closed)fail('Notebook service is shutting down',503);if(active.has(account)||activeProcesses>=2)fail('Notebook requests are busy. Try again shortly.',429);
  if(signal?.aborted)fail('Notebook request cancelled',499);
  const controller=new AbortController(),temporaryDirectory=command==='ingest'?path.join(root,account,'import-'+randomUUID()):undefined;active.set(account,controller);activeProcesses++;
  return new Promise((resolve,reject)=>{
   let child,bytes=0,stderrBytes=0,settled=false,reaped=false,released=false,pendingError=null,fallback=null;const chunks=[];
   const release=()=>{if(released)return;released=true;active.delete(account);activeProcesses--;if(temporaryDirectory)void rm(temporaryDirectory,{recursive:true,force:true});};
   const settle=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(fallback);signal?.removeEventListener('abort',abort);controller.signal.removeEventListener('abort',abort);error?reject(error):resolve(result);};
   const finish=(error,result=undefined)=>{
    if(reaped||!child?.pid){release();settle(error,result);return;}
    if(pendingError)return;pendingError=error||new NotebookError('Notebook adapter stopped',502);clearTimeout(timer);
    try{process.kill(process.platform==='win32'?child.pid:-child.pid,'SIGKILL');}catch{/* close will reap an already-exited child */}
    fallback=setTimeout(()=>{try{process.kill(child.pid,0);}catch{release();}settle(pendingError);},3000);fallback.unref();
   };
   const abort=()=>finish(new NotebookError('Notebook request cancelled',499));const timer=setTimeout(()=>finish(new NotebookError('Notebook request timed out. Check the notebook before retrying generation.',504)),timeoutMs);timer.unref();
   signal?.addEventListener('abort',abort,{once:true});controller.signal.addEventListener('abort',abort,{once:true});
   try{child=spawn(python,[adapterPath],{stdio:['pipe','pipe','pipe'],detached:process.platform!=='win32',env:{PATH:process.env.PATH,LANG:'C.UTF-8',PYTHONIOENCODING:'utf-8',PYTHONUNBUFFERED:'1',NOTEBOOKLM_BACKEND:'web'}});}catch{finish(new NotebookError('Install notebooklm-py in a local Python environment and set SLIDES_NOTEBOOKLM_PYTHON',503));return;}
   child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>maxOutputBytes)return finish(new NotebookError('Notebook response exceeds the allowed size',413));chunks.push(chunk);});
   child.stderr.on('data',chunk=>{stderrBytes+=chunk.length;if(stderrBytes>65536)finish(new NotebookError('Notebook adapter produced excessive diagnostics',502));});
   child.on('error',()=>finish(new NotebookError('Notebook Python adapter is unavailable',503)));child.stdin.on('error',()=>{});
   child.on('close',code=>{
    reaped=true;release();if(pendingError){settle(pendingError);return;}if(settled)return;if(code!==0)return finish(new NotebookError('Notebook adapter stopped unexpectedly',502));
    let result;try{result=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return finish(new NotebookError('Notebook adapter returned invalid data',502));}
    if(result.error){const errors={DEPENDENCY:['Install notebooklm-py==0.8.7 in a local Python environment and set SLIDES_NOTEBOOKLM_PYTHON',503],AUTH:['NotebookLM session expired or was rejected. Reconnect with a current storage_state.json.',401],LIMIT:['Selected notebook material exceeds the supported size. Select fewer documents.',413],UPSTREAM:['NotebookLM could not complete this request. Refresh documents before retrying generation.',502]};const [message,status]=errors[result.error]||errors.UPSTREAM;return finish(new NotebookError(message,status));}finish(null,result);
   });child.stdin.end(JSON.stringify({command,...payload,...(temporaryDirectory?{temporaryDirectory}:{})}));
  });
 }
 async function handler(request,response,url){
  if(!url.pathname.startsWith('/api/notebooks'))return false;
  const controller=new AbortController(),abort=()=>controller.abort();response.once('close',abort);
  try{
   if(request.headers['sec-fetch-site']==='cross-site'||(request.headers.origin&&new URL(request.headers.origin).host!==request.headers.host))fail('Cross-origin notebook requests are not allowed',403);
   await initialize();const segments=url.pathname.split('/').filter(Boolean).slice(2),method=request.method;
   if(!segments.length&&method==='GET'){
    if(!capability||Date.now()-capability.checkedAt>60000){try{const result=await run('capabilities',{},controller.signal);capability={available:Boolean(result.available),version:text(result.version??'','adapter version',80),checkedAt:Date.now()};}catch(error){capability={available:false,version:'',message:error.message,temporary:error.statusCode!==503,checkedAt:Date.now()-(error.statusCode===503?0:60001)};}}
    json(response,200,{...capability,connections:await list()});return true;
   }
   if(segments[0]!=='connections')fail('Notebook route not found',404);
   if(segments.length===1&&method==='POST'){
    await transaction('new-connection',false,async()=>{
    const body=await readBody(request),state=storageState(body.storageState),label=text(body.label??'NotebookLM','connection label',100),connections=await list();if(connections.length>=8)fail('At most eight NotebookLM connections are supported',429);
    const id=randomUUID(),folder=path.join(root,id),storagePath=path.join(folder,'storage_state.json');await mkdir(folder,{mode:0o700});
    try{await writeFile(storagePath,JSON.stringify(state),{mode:0o600,flag:'wx'});const verified=await run('connect',{storagePath},controller.signal,id);if(verified.ok!==true)fail('NotebookLM did not validate this session',401);const connection={id,label,createdAt:new Date().toISOString(),tasks:[]};await save(connection);json(response,201,{connection});}catch(error){await rm(folder,{recursive:true,force:true});throw error;}
    });return true;
   }
   await transaction(segments[1],method==='DELETE',async()=>{
   const connection=await load(segments[1]),storagePath=path.join(root,connection.id,'storage_state.json');
   if(segments.length===2&&method==='DELETE'){active.get(connection.id)?.abort();await rm(path.join(root,connection.id),{recursive:true,force:true});json(response,200,{ok:true});return true;}
   if(segments[2]!=='notebooks')fail('Notebook route not found',404);
   if(segments.length===3&&method==='GET'){json(response,200,notebookList(await run('notebooks',{storagePath},controller.signal,connection.id)));return true;}
   const notebookId=key(segments[3]),payload={storagePath,notebookId};
   if(segments[4]==='docs'&&segments.length===5&&method==='GET'){json(response,200,documents(await run('docs',payload,controller.signal,connection.id)));return true;}
   if(segments[4]==='ingest'&&segments.length===5&&method==='POST'){
    const body=await readBody(request);if(!Array.isArray(body.docs)||body.docs.length>24)fail('Select at most 24 documents');
    const docs=body.docs.map(doc=>{if(!['source','note','report','study_guide','infographic'].includes(doc?.kind))fail('Unknown notebook document kind');return {kind:doc.kind,id:key(doc.id),title:text(doc.title??doc.kind,'document title',300)};});
    const priority=body.priority??'reference';if(!['must','reference'].includes(priority))fail('Choose required or reference material');
    const result=await run('ingest',{...payload,docs,includeSummary:body.includeSummary!==false},controller.signal,connection.id);json(response,200,{sources:sources(result,priority)});return true;
   }
   if(segments[4]==='generate'&&segments.length===5&&method==='POST'){
    const body=await readBody(request);if(!['report','study_guide'].includes(body.kind)||!['en','zh'].includes(body.language))fail('Choose a report or study guide in English or Chinese');
    const pending=connection.tasks.filter(task=>task.state==='running');if(pending.length>=5)fail('Five notebook generations are already pending. Finish or cancel one first.',429);
    const result=await run('generate',{...payload,kind:body.kind,language:body.language,prompt:text(body.prompt??'','report instruction',2000)},controller.signal,connection.id);
    const task=taskView({taskId:result.taskId,notebookId,kind:body.kind,state:'running',createdAt:new Date().toISOString()});connection.tasks=[...connection.tasks.filter(old=>old.taskId!==task.taskId),task].slice(-20);await save(connection);json(response,202,task);return true;
   }
   if(segments[4]==='tasks'&&segments.length===6&&['GET','DELETE'].includes(method)){
    const taskId=key(segments[5]),task=connection.tasks.find(task=>task.taskId===taskId&&task.notebookId===notebookId);if(!task)fail('Notebook task not found',404);
    if(method==='DELETE'){active.get(connection.id)?.abort();task.state='cancelled';await save(connection);json(response,200,{...task,message:'Local waiting stopped. NotebookLM may still finish the accepted generation.'});return true;}
    if(task.state==='running'){const result=await run('poll',{...payload,taskId},controller.signal,connection.id);if(!['running','complete','failed'].includes(result.state))fail('Invalid generation state',502);task.state=result.state;await save(connection);}json(response,200,task);return true;
   }
   fail('Notebook route not found',404);
   });return true;
  }catch(error){json(response,error.statusCode||500,{error:error.statusCode?error.message:'Notebook request could not complete'});}
  finally{response.removeListener('close',abort);}return true;
 }
 handler.close=()=>{closed=true;for(const controller of active.values())controller.abort();};return handler;
}
