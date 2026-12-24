import test from 'node:test';
import assert from 'node:assert/strict';
import themes from '../templates/themes.json' with {type:'json'};
import JSZip from 'jszip';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {imageSize} from 'image-size';
import {createDeck,createSlide} from '../core/deck.js';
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

test('repeated Atlas covers and sections share one full-resolution media part with independent placements',async()=>{
 const deck=createDeck('Atlas','atlas');
 for(let i=1;i<8;i++)deck.slides.push(createSlide('Section '+i,'section'));
 const art=await readFile(new URL('../templates/assets/atlas.png',import.meta.url));
 let loads=0;
 const loadImage=async name=>{
  loads++;assert.equal(name,'templates/assets/atlas.png');
  return {data:'data:image/png;base64,'+art.toString('base64'),dimensions:imageSize(art)};
 };
 const PptxGenJS=createRequire(import.meta.url)('pptxgenjs');
 const bytes=await writePowerPoint(deck,{PptxGenJS,JSZip,themes,loadImage});
 assert.equal(loads,1);
 assert.ok(bytes.length<art.length*1.2,'PowerPoint stores the artwork only once');
 const zip=await JSZip.loadAsync(bytes);
 const media=zip.file(/^ppt\/media\/[^/]+$/);
 assert.equal(media.length,1);
 assert.ok(art.equals(await media[0].async('nodebuffer')));
 for(let i=1;i<=deck.slides.length;i++){
  const slide=await zip.file('ppt/slides/slide'+i+'.xml').async('string');
  const rels=await zip.file('ppt/slides/_rels/slide'+i+'.xml.rels').async('string');
  const rid=slide.match(/<a:blip r:embed="([^"]+)"/)[1];
  assert.ok(rels.includes('Id="'+rid+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="'+media[0].name.replace('ppt/','../')+'"'));
  assert.match(slide,/<p:pic>[\s\S]*?<a:ext cx="12192000" cy="6858000"/);
  assert.ok(slide.includes(deck.slides[i-1].title));
 }
});
