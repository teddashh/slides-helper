import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck,createSlide,validateDeck} from '../core/deck.js';
import {composeSlide,sameProofContent} from '../core/design.js';
import {adoptWorkflow,saveSlideVersion} from '../core/workflow.js';
import {createEdition,suggestPages} from '../core/editions.js';

function project(){
 const source=createDeck('Autumn','botanical');
 for(const title of ['Internal appendix','Milestones','操作步驟','Quarterly revenue','預算決策']){
  source.slides.push({...createSlide(title),body:'Blue: -12%\nAmber: 22%',notes:'Discuss '+title});
 }
 return source;
}
const request={audience:'管理團隊',purpose:'executive_report',pages:[6,1,4]};

test('short briefs lead with a decision, reports and workshops keep their own salient pages',()=>{
 const {slides}=project();
 assert.deepEqual(suggestPages(slides,'executive_report',1),[6]);
 assert.deepEqual(suggestPages(slides,'executive_report',3),[1,6,5]);
 assert.deepEqual(suggestPages(slides,'project_report',2),[1,3]);
 assert.deepEqual(suggestPages(slides,'training',2),[1,4]);
 const long=Array(200).fill(slides[1]);
 assert.equal(suggestPages(long,'training').length,30);
});

test('make a distinct editable edition with selected pages, no omitted content, no stale approval',()=>{
 const source=saveSlideVersion(adoptWorkflow(project()),1,'internal');
 source.workflow.input.confidential=true;
 source.workflow.input.sources.push({id:'private',title:'raw',text:'full report',priority:'reference'});
 source.workflow.stage='ready';source.revision=4;
 const before=structuredClone(source),copy=createEdition(source,request);
 assert.notEqual(copy.id,source.id);assert.equal(copy.revision,0);assert.equal(copy.theme,source.theme);
 assert.equal(copy.title,'Autumn · 管理團隊');assert.equal(copy.workflow.stage,'design');
 assert.deepEqual(copy.slides.map(s=>s.id),request.pages.map(p=>source.slides[p-1].id));
 assert.deepEqual(copy.workflow.outline.map(s=>s.id),copy.slides.map(s=>s.id));
 const input=copy.workflow.input;
 assert.equal(input.audience,request.audience);assert.equal(input.purpose,request.purpose);assert.equal(input.targetLength,3);assert.equal(input.confidential,true);
 assert.doesNotMatch(JSON.stringify(copy),/Internal appendix|full report/);
 const provenance=copy.workflow.log.find(entry=>entry.stage==='edition');
 assert.ok(provenance.message.includes(source.id));assert.match(provenance.message,/6,1,4/);
 assert.deepEqual(copy,validateDeck(copy));
 copy.slides[0].title='Changed';assert.deepEqual(source,before);
});

test('adapt editable text only when the target layout fits the same facts, and keep exact format on request',()=>{
 const source=project();
 const image='data:image/png;base64,AAAA';source.slides[3].image=image;
 const copy=createEdition(source,{...request,purpose:'training'});
 assert.equal(copy.slides[0].design.composition,'process');
 assert.equal(copy.slides[0].notes,source.slides[5].notes);
 assert.ok(sameProofContent(composeSlide(source.slides[5]),composeSlide(copy.slides[0])));
 assert.deepEqual(copy.slides[2],source.slides[3]);
 assert.deepEqual(createEdition(source,{...request,format:'original'}).slides,request.pages.map(p=>source.slides[p-1]));
});

test('reject stale or ambiguous choices and enforce the editable workflow limit',()=>{
 const source=project();
 for(const options of [{pages:[1,1]},{pages:[]},{pages:[0]},{pages:[7]},{pages:['2']},{purpose:'constructor'},{format:'discard'},{audience:'  '}]){
  assert.throws(()=>createEdition(source,{...request,...options}));
 }
 source.slides=Array.from({length:31},(_,i)=>createSlide(String(i)));
 assert.throws(()=>createEdition(source,{...request,pages:source.slides.map((_,i)=>i+1)}));
});

test('follow the locked font sizes and retain the source layout if a reflow would clip text',()=>{
 const source=project();
 source.brand={name:'Paper',theme:'ink',background:'#FFFFFF',foreground:'#113355',accent:'#009988',font:'Arial',titlePt:24,bodyPt:36,captionPt:10};
 source.slides[5].body='簡報檔定稿之前先確認所有文字\n第二';
 const copy=createEdition(source,{...request,purpose:'training'});
 assert.deepEqual(copy.brand,source.brand);
 assert.deepEqual(copy.slides[0],source.slides[5]);
});
