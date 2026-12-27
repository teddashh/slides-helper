import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {parentPort} from 'node:worker_threads';
import JSZip from 'jszip';
import {XMLParser} from 'fast-xml-parser';
import {officeText} from '../core/office-material.js';
import {importPptx} from './pptx.js';
function failure(message,statusCode=422){return Object.assign(new Error(message),{statusCode});}
function pdfText(file){
 return new Promise((resolve,reject)=>{
  const child=spawn(process.env.SLIDES_PDFTOTEXT||'pdftotext',['-layout','-enc','UTF-8',file,'-'],{stdio:['ignore','pipe','ignore'],detached:process.platform!=='win32'});
  if(child.pid)parentPort?.postMessage({childStarted:child.pid});
  let size=0;const chunks=[];let settled=false;
  const kill=()=>{try{process.kill(process.platform==='win32'?child.pid:-child.pid,'SIGKILL');}catch{/* Already exited. */}};
  const done=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);if(child.pid)parentPort?.postMessage({childEnded:child.pid});error?reject(error):resolve(value);};
  const timer=setTimeout(()=>{kill();done(failure('PDF extraction timed out. Split the document.',504));},15000);
  child.stdout.on('data',chunk=>{size+=chunk.length;if(size>512000){kill();done(failure('Extracted material is too large. Split the document.',413));}else chunks.push(chunk);});
  child.once('error',()=>done(failure('PDF material needs Poppler pdftotext installed.',503)));
  child.once('close',code=>done(code===0?null:failure('The PDF could not be read.'),Buffer.concat(chunks).toString('utf8')));
 });
}
export async function extractMaterial({name,bytes}){
 if(typeof name!=='string'||!name.trim()||name.length>200||(/[\\/]/.test(name)||[...name].some(c=>c.charCodeAt(0)<32)))throw failure('Invalid material filename.',400);
 const data=Buffer.from(bytes);if(data.length>20*1024*1024)throw failure('Material exceeds 20 MiB.',413);
 const extension=path.extname(name).toLowerCase();let text;
 if(['.txt','.md','.markdown','.csv'].includes(extension)){
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{throw failure('Text material must use UTF-8.');}
 }else if(extension==='.docx'||extension==='.xlsx'){
  try{text=await officeText(name,data,JSZip,XMLParser);}catch(error){throw failure(error.message,error.statusCode);}
 }else if(extension==='.pptx'){
  const deck=await importPptx(data);text=deck.slides.map(s=>[s.title,s.body,s.notes].filter(Boolean).join('\n')).join('\n\n');
 }else if(extension==='.pdf'){
  if(data.subarray(0,5).toString()!=='%PDF-')throw failure('Invalid PDF file.');
  const dir=await mkdtemp(path.join(tmpdir(),'slides-material-'));parentPort?.postMessage({temporaryDirectory:dir});
  try{const file=path.join(dir,'source.pdf');await writeFile(file,data);text=String(await pdfText(file));}
  finally{await rm(dir,{recursive:true,force:true});parentPort?.postMessage({temporaryDirectoryRemoved:dir});}
 }else throw failure('Supported material: DOCX, XLSX, PDF, PPTX, UTF-8 TXT, Markdown and CSV.',415);
 text=[...text.replace(/\r\n/g,'\n')].map(c=>c.charCodeAt(0)<32&&c!=='\n'&&c!=='\t'?' ':c).join('').trim();
 if(!text)throw failure('No readable text found. Attach an image or provide a text transcript.');
 if(text.length>120000)throw failure('Material exceeds 120,000 characters. Split the document.',413);
 return {name,text,characters:text.length};
}
