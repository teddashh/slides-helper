import {WORKFLOW_LIMITS} from './workflow-schema.js';

import {officeParts,invalid,limit,attr,children,first} from './office-parts.js';

const enabled=value=>!['0','off','false'].includes(String(value).trim().toLowerCase());
const hidden=node=>attr(node,'hidden')!==undefined&&enabled(attr(node,'hidden'));

function hiddenText(nodes,depth=0){
 if(depth>64)invalid();
 return nodes.some(node=>{
  const key=Object.keys(node)[0];
  if(['vanish','specVanish','webHidden'].includes(key))return enabled(attr(node,'val'));
  return Array.isArray(node[key])&&hiddenText(node[key],depth+1);
 });
}

async function visibleDocument(read){
 // Hidden properties in styles may be inherited or toggled by a descendant
 // style. An extractor without Word's style resolver cannot expose that text.
 const unsafe=()=>{throw new Error('This document uses hidden text styles. Paste only the visible text.');};
 const targets=['styles.xml','stylesWithEffects.xml','numbering.xml'];
 const rels=first(await read('word/_rels/document.xml.rels',true),'Relationships');
 for(const rel of children(rels,'Relationship')){
  if(!/\/(styles|stylesWithEffects|numbering)$/.test(attr(rel,'Type')))continue;
  const target=attr(rel,'Target')?.replace(/^\/word\//,'');
  if(!targets.includes(target)||attr(rel,'TargetMode')==='External')unsafe();
 }
 for(const target of targets)if(hiddenText(await read('word/'+target,true)))unsafe();
 return prose(first(first(await read('word/document.xml'),'document'),'body'));
}

function maskedCells(styles){
 const masks=new Set(children(first(styles,'numFmts'),'numFmt')
  .filter(node=>attr(node,'formatCode')?.replace(/\s|""/g,'')===';;;').map(node=>attr(node,'numFmtId')));
 const privateFormat=xf=>masks.has(attr(xf,'numFmtId'))||children(xf.xf,'protection').some(hidden);
 const parents=children(first(styles,'cellStyleXfs'),'xf').map(privateFormat);
 const masked=children(first(styles,'cellXfs'),'xf').map(xf=>privateFormat(xf)||parents[attr(xf,'xfId')]);
 return (node,name='s')=>masked[attr(node,name)??0];
}

function prose(nodes,depth=0){
 if(depth>64)invalid();
 let text='';
 for(const node of nodes||[]){
  const key=Object.keys(node)[0];
  if(key==='r'&&children(node.r,'rPr').some(pr=>hiddenText(pr.rPr)))continue;
  if(key==='p'&&children(node.p,'pPr').some(pr=>hiddenText(pr.pPr)))continue;
  if(key.endsWith('Pr'))continue;
  if(key==='t')text+=node.t.map(child=>child['#text']||'').join('');
  else if(key==='tab')text+='\t';
  else if(key==='br'||key==='cr')text+='\n';
  else if(Array.isArray(node[key])&&!['del','moveFrom','rPh','instrText','drawing','fallback'].includes(key)){
   const value=prose(node[key],depth+1);
   text+=key==='tc'?value.trim()+'\t':key==='tr'||key==='p'?value.trimEnd()+'\n':value;
  }
  if(text.length>WORKFLOW_LIMITS.totalSourceText)limit();
 }
 return text;
}

async function workbook(read){
 const rels=first(await read('xl/_rels/workbook.xml.rels'),'Relationships');
 const sheets=first(first(await read('xl/workbook.xml'),'workbook'),'sheets');
 const strings=first(await read('xl/sharedStrings.xml',true),'sst');
 const shared=children(strings,'si').map(node=>prose(node.si));
 const masked=maskedCells(first(await read('xl/styles.xml',true),'styleSheet'));
 let output='';
 for(const sheet of children(sheets,'sheet')){
  if((attr(sheet,'state')??'visible')!=='visible'||hidden(sheet))continue;
  const rel=children(rels,'Relationship').find(r=>attr(r,'Id')===attr(sheet,'id'));
  const target=attr(rel,'Target')?.replace(/^\/xl\//,'');
  if(!target||!/^worksheets\/[\w.-]+\.xml$/.test(target)||attr(rel,'TargetMode')==='External')invalid();
  const xml=first(await read('xl/'+target),'worksheet');
  const omitted=new Uint8Array(16385);
  for(const group of children(xml,'cols')){
   for(const col of children(group.cols,'col')){
    if(!hidden(col)&&Number(attr(col,'width'))!==0&&!masked(col,'style'))continue;
    const from=Number(attr(col,'min')),to=Number(attr(col,'max'));
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||from>to||to>16384)invalid();
    omitted.fill(1,from,to+1);
   }
  }
  const format=children(xml,'sheetFormatPr')[0];
  const hiddenDefault=enabled(attr(format,'zeroHeight')??'0')||Number(attr(format,'defaultRowHeight'))===0;
  let heading=attr(sheet,'name')+'\n';
  for(const row of children(first(xml,'sheetData'),'row')){
   if(hidden(row)||Number(attr(row,'ht'))===0||masked(row)||(hiddenDefault&&attr(row,'hidden')===undefined))continue;
   let rowText='',previous=0;
   for(const cell of children(row.row,'c')){
    const letters=attr(cell,'r')?.match(/^[A-Z]{1,3}/)?.[0];
    const column=letters?[...letters].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0):previous+1;
    if(column>16384||column<=previous)invalid();
    const skip=omitted[column]||hidden(cell)||masked(cell);
    const type=attr(cell,'t'),value=first(cell.c,'v')?.[0]?.['#text']??'';
    if(!skip&&(type==='e'||(first(cell.c,'f')&&value==='')))throw new Error('Fix or recalculate formulas in Excel and save, or export as CSV.');
    const text=skip?'':type==='s'?shared[Number(value)]:type==='inlineStr'?prose(first(cell.c,'is')):type==='b'?(value==='1'?'TRUE':'FALSE'):value;
    if(typeof text!=='string')invalid();
    rowText+='\t'.repeat(column-(previous||1))+text;
    previous=column;
    if(output.length+rowText.length>WORKFLOW_LIMITS.totalSourceText)limit();
   }
   if(rowText.trim()){output+=heading+rowText.trimEnd()+'\n';heading='';}
  }
 }
 return output;
}

export async function officeText(name,bytes,JSZip,XMLParser){
 const {read}=await officeParts(bytes,JSZip,XMLParser);
 const raw=/\.docx$/i.test(name)?await visibleDocument(read):await workbook(read);
 const result=raw.replace(/\r\n?/g,'\n').trim();
 if(!result)throw new Error('No readable text. Export visible rows as CSV or paste selected text.');
 if(result.length>WORKFLOW_LIMITS.totalSourceText)limit();
 return result;
}
