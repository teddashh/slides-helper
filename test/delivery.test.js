import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck, createSlide, validateDeck} from '../core/deck.js';
import {adoptWorkflow, finalizeWorkflow, isFinalized, reopenWorkflow, replaceWorkflowSlides, updateSpeaker} from '../core/workflow.js';

test('a manual deck can be finalized without adopting the 30-page design limit',()=>{
 const draft=createDeck('Archive');
 draft.slides=Array.from({length:200},(_,i)=>createSlide('Page '+(i+1)));
 const ready=validateDeck(JSON.parse(JSON.stringify(finalizeWorkflow(draft))));
 assert.equal(isFinalized(ready),true);
 assert.equal(ready.workflow,undefined);
 assert.equal(isFinalized(reopenWorkflow(ready)),false);
 assert.equal(isFinalized(replaceWorkflowSlides(ready,ready.slides.slice(1))),false);
 assert.equal(isFinalized(draft),false);
 draft.slides[0].title='';
 assert.throws(()=>finalizeWorkflow(draft),/blocking/);
});
test('speaker preparation cannot change approved visuals or reopen design',()=>{
 for (const draft of [createDeck('Talk'),adoptWorkflow(createDeck('Talk'))]){
  assert.throws(()=>updateSpeaker(draft,0,{duration:60}),/final/i);
  const approved=finalizeWorkflow(draft);
  const prepared=updateSpeaker(approved,0,{duration:90,notes:'New script',sections:[{id:'talk',kind:'talk',title:'Introduction',script:'Hello',duration:25}]});
  assert.ok(isFinalized(prepared));
  assert.deepEqual(prepared.workflow,approved.workflow);
  assert.equal(prepared.slides[0].notes,'New script');
  assert.equal(approved.slides[0].notes,'');
  assert.throws(()=>updateSpeaker(prepared,0,{title:'different'}));
  assert.throws(()=>updateSpeaker(prepared,0,{duration:4000}));
  assert.equal(reopenWorkflow(prepared).slides[0].sections[0].script,'Hello');
 }
});
