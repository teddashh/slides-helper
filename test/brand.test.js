import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {XMLParser} from 'fast-xml-parser';
import {officeBrand} from '../core/office-brand.js';
import {createDeck,createSlide,validateDeck} from '../core/deck.js';
import {composeSlide} from '../core/design.js';
import {brandTheme} from '../core/brand.js';
import {exportPptx,importPptx} from '../lib/pptx.js';
import {selectExport} from '../core/export-selection.js';
import {voiceSignature} from '../core/voice-timeline.js';
import {finalizeWorkflow} from '../core/workflow.js';

const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAAYCAYAAACvKj4oAAAAYUlEQVR4AezYMQ4AIAhDUfT+d1YcmboW/IkMJgzQ5+SOiDO44i2Y+809LNjdFkEEzRPgiZoDyfEQlBGZNyBoDiTHQ1BGZN6AoDmQHA/BElHDC4IN0crIXwiuXHlqzf9VuwAAAP//b5oS2AAAAAZJREFUAwBXaDcxZ6Vm4wAAAABJRU5ErkJggg==';
const profile={name:'Paper',theme:'ink',background:'#FFFFFF',foreground:'#113355',accent:'#009988',font:'微軟正黑體',titlePt:30,bodyPt:16,captionPt:10,logo};
test('locked artwork, colors and point sizes survive edits, range export and native PPTX',async()=>{
 const d=createDeck('本季報告');d.brand=profile;d.slides.push({...createSlide('下一步'),body:'五個據點'});
 const saved=validateDeck(d);
 assert.equal(saved.theme,'ink');
 const theme=brandTheme({cover:'templates/assets/ink.png'},saved.brand);
 const scene=composeSlide(saved.slides[0],theme);
 assert.deepEqual(scene.nodes.filter(n=>n.image).map(n=>n.image),[logo]);
 assert.equal(scene.nodes.find(n=>n.edit==='title').size,40);
 const selected=selectExport(saved,'1-2');
 assert.deepEqual(selected.brand,profile);
 const zip=await JSZip.loadAsync(await exportPptx(selected));
 for(const i of [1,2]){
  const xml=await zip.file('ppt/slides/slide'+i+'.xml').async('string');
  assert.match(xml,/sz="3000"/);assert.match(xml,/typeface="微軟正黑體"/);
  assert.match(xml,/val="009988"/);assert.match(xml,/name="brand-logo"/);
  assert.match(xml,/noMove="1"/);assert.doesNotMatch(xml,/normAutofit/);
  assert.match(xml,i===1?/本季報告/:/五個據點/);
 }
 const media=zip.file(/^ppt\/media\/.+png$/);
 assert.equal(media.length,1);assert.equal(await media[0].async('base64'),logo.split(',')[1]);
 const palette=await zip.file('ppt/theme/theme1.xml').async('string');
 assert.match(palette,/<a:accent1><a:srgbClr val="009988"/);
 assert.notEqual(await voiceSignature(d,d.slides[0]),await voiceSignature({...d,brand:undefined},d.slides[0]));
});
test('reject invalid kits and flag overflow without changing brand sizes',()=>{
 const d=createDeck('過長文字'.repeat(55));
 for(const change of [{font:'a; color:red'},{logo:'https://invalid.example/'},{accent:'red'},{titlePt:'10'},{bodyPt:0},{logo:logo.slice(0,32)}]){
  assert.throws(()=>validateDeck({...d,brand:{...profile,...change}}),/brand/i);
 }
 assert.throws(()=>finalizeWorkflow({...d,brand:profile}));
});
test('repositioning a photo preserves editable text, plate and identity, including range export',async()=>{
 const deck=createDeck('原始標題');
 deck.brand=profile;
 const slide=deck.slides[0],photo={image:logo,x:400,y:180,w:224,h:96};
 slide.photo=photo;
 const selected=selectExport(deck,'1');
 assert.deepEqual(selected.slides[0].photo,photo);
 const scene=composeSlide(slide,brandTheme({},profile));
 assert.equal(scene.nodes.at(-1).asset,'brand-logo');
 assert.equal(scene.nodes.at(-2).asset,'photo');
 const zip=await JSZip.loadAsync(await exportPptx(selected));
 const xml=await zip.file('ppt/slides/slide1.xml').async('string');
 const picture=xml.match(/<p:pic>[^]*?<\/p:pic>/g).find(p=>p.includes('name="photo"'));
 assert.match(picture,/x="3810000" y="1714500"/);assert.doesNotMatch(picture,/noMove="1"/);
 assert.match(xml,/原始標題/);
 const sig=await voiceSignature(deck,slide);
 slide.photo.x=412;
 assert.notEqual(sig,await voiceSignature(deck,slide));
 for(const invalid of [{x:-1},{y:650},{h:0},{w:NaN},{image:'javascript:alert()'}]){
  slide.photo={...photo,...invalid};assert.throws(()=>validateDeck(deck),/photo/i);
 }
});
test('large caption standards leave room for the full page counter through three digits',()=>{
 for(const captionPt of [14,15,16]){
  const deck=createDeck('簡報');deck.brand={...profile,captionPt};
  deck.slides.push({...createSlide('決議'),body:'核准預算'});
  assert.ok(finalizeWorkflow(deck).finalized);
  const scene=composeSlide(deck.slides[1],brandTheme({},deck.brand),199,200,'簡報');
  const page=scene.nodes.find(n=>n.text==='200 / 200');
  assert.equal(page.size,captionPt/.75);
  assert.ok(page.w>=112&&page.y+page.h<=720);
 }
});
test('small branded body text is still content after an editable round trip',async()=>{
 const d=createDeck('Annual report');
 d.brand={...profile,titlePt:12,bodyPt:10,captionPt:16};
 Object.assign(d.slides[0],{layout:'bullets',title:'Proposal',body:'Visible cost 12000\nStaff 5'});
 const [slide]=(await importPptx(await exportPptx(d))).slides;
 assert.equal(slide.title,'Proposal');
 assert.equal(slide.body,'Visible cost 12000\nStaff 5');
});
test('transparent artwork has a clear cover area, with no stock page badge behind it',()=>{
 const slide=createSlide('Cover','title');
 slide.photo={image:logo,x:835,y:120,w:415,h:415};
 const scene=composeSlide(slide,brandTheme({},{...profile,theme:'editorial'}));
 assert.deepEqual(scene.nodes.filter(n=>n.decoration).map(n=>n.text),['01 / 01']);
});

test('reusable Office master preserves approved native styles and links the original media only once',async()=>{
 const d=createDeck('報刊');
 d.brand={...profile,titlePt:46,bodyPt:19,captionPt:13,name:'INTERNAL FRANCHISE'};
 d.slides[0].notes='DO NOT PLACE ON MASTER';
 const bytes=await exportPptx(d),zip=await JSZip.loadAsync(bytes);
 const source=await officeBrand('Brand.pptx',bytes,JSZip,XMLParser);
 const style={...d.brand};delete style.name;delete style.theme;
 assert.deepEqual(source.fields,style);
 const master=await zip.file('ppt/slideMasters/slideMaster1.xml').async('string');
 const layout=await zip.file('ppt/slideLayouts/slideLayout1.xml').async('string');
 assert.match(master,/name="brand-logo"/);
 assert.match(master,/type="ftr"/);
 assert.match(layout,/type="title"/);
 assert.match(layout,/type="body"/);
 assert.doesNotMatch(master+layout,/INTERNAL FRANCHISE|DO NOT PLACE ON MASTER/);
 assert.equal(zip.file(/^ppt\/media\/.+png$/).length,1);
 const page=await zip.file('ppt/slides/slide1.xml').async('string');
 assert.match(page,/showMasterSp="0"/);
 assert.match(page,/name="brand-logo"/);
 const palette=await zip.file('ppt/theme/theme1.xml').async('string');
 assert.match(palette,/script="Hant" typeface="微軟正黑體"/);
 assert.match(palette,/<a:ea typeface="微軟正黑體"/);
});
