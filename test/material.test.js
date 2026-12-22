import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server.js';
import {exportPptx} from '../lib/pptx.js';
import {createDeck} from '../core/deck.js';
function pdf(text){
 const stream=`BT /F1 18 Tf 40 120 Td (${text}) Tj ET`;
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
 let source='%PDF-1.4\n';const offsets=[0];for(const [i,obj] of objects.entries()){offsets.push(Buffer.byteLength(source));source+=`${i+1} 0 obj\n${obj}\nendobj\n`;}
 const start=Buffer.byteLength(source);source+=`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n ').join('\n')}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
 return Buffer.from(source);
}
test('material upload extracts real PDF and PPTX through bounded workers',async t=>{
 const server=createApp({database:':memory:'});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin=`http://127.0.0.1:${server.address().port}`;
 const upload=(name,data)=>fetch(`${origin}/api/material?name=${encodeURIComponent(name)}`,{method:'POST',headers:{'content-type':'application/octet-stream'},body:data});
 let r=await upload('facts.md',Buffer.from('Revenue: 42\nRequired evidence.'));assert.equal(r.status,200);assert.match((await r.json()).text,/Revenue: 42/);
 r=await upload('facts.pdf',pdf('Mandatory evidence 42'));assert.equal(r.status,200);assert.match((await r.json()).text,/Mandatory evidence 42/);
 const deck=createDeck('Source presentation');deck.slides[0].body='Do not lose the figure 42';
 r=await upload('facts.pptx',await exportPptx(deck));assert.equal(r.status,200);assert.match((await r.json()).text,/figure 42/);
 for(const [name,data,status] of [['bad.pdf',Buffer.from('fake PDF'),422],['../secret.md',Buffer.from('no'),400],['payload.html',Buffer.from('<script>'),415],['huge.txt',Buffer.from('x'.repeat(120001)),413]]){
  r=await upload(name,data);assert.equal(r.status,status,name);
 }
 r=await fetch(`${origin}/api/material?name=facts.txt`,{method:'POST',headers:{origin:'https://external.example'},body:'private'});assert.equal(r.status,403);
});
