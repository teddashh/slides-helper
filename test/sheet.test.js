import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck} from '../core/deck.js';
import {adoptWorkflow,restoreSlideVersion} from '../core/workflow.js';
import {sheetDesign,formatSheet,placeDataSlide} from '../core/sheet.js';

test('spreadsheet paste preserves CSV escapes, blanks and zero-padded table cells',()=>{
 const input='\uFEFFBranch,Note,Value\r\n"West, A",,0042\r\n"East ""B""",,0\r\n';
 const d=sheetDesign(input,'table');
 assert.deepEqual(d.rows,[['West, A','','0042'],['East "B"','','0']]);
 assert.deepEqual(sheetDesign(formatSheet(d),'table'),d);
 assert.equal(d.nativeData,true);
});
test('signed percentages and grouped numbers retain numeric meaning without mixing units',()=>{
 const chart=sheetDesign('地區\t變動\n北\t-12.50%\n南\t0%\n東\t25％','bar-chart');
 assert.deepEqual(chart.items.map(x=>x.value),[-12.5,0,25]);
 assert.deepEqual(sheetDesign(formatSheet(chart),'bar-chart'),chart);
 assert.equal(sheetDesign('site,total\nA,"1,270"','bar-chart').items[0].value,1270);
 for(const raw of ['A,B\nx,3%\ny,45','A,B\nx,NaN','A,B\nx,','A,B\nx,12,,','A,B\n,23','A,B\nx,=1+1','A,B\nx,23\ny,25 units','a,b\n"unfinished,2','A,B\n'+('label,1\n').repeat(11)])assert.throws(()=>sheetDesign(raw,'bar-chart'));
});
test('insert a data slide or replace a page with a restorable snapshot, keeping the original intact',()=>{
 const source=createDeck('Original');source.slides[0].notes='script';
 const deck=adoptWorkflow(source);
 const data=sheetDesign('Site,Count\nEast,200\nWest,31','bar-chart');
 const added=placeDataSlide(deck,0,'Counts',data,false);
 assert.deepEqual(added.slides[0],deck.slides[0]);assert.equal(added.slides[1].notes,'');
 assert.equal(added.workflow.outline[1].layout,'bar-chart');
 const changed=placeDataSlide(deck,0,'Counts',data,true);
 assert.equal(changed.slides[0].notes,'script');
 const prior=changed.workflow.versions[deck.slides[0].id].at(-1);
 assert.deepEqual(restoreSlideVersion(changed,0,prior.id).slides,deck.slides);
 assert.equal(deck.slides[0].title,'Original');
});
