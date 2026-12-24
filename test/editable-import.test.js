import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import JSZip from 'jszip';
import {editRegion} from '../core/deck.js';
import {createApp} from '../server.js';
import {visualImportAvailable,importVisualPptx} from '../lib/visual-import.js';
import {exportPptx,readPowerPoint} from '../lib/pptx.js';

const PowerPoint=createRequire(import.meta.url)('pptxgenjs');
async function budget(){
  const pptx=new PowerPoint();
  pptx.layout='LAYOUT_4x3';
  const page=pptx.addSlide();
  page.addText('Quarterly 目標',{x:1,y:1,w:8,h:1,objectName:'slide-title',bold:true,color:'123456',fontSize:32});
  page.addText('37%',{x:1,y:2,w:3,h:.5,fontSize:22,align:'right'});
  page.addTable([['項目','金額'],['甲','0045'],['乙','18']],{x:1,y:3,w:8,h:2,fontSize:16,fill:{color:'FFC954'}});
  page.addText('Angled',{x:1,y:6,w:3,h:.5,rotate:15});
  page.addNotes('Only in presenter');
  pptx.addSlide().addText('Original design',{x:2,y:2,w:6,h:2,rotate:90});
  return pptx.write({outputType:'nodebuffer'});
}

test('editable HTTP import separates text and table cells, retains locked art and survives SQLite, export and rendering',async t=>{
  if(!await visualImportAvailable())return t.skip('Requires LibreOffice and Poppler');
  const server=createApp({database:':memory:'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  const original=await budget();
  const response=await fetch(base+'import/pptx?mode=editable',{method:'POST',body:original});
  assert.equal(response.status,200);
  const deck=await response.json();
  const [slide,locked]=deck.slides;
  assert.equal(slide.regions.length,8);
  assert.equal(slide.lockedRegions,1);
  assert.equal(slide.regions[0].role,'title');
  assert.equal(slide.regions[0].color,'#123456');
  assert.equal(slide.regions[0].bold,true);
  assert.ok(slide.regions[0].x>=160,'letterbox offset retained');
  assert.equal(slide.regions[1].align,'right');
  assert.equal(slide.notes,'Only in presenter');
  assert.deepEqual(slide.regions.filter(r=>r.role==='cell').map(r=>r.text),['項目','金額','甲','0045','乙','18']);
  assert.deepEqual(locked.regions,[]);
  const visual=await importVisualPptx(original);
  assert.notEqual(slide.image,visual.slides[0].image);
  assert.equal(locked.image,visual.slides[1].image);
  assert.equal(visual.slides[0].regions,undefined);
  deck.slides[0]=editRegion(slide,5,'512');
  const save=await fetch(base+'decks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(deck)});
  assert.equal(save.status,201);
  const saved=await (await fetch(base+'decks/'+deck.id)).json();
  assert.deepEqual(saved.slides,deck.slides);
  const edited=await exportPptx(saved);
  const zip=await JSZip.loadAsync(edited),page=await zip.file('ppt/slides/slide1.xml').async('string');
  assert.match(page,/<a:t>512<\/a:t>/);
  assert.match(page,/Quarterly 目標/);
  assert.match(page,/<p:pic>/);
  assert.doesNotMatch(page,/0045|Angled|Only in presenter/);
  const proof=await importVisualPptx(edited);
  assert.notEqual(proof.slides[0].image,slide.image);
  assert.equal(proof.slides[0].notes,slide.notes);
});

test('import does not flatten rich text, transparent runs or rotated content into visible overlays',async()=>{
  const pptx=new PowerPoint();
  const page=pptx.addSlide();
  const box={x:1,y:1,w:5,h:1,fontSize:18};
  page.addText('Budget',box);
  page.addText([{text:'Revenue',options:{bold:true}},{text:' 2026',options:{bold:false}}],{...box,y:2});
  page.addText('Faint',{...box,y:3,transparency:90,color:'000000'});
  page.addText('Rotated',{...box,y:4,rotate:90});
  const {zip,layers}=await readPowerPoint(await pptx.write({outputType:'nodebuffer'}),true);
  assert.deepEqual(layers[0].regions.map(r=>r.text),['Budget']);
  assert.equal(layers[0].lockedRegions,3);
  const background=await zip.file('ppt/slides/slide1.xml').async('string');
  assert.doesNotMatch(background,/Budget/);
  for(const content of ['Revenue','Faint','Rotated'])assert.ok(background.includes(content));
});
