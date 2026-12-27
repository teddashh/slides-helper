export const invalid=()=>{throw new Error('Cannot read this Office file. Save a new DOCX or XLSX copy.');};
export const limit=()=>{throw Object.assign(new Error('Office file is too large. Split the document or export selected rows as CSV.'),{statusCode:413});};
export const children=(nodes,key)=>nodes?.filter(node=>Array.isArray(node[key]))||[];
export const first=(nodes,key)=>children(nodes,key)[0]?.[key];
export const attr=(node,key)=>node?.[':@']?.['@_'+key];

// Read only requested XML parts. The actual bytes inflated count against a
// single budget even if the central directory understates their sizes.
export async function officeParts(bytes,JSZip,XMLParser){
 if(bytes.length>20*1024*1024)limit();
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&view.getUint32(end,true)!==0x06054b50)end--;
 if(end<Math.max(0,bytes.length-65557))invalid();
 if(view.getUint16(end+10,true)>4000)limit();
 const zip=await JSZip.loadAsync(bytes);
 if(Object.keys(zip.files).length>4000)limit();
 const parser=new XMLParser({preserveOrder:true,ignoreAttributes:false,removeNSPrefix:true,trimValues:false,parseTagValue:false});
 let remaining=8*1024*1024;
 async function read(name,optional=false,binaryLimit=0){
  const file=zip.file(name);
  if(!file){if(optional)return [];invalid();}
  if(file.unsafeOriginalName!==name)invalid();
  const raw=await new Promise((resolve,reject)=>{
   const stream=file.internalStream('uint8array'),decoder=new TextDecoder('utf-8',{fatal:true});
   let value='';
   stream.on('data',chunk=>{
    try{
     remaining-=chunk.length;
     if(remaining<0)limit();
     if(binaryLimit){
      if(value.length+chunk.length>binaryLimit)limit();
      for(let offset=0;offset<chunk.length;offset+=8192)value+=String.fromCharCode(...chunk.subarray(offset,offset+8192));
     }else value+=decoder.decode(chunk,{stream:true});
    }catch(error){stream.pause();reject(error);}
   }).on('error',reject).on('end',()=>{
    try{resolve(value+decoder.decode());}catch(error){reject(error);}
   }).resume();
  });
  if(binaryLimit)return btoa(raw);
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))invalid();
  return parser.parse(raw,true);
 }
 return {read,names:Object.keys(zip.files)};
}
