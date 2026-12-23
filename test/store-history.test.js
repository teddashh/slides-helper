import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DeckStore} from '../lib/store.js';
import {createDeck,createSlide} from '../core/deck.js';

test('large history summaries stay bounded and existing snapshots remain restorable',()=>{
 const directory=mkdtempSync(path.join(tmpdir(),'slides-history-')),filename=path.join(directory,'decks.sqlite');
 let store=new DeckStore(filename);
 try{
  const original=createDeck('First title'),image='data:image/jpeg;base64,/9j/'+'A'.repeat(1024*1024);
  original.slides=Array.from({length:4},()=>({...createSlide('Image'),image}));
  let deck=store.create(original);
  for(let i=1;i<12;i++)deck=store.update(deck.id,{...deck,title:`Title ${i}`});
  // Reopen a pre-upgrade schema while preserving every existing snapshot.
  store.db.exec('DROP INDEX IF EXISTS history_summaries');store.close();store=null;
  const script=`import {DeckStore} from './lib/store.js';
   const store=new DeckStore(process.argv[1]);global.gc();
   const before=process.memoryUsage().heapUsed;
   const result=store.history(process.argv[2]);
   console.log(JSON.stringify({growth:process.memoryUsage().heapUsed-before,result}));store.close();`;
  const measured=JSON.parse(execFileSync(process.execPath,['--expose-gc','--input-type=module','-e',script,filename,deck.id],{encoding:'utf8',maxBuffer:64*1024}));
  assert.equal(measured.result.length,12);assert.equal(measured.result[0].title,'Title 11');assert.equal(measured.result.at(-1).title,'First title');
  assert.ok(measured.growth<8*1024*1024,`History allocated ${measured.growth} bytes for a tiny summary`);
  store=new DeckStore(filename);
  assert.throws(()=>store.history('missing'),error=>error.statusCode===404);
  const restored=store.restore(deck.id,{revision:12,targetRevision:1});
  assert.equal(restored.title,'First title');assert.equal(restored.slides[0].image,image);assert.equal(store.history(deck.id)[0].title,'First title');
  store.delete(deck.id,13);assert.throws(()=>store.history(deck.id),error=>error.statusCode===404);
 }finally{store?.close();rmSync(directory,{recursive:true,force:true});}
});
