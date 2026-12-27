import {sourceUnits,WORKFLOW_LIMITS} from './core/workflow-schema.js';

export function officeFile(file,signal,{brand=false}={}){
 return new Promise((resolve,reject)=>{
  signal.throwIfAborted();
  const worker=new Worker(new URL('./office-worker.js',import.meta.url));
  const stop=()=>{worker.terminate();signal.removeEventListener('abort',cancel);};
  const cancel=()=>{stop();reject(signal.reason);};
  signal.addEventListener('abort',cancel,{once:true});
  const failed=()=>{stop();reject(new Error('Cannot read this Office file. Export as text or CSV.'));};
  worker.onerror=failed;worker.onmessageerror=failed;
  worker.onmessage=({data})=>{stop();if(data.error)reject(new Error(data.error));else resolve(data.result);};
  try{worker.postMessage({file,brand});}catch(error){stop();reject(error);}
 });
}

export async function fileSources(file,{available,imageFile,signal,tr}){
 if(file.size>20*1024*1024)throw new Error(tr('單份素材上限 20 MiB。','Each file must be under 20 MiB.'));
 const source=(text,suffix='')=>({id:crypto.randomUUID(),title:file.name+suffix,text,priority:'must'});
 if(/^image\/(png|jpeg)$/.test(file.type))return [{...source(''),image:await imageFile(file)}];
 let value;
 if(/\.(txt|md|markdown|csv|tsv)$/i.test(file.name)){
  if(file.size>4*WORKFLOW_LIMITS.totalSourceText)throw new Error(tr('請拆成較小的文件。','Split this document into smaller files.'));
  try{value=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
  catch{throw new Error(tr('請另存成 UTF-8 文字檔。','Save the text file in UTF-8.'));}
 }else if(/\.(docx|xlsx)$/i.test(file.name)){
  value=await officeFile(file,signal);
 }else if(/\.(pdf|pptx)$/i.test(file.name)){
  if(!available())throw new Error(tr('PDF／PPTX 請使用本機版，或複製文字貼上。','Use the local app for PDF/PPTX, or paste the text.'));
  const r=await fetch(`./api/material?name=${encodeURIComponent(file.name)}`,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file,signal});
  const result=await r.json();if(!r.ok)throw new Error(result.error);value=result.text;
 }else throw new Error(tr('格式不支援，請另存為文字檔或貼上文字。','Unsupported format. Save as text or paste the content.'));
 if(!value?.trim())throw new Error(tr('沒有可讀文字。','No readable text.'));
 const {totalSourceText,sourceText}=WORKFLOW_LIMITS;
 if(value.length>totalSourceText)throw new Error(tr('素材過長，請拆成較小的文件。','Source is too long. Split the document.'));
 const parts=[];
 for(let offset=0;offset<value.length;){
  let end=offset+sourceText;
  if(end<value.length){
   const line=value.lastIndexOf('\n',end-1);
   if(line>offset+sourceText*0.9)end=line+1;
   if(/[\uD800-\uDBFF]/.test(value[end-1]))end--;
  }
  parts.push(source(value.slice(offset,end),value.length>sourceText?` (${parts.length+1})`:''));
  offset=end;
 }
 return parts;
}

export const longText=text=>text.length>700||sourceUnits(text).length>8;

// Pick actual sentences, keeping their order and the exact numbers. Do not
// turn a truncated fragment of a price or condition into a claim.
export function excerpt(source){
 const units=[...new Set(sourceUnits(source.text))];
 const score=(text,index)=>
  6*Number(/合計|總價|總計|報價|total|subtotal|總額|NT\$|USD|amount/i.test(text))+
  5*Number(/決策|決議|建議|結論|交期|期限|下一步|decision|conclusion|deadline|next steps/i.test(text))+
  2*Number(/\d/.test(text))+Number(index===0)+Number(index===units.length-1);
 const ranked=units.map((text,i)=>({text,i,score:score(text,i)})).sort((a,b)=>b.score-a.score);
 const selected=[];let length=0;
 for(const unit of ranked){
  if(length+unit.text.length>600)continue;
  selected.push(unit);length+=unit.text.length;
  if(selected.length===4)break;
 }
 if(!selected.length)throw new Error('No short passages found. Paste the passages you want to use.');
 return {...source,text:selected.sort((a,b)=>a.i-b.i).map(item=>item.text).join('\n')};
}
