import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {parentPort} from 'node:worker_threads';
import {XMLParser,XMLBuilder} from 'fast-xml-parser';
import {readPowerPoint} from './pptx.js';
import {validateDeck,ValidationError} from '../core/deck.js';

const office=process.env.SLIDES_LIBREOFFICE||'libreoffice';
const rasterizer=process.env.SLIDES_PDFTOPPM||'pdftoppm';
function kill(child){try{process.kill(process.platform==='win32'?child.pid:-child.pid,'SIGKILL');}catch(error){if(error.code!=='ESRCH')child.kill('SIGKILL');}}
/** @param {string} executable @param {string[]} args @param {{cwd?:string,timeout?:number}} [options] */
function command(executable,args,{cwd,timeout=45000}={}){
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,args,{cwd,stdio:['ignore','ignore','pipe'],detached:process.platform!=='win32'});
    if(child.pid)parentPort?.postMessage({childStarted:child.pid});
    let stderr='';let done=false;
    const finish=error=>{if(done)return;done=true;clearTimeout(timer);if(child.pid)parentPort?.postMessage({childEnded:child.pid});error?reject(error):resolve(undefined);};
    const timer=setTimeout(()=>{kill(child);finish(new ValidationError('CPU slide rendering timed out'));},timeout);
    child.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-2000);});
    child.once('error',()=>finish(new ValidationError(`Install ${path.basename(executable)} to preserve the original slide layout`)));
    child.once('close',code=>finish(code===0?undefined:new ValidationError(`CPU slide rendering failed (${code}): ${stderr.slice(0,160)}`)));
  });
}
let available;
export function visualImportAvailable(){
  available??=Promise.all([command(office,['--version'],{timeout:5000}),command(rasterizer,['-v'],{timeout:5000})]).then(()=>true,()=>false);
  return available;
}
export async function importVisualPptx(input,editable=false){
  const {deck,zip,layers}=await readPowerPoint(input,editable);
  if(!await visualImportAvailable())throw new ValidationError('Visual import needs LibreOffice and Poppler. Install them, or explicitly choose editable text import.');
  const directory=await mkdtemp(path.join(tmpdir(),'slides-render-'));
  parentPort?.postMessage({temporaryDirectory:directory});
  try{
    // Do not let office resolve network links or activate embedded programs.
    const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@_',parseTagValue:false});
    const builder=new XMLBuilder({ignoreAttributes:false,attributeNamePrefix:'@_'});
    for(const name of Object.keys(zip.files)){
      if(/(?:vbaProject|activeX|embeddings)\//i.test(name)||/vbaProject\.bin$/i.test(name)){zip.remove(name);continue;}
      if(name.endsWith('.xml')){const xml=await zip.file(name).async('string');if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new ValidationError('XML entities are not supported');}
      if(!name.endsWith('.rels'))continue;
      const source=await zip.file(name).async('string');
      if(/<!DOCTYPE|<!ENTITY/i.test(source))throw new ValidationError('XML entities are not supported');
      const document=parser.parse(source),rels=document.Relationships?.Relationship;
      if(!document.Relationships)continue;
      document.Relationships.Relationship=(Array.isArray(rels)?rels:rels?[rels]:[]).filter(rel=>rel['@_TargetMode']!=='External'&&!/(?:vbaProject|oleObject|control)$/.test(rel['@_Type']||''));
      zip.file(name,builder.build(document));
    }
    const inputPath=path.join(directory,'slides.pptx');
    await writeFile(inputPath,await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
    await command(office,[`-env:UserInstallation=${pathToFileURL(path.join(directory,'profile')).href}`,'--headless','--safe-mode','--convert-to','pdf:impress_pdf_Export','--outdir',directory,inputPath],{cwd:directory});
    await command(rasterizer,['-jpeg','-jpegopt','quality=72','-scale-to','1280',path.join(directory,'slides.pdf'),path.join(directory,'slide')],{cwd:directory});
    const pages=(await readdir(directory)).filter(name=>/^slide-\d+\.jpg$/.test(name)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
    if(pages.length!==deck.slides.length)throw new ValidationError('Rendered slide count does not match the presentation');
    let bytes=0;
    for(const [index,name] of pages.entries()){
      const image=await readFile(path.join(directory,name));bytes+=image.length;
      if(bytes>8*1024*1024)throw new ValidationError('Rendered deck exceeds the 8 MB image budget. Split this deck into smaller presentations.');
      if(editable)Object.assign(deck.slides[index],layers[index]);
      deck.slides[index].image=`data:image/jpeg;base64,${image.toString('base64')}`;
    }
    return validateDeck(deck);
  }finally{await rm(directory,{recursive:true,force:true});parentPort?.postMessage({temporaryDirectoryRemoved:directory});}
}
