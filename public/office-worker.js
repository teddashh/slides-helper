const officeScope=/** @type {any} */(globalThis);
officeScope.importScripts('./powerpoint/jszip.min.js','./powerpoint/fxparser.min.js');
officeScope.onmessage=async({data:file})=>{
 try{
  const {officeText}=await import('./core/office-material.js');
  const text=await officeText(file.name,new Uint8Array(await file.arrayBuffer()),officeScope.JSZip,officeScope.XMLParser.default);
  officeScope.postMessage({text});
 }catch(error){officeScope.postMessage({error:error.message});}
};
