// Read only theme, master and related layout parts. Never traverse the slide,
// notes, embedded project, linked resources or relationship URLs.
import {officeParts,first,children,attr} from './office-parts.js';
import {raster} from './brand.js';

const bad=()=>{throw new Error('No supported PowerPoint theme');};
const child=(nodes,key)=>children(nodes,key)[0];
const nested=(nodes,...path)=>path.reduce((parent,key)=>first(parent,key),nodes);
const rels=(nodes,type)=>children(first(nodes,'Relationships'),'Relationship')
 .filter(rel=>attr(rel,'Type')?.endsWith('/'+type)&&(!attr(rel,'TargetMode')||attr(rel,'TargetMode')==='Internal'));

// Resolve only canonical siblings of ppt/ or absolute package paths. File
// names never leave JSZip, even for linked pictures.
function sibling(rel,folder,pattern){
 const target=attr(rel,'Target');
 if(!target||(!target.startsWith('/ppt/')&&folder!=='slideMasters'&&!target.startsWith('../')))return;
 const path=target.replace(/^(?:\.\.\/|\/ppt\/)/,'');
 const [directory,file,extra]=path?.split('/')||[];
 if(directory===folder&&extra===undefined&&pattern.test(file))return 'ppt/'+path;
}
const relations=path=>path.replace(/([^/]+)$/,'_rels/$1.rels');
function rgb(nodes){
 const color=child(nodes,'srgbClr')||child(nodes,'sysClr');
 const value=color?.srgbClr?attr(color,'val'):attr(color,'lastClr');
 if(/^[a-f\d]{6}$/i.test(value)&&!(color.srgbClr||color.sysClr).length)return '#'+value.toUpperCase();
}
function palette(master,theme){
 const fields={},colors=first(theme,'clrScheme'),mapping=child(master,'clrMap');
 for(const [field,key,defaultKey] of [['background','bg1','lt1'],['foreground','tx1','dk1'],['accent','accent1','accent1']]){
  const value=rgb(first(colors,attr(mapping,key)||defaultKey));
  if(value)fields[field]=value;
 }
 const bg=rgb(nested(master,'cSld','bg','bgPr','solidFill'));
 if(bg)fields.background=bg;
 return fields;
}

function typeStyles(master,theme,fields){
 const fonts=new Set();
 function add(node){
  const font=attr(node,'typeface')?.trim();
  if(font&&/^[\p{L}\p{N} ._-]{1,80}$/u.test(font))fonts.add(font);
 }
 for(const [field,style,scheme,min,max] of /** @type {const} */([['bodyPt','bodyStyle','minorFont',8,36],['titlePt','titleStyle','majorFont',12,72]])){
  const run=child(nested(master,'txStyles',style,'lvl1pPr'),'defRPr');
  const pt=Number(attr(run,'sz'))/100;
  if(Number.isInteger(pt)&&pt>=min&&pt<=max)fields[field]=pt;
  const face=nested(theme,'fontScheme',scheme);
  for(const nodes of [run?.defRPr,face]){
   add(child(nodes,'latin'));add(child(nodes,'ea'));
   add(children(nodes,'font').find(node=>attr(node,'script')==='Hant'));
  }
 }
 const footers=children(nested(master,'cSld','spTree'),'sp').filter(node=>attr(child(nested(node.sp,'nvSpPr','nvPr'),'ph'),'type')==='ftr');
 if(footers.length===1){
  const run=child(nested(footers[0].sp,'txBody','lstStyle','lvl1pPr'),'defRPr');
  const pt=Number(attr(run,'sz'))/100;
  if(Number.isInteger(pt)&&pt>=6&&pt<=16)fields.captionPt=pt;
 }
 if(fonts.size)fields.font=[...fonts][0];
 return [...fonts];
}

function collectArt(parts,slide,links){
 function record(kind,fill){
  const blip=child(fill,'blip'),id=attr(blip,'embed');
  if(!id||attr(blip,'link')||Object.values(child(fill,'srcRect')?.[':@']||{}).some(v=>Number(v)!==0)||blip.blip.some(n=>!n.extLst))return;
  const link=rels(links,'image').find(item=>attr(item,'Id')===id);
  const path=sibling(link,'media',/^[\w .-]+\.(png|jpe?g)$/i);
  if(path)parts[kind].add(path);
 }
 record('master',nested(slide,'bg','bgPr','blipFill'));
 for(const node of children(first(slide,'spTree'),'pic')){
  const meta=child(first(node.pic,'nvPicPr'),'cNvPr');
  if(['1','true'].includes(attr(meta,'hidden')))continue;
  const name=attr(meta,'name')||'';
  if(/(?:^|[ _-])(?:logo|logotype)(?:$|[ ._-]|\d)|標誌|商標/i.test(name))record('logo',first(node.pic,'blipFill'));
 }
}

async function readMaster(read){
 const presentation=first(await read('ppt/presentation.xml'),'presentation');
 const id=attr(child(first(presentation,'sldMasterIdLst'),'sldMasterId'),'id');
 const list=rels(await read('ppt/_rels/presentation.xml.rels'),'slideMaster');
 const source=list.find(item=>attr(item,'Id')===id)||(list.length===1?list[0]:null);
 const path=sibling(source,'slideMasters',/^slideMaster\d+\.xml$/);
 if(!path)bad();
 const master=first(await read(path),'sldMaster'),links=await read(relations(path));
 const themePath=sibling(rels(links,'theme')[0],'theme',/^theme\d+\.xml$/);
 if(!master||!themePath)bad();
 const parts={logo:new Set(),master:new Set()};
 collectArt(parts,first(master,'cSld'),links);
 const layouts=rels(links,'slideLayout');
 if(layouts.length<=32){
  for(const link of layouts){
   const file=sibling(link,'slideLayouts',/^slideLayout\d+\.xml$/);
   if(!file)continue;
   const slide=nested(await read(file,true),'sldLayout','cSld');
   if(slide)collectArt(parts,slide,await read(relations(file),true));
  }
 }
 return {master,themePath,parts};
}

export async function officeBrand(name,bytes,JSZip,XMLParser){
 if(!/\.(pptx|potx|thmx)$/i.test(name))bad();
 const {read,names}=await officeParts(bytes,JSZip,XMLParser);
 const {master,themePath,parts}=/\.thmx$/i.test(name)
  ?{master:[],themePath:names.find(n=>/^(?:(?:ppt|theme)\/)?theme\/theme1\.xml$/.test(n)),parts:null}
  :await readMaster(read);
 if(!themePath)bad();
 const theme=nested(await read(themePath),'theme','themeElements');
 if(!theme)bad();
 const fields=palette(master,theme),fonts=typeStyles(master,theme,fields);
 if(!Object.keys(fields).length)bad();
 if(parts)for(const [key,paths] of Object.entries(parts)){
  if(paths.size!==1)continue;
  const path=[...paths][0],type=/\.png$/i.test(path)?'png':'jpeg';
  const limit=(key==='logo'?512:3072)*1024;
  try{
   const encoded=await read(path,false,limit*3/4);
   fields[key]=raster('data:image/'+type+';base64,'+encoded,limit);
  }catch(error){if(error.statusCode===413)throw error;}
 }
 return {fields,fonts};
}
