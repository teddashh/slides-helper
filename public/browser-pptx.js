// Dedicated worker. A terminated worker releases its XML, images and ZIP buffers.
export async function browserPowerPoint(deck,{narration=null,cancel=null}={}) {
 const zh=document.documentElement.lang.startsWith('zh');
 const worker=new Worker(new URL('./pptx-worker.js',import.meta.url));
 const timeout=AbortSignal.timeout(narration?180000:60000);
 const signal=cancel?AbortSignal.any([cancel,timeout]):timeout;
 try{
  return await new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data.blob);
   worker.onerror=event=>{
    event.preventDefault();
    reject(new Error(zh?'匯出工具載入失敗，請確認連線後重試。':'PowerPoint exporter failed to load. Check your connection and retry.'));
   };
   worker.onmessageerror=()=>reject(new Error(zh?'未收到完整的 PPTX，請重試。':'The PowerPoint file was incomplete. Please retry.'));
   signal.throwIfAborted();
   signal.onabort=()=>reject(cancel?.aborted?cancel.reason:new Error(zh?'匯出逾時，請改為單頁匯出或重試。':'Export timed out. Try a single slide or retry.'));
   const buffers=narration?.pages.flatMap(page=>page?[page.wav.buffer]:[])||[];
   worker.postMessage(narration?{...deck,narration}:deck,buffers);
  });
 }finally{worker.terminate();signal.onabort=null;}
}
