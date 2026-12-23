import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {createDeck} from '../core/deck.js';
import {composeSlide,designSlide} from '../core/design.js';
import {ICONS,iconSVG} from '../core/icons.js';
import {iconDrawing} from '../lib/icon-pptx.js';
import {exportPptx,importPptx} from '../lib/pptx.js';

test('all shipped icons convert to editable DrawingML without external image dependencies',async()=>{
 for(const icon of ICONS){
  const drawing=iconDrawing(await iconSVG(icon.id,'#123456'),{icon:icon.id,x:10,y:20,w:64,h:64},1000);
  assert.match(drawing,/<a:custGeom>/,icon.id);assert.doesNotMatch(drawing,/<p:pic>|r:embed|NaN|Infinity/,icon.id);
 }
});
test('PPTX exports editable chart bars and grouped recolorable icons, with source text and notes',async()=>{
 const deck=createDeck('來源資料');const slide=deck.slides[0];
 slide.layout='bullets';slide.body='第一組：12\n第二組：-4';slide.notes='這是輸入的測試資料。';slide.design=designSlide(slide,'bar-chart');
 slide.icons=[{id:'icon-a',icon:'tabler-outline/briefcase',x:85,y:8,w:8,h:14,color:'#123456',rotation:15}];
 const buffer=await exportPptx(deck),zip=await JSZip.loadAsync(buffer),xml=await zip.file('ppt/slides/slide1.xml').async('string');
 assert.match(xml,/<p:grpSp>/);assert.match(xml,/<a:custGeom>/);assert.match(xml,/123456/);assert.match(xml,/rot="900000"/);assert.match(xml,/第一組/);assert.match(xml,/>-4</);
 assert.equal(zip.file(/ppt\/media/).length,0);
 assert.equal((await importPptx(buffer)).slides[0].notes,slide.notes);
});
test('diagram legends preserve every supplied label and detail',()=>{
 for(const composition of ['hub','cycle']){
  const slide={title:'關係',body:'第一項：必須保留甲\n第二項：必須保留乙\n第三項：必須保留丙',layout:'bullets'};
  const design=designSlide(slide,composition),scene=composeSlide({...slide,design});
  for(const item of design.items){assert.ok(scene.nodes.some(n=>n.type==='text'&&n.text===item.label));assert.ok(scene.nodes.some(n=>n.type==='text'&&n.text===item.detail));}
 }
});

test('neutral confidentiality footer survives design validation and appears in the rendered scene',()=>{
 const deck=createDeck('Public project');deck.slides[0].design={...designSlide(deck.slides[0],'cover'),footer:'Confidential'};
 const scene=composeSlide(deck.slides[0]);assert.ok(scene.nodes.some(n=>n.type==='text'&&n.text==='Confidential'&&n.y===680));
});

test('legacy long paragraphs and many lines remain renderable without discarding their content',()=>{
 for(const body of ['完整內容'.repeat(1200),Array.from({length:100},(_,i)=>'來源第'+i+'項').join('\n')]){
  const slide={title:'Legacy',body,layout:'bullets'};const design=designSlide(slide);const recovered=design.items.map(item=>item.label+item.detail).join('');
  assert.equal(recovered,body);assert.doesNotThrow(()=>composeSlide(slide));
 }
});
test('image treatments protect the source and place editable text outside the PowerPoint picture',async()=>{
 const deck=createDeck('Reading space');const slide=deck.slides[0];
 slide.body='A quiet place';slide.design=designSlide(slide,'image');
 slide.design.image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
 const locations=new Set();
 for(const pictureLayout of ['left','right','portrait','panorama']){
  slide.design.pictureLayout=pictureLayout;
  const {nodes}=composeSlide(slide),image=nodes.find(n=>n.type==='image');
  locations.add([image.x,image.y,image.w,image.h].join(','));
  assert.equal(image.fit,'contain');
  for(const text of nodes.filter(n=>n.type==='text')){
   assert.ok(text.x+text.w<=image.x||image.x+image.w<=text.x||text.y+text.h<=image.y||image.y+image.h<=text.y);
  }
  const zip=await JSZip.loadAsync(await exportPptx(deck));
  const xml=await zip.file('ppt/slides/slide1.xml').async('string');
  assert.match(xml,/<p:pic>/);assert.match(xml,/A quiet place/);
 }
 assert.equal(locations.size,4);
 slide.design.pictureLayout='unknown';assert.throws(()=>composeSlide(slide),/picture layout/i);
});
