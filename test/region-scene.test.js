import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composeSlide} from '../core/design.js';
import {createDeck,editRegion} from '../core/deck.js';
import {deliveryReports} from '../core/workflow.js';

test('a number on the original background fits its box and a clipped edit blocks delivery',()=>{
 const deck=createDeck('Summary');
 const box={role:'cell',text:'49',original:'42',x:12,y:140,w:104,h:31,size:46.3,font:'Arial',color:'#000099',bold:true,align:'right'};
 Object.assign(deck.slides[0],{image:'data:image/jpeg;base64,/9j/',regions:[box]});
 const {nodes}=composeSlide(deck.slides[0]);
 assert.deepEqual(nodes.map(n=>n.type),['image','text']);
 assert.equal(nodes[1].regionIndex,0);
 assert.equal(nodes[1].text,'49');
 assert.equal(nodes[1].align,'right');
 assert.equal(nodes[1].color,box.color);
 assert.ok(nodes[1].size<=25);
 assert.ok(deliveryReports(deck)[0].passed);
 deck.slides[0]=editRegion(deck.slides[0],0,'a'.repeat(1900));
 assert.equal(deliveryReports(deck)[0].passed,false);
});

import {adoptWorkflow,setLanguageVariant,getLanguageVariant,revisePlannedSlide,redesignSlide} from '../core/workflow.js';
import {prepareWorkflowRequest} from '../lib/workflow-generation.js';

test('translations and outline titles change visible areas without sending superseded text to models',()=>{
 const data=createDeck('Survey');
 Object.assign(data.slides[0],{title:'Survey',body:'Visitors\n42',image:'data:image/jpeg;base64,/9j/',
  regions:['Survey','Visitors','42'].map((text,i)=>({role:i?'cell':'title',original:'Secret before correction',text,
   x:10,y:80*i,w:290,h:60,size:23,font:'Arial',bold:false,align:'left',color:'#222222'}))});
 const deck=adoptWorkflow(data),slide=deck.slides[0],plan=deck.workflow.outline[0];
 const request=prepareWorkflowRequest({deck,stage:'translate',language:'zh',prompt:'Translate'});
 assert.doesNotMatch(request.content,/Secret before correction/);
 const variant={title:'調查',language:'zh',slides:[{id:slide.id,title:'調查',body:'訪客\n42',notes:''}]};
 const zh=getLanguageVariant(setLanguageVariant(deck,variant),'zh');
 assert.deepEqual(zh.slides[0].regions.map(r=>r.text),['調查','訪客','42']);
 assert.equal(slide.regions[0].text,'Survey');
 const renamed=revisePlannedSlide(slide,plan,{...plan,title:'Poll'},deck.workflow.input);
 assert.equal(renamed.regions[0].text,'Poll');
 variant.slides[0].body='42\n訪客';
 assert.throws(()=>setLanguageVariant(deck,variant),/numeric evidence/);
 variant.slides[0].body='訪客 42';
 assert.throws(()=>setLanguageVariant(deck,variant),/line breaks/);
 assert.throws(()=>redesignSlide(deck,0),/reflow/i);
});
