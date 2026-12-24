// Optional argument: path to a trusted older checkout's core/pptx-export.js.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import JSZip from 'jszip';
import {createDeck,createSlide} from '../core/deck.js';
import {writePowerPoint} from '../core/pptx-export.js';
import {iconDrawing} from '../lib/icon-pptx.js';
import themes from '../templates/themes.json' with {type:'json'};

const options={PptxGenJS:createRequire(import.meta.url)('pptxgenjs'),JSZip,iconDrawing,themes};
const variants=[{name:'current',writePowerPoint,times:[],cpu:[]}];
if(process.argv[2]){
 const baseline=await import(pathToFileURL(process.argv[2]).href);
 variants.unshift({name:'baseline',writePowerPoint:baseline.writePowerPoint,times:[],cpu:[]});
}

// A branch directory with a repeated four-by-four service legend. Two services
// change availability on each page. Color changes must survive export.
const deck=createDeck('Library service coverage');
const keys=['users','book','clock','map','building','bus','wifi','info-circle','phone','mail','printer','device-laptop','calendar','message','photo','headphones'];
deck.slides=Array.from({length:30},(_,i)=>{
 const slide=createSlide('Branch '+(i+1),'bullets');
 slide.body='Reader services\nAccess & information\nShared facilities\nProgrammes';
 slide.notes='Report local changes for branch '+(i+1);
 slide.icons=keys.map((id,j)=>({id:'i'+j,icon:'tabler-outline/'+id,color:(i+j)%8===0?'#DD3116':'#007466',x:52+10*(j%4),y:28+15*Math.floor(j/4),w:5,h:8}));
 return slide;
});

async function readParts(bytes){
 const zip=await JSZip.loadAsync(bytes);
 return Promise.all(zip.file(/./).map(async file=>{
  const data=await file.async('nodebuffer');
  if(file.name==='docProps/core.xml')return [file.name,data.toString().replace(/\d{4}-\d\d-\d\dT[\d.:]+Z/g,'timestamp')];
  return [file.name,data];
 }));
}

let expected;
for(let run=0;run<11;run++){
 for(const variant of run%2?[...variants].reverse():variants){
  const cpu=process.cpuUsage(),start=performance.now();
  const bytes=await variant.writePowerPoint(deck,options);
  const elapsed=performance.now()-start;
  const cost=process.cpuUsage(cpu);
  if(run>=2){
   variant.times.push(elapsed);
   variant.cpu.push((cost.user+cost.system)/1000);
  }
  const parts=await readParts(bytes);
  if(!expected)expected=parts;
  else assert.deepEqual(parts,expected);
 }
}
for(const {name,times,cpu} of variants)console.log(JSON.stringify({
 name,slides:deck.slides.length,icons:deck.slides.length*keys.length,parts:expected.length,
 warmups:2,samples:times.length,median_ms:times.sort((a,b)=>a-b)[4],median_cpu_ms:cpu.sort((a,b)=>a-b)[4]
}));
