import test from 'node:test';
import assert from 'node:assert/strict';
import themes from '../templates/themes.json' with {type:'json'};
import JSZip from 'jszip';
import {createRequire} from 'node:module';
import {createDeck} from '../core/deck.js';
import {writePowerPoint} from '../core/pptx-export.js';
import {exportPptx} from '../lib/pptx.js';

test('browser and server writers produce identical editable text, shapes and speaker notes',async()=>{
 const deck=createDeck('可編輯的資料');
 deck.slides[0].body='A table & summary';
 deck.slides[0].notes='Speaker only';
 const PptxGenJS=createRequire(import.meta.url)('pptxgenjs');
 const shared=await JSZip.loadAsync(await writePowerPoint(deck,{PptxGenJS,JSZip,themes}));
 const server=await JSZip.loadAsync(await exportPptx(deck));
 for(const file of ['ppt/slides/slide1.xml','ppt/notesSlides/notesSlide1.xml']){
  assert.equal(await shared.file(file).async('string'),await server.file(file).async('string'));
 }
});
