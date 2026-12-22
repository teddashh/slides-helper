import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../server.js';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('repeated abandoned PDF imports reap children, remove temporary input and release worker slots',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'slides-cancel-test-')),binary=path.join(dir,'pdftotext'),report=path.join(dir,'child.json');
 const previous=process.env.SLIDES_PDFTOTEXT;let child;
 await writeFile(binary,`#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(report)},JSON.stringify({pid:process.pid,input:process.argv.at(-2)}));setInterval(()=>{},1000);\n`,{mode:0o700});
 process.env.SLIDES_PDFTOTEXT=binary;
 const app=createApp({database:':memory:'});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{if(previous===undefined)delete process.env.SLIDES_PDFTOTEXT;else process.env.SLIDES_PDFTOTEXT=previous;app.closeAllConnections();await new Promise(resolve=>app.close(resolve));if(child)try{process.kill(child.pid,'SIGKILL');}catch{/* Already stopped. */}await rm(dir,{recursive:true,force:true});});
 const origin=`http://127.0.0.1:${app.address().port}`;
 for(let attempt=0;attempt<3;attempt++){
  child=undefined;await rm(report,{force:true});const controller=new AbortController();
  const request=fetch(origin+'/api/material?name=slow.pdf',{method:'POST',body:'%PDF-1.4 slow fixture',signal:controller.signal}).catch(error=>error);
  for(let i=0;i<100&&!child;i++){try{child=JSON.parse(await readFile(report,'utf8'));}catch{await pause(50);}}
  assert.ok(child,'PDF extractor actually started');controller.abort();await request;
  const alive=()=>{try{process.kill(child.pid,0);return true;}catch{return false;}};
  const inputExists=async()=>{try{await access(child.input);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}};
  // Reaping precedes the worker's finally-block cleanup. Both must finish
  // within the same original two-second deadline; neither is optional.
  for(let i=0;i<40&&(alive()||await inputExists());i++)await pause(50);
  assert.equal(alive(),false,'disconnected request must not retain a converter child');
  await assert.rejects(access(child.input),{code:'ENOENT'});
 }
 const response=await fetch(origin+'/api/material?name=next.txt',{method:'POST',body:'The next request can proceed.'});assert.equal(response.status,200);
});
