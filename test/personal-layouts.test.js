import test from 'node:test';
import assert from 'node:assert/strict';
import {approveOutline,startWorkflow} from '../core/workflow.js';
import {createDeck,createSlide} from '../core/deck.js';
import {layoutTemplate,readTemplate,planWithTemplate} from '../core/personal-layouts.js';

const themes=[{id:'editorial'},{id:'architecture'}];
const source=createDeck('PRIVATE deck title','architecture');
source.slides[0].notes='PRIVATE notes';
source.slides.push({...createSlide('PRIVATE title'),body:'PRIVATE text',design:{composition:'process',items:[{label:'PRIVATE label',detail:'PRIVATE evidence'}]}});
const target=startWorkflow({brief:'Books for everyone. Read. Learn. Share. Borrow books. Open a branch.',targetLength:4});

test('a portable template contains no source text, identifiers, pictures, notes or history',()=>{
 const template=layoutTemplate(source,themes);
 assert.deepEqual(template,{format:'slides-helper/layouts-v1',theme:'architecture',layouts:['cover','process']});
 assert.deepEqual(readTemplate(JSON.stringify(template),themes),template);
 for(const change of [{theme:'PRIVATE theme'},{layouts:['<script>']},{notes:'PRIVATE notes'},{layouts:[]},{layouts:Array(201).fill('quote')}]){
  assert.throws(()=>readTemplate(JSON.stringify({...template,...change}),themes));
 }
});
test('reuse applies a compatible sequence on the current outline while protecting images, pinned pages and sources',()=>{
 const template=layoutTemplate(source,themes);
 const draft=structuredClone(target);
 const [,second,third,last]=draft.workflow.outline;
 second.keyPoints=['Read','Share'];
 second.layout='editorial';second.pinned=false;
 third.pinned=true;third.layout='timeline';
 last.visual='image';last.layout='image';
 const next=planWithTemplate(draft,template);
 assert.equal(next.theme,'architecture');
 assert.equal(next.workflow.outline[1].layout,'process');
 assert.deepEqual(next.workflow.outline.slice(2),draft.workflow.outline.slice(2));
 assert.equal(second.layout,'editorial');
 assert.doesNotMatch(JSON.stringify(approveOutline(next)),/PRIVATE/);
 assert.deepEqual(next.workflow.input,draft.workflow.input);
 assert.throws(()=>planWithTemplate(approveOutline(next),template));
});
