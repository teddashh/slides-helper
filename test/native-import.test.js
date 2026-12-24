import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import JSZip from 'jszip';
import {createDeck,createSlide} from '../core/deck.js';
import {exportPptx,importPptx,readPowerPoint} from '../lib/pptx.js';

const PowerPoint=createRequire(import.meta.url)('pptxgenjs');
async function sample(){
  const pptx=new PowerPoint();
  const table=pptx.addSlide();
  table.addText('比較',{objectName:'slide-title'});
  table.addTable([['名稱','去年','今年'],['甲 & 乙','','0045'],['','10','']],{objectName:'slides-helper-native-table'});
  table.addNotes('講稿');
  const chart=pptx.addSlide();
  chart.addText('成長率',{objectName:'slide-title'});
  chart.addChart('bar',[{name:'數據',labels:['甲','乙','丙'],values:[0.125,-0.29,0]}],{
    barDir:'bar',objectName:'slides-helper-native-bar',dataLabelFormatCode:'0.0%'
  });
  const zip=await JSZip.loadAsync(await pptx.write({outputType:'nodebuffer'}));
  const chartName=zip.file(/chart[0-9]+[.]xml$/)[0].name;
  const source=await zip.file(chartName).async('string');
  zip.file(chartName,source.replace('>General<','>0.0%<').replace('<c:dLbls>','<c:dLbls><c:dLbl><c:idx val="1"/><c:numFmt formatCode="0%" sourceLinked="0"/></c:dLbl>'));
  return zip;
}
const bytes=zip=>zip.generateAsync({type:'nodebuffer'});
test('text import restores native tables and cached bar data without the embedded workbook',async()=>{
  const zip=await sample();
  zip.remove('ppt/embeddings');
  const [table,bar]=(await importPptx(await bytes(zip))).slides;
  assert.equal(table.body,'名稱 | 去年 | 今年\n甲 & 乙 |  | 0045\n | 10 | ');
  assert.equal(table.notes,'講稿');
  assert.equal(table.design.nativeData,true);
  assert.deepEqual(table.design.columns,['名稱','去年','今年']);
  assert.deepEqual(table.design.rows,[['甲 & 乙','','0045'],['','10','']]);
  assert.equal(bar.title,'成長率');
  assert.equal(bar.body,'甲：12.5%\n乙：-29%\n丙：0.0%');
  assert.equal(bar.design.nativeData,true);
  assert.deepEqual(bar.design.items,[{label:'甲',detail:'12.5%',value:12.5},{label:'乙',detail:'-29%',value:-29},{label:'丙',detail:'0.0%',value:0}]);
});
test('unmarked tables stay plain text and hidden graphics are ignored',async()=>{
  const zip=await sample();
  for(const [page,from,to] of [[1,'slides-helper-native-table','Table 1'],[2,'name="slides-helper-native-bar"','hidden="1" name="slides-helper-native-bar"']]){
    const path='ppt/slides/slide'+page+'.xml';
    zip.file(path,(await zip.file(path).async('string')).replace(from,to));
  }
  const [table,bar]=(await importPptx(await bytes(zip))).slides;
  assert.ok(table.body.includes('甲 & 乙 |  | 0045'));
  assert.equal(table.design,undefined);
  assert.equal(bar.body,'');
  assert.equal(bar.design,undefined);
});
test('text import never follows external or non-chart parts, and layered imports skip chart parsing',async()=>{
  const zip=await sample(),path='ppt/slides/_rels/slide2.xml.rels';
  const rels=await zip.file(path).async('string');
  const chart=zip.file(/chart[0-9]+[.]xml$/)[0].name;
  zip.file(chart,'<!DOCTYPE bad>');
  zip.file('ppt/embeddings/other.xml','<!DOCTYPE bad>');
  const original=await bytes(zip);
  for(const layered of [true,false]){
    const {deck}=await readPowerPoint(original,layered);
    assert.equal(deck.slides[1].design,undefined);
    assert.equal(deck.slides[1].body,'');
  }
  for(const target of [`TargetMode="External" Target="/${chart}"`,'Target="/ppt/embeddings/other.xml"']){
    zip.file(path,rels.replace(`Target="/${chart}"`,target));
    const {slides}=await importPptx(await bytes(zip));
    assert.equal(slides[1].body,'');
  }
  await assert.rejects(importPptx(original),/entities/);
});

test('our native objects round-trip with category names, numeric precision and zero values intact',async()=>{
  const deck=createDeck('Branches');
  deck.slides[0].design={composition:'table',nativeData:true,summary:'Branch totals',columns:['Name','Prior','Latest'],rows:[['東區','','0']]};
  const items=[{label:'甲 & 乙',detail:'-12.30',value:-12.3},{label:'Baseline',detail:'0',value:0}];
  deck.slides.push({...createSlide('Counts'),design:{composition:'bar-chart',nativeData:true,columns:['Branch','Total'],items}});
  const [table,chart]=(await importPptx(await exportPptx(deck))).slides;
  assert.equal(table.design.nativeData,true);
  assert.deepEqual(table.design.rows,deck.slides[0].design.rows);
  assert.equal(table.design.summary,'Branch totals');
  assert.doesNotMatch(table.body,/Branch totals/);
  assert.equal(chart.design.nativeData,true);
  assert.deepEqual(chart.design.items,items);
  assert.deepEqual(chart.design.columns,['Branch','Total']);
});
test('unsupported chart types and missing data never produce synthetic bar values',async()=>{
  const zip=await sample(),name=zip.file(/chart[0-9]+[.]xml$/)[0].name;
  const xml=await zip.file(name).async('string');
  for(const source of [xml.replace('barDir val="bar"','barDir val="col"'),xml.replace('<c:v>0.125</c:v>','<c:v/>'),xml.replace('idx="1"><c:v>乙','idx="0"><c:v>乙')]){
    zip.file(name,source);
    const bar=(await importPptx(await bytes(zip))).slides[1];
    assert.equal(bar.body,'');
    assert.equal(bar.design,undefined);
  }
});
