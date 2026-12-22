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
import {composeSlide} from '../core/design.js';
import {iconSVG} from '../core/icons.js';
import {iconDrawing} from './icon-pptx.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fallback={background:'#f6f2e9',foreground:'#1c2926',accent:'#b74832',font:'Georgia'};
function color(value,otherwise){return /^#[a-f0-9]{6}$/i.test(value||'')?value.slice(1):otherwise;}
export async function exportPptx(value){
  const deck=validateDeck(value);let theme=fallback;
  try{const list=JSON.parse(await readFile(path.join(root,'templates/themes.json'),'utf8'));theme=list.find(t=>t.id===deck.theme)||fallback;}catch(error){if(error.code!=='ENOENT')throw error;}
  const pptx=new PptxGenJS();pptx.layout='LAYOUT_WIDE';pptx.author='';pptx.subject='Presentation';pptx.title=deck.title;pptx.company='';
  pptx.theme={headFontFace:theme.font||'Georgia',bodyFontFace:'Arial'};
  const replacements=[];
  for(const [index,item]of deck.slides.entries()){
    const slide=pptx.addSlide(),scene=composeSlide(item,theme,index,deck.slides.length,deck.title);
    slide.background={color:color(scene.background,'FFFFFF')};let titleAssigned=false;const icons=[];
    for(const node of scene.nodes){
      const box={x:node.x/96,y:node.y/96,w:node.w/96,h:node.h/96};
      if(node.type==='text'){
        const isTitle=!titleAssigned&&node.text===item.title&&node.size>=24;
        if(isTitle)titleAssigned=true;
        const auxiliary=node.size<16||(node.y<150&&node.size<24)||node.y>=665;
        slide.addText(node.text,{...box,fontFace:/[\u2e80-\uffff]/.test(node.text)?(node.font==='Georgia'?'Noto Serif CJK TC':'Noto Sans CJK TC'):node.font,fontSize:node.size*.75,color:color(node.color,'242624'),bold:node.bold,align:node.align,margin:0,breakLine:false,fit:'shrink',valign:'top',paraSpaceAfter:0,lineSpacingMultiple:1.25,objectName:isTitle?'slide-title':auxiliary?'aux-'+node.id:'content-'+node.id});
      }else if(node.type==='rect'||node.type==='ellipse'){
        slide.addShape(node.type==='ellipse'?pptx.ShapeType.ellipse:pptx.ShapeType.rect,{...box,fill:node.fill==='none'?{color:'FFFFFF',transparency:100}:{color:color(node.fill,'FFFFFF')},line:node.stroke?{color:color(node.stroke,'242624'),width:node.strokeWidth||1}:{color:color(node.fill,'FFFFFF'),transparency:100}});
      }else if(node.type==='line')slide.addShape(pptx.ShapeType.line,{...box,flipV:Boolean(node.flip),line:{color:color(node.color,'242624'),width:node.width*.75}});
      else if(node.type==='image'){
        const source=node.image.startsWith('templates/')?await readFile(path.join(root,node.image)):Buffer.from(node.image.split(',')[1],'base64');
        const data=`data:image/${source[0]===255?'jpeg':'png'};base64,`+source.toString('base64');
        if(node.fit==='cover'){const dimensions=imageSize(source);slide.addImage({data,x:box.x,y:box.y,w:dimensions.width/96,h:dimensions.height/96,sizing:{type:'cover',w:box.w,h:box.h}});}
        else {const dimensions=imageSize(source),scale=Math.min(box.w/dimensions.width,box.h/dimensions.height),w=dimensions.width*scale,h=dimensions.height*scale;slide.addImage({data,x:box.x+(box.w-w)/2,y:box.y+(box.h-h)/2,w,h});}
      }else if(node.type==='icon'){
        const name='vector-icon-'+icons.length;
        slide.addShape(pptx.ShapeType.rect,{...box,objectName:name,fill:{color:'FFFFFF',transparency:100},line:{transparency:100}});
        icons.push({name,xml:iconDrawing(await iconSVG(node.icon,node.color),node,1000+icons.length*1000)});
      }
    }
    slide.addNotes(item.notes);replacements.push(icons);
  }
  const output=await pptx.write({outputType:'nodebuffer',compression:true});
  if(!Buffer.isBuffer(output))throw new Error('PPTX export did not return bytes');
  const zip=await JSZip.loadAsync(output);
  for(const [index,icons]of replacements.entries()){
    const name=`ppt/slides/slide${index+1}.xml`;let xml=await zip.file(name).async('string');
    xml=xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,shape=>{
      const icon=icons.find(item=>shape.includes(`name="${item.name}"`));if(icon)return icon.xml;
      if(shape.includes('name="slide-title"'))return shape.replace(/<p:nvPr(?:\s*\/>|>\s*<\/p:nvPr>)/,'<p:nvPr><p:ph type="title"/></p:nvPr>');
      return shape;
    });zip.file(name,xml);
  }
  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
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
const array=value=>value===undefined?[]:Array.isArray(value)?value:[value];
function parse(xml){if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new ValidationError('XML entities are not supported');return parser.parse(xml);}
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
async function xml(zip,name){const item=zip.file(name);if(!item)throw new ValidationError(`Missing PPTX part: ${name}`);return parse(await item.async('string'));}
function resolvePart(base,target){
  if(typeof target!=='string'||target.includes('\\')||target.includes(':'))throw new ValidationError('Invalid PPTX relationship');
  const name=target.startsWith('/')?target.slice(1):path.posix.join(path.posix.dirname(base),target);
  if(!name.startsWith('ppt/')||name.includes('../'))throw new ValidationError('Invalid PPTX part path');
  return name;
}
export async function importPptx(input){
  const buffer=Buffer.from(input);inspectZip(buffer);
  let zip;
  try{zip=await JSZip.loadAsync(buffer);}catch{throw new ValidationError('The PowerPoint file could not be read');}
  const presentation=await xml(zip,'ppt/presentation.xml');
  const rels=array((await xml(zip,'ppt/_rels/presentation.xml.rels')).Relationships?.Relationship);
  const ids=array(presentation['p:presentation']?.['p:sldIdLst']?.['p:sldId']);
  if(!ids.length||ids.length>LIMITS.slides)throw new ValidationError(`PPTX must contain 1–${LIMITS.slides} slides`);
  const deck=createDeck('匯入的簡報');deck.slides=[];
  for(const [index,id] of ids.entries()){
    const rel=rels.find(r=>r['@_Id']===id['@_r:id']);
    if(!rel||rel['@_TargetMode']==='External')throw new ValidationError('Invalid slide relationship');
    const name=resolvePart('ppt/presentation.xml',rel['@_Target']);
    const node=await xml(zip,name),tree=node['p:sld']?.['p:cSld']?.['p:spTree'];
    const shapes=array(tree?.['p:sp']);
    const titleShape=shapes.find(s=>s['p:nvSpPr']?.['p:cNvPr']?.['@_name']==='slide-title')||shapes.find(s=>['title','ctrTitle'].includes(s['p:nvSpPr']?.['p:nvPr']?.['p:ph']?.['@_type']))||shapes.find(s=>paragraphs(s).length);
    const title=paragraphs(titleShape).join('\n')||`Slide ${index+1}`;
    const slide=createSlide(title.slice(0,LIMITS.title),index===0?'title':'bullets');
    slide.body=shapes.filter(s=>s!==titleShape&&!String(s['p:nvSpPr']?.['p:cNvPr']?.['@_name']||'').startsWith('aux-')).flatMap(paragraphs).filter(t=>t!==String(index+1).padStart(2,'0')).join('\n').slice(0,LIMITS.body);
    const relName=path.posix.join(path.posix.dirname(name),'_rels',path.posix.basename(name)+'.rels');
    if(zip.file(relName)){
      const slideRels=array((await xml(zip,relName)).Relationships?.Relationship);
      const notesRel=slideRels.find(r=>r['@_Type']?.endsWith('/notesSlide')&&r['@_TargetMode']!=='External');
      if(notesRel){
        const notes=await xml(zip,resolvePart(name,notesRel['@_Target']));
        slide.notes=array(notes['p:notes']?.['p:cSld']?.['p:spTree']?.['p:sp']).filter(s=>s['p:nvSpPr']?.['p:nvPr']?.['p:ph']?.['@_type']!=='sldNum').flatMap(paragraphs).join('\n').slice(0,LIMITS.notes);
      }
    }
    deck.slides.push(slide);
  }
  deck.title=deck.slides[0].title;
  return validateDeck(deck);
}
