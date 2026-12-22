import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import {createApp} from '../server.js';
import {createDeck,createSlide} from '../core/deck.js';
import {exportPptx,importPptx} from '../lib/pptx.js';
import {visualImportAvailable,importVisualPptx} from '../lib/visual-import.js';
import {DeckStore} from '../lib/store.js';

async function fixture(t){
  const dir=await mkdtemp(path.join(tmpdir(),'slides-test-'));
  const server=createApp({database:path.join(dir,'decks.sqlite')});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});});
  return `http://127.0.0.1:${server.address().port}`;
}
const options=(method,value)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});

test('real HTTP + SQLite CRUD refuses stale writes and restores history',async t=>{
  const base=await fixture(t),original=createDeck('Original');
  let response=await fetch(base+'/api/decks',options('POST',original));assert.equal(response.status,201);
  const created=await response.json();assert.equal(created.revision,1);
  const changed=await (await fetch(base+'/api/decks/'+created.id,options('PUT',{...created,title:'Changed'}))).json();
  assert.equal(changed.revision,2);
  assert.equal((await fetch(base+'/api/decks/'+created.id,options('PUT',created))).status,409);
  const history=await (await fetch(base+'/api/decks/'+created.id+'/history')).json();assert.equal(history.history.length,2);
  const restored=await (await fetch(base+'/api/decks/'+created.id+'/restore',options('POST',{revision:2,targetRevision:1}))).json();
  assert.equal(restored.title,'Original');assert.equal(restored.revision,3);
  assert.equal((await fetch(base+'/api/decks/'+created.id+'?revision=2',{method:'DELETE'})).status,409);
  assert.equal((await fetch(base+'/api/decks/'+created.id+'?revision=3',{method:'DELETE'})).status,204);
  assert.equal((await fetch(base+'/api/decks/'+created.id)).status,404);
});
test('database survives reopening and history keeps the last 50 snapshots',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'slides-db-'));t.after(()=>rm(dir,{recursive:true,force:true}));const filename=path.join(dir,'test.sqlite');
  let store=new DeckStore(filename),deck=store.create(createDeck());
  for(let i=0;i<55;i++)deck=store.update(deck.id,{...deck,title:`Revision ${i}`});
  store.close();store=new DeckStore(filename);t.after(()=>store.close());
  assert.equal(store.get(deck.id).revision,56);assert.equal(store.history(deck.id).length,50);
  assert.throws(()=>store.restore(deck.id,{revision:56,targetRevision:1}),/not found/);
});
test('reject cross-origin requests, invalid hosts and broken input',async t=>{
  const base=await fixture(t);
  assert.equal((await fetch(base+'/api/decks',{headers:{Origin:'https://evil.example'}})).status,403);
  assert.equal(await new Promise((resolve,reject)=>{http.get(base+'/api/decks',{headers:{Host:'evil.example'}},res=>{res.resume();resolve(res.statusCode);}).on('error',reject);}),403);
  assert.equal((await fetch(base+'/api/decks',{method:'POST',body:'{}'})).status,415);
  assert.equal((await fetch(base+'/api/decks',options('POST',{}))).status,400);
  assert.equal((await fetch(base+'/package.json')).status,404);
  assert.equal((await fetch(base+'/core/deck.js')).status,200);
});
test('editable PPTX contains slide text and notes, then imports them in order',async()=>{
  const deck=createDeck('海洋與城市');deck.slides[0].body='An editable paragraph';deck.slides[0].notes='Only the speaker sees this';
  const buffer=await exportPptx(deck),zip=await JSZip.loadAsync(buffer);
  assert.match(await zip.file('ppt/slides/slide1.xml').async('string'),/An editable paragraph/);
  const imported=await importPptx(buffer);
  assert.equal(imported.slides[0].title,deck.title);assert.equal(imported.slides[0].body,deck.slides[0].body);assert.equal(imported.slides[0].notes,deck.slides[0].notes);
});
test('real server converts PPTX in isolated worker threads',async t=>{
  const base=await fixture(t),deck=createDeck('Round trip');
  const result=await fetch(base+'/api/export/pptx',options('POST',deck));assert.equal(result.status,200);
  const imported=await fetch(base+'/api/import/pptx',{method:'POST',body:await result.arrayBuffer()});
  assert.equal(imported.status,200);assert.equal((await imported.json()).title,'Round trip');
  const bad=await fetch(base+'/api/import/pptx',{method:'POST',body:'not a pptx'});assert.equal(bad.status,400);
});
test('PPTX import refuses XML entities and archive expansion bombs',async()=>{
  const zip=new JSZip();zip.file('ppt/presentation.xml','<!DOCTYPE x [<!ENTITY e "bad">]><p:presentation/>');
  await assert.rejects(importPptx(await zip.generateAsync({type:'nodebuffer'})),/entities/);
  const bomb=new JSZip();bomb.file('large.bin',Buffer.alloc(17*1024*1024));
  await assert.rejects(importPptx(await bomb.generateAsync({type:'nodebuffer',compression:'DEFLATE'})),/expands/);
});

test('snapshot failure rolls the deck update back atomically',()=>{
  const store=new DeckStore(':memory:');
  try{
    const deck=store.create(createDeck('Kept'));
    store.db.exec("CREATE TRIGGER reject_history BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT, 'disk write failed'); END");
    assert.throws(()=>store.update(deck.id,{...deck,title:'Lost'}),/disk write failed/);
    assert.equal(store.get(deck.id).title,'Kept');assert.equal(store.get(deck.id).revision,1);
  }finally{store.close();}
});
test('authenticated embedding supports application hosts but rejects cross-origin requests',async t=>{
  const server=createApp({database:':memory:',embedded:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}`;
  const request=headers=>new Promise((resolve,reject)=>http.get(base+'/api/health',{headers},res=>{res.resume();resolve(res.statusCode);}).on('error',reject));
  assert.equal(await request({Host:'workspace.example'}),200);
  assert.equal(await request({Host:'workspace.example',Origin:'https://evil.example'}),403);
});

test('embedded pages carry account-specific cache namespaces without HTML injection',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'slides-html-'));
  await writeFile(path.join(dir,'index.html'),'<html><head></head><body>Deck</body></html>');
  const server=createApp({database:':memory:',publicDirectory:dir,embedded:true,storageNamespace:'account_123'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});});
  const response=await fetch(`http://127.0.0.1:${server.address().port}/`),body=await response.text();
  assert.match(body,/name="storage-namespace" content="account_123"/);
  assert.equal(Number(response.headers.get('content-length')),Buffer.byteLength(body));
  assert.throws(()=>createApp({database:':memory:',storageNamespace:'"><script>'}),/namespace/);
});

test('CPU visual import preserves complete slide imagery and notes in exported PPTX',async t=>{
  if(!await visualImportAvailable()){t.skip('LibreOffice and Poppler are optional CPU tools');return;}
  const deck=createDeck('Visual round trip');deck.slides[0].notes='Keep speaker notes';
  const original=await exportPptx(deck),visual=await importVisualPptx(original);
  assert.match(visual.slides[0].image,/^data:image\/jpeg;base64,/);assert.equal(visual.slides[0].notes,'Keep speaker notes');
  const exported=await JSZip.loadAsync(await exportPptx(visual));
  assert.ok(Object.keys(exported.files).some(name=>name.startsWith('ppt/media/')&&!exported.files[name].dir));
});

test('HTTP visual import waits for process messages and saves the resulting image deck',async t=>{
  if(!await visualImportAvailable()){t.skip('LibreOffice and Poppler are optional CPU tools');return;}
  const base=await fixture(t),pptx=await exportPptx(createDeck('HTTP imagery'));
  const response=await fetch(base+'/api/import/pptx?mode=visual',{method:'POST',body:pptx});
  assert.equal(response.status,200);
  const deck=await response.json();assert.match(deck.slides[0].image,/^data:image\/jpeg;base64,/);
  const saved=await fetch(base+'/api/decks',options('POST',deck));assert.equal(saved.status,201);
});

test('large visual decks above 8 MB can be saved and restored without a body-limit mismatch',async t=>{
  const base=await fixture(t),deck=createDeck('Large visual deck');
  const image='data:image/jpeg;base64,/9j/'+ 'A'.repeat(2*1024*1024);
  deck.slides=Array.from({length:4},(_,i)=>({...createSlide(`Page ${i}`),image}));
  const saved=await fetch(base+'/api/decks',options('POST',deck));assert.equal(saved.status,201);
  const value=await saved.json();assert.equal(value.slides[3].image.length,image.length);
  const restored=await (await fetch(base+'/api/decks/'+value.id)).json();assert.equal(restored.slides[3].image,image);
});
