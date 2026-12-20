/**
 * EDL 06 IMMO – Catalogue tarifaire + règles de vétusté
 */

let CATALOG = [];

async function loadCatalog() {
  try {
    const res = await fetch('data/catalogue_tarifs.json');
    CATALOG = await res.json();
    return CATALOG;
  } catch (e) {
    console.error('Erreur chargement catalogue', e);
    return [];
  }
}

function parseVetusteRule(str) {
  if (!str || /aucune|100\s*%/i.test(str)) {
    return { applicable: false, dureeVie: null, franchise: 0, abattementAnnuel: 0, residuel: 1, label: str || 'Aucune' };
  }
  const duree = /(\d+)\s*ans?/.exec(str);
  const franchise = /franchise\s*(\d+)\s*ans?/.exec(str);
  const abatt = /abattement\s*(\d+)\s*%/.exec(str);
  const resid = /résiduel\s*(\d+)\s*%/.exec(str);

  return {
    applicable: true,
    dureeVie: duree ? parseInt(duree[1]) : 10,
    franchise: franchise ? parseInt(franchise[1]) : 0,
    abattementAnnuel: abatt ? parseInt(abatt[1]) / 100 : 0.10,
    residuel: resid ? parseInt(resid[1]) / 100 : 0.20,
    label: str
  };
}

/**
 * Coefficient de vétusté (part restant à charge du locataire)
 * ageYears = âge de l’élément (ou durée de location si date de pose inconnue)
 */
function calculCoefficientVetuste(rule, ageYears) {
  if (!rule || !rule.applicable) return 1;
  const age = Math.max(0, ageYears || 0);
  if (age <= rule.franchise) return 1;

  const yearsAfter = age - rule.franchise;
  let coeff = 1 - (yearsAfter * rule.abattementAnnuel);
  if (coeff < rule.residuel) coeff = rule.residuel;
  if (coeff > 1) coeff = 1;
  if (coeff < 0) coeff = 0;
  return Math.round(coeff * 1000) / 1000;
}

/**
 * Suggestions améliorées – scoring multi-mots + catégorie + mémoire
 */
function suggestPosts(anomaly, max = 6, memoryHints = []) {
  if (!CATALOG.length) return [];

  const text = [
    anomaly.designation,
    anomaly.nature,
    anomaly.observationSortie,
    anomaly.categorie,
    anomaly.materiau
  ].filter(Boolean).join(' ').toLowerCase();

  const keywords = text
    .replace(/[^\wàâäéèêëïîôùûüç\s]/gi, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2);

  // Boost from memory
  const memBoost = {};
  for (const m of memoryHints) {
    if (m.postDesignation) {
      memBoost[m.postDesignation.toLowerCase()] = (memBoost[m.postDesignation.toLowerCase()] || 0) + 8 + (m.count || 0);
    }
  }

  const scored = CATALOG
    .filter(p => !p.posteLourd)
    .map(p => {
      const hay = (p.designation + ' ' + p.categorie).toLowerCase();
      let score = 0;

      for (const kw of keywords) {
        if (hay.includes(kw)) score += kw.length > 4 ? 3 : 1.5;
      }

      // Category match
      const cat = (anomaly.categorie || '').toLowerCase();
      if (cat && p.categorie.toLowerCase().includes(cat)) score += 5;
      if (cat === 'sol' && /carrelage|sol|parquet|moquette/i.test(p.designation)) score += 4;
      if (cat === 'murs' && /peinture|mur|enduit|faïence/i.test(p.designation)) score += 4;
      if (cat === 'plomberie' && /joint|robinet|wc|lavabo|fuite|flexible/i.test(p.designation)) score += 4;
      if ((cat === 'chauffage' || cat === 'vmc') && /clim|split|vmc|radiateur|filtre|télécommande/i.test(p.designation)) score += 4;

      // Keyword heuristics
      if (/éclat|impact|carreau/i.test(text) && /carreau|carrelage|éclat/i.test(p.designation)) score += 6;
      if (/peinture|rebouch/i.test(text) && /peinture|retouche|enduit/i.test(p.designation)) score += 5;
      if (/sirène|alarme/i.test(text) && /sécurité|alarme/i.test(p.designation)) score += 3;
      if (/butée|absent/i.test(text) && /butée|seuil/i.test(p.designation)) score += 4;
      if (/fuite|cumulus|chauffe/i.test(text) && /chauffe-eau|joint|flexible|fuite/i.test(p.designation)) score += 6;
      if (/pile|télécommande/i.test(text) && /télécommande|pile/i.test(p.designation)) score += 5;
      if (/vmc|mal fix/i.test(text) && /vmc|bouche|grille/i.test(p.designation)) score += 4;
      if (/nettoyage|encrass|noirci/i.test(text) && p.categorie === 'Nettoyage') score += 5;

      // Memory boost
      const mb = memBoost[p.designation.toLowerCase()];
      if (mb) score += mb;

      return { ...p, score };
    })
    .filter(p => p.score > 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, max);

  return scored;
}


/**
 * Recherche libre dans le catalogue (tous postes, y compris lourds si includeHeavy)
 */
function searchCatalog(query, options = {}) {
  const q = (query || '').trim().toLowerCase();
  if (!q || q.length < 2) return [];
  const includeHeavy = options.includeHeavy !== false;
  const limit = options.limit || 30;
  const tokens = q.split(/\s+/).filter(Boolean);

  const scored = CATALOG
    .filter(p => includeHeavy || !p.posteLourd)
    .map(p => {
      const hay = (p.designation + ' ' + p.categorie + ' ' + p.unite).toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (hay.includes(t)) score += t.length > 3 ? 3 : 1;
        if (p.designation.toLowerCase().startsWith(t)) score += 2;
        if (p.categorie.toLowerCase().includes(t)) score += 1;
      }
      // exact phrase boost
      if (hay.includes(q)) score += 5;
      return { ...p, score };
    })
    .filter(p => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}

function getCategories() {
  return [...new Set(CATALOG.map(p => p.categorie))].sort();
}

function getCatalog() {
  return CATALOG;
}

window.EDLCatalog = {
  loadCatalog,
  parseVetusteRule,
  calculCoefficientVetuste,
  suggestPosts,
  searchCatalog,
  getCategories,
  getCatalog
};
