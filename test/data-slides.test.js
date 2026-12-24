import test from 'node:test';
import assert from 'node:assert/strict';
import {validateDesign,composeSlide} from '../core/design.js';

test('native object intent tags just the data marks, preserving heading, legend and footer',()=>{
 for(const design of [
  {composition:'table',columns:['Site','Change'],rows:[['Main','-7'],['Annex','0']]},
  {composition:'bar-chart',items:[{label:'Main',value:-7,detail:'-7%'},{label:'Annex',value:0,detail:'0%'}]}
 ]){
  const slide={title:'Traffic',layout:'bullets',body:'',design:{...design,nativeData:true,summary:'Monthly change'}};
  const scene=composeSlide(slide);
  assert.equal(scene.source.nativeData,true);
  assert.equal(scene.nodes.filter(n=>n.dataObject===design.composition).length,1);
  assert.ok(scene.nodes.some(n=>n.dataObject==='part'));
  for(const text of ['Traffic','Monthly change','01 / 01'])assert.ok(scene.nodes.some(n=>!n.dataObject&&n.text===text));
  assert.ok(!validateDesign(design).nativeData);
 }
});
test('legacy shapes stay available for unsupported or inconsistent native data',()=>{
 const chart=items=>validateDesign({composition:'bar-chart',nativeData:true,items});
 const item={label:'Books',value:2,detail:'2'};
 for(const pair of [[],[item,{...item,detail:'2%'}],[{...item,label:' '}],[{...item,detail:'-2'}],[{...item,value:undefined}],[{...item,detail:'N/A'}]]){
  assert.equal(chart(pair).nativeData,undefined);
 }
 assert.equal(validateDesign({composition:'table',nativeData:true,columns:['a','b'],rows:[['1']]}).nativeData,undefined);
});
