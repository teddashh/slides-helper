import {readFile,readdir,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import icons from '../core/assets/icon-data.js';
import catalog from '../core/assets/icon-index.js';
import publishedCatalog from '../dist/core/assets/icon-index.js';
import publishedIcons from '../dist/core/assets/icon-data.js';
const root=path.resolve('dist');
// Exercise the lazy module exactly as the static UI and PowerPoint worker load it.
for(const [name,source,published] of [['icon-data',icons,publishedIcons],['icon-index',catalog,publishedCatalog]]){
 assert.deepEqual(published,source,'Published '+name+' differs from source');
 const file='core/assets/'+name+'.js';
 assert((await stat(path.join(root,file))).size<(await stat(file)).size/2,'Unpacked icon module: '+name);
}
let checked=0;
async function visit(directory){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const file=path.join(directory,entry.name);
  if(entry.isDirectory()){await visit(file);continue;}
  if(!/\.(?:html|js)$/.test(file))continue;
  const source=await readFile(file,'utf8');
  const expressions=file.endsWith('.html')?[/\b(?:href|src)="([^"]+)"/g]:[/\bfrom\s+['"]([^'"]+)['"]/g];
  for(const expression of expressions)for(const [,target] of source.matchAll(expression)){
   if(/^(?:https?:|data:|blob:|#)/.test(target))continue;
   if(target.startsWith('/'))throw new Error(`Absolute route breaks project Pages: ${file}: ${target}`);
   const local=path.resolve(path.dirname(file),target.split(/[?#]/)[0]);
   if(!local.startsWith(root+path.sep)&&local!==root)throw new Error(`Link escapes site: ${target}`);
   await stat(local);checked++;
  }
 }
}
await visit(root);console.log(`${checked} static local links/imports verified`);
