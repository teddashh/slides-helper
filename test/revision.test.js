import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import {approveOutline,startWorkflow,applyAIDesign,finalizeWorkflow,restoreSlideVersion} from '../core/workflow.js';
import {compareRevision,acceptRevision} from '../core/revision.js';
import {readRevision} from '../core/read-revision.js';

function sample(){
 const draft=approveOutline(startWorkflow({brief:'Design a library. Return books locally. Test and decide.',targetLength:3}));
 const current=finalizeWorkflow(draft);
 const proposal=applyAIDesign(applyAIDesign(draft,{title:'Shorter title'},0),{notes:'Discuss cautions.',title:'Check queues'},1);
 return {current,proposal};
}
test('accept only chosen slides in local order, preserve local authority and support restore',()=>{
 const {current,proposal}=sample();
 current.workflow.outline[1].pinned=true;
 proposal.slides.reverse();
 proposal.slides[1].duration=173;
 proposal.title='Do not take this title';
 proposal.workflow.log.push({stage:'malicious',message:'Forged history',at:'2026'});
 const original=structuredClone(current);
 const order=current.slides.map(s=>s.id);
 const changes=compareRevision(current,proposal);
 assert.deepEqual(changes.map(c=>c.index),[0,1]);
 assert.ok(changes.every(c=>!c.conflict&&!c.locked));
 assert.deepEqual(changes[1].fields,['title','notes']);
 const result=acceptRevision(current,proposal,[order[1]]);
 assert.deepEqual(current,original);
 assert.equal(result.workflow.stage,'design');
 assert.equal(result.title,current.title);
 assert.equal(result.id,current.id);
 assert.equal(result.workflow.outline[1].title,'Check queues');
 assert.equal(result.workflow.outline[1].pinned,true);
 assert.equal(result.slides[1].title,'Check queues');
 assert.equal(result.slides[1].duration,current.slides[1].duration);
 assert.equal(result.slides[1].notes,'Discuss cautions.');
 assert.deepEqual(result.slides[0],current.slides[0]);
 assert.deepEqual(result.slides[2],current.slides[2]);
 assert.deepEqual(result.workflow.versions[order[0]],current.workflow.versions[order[0]]);
 assert.ok(!result.workflow.log.some(l=>l.stage==='malicious'));
 const snapshot=result.workflow.versions[order[1]].at(-1);
 assert.deepEqual(restoreSlideVersion(result,1,snapshot.id).slides,current.slides);
 assert.deepEqual(compareRevision(result,proposal).map(c=>c.index),[0]);
});
test('reject other projects, reject locked changes and require explicit page conflict resolution',()=>{
 const {current,proposal}=sample(),page=current.slides[1];
 assert.throws(()=>compareRevision(current,{...proposal,id:'different'}),/project/);
 assert.throws(()=>acceptRevision(current,proposal,[current.slides[2].id]),/changed/);
 assert.throws(()=>acceptRevision(current,proposal,[]),/changed/);
 current.workflow.outline[1].pinned=true;
 const layout=proposal.slides[1].design.composition;
 proposal.slides[1].design.composition=layout==='table'?'editorial':'table';
 assert.equal(compareRevision(current,proposal)[1].locked,true);
 assert.throws(()=>acceptRevision(current,proposal,[page.id],[page.id]),/locked/);
 proposal.slides[1].design.composition=layout;
 page.title='New local idea';
 assert.equal(compareRevision(current,proposal)[1].conflict,true);
 assert.throws(()=>acceptRevision(current,proposal,[page.id]),/conflict/);
 current.workflow.reports[1].issues=[{code:'powerpoint-review',message:'Overflow',severity:'error'}];
 const merged=acceptRevision(current,proposal,[page.id],[page.id]);
 assert.equal(merged.workflow.versions[page.id].at(-1).slide.title,'New local idea');
 assert.ok(!merged.workflow.reports[1].passed);
 assert.throws(()=>finalizeWorkflow(merged),/blocking/);
});
test('read only project.json from an agent archive, or a local JSON revision',async()=>{
 const {proposal}=sample();
 const text=JSON.stringify(proposal);
 const zip=new JSZip();
 zip.file('resume.mjs','throw new Error("Never execute")');
 zip.file('project.json',text);
 for(const compression of ['DEFLATE','STORE']){
  const data=await zip.generateAsync({type:'uint8array',compression});
  const file=new File([data],'handoff.zip');
  assert.deepEqual(await readRevision(file),proposal);
  const damaged=new Uint8Array(data);
  damaged[damaged.findIndex((v,i)=>i>2&&v===0x50&&damaged[i+1]===0x4b&&damaged[i+2]===3)+14]^=1;
  await assert.rejects(readRevision(new File([damaged],'invalid.zip')));
 }
 assert.deepEqual(await readRevision(new File([text],'revised.json')),proposal);
 await assert.rejects(readRevision(new File(['garbage'],'unsafe.zip')));
 await assert.rejects(readRevision(new File([text],'notes.txt')));
 const bomb=new JSZip();
 bomb.file('project.json',' '.repeat(21*1024*1024)+text);
 const packed=await bomb.generateAsync({type:'uint8array',compression:'DEFLATE'});
 await assert.rejects(readRevision(new File([packed],'bomb.zip')),/20 MiB/);
});
