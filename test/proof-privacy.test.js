import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {GenerationService} from '../lib/generation.js';
import {approveOutline,startWorkflow} from '../core/workflow.js';

const prompt='Check for overlap',base={prompt,apiKey:'fixture-only',slideIndex:1};
const preview='data:image/png;base64,YWJj';
const rendered=(pass,page)=>'data:image/jpeg;base64,'+Buffer.from('render '+pass+' page '+page).toString('base64');
const review=(pass=true,message='Overlap')=>({pass,scores:{content:4,coherence:4,style:pass?5:1},issues:pass?[]:[message]});
function fixture(t,answer){
 const deck=approveOutline(startWorkflow({brief:'PRIVATE_BRIEF. First. Second. Third.',targetLength:3,
  sources:[{id:'source',title:'PRIVATE_SOURCE',text:'PRIVATE_APPENDIX',priority:'reference'}]}));
 const page=deck.slides[1];
 page.title='Selected page';page.notes='PRIVATE_NOTES';page.body='One: 42%\nTwo: 18%';
 page.sections=[{id:'section',kind:'talk',title:'PRIVATE_SECTION',script:'PRIVATE_SCRIPT',duration:60}];
 page.design={composition:'metrics',eyebrow:'',summary:'PRIVATE_UNUSED',footer:'Page content',
  items:[{label:'One',detail:'42%',value:42},{label:'Two',detail:'18%',value:18}]};
 deck.workflow.outline[1].intent='PRIVATE_INTENT';
 deck.workflow.log.push({stage:'instruction',message:page.id+' PRIVATE_PREVIOUS_PROMPT',at:new Date().toISOString()});
 deck.workflow.reports[1].issues.push({code:'powerpoint-review',severity:'error',message:'PRIVATE_PRIOR_REVIEW'},
  {code:'local',severity:'warning',message:'PRIVATE_LOCAL_DIAGNOSTIC'});
 deck.workflow.versions[page.id][0].label='PRIVATE_VERSION';
 deck.slides[2].title='PRIVATE_NEIGHBOR';
 const db=new DatabaseSync(':memory:'),calls=[];
 let pass=0;
 const service=new GenerationService({database:db,render:async deck=>{
  pass++;return deck.slides.map((_,i)=>rendered(pass,i+1));
 },fetchImpl:async(_,init)=>{
  const payload=JSON.parse(init.body);
  calls.push(payload);
  return Response.json({choices:[{message:{content:JSON.stringify(answer(calls.length))}}]});
 }});
 t.after(()=>{service.close();db.close();});
 return {deck,calls,run:options=>service.begin({...base,deck,...options}).run()};
}
function checkPayload(payload,context,image){
 assert.doesNotMatch(JSON.stringify(payload),/PRIVATE_/);
 assert.equal(payload.messages.length,2);
 const parts=payload.messages[1].content;
 assert.equal(parts.length,2);
 assert.deepEqual(JSON.parse(parts[0].text),context);
 assert.deepEqual(parts[1],{type:'image_url',image_url:{url:image}});
}

test('manual visual review only sends the page number, review instruction and one screenshot',async t=>{
 const {deck,calls,run}=fixture(t,()=>review());
 const result=await run({stage:'review',options:{referenceImage:preview}});
 assert.equal(calls.length,1);
 checkPayload(calls[0],{page:2,instructions:prompt},preview);
 assert.deepEqual(result.slides,deck.slides);
});

test('each native repair uses only the latest finding and layout, preserving local content through both retries',async t=>{
 const {deck,calls,run}=fixture(t,n=>n%2?review(n===5,'Overlap '+n):{slides:[{
  title:'Overwrite',notes:'Overwrite',body:'Overwrite',
  design:{composition:n===2?'comparison':'editorial',footer:'Overwrite',items:[{label:'Incorrect',value:999}]}
 }]});
 const result=await run({stage:'proof'});
 assert.equal(calls.length,5);
 for(let i=0;i<5;i++){
  const context={page:2,instructions:prompt};
  if(i%2)Object.assign(context,{issues:[{message:'Overlap '+i}],slides:[{design:{composition:i===1?'metrics':'comparison'}}]});
  checkPayload(calls[i],context,rendered(Math.floor(i/2)+1,2));
 }
 const expected=structuredClone(deck.slides);
 expected[1].design.composition='editorial';
 assert.deepEqual(result.slides,expected);
 assert.equal(result.workflow.outline[1].intent,'PRIVATE_INTENT');
 assert.deepEqual(result.workflow.input,deck.workflow.input);
 assert.equal(result.workflow.reports.find(r=>r.slideId===expected[1].id).passed,true);
});

test('PowerPoint repair never fills blank notes or copies hidden slide text into the next request',async t=>{
 const {deck,calls,run}=fixture(t,n=>n===2?{slides:[{design:{composition:'comparison'}}]}:review(n===3));
 deck.slides[1].notes='';
 const result=await run({stage:'proof'});
 assert.equal(calls.length,3);
 assert.equal(result.slides[1].notes,'');
 assert.equal(result.workflow.versions[deck.slides[1].id].at(-1).slide.notes,'');
 assert.equal(result.workflow.outline[1].intent,'PRIVATE_INTENT');
 assert.doesNotMatch(JSON.stringify(calls),/PRIVATE_/);
});

test('authoring context remains available for redesign but is absent from automatic proof',async t=>{
 const {deck,calls,run}=fixture(t,n=>n===1?{slides:[deck.slides[1]]}:review());
 await run({stage:'redesign',prompt:'PRIVATE_DESIGN_PROMPT',options:{verifyOutput:true,currentImage:preview,storyboard:preview}});
 assert.equal(calls.length,2);
 assert.match(JSON.stringify(calls[0]),/PRIVATE_DESIGN_PROMPT/);
 assert.equal(calls[0].messages[1].content.length,3);
 checkPayload(calls[1],{page:2},rendered(1,2));
});

test('a proposed layout cannot expose a previously hidden image or body during recheck',async t=>{
 for(const composition of ['image','quote']){
  const {deck,calls,run}=fixture(t,n=>n===2?{slides:[{design:{composition}}]}:review(n===3));
  deck.slides[1].design.image=preview;
  deck.slides[1].body='PRIVATE_OUTDATED_PROSE';
  const result=await run({stage:'proof'});
  assert.equal(calls.length,2);
  assert.deepEqual(result.slides,deck.slides);
  assert.equal(result.workflow.reports.find(r=>r.slideId===deck.slides[1].id).passed,false);
 }
});

test('all-page proof sends each page in isolation even when the combined script exceeds the model budget',async t=>{
 const {deck,calls,run}=fixture(t,()=>review());
 for(const slide of deck.slides)slide.sections=Array.from({length:5},(_,i)=>({
  id:'talk'+i,kind:'talk',title:'PRIVATE_SECTION',script:'PRIVATE_SCRIPT'.repeat(1000),duration:60
 }));
 const result=await run({stage:'proof',slideIndex:undefined});
 assert.equal(calls.length,deck.slides.length);
 calls.forEach((payload,index)=>checkPayload(payload,{page:index+1,instructions:prompt},rendered(1,index+1)));
 assert.deepEqual(result.slides,deck.slides);
});

async function rejectRepair(t,design,composition,fields={}){
 const {deck,calls,run}=fixture(t,n=>n===2?{slides:[{design:{composition}}]}:review(n===3));
 const page=deck.slides[1];
 Object.assign(page,fields,{design:{eyebrow:'',summary:'',...design}});
 const result=await run({stage:'proof'});
 assert.equal(calls.length,2,`${design.composition} → ${composition} must not submit a changed page`);
 assert.deepEqual(result.slides,deck.slides);
 assert.deepEqual(result.workflow.versions,deck.workflow.versions);
 assert.equal(result.workflow.reports.find(r=>r.slideId===page.id).passed,false);
}

test('a layout repair cannot suppress separately rendered metric values, even when step numbers match',async t=>{
 const items=[{label:'Books',detail:'English only',value:42},{label:'Readers',detail:'Members',value:18}];
 await rejectRepair(t,{composition:'metrics',items},'editorial');
 await rejectRepair(t,{composition:'metrics',items:items.map((item,i)=>({...item,value:i+1}))},'process');
});

test('generated ordinals and quote marks never authorize disclosure or loss of real text',async t=>{
 const items=Array.from({length:24},(_,i)=>({label:'Data '+i,detail:'Count',value:i+1}));
 await rejectRepair(t,{composition:'comparison',items},'metrics');
 const quote={caption:'“',items:[{label:'Read',detail:''}]};
 await rejectRepair(t,{...quote,composition:'editorial'},'quote',{body:'Read'});
 await rejectRepair(t,{...quote,composition:'quote'},'editorial',{body:'Read'});
});

test('a proposed layout cannot remove a photo or one occurrence of a visible icon or number',async t=>{
 const icon='tabler-outline/briefcase';
 await rejectRepair(t,{composition:'image',image:preview,summary:'Read',items:[]},'quote',{body:'Read'});
 await rejectRepair(t,{composition:'comparison',items:[{label:'Read',detail:'',icon}]},'editorial',{
  icons:[{id:'copy',icon,x:5,y:5,w:6,h:6,color:'#123456',rotation:0}]
 });
 await rejectRepair(t,{composition:'metrics',items:[{label:'18',detail:'Books',value:18}]},'editorial');
});

test('layout repairs may remove generated numbering and keep the same visible data',async t=>{
 const {deck,calls,run}=fixture(t,n=>n===2?{slides:[{design:{composition:'timeline'}}]}:review(n===3));
 const page=deck.slides[1];
 page.design.composition='process';
 page.design.items=[{label:'1',detail:'24'},{label:'02',detail:'“'}];
 const result=await run({stage:'proof'});
 assert.equal(calls.length,3);
 assert.equal(result.slides[1].design.composition,'timeline');
 assert.deepEqual(result.slides[1].design.items,page.design.items);
 assert.equal(result.workflow.reports.find(r=>r.slideId===page.id).passed,true);
});
