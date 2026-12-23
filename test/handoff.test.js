import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {createApp} from '../server.js';
import {approveOutline,startWorkflow} from '../core/workflow.js';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm,mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
const source=approveOutline(startWorkflow({brief:'How to read. Choose a book. Schedule time. Share the results.',targetLength:3},'swiss'));
test('portable agent project includes the actual export, images, decisions and standalone single-page editor',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'slides-agent-'));
 const app=createApp({database:':memory:',externalServices:false});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{app.close();await rm(dir,{recursive:true,force:true});});
 const res=await fetch('http://127.0.0.1:'+app.address().port+'/api/export/pptx?mode=handoff',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(source)});
 assert.equal(res.status,200);assert.equal(res.headers.get('Content-Type'),'application/zip');
 const zip=await JSZip.loadAsync(await res.arrayBuffer());
 assert.equal(zip.file(/^preview\/.*\.jpg$/).length,3);
 assert.ok(zip.file('presentation.pptx'));assert.ok(zip.file('SKILL.md'));
 assert.equal(JSON.parse(await zip.file('design.json').async('string')).theme.id,'swiss');
 for(const file of Object.values(zip.files)){
  if(file.dir)continue;
  const dest=path.join(dir,file.name);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,await file.async('nodebuffer'));
 }
 await writeFile(path.join(dir,'edit.json'),JSON.stringify({title:'A better reading routine'}));
 const run=id=>execFileSync(process.execPath,['resume.mjs',id,'edit.json','edited.json'],{cwd:dir,stdio:'pipe'});
 assert.throws(()=>run('missing'));
 run(source.slides[1].id);
 const updated=JSON.parse(await readFile(path.join(dir,'edited.json'),'utf8'));
 assert.equal(updated.slides[1].title,'A better reading routine');
 assert.deepEqual(updated.slides[0],source.slides[0]);assert.deepEqual(updated.slides[2],source.slides[2]);
 assert.throws(()=>run(source.slides[1].id));
});
test('PowerPoint verification sends actual rendered images and rechecks only the repaired slide',async t=>{
 const trace=[];
 const app=createApp({database:':memory:',generationFetch:async(_,init)=>{
  const [system,user]=JSON.parse(init.body).messages;
  const ctx=JSON.parse(user.content[0].text),image=user.content[1].image_url.url;
  const review=system.content.startsWith('Review the rendered');
  trace.push({page:ctx.page,review,image,issues:ctx.issues});
  const failed=ctx.page===2&&trace.length===2;
  const answer=review?{pass:!failed,scores:{content:4,style:failed?1:5,coherence:4},issues:failed?['Change the page to a comparison']:[]}:
   {slides:[{design:{...ctx.slides[0].design,composition:'comparison'}}]};
  return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});
 }});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>app.close());
 const res=await fetch('http://127.0.0.1:'+app.address().port+'/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stage:'proof',apiKey:'test-credential',prompt:'Validate all pages',deck:source})});
 const stream=await res.text();assert.equal(res.status,200,stream.slice(-250));
 const event=stream.split('\n\n').find(block=>block.startsWith('event: complete'));
 assert.ok(event,stream.slice(-250));
 const {deck}=JSON.parse(event.split('data: ')[1]);
 assert.deepEqual(trace.map(t=>t.page),[1,2,3,2,2]);
 assert.match(trace[0].image,/^data:image\/jpeg/);assert.equal(trace[3].image,trace[1].image);
 assert.notEqual(trace[4].image,trace[1].image);assert.match(trace[3].issues.at(-1).message,/comparison/);
 assert.deepEqual(deck.slides[0],source.slides[0]);assert.deepEqual(deck.slides[2],source.slides[2]);
 assert.ok(deck.workflow.reports.every(r=>r.passed));assert.equal(deck.workflow.stage,'design');
});
