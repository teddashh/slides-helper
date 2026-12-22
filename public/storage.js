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
/** Compare and write in one transaction; a stale tab creates a recoverable draft. */
export function saveDeckRecord(database, entry, conflictSuffix) {
  const candidate = { ...entry, deck: validateDeck(entry.deck) };
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('documents', 'readwrite');
    const store = transaction.objectStore('documents');
    const request = store.get(`deck:${entry.deck.id}`);
    let result;
    request.onsuccess = () => {
      const previous = request.result;
      const revision = previous?.storageRevision || 0;
      const conflict = revision !== (entry.storageRevision || 0);
      const record = structuredClone(candidate);
      if (conflict) {
        record.deck.id = crypto.randomUUID(); record.deck.revision = 0;
        record.deck.title = (record.deck.title + conflictSuffix).slice(0, LIMITS.title);
        record.storageRevision = 1;
      } else record.storageRevision = revision + 1;
      try { record.deck = validateDeck(record.deck); }
      catch (error) { transaction.abort(); reject(error); return; }
      store.put(record, `deck:${record.deck.id}`);
      result = { entry: record, conflict, previous };
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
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
