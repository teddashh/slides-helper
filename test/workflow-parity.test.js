import test from 'node:test';
import assert from 'node:assert/strict';
import * as workflow from '../core/workflow.js';
import {composeSlide} from '../core/design.js';
import {validateDeck} from '../core/deck.js';

const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const input={brief:'Pilot review. Measure the process. Choose the next action.',targetLength:4,sources:[{id:'facts',title:'Verified facts',text:'The pilot reached 18 sites. Response time is 30 minutes.',priority:'must'}]};

test('automatic length follows material depth and remains a concrete persisted count',()=>{
 const short=workflow.startWorkflow({brief:'One clear finding.',targetLength:'auto'});
 const long=workflow.startWorkflow({brief:'Research findings',targetLength:0,sources:[{id:'research',title:'Research',priority:'must',text:Array.from({length:24},(_,i)=>`Finding ${i+1} records the observed result in its original context.`).join('\n')}]});
 assert.ok(long.workflow.input.targetLength>short.workflow.input.targetLength);
 assert.equal(long.workflow.input.targetLength,long.workflow.outline.length);
 assert.equal(long.workflow.input.lengthMode,'auto');
 assert.equal(validateDeck(JSON.parse(JSON.stringify(long))).workflow.input.targetLength,long.workflow.outline.length);
});

test('one and two page modes preserve their exact shape including image-only material',()=>{
 for(const targetLength of [1,2]){
  const deck=workflow.approveOutline(workflow.startWorkflow({brief:'',targetLength,sources:[{id:'chart',title:'Measured chart',text:'',priority:'must',image:pixel}]}));
  assert.equal(deck.slides.length,targetLength);
  assert.equal(deck.slides.at(-1).design.image,pixel);
  assert.equal(deck.slides[0].design.composition==='cover',targetLength===2);
 }
});

test('outline removal updates the chosen count and switching treatment clears stale layout pins',()=>{
 let deck=workflow.startWorkflow(input);
 const rows=structuredClone(deck.workflow.outline);rows.splice(1,1);
 deck=workflow.updateOutline(deck,{slides:rows});
 assert.equal(deck.workflow.input.targetLength,3);
 assert.equal(workflow.approveOutline(deck).slides.length,3);
 const changed=structuredClone(deck.workflow.outline);changed[1].visual='image';changed[1].layout='process';changed[1].pinned=true;
 deck=workflow.updateOutline(deck,{slides:changed});
 assert.equal(deck.workflow.outline[1].pinned,false);
 assert.equal(deck.workflow.outline[1].layout,'image');
 assert.throws(()=>workflow.updateOutline(deck,{slides:[]}),/at least one/i);
});

test('layout choices are ranked by semantic structure and bounded to useful alternatives',()=>{
 const process=workflow.availableLayouts({title:'Process steps',intent:'Sequence',visual:'diagram',keyPoints:['First: prepare','Next: launch'],layout:'editorial'});
 const timeline=workflow.availableLayouts({title:'Roadmap timeline',visual:'diagram',keyPoints:['Q1: plan','Q2: release'],layout:'editorial'});
 assert.equal(process[0].id,'process');assert.equal(timeline[0].id,'timeline');
 assert.ok(process.length<=4);assert.ok(process.every(choice=>!['cover','bar-chart'].includes(choice.id)));
});

test('required evidence in hidden body or speaker notes does not pass visible source review',()=>{
 let deck=workflow.approveOutline(workflow.startWorkflow(input));
 for(const slide of deck.slides){slide.title='Unrelated headline';slide.design={composition:'editorial',eyebrow:'',summary:'',items:[{label:'Unrelated visible point',detail:''}]};}
 deck=workflow.reviewDeck(deck);
 assert.equal(deck.workflow.sourceCoverage[0].covered,false);
 assert.throws(()=>workflow.finalizeWorkflow(deck),/blocking/);
});

test('requested neutral footer and cover byline are present in the actual composed scene',()=>{
 const deck=workflow.approveOutline(workflow.startWorkflow({...input,author:'Alex',reportDate:'2026-12-22',confidential:true,footer:'Internal review'}));
 for(const [index,slide] of deck.slides.entries()){
  const visible=composeSlide(slide,{},index,deck.slides.length,deck.title).nodes.filter(node=>node.type==='text').map(node=>node.text).join('\n');
  assert.ok(visible.includes('Internal review'));
  if(index===0){assert.ok(visible.includes('Alex'));assert.ok(visible.includes('2026-12-22'));}
 }
});

test('reference controls retain selected content and refuse to invent local semantic vision',()=>{
 const deck=workflow.approveOutline(workflow.startWorkflow(input)),before=structuredClone(deck.slides[1]);
 const result=workflow.redesignSlide(deck,1,{composition:'icon-grid',directives:['less-text'],referenceImage:pixel,takeFrom:['images'],keepFrom:['content','layout','images','style']});
 assert.equal(result.slides[1].body,before.body);assert.equal(result.slides[1].design.composition,before.design.composition);assert.equal(result.slides[1].design.image,before.design.image);
 assert.throws(()=>workflow.redesignSlide(deck,1,{referenceImage:pixel,takeFrom:['layout']}),/vision model.*reference layout/i);
 assert.deepEqual(deck.slides[1],before);
});

test('failed stages and resume preserve accepted outline, slide versions and images',()=>{
 const deck=workflow.approveOutline(workflow.startWorkflow(input));
 const failed=workflow.recordWorkflowFailure(deck,'redesign','The provider timed out.');
 assert.equal(failed.workflow.failure.stage,'redesign');
 assert.deepEqual(failed.slides,deck.slides);assert.deepEqual(failed.workflow.versions,deck.workflow.versions);
 const resumed=workflow.resumeWorkflow(JSON.parse(JSON.stringify(failed)));
 assert.equal(resumed.workflow.failure,undefined);assert.deepEqual(resumed.slides,deck.slides);assert.deepEqual(resumed.workflow.outline,deck.workflow.outline);
});

test('AI redesign enforces keep controls and retains cover metadata on the rendered result',()=>{
 const deck=workflow.approveOutline(workflow.startWorkflow({...input,author:'Alex',reportDate:'2026-12-22',confidential:true}));
 const original=deck.slides[1],answer={title:'Discarded title',body:'Discarded body',notes:'Discarded notes',design:{composition:'icon-grid',eyebrow:'',summary:'',items:[{label:'Discarded point',detail:''}]}};
 const retained=workflow.applyAIDesign(deck,answer,1,{keepFrom:['content','layout','style']});
 assert.equal(retained.slides[1].title,original.title);assert.equal(retained.slides[1].body,original.body);assert.deepEqual(retained.slides[1].design.items,original.design.items);assert.equal(retained.slides[1].design.composition,original.design.composition);
 const cover=workflow.applyAIDesign(deck,{design:{composition:'cover',eyebrow:'',summary:'A new opening',items:[]}},0);
 const visible=composeSlide(cover.slides[0]).nodes.filter(node=>node.type==='text').map(node=>node.text).join('\n');
 for(const content of ['Alex','2026-12-22','Confidential'])assert.ok(visible.includes(content));
 assert.deepEqual(deck.slides[1],original);
});

test('automatic image-only material allocates a distinct preserved slot to every required image',()=>{
 const second=pixel.replace('iVBOR','iVBOQ');
 const deck=workflow.approveOutline(workflow.startWorkflow({targetLength:'auto',sources:[{id:'first',title:'First chart',priority:'must',text:'',image:pixel},{id:'second',title:'Second chart',priority:'must',text:'',image:second}]}));
 assert.equal(deck.slides.length,3);assert.ok(deck.workflow.sourceCoverage.every(source=>source.covered));
 assert.deepEqual(deck.slides.slice(1).map(slide=>slide.design.image).sort(),[pixel,second].sort());
});

test('mandatory sourced percentages stay visible after switching from editorial to either quantitative layout',()=>{
 const initial=workflow.startWorkflow({brief:'',targetLength:1,sources:[{id:'r',priority:'must',title:'Survey',text:'Growth: 24%\nAdoption: 15%'}]});
 const plan=initial.workflow.outline[0];plan.layout='editorial';plan.title='Results';
 const draft=workflow.approveOutline(initial);
 for(const composition of ['bar-chart','metrics']){
  const applied=workflow.redesignSlide(draft,0,{composition,keepFrom:['content','style']});
  assert.deepEqual(applied.slides[0].design.items.map(i=>i.value),[24,15]);
  assert.equal(applied.workflow.sourceCoverage[0].covered,true);
 }
});
