// Dedicated worker. A terminated worker releases its XML, images and ZIP buffers.
export async function browserPowerPoint(deck) {
 const worker=new Worker(new URL('./pptx-worker.js',import.meta.url));
 const signal=AbortSignal.timeout(60000);
 const result=new Promise((resolve,reject)=>{
  worker.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data.blob);
  worker.onerror=event=>reject(new Error(event.message||'PowerPoint exporter could not load'));
  signal.onabort=()=>reject(new Error('PowerPoint export timed out'));
  worker.postMessage(deck);
 });
 try{return await result;}
 finally{worker.terminate();signal.onabort=null;}
}
