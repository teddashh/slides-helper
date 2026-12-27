import { cp, mkdir, rm, readdir, stat, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import catalog from '../core/assets/icon-index.js';
import icons from '../core/assets/icon-data.js';
const destination=path.resolve('dist');
await rm(destination,{recursive:true,force:true});
await mkdir(destination,{recursive:true});
// These documentation screenshots live in the repository. The editor and
// gallery never request them. Keep the Pages budget for the actual decks.
const screenshots=new Set(['art-studies.png','design-gallery.png','design-studio.png','notes-preview.jpg']);
for(const entry of await readdir('public')){
 if(!screenshots.has(entry))await cp(path.join('public',entry),path.join(destination,entry),{recursive:true});
}
for(const entry of ['core','templates'])await cp(entry,path.join(destination,entry),{recursive:true});
// Keep the lazy import self-contained for offline copies and static hosts.
// Only JSON is compressed. The browser and the PowerPoint worker share this module.
for(const [name,content] of [['icon-data',icons],['icon-index',catalog]]){
 const packed=gzipSync(JSON.stringify(content),{level:9}).toString('base64');
 await writeFile(path.join(destination,'core/assets/'+name+'.js'),`// PPT Master icons. Tabler and Phosphor MIT notices are adjacent.
async function unpack(encoded){
 const binary=atob(encoded),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).json();
}
export default await unpack('${packed}');
`);
}
// Use the browser builds already pinned by the lockfile. Resolve from this
// package so this also works in a parent workspace with hoisted dependencies.
const require=createRequire(import.meta.url);
const vendor=path.join(destination,'powerpoint');
await mkdir(vendor);
for(const [pkg,source,license] of [
 ['jszip','dist/jszip.min.js','LICENSE.markdown'],
 ['pptxgenjs','dist/pptxgen.min.js','LICENSE'],
 ['fast-xml-parser','lib/fxparser.min.js','LICENSE']
]){
 const root=path.resolve(path.dirname(require.resolve(pkg)),'..');
 await cp(path.join(root,source),path.join(vendor,path.basename(source)));
 await cp(path.join(root,license),path.join(vendor,pkg+'-LICENSE.txt'));
}
await writeFile(path.join(destination,'.nojekyll'),'');
const entrypoint=path.join(destination,'index.html');
await writeFile(entrypoint,(await readFile(entrypoint,'utf8')).replace('<head>','<head><meta name="slides-mode" content="static">'));
async function bytes(dir){let total=0;for(const entry of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);total+=entry.isDirectory()?await bytes(p):(await stat(p)).size;}return total;}
const total=await bytes(destination);
if(total>20*1024*1024)throw new Error('Static site exceeds the 20 MiB budget');
console.log(`Static site: ${total} bytes. Serve dist/ over HTTP.`);
