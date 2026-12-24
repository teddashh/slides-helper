import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck} from '../core/deck.js';
import {adoptWorkflow,applyAIDesign,setLanguageVariant,getLanguageVariant} from '../core/workflow.js';
import {sheetDesign,placeDataSlide} from '../core/sheet.js';

function fixture(layout='bar-chart'){
 const source=sheetDesign('區域,變動\n東,-2.5%\n西,0%',layout);
 const deck=placeDataSlide(adoptWorkflow(createDeck('讀者')),0,'回訪',source,true);
 const {id,body}=deck.slides[0];
 const translation={language:'en',title:'Readers',slides:[{id,title:'Visits',body,columns:['Area','Change'],
  items:layout==='table'?[]:[{label:'East',detail:'-2.5%'},{label:'West',detail:'0%'}],
  rows:layout==='table'?[['East','-2.5%'],['West','0%']]:[]}]};
 return {deck,translation};
}
test('manual chart editions accept empty rows, derive the body from labels and preserve the workbook',()=>{
 const {deck,translation}=fixture();
 const result=getLanguageVariant(setLanguageVariant(deck,translation),'en').slides[0];
 assert.equal(result.design.nativeData,true);
 assert.deepEqual(result.design.items.map(i=>i.value),[-2.5,0]);
 assert.equal(result.body,'East：-2.5%\nWest：0%');
 translation.slides[0].items[0].detail='2.5%';
 assert.throws(()=>setLanguageVariant(deck,translation),/numeric/);
});
test('native table translations keep signs, units and numbers in their original cells on save and open',()=>{
 const {deck,translation}=fixture('table');
 const saved=setLanguageVariant(deck,translation);
 assert.equal(getLanguageVariant(saved,'en').slides[0].body,'Area | Change\nEast | -2.5%\nWest | 0%');
 for(const row of [['East','2.5%'],['East','-2.5'],['East -2.5%',''],['East','-2.5%','']]){
  translation.slides[0].rows[0]=row;
  assert.throws(()=>setLanguageVariant(deck,translation),/numeric|table/);
 }
 saved.workflow.variants[0].slides[0].rows.reverse();
 assert.throws(()=>getLanguageVariant(saved,'en'),/numeric/);
});
test('AI edits can revise a heading but cannot silently replace a native dataset',()=>{
 const {deck}=fixture();
 const result=applyAIDesign(deck,{title:'來客變動',body:'new copy',design:{composition:'editorial',items:[]}},0);
 assert.equal(result.slides[0].title,'來客變動');
 assert.deepEqual(result.slides[0].design,deck.slides[0].design);
 assert.equal(result.slides[0].body,deck.slides[0].body);
});

test('structured edits preserve negative first cells and numeric year labels through the outline',async()=>{
 const {updateSlideBody}=await import('../core/design.js');
 const {updateOutline,redesignSlide,replaceWorkflowSlides}=await import('../core/workflow.js');
 const draft=adoptWorkflow(createDeck('Survey'));
 const table=placeDataSlide(draft,0,'Totals',sheetDesign('Delta,Period\n-40,Q1\n12,Q2','table'),true);
 const slide=table.slides[0];
 assert.throws(()=>updateSlideBody(slide,slide.body.replace('Q2','Q3')),/spreadsheet/);
 const plan=structuredClone(table.workflow.outline);
 plan[0].keyPoints[2]='12 | Q3';
 assert.throws(()=>updateOutline(table,{slides:plan}),/spreadsheet/);
 assert.throws(()=>redesignSlide(table,0,{composition:'editorial'}),/spreadsheet/);
 const chart=placeDataSlide(draft,0,'Survey',sheetDesign('Year,Rate\n2025,42%\n2026,34%','bar-chart'),true);
 const edit=structuredClone(chart.slides);
 edit[0].design.items[0]={label:'2024',detail:'43%',value:43};
 const changed=replaceWorkflowSlides(chart,edit);
 assert.equal(changed.slides[0].body,'2024：43%\n2026：34%');
 assert.deepEqual(changed.workflow.outline[0].keyPoints,['2024：43%','2026：34%']);
});
