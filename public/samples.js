import {normalizeVoice} from './voice-capture.js';
import {validateDeck} from './core/deck.js';
import {voiceKey,voiceSignature,joinTakes} from './core/voice-timeline.js';

// A URL fragment only selects a known example. Never fetch a location supplied by the visitor.
const samples=[
 {id:'ai',folder:'./showcase/ai/',project:'project.json',name:'AI-support'},
 {id:'cinema',folder:'./showcase/cinema/',project:'project.json',name:'Office-cinema'},
 {id:'folio',folder:'./showcase/',project:'folio.json',name:'Folio'}
];

export function samplesFor(language){
 if(language!=='en')return samples;
 return samples.map(({id,name})=>({id,name:name+'-en',folder:'./showcase/en/'+id+'/',project:'project.json'}));
}
export function sampleTrack(folder,index){
 return folder+(index+1)+(folder.startsWith('./showcase/en/')?'.mp3':'.wav');
}

export function requestedLanguage(){
 const value=new URLSearchParams(location.search).get('lang');
 return value==='en'||value==='zh'?value:null;
}

async function asset(path){
 const response=await fetch(path,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error('Unavailable sample');
 return response;
}
export async function loadSample({folder,project}){
 return validateDeck(await(await asset(folder+project)).json());
}
export async function sampleAudio(folder,index){
 const response=await asset(sampleTrack(folder,index));
 return (await normalizeVoice(await response.blob())).wav;
}

// Keep the supplied recordings out of the JSON, revisions and sync payloads.
// Create the copy and its takes together, never writing into an existing draft.
export async function createNarratedCopy(db,deck,folder,stillOnLibrary){
 const takes=await Promise.all(deck.slides.map(async(slide,i)=>{
  const wav=await sampleAudio(folder,i);
  const clip=joinTakes([{wav,drawings:slide.drawings}]);
  const signature=await voiceSignature(deck,slide,null);
  return {key:voiceKey(deck,slide,null),value:{id:crypto.randomUUID(),signature,...clip}};
 }));
 if(!stillOnLibrary())return null;
 const entry={deck,modifiedAt:new Date().toISOString(),dirty:true,storageRevision:1,writeId:crypto.randomUUID()};
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents');
  tx.oncomplete=()=>resolve(entry);
  tx.onabort=()=>reject(tx.error);
  store.add(entry,'deck:'+deck.id);
  for(const {key,value} of takes)store.add(value,key);
 });
}
