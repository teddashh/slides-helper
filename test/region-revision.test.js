import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {adoptWorkflow,finalizeWorkflow} from '../core/workflow.js';
import {createDeck} from '../core/deck.js';
import {compareRevision,acceptRevision} from '../core/revision.js';
import {exportPptx} from '../lib/pptx.js';
import JSZip from 'jszip';
const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';

test('offline editor changes a title and one native cell for comparison without unlocking the background',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'region-edit-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const source=createDeck('Reading survey'),slide=source.slides[0];
 slide.image=pixel;
 slide.regions=['Reading survey','Visits','250'].map((text,i)=>({
  role:i===0?'title':'cell',text,original:text,x:40,y:80*i,w:420,h:48,
  size:24,font:'Arial',color:'#112233',bold:false,align:'left'
 }));
 slide.body='Visits\n250';
 slide.lockedRegions=3;
 const project=finalizeWorkflow(adoptWorkflow(source));
 await writeFile(join(dir,'project.json'),JSON.stringify(project));
 const patch=async data=>writeFile(join(dir,'edit.json'),JSON.stringify(data));
 const run=()=>execFileSync(process.execPath,['scripts/resume.mjs',slide.id,join(dir,'edit.json'),join(dir,'revised.json'),join(dir,'project.json')],{stdio:'pipe'});
 for(const invalid of [{body:'Disjoint metadata'},{regions:[{index:1,text:'Revised',x:42}]},{regions:[{index:3,text:'Missing'}]}]){
  await patch(invalid);
  assert.throws(run);
 }
 await patch({title:'Library visits',regions:[{index:2,text:'300'}],notes:'A revised count.'});
 run();
 const revision=JSON.parse(await readFile(join(dir,'revised.json'),'utf8'));
 assert.equal(revision.workflow.stage,'design');
 const [change]=compareRevision(project,revision);
 assert.equal(change.locked,false);
 assert.equal(change.conflict,false);
 const merged=acceptRevision(project,revision,[slide.id]);
 assert.equal(merged.slides[0].body,'Visits\n300');
 assert.equal(merged.slides[0].title,'Library visits');
 assert.equal(merged.slides[0].regions[2].original,'250');
 assert.equal(merged.slides[0].image,pixel);
 assert.equal(merged.slides[0].lockedRegions,3);
 assert.equal(merged.slides[0].notes,'A revised count.');
 const pptx=await JSZip.loadAsync(await exportPptx(merged));
 const xml=await pptx.file('ppt/slides/slide1.xml').async('string');
 assert.match(xml,/<a:t>300<\/a:t>/);
 assert.match(xml,/<a:t>Library visits<\/a:t>/);
 revision.slides[0].regions[2].x=110;
 assert.equal(compareRevision(project,revision)[0].locked,true);
});
