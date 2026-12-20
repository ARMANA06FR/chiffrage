/**
 * EDL 06 IMMO – Estimation automatique des quantités
 * Heuristiques métier à partir du texte d'observation + type d'élément + poste tarifaire
 */

const SURFACE_HINTS = [
  { re: /(\d+(?:[.,]\d+)?)\s*m[²2]/i, unit: 'm²' },
  { re: /(\d+)\s*(?:carreaux?|carrelages?)/i, unit: 'u' },
  { re: /(\d+)\s*(?:éclats?|impacts?|trous?|fissures?)/i, unit: 'u' },
  { re: /(\d+)\s*(?:ml|mètres?\s*linéaires?)/i, unit: 'ml' },
  { re: /(\d+)\s*(?:portes?|fenêtres?|volets?)/i, unit: 'u' }
];

/**
 * Extrait une quantité depuis le texte d'observation
 */
function extractFromText(text) {
  if (!text) return null;
  for (const h of SURFACE_HINTS) {
    const m = h.re.exec(text);
    if (m) {
      const n = parseFloat(m[1].replace(',', '.'));
      if (!isNaN(n) && n > 0) return { quantite: n, unite: h.unit, source: 'observation' };
    }
  }
  return null;
}

/**
 * Propose une quantité par défaut selon le poste et l'anomalie
 */
function suggestQuantity(anomaly, post) {
  const text = [anomaly.nature, anomaly.observationSortie, anomaly.designation].filter(Boolean).join(' ');

  // 1. Explicit number in observation
  const fromText = extractFromText(text);
  if (fromText) {
    // Align unit if post has different unit
    if (post?.unite && fromText.unite !== post.unite) {
      // keep quantity, trust post unit
      return { quantite: fromText.quantite, unite: post.unite, source: 'observation', note: `Quantité extraite du constat (${fromText.unite})` };
    }
    return { ...fromText, note: 'Quantité extraite du constat' };
  }

  const unite = post?.unite || 'u';
  const des = (post?.designation || '').toLowerCase();
  const cat = (post?.categorie || anomaly.categorie || '').toLowerCase();

  // 2. Heuristics by post type
  if (unite === 'm²') {
    // Localised retouch vs full room
    if (/retouche|locale|≤\s*1\s*m|<=\s*1\s*m/i.test(des)) {
      return { quantite: 1, unite: 'm²', source: 'heuristique', note: 'Retouche localisée (1 m²)' };
    }
    if (/peinture murs|enduit|ponçage/i.test(des)) {
      return { quantite: 8, unite: 'm²', source: 'heuristique', note: 'Estimation indicative pan de mur (à ajuster)' };
    }
    if (/plafond/i.test(des)) {
      return { quantite: 12, unite: 'm²', source: 'heuristique', note: 'Estimation indicative plafond pièce (à ajuster)' };
    }
    if (/carrelage|sol/i.test(des)) {
      return { quantite: 4, unite: 'm²', source: 'heuristique', note: 'Zone localisée sol (à ajuster)' };
    }
    return { quantite: 2, unite: 'm²', source: 'heuristique', note: 'Surface indicative à valider' };
  }

  if (unite === 'ml') {
    if (/joint silicone/i.test(des)) {
      return { quantite: 3, unite: 'ml', source: 'heuristique', note: 'Linéaire joint sanitaire typique' };
    }
    if (/plinthe/i.test(des)) {
      return { quantite: 4, unite: 'ml', source: 'heuristique', note: 'Linéaire plinthe indicatif' };
    }
    return { quantite: 1, unite: 'ml', source: 'heuristique', note: 'À ajuster' };
  }

  // unit = u (forfait / pièce)
  if (/carreau/i.test(des) || /éclat|impact/i.test(text)) {
    const n = extractFromText(text);
    if (n) return n;
    // "2 éclats", "plusieurs"
    if (/plusieurs|nombreux/i.test(text)) {
      return { quantite: 3, unite: 'u', source: 'heuristique', note: 'Plusieurs impacts → 3 unités (à ajuster)' };
    }
    if (/2\s*éclats?|deux\s*éclats?/i.test(text)) {
      return { quantite: 2, unite: 'u', source: 'observation', note: '2 éclats relevés' };
    }
    return { quantite: 1, unite: 'u', source: 'heuristique', note: '1 unité' };
  }

  if (/retouche de peinture locale/i.test(des)) {
    return { quantite: 1, unite: 'u', source: 'heuristique', note: 'Retouche forfaitaire' };
  }

  return { quantite: 1, unite: unite, source: 'defaut', note: 'Quantité par défaut – à valider' };
}

window.EDLQuantities = { extractFromText, suggestQuantity };
