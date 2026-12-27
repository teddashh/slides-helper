import {voicePrefix} from './core/voice-timeline.js';
import { validateDeck, validateSlide, LIMITS } from './core/deck.js';

/** Durable browser documents use IndexedDB so visual decks do not hit localStorage's small quota. */
export function openDocumentStore(namespace) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(`${namespace}.documents`, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('documents');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
/** @param {IDBDatabase} database @param {string} key */
export function readDocument(database, key) {
  return new Promise((resolve, reject) => {
    const request = database.transaction('documents').objectStore('documents').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
/** @param {IDBDatabase} database @param {string} key @param {unknown} value */
export function writeDocument(database, key, value) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('documents', 'readwrite');
    transaction.objectStore('documents').put(value, key);
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

/** @param {IDBDatabase} database */
export function readDeckRecords(database) {
  return new Promise((resolve, reject) => {
    // Keep history, onboarding drafts and checkpoints outside the library read.
    const decks = IDBKeyRange.bound('deck:', 'deck;', false, true);
    const request = database.transaction('documents').objectStore('documents').getAll(decks);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function nextRecord(candidate, previous, conflictSuffix) {
  const revision = previous?.storageRevision || 0;
  const conflict = revision !== (candidate.storageRevision || 0);
  const record = structuredClone(candidate);
  if (conflict) {
    record.deck.id = crypto.randomUUID();
    record.deck.revision = 0;
    record.deck.title = (record.deck.title + conflictSuffix).slice(0, LIMITS.title);
    record.storageRevision = 1;
  } else record.storageRevision = revision + 1;
  record.deck = validateDeck(record.deck);
  return { entry: record, conflict, previous };
}

// Revisions live beside the deck. They never enter exports, agent prompts,
// project size validation, or the library scan. Slide IDs survive reordering.
const pageKey=(deckId,slideId)=>`page:${deckId}:${slideId}`;
const removedKey=deckId=>'removed:'+deckId;
export const PAGE_LIMIT=30;

export function changedFields(before,after){
  if(!after)return ['removed'];
  return [...new Set([...Object.keys(before),...Object.keys(after)])].filter(key=>{
    const a=before[key],b=after[key];
    return a!==b&&(typeof a!=='object'||JSON.stringify(a)!==JSON.stringify(b));
  });
}

// Pool original artwork once per page even when its text changes many times.
// The per-page byte guard also bounds dense ink, tables and long scripts.
function packPage(rows){
  const images=[],items=[];
  let bytes=0;
  for(const row of rows.slice(0,PAGE_LIMIT)){
    const count=images.length;
    const encoded=JSON.stringify(row,(key,value)=>{
      if(key!=='image'||typeof value!=='string')return value;
      const i=images.indexOf(value);
      if(i>=0)return i;
      bytes+=value.length;
      return images.push(value)-1;
    });
    bytes+=encoded.length*2;
    if(items.length&&bytes>8*1024*1024){images.length=count;break;}
    items.push(encoded);
  }
  return {images,items};
}
function unpackPage(data){
  if(!data)return [];
  return data.items.map(text=>JSON.parse(text,(key,value)=>
    key==='image'&&typeof value==='number'?data.images[value]:value));
}
export async function readPageHistory(database,deckId,slideId){
  const rows=unpackPage(await readDocument(database,pageKey(deckId,slideId)));
  for(const row of rows){
    row.slide=validateSlide(row.slide);
    if(row.slide.id!==slideId)throw new Error('Invalid slide history');
  }
  return rows;
}
export async function removedPages(database,deckId){
  return await readDocument(database,removedKey(deckId))||[];
}
function saveChanges(store,result){
  const {previous,entry,conflict}=result;
  if(conflict||!previous)return;
  const {id,slides}=entry.deck;
  const next=new Map(slides.map(slide=>[slide.id,slide]));
  const removed=[],at=Date.now();
  for(const [index,slide] of previous.deck.slides.entries()){
    const current=next.get(slide.id),fields=changedFields(slide,current);
    if(!fields.length)continue;
    if(!current)removed.push({id:slide.id,title:slide.title,index});
    const key=pageKey(id,slide.id),request=store.get(key);
    request.onsuccess=()=>{
      const rows=unpackPage(request.result);
      rows.unshift({slide,index,fields,at});
      store.put(packPage(rows),key);
    };
  }
  if(removed.length||slides.length!==previous.deck.slides.length){
    const key=removedKey(id),request=store.get(key);
    request.onsuccess=()=>{
      const rows=[...removed,...(request.result||[]).filter(row=>!next.has(row.id))];
      const keep=Math.max(PAGE_LIMIT,removed.length);
      for(const row of rows.slice(keep))store.delete(pageKey(id,row.id));
      store.put(rows.slice(0,keep),key);
    };
  }
}

/** Compare and write in one transaction; a stale tab creates a recoverable draft. */
export function saveDeckRecord(database, entry, conflictSuffix, withHistory=true) {
  const candidate = { ...entry, deck: validateDeck(entry.deck) };
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('documents', 'readwrite');
    const store = transaction.objectStore('documents');
    const request = store.get(`deck:${entry.deck.id}`);
    let result;
    request.onsuccess = () => {
      try { result = nextRecord(candidate, request.result, conflictSuffix); }
      catch (error) { transaction.abort(); reject(error); return; }
      if(withHistory)saveChanges(store,result);
      store.put(result.entry, `deck:${result.entry.deck.id}`);
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => {
      // Quota abort rolls back the entire transaction, including the new deck.
      // A second compare-and-write must still respect an intervening tab.
      if(withHistory&&transaction.error?.name==='QuotaExceededError'){
        saveDeckRecord(database,candidate,conflictSuffix,false)
          .then(saved=>resolve({...saved,historySkipped:true}),reject);
      }else reject(transaction.error);
    };
  });
}

// Navigation can abort every queued IndexedDB transaction, including an
// explicit commit waiting on a different tab. Keep the unsaved tail in this
// tab until the next open. Large image decks may exceed session storage.
export function checkpointDecks(database, entries, activeWrite, overflow=null) {
  if (!entries.length) return;
  const writes = entries.map(entry => ({
    entry, parent: activeWrite?.id === entry.deck.id ? activeWrite.token : null
  }));
  try {
    sessionStorage.setItem(database.name + '.pending', JSON.stringify(writes));
  } catch {
    // A writer in another tab can block the normal database past pagehide.
    // Commit oversized records independently of that lock.
    const tx = (overflow||database).transaction('documents', 'readwrite');
    const store = tx.objectStore('documents');
    for (const write of writes) store.put(write, 'pending:' + crypto.randomUUID());
    tx.commit();
  }
}

// Consume checkpoints exactly once, in the same transaction as the recovered
// write. Only the interrupted tab's own preceding write may advance its base.
export async function recoverDecks(database, conflictSuffix, overflow=null, withHistory=true) {
  const oversized=new Map();
  if(overflow){
    await new Promise((resolve,reject)=>{
      const tx=overflow.transaction('documents');
      const cursor=tx.objectStore('documents').openCursor(IDBKeyRange.bound('pending:', 'pending;'));
      cursor.onsuccess=()=>{
        const item=cursor.result;
        if(item){oversized.set(item.key,item.value);item.continue();}
      };
      tx.oncomplete=()=>resolve(true);
      tx.onabort=()=>reject(tx.error);
    });
  }
  await new Promise((resolve,reject) => {
    const tx = database.transaction('documents', 'readwrite');
    const store = tx.objectStore('documents');
    for(const [id,write] of oversized)store.put(write,id);
    const key = database.name + '.pending';
    let staged = null;
    try {
      staged = sessionStorage.getItem(key);
      for (const write of JSON.parse(staged || '[]')) {
        validateDeck(write.entry.deck);
        store.put(write, 'pending:' + crypto.randomUUID());
      }
    } catch { /* Storage may be restricted or contain an invalid draft. */ }
    const pending = store.openCursor(IDBKeyRange.bound('pending:', 'pending;'));
    pending.onsuccess = () => {
      const cursor = pending.result;
      if (!cursor) return;
      const {entry, parent} = cursor.value;
      const request = store.get('deck:' + entry.deck.id);
      request.onsuccess = () => {
        const previous = request.result;
        if (previous?.writeId !== entry.writeId || !previous) {
          if (parent && previous?.writeId === parent) entry.storageRevision = previous.storageRevision;
          const result=nextRecord(entry, previous, conflictSuffix);
          if(withHistory)saveChanges(store,result);
          store.put(result.entry, 'deck:' + result.entry.deck.id);
        }
        cursor.delete();
        cursor.continue();
      };
    };
    tx.oncomplete = () => {
      if (staged) {
        try { if (sessionStorage.getItem(key) === staged) sessionStorage.removeItem(key); }
        catch { /* A committed write is recognized by its write ID on retry. */ }
      }
      resolve(true);
    };
    tx.onabort = () => reject(tx.error);
  }).catch(error=>{
    if(withHistory&&error?.name==='QuotaExceededError')return recoverDecks(database,conflictSuffix,overflow,false);
    throw error;
  });
  // Remove only records that are now committed in the primary database.
  if(oversized.size){
    await new Promise((resolve,reject)=>{
      const tx=overflow.transaction('documents','readwrite');
      const store=tx.objectStore('documents');
      for(const id of oversized.keys())store.delete(id);
      tx.oncomplete=()=>resolve(true);
      tx.onabort=()=>reject(tx.error);
    });
  }
  return true;
}
/** Do not delete a newer copy another tab saved while the dialog was open. */
export function deleteDeckRecord(database, id, expectedRevision) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('documents', 'readwrite');
    const store = transaction.objectStore('documents');
    const request = store.get(`deck:${id}`);
    let deleted = false;
    request.onsuccess = () => {
      if ((request.result?.storageRevision || 0) !== expectedRevision) return;
      const prefix=voicePrefix(id);
      store.delete(IDBKeyRange.bound(prefix,prefix+'\uffff'));
      const pages=pageKey(id,'');
      store.delete(IDBKeyRange.bound(pages,pages+'\uffff'));
      store.delete(removedKey(id));
      store.delete(`deck:${id}`); store.delete(`history:${id}`); deleted = true;
    };
    transaction.oncomplete = () => resolve(deleted);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// Every material save replaces only the revision this tab read. Editors that
// diverge from the same revision automatically produce two resumable drafts.
export async function openBriefStore(database,namespace,onError){
 const checkpoint=namespace+'.material.pending',pointer=namespace+'.material.active';
 const key=id=>'material:'+id,summary=id=>'material-summary:'+id;
 let id=null,current=null;
 function select(next,value){
  id=next;current=value;
  try{
   if(id)sessionStorage.setItem(pointer,id);
   else sessionStorage.removeItem(pointer);
  }catch{/* Drafts remain available through the browser's material list. */}
 }
 function write(value,next=value?crypto.randomUUID():null){
  const previous=id;
  let staged=false;
  try{
   sessionStorage.setItem(checkpoint,JSON.stringify({previous,next,value}));
   staged=true;
  }catch{
   try{sessionStorage.removeItem(checkpoint);}catch{/* No tab storage. */}
  }
  select(next,value);
  if(!database){if(!staged)onError();return;}
  try{
   const tx=database.transaction('documents','readwrite'),store=tx.objectStore('documents');
   if(previous){
    store.delete(key(previous));
    store.delete(summary(previous));
   }
   if(next){
    store.put(value,key(next));
    const title=(value.brief||value.sourceName||value.sources?.[0]?.title||value.sourceText||value.audience||'').trim().slice(0,80);
    store.put({id:next,title,at:Date.now()},summary(next));
   }
   tx.oncomplete=()=>{
    if(id===next&&staged){
     try{sessionStorage.removeItem(checkpoint);}catch{onError();}
    }
   };
   tx.onabort=onError;
   tx.commit();
  }catch{onError();}
 }
 let pending,active;
 try{
  active=sessionStorage.getItem(pointer);
  const raw=sessionStorage.getItem(checkpoint);
  if(raw!==null)pending=JSON.parse(raw);
 }catch{if(!database)onError();}
 try{
  if(pending!==undefined){
   if(pending&&Object.hasOwn(pending,'next')){
    id=pending.previous;
    write(pending.value,pending.next);
   }else{
    id='unfinished';
    write(pending);
   }
  }else if(database){
   const saved=await readDocument(database,key(active||'unfinished'));
   if(saved){
    if(active)select(active,saved);
    else{id='unfinished';write(saved);}
   }
  }
 }catch{onError();}
 async function alternatives(){
  if(!database)return [];
  const rows=await new Promise((resolve,reject)=>{
   const store=database.transaction('documents').objectStore('documents');
   const request=store.getAll(IDBKeyRange.bound('material-summary:','material-summary;',false,true));
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
  return rows.filter(row=>row.id!==id).sort((a,b)=>b.at-a.at);
 }
 async function resume(target,isCurrent){
  const previous=id;
  const saved=await readDocument(database,key(target));
  if(!saved||id!==previous||!isCurrent())return false;
  select(target,saved);
  return true;
 }
 // A separate brief must not remove the user's previous draft. Without the
 // document store there is only one recoverable session slot.
 function start(value){
  if(current&&!database)return false;
  select(null,null);write(value);return true;
 }
 return {read:()=>current,write,start,alternatives,resume};
}

// Takes are private, scoped to a browser/account. Do not include them in the
// project, sync queue or history. A late retake must not replace a newer one.
export function writeVoiceTake(db,project,key,previous,value){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents');
  const parent=store.get(`deck:${project.id}`);
  const request=store.get(key);
  let changed=false;
  request.onsuccess=()=>{
   // IndexedDB runs the two reads in order under this transaction's write lock.
   const entry=parent.result;
   if(!entry||entry.storageRevision!==project.storageRevision||entry.writeId!==project.writeId)return;
   if(request.result?.id!==previous?.id)return;
   if(value)store.put(value,key);else store.delete(key);
   changed=true;
  };
  tx.oncomplete=()=>changed?resolve(value):reject(new Error('另一個分頁已更動簡報或錄音，這次未儲存。請重新載入。 / The deck or recording changed in another tab. Not saved. Reload first.'));
  tx.onabort=()=>reject(tx.error||new Error('錄音未儲存。 / Recording was not saved.'));
 });
}
