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

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fallback={background:'#f6f2e9',foreground:'#1c2926',accent:'#b74832',font:'Georgia'};
function color(value,otherwise){return /^#[a-f0-9]{6}$/i.test(value||'')?value.slice(1):otherwise;}
export async function exportPptx(value){
  const deck=validateDeck(value);
  let theme=fallback;
  try { const list=JSON.parse(await readFile(path.join(root,'templates/themes.json'),'utf8'));theme=list.find(t=>t.id===deck.theme)||fallback; }
  catch(error){if(error.code!=='ENOENT')throw error;}
  const pptx=new PptxGenJS();pptx.layout='LAYOUT_WIDE';pptx.author='';pptx.subject='Presentation';pptx.title=deck.title;pptx.company='';
  pptx.theme={headFontFace:theme.font||'Georgia',bodyFontFace:'Arial'};
  const bg=color(theme.background,'F6F2E9'),fg=color(theme.foreground,'1C2926'),accent=color(theme.accent,'B74832');
  for(const [index,item] of deck.slides.entries()){
    const slide=pptx.addSlide();slide.background={color:bg};
    if(item.image){
      const dimensions=imageSize(Buffer.from(item.image.split(',')[1],'base64'));
      const scale=Math.min(13.333/dimensions.width,7.5/dimensions.height),w=dimensions.width*scale,h=dimensions.height*scale;
      slide.addImage({data:item.image,x:(13.333-w)/2,y:(7.5-h)/2,w,h});slide.addNotes(item.notes);continue;
    }
    const cover=item.layout==='title'||item.layout==='section';
    if(cover&&theme.cover&&/^(?:templates\/)?assets\/[a-z0-9/_-]+\.(?:png|jpg|webp)$/i.test(theme.cover)){
      try{const image=await readFile(path.join(root,theme.cover.startsWith('templates/')?'':'public',theme.cover));slide.addImage({data:`image/${path.extname(theme.cover).slice(1)};base64,${image.toString('base64')}`,x:0,y:0,w:13.333,h:7.5});}catch(error){if(error.code!=='ENOENT')throw error;}
    }
    slide.addShape(pptx.ShapeType.line,{x:0.7,y:0.65,w:1,h:0,line:{color:accent,width:3}});
    slide.addText(item.title,{x:0.7,y:cover?1.65:1,w:11.9,h:cover?1.8:1.3,fontFace:theme.font||'Georgia',fontSize:cover?38:30,color:fg,bold:true,breakLine:false,margin:0,fit:'shrink'});
    const bodyOpts={x:0.75,y:cover?3.8:2.65,w:11.7,h:cover?2:3.75,fontSize:22,color:fg,margin:0,breakLine:false,fit:/** @type {'shrink'} */('shrink'),paraSpaceAfterPt:12};
    if(item.layout==='split'){
      const lines=item.body.split('\n'),middle=Math.ceil(lines.length/2);
      slide.addText(lines.slice(0,middle).join('\n'),{...bodyOpts,w:5.5});
      slide.addText(lines.slice(middle).join('\n'),{...bodyOpts,x:7,w:5.5});
    } else slide.addText(item.body,{...bodyOpts,italic:item.layout==='quote',fontSize:item.layout==='quote'?30:22});
    slide.addText(String(index+1).padStart(2,'0'),{x:11.9,y:6.95,w:0.65,h:0.25,fontSize:11,color:fg,align:'right',margin:0});
    slide.addNotes(item.notes);
  }
  const output=await pptx.write({outputType:'nodebuffer',compression:true});
  if(!Buffer.isBuffer(output))throw new Error('PPTX export did not return bytes');
  return output;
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
    const titleShape=shapes.find(s=>['title','ctrTitle'].includes(s['p:nvSpPr']?.['p:nvPr']?.['p:ph']?.['@_type']))||shapes.find(s=>paragraphs(s).length);
    const title=paragraphs(titleShape).join('\n')||`Slide ${index+1}`;
    const slide=createSlide(title.slice(0,LIMITS.title),index===0?'title':'bullets');
    slide.body=shapes.filter(s=>s!==titleShape).flatMap(paragraphs).filter(t=>t!==String(index+1).padStart(2,'0')).join('\n').slice(0,LIMITS.body);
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
