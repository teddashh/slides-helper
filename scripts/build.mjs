import { cp, mkdir, rm, readdir, stat, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
const destination=path.resolve('dist');
await rm(destination,{recursive:true,force:true});
await mkdir(destination,{recursive:true});
for(const entry of await readdir('public'))await cp(path.join('public',entry),path.join(destination,entry),{recursive:true});
for(const entry of ['core','templates'])await cp(entry,path.join(destination,entry),{recursive:true});
await writeFile(path.join(destination,'.nojekyll'),'');
const entrypoint=path.join(destination,'index.html');
await writeFile(entrypoint,(await readFile(entrypoint,'utf8')).replace('<head>','<head><meta name="slides-mode" content="static">'));
async function bytes(dir){let total=0;for(const entry of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);total+=entry.isDirectory()?await bytes(p):(await stat(p)).size;}return total;}
const total=await bytes(destination);
if(total>20*1024*1024)throw new Error('Static site exceeds the 20 MiB budget');
console.log(`Static site: ${total} bytes. Serve dist/ over HTTP.`);
