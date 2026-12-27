import {createNotebookHandler} from './lib/notebooks.js';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createVoiceClone} from './lib/voice-clone.js';
import {narrationCapabilities} from './lib/speech.js';
import http from 'node:http';
import {createRequire} from 'node:module';
import {readFile,stat,rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {visualImportAvailable} from './lib/visual-import.js';
import {GenerationService,compatibleURL} from './lib/generation.js';
import {DeckStore,StoreError} from './lib/store.js';

const root=path.dirname(fileURLToPath(import.meta.url));
// Match the three pinned browser builds shipped by scripts/build.mjs.
// Local and mounted pages can export audio without uploading it to the server.
const require=createRequire(import.meta.url);
const pptxAssets=new Map([
  ['jszip','dist/jszip.min.js'],['pptxgenjs','dist/pptxgen.min.js'],['fast-xml-parser','lib/fxparser.min.js']
].map(([pkg,source])=>['/powerpoint/'+path.basename(source),path.resolve(path.dirname(require.resolve(pkg)),'..',source)]));
const mime={'.mp3':'audio/mpeg','.wav':'audio/wav','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const pptxType='application/vnd.openxmlformats-officedocument.presentationml.presentation';
function json(response,status,value){response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});response.end(JSON.stringify(value));}
async function body(request,limit){
  const chunks=[];let bytes=0;
  for await(const chunk of request){bytes+=chunk.length;if(bytes>limit)throw new StoreError('Request body exceeds allowed size',413);chunks.push(chunk);}
  return Buffer.concat(chunks);
}
async function readJson(request,limit=20*1024*1024){
  if(!request.headers['content-type']?.startsWith('application/json'))throw new StoreError('Content-Type must be application/json',415);
  const raw=await body(request,limit);
  let value;
  try{value=JSON.parse(raw.toString('utf8'));}catch{throw new StoreError('Invalid JSON body',400);}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new StoreError('Expected a JSON object',400);
  return value;
}

export function createApp({database=path.join(root,'data/slides.sqlite'),publicDirectory=path.join(root,'public'),embedded=false,externalServices=true,allowFreeAI=false,allowDirectAI=!embedded&&externalServices,compatibleBase='',storageNamespace='',generationFetch=globalThis.fetch,notebookOptions={},zipvoiceDirectory=process.env.SLIDES_ZIPVOICE_DIR}={}){
  if(storageNamespace&&!/^[a-zA-Z0-9_-]{1,80}$/.test(storageNamespace))throw new Error('Invalid storage namespace');
  const base=compatibleURL(embedded?'':compatibleBase);
  const notebookDirectory=database===':memory:'?path.join(tmpdir(),'slides-notebooks-'+randomUUID()):path.resolve(database)+'.notebooks';
  const notebooks=createNotebookHandler({directory:notebookDirectory,...notebookOptions});
  const voiceClone=createVoiceClone(embedded?'':zipvoiceDirectory);
  const store=new DeckStore(database);const generation=new GenerationService({database:store.db,fetchImpl:generationFetch,compatibleBase:base,render:(deck,signal)=>convert('proof',deck,signal)});const workers=new Set();const cancellations=new Set();
  async function convert(operation,value,signal=undefined){
    if(workers.size>=2)throw new StoreError('Two conversions are already running. Try again shortly.',429);
    return new Promise((resolve,reject)=>{
      const worker=new Worker(new URL('./lib/pptx-worker.js',import.meta.url),{workerData:{operation,value},resourceLimits:{maxOldGenerationSizeMb:192}});workers.add(worker);
      let settled=false,exited=false,cleanupTimer,outcome;const children=new Set();const directories=new Set();
      const killChild=pid=>{try{process.kill(process.platform==='win32'?pid:-pid,'SIGKILL');}catch{/* The process may already have exited. */}};
      const finish=(error,result)=>{
        if(settled)return;settled=true;outcome={error,result};clearTimeout(timer);signal?.removeEventListener('abort',abort);
        if(error)for(const pid of children)killChild(pid);
        // Keep the owning worker alive until its ChildProcess close handlers reap
        // converters and its finally blocks remove input files. Immediate thread
        // termination leaves killed converters as zombies in the server process.
        if(!exited){cleanupTimer=setTimeout(()=>{for(const pid of children)killChild(pid);void worker.terminate();},1000);cleanupTimer.unref();}
      };
      const abort=()=>finish(new StoreError('Conversion cancelled',499));
      const cancel=()=>finish(new StoreError('Conversion cancelled during shutdown',503));cancellations.add(cancel);
      const timer=setTimeout(()=>finish(new StoreError('Conversion timed out',504)),['proof','handoff','visual','editable'].includes(operation)?120000:30000);timer.unref();
      worker.on('message',message=>{if(message.temporaryDirectory){directories.add(message.temporaryDirectory);return;}if(message.temporaryDirectoryRemoved){directories.delete(message.temporaryDirectoryRemoved);return;}if(message.childStarted){children.add(message.childStarted);if(settled)killChild(message.childStarted);return;}if(message.childEnded){children.delete(message.childEnded);return;}message.error?finish(new StoreError(message.error,message.statusCode)):finish(null,message.result);});
      worker.once('error',()=>finish(new StoreError('Conversion could not complete',422)));
      worker.once('exit',async()=>{
        exited=true;finish(new StoreError('Conversion stopped unexpectedly',422));clearTimeout(cleanupTimer);
        for(const pid of children)killChild(pid);
        await Promise.allSettled([...directories].map(directory=>rm(directory,{recursive:true,force:true})));
        cancellations.delete(cancel);workers.delete(worker);outcome.error?reject(outcome.error):resolve(outcome.result);
      });
      signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
    });
  }
  const handleRequest=async(request,response)=>{
    response.setHeader('X-Content-Type-Options','nosniff');
    response.setHeader('Referrer-Policy','no-referrer');
    response.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
    try{
      const address=server.address();
      const port=address&&typeof address==='object'?address.port:undefined;
      const hosts=new Set([`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`]);
      if(!embedded&&!hosts.has(request.headers.host))throw new StoreError('This service accepts localhost requests only',403);
      if(request.headers.origin&&request.headers.origin!==`${embedded&&request.protocol==='https'?'https':'http'}://${request.headers.host}`)throw new StoreError('Cross-origin requests are not allowed',403);
      if(request.headers['sec-fetch-site']==='cross-site')throw new StoreError('Cross-site requests are not allowed',403);
      const method=request.method;
      let url;
      try{url=new URL(request.url,`http://${request.headers.host}`);}catch{throw new StoreError('Invalid request URL',400);}
      const loopback=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(request.socket?.remoteAddress);
      const local=loopback&&/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/.test(request.headers.host);
      const direct=allowDirectAI===true&&(local||(embedded&&request.protocol==='https'));
      if(externalServices!==true && (/^\/api\/notebooks(?:\/|$)/.test(url.pathname) ||
          (!direct && allowFreeAI!==true && /^\/api\/(?:generate|generation)(?:\/|$)/.test(url.pathname)))){
        throw new StoreError('External services are disabled by the administrator.',403);
      }
      if(await notebooks(request,response,url))return;
      if(url.pathname==='/api/health'&&method==='GET')return json(response,200,{ok:true,storage:'sqlite',gpu:false,visualImport:await visualImportAvailable()});
      if(url.pathname==='/api/narration'&&method==='GET')return json(response,200,await narrationCapabilities());
      if(url.pathname==='/api/voice-clone'){
        const available=loopback&&voiceClone.available();
        if(method==='GET')return json(response,200,{available});
        if(!available)throw new StoreError('Voice conditioning is disabled on this host.',403);
        if(method!=='POST')throw new StoreError('Method not allowed',405);
        const payload=await readJson(request,700000);
        const controller=new AbortController(),cancel=()=>controller.abort();
        response.once('close',cancel);
        if(response.destroyed)cancel();
        try{
          const wav=await voiceClone.run(payload,controller.signal);
          response.writeHead(200,{'Content-Type':'audio/wav','Cache-Control':'no-store','Content-Length':wav.length});
          response.end(wav);
        }finally{response.off('close',cancel);}
        return;
      }
      const conversionRoutes={'/api/narration':'narration','/api/material':'material','/api/export/pptx':url.searchParams.get('mode')==='handoff'?'handoff':url.searchParams.get('mode')==='proof'?'proof':'export','/api/import/pptx':url.searchParams.get('mode')==='editable'?'editable':url.searchParams.get('mode')==='visual'?'visual':'import'};
      if(method==='POST'&&Object.hasOwn(conversionRoutes,url.pathname)){
        const operation=conversionRoutes[url.pathname];
        const value=['narration','export','handoff','proof'].includes(operation)?await readJson(request):operation==='material'?{name:url.searchParams.get('name'),bytes:await body(request,20*1024*1024)}:await body(request,20*1024*1024);
        const controller=new AbortController(),cancel=()=>controller.abort();response.once('close',cancel);if(response.destroyed)controller.abort();
        try{
          const result=await convert(operation,value,controller.signal);
          if(operation==='handoff'){
            response.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="slides-project.zip"','Cache-Control':'no-store'});response.end(Buffer.from(result));
          }else if(operation==='narration'||operation==='export'){
            response.writeHead(200,{'Content-Type':operation==='narration'?'audio/wav':pptxType,'Content-Disposition':operation==='narration'?'attachment; filename="narration.wav"':'attachment; filename="presentation.pptx"','Cache-Control':'no-store'});response.end(Buffer.from(result));
          }else json(response,200,result);
        }finally{response.removeListener('close',cancel);}return;
      }
      if(url.pathname==='/api/generation/status'&&method==='GET')return json(response,200,generation.status());
      if(url.pathname==='/api/generation/voice'&&method==='POST'){
        if(!direct)throw new StoreError('Direct speech is disabled on this host',403);
        const input=await readJson(request,8192),controller=new AbortController();
        const cancel=()=>controller.abort();
        response.once('close',cancel);
        try{
          if(response.destroyed)return;
          const wav=await generation.speech(input,controller.signal,direct);
          response.writeHead(200,{'Content-Type':'audio/wav','Cache-Control':'no-store','Content-Length':wav.length});
          response.end(wav);
        }finally{response.off('close',cancel);}
        return;
      }
      if(url.pathname==='/api/generation/check'&&method==='POST'){
        if(!direct)throw new StoreError('Direct model checks are disabled on this host',403);
        const input=await readJson(request,4096),controller=new AbortController();
        const cancel=()=>controller.abort();
        response.once('close',cancel);if(response.destroyed)cancel();
        try{return json(response,200,await generation.check(input,controller.signal,direct));}
        finally{response.removeListener('close',cancel);}
      }
      if(url.pathname==='/api/generate'&&method==='POST'){
        const task=generation.begin(await readJson(request),direct);
        const cancel=()=>task.cancel();response.once('close',cancel);if(response.destroyed)task.cancel();
        response.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'});response.flushHeaders();
        const event=(name,value)=>{if(!response.destroyed)response.write(`event: ${name}\ndata: ${JSON.stringify(value)}\n\n`);};
        const heartbeat=setInterval(()=>{if(!response.destroyed)response.write(': waiting\n\n');},15000);heartbeat.unref();
        try{const deck=await task.run(status=>event('status',status));event('complete',{deck,quota:generation.status()});}
        catch(error){event('error',{error:error.message,status:error.statusCode||502,quota:generation.status()});}
        finally{clearInterval(heartbeat);response.removeListener('close',cancel);response.end();}
        return;
      }
      if(url.pathname==='/api/decks'){
        if(method==='GET')return json(response,200,{decks:store.list()});
        if(method==='POST')return json(response,201,store.create(await readJson(request)));
      }
      const match=/^\/api\/decks\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,79})(?:\/(history|restore))?$/.exec(url.pathname);
      if(match){
        const [,id,action]=match;
        if(action==='history'&&method==='GET')return json(response,200,{history:store.history(id)});
        if(action==='restore'&&method==='POST')return json(response,200,store.restore(id,await readJson(request)));
        if(!action&&method==='GET')return json(response,200,store.get(id));
        if(!action&&method==='PUT')return json(response,200,store.update(id,await readJson(request)));
        if(!action&&method==='DELETE'){store.delete(id,Number(url.searchParams.get('revision')));response.writeHead(204);return response.end();}
      }
      if(url.pathname.startsWith('/api/'))throw new StoreError('API route not found',404);
      if(method!=='GET'&&method!=='HEAD')throw new StoreError('Method not allowed',405);
      if(pptxAssets.has(url.pathname)){
        const data=await readFile(pptxAssets.get(url.pathname));
        response.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Content-Length':data.length,'Cache-Control':'no-cache'});
        response.end(method==='HEAD'?undefined:data);return;
      }
      let pathname;
      try{pathname=decodeURIComponent(url.pathname);}catch{throw new StoreError('Invalid path encoding',400);}
      if(pathname.includes('\0'))throw new StoreError('Invalid path',400);
      let directory=publicDirectory,relative=pathname==='/'?'index.html':pathname.slice(1);
      if(pathname.startsWith('/core/')){directory=path.join(root,'core');relative=pathname.slice(6);}
      if(pathname.startsWith('/templates/')){directory=path.join(root,'templates');relative=pathname.slice(11);}
      const target=path.resolve(directory,relative);
      if(!target.startsWith(path.resolve(directory)+path.sep))throw new StoreError('File not found',404);
      if(!mime[path.extname(target)])throw new StoreError('File not found',404);
      const info=await stat(target);if(!info.isFile())throw new StoreError('File not found',404);
      let content=await readFile(target);
      if(path.extname(target)==='.html'){
        const namespace=storageNamespace?`<meta name="storage-namespace" content="${storageNamespace}">`:'';
        const providers=direct?'<meta name="direct-ai" content="enabled">'+
          (base?'<meta name="compatible-base" content="'+base+'">':''):'';
        const policy=externalServices===true?'':'<meta name="external-services" content="disabled">'+
          (allowFreeAI===true?'<meta name="free-ai" content="enabled">':'');
        content=Buffer.from(content.toString('utf8').replace('</head>',namespace+policy+providers+'</head>'));
      }
      response.writeHead(200,{'Content-Type':mime[path.extname(target)],'Content-Length':content.length,'Cache-Control':'no-cache'});
      response.end(method==='HEAD'?undefined:content);
    }catch(error){
      if(response.destroyed)return;
      const status=error.statusCode||(['ENOENT','ENOTDIR'].includes(error.code)?404:500);
      if(status>=500)console.error('Request failed:',error.message);
      if(!response.headersSent)json(response,status,{error:status>=500?'The request could not complete. Please retry.':error.message});else response.end();
    }
  };
  let closed=false;
  const closeStore=()=>{if(closed)return;closed=true;voiceClone.cancel();notebooks.close();if(database===':memory:'&&!('directory' in notebookOptions))void rm(notebookDirectory,{recursive:true,force:true});generation.close();for(const cancel of cancellations)cancel();store.close();};
  const server=Object.assign(http.createServer(handleRequest),{handleRequest,closeStore});
  server.requestTimeout=30000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
  server.on('close',server.closeStore);
  return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||4173);
  if(!Number.isSafeInteger(port)||port<1||port>65535)throw new Error('PORT must be between 1 and 65535');
  const server=createApp({compatibleBase:process.env.SLIDES_OPENAI_BASE_URL,database:process.env.SLIDES_DATABASE||path.join(root,'data/slides.sqlite')});
  server.listen(port,'127.0.0.1',()=>console.log(`簡報小幫手 http://127.0.0.1:${port}`));
  // Stop admission, then let pending writes drain before interrupting long
  // conversions. The 'close' handler still owns worker cleanup and SQLite.
  function shutdown(){
    server.close();
    setTimeout(()=>server.closeAllConnections(),1000).unref();
  }
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,shutdown);
}
