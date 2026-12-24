import {createRequire} from 'node:module';
// The package ships CommonJS declarations for its CommonJS entry point.
/** @type {typeof import('pptxgenjs').default} */
const PptxGenJS=createRequire(import.meta.url)('pptxgenjs');
import JSZip from 'jszip';
import {imageSize} from 'image-size';
import {XMLParser} from 'fast-xml-parser';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateDeck,createDeck,createSlide,ValidationError,LIMITS} from '../core/deck.js';
import {dataBody} from '../core/sheet.js';
import {supportsNativeData} from '../core/design.js';
import {writePowerPoint} from '../core/pptx-export.js';
import themes from '../templates/themes.json' with {type:'json'};
import {iconDrawing} from './icon-pptx.js';
import {separateRegions} from './pptx-regions.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function loadImage(image){
  const source=image.startsWith('templates/')?await readFile(path.join(root,image)):Buffer.from(image.split(',')[1],'base64');
  const data=`data:image/${source[0]===255?'jpeg':'png'};base64,`+source.toString('base64');
  return {data,dimensions:imageSize(source)};
}
export async function exportPptx(value){
  const bytes=await writePowerPoint(value,{PptxGenJS,JSZip,iconDrawing,loadImage,themes});
  return Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
}

function inspectZip(buffer){
  if(buffer.length>20*1024*1024)throw new ValidationError('PPTX is larger than 20 MB');
  let end=-1;
  for(let p=buffer.length-22;p>=Math.max(0,buffer.length-65557);p--)if(buffer.readUInt32LE(p)===0x06054b50){end=p;break;}
  if(end<0)throw new ValidationError('Invalid PPTX archive');
  const count=buffer.readUInt16LE(end+10),offset=buffer.readUInt32LE(end+16);
  if(count>4000||count===65535||offset>=buffer.length)throw new ValidationError('PPTX archive exceeds supported limits');
  let cursor=offset,total=0;
  for(let i=0;i<count;i++){
    if(cursor+46>buffer.length||buffer.readUInt32LE(cursor)!==0x02014b50)throw new ValidationError('Invalid PPTX archive directory');
    const size=buffer.readUInt32LE(cursor+24);total+=size;
    if(size>16*1024*1024||total>64*1024*1024)throw new ValidationError('PPTX expands beyond 64 MB');
    const nameLength=buffer.readUInt16LE(cursor+28),extraLength=buffer.readUInt16LE(cursor+30),commentLength=buffer.readUInt16LE(cursor+32);
    cursor+=46+nameLength+extraLength+commentLength;
    if(cursor>end)throw new ValidationError('Invalid PPTX archive bounds');
  }
}
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@_',parseTagValue:false,processEntities:true});
const editableParser=new XMLParser({ignoreAttributes:false,parseTagValue:false,captureMetaData:true,trimValues:false});
const array=value=>value===undefined?[]:Array.isArray(value)?value:[value];
function parse(xml,reader=parser){if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new ValidationError('XML entities are not supported');return reader.parse(xml);}
function texts(node){
  if(node===null||typeof node!=='object')return [];
  const result=[];
  for(const [key,value] of Object.entries(node)){
    if(key==='a:t')result.push(...array(value).map(v=>String(typeof v==='object'?v['#text']??'':v)));
    else if(!key.startsWith('@_'))for(const item of array(value))result.push(...texts(item));
  }
  return result;
}
function paragraphs(shape){return array(shape?.['p:txBody']?.['a:p']).map(p=>texts(p).join('')).filter(Boolean);}
async function readPart(zip,name){const item=zip.file(name);if(!item)throw new ValidationError(`Missing PPTX part: ${name}`);return item.async('string');}
async function xml(zip,name){return parse(await readPart(zip,name));}
function resolvePart(base,target){
  if(typeof target!=='string'||target.includes('\\')||target.includes(':'))throw new ValidationError('Invalid PPTX relationship');
  const name=target.startsWith('/')?target.slice(1):path.posix.join(path.posix.dirname(base),target);
  if(!name.startsWith('ppt/')||name.includes('../'))throw new ValidationError('Invalid PPTX part path');
  return name;
}
function tableContent(table){
  const source=array(table['a:tr']);
  if(!source.length||source.length>21)return;
  const rows=[];
  for(const row of source){
    const cells=array(row['a:tc']);
    if(!cells.length||cells.length>8)return;
    const values=cells.map(cell=>array(cell['a:txBody']?.['a:p']).map(p=>texts(p).join('')).join('\n'));
    if(values.some(value=>value.length>(rows.length?1500:300)))return;
    rows.push(values);
  }
  return {design:{composition:'table',columns:rows[0],rows:rows.slice(1)}};
}
// Only read cached, indexed chart points. Never follow workbook links or infer missing values.
function barContent(document){
  const chart=document['c:chartSpace']?.['c:chart']?.['c:plotArea']?.['c:barChart'];
  const series=chart?.['c:ser'];
  if(chart?.['c:barDir']?.['@_val']!=='bar'||!series||Array.isArray(series))return;
  const categories=series['c:cat'],cache=series['c:val']?.['c:numRef']?.['c:numCache'];
  const labels=categories?.['c:strRef']?.['c:strCache']??categories?.['c:multiLvlStrRef']?.['c:multiLvlStrCache']?.['c:lvl'];
  const names=array(labels?.['c:pt']),points=array(cache?.['c:pt']);
  if(!points.length||points.length>24||points.length!==names.length)return;
  const count=cache['c:ptCount']?.['@_val'];
  if(count!==undefined&&count!==String(points.length))return;
  const labelFormats=series['c:dLbls'],overrides=array(labelFormats?.['c:dLbl']);
  if(overrides.length>24)return;
  const format=cache['c:formatCode'];
  const defaultFormat=(!format||format==='General')?labelFormats?.['c:numFmt']?.['@_formatCode']:format;
  const items=[];
  for(let i=0;i<points.length;i++){
    const atIndex=pt=>pt['@_idx']===String(i);
    const label=names.find(atIndex)?.['c:v'],raw=points.find(atIndex)?.['c:v'];
    if(typeof label!=='string'||label.length>1000||typeof raw!=='string'||!raw.trim()||raw.length>50)return;
    const override=overrides.find(p=>p['c:idx']?.['@_val']===String(i));
    const code=override?.['c:numFmt']?.['@_formatCode']??defaultFormat;
    const match=/^0(?:\.(0{1,15}))?(%)?$/.exec(code);
    const percent=Boolean(match?.[2]);
    const number=/^(-?(?:\d+\.?\d*|\.\d+))(?:[eE]([+-]?\d+))?$/.exec(raw);
    if(!number)return;
    const value=percent?Number(number[1]+'e'+(Number(number[2]||0)+2)):Number(raw);
    if(!Number.isFinite(value)||Math.abs(value)>1e12)return;
    const formatted=value.toFixed(match?.[1]?.length||0);
    const detail=(Number(formatted)===value?formatted:String(value))+(percent?'%':'');
    items.push({label,detail,value});
  }
  const seriesName=series['c:tx']?.['c:strRef']?.['c:strCache']?.['c:pt']?.['c:v'];
  return {design:{composition:'bar-chart',items},seriesName};
}
async function importGraphics(slide,tree,shapes,{zip,name,rels,charts}){
  const frames=array(tree?.['p:graphicFrame']).filter(frame=>!['1','true'].includes(frame['p:nvGraphicFramePr']?.['p:cNvPr']?.['@_hidden']));
  if(!frames.length)return;
  const summary=paragraphs(shapes.find(s=>s['p:nvSpPr']?.['p:cNvPr']?.['@_name']==='slides-helper-data-summary')).join('\n');
  for(const frame of frames.slice(0,16)){
    const props=frame['p:nvGraphicFramePr']?.['p:cNvPr'];
    const data=frame['a:graphic']?.['a:graphicData'];
    let content,marker;
    if(data?.['a:tbl']){
      content=tableContent(data['a:tbl']);
      marker='slides-helper-native-table';
    }else if(data?.['c:chart']?.['@_r:id']){
      const rel=rels.find(r=>r['@_Id']===data['c:chart']['@_r:id']&&r['@_Type']?.endsWith('/chart'));
      if(!rel||!['Internal',undefined].includes(rel['@_TargetMode']))continue;
      const target=rel['@_Target'];
      if(!/^(?:\.\.\/|\/ppt\/)charts\/chart\d+\.xml$/.test(target))continue;
      const part=resolvePart(name,target);
      if(!charts.has(part)){
        const file=zip.file(part);
        if(!file||file._data.uncompressedSize>512*1024)continue;
        charts.set(part,barContent(await xml(zip,part)));
      }
      content=charts.get(part);
      marker='slides-helper-native-bar';
    }
    if(!content)continue;
    const body=dataBody(content.design);
    if(!body)continue;
    // Only restore a whole composition when it cannot hide surrounding text.
    if(frames.length===1&&slide.body===summary&&props?.['@_name']===marker&&supportsNativeData(content.design)){
      slide.design={...content.design,nativeData:true,summary};
      slide.layout='bullets';
      slide.body='';
      const label=props['@_descr'];
      if(label&&label.length<=300&&typeof content.seriesName==='string'&&content.seriesName.length<=300)slide.design.columns=[label,content.seriesName];
    }
    slide.body=(slide.body?slide.body+'\n'+body:body).slice(0,LIMITS.body);
    if(slide.body.length===LIMITS.body)break;
  }
}
export async function importPptx(input){return (await readPowerPoint(input,false,{textOnly:true})).deck;}
export async function readPowerPoint(input,editable=false,{textOnly=false}={}){
  const buffer=Buffer.from(input);inspectZip(buffer);
  let zip;
  try{zip=await JSZip.loadAsync(buffer);}catch{throw new ValidationError('The PowerPoint file could not be read');}
  const presentation=await xml(zip,'ppt/presentation.xml');
  const rels=array((await xml(zip,'ppt/_rels/presentation.xml.rels')).Relationships?.Relationship);
  const ids=array(presentation['p:presentation']?.['p:sldIdLst']?.['p:sldId']);
  if(!ids.length||ids.length>LIMITS.slides)throw new ValidationError(`PPTX must contain 1–${LIMITS.slides} slides`);
  const deck=createDeck('匯入的簡報'),layers=[],charts=new Map();deck.slides=[];
  for(const [index,id] of ids.entries()){
    const rel=rels.find(r=>r['@_Id']===id['@_r:id']);
    if(!rel||rel['@_TargetMode']==='External')throw new ValidationError('Invalid slide relationship');
    const name=resolvePart('ppt/presentation.xml',rel['@_Target']);
    const raw=await readPart(zip,name);
    const node=parse(raw,editable?editableParser:parser),tree=node['p:sld']?.['p:cSld']?.['p:spTree'];
    const shapes=array(tree?.['p:sp']).filter(s=>!['1','true'].includes(s?.['p:nvSpPr']?.['p:cNvPr']?.['@_hidden']));
    const titleShape=shapes.find(s=>s['p:nvSpPr']?.['p:cNvPr']?.['@_name']==='slide-title')||shapes.find(s=>['title','ctrTitle'].includes(s['p:nvSpPr']?.['p:nvPr']?.['p:ph']?.['@_type']))||shapes.find(s=>paragraphs(s).length);
    const title=paragraphs(titleShape).join('\n')||`Slide ${index+1}`;
    const slide=createSlide(title.slice(0,LIMITS.title),index===0?'title':'bullets');
    slide.body=shapes.filter(s=>s!==titleShape&&!String(s['p:nvSpPr']?.['p:cNvPr']?.['@_name']||'').startsWith('aux-')).flatMap(paragraphs).filter(t=>t!==String(index+1).padStart(2,'0')).join('\n').slice(0,LIMITS.body);
    const relName=path.posix.join(path.posix.dirname(name),'_rels',path.posix.basename(name)+'.rels');
    let layout,slideRels=[];
    if(zip.file(relName)){
      slideRels=array((await xml(zip,relName)).Relationships?.Relationship);
      if(editable){
        const layoutRel=slideRels.find(r=>r['@_Type']?.endsWith('/slideLayout')&&r['@_TargetMode']!=='External');
        if(layoutRel){
          const path=resolvePart(name,layoutRel['@_Target']);
          if(zip.file(path))layout=(await xml(zip,path))['p:sldLayout']?.['p:cSld']?.['p:spTree'];
        }
      }
      const notesRel=slideRels.find(r=>r['@_Type']?.endsWith('/notesSlide')&&r['@_TargetMode']!=='External');
      if(notesRel){
        const notes=await xml(zip,resolvePart(name,notesRel['@_Target']));
        slide.notes=array(notes['p:notes']?.['p:cSld']?.['p:spTree']?.['p:sp']).filter(s=>s['p:nvSpPr']?.['p:nvPr']?.['p:ph']?.['@_type']!=='sldNum').flatMap(paragraphs).join('\n').slice(0,LIMITS.notes);
      }
    }
    if(textOnly&&!editable)await importGraphics(slide,tree,shapes,{zip,name,rels:slideRels,charts});
    if(editable){
      const {xml:background,regions,lockedRegions}=separateRegions(raw,tree,presentation['p:presentation']['p:sldSz'],titleShape,layout);
      if(regions.length)zip.file(name,background);
      // The text-only parser may have read labels behind masks. Do not copy
      // them into the editable deck, even on a fully flattened page.
      slide.title=regions.find(region=>region.role==='title')?.text??`Slide ${index+1}`;
      slide.body=regions.filter(region=>region.role!=='title').map(region=>region.text).join('\n');
      layers.push({regions,lockedRegions});
    }
    deck.slides.push(slide);
  }
  deck.title=deck.slides[0].title;
  return {deck:validateDeck(deck),zip,layers};
}
