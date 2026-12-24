import assert from 'node:assert/strict';
import test from 'node:test';
import {validateDeck} from '../core/deck.js';
import {approveOutline,deliveryReports,finalizeWorkflow,replaceWorkflowSlides,reviewDeck,signOffPowerPoint,startWorkflow,updateSpeaker} from '../core/workflow.js';

const reason='I checked the exported heading at full size.';
function fixture(pages=[1]){
 const deck=approveOutline(startWorkflow({brief:'Review. Buy a book. Set aside time. Read every day.',targetLength:3}));
 for(const i of pages){
  const report=deck.workflow.reports[i];
  report.passed=false;
  report.issues.push({code:'powerpoint-review',severity:'error',message:'Check title clipping'});
 }
 return deck;
}
const sign=(deck,i=1)=>signOffPowerPoint(deck,i,JSON.stringify(deck),reason);

test('a manual proof accepts only the selected failed page, preserves the finding and still requires finalization',()=>{
 const deck=fixture([0,1]);
 const next=validateDeck(JSON.parse(JSON.stringify(sign(deck))));
 assert.deepEqual(next.slides,deck.slides);
 assert.equal(next.workflow.stage,'design');
 assert.equal(next.workflow.reports[0].passed,false);
 assert.equal(next.workflow.reports[1].passed,true);
 assert.equal(next.workflow.reports[1].issues[0].message,'Check title clipping');
 assert.equal(next.workflow.log.at(-1).stage,'manual-proof');
 assert.ok(next.workflow.log.at(-1).message.includes(reason));
 assert.equal(deck.workflow.reports[1].passed,false);
 assert.throws(()=>finalizeWorkflow(next),/blocking/);
 const ready=finalizeWorkflow(sign(next,0));
 assert.equal(ready.workflow.stage,'ready');
 assert.throws(()=>sign(ready),/design/);
});

test('only a current draft, failed PPTX page and non-blank reason qualify',()=>{
 const deck=fixture(),source=JSON.stringify(deck);
 assert.throws(()=>sign(deck,0),/failed/);
 assert.throws(()=>sign(deck,4),/failed/);
 assert.throws(()=>signOffPowerPoint(deck,1,source,'   '),/reason/);
 assert.throws(()=>signOffPowerPoint(deck,1,source,'x'.repeat(501)),/reason/);
 const changed=structuredClone(deck);changed.slides[1].title='Newer';
 assert.throws(()=>signOffPowerPoint(changed,1,source,reason),/changed/);
 assert.throws(()=>sign(sign(deck)),/failed/);
});

test('all visual context changes reopen the native failure, including edits made outside slide mutation helpers',()=>{
 const approved=sign(fixture());
 for(const mutate of [
  d=>{d.theme='swiss';},d=>{d.title='Revised';},
  d=>{d.slides[1].title='Updated';},d=>{d.slides[1].design.items[0].label='Replaced';},
  d=>{d.slides[1].design.image='data:image/jpeg;base64,YWJj';},
  d=>d.slides.reverse(),d=>d.slides.pop(),
 ]){
  const draft=structuredClone(approved);mutate(draft);
  const report=deliveryReports(draft).find(r=>r.slideId===approved.slides[1].id);
  assert.equal(report.passed,false);
  assert.equal(report.issues.find(i=>i.code==='powerpoint-review').severity,'error');
  assert.throws(()=>finalizeWorkflow(draft),/blocking/);
 }
 const changed=structuredClone(approved.slides);changed[1].body='Revised';
 assert.throws(()=>finalizeWorkflow(replaceWorkflowSlides(approved,changed)),/blocking/);
 const notes=structuredClone(approved.slides);notes[1].notes='Revised script';
 const ready=finalizeWorkflow(replaceWorkflowSlides(approved,notes));
 assert.equal(reviewDeck(updateSpeaker(ready,1,{notes:'Private script',duration:90})).workflow.reports[1].passed,true);
});

test('manual approval cannot waive objective design, missing material or separate screenshot blockers',()=>{
 const deck=fixture();
 deck.workflow.input.sources.push({id:'missing',title:'Required',priority:'must',text:'Information not included in any slide.'});
 deck.slides[1].title='';
 deck.workflow.reports[1].issues.push({code:'visual-review',severity:'error',message:'Separate screenshot failure'});
 const next=sign(deck);
 assert.ok(next.workflow.reports[0].issues.some(i=>i.code==='missing-source'&&i.severity==='error'));
 assert.ok(next.workflow.reports[1].issues.some(i=>i.code==='missing-title'&&i.severity==='error'));
 assert.ok(next.workflow.reports[1].issues.some(i=>i.code==='visual-review'&&i.severity==='error'));
 assert.throws(()=>finalizeWorkflow(next),/blocking/);
});
