import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {DeckStore} from '../lib/store.js';
import {createDeck,createSlide} from '../core/deck.js';
const store=new DeckStore(':memory:');
try{
 const original=createDeck('History workload'),image='data:image/jpeg;base64,/9j/'+'A'.repeat(1024*1024);
 original.slides=Array.from({length:4},()=>({...createSlide('Image'),image}));
 let deck=store.create(original);
 for(let i=1;i<12;i++)deck=store.update(deck.id,{...deck,title:`Revision ${i}`});
 const baseline=()=>{store.get(deck.id);return store.db.prepare('SELECT revision,data,updated_at FROM history WHERE deck_id=? ORDER BY revision DESC').all(deck.id).map(row=>({revision:row.revision,title:JSON.parse(String(row.data)).title,updatedAt:row.updated_at}));};
 const summary=()=>store.history(deck.id),expected=baseline();assert.deepEqual(summary(),expected);
 for(let i=0;i<3;i++){baseline();summary();}
 const samples={baseline:[],summary:[]},heap={baseline:[],summary:[]};
 for(let i=0;i<9;i++)for(const [name,fn] of i%2?[['summary',summary],['baseline',baseline]]:[['baseline',baseline],['summary',summary]]){
  global.gc?.();const before=process.memoryUsage().heapUsed,start=performance.now(),result=fn();
  samples[name].push(performance.now()-start);heap[name].push(process.memoryUsage().heapUsed-before);assert.deepEqual(result,expected);
 }
 const report={revisions:12,deckBytes:Buffer.byteLength(JSON.stringify(deck)),resultBytes:Buffer.byteLength(JSON.stringify(expected)),errors:0};
 for(const name of Object.keys(samples)){samples[name].sort((a,b)=>a-b);heap[name].sort((a,b)=>a-b);report[name]={medianMs:samples[name][4],minMs:samples[name][0],maxMs:samples[name][8],medianHeapGrowthBytes:heap[name][4]};}
 report.queryPlan=store.db.prepare("EXPLAIN QUERY PLAN SELECT revision,json_extract(data,'$.title') AS title,updated_at AS updatedAt FROM history WHERE deck_id=? ORDER BY revision DESC").all(deck.id).map(row=>row.detail);
 console.log(JSON.stringify(report,null,2));
}finally{store.close();}
