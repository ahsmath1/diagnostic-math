// Couche IndexedDB. Un seul magasin de vérité pour toute l'application.
export const DB_NAME = 'diagnostic-maths';
export const DB_VERSION = 2;
export const STORES = ['classes', 'students', 'identities', 'exams', 'attendance', 'grids', 'meta'];
let dbp = null;

export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Migrations additives uniquement : on ne supprime jamais un magasin existant.
      if (!db.objectStoreNames.contains('classes')) db.createObjectStore('classes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('students')) db.createObjectStore('students', { keyPath: 'id' }).createIndex('classId', 'classId');
      // Identités (noms) isolées des élèves : l'interface de correction n'y accède jamais.
      if (!db.objectStoreNames.contains('identities')) db.createObjectStore('identities', { keyPath: 'studentId' });
      if (!db.objectStoreNames.contains('exams')) db.createObjectStore('exams', { keyPath: 'id' }).createIndex('classId', 'classId');
      if (!db.objectStoreNames.contains('attendance')) db.createObjectStore('attendance', { keyPath: 'id' }).createIndex('examId', 'examId');
      // v2 (LOT 2) : une grille diagnostique par contrôle ET par version (instantanés immuables une fois figés).
      if (!db.objectStoreNames.contains('grids')) db.createObjectStore('grids', { keyPath: 'id' }).createIndex('examId', 'examId');
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Base bloquée par un autre onglet'));
  });
  return dbp;
}

const wrap = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function getAll(store, indexName, key) {
  const db = await openDB();
  const s = db.transaction(store).objectStore(store);
  return wrap(indexName ? s.index(indexName).getAll(key) : s.getAll());
}
export async function get(store, key) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).get(key));
}
/** Écriture atomique de plusieurs opérations : ops = [['put'|'delete', store, valueOrKey], ...] */
export async function batch(ops) {
  const db = await openDB();
  const names = [...new Set(ops.map(o => o[1]))];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, 'readwrite');
    for (const [op, store, val] of ops) tx.objectStore(store)[op](val);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction annulée'));
  });
}
export const put = (store, val) => batch([['put', store, val]]);
/** Lecture-modification-écriture dans UNE transaction : deux enregistrements simultanés ne peuvent plus s'écraser (même entre deux onglets). */
export async function rmw(store, key, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store); let out;
    const g = os.get(key);
    g.onsuccess = () => { try { out = fn(g.result); os.put(out); } catch (e) { reject(e); try { tx.abort(); } catch { /* déjà annulée */ } } };
    tx.oncomplete = () => resolve(out); tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction annulée'));
  });
}

/** Remplacement complet (restauration) dans UNE transaction : tout ou rien. */
export async function replaceAll(data) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    for (const name of STORES) {
      const s = tx.objectStore(name);
      s.clear();
      for (const row of data[name] || []) s.put(row);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Restauration annulée'));
  });
}
export async function dumpAll() {
  const out = {};
  for (const n of STORES) out[n] = await getAll(n);
  return out;
}
