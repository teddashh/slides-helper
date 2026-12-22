import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,writeFile,readFile,stat,rm,readdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createNotebookHandler} from '../lib/notebooks.js';
const state={cookies:[{name:'SID',value:'test-secret-never-echo',domain:'.google.com',path:'/',secure:true,httpOnly:true,expires:-1}],origins:[]};
const fixture=`import json,sys,time\nr=json.load(sys.stdin);c=r['command']\nif c=='capabilities': out={'available':True,'version':'fixture'}\nelif c=='connect': out={'ok':True,'notebookCount':1}\nelif c=='notebooks': out={'notebooks':[{'id':'nb-1','title':'Evidence notebook','sources':1}]}\nelif c=='docs': out={'summary':'Verified overview','sources':[{'id':'source-1','title':'Results','ready':True}],'reports':[{'id':'report-1','title':'Report','ready':True}],'notes':[{'id':'note-1','title':'Note','ready':True}],'infographics':[{'id':'image-1','title':'Chart','ready':True}]}\nelif c=='generate': out={'taskId':'task-1','state':'running'}\nelif c=='poll': out={'taskId':r['taskId'],'state':'complete'}\nelif c=='ingest':\n if r.get('docs') and r['docs'][0]['id']=='slow': time.sleep(5)\n out={'sources':[{'title':'Selected evidence','text':'Revenue 18. Sites 30.'}]}\nelse: out={'error':'UPSTREAM'}\nprint(json.dumps(out))\n`;
async function setup(t,options={}){
 const dir=await mkdtemp(path.join(os.tmpdir(),'slides-notebooks-')),adapterPath=path.join(dir,'fixture.py');await writeFile(adapterPath,fixture);
 const handler=createNotebookHandler({directory:path.join(dir,'accounts'),adapterPath,...options});
 const server=http.createServer(async(req,res)=>{if(!await handler(req,res,new URL(req.url,'http://localhost'))){res.writeHead(404);res.end();}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
 const request=async(route='',method='GET',value=undefined)=>{const response=await fetch(`http://127.0.0.1:${port}/api/notebooks${route}`,{method,headers:{'Content-Type':'application/json'},...(value!==undefined?{body:JSON.stringify(value)}:{})});return {status:response.status,body:await response.json()};};
 t.after(async()=>{handler.close();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});});return {dir,handler,request};
}
test('real HTTP NotebookLM connections preserve private credentials and expose the complete document flow',async t=>{
 const f=await setup(t);assert.equal((await f.request()).body.available,true);
 const connected=await f.request('/connections','POST',{label:'My notebook',storageState:state});assert.equal(connected.status,201);const id=connected.body.connection.id;
 assert.ok(!JSON.stringify(connected).includes('test-secret'));assert.equal((await stat(path.join(f.dir,'accounts',id,'storage_state.json'))).mode&0o777,0o600);
 assert.equal((await stat(path.join(f.dir,'accounts',id))).mode&0o777,0o700);
 assert.equal((await f.request(`/connections/${id}/notebooks`)).body.notebooks[0].id,'nb-1');
 const docs=await f.request(`/connections/${id}/notebooks/nb-1/docs`);assert.equal(docs.body.infographics[0].id,'image-1');assert.equal(docs.body.notes[0].id,'note-1');
 const generated=await f.request(`/connections/${id}/notebooks/nb-1/generate`,'POST',{kind:'study_guide',language:'zh',prompt:'Keep evidence'});assert.equal(generated.status,202);assert.equal(generated.body.state,'running');
 assert.equal((await f.request(`/connections/${id}/notebooks/nb-1/tasks/task-1`)).body.state,'complete');
 const imported=await f.request(`/connections/${id}/notebooks/nb-1/ingest`,'POST',{docs:[{kind:'source',id:'source-1',title:'Results'}],includeSummary:true,priority:'must'});assert.equal(imported.status,200);assert.equal(imported.body.sources[0].priority,'must');assert.match(imported.body.sources[0].text,/18/);
 assert.equal((await f.request(`/connections/${id}`,'DELETE')).status,200);assert.equal((await f.request()).body.connections.length,0);assert.equal((await f.request(`/connections/${id}/notebooks`)).status,404);
});
test('notebook credentials and task state survive restart but stay isolated by account directory',async t=>{
 const f=await setup(t),connected=await f.request('/connections','POST',{label:'Private',storageState:state}),id=connected.body.connection.id;
 const meta=await readFile(path.join(f.dir,'accounts',id,'connection.json'),'utf8');assert.ok(!meta.includes('test-secret'));assert.deepEqual(JSON.parse(await readFile(path.join(f.dir,'accounts',id,'storage_state.json'),'utf8')).origins,[]);
 await f.request(`/connections/${id}/notebooks/nb-1/generate`,'POST',{kind:'report',language:'en'});
 const foreign=await setup(t);assert.equal((await foreign.request(`/connections/${id}/notebooks`)).status,404);
 f.handler.close();const restarted=await setup(t,{directory:path.join(f.dir,'accounts')});assert.equal((await restarted.request()).body.connections[0].tasks[0].state,'running');
 const cancelled=await restarted.request(`/connections/${id}/notebooks/nb-1/tasks/task-1`,'DELETE');assert.equal(cancelled.body.state,'cancelled');assert.match(cancelled.body.message,/may still finish/);
 const listed=await restarted.request();assert.equal(listed.body.connections[0].tasks[0].state,'cancelled');assert.ok(!JSON.stringify(listed).includes('test-secret'));
});
test('invalid sessions and selected materials are rejected without creating private records',async t=>{
 const f=await setup(t);assert.equal((await f.request('/connections','POST',{storageState:{cookies:[{...state.cookies[0],domain:'evil.invalid'}]}})).status,400);
 assert.deepEqual(await readdir(path.join(f.dir,'accounts')),[]);
 const id=(await f.request('/connections','POST',{storageState:state})).body.connection.id;
 assert.equal((await f.request(`/connections/${id}/notebooks/nb-1/ingest`,'POST',{docs:[{kind:'execute',id:'source-1'}]})).status,400);
 assert.equal((await f.request(`/connections/${id}/notebooks/nb-1/generate`,'POST',{kind:'report',language:'javascript'})).status,400);
 assert.equal((await f.request(`/connections/${id}/notebooks/nb-1/tasks/unknown`)).status,404);
});
test('CPU adapter timeout, cancellation and global concurrency never leave a request stuck',async t=>{
 const f=await setup(t,{timeoutMs:600}),id=(await f.request('/connections','POST',{storageState:state})).body.connection.id,route=`/connections/${id}/notebooks/nb-1/ingest`,value={docs:[{kind:'source',id:'slow'}]};
 const slow=f.request(route,'POST',value);await new Promise(resolve=>setTimeout(resolve,100));
 assert.equal((await f.request(`/connections/${id}/notebooks`)).status,429);assert.equal((await slow).status,504);
 assert.equal((await f.request(`/connections/${id}/notebooks`)).status,200);
 const cancelled=f.request(route,'POST',value);await new Promise(resolve=>setTimeout(resolve,100));f.handler.close();assert.equal((await cancelled).status,499);
});
test('subprocess output has a hard limit and errors cannot leak session secrets',async t=>{
 const f=await setup(t,{maxOutputBytes:800});await writeFile(path.join(f.dir,'fixture.py'),"import sys\nsys.stdout.write('test-secret-never-echo'*1000)\n");
 const response=await f.request('/connections','POST',{storageState:state});assert.equal(response.status,413);assert.ok(!JSON.stringify(response).includes('test-secret'));assert.deepEqual(await readdir(path.join(f.dir,'accounts')),[]);
});
test('real Python adapter imports selected source, report, note and PNG through a local fake client',async t=>{
 const f=await setup(t),packagePath=path.join(f.dir,'notebooklm');await import('node:fs/promises').then(fs=>fs.mkdir(packagePath));
 const fake=`from types import SimpleNamespace as O\nfrom pathlib import Path\nimport base64\nclass API:\n async def list(self,*args): return [O(id='source-1',title='Source',content='Note text',is_ready=True,sources_count=1)]\n async def get_summary(self,*args): return 'Notebook overview'\n async def list_reports(self,*args): return [O(id='report-1',title='Report',is_completed=True)]\n async def list_infographics(self,*args): return [O(id='image-1',title='Chart',is_completed=True)]\n async def get_fulltext(self,*args,**kwargs): return O(content='A'*20001)\n async def get(self,*args): return O(content='Note text')\n async def download_report(self,nb,dest,**kwargs): Path(dest).write_text('Report evidence 18')\n async def download_infographic(self,nb,dest,**kwargs): Path(dest).write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='))\n async def generate_report(self,*args,**kwargs): return O(task_id='task-report',status='pending')\n async def generate_study_guide(self,*args,**kwargs): return O(task_id='task-guide',status='pending')\n async def poll_status(self,*args): return O(status='completed')\nclass NotebookLMClient:\n @classmethod\n def from_storage(cls,path): return cls()\n async def __aenter__(self):\n  self.notebooks=self.sources=self.artifacts=self.notes=API()\n  return self\n async def __aexit__(self,*args): pass\n`;
 await writeFile(path.join(packagePath,'__init__.py'),fake);await writeFile(path.join(packagePath,'types.py'),"class ReportFormat:\n BRIEFING_DOC='briefing_doc'\n");
 await writeFile(path.join(f.dir,'fixture.py'),`import sys,runpy\nsys.path.insert(0,${JSON.stringify(f.dir)})\nrunpy.run_path(${JSON.stringify(path.resolve('lib/notebook-adapter.py'))},run_name='__main__')\n`);
 const connected=await f.request('/connections','POST',{storageState:state});assert.equal(connected.status,201);const id=connected.body.connection.id,base=`/connections/${id}/notebooks/nb-1`;
 const generated=await f.request(base+'/generate','POST',{kind:'study_guide',language:'zh'});assert.equal(generated.body.taskId,'task-guide');assert.equal((await f.request(base+'/tasks/task-guide')).body.state,'complete');
 const result=await f.request(base+'/ingest','POST',{docs:[{kind:'source',id:'source-1',title:'Source'},{kind:'report',id:'report-1',title:'Report'},{kind:'note',id:'note-1',title:'Note'},{kind:'infographic',id:'image-1',title:'Chart'}],priority:'must'});
 assert.equal(result.status,200);assert.equal(result.body.sources.length,6);assert.equal(result.body.sources.filter(item=>item.title==='Source').map(item=>item.text).join(''),'A'.repeat(20001));assert.match(result.body.sources.find(item=>item.title==='Chart').image,/^data:image\/png;base64,/);assert.ok(result.body.sources.every(item=>item.priority==='must'));
 await new Promise(resolve=>setTimeout(resolve,30));assert.deepEqual((await readdir(path.join(f.dir,'accounts',id))).sort(),['connection.json','storage_state.json']);
});
test('overlapping poll and cancel retain terminal task state and reap the interrupted child',async t=>{
 const f=await setup(t),id=(await f.request('/connections','POST',{storageState:state})).body.connection.id,base=`/connections/${id}/notebooks/nb-1`;
 await f.request(base+'/generate','POST',{kind:'report',language:'en'});
 const slow=fixture.replace("elif c=='poll': out=", "elif c=='poll':\n import os\n from pathlib import Path\n Path(r['storagePath']).with_name('child.pid').write_text(str(os.getpid()))\n time.sleep(5)\n out=");await writeFile(path.join(f.dir,'fixture.py'),slow);
 const polling=f.request(base+'/tasks/task-1');let pid=0;for(let i=0;i<100&&!pid;i++){try{pid=Number(await readFile(path.join(f.dir,'accounts',id,'child.pid'),'utf8'));}catch{await new Promise(resolve=>setTimeout(resolve,10));}}
 assert.ok(pid);assert.equal((await f.request(base+'/generate','POST',{kind:'study_guide',language:'en'})).status,429);
 const cancelled=await f.request(base+'/tasks/task-1','DELETE');assert.equal(cancelled.body.state,'cancelled');assert.equal((await polling).status,499);assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
 assert.equal((await f.request(base+'/tasks/task-1')).body.state,'cancelled');assert.equal(JSON.parse(await readFile(path.join(f.dir,'accounts',id,'connection.json'),'utf8')).tasks[0].state,'cancelled');
});
test('real createApp mounting keeps NotebookLM connections isolated across database owners',async t=>{
 const {createApp}=await import('../server.js'),f=await setup(t),apps=[];
 for(const owner of ['first','second']){const app=createApp({database:path.join(f.dir,owner+'.sqlite'),embedded:true,storageNamespace:owner,notebookOptions:{adapterPath:path.join(f.dir,'fixture.py')}});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));apps.push(app);}
 t.after(async()=>{for(const app of apps)await new Promise(resolve=>app.close(resolve));});
 const origin=app=>`http://127.0.0.1:${app.address().port}`;
 const connected=await fetch(origin(apps[0])+'/api/notebooks/connections',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({storageState:state})});assert.equal(connected.status,201);const id=(await connected.json()).connection.id;
 assert.equal((await fetch(origin(apps[1])+`/api/notebooks/connections/${id}/notebooks`)).status,404);
 const rejected=await fetch(origin(apps[0])+'/api/notebooks/connections',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://foreign.invalid'},body:JSON.stringify({storageState:state})});assert.equal(rejected.status,403);
});
test('all account handlers share the two-process admission limit',async t=>{
 const fixtures=await Promise.all([setup(t),setup(t),setup(t)]),ids=[];
 for(const f of fixtures)ids.push((await f.request('/connections','POST',{storageState:state})).body.connection.id);
 const pending=fixtures.slice(0,2).map((f,index)=>f.request(`/connections/${ids[index]}/notebooks/nb-1/ingest`,'POST',{docs:[{kind:'source',id:'slow'}]}));await new Promise(resolve=>setTimeout(resolve,150));
 assert.equal((await fixtures[2].request(`/connections/${ids[2]}/notebooks`)).status,429);
 const capacity=await fixtures[2].request();assert.equal(capacity.status,200);assert.equal(capacity.body.temporary,true);assert.match(capacity.body.message,/busy/i);
 fixtures[0].handler.close();fixtures[1].handler.close();for(const response of await Promise.all(pending))assert.equal(response.status,499);
 assert.equal((await fixtures[2].request(`/connections/${ids[2]}/notebooks`)).status,200);
 assert.equal((await fixtures[2].request()).body.available,true,'availability recovers without a stale negative cache');
});
