import {LIMITS,validateDeck} from './deck.js';

const unsupported=()=>new Error('Choose a valid agent ZIP with project.json or the revised JSON.');
const tooLarge=()=>new Error('The project JSON exceeds 20 MiB.');
const decoder=new TextDecoder('utf-8',{fatal:true});
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
 return n;
});

// The local agent exporter writes classic ZIPs with sizes in local headers.
// Never extract other members, use archive paths on disk or load bundled code.
async function projectText(file,signal){
 const end=new DataView(await file.slice(-22).arrayBuffer());
 if(end.byteLength!==22||end.getUint32(0,true)!==0x06054b50)throw unsupported();
 const total=end.getUint16(10,true),directory=end.getUint32(16,true);
 if(total>256||directory+end.getUint32(12,true)!==file.size-22)throw unsupported();
 let offset=0,record;
 for(let i=0;i<total;i++){
  signal?.throwIfAborted();
  const header=new DataView(await file.slice(offset,offset+30).arrayBuffer());
  if(header.byteLength!==30||header.getUint32(0,true)!==0x04034b50||header.getUint16(6,true)&9)throw unsupported();
  const compressed=header.getUint32(18,true),length=header.getUint16(26,true);
  const name=offset+30,start=name+length+header.getUint16(28,true);
  offset=start+compressed;
  if(offset>directory)throw unsupported();
  if(length===12&&await file.slice(name,name+length).text()==='project.json'){
   if(record)throw unsupported();
   record={header,data:file.slice(start,offset)};
  }
 }
 if(!record||offset!==directory)throw unsupported();
 const {header,data}=record,method=header.getUint16(8,true),size=header.getUint32(22,true);
 if(size>LIMITS.deckBytes)throw tooLarge();
 if(method!==0&&method!==8)throw unsupported();
 const bytes=new Uint8Array(size);
 // Check the actual decompressed length even if a corrupt archive lies about it.
 const stream=method===8?data.stream().pipeThrough(new DecompressionStream('deflate-raw')):data.stream();
 const reader=stream.getReader();
 let read=0,crc=-1;
 try{
  for(;;){
   signal?.throwIfAborted();
   const {value,done}=await reader.read();
   if(done)break;
   if(read+value.length>size)throw unsupported();
   bytes.set(value,read);read+=value.length;
   for(const byte of value)crc=crcTable[(crc^byte)&255]^(crc>>>8);
  }
 }finally{await reader.cancel();}
 if(read!==size||(~crc>>>0)!==header.getUint32(14,true))throw unsupported();
 return decoder.decode(bytes);
}
export async function readRevision(file,signal=undefined){
 if(!/\.(zip|json)$/i.test(file.name))throw unsupported();
 const zipped=/\.zip$/i.test(file.name);
 if(!zipped&&file.size>LIMITS.deckBytes)throw tooLarge();
 const text=zipped?await projectText(file,signal):decoder.decode(await file.arrayBuffer());
 signal?.throwIfAborted();
 const result=JSON.parse(text);
 return validateDeck(result?.deck??result);
}
