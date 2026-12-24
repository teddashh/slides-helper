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
