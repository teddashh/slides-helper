import {readFile,readdir,stat} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('dist');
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
