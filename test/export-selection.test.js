import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {createDeck,createSlide,validateDeck,ValidationError} from '../core/deck.js';
import {parsePageRange,selectExport} from '../core/export-selection.js';
import {exportPptx,importPptx} from '../lib/pptx.js';

test('page ranges use the original slide order and reject ambiguous, missing and out-of-bounds ranges',()=>{
 assert.deepEqual(parsePageRange(' 3 - 5, 1, 4 ',5),[1,3,4,5]);
 assert.deepEqual(parsePageRange('１，３–４',4),[1,3,4]);
 for(const range of ['',null,'1-','1,','0','4-2','2-6','1.5','2,,4','-1','1e2','999999999999999']){
  assert.throws(()=>parsePageRange(range,5),ValidationError);
 }
});

function fixture(){
 const deck=createDeck('Quarterly & annual');
 deck.slides=Array.from({length:5},(_,i)=>({...createSlide('Page '+(i+1)),body:'Body '+(i+1),notes:'Confidential '+(i+1),
   sections:[{kind:'demo',id:'demo',script:'Rehearsal script',title:'Private demo',duration:60}]}));
 return deck;
}

test('audience copies strip working data before transport and keep full-deck slide titles and numbers',async()=>{
 const deck=fixture(),full=await JSZip.loadAsync(await exportPptx(deck));
 deck.workflow={input:{sources:[{text:'Private source'}]},versions:[{notes:'Older draft'}]};
 deck.slides[1].participant='Audience list';
 const snapshot=structuredClone(deck);
 const copy=selectExport(deck,'2,4-5');
 assert.deepEqual(deck,snapshot);
 assert.deepEqual(copy.exportPages,{pages:[2,4,5],total:5});
 assert.equal(validateDeck(copy).exportPages,undefined);
 assert.doesNotMatch(JSON.stringify(copy),/Confidential|Rehearsal|Private|Older draft|Audience list|Page [13]|Body [13]|workflow|sections/);
 const bytes=await exportPptx(copy),zip=await JSZip.loadAsync(bytes);
 assert.deepEqual((await importPptx(bytes)).slides.map(s=>s.notes),['','','']);
 for(const [index,page] of copy.exportPages.pages.entries()){
  const tree=async(archive,n)=>(await archive.file('ppt/slides/slide'+n+'.xml').async('string')).split('<p:spTree>')[1];
  assert.equal(await tree(zip,index+1),await tree(full,page));
 }
 for(const file of zip.file(/\.xml$/))assert.doesNotMatch(await file.async('string'),/Confidential|Rehearsal|Private|Page [13]|Body [13]/);
});
test('speaker copies explicitly include only selected speaker notes, never rehearsal sections or historical region text',async()=>{
 const deck=fixture();
 deck.slides[1].image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
 deck.slides[1].regions=[{text:'Visible',original:'Prior region',role:'text',font:'Arial',color:'#222222',x:50,y:20,w:120,h:50,size:16,bold:false,align:'left'}];
 const copy=selectExport(deck,'2',{includeNotes:true});
 assert.doesNotMatch(JSON.stringify(copy),/Confidential [13]|Rehearsal|Private|Prior region/);
 assert.equal((await importPptx(await exportPptx(copy))).slides[0].notes,'Confidential 2');
 assert.equal(selectExport(deck,'2',{includeNotes:'false'}).slides[0].notes,'');
});
test('export metadata cannot provide invalid page counts, duplicates, or extra page labels',async()=>{
 const deck=selectExport(fixture(),'1,4');
 for(const exportPages of [null,{pages:[1],total:5},{pages:[1,1],total:5},{pages:[4,1],total:5},{pages:[1,'4'],total:5},{pages:[1,6],total:5},{pages:[1,2],total:201}]){
  await assert.rejects(exportPptx({...deck,exportPages}),ValidationError);
 }
});
