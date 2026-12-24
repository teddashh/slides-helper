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
