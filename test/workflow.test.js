import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck,createSlide,validateDeck} from '../core/deck.js';
import {designSlide} from '../core/design.js';
import {ICONS} from '../core/icons.js';
import {adoptWorkflow,replaceWorkflowSlides,applyAIDesign,startWorkflow,selectProposal,updateOutline,approveOutline,reviewDeck,redesignSlide,restoreSlideVersion,saveSlideVersion,finalizeWorkflow,reopenWorkflow,setLanguageVariant,getLanguageVariant} from '../core/workflow.js';
const input={brief:'Operations review. We measured the current process. Next we improve the process.',audience:'Project team',purpose:'project_report',targetLength:4,author:'Alex',reportDate:'2026-12-22',sources:[{id:'evidence',title:'Verified results',text:'Response time fell from 45 to 30 minutes. The pilot included 18 sites.',priority:'must'}]};
const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
function withEdition(deck){return setLanguageVariant(deck,{language:'en',title:deck.title,slides:deck.slides.map(slide=>({...slide,items:slide.design?.items,columns:slide.design?.columns,rows:slide.design?.rows}))});}
test('editor slide replacement reconciles order and histories without regenerating retained assets',()=>{
 let deck=approveOutline(startWorkflow(input));const retained=deck.slides[1],removed=deck.slides[2];
 retained.icons=[{id:'retained-icon',icon:ICONS[0].id,x:5,y:6,w:8,h:8,color:'#123456',rotation:0}];
 retained.sections=[{id:'talk',title:'Explain',script:'Keep this section.',duration:45,kind:'talk'}];retained.design.image=pixel;
 deck=withEdition(finalizeWorkflow(deck));const before=structuredClone(deck);
 const duplicate={...structuredClone(retained),id:'new-duplicate'},slides=[deck.slides[3],retained,duplicate,deck.slides[0]],snapshot=structuredClone(slides);
 const result=replaceWorkflowSlides(deck,slides);
 assert.deepEqual(deck,before);assert.deepEqual(slides,snapshot);assert.deepEqual(result.slides,snapshot);
 assert.deepEqual(result.workflow.outline.map(plan=>plan.id),slides.map(slide=>slide.id));assert.equal(result.workflow.input.targetLength,4);assert.equal(result.workflow.stage,'design');
 assert.deepEqual(result.workflow.outline[1],before.workflow.outline.find(plan=>plan.id===retained.id));
 const added=result.workflow.outline[2];assert.equal(added.layout,duplicate.design.composition);assert.equal(added.title,duplicate.title);assert.ok(added.keyPoints.length);assert.equal(added.pinned,true);
 assert.equal(result.workflow.versions[removed.id],undefined);assert.deepEqual(result.workflow.versions[retained.id],before.workflow.versions[retained.id]);assert.equal(result.workflow.versions[duplicate.id],undefined);
 assert.deepEqual(result.workflow.variants,[]);assert.deepEqual(result.workflow.reports.map(report=>report.slideId),slides.map(slide=>slide.id));
 assert.deepEqual(result.workflow.input.sources,before.workflow.input.sources);assert.deepEqual(result.workflow.proposals,before.workflow.proposals);assert.deepEqual(validateDeck(result),result);
});
test('unchanged slides keep ready status and editions while content edits invalidate only stale review',()=>{
 const deck=withEdition(finalizeWorkflow(approveOutline(startWorkflow(input)))),before=structuredClone(deck);
 assert.deepEqual(replaceWorkflowSlides(deck,structuredClone(deck.slides)),deck);
 const slides=structuredClone(deck.slides);slides[1].title='Updated visible title';slides[1].body='Updated source details';slides[1].notes='Revised speaker intent';slides[1].design=designSlide(slides[1],'editorial');
 deck.workflow.reports[1].issues.push({code:'visual-review',severity:'error',message:'Previous rendering failed'});deck.workflow.reports[1].passed=false;
 deck.workflow.reports[0].issues.push({code:'visual-review',severity:'warning',message:'Keep the unchanged review'});
 const result=replaceWorkflowSlides(deck,slides),plan=result.workflow.outline[1];
 assert.equal(result.workflow.stage,'design');assert.deepEqual(result.workflow.variants,[]);assert.equal(plan.title,slides[1].title);assert.equal(plan.intent,slides[1].notes);assert.ok(plan.keyPoints.includes('Updated source details'));assert.equal(plan.layout,'editorial');
 assert.ok(!result.workflow.reports[1].issues.some(issue=>issue.code==='visual-review'));assert.ok(result.workflow.reports[0].issues.some(issue=>issue.message==='Keep the unchanged review'));
 assert.deepEqual(result.workflow.versions,before.workflow.versions);assert.deepEqual(deck.slides,before.slides);
});
test('manual removal of required evidence recomputes source coverage and blocks finalization',()=>{
 const deck=finalizeWorkflow(approveOutline(startWorkflow(input))),withoutEvidence=deck.slides.filter(slide=>!deck.workflow.outline.find(plan=>plan.id===slide.id).sourceIds.includes('evidence'));
 const result=replaceWorkflowSlides(deck,withoutEvidence);assert.equal(result.workflow.input.targetLength,withoutEvidence.length);assert.equal(result.workflow.sourceCoverage[0].covered,false);assert.throws(()=>finalizeWorkflow(result),/blocking/);
});
test('workflow slide limits reject overflow without mutation and preserve legacy 200-slide compatibility',()=>{
 const deck=adoptWorkflow(createDeck('Existing')),before=structuredClone(deck),slides=Array.from({length:31},(_,index)=>createSlide(`Slide ${index+1}`));
 assert.throws(()=>replaceWorkflowSlides(deck,slides),/30 slides/);assert.deepEqual(deck,before);assert.throws(()=>replaceWorkflowSlides(deck,[]),/1|one/);assert.throws(()=>replaceWorkflowSlides(deck,[deck.slides[0],deck.slides[0]]),/unique/);
 const legacy=createDeck('Legacy'),many=Array.from({length:200},(_,index)=>createSlide(`Slide ${index+1}`)),result=replaceWorkflowSlides(legacy,many);
 assert.equal(result.slides.length,200);assert.equal(result.workflow,undefined);assert.equal(legacy.slides.length,1);
});
test('existing rich decks enter design review without regenerating any slide artifacts',()=>{
 const source=createDeck('Quarterly results');source.revision=7;
 source.slides.push({...createSlide('Verified figures'),body:'Revenue: 18\nSites: 30',notes:'Keep the original evidence.',duration:150});
 source.slides[0].design=designSlide(source.slides[0],'cover');
 const slide=source.slides[1];slide.design=designSlide(slide,'metrics');slide.design.image=pixel;slide.image=pixel;
 slide.icons=[{id:'existing-icon',icon:ICONS[0].id,x:80,y:80,w:8,h:8,color:'#123456',rotation:15}];
 slide.sections=[{id:'talk',title:'Explain',script:'Revenue is 18.',duration:60,kind:'talk'},{id:'demo',title:'Live demo',script:'Show the original dashboard.',duration:90,kind:'demo'}];
 slide.drawings=[{color:'#123456',width:2,points:[{x:0.2,y:0.4,t:100}]}];
 const before=validateDeck(source),serialized=JSON.stringify(source),adopted=adoptWorkflow(source);
 assert.equal(JSON.stringify(source),serialized);assert.equal(adopted.id,before.id);assert.equal(adopted.revision,7);assert.equal(adopted.title,before.title);assert.equal(adopted.theme,before.theme);assert.deepEqual(adopted.slides,before.slides);
 assert.equal(adopted.workflow.stage,'design');assert.equal(adopted.workflow.input.targetLength,2);assert.deepEqual(adopted.workflow.input.sources,[]);
 assert.deepEqual(adopted.workflow.outline.map(plan=>[plan.id,plan.layout,plan.pinned]),before.slides.map(slide=>[slide.id,slide.design.composition,true]));
 assert.equal(adopted.workflow.reports.length,2);assert.deepEqual(validateDeck(JSON.parse(JSON.stringify(adopted))),adopted);assert.deepEqual(adoptWorkflow(adopted),adopted);
 const saved=saveSlideVersion(adopted,1,'Imported original');saved.slides[1].notes='Revised';assert.deepEqual(restoreSlideVersion(saved,1,saved.workflow.versions[slide.id][0].id).slides[1],before.slides[1]);
});
test('legacy adoption preserves large assets without duplicating them into source or history budgets',()=>{
 const deck=createDeck('Visual source');deck.slides=Array.from({length:5},(_,index)=>({...createSlide(`Slide ${index+1}`,'split'),image:'data:image/png;base64,'+'A'.repeat(2*1024*1024)}));
 const original=validateDeck(deck),adopted=adoptWorkflow(original);assert.deepEqual(adopted.slides,original.slides);assert.ok(adopted.workflow.outline.every(plan=>plan.layout==='comparison'&&plan.visual==='image'));
 assert.equal(Object.values(adopted.workflow.versions).flat().length,0);assert.deepEqual(adopted.workflow.sourceCoverage,[]);
});
test('oversized existing decks are explicitly rejected without losing any content',()=>{
 const deck=createDeck('Long presentation');deck.slides=Array.from({length:31},(_,index)=>createSlide(`Slide ${index+1}`));const before=JSON.stringify(deck);
 assert.throws(()=>adoptWorkflow(deck),/30 slides/);assert.equal(JSON.stringify(deck),before);assert.equal(deck.workflow,undefined);
 const thirty={...deck,slides:deck.slides.slice(0,30)};assert.equal(adoptWorkflow(thirty).workflow.outline.length,30);
});
test('adopted legacy slides accept AI design while keeping their original version and pinned layout',()=>{
 const deck=adoptWorkflow(createDeck('Existing title')),before=structuredClone(deck.slides[0]);
 const next=applyAIDesign(deck,{slides:[{design:designSlide(before,'editorial')}]},0);
 assert.equal(next.slides[0].design.composition,'cover');assert.deepEqual(next.workflow.versions[before.id][0].slide,before);
 assert.equal(deck.slides[0].design,undefined);assert.throws(()=>applyAIDesign(deck,{slides:[{}]},0),/design composition/);
});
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

test('batch approval gives each page its own independent initial version at the 30-slide limit',()=>{
 const draft=startWorkflow({targetLength:30,brief:Array.from({length:60},(_,i)=>'Observation '+i+'.').join(' ')});
 const result=approveOutline(draft);
 assert.equal(result.slides.length,30);
 const ids=new Set();
 for(const slide of result.slides){
  const [snapshot]=result.workflow.versions[slide.id];
  ids.add(snapshot.id);
  assert.deepEqual(snapshot.slide,slide);
  slide.title='Edited';
  assert.notEqual(snapshot.slide.title,slide.title);
 }
 assert.equal(ids.size,30);
 assert.equal(draft.workflow.stage,'outline');
});

test('revising a designed outline preserves unaffected content, visual assets and speaker preparation by stable ID',()=>{
 const original=withEdition(approveOutline(startWorkflow(input)));
 const page=original.slides[1];
 page.duration=93;
 page.sections=[{id:'talk',title:'Explain',script:'Present this evidence.',kind:'talk',duration:50}];
 page.icons=[{id:'keep',icon:ICONS[0].id,x:12,y:10,w:8,h:8,color:'#123456',rotation:0}];
 page.notes='A separate speaker script';
 const before=structuredClone(original), plans=structuredClone(original.workflow.outline);
 plans[1].title='Revised topic';
 plans[1].keyPoints=['First item','Second item'];
 plans[1].layout='process';plans[1].pinned=true;
 const updated=updateOutline(original,{title:'Updated',slides:[plans[0],plans[2],plans[1],plans[3]]});
 assert.deepEqual(original,before);
 assert.deepEqual(updated.slides[1],original.slides[2]);
 const changed=updated.slides[2];
 assert.equal(changed.id,page.id);assert.equal(changed.title,plans[1].title);
 assert.equal(changed.design.composition,'process');assert.equal(changed.design.items[1].label,'Second item');
 for(const key of ['notes','duration','sections','icons'])assert.deepEqual(changed[key],page[key]);
 assert.deepEqual(updated.workflow.versions,original.workflow.versions);
 assert.deepEqual(updated.workflow.variants,[]);
 assert.deepEqual(updated.workflow.outline.map(row=>row.id),updated.slides.map(slide=>slide.id));
 assert.equal(updated.workflow.stage,'design');
 assert.throws(()=>updateOutline(finalizeWorkflow(approveOutline(startWorkflow(input))),{title:'No'}),/requires/);
});
test('removing, adding and restoring a designed page never leaves stale outline entries',()=>{
 const initial=approveOutline(startWorkflow(input));
 const plans=structuredClone(initial.workflow.outline);
 const removed=plans.splice(2,1)[0];plans.push({...plans[1],id:'new-page',title:'Added page'});
 const changed=updateOutline(initial,{slides:plans});
 assert.equal(changed.workflow.versions[removed.id],undefined);
 assert.equal(changed.slides.at(-1).title,'Added page');
 const modified=structuredClone(changed.workflow.outline);modified[1].title='Later';
 const next=updateOutline(changed,{slides:modified});
 const restored=restoreSlideVersion(next,1,initial.workflow.versions[initial.slides[1].id][0].id);
 assert.equal(restored.workflow.outline[1].title,initial.slides[1].title);
 assert.deepEqual(restored.slides[1],initial.slides[1]);
});

test('returning to the outline uses current editable items once and omits stale source duplicates',()=>{
 const existing=createDeck('Reading room');
 existing.slides.push(createSlide());
 const page=existing.slides[1];
 page.title='Findings';page.body='Survey: 18 sites\nGrowth: 24%';
 page.design=designSlide(page,'editorial');
 const adopted=adoptWorkflow(existing);
 assert.deepEqual(adopted.workflow.outline[1].keyPoints,['Survey: 18 sites','Growth: 24%']);
 const slides=structuredClone(adopted.slides);
 slides[1].design.items[1].detail='32%';
 const changed=replaceWorkflowSlides(adopted,slides);
 assert.deepEqual(changed.workflow.outline[1].keyPoints,['Survey: 18 sites','Growth: 32%']);
 assert.equal(changed.slides[1].body,'Survey: 18 sites\nGrowth: 32%');
 assert.equal(adopted.slides[1].body,page.body);
});

test('local plans use the source language and keep a standalone cover separate from the first point',()=>{
 const seed={brief:'城市閱讀地圖。週末推出共讀活動。下一步開放線上預約。',targetLength:3};
 const draft=startWorkflow(seed);
 for(const proposal of draft.workflow.proposals){
  const [cover,first]=proposal.slides;
  assert.equal(cover.title,'城市閱讀地圖。');
  assert.notEqual(cover.title,first.title);
  assert.ok(proposal.slides.slice(1).every(plan=>!plan.keyPoints.includes(cover.title)));
  for(const plan of proposal.slides){
   assert.doesNotMatch(plan.intent,/general|Narrative|Evidence first|Action first/);
   assert.match(plan.diagramPlan,/[\p{Script=Han}]/u);
  }
 }
 const edited=selectProposal(updateOutline(draft,{title:'共讀計畫'}),1);
 assert.equal(edited.title,'共讀計畫');
 const en=startWorkflow({...seed,language:'en'});
 assert.match(en.workflow.outline[1].diagramPlan,/Use /);
 const quantitative=startWorkflow({targetLength:2,brief:'回訪率 42%。社區服務擴大。'});
 assert.ok(quantitative.workflow.outline[1].keyPoints.includes('回訪率 42%。'));
});

test('outline edits on a long adopted page retain the full body, including earlier truncated plans',()=>{
 const original=createDeck('Observation log','editorial');
 const lines=Array.from({length:91},(_,index)=>'Item '+(index+1));
 original.slides[0].body=lines.join('\n');
 const adopted=adoptWorkflow(original);
 for(const older of [false,true]){
  const source=structuredClone(adopted);
  if(older)source.workflow.outline[0].keyPoints=lines.slice(0,40);
  const slides=structuredClone(source.workflow.outline);
  slides[0].keyPoints[0]='New first item';
  const revised=updateOutline(source,{slides});
  const expected=['New first item',...lines.slice(1)].join('\n');
  assert.equal(revised.slides[0].body,expected);
  assert.equal(revised.workflow.outline[0].keyPoints.join('\n'),expected);
  assert.ok(revised.workflow.outline[0].keyPoints.length<=40);
  const edited=structuredClone(revised.workflow.outline);
  const last=edited[0].keyPoints.length-1;
  edited[0].keyPoints[last]=edited[0].keyPoints[last].replace('Item 91','Last edit');
  assert.equal(updateOutline(source,{slides:edited,completePoints:true}).slides[0].body,expected.replace('Item 91','Last edit'));
  const next=structuredClone(revised.workflow.outline);
  next[0].keyPoints[1]='New second item';
  assert.equal(updateOutline(revised,{slides:next}).slides[0].body.split('\n').at(-1),'Item 91');
 }
});
