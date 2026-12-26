import test from 'node:test';
import assert from 'node:assert/strict';
import {startWorkflow,approveOutline,replaceWorkflowSlides} from '../core/workflow.js';
import {designSlide,composeSlide} from '../core/design.js';

test('pasted bullets preserve differences between a minus sign and a list marker',()=>{
 const slide={title:'Movement',body:'-10% readers\n- -5% visitors\n• 7% growth\n* expenses'};
 assert.deepEqual(designSlide(slide).items.map(i=>i.label),['-10% readers','-5% visitors','7% growth','expenses']);
 const source={title:'Required',priority:'must',text:'- 來客數 42 人\n- 回訪率 -20%'};
 const deck=approveOutline(startWorkflow({brief:'報告',sources:[source],targetLength:2}));
 assert.equal(deck.workflow.sourceCoverage[0].covered,true);
 const changed=structuredClone(deck.slides);
 changed[1].design.items[1].label='回訪率 20%';
 assert.equal(replaceWorkflowSlides(deck,changed).workflow.sourceCoverage[0].covered,false);
});
test('a negative plain-text value stays visible and an edit does not reattach a removed sign',()=>{
 const deck=approveOutline(startWorkflow({brief:'Survey\n-10% readers\n+50% visitors',targetLength:2}));
 const visible=composeSlide(deck.slides[1],{},1,2,deck.title).nodes.map(n=>n.text);
 assert.ok(visible.includes('-10% readers'));
 const changed=structuredClone(deck.slides);changed[1].design.items[0].label='10% readers';
 assert.equal(replaceWorkflowSlides(deck,changed).slides[1].body,'10% readers\n+50% visitors');
});
test('automatic notes keep headings and bullets together even when a proposal changes the order',()=>{
 const brief='# 2026 書站改造\n## 問題\n- 動線不清\n- 燈光太暗\n## 下一步\n- 增設指標\n- 新增閱讀燈\n## 本週數據\n來客數：42\n回訪率：-20%';
 const source=startWorkflow({brief,targetLength:0});
 assert.equal(source.title,'2026 書站改造');
 assert.equal(source.workflow.input.brief,brief);
 assert.equal(source.workflow.input.targetLength,4);
 for(const {slides} of source.workflow.proposals){
  assert.equal(slides.length,4);
  assert.deepEqual(slides.find(s=>s.title==='問題').keyPoints,['動線不清','燈光太暗']);
  assert.equal(slides.find(s=>s.title==='下一步').layout,'process');
 }
 assert.equal(source.workflow.proposals[1].slides[1].title,'本週數據');
 assert.equal(source.workflow.proposals[2].slides[1].title,'下一步');
 const deck=approveOutline(source);
 assert.deepEqual(deck.slides[3].design.items.map(i=>i.value),[42,-20]);
 assert.equal(deck.slides[3].design.composition,'metrics');
 assert.ok(deck.workflow.reports.every(r=>r.passed));
});
test('paste a title and short notes without duplicating the title or splitting timestamps',()=>{
 const brief='2026 年書站計畫\n現況：早上 09:30 開門\n做法：改善公告\n目標：提升 10%\n下一步：試行一個月';
 const deck=approveOutline(startWorkflow({brief,targetLength:0}));
 assert.equal(deck.slides[0].design.composition,'cover');
 assert.equal(deck.slides[0].title,'2026 年書站計畫');
 assert.ok(deck.slides.length>=2);
 assert.equal(deck.slides.slice(1).map(s=>s.body).join('\n'),brief.split('\n').slice(1).join('\n'));
 assert.equal(startWorkflow({brief,targetLength:1}).workflow.outline.length,1);
});
test('a report with paragraphs or many points keeps the entire submitted text in the editable body',()=>{
 for(const points of [['Day one.','Day two.','Day three.'],Array.from({length:15},(_,i)=>'Update '+(i+1))]){
  const deck=approveOutline(startWorkflow({brief:'Team update\n'+points.join('\n'),targetLength:'auto'}));
  assert.equal(deck.slides.slice(1).map(s=>s.body).join('\n'),points.join('\n'));
  assert.ok(deck.slides.slice(1).every(s=>s.design.items.length<=4));
 }
});
test('ordinary prose keeps requests, evidence and problems readable as separate claims',()=>{
 for(const [brief,request] of [
  ['這週完成新版報名表，已有 32 位讀者試用。手機上傳仍會失敗。下週三前會修好，請主管同意延後一週開放報名。','請主管同意延後一週開放報名。'],
  ['New volunteers spend their first shift searching for instructions. I propose a one-page guide. We can test it for $300. Please approve the pilot by Friday.','Please approve the pilot by Friday.']
 ]){
  const planned=startWorkflow({brief,targetLength:'auto'});
  const deck=approveOutline(planned);
  assert.ok(deck.slides.length>=3);
  assert.ok(deck.slides.at(-1).body.endsWith(request));
  assert.match(deck.slides.at(-1).title,/決定|Decision/);
  assert.equal(planned.workflow.proposals[2].slides[1].title,deck.slides.at(-1).title);
  assert.equal([deck.slides[0].title,...deck.slides.slice(1).map(s=>s.body)].join('').replace(/\s/g,''),brief.replace(/\s/g,''));
  assert.equal(approveOutline(startWorkflow({brief,targetLength:1})).slides.length,1);
 }
});
test('explicit labels and line breaks win over prose detection',()=>{
 const brief='Pilot\n## Notes\nWe need support. Please approve the budget.\n## Dates\nFriday';
 const deck=approveOutline(startWorkflow({brief,targetLength:0}));
 assert.deepEqual(deck.slides.map(s=>s.title),['Pilot','Notes','Dates']);
});
