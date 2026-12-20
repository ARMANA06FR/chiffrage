/**
 * EDL 06 IMMO – Stockage local (IndexedDB)
 * Sauvegarde des dossiers, décisions et chiffrages
 */

const DB_NAME = 'edl06_immo';
const DB_VERSION = 1;
const STORE_DOSSIERS = 'dossiers';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_DOSSIERS)) {
        const store = db.createObjectStore(STORE_DOSSIERS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
        store.createIndex('reference', 'reference', { unique: false });
      }
    };
  });
}

async function saveDossier(dossier) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOSSIERS, 'readwrite');
    const store = tx.objectStore(STORE_DOSSIERS);
    dossier.updatedAt = new Date().toISOString();
    if (!dossier.createdAt) dossier.createdAt = dossier.updatedAt;
    const req = store.put(dossier);
    req.onsuccess = () => resolve(dossier.id);
    req.onerror = () => reject(req.error);
  });
}

async function loadDossier(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOSSIERS, 'readonly');
    const req = tx.objectStore(STORE_DOSSIERS).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function listDossiers() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOSSIERS, 'readonly');
    const req = tx.objectStore(STORE_DOSSIERS).getAll();
    req.onsuccess = () => {
      const list = (req.result || []).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function deleteDossier(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOSSIERS, 'readwrite');
    const req = tx.objectStore(STORE_DOSSIERS).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function generateId() {
  return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

window.EDLStorage = {
  saveDossier,
  loadDossier,
  listDossiers,
  deleteDossier,
  generateId
};
