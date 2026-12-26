// Classic worker loads the published browser distributions in isolation.
// Artwork paths come from the bundled themes, never from a user-defined URL.
const scope=/** @type {any} */(globalThis);
scope.importScripts('./powerpoint/jszip.min.js','./powerpoint/pptxgen.min.js','./powerpoint/fxparser.min.js');
async function loadImage(image){
 if(!/^templates\/assets\/[a-z0-9_-]+\.png$/.test(image)&&!/^data:image\/(?:png|jpeg);base64,/.test(image))throw new Error('Unsupported slide image');
 const response=await fetch(image,{redirect:'error'});
 if(!response.ok)throw new Error('Missing slide image');
 const blob=await response.blob();
 const bitmap=await createImageBitmap(blob,{imageOrientation:'none'});
 const dimensions={width:bitmap.width,height:bitmap.height};
 bitmap.close();
 const data=image.startsWith('data:')?image:new scope.FileReaderSync().readAsDataURL(blob);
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
  const bytes=await writePowerPoint(data.deck,{
   narration:data.narration??undefined,
   JSZip:scope.JSZip,PptxGenJS:scope.PptxGenJS,iconDrawing,loadImage,themes:await response.json()
  });
  scope.postMessage({blob:new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})});
 }catch(error){scope.postMessage({error:error.message});}
};
