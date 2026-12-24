import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {XMLValidator} from 'fast-xml-parser';
import {createDeck,createSlide} from '../core/deck.js';
import {exportPptx,importPptx} from '../lib/pptx.js';

async function xml(zip,path){
 const text=await zip.file(path).async('string');
 assert.equal(XMLValidator.validate(text),true,path);
 return text;
}
const table={composition:'table',columns:['Branch','Loans'],rows:[['東區 & <West>','0'],['=SUM(A1)','12.30']]};
const chart={composition:'bar-chart',columns:['Branch <A> & B','X-Axis & %'],items:[
 {label:'=1+2 & <Asia>',detail:'32.50%',value:32.5},
 {label:'美洲',detail:'-4.5％',value:-4.5},
 {label:'Europe',detail:'0%',value:0},
 {label:'North',detail:'11.20%',value:11.2}
]};

test('native tables replace cell shapes and retain editable titles, icons, summary, footer and notes',async()=>{
 const deck=createDeck('Circulation'),slide=deck.slides[0];
 slide.design={...table,nativeData:true,summary:'Branch totals',footer:'Internal'};
 slide.notes='Speaker only';
 slide.icons=[{id:'icon-a',icon:'tabler-outline/briefcase',x:85,y:8,w:8,h:14,color:'#123456',rotation:15}];
 const bytes=await exportPptx(deck),zip=await JSZip.loadAsync(bytes);
 const page=await xml(zip,'ppt/slides/slide1.xml');
 assert.equal(page.match(/<a:tbl>/g)?.length,1);
 assert.match(page,/name="slides-helper-native-table"/);
 assert.equal(page.match(/<a:tr /g)?.length,3);
 assert.equal(page.match(/<a:tc[ >]/g)?.length,6);
 assert.equal(page.match(/東區 &amp; &lt;West&gt;/g)?.length,1);
 assert.match(page,/<a:t>=SUM\(A1\)<\/a:t>/);
 assert.match(page,/<a:t>12\.30<\/a:t>/);
 assert.match(page,/<p:ph type="title"/);
 assert.match(page,/name="slides-helper-data-summary"/);
 const ids=[...page.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size,'every Office shape needs a unique id');
 assert.match(page,/Branch totals/);assert.match(page,/Internal/);assert.match(page,/<p:grpSp>/);
 assert.equal((await importPptx(bytes)).slides[0].notes,slide.notes);
});

test('horizontal native charts embed matching, editable, correctly typed Excel data per slide',async()=>{
 const deck=createDeck('Growth','swiss');
 deck.slides[0].design={...chart,nativeData:true};
 deck.slides.push({...createSlide('Counts'),design:{composition:'bar-chart',nativeData:true,items:[{label:'North',value:-12.3,detail:'-12.30'}]}});
 const bytes=await exportPptx(deck),zip=await JSZip.loadAsync(bytes);
 assert.equal((await importPptx(bytes)).slides.length,2);
 for(const [index,expected] of [[1,['0.325','-0.045','0','0.112']],[2,['-12.3']]]){
  const page=await xml(zip,`ppt/slides/slide${index}.xml`);
  assert.match(page,/<c:chart /);assert.match(page,/name="slides-helper-native-bar"/);
  assert.doesNotMatch(page,/Europe|North/);
  const rels=await xml(zip,`ppt/slides/_rels/slide${index}.xml.rels`);
  const name=rels.match(/charts\/(chart\d+\.xml)/)[1];
  const part=await xml(zip,'ppt/charts/'+name);
  assert.match(part,/<c:barDir val="bar"/);assert.match(part,/B72B22/);
  assert.match(part,/<c:externalData /);
  const format=index===1?'0.00%':'0.00';
  assert.ok(part.includes('<c:formatCode>'+format+'</c:formatCode>'));
  const cache=part.match(/<c:numCache>([\s\S]*?)<\/c:numCache>/)[1];
  assert.deepEqual([...cache.matchAll(/<c:v>(.*?)<\/c:v>/g)].map(m=>m[1]),expected);
  const links=await xml(zip,'ppt/charts/_rels/'+name+'.rels');
  const path=links.match(/(embeddings\/[^"]+\.xlsx)/)[1];
  const workbook=await JSZip.loadAsync(await zip.file('ppt/'+path).async('uint8array'));
  const sheet=await xml(workbook,'xl/worksheets/sheet1.xml');
  assert.doesNotMatch(sheet,/<f[ >]/);
  assert.deepEqual([...sheet.matchAll(/<c r="B\d+" s="\d+"><v>(.*?)<\/v>/g)].map(m=>m[1]),expected);
  assert.ok((await xml(workbook,'xl/styles.xml')).includes('formatCode="'+format+'"'));
  assert.ok((await xml(workbook,'xl/tables/table1.xml')).includes('ref="A1:B'+(expected.length+1)+'"'));
  if(index===1){
   assert.match(part,/=1\+2 &amp; &lt;Asia&gt;/);assert.match(part,/美洲/);
   assert.match(part,/formatCode="0\.0%"/);assert.match(part,/formatCode="0%"/);
   assert.match(page,/descr="Branch &lt;A&gt; &amp; B"/);
   assert.match(part,/X-Axis &amp; %/);
   assert.match(await xml(workbook,'xl/sharedStrings.xml'),/X-Axis &amp; %/);
   assert.match(await xml(workbook,'xl/sharedStrings.xml'),/Branch &lt;A&gt; &amp; B/);
   assert.match(sheet,/<c r="A2" t="s">/);
   assert.match(await xml(workbook,'xl/sharedStrings.xml'),/=1\+2 &amp; &lt;Asia&gt;/);
  }
 }
});

test('existing charts and tables keep their editable drawing shapes by default',async()=>{
 const deck=createDeck('Unchanged');
 deck.slides[0].design=table;
 deck.slides.push({...createSlide('Growth'),design:chart});
 const zip=await JSZip.loadAsync(await exportPptx(deck));
 assert.equal(zip.file(/\.xlsx$/).length,0);
 const page=await xml(zip,'ppt/slides/slide1.xml');
 assert.doesNotMatch(page,/<a:tbl>/);assert.match(page,/東區 &amp; &lt;West&gt;/);
 const graph=await xml(zip,'ppt/slides/slide2.xml');
 assert.doesNotMatch(graph,/<c:chart /);assert.match(graph,/32\.50%/);
});
