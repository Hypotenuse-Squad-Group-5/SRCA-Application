/* Phone-side storage (IndexedDB). Every field entry and photo is saved
   HERE FIRST, then uploaded by sync.js — one path whether online or
   offline (spec decision 5). No fixed queue limit: capacity is the
   phone's storage. */
(function () {
  const DB_NAME = 'srandc-field';
  let dbPromise;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('entries', { keyPath: 'client_uuid' });
        const photos = db.createObjectStore('photos', { keyPath: 'client_uuid' });
        photos.createIndex('entry_uuid', 'entry_uuid');
        db.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function run(store, mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const result = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(result && 'result' in result ? result.result : result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Storage aborted (phone may be full)'));
    }));
  }

  const FieldDB = {
    get: (store, key) => run(store, 'readonly', s => s.get(key)),
    put: (store, value) => run(store, 'readwrite', s => s.put(value)),
    del: (store, key) => run(store, 'readwrite', s => s.delete(key)),
    all: store => run(store, 'readonly', s => s.getAll()),
    photosFor: entryUuid => run('photos', 'readonly', s => s.index('entry_uuid').getAll(entryUuid)),
    getMeta: key => run('meta', 'readonly', s => s.get(key)).then(r => (r ? r.value : null)),
    setMeta: (key, value) => run('meta', 'readwrite', s => s.put({ key, value })),
    uuid: () => (crypto.randomUUID ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15);
          return (c === 'x' ? r : (r & 3) | 8).toString(16);
        })),
  };
  window.FieldDB = FieldDB;
})();
