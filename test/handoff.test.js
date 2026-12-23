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
