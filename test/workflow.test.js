import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck,validateDeck} from '../core/deck.js';
import {startWorkflow,selectProposal,updateOutline,approveOutline,reviewDeck,redesignSlide,restoreSlideVersion,saveSlideVersion,finalizeWorkflow,reopenWorkflow,setLanguageVariant,getLanguageVariant} from '../core/workflow.js';
const input={brief:'Operations review. We measured the current process. Next we improve the process.',audience:'Project team',purpose:'project_report',targetLength:4,author:'Alex',reportDate:'2026-12-22',sources:[{id:'evidence',title:'Verified results',text:'Response time fell from 45 to 30 minutes. The pilot included 18 sites.',priority:'must'}]};
const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
test('source-derived alternatives survive approval, source coverage, history, finalization and reopen',()=>{
 let deck=startWorkflow(input);assert.equal(deck.workflow.stage,'outline');assert.equal(deck.workflow.proposals.length,3);assert.equal(deck.workflow.outline.length,4);
 deck=selectProposal(deck,1);const outline=structuredClone(deck.workflow.outline);outline[1].layout='process';outline[1].pinned=true;deck=updateOutline(deck,{slides:outline});
 deck=approveOutline(deck);assert.equal(deck.workflow.stage,'design');assert.equal(deck.slides[1].design.composition,'process');assert.ok(deck.slides[0].design.summary.includes('Alex'));
 assert.ok(deck.workflow.sourceCoverage.every(s=>s.covered));assert.equal(Object.keys(deck.workflow.versions).length,4);assert.equal(validateDeck(JSON.parse(JSON.stringify(deck))).workflow.stage,'design');
 deck=finalizeWorkflow(deck);assert.equal(deck.workflow.stage,'ready');assert.throws(()=>redesignSlide(deck,1),/design stage/);assert.equal(reopenWorkflow(deck).workflow.stage,'design');
});
test('missing required evidence is rejected before changing the current design',()=>{
 const deck=startWorkflow(input),before=JSON.stringify(deck);const slides=structuredClone(deck.workflow.outline);slides.forEach(s=>{s.keyPoints=[];});const changed=updateOutline(deck,{slides});assert.throws(()=>approveOutline(changed),/Mandatory source content/);assert.equal(JSON.stringify(deck),before);
});
test('single-page mode retains mandatory source image verbatim',()=>{
 const deck=approveOutline(startWorkflow({brief:'Verified pilot results',targetLength:1,sources:[{id:'chart',title:'Pilot chart',text:'18 sites',priority:'must',image:pixel}]}));assert.equal(deck.slides.length,1);assert.equal(deck.slides[0].design.image,pixel);assert.equal(deck.workflow.sourceCoverage[0].covered,true);
});
test('targeted redesign and version restore leave all other slides unchanged',()=>{
 let deck=approveOutline(startWorkflow(input));const before=structuredClone(deck),version=deck.workflow.versions[deck.slides[1].id][0].id;
 deck=redesignSlide(deck,1,{composition:'icon-grid',comment:'Keep the evidence visible'});assert.equal(deck.slides[1].design.composition,'icon-grid');assert.deepEqual(deck.slides[0],before.slides[0]);assert.deepEqual(deck.slides[2],before.slides[2]);deck=restoreSlideVersion(deck,1,version);assert.deepEqual(deck.slides[1],before.slides[1]);
 for(let i=0;i<14;i++)deck=saveSlideVersion(deck,1,`Checkpoint ${i}`);assert.equal(deck.workflow.versions[deck.slides[1].id].length,10);
});
test('language edition preserves layout and actual assets without claiming local translation',()=>{
 let deck=approveOutline(startWorkflow(input));assert.throws(()=>getLanguageVariant(deck,'zh'),/translated edition/);
 const variant={language:'zh',title:'營運報告',slides:deck.slides.map(slide=>({id:slide.id,title:'營運重點',body:'保留已核實的資料',notes:'講者備忘',items:slide.design.items.map(item=>({label:item.label,detail:item.detail}))}))};
 deck=setLanguageVariant(deck,variant);const translated=getLanguageVariant(deck,'zh');assert.equal(translated.title,'營運報告');assert.equal(translated.slides[1].design.composition,deck.slides[1].design.composition);assert.notEqual(translated.id,deck.id);assert.equal(translated.workflow,undefined);
});
test('workflow validation rejects unknown sources, unsafe assets and oversized version content',()=>{
 const deck=startWorkflow(input);const unsafe=structuredClone(deck);unsafe.workflow.outline[1].sourceIds=['nonexistent'];assert.throws(()=>validateDeck(unsafe),/unknown source/);
 assert.throws(()=>startWorkflow({...input,sources:[{id:'bad',title:'Bad',text:'',priority:'must',image:'https://untrusted.invalid/image'}]}),/PNG or JPEG/);
 const designed=approveOutline(deck);designed.workflow.versions[designed.slides[0].id][0].slide.body='x'.repeat(8001);assert.throws(()=>validateDeck(designed),/8000/);
});
test('legacy decks remain unchanged while speaker sections are strictly bounded',()=>{
 const deck=createDeck('Legacy');assert.deepEqual(validateDeck(deck),deck);
 deck.slides[0].sections=[{id:'talk',title:'Opening',script:'Welcome',duration:30,kind:'talk'}];assert.deepEqual(validateDeck(deck).slides[0].sections,deck.slides[0].sections);deck.slides[0].sections[0].duration=-1;assert.throws(()=>validateDeck(deck),/duration/);
});
test('review reports source loss after direct editing and blocks finalization',()=>{
 let deck=approveOutline(startWorkflow(input));for(const slide of deck.slides){slide.body='';slide.notes='';slide.title='Changed';slide.design.items=[];slide.design.summary='';}deck=reviewDeck(deck);assert.equal(deck.workflow.sourceCoverage[0].covered,false);assert.throws(()=>finalizeWorkflow(deck),/blocking/);
});
test('multiple mandatory chart images each get a distinct preserved design slot',()=>{
 const second=pixel.replace('iVBOR','iVBOQ');
 const deck=approveOutline(startWorkflow({brief:'Review. Compare the source charts.',targetLength:3,sources:[{id:'first-chart',title:'First chart',text:'18 sites',priority:'must',image:pixel},{id:'second-chart',title:'Second chart',text:'30 minutes',priority:'must',image:second}]}));
 assert.equal(deck.slides.filter(slide=>slide.design.image===pixel).length,1);assert.equal(deck.slides.filter(slide=>slide.design.image===second).length,1);assert.ok(deck.workflow.sourceCoverage.every(source=>source.covered));
});
test('translation cannot silently retain untranslated design labels or alter source numbers',()=>{
 const deck=approveOutline(startWorkflow(input));
 const variant={language:'zh',title:'營運報告',slides:deck.slides.map(slide=>({id:slide.id,title:slide.title,body:slide.body,notes:slide.notes}))};
 assert.throws(()=>setLanguageVariant(deck,variant),/design items/);
 variant.slides.forEach((slide,index)=>{slide.items=deck.slides[index].design.items.map(item=>({label:item.label,detail:item.detail}));});
 const numeric=variant.slides.find(slide=>slide.body.includes('45'));numeric.body=numeric.body.replace('45','999');numeric.items=numeric.items.map(item=>({...item,label:item.label.replace('45','999')}));
 assert.throws(()=>setLanguageVariant(deck,variant),/numeric/);
});
