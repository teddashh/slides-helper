import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {access,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {createDeck} from '../core/deck.js';
import {createApp} from '../server.js';

function send(url,method,data){
  return fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
}

test('malformed URL and null request bodies are client errors without affecting stored revisions',async t=>{
  const app=createApp({database:':memory:'});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const origin='http://127.0.0.1:'+app.address().port;
  const deck=await (await send(origin+'/api/decks','POST',createDeck('Kept'))).json();
  const key='/api/decks/'+deck.id;
  for(const path of ['/%ZZ','/%00.html','/%ff']){
    const result=await fetch(origin+path);
    assert.equal(result.status,400,path);
    assert.equal(typeof (await result.json()).error,'string');
  }
  for(const [method,path] of [['POST','/api/decks'],['PUT',key],['POST',key+'/restore'],['POST','/api/notebooks/connections']]){
    const response=await send(origin+path,method,null);
    assert.equal(response.status,400,path);
    assert.equal(typeof (await response.json()).error,'string');
  }
  assert.deepEqual(await (await fetch(origin+key)).json(),deck);
});

test('CLI serializes competing edits, survives a forced restart and cancels a pending proof during shutdown',async t=>{
  const root=await mkdtemp(join(tmpdir(),'slides-restart-'));
  const converter=join(root,'convert'),record=join(root,'child.json');
  await writeFile(converter,`#!/usr/bin/env node
if(!process.argv.includes('--version')&&!process.argv.includes('-v')){
  require('node:fs').writeFileSync(${JSON.stringify(record)},JSON.stringify({pid:process.pid,file:process.argv.at(-1)}));
  setTimeout(()=>process.exit(1),15000);
}
`,{mode:0o700});
  let app,exited,child;
  t.after(async()=>{
    if(app&&app.exitCode===null&&app.signalCode===null){app.kill('SIGKILL');await exited;}
    if(child)try{process.kill(child.pid,'SIGKILL');}catch{/* Already reaped. */}
    await rm(root,{recursive:true,force:true});
  });
  async function start(){
    const probe=createServer();
    probe.listen(0,'127.0.0.1');await once(probe,'listening');
    const port=probe.address().port;
    await new Promise(resolve=>probe.close(resolve));
    app=spawn(process.execPath,['server.js'],{stdio:['ignore','pipe','pipe'],env:{...process.env,
      PORT:String(port),TMPDIR:root,SLIDES_DATABASE:join(root,'test.sqlite'),
      SLIDES_LIBREOFFICE:converter,SLIDES_PDFTOPPM:converter}});
    exited=once(app,'exit');
    const ready=await Promise.race([once(app.stdout,'data').then(()=>true),exited.then(()=>false)]);
    assert.ok(ready,'CLI must start');
    return 'http://127.0.0.1:'+port+'/api/';
  }
  let base=await start();
  const deck=createDeck('Before restart');
  async function compete(url,method,input,success){
    const responses=await Promise.all([0,1,2].map(i=>send(url,method,{...input,title:'Edit '+i})));
    assert.deepEqual(responses.map(r=>r.status).sort(),[success,409,409]);
    const values=await Promise.all(responses.map(r=>r.json()));
    return values[responses.findIndex(r=>r.status===success)];
  }
  const created=await compete(base+'decks','POST',deck,201);
  const latest=await compete(base+'decks/'+deck.id,'PUT',created,200);
  app.kill('SIGKILL');await exited;
  base=await start();
  assert.deepEqual(await (await fetch(base+'decks/'+deck.id)).json(),latest);
  const {history}=await (await fetch(base+'decks/'+deck.id+'/history')).json();
  assert.deepEqual(history.map(row=>row.revision),[2,1]);
  const pending=send(base+'export/pptx?mode=proof','POST',latest).then(r=>r.status).catch(()=>0);
  for(let i=0;i<400&&!child;i++){
    try{child=JSON.parse(await readFile(record,'utf8'));}catch{await pause(50);}
  }
  assert.ok(child,'PowerPoint export reached the converter');
  app.kill('SIGTERM');
  const controller=new AbortController();
  const result=await Promise.race([exited,pause(5000,null,{signal:controller.signal})]);
  controller.abort();
  assert.deepEqual(result,[0,null]);
  assert.ok([0,503].includes(await pending));
  assert.throws(()=>process.kill(child.pid,0),{code:'ESRCH'});
  await assert.rejects(access(child.file),{code:'ENOENT'});
  child=null;
});
