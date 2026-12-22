import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {ICONS,searchIcons} from '../core/icons.js';

// Retained baseline is the previous production query, including its slicing rules.
function previousSearch(query='',library='',limit=120,offset=0){
 const terms=String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
 return ICONS.filter(item=>(!library||item.library===library)&&terms.every(term=>`${item.name} ${item.tags} ${item.category}`.toLowerCase().includes(term))).slice(Math.max(0,offset),Math.max(0,offset)+Math.min(500,Math.max(0,limit)));
}
const queries=['book','arrow','人物','圖表','cloud','health','資料','building','user check','arrow left','zzzz',''];
const libraries=['','tabler-outline','tabler-filled','phosphor-duotone'];
let comparisons=0;
for(const query of [...queries,'  ARROW  LEFT  '])for(const library of [...libraries,'unknown'])for(const limit of [-1,0,1,60,120,800])for(const offset of [-1,0,1,60,500]){
 assert.deepEqual(searchIcons(query,library,limit,offset),previousSearch(query,library,limit,offset));comparisons++;
}
const cases=Array.from({length:8},(_,round)=>queries.map((query,index)=>({query,library:libraries[(round+index)%libraries.length],limit:round%2?60:120,offset:round%3?0:60}))).flat();
let checksum=0;
function sample(fn){
 const start=performance.now();let matches=0;
 for(const {query,library,limit,offset}of cases)matches+=fn(query,library,limit,offset).length;
 checksum+=matches;
 return {ms:performance.now()-start,matches};
}
for(let i=0;i<3;i++){sample(previousSearch);sample(searchIcons);}
const previous=[],indexed=[];
for(let i=0;i<9;i++){
 const oldFirst=i%2===0;
 const first=sample(oldFirst?previousSearch:searchIcons),second=sample(oldFirst?searchIcons:previousSearch);
 assert.equal(first.matches,second.matches);
 previous.push(oldFirst?first.ms:second.ms);indexed.push(oldFirst?second.ms:first.ms);
}
const stats=values=>{const sorted=[...values].sort((a,b)=>a-b);return {median_ms:sorted[Math.floor(sorted.length/2)],min_ms:sorted[0],max_ms:sorted.at(-1),samples_ms:values};};
const before=stats(previous),after=stats(indexed);
console.log(JSON.stringify({benchmark:'Repeated local icon search',node:process.version,icons:ICONS.length,queries,calls_per_sample:cases.length,warmup_per_path:3,alternating_samples_per_path:9,output_comparisons:comparisons,checksum,previous:before,indexed:after,median_speedup:before.median_ms/after.median_ms,scope:'Query microbenchmark. The index is built once at module load; cold startup and end-to-end UI latency are not measured.'},null,2));
