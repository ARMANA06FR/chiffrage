/**
 * EDL 06 IMMO – Mémoire métier
 * Mémorise les décisions validées de l’expert pour améliorer les suggestions futures.
 * Stockage IndexedDB dédié, isolé des dossiers clients.
 */

const MEM_DB = 'edl06_memoire';
const MEM_VERSION = 1;
const STORE = 'patterns';

function openMemDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MEM_DB, MEM_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('categorie', 'categorie', { unique: false });
        s.createIndex('natureKey', 'natureKey', { unique: false });
      }
    };
  });
}

function natureKey(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^\wàâäéèêëïîôùûüç\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

async function recordDecision(anomaly, decision, post) {
  if (!decision || decision.statut !== 'validee') return;

  const db = await openMemDB();
  const id = [
    (anomaly.categorie || 'x').slice(0, 20),
    natureKey(anomaly.nature || anomaly.designation).slice(0, 40),
    decision.qualification || ''
  ].join('|');

  const existing = await new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result || null);
  });

  const entry = {
    id,
    categorie: anomaly.categorie || '',
    designation: anomaly.designation || '',
    natureKey: natureKey(anomaly.nature || anomaly.designation),
    natureSample: (anomaly.nature || '').slice(0, 120),
    qualification: decision.qualification,
    postDesignation: post?.designation || null,
    postCategorie: post?.categorie || null,
    postPrixTTC: post?.prixTTC || null,
    quantite: decision.quantite || 1,
    count: (existing?.count || 0) + 1,
    lastUsed: new Date().toISOString()
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(entry);
    tx.oncomplete = () => resolve(entry);
    tx.onerror = () => reject(tx.error);
  });
}

async function findSimilarPatterns(anomaly, limit = 5) {
  const db = await openMemDB();
  const all = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });

  const key = natureKey(anomaly.nature || anomaly.designation);
  const cat = (anomaly.categorie || '').toLowerCase();

  const scored = all.map(p => {
    let score = 0;
    if (p.categorie && cat && p.categorie.toLowerCase() === cat) score += 5;
    if (p.natureKey && key) {
      if (p.natureKey === key) score += 10;
      else if (p.natureKey.includes(key.slice(0, 15)) || key.includes(p.natureKey.slice(0, 15))) score += 4;
    }
    score += Math.min(p.count || 1, 5); // frequency boost
    return { ...p, score };
  })
  .filter(p => p.score >= 5)
  .sort((a, b) => b.score - a.score)
  .slice(0, limit);

  return scored;
}

async function getMemoryStats() {
  const db = await openMemDB();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => {
      const all = req.result || [];
      resolve({
        patterns: all.length,
        totalValidations: all.reduce((s, p) => s + (p.count || 0), 0)
      });
    };
  });
}

window.EDLMemory = { recordDecision, findSimilarPatterns, getMemoryStats, natureKey };
