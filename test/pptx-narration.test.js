import test from 'node:test';
import assert from 'node:assert/strict';
import {wavDurationMs} from '../core/pptx-narration.js';

function recording(frames=16000,rate=16000,channels=1){
 const data=Buffer.alloc(44+frames*channels*2);
 data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);
 data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(channels,22);
 data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*channels*2,28);
 data.writeUInt16LE(channels*2,32);data.writeUInt16LE(16,34);data.write('data',36);
 data.writeUInt32LE(data.length-44,40);data.writeInt16LE(500,44);
 return new Uint8Array(data);
}

test('narration duration comes from complete PCM frames including sliced arrays',()=>{
 assert.equal(wavDurationMs(recording()),1000);
 const stereo=recording(66180,44100,2),wrapped=new Uint8Array(stereo.length+13);
 wrapped.set(stereo,10);
 assert.equal(wavDurationMs(wrapped.subarray(10,-3)),1501);
});
test('reject malformed, truncated, mislabeled and unsupported audio before export',()=>{
 for(const audio of [null,'audio',new Uint8Array(44),recording().subarray(0,-1),recording(20,4000),recording(60,8000,3)]){
  assert.throws(()=>wavDurationMs(audio),/WAV/);
 }
 for(const offset of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
  const audio=recording();
  audio[offset]^=1;
  assert.throws(()=>wavDurationMs(audio),/WAV/);
 }
});

import {createRequire} from 'node:module';
import JSZip from 'jszip';
import {createDeck,createSlide} from '../core/deck.js';
import {writePowerPoint} from '../core/pptx-export.js';

const PptxGenJS=createRequire(import.meta.url)('pptxgenjs');
function sample(){
 const deck=createDeck('Demo');
 deck.slides.push(createSlide('Manual page'),createSlide('Closing'));
 deck.slides[0].notes='private script';
 deck.slides[0].drawings=[{color:'#B35A00',width:5,points:[{t:125,x:0,y:0},{t:150,x:.5,y:.5},{t:570,x:1,y:.5}]}];
 return deck;
}
const first={wav:recording(),durationMs:1000};
const narrated={pages:[first,null,{wav:recording(20000),durationMs:1250}],autoAdvance:true};
const render=async(deck,narration)=>JSZip.loadAsync(await writePowerPoint(deck,{JSZip,PptxGenJS,themes:[],narration}));
const slide=(zip,i)=>zip.file('ppt/slides/slide'+i+'.xml').async('string');

test('embedded audio and timed ink share a slide clock, with silent pages staying manual',async()=>{
 const deck=sample(),zip=await render(deck,narrated);
 const xml=await slide(zip,1),silent=await slide(zip,2),last=await slide(zip,3);
 assert.match(xml,/<p:transition[^>]*advTm="430"><p:cut\/>/); // 570 ms of ink + 430 ms remaining
 assert.match(await zip.file('ppt/presProps.xml').async('string'),/<p:showPr showNarration="1" useTimings="1"/);
 assert.match(last,/<p:transition[^>]*advTm="1250"/);
 assert.doesNotMatch(silent,/advTm=|<p:audio|<a:audioFile|playFrom/);
 assert.match(await zip.file('[Content_Types].xml').async('string'),/Extension="wav" ContentType="audio\/wav"/);
 for(const page of [1,3]){
  const source=await slide(zip,page);
  const links=await zip.file('ppt/slides/_rels/slide'+page+'.xml.rels').async('string');
  const audio=source.match(/<a:audioFile r:link="(\w+)"/)[1];
  const embedded=source.match(/<p14:media .*?r:embed="(\w+)"/)[1];
  for(const [id,type] of [[audio,'audio'],[embedded,'media']]){
   const target=links.match(new RegExp('<Relationship Id="'+id+'" Type="[^"]+/'+type+'" Target="\\.\\./media/([^"]+)"'))[1];
   assert.deepEqual(await zip.file('ppt/media/'+target).async('uint8array'),narrated.pages[page-1].wav);
  }
  assert.match(source,/<p:audio isNarration="1">/);
  assert.match(source,/<p:cmd type="call" cmd="playFrom\(0\.0\)">/);
  assert.match(source,/<p:cond evt="onBegin" delay="0"><p:tn val="2"\/>/);
  assert.doesNotMatch(await zip.file('ppt/notesSlides/notesSlide'+page+'.xml').async('string'),/private script/);
  const ids=[...source.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const [,id] of source.matchAll(/<p:spTgt spid="(\d+)"/g))assert.ok(ids.includes(id));
  const times=[...source.matchAll(/<p:cTn id="(\d+)"/g)].map(m=>m[1]);
  assert.equal(new Set(times).size,times.length);
 }
 assert.match(xml,/<a:srgbClr val="B35A00"/);
 assert.match(xml,/<p:cond delay="150"/);assert.match(xml,/<p:cond delay="570"/);
 assert.equal(xml.match(/<p:set>/g).length,2);
 assert.equal(deck.slides[0].notes,'private script');
});

test('manual narration, ink without audio, and ordinary exports remain independent',async()=>{
 const deck=sample();
 const manual=await slide(await render(deck,{...narrated,autoAdvance:false}),1);
 assert.match(manual,/<p:audio/);assert.doesNotMatch(manual,/advTm=/);
 const ink=await slide(await render(deck,{...narrated,pages:[null,null,null]}),1);
 assert.match(ink,/<p:set>/);assert.doesNotMatch(ink,/advTm=|<p:audio/);
 const ordinary=await render(deck);
 assert.doesNotMatch(await slide(ordinary,1),/<p:timing|<p:audio|<p:transition|B35A00/);
 assert.match(await ordinary.file('ppt/notesSlides/notesSlide1.xml').async('string'),/private script/);
 assert.equal(ordinary.file(/\.wav$/).length,0);
});

test('long, dense drawings keep every point with a bounded number of appearances',async()=>{
 const deck=sample(),drawing=deck.slides[0].drawings[0];
 drawing.points=Array.from({length:20000},(_,i)=>({x:i/20000,y:.5,t:i*51}));
 const xml=await slide(await render(deck,narrated),1);
 assert.ok(xml.match(/<p:set>/g).length<=320);
 assert.ok(xml.match(/<a:lnTo>/g).length>=19999);
 assert.match(xml,/<p:transition[^>]*advTm="200"/); // dwell after final ink
});

test('inconsistent clip metadata never produces a silently mistimed deck',async()=>{
 for(const narration of [{pages:[first]}, {...narrated,autoAdvance:'false'},
  {...narrated,pages:[null,undefined,null]},{...narrated,pages:[null,{...first,durationMs:8000},null]}]){
  await assert.rejects(render(sample(),narration),/narration/i);
 }
});

test('broad highlights use translucent flat joins in the native timeline without changing pen or ordinary exports',async()=>{
 const deck=sample();
 const pen=deck.slides[0].drawings[0];
 const marker={...pen,tool:'highlighter',width:32,color:'#ffdf27'};
 deck.slides[0].drawings.push(marker);
 const xml=await slide(await render(deck,narrated),1);
 assert.equal(xml.match(/<a:ln w="243840" cap="flat"><a:solidFill><a:srgbClr val="ffdf27"><a:alpha val="40000"\/><\/a:srgbClr>/g)?.length,2);
 assert.match(xml,/<a:ln w="38100" cap="rnd"><a:solidFill><a:srgbClr val="B35A00"\/>/);
 assert.equal(xml.match(/<p:cond delay="570"/g).length,2);
 assert.doesNotMatch(await slide(await render(deck),1),/ffdf27|B35A00/);
 for(const outOfBounds of [{...marker,width:33},{...pen,width:21},{...marker,tool:'unknown'}]){
  deck.slides[0].drawings=[outOfBounds];
  await assert.rejects(render(deck,narrated),/Drawing/);
 }
});
test('only inked spreadsheet slides pin data geometry to their spoken coordinates',async()=>{
 for(const design of [
  {composition:'bar-chart',columns:['Site','Value'],items:[{label:'Harbor',detail:'25%',value:25}]},
  {composition:'table',columns:['Site','Value'],rows:[['Harbor','25%']]}
 ]){
  const deck=sample();
  for(const item of deck.slides){item.layout='bullets';item.design={...design,nativeData:true};}
  const object=design.composition==='table'?/<a:tbl>/:/<c:chart /;
  const plain=await render(deck,undefined),show=await render(deck,narrated);
  assert.match(await slide(plain,1),object);
  assert.match(await slide(show,2),object);
  assert.match(await slide(show,3),object);
  const page=await slide(show,1);
  assert.doesNotMatch(page,object);
  assert.match(page,/<a:t>25%<\/a:t>/);assert.match(page,/<a:t>Harbor<\/a:t>/);
 }
});
