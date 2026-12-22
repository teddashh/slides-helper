import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {DeckStore} from '../lib/store.js';
import {createDeck,createSlide} from '../core/deck.js';
const store=new DeckStore(':memory:');
for(let i=0;i<60;i++){const d=createDeck(`Deck ${i}`);d.slides=Array.from({length:30},()=>({...createSlide('Evidence'),notes:'A useful speaker note. '.repeat(90)}));store.create(d);}
const projection=()=>store.db.prepare("SELECT id, revision, json_extract(data,'$.title') AS title, json_extract(data,'$.theme') AS theme, json_array_length(data,'$.slides') AS slideCount, updated_at AS updatedAt FROM decks ORDER BY updated_at DESC,id").all().map(row=>({...row}));
const baseline=()=>store.db.prepare('SELECT data,updated_at FROM decks ORDER BY updated_at DESC,id').all().map(row=>{const d=JSON.parse(String(row.data));return {id:d.id,title:d.title,theme:d.theme,revision:d.revision,slideCount:d.slides.length,updatedAt:row.updated_at};});
assert.deepEqual(projection(),baseline());
for(let i=0;i<3;i++){baseline();projection();}
const samples={baseline:[],projection:[]};
for(let i=0;i<9;i++)for(const [name,fn] of i%2?[['projection',projection],['baseline',baseline]]:[['baseline',baseline],['projection',projection]]){
 const start=performance.now();const result=fn();samples[name].push(performance.now()-start);assert.equal(result.length,60);assert.equal(result[0].slideCount,30);
}
const result={decks:60,slides:1800,errors:0};
for(const [name,list] of Object.entries(samples)){list.sort((a,b)=>a-b);result[name]={medianMs:list[4],minMs:list[0],maxMs:list[8]};}
console.log(JSON.stringify(result,null,2));store.close();
