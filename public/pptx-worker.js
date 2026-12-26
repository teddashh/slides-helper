// Classic worker loads the published browser distributions in isolation.
// Artwork paths come from the bundled themes, never from a user-defined URL.
const scope=/** @type {any} */(globalThis);
scope.importScripts('./powerpoint/jszip.min.js','./powerpoint/pptxgen.min.js','./powerpoint/fxparser.min.js');
async function loadImage(image){
 // The local worker's connect-src only allows same-origin requests.
 // Read embedded pixels directly, preserving the original bytes for the PPTX.
 const embedded=/^data:(image\/(?:png|jpeg));base64,/.exec(image);
 let blob;
 if(embedded){
  const binary=atob(image.slice(embedded[0].length));
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  blob=new Blob([bytes],{type:embedded[1]});
 }else{
  if(!/^templates\/assets\/[a-z0-9_-]+\.png$/.test(image))throw new Error('Unsupported slide image');
  const response=await fetch(image,{redirect:'error'});
  if(!response.ok)throw new Error('Missing slide image');
  blob=await response.blob();
 }
 const bitmap=await createImageBitmap(blob,{imageOrientation:'none'});
 const dimensions={width:bitmap.width,height:bitmap.height};
 bitmap.close();
 const data=embedded?image:new scope.FileReaderSync().readAsDataURL(blob);
 return {data,dimensions};
}
scope.onmessage=async({data})=>{
 try{
  const [{writePowerPoint},{iconPaths},response]=await Promise.all([
   import('./core/pptx-export.js'),import('./core/icon-paths.js'),fetch('./templates/themes.json')
  ]);
  if(!response.ok)throw new Error('Missing slide themes');
  const parser=new scope.XMLParser.default({ignoreAttributes:false,attributeNamePrefix:'@_',preserveOrder:true});
  const iconDrawing=(svg,node,id)=>iconPaths(parser.parse(svg),node,id);
  const {narration,...deck}=data;
  const bytes=await writePowerPoint(deck,{
   narration,
   JSZip:scope.JSZip,PptxGenJS:scope.PptxGenJS,iconDrawing,loadImage,themes:await response.json()
  });
  scope.postMessage({blob:new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})});
 }catch(error){scope.postMessage({error:error.message});}
};
