import test from 'node:test';
import assert from 'node:assert/strict';
import {startWorkflow,approveOutline,chooseDirection} from '../core/workflow.js';
import {planReferences} from '../core/direction.js';
import {prepareWorkflowRequest} from '../lib/workflow-generation.js';
import {validateDeck} from '../core/deck.js';
const draft=startWorkflow({brief:'A better library. Read. Learn. Connect. Access. Discover. Share. Follow up. Keep reading.',targetLength:5});
test('direction uses editorial rhythm, protects pinned slides, and survives save and AI continuation',()=>{
 const source=structuredClone(draft);
 source.workflow.outline[2].pinned=true;source.workflow.outline[2].layout='comparison';
 const a=chooseDirection(source,'story','botanical'),b=chooseDirection(source,'diagram','swiss');
 assert.equal(b.workflow.outline[2].layout,'comparison');
 assert.equal(b.workflow.outline[0].layout,'cover');
 assert.notDeepEqual(a.workflow.outline.map(p=>p.layout),b.workflow.outline.map(p=>p.layout));
 assert.equal(source.theme,'editorial');
 const deck=approveOutline(validateDeck(JSON.parse(JSON.stringify(b))));
 assert.equal(deck.workflow.direction,'diagram');
 const context=JSON.parse(prepareWorkflowRequest({stage:'redesign',deck,slideIndex:1,prompt:'Continue'}).content);
 assert.equal(context.direction,'diagram');assert.equal(context.references.length,5);
 assert.equal(context.references[0].pace,'anchor');
 assert.ok(context.references[1].candidates.length>=2);
 assert.throws(()=>chooseDirection(source,'invalid','swiss'));
});
test('match evidence to geometry and avoid repeated dense layouts without discarding content',()=>{
 const plans=draft.workflow.outline.slice(1).map(p=>({...p,keyPoints:['Read','Listen','Discuss'],layout:'editorial'}));
 const refs=planReferences(plans,'diagram');
 assert.notEqual(refs[0].layout,refs[1].layout);
 assert.equal(planReferences([{...plans[0],keyPoints:['A: 12%','B: 54%']}],'evidence')[0].layout,'bar-chart');
 assert.equal(planReferences([{...plans[0],visual:'image',imageSourceId:'photo'}])[0].layout,'image');
});
import {applyAIDesign,redesignSlide} from '../core/workflow.js';
test('offline agent changes reach the visible components and the next outline, and local changes leave neighbors alone',()=>{
 const original=approveOutline(draft);original.slides[0].notes='';
 const next=applyAIDesign(original,{title:'A fresh headline',body:'New text'},1);
 assert.equal(next.workflow.outline[1].title,next.slides[1].title);
 assert.equal(next.slides[1].design.items[0].label,'New text');
 assert.deepEqual(next.workflow.outline[1].keyPoints,['New text']);
 const changed=redesignSlide(original,1,{comment:'Retain the illustration',composition:'comparison'});
 assert.deepEqual(changed.slides[0],original.slides[0]);
 const ctx=JSON.parse(prepareWorkflowRequest({stage:'redesign',deck:changed,slideIndex:1,prompt:'Continue'}).content);
 assert.match(ctx.history.at(-1).message,/illustration/);
});
import examples from '../templates/examples.json' with {type:'json'};
import {studyPages} from '../core/direction.js';
test('page references come from actual examples and serialize without importing example copy or notes',()=>{
 const deck=approveOutline(chooseDirection(draft,'diagram','bauhaus'));
 const studies=studyPages(deck.workflow,deck.theme,examples);
 const library=new Map(examples.flatMap(example=>example.slides.map(s=>[s.id,s])));
 const page=studies[1];
 assert.equal(page.samples.length,6);
 assert.equal(new Set(page.samples.map(r=>r.id)).size,6);
 for(const sample of page.samples){
  assert.equal(library.get(sample.id).design.composition,sample.layout);
  assert.ok(!('title' in sample||'notes' in sample));
 }
 deck.workflow.outline[1].referenceId=page.samples[3].id;
 const context=JSON.parse(prepareWorkflowRequest({stage:'redesign',deck,slideIndex:1,prompt:'Continue'}).content);
 assert.equal(context.references[1].samples[0].id,page.samples[3].id);
 assert.ok(context.references.every(r=>r.samples.length<=6));
});
