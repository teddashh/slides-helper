import { validateDeck, LIMITS } from './core/deck.js';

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
    const records = [];
    const request = database.transaction('documents').objectStore('documents').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { resolve(records); return; }
      if (String(cursor.key).startsWith('deck:')) records.push(cursor.value);
      cursor.continue();
    };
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

/** Compare and write in one transaction; a stale tab creates a recoverable draft. */
export function saveDeckRecord(database, entry, conflictSuffix) {
  const candidate = { ...entry, deck: validateDeck(entry.deck) };
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('documents', 'readwrite');
    const store = transaction.objectStore('documents');
    const request = store.get(`deck:${entry.deck.id}`);
    let result;
    request.onsuccess = () => {
      try { result = nextRecord(candidate, request.result, conflictSuffix); }
      catch (error) { transaction.abort(); reject(error); return; }
      store.put(result.entry, `deck:${result.entry.deck.id}`);
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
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
export async function recoverDecks(database, conflictSuffix, overflow=null) {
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
          const {entry: recovered} = nextRecord(entry, previous, conflictSuffix);
          store.put(recovered, 'deck:' + recovered.deck.id);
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
      store.delete(`deck:${id}`); store.delete(`history:${id}`); deleted = true;
    };
    transaction.oncomplete = () => resolve(deleted);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// This is the unfinished material form only. It never contains provider settings.
// While IndexedDB commits, retain a synchronous fallback for an immediate reload.
export async function openBriefStore(database,namespace,onError){
 const key='material:unfinished',checkpoint=namespace+'.material.pending';
 let current=null,revision=0;
 try{if(database)current=await readDocument(database,key);}catch{onError();}
 function write(value){
  current=value;
  const token=++revision;
  let checkpointed=false;
  try{
   sessionStorage.setItem(checkpoint,JSON.stringify(value));
   checkpointed=true;
  }catch{
   // An older checkpoint must never supersede a larger, successful DB write.
   try{sessionStorage.removeItem(checkpoint);}catch{/* Session storage unavailable. */}
  }
  if(!database){if(!checkpointed)onError();return;}
  writeDocument(database,key,value).then(()=>{
   if(revision===token&&checkpointed){
    try{sessionStorage.removeItem(checkpoint);}catch{onError();}
   }
  },onError);
 }
 try{
  const pending=sessionStorage.getItem(checkpoint);
  if(pending!==null)write(JSON.parse(pending));
 }catch{if(!database)onError();}
 return {read:()=>current,write};
}
