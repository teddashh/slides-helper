import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import JSZip from 'jszip';
import {createDeck,createSlide} from '../core/deck.js';
import {writePowerPoint} from '../core/pptx-export.js';
import {iconDrawing} from '../lib/icon-pptx.js';
import themes from '../templates/themes.json' with {type:'json'};

test('PowerPoint reuses only identical vectors in the same slot and keeps page-local shape IDs',async()=>{
 const PptxGenJS=createRequire(import.meta.url)('pptxgenjs');
 const deck=createDeck('Service coverage');
 const changes=[{icon:'tabler-outline/map'},{color:'#004466'},{x:5},{y:5},{w:3},{h:5},{rotation:40}];
 const icons=Array.from({length:12},(_,index)=>({
  id:'icon-'+index,icon:'tabler-outline/book',color:'#773355',
  x:index*7,y:15,w:4,h:7,rotation:0
 }));
 deck.slides=[icons,icons,icons.map((icon,i)=>({...icon,...changes[i]}))].map(row=>({
  ...createSlide('Region','bullets'),icons:row
 }));
 let draws=0;
 const options={PptxGenJS,JSZip,themes,iconDrawing(...args){draws++;return iconDrawing(...args);}};
 const zip=await JSZip.loadAsync(await writePowerPoint(deck,options));
 assert.equal(draws,icons.length+changes.length);
 const page=await zip.file('ppt/slides/slide3.xml').async('string');
 assert.equal(page.match(/<p:grpSp>/g).length,icons.length);
 assert.doesNotMatch(page,/vector-icon-|undefined/);
 const ids=Array.from(page.matchAll(/<p:cNvPr id="(\d+)"/g),match=>match[1]);
 assert.equal(new Set(ids).size,ids.length);
 // Compare each vector against an independent export with no prior slides.
 const fresh=await JSZip.loadAsync(await writePowerPoint({...deck,slides:[deck.slides[2]]},options));
 const groups=xml=>xml.match(/<p:grpSp>[\s\S]*?<\/p:grpSp>/g);
 assert.deepEqual(groups(page),groups(await fresh.file('ppt/slides/slide1.xml').async('string')));
 assert.equal(draws,2*icons.length+changes.length);
});
