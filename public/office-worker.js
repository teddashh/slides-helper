const officeScope=/** @type {any} */(globalThis);
officeScope.importScripts('./powerpoint/jszip.min.js','./powerpoint/fxparser.min.js');
officeScope.onmessage=async({data:{file,brand}})=>{
 try{
  const read=brand?(await import('./core/office-brand.js')).officeBrand:(await import('./core/office-material.js')).officeText;
  const result=await read(file.name,new Uint8Array(await file.arrayBuffer()),officeScope.JSZip,officeScope.XMLParser.default);
  officeScope.postMessage({result});
 }catch(error){officeScope.postMessage({error:error.message});}
};
