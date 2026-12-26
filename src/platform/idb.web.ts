/** Petit magasin clé/valeur dans le navigateur : la base SQLite et les fichiers audio. */
const open = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('talkzy', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('kv');
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function request<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', mode);
    const req = work(tx.objectStore('kv'));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const idbGet = <T,>(key: string) => request<T | undefined>('readonly', (s) => s.get(key));
export const idbSet = (key: string, value: unknown) => request('readwrite', (s) => s.put(value, key));
export const idbDelete = (key: string) => request('readwrite', (s) => s.delete(key));
export const idbKeys = () => request<string[]>('readonly', (s) => s.getAllKeys());
