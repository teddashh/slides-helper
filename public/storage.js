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
