/**
 * EDL 06 IMMO – Parser intelligent multi-formats
 * Mapper optimisé pour le format propriétaire (rX.tYs / rX.tYb / emx / baseline / ph)
 */

const ETAT_LABELS = {
  BE: 'Bon état',
  ME: 'Moyen état',
  EU: 'État d’usage',
  NE: 'Neuf',
  NV: 'Non vérifié',
  HS: 'Hors service',
  NF: 'Non fourni',
  absent: 'Absent',
  '': 'Non renseigné'
};

/**
 * Libellés contextuels par type de pièce + code élément
 * Plus précis que le mapping générique
 */
const ELEMENT_LABELS = {
  // Commun
  t0:  { default: 'Porte',          entree: 'Porte d’entrée', sdb: 'Porte salle de bain', wc: 'Porte WC', cuisine: 'Porte cuisine' },
  t1:  { default: 'Serrure / Verrou', entree: 'Serrure électronique', sdb: 'Verrou' },
  t2:  { default: 'Sol',             sdb: 'Sol salle de bain', cuisine: 'Sol cuisine' },
  t3:  { default: 'Sol (suite)',     ext: 'Terrasse / Sol extérieur' },
  t4:  { default: 'Murs',            sdb: 'Murs salle de bain' },
  t5:  { default: 'Plafond',         ext: 'Crépi / Façade' },
  t6:  { default: 'Sol / Carrelage',  base: 'Sol / Carrelage', entree: 'Sol carrelage entrée' },
  t7:  { default: 'Sol (détail)',     entree: 'Sol carrelage (détail)' },
  t8:  { default: 'Murs (peinture)',  entree: 'Murs peinture entrée' },
  t9:  { default: 'Murs / Équipement' },
  t10: { default: 'Climatisation / Chauffage' },
  t11: { default: 'Fenêtres / Vitrages', entree: 'Vitrages / Baie' },
  t14: { default: 'Équipement divers', ext: 'Sol extérieur' },
  t15: { default: 'Prises / Interrupteurs' },
  t17: { default: 'Sanitaires',       sdb: 'Équipements sanitaires' },
  t18: { default: 'VMC / Aération',    sdb: 'VMC salle de bain' }
};

const CATEGORY_MAP = {
  t0: 'menuiserie', t1: 'serrurerie', t2: 'sol', t3: 'sol', t4: 'murs',
  t5: 'plafond', t6: 'sol', t7: 'sol', t8: 'murs', t9: 'murs',
  t10: 'chauffage', t11: 'menuiserie', t14: 'divers', t15: 'electricite',
  t17: 'plomberie', t18: 'vmc'
};

function normalizeEtat(code) {
  if (code === null || code === undefined || code === '') return null;
  const c = String(code).trim().toUpperCase();
  if (['BE', 'ME', 'EU', 'NE', 'NV', 'HS', 'NF'].includes(c)) return c;
  // numeric flags (1) are not états
  if (/^\d+$/.test(c)) return null;
  return code;
}

function getLabel(elemKey, roomType, extraName, fields) {
  // 1. Explicit name from extra definition
  if (extraName) return extraName.trim();
  // 2. nm field (named element)
  if (fields.nm) return String(fields.nm).trim();
  // 3. Contextual label
  const labels = ELEMENT_LABELS[elemKey];
  if (labels) {
    if (roomType && labels[roomType]) return labels[roomType];
    return labels.default || elemKey;
  }
  // 4. Fallback: material as name if short
  if (fields.o && String(fields.o).length < 35) return String(fields.o).trim();
  return elemKey;
}

function parseEdlJson(raw, type) {
  const v = raw.v || raw;
  const roomsDef = raw.rooms || [];
  const extras = raw.x || {};
  const photosRaw = raw.ph || {};

  const pieces = [];

  for (const room of roomsDef) {
    const rid = room.id;
    const roomType = room.t || 'base';
    const roomKeys = Object.keys(v).filter(k => k.startsWith(rid + '.'));

    // Group fields by element id, ignore pure flag keys (t61, t71, t21…)
    const groups = {};
    for (const k of roomKeys) {
      const rest = k.slice(rid.length + 1);

      // Skip pure observation flags: t61, t71, t21, t31, t51, t142…
      if (/^t\d+1$/.test(rest) || /^t\d+2$/.test(rest)) continue;

      let elemId, field;

      if (rest.startsWith('emx')) {
        // Match against known extras for this room
        const roomExtras = extras[rid] || [];
        let matched = null;
        for (const e of roomExtras) {
          if (rest === e.id || rest.startsWith(e.id)) {
            matched = e.id;
            break;
          }
        }
        if (matched) {
          elemId = matched;
          field = rest.slice(matched.length) || 's';
        } else {
          // fallback: take prefix until last letter group
          const m = rest.match(/^(emx[a-z0-9]+?)([a-z]*\d*)$/i);
          elemId = m ? m[1] : rest;
          field = m ? (m[2] || 's') : 's';
        }
      } else {
        const m = rest.match(/^(t\d+)(.*)$/);
        if (!m) continue;
        elemId = m[1];
        field = m[2] || 's';
        // Skip if the whole key is a flag (already handled above, but double-check)
        if (/^t\d+[12]$/.test(rest)) continue;
      }

      if (!groups[elemId]) groups[elemId] = {};
      groups[elemId][field] = v[k];
    }

    const extraDefs = extras[rid] || [];
    const elements = [];

    for (const [elemId, fields] of Object.entries(groups)) {
      // Skip groups that only contain flags / quantities with no état and no observation
      const etat = normalizeEtat(fields.s);
      const hasObs = !!(fields.b && String(fields.b).trim());
      const hasMaterial = !!(fields.o || fields.nm || fields.o2);
      if (etat === null && !hasObs && !hasMaterial) continue;

      const extra = extraDefs.find(e => e.id === elemId);
      const designation = getLabel(elemId, roomType, extra?.n, fields);
      let categorie = CATEGORY_MAP[elemId] || 'divers';
      if (extra?.base) {
        categorie = extra.base.toLowerCase()
          .replace(/[éèê]/g, 'e').replace(/[àâ]/g, 'a')
          .replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
      }

      const materiau = fields.o || fields.o2 || null;
      const observations = [];
      if (fields.b) observations.push(String(fields.b).trim());

      // Quantities
      const quantites = {};
      for (const [fk, fv] of Object.entries(fields)) {
        if (/^c\d+$/.test(fk)) quantites[fk] = fv;
      }

      elements.push({
        id: `${rid}.${elemId}`,
        elemKey: elemId,
        categorie,
        designation,
        materiau: materiau ? String(materiau).trim() : null,
        etat,
        etatLabel: ETAT_LABELS[etat] || (etat ? String(etat) : 'Non renseigné'),
        observations,
        quantites,
        photos: [],
        raw: fields
      });
    }

    // Photos
    const roomPhotosRaw = photosRaw[rid] || [];
    const roomPhotos = (Array.isArray(roomPhotosRaw) ? roomPhotosRaw : [])
      .map((p, i) => {
        const data = typeof p === 'string' ? p : (p?.data || p?.src || null);
        if (!data) return null;
        const src = data.startsWith('data:') ? data : `data:image/jpeg;base64,${data}`;
        return { id: `${rid}_photo_${i}`, src, index: i };
      })
      .filter(Boolean);

    pieces.push({
      id: rid,
      nom: room.n || rid,
      type: roomType,
      elements,
      photos: roomPhotos
    });
  }

  // General photos (equi, cpt…)
  const generalPhotos = [];
  for (const key of ['equi', 'cpt', 'gen']) {
    const arr = photosRaw[key];
    if (!Array.isArray(arr)) continue;
    arr.forEach((p, i) => {
      const data = typeof p === 'string' ? p : (p?.data || p?.src);
      if (!data) return;
      const src = data.startsWith('data:') ? data : `data:image/jpeg;base64,${data}`;
      generalPhotos.push({ id: `${key}_photo_${i}`, src, group: key });
    });
  }

  // General observations
  const observationsGenerales = [];
  if (v.ecsObs) {
    observationsGenerales.push({
      type: 'ecs',
      texte: v.ecsObs,
      designation: 'Chauffe-eau / ECS'
    });
  }
  if (v.net && String(v.net).toLowerCase() !== 'bon') {
    observationsGenerales.push({
      type: 'nettoyage',
      texte: `Nettoyage : ${v.net}`,
      designation: 'Nettoyage'
    });
  }

  return {
    type,
    date: v.date || v.dent || null,
    reference: v.rdv || null,
    libelle: v._libName || null,
    raw,
    meta: {
      adresse: [v.adr, v.cp, v.ville].filter(Boolean).join(' '),
      client: (v.client || v.prop || '').trim(),
      clientRep: (v.clientrep || '').trim(),
      typeBien: [v.typ, v.sousType, v.meub].filter(Boolean).join(' · '),
      expert: v.sgXn || 'ARMANA Frédéric',
      siret: v.sgXsiret || '518 242 540 000 46',
      adresseExpert: v.sgXadr || '485, chemin Thomas Garbies 06610 La Gaude',
      locataires: [v.sorrep, v.entrep, v.sor, v.ent]
        .map(s => (s || '').trim())
        .filter((s, i, arr) => s && arr.indexOf(s) === i),
      locataireEmail: (v.sorem || v.entem || '').trim(),
      locataireTel: (v.sorte || v.entte || '').trim(),
      nouvelleAdresse: [v.nadr, [v.ncp, v.nville].filter(Boolean).join(' ')].filter(Boolean).join(', ').trim()
    },
    pieces,
    observationsGenerales,
    generalPhotos,
    compteurs: {
      electricite: { numero: v.cpc1n, index: v.cpc1a, service: v.cpc1svc, emplacement: v.cpc1e },
      gaz: { numero: v.cpc2n, index: v.cpc2a, service: v.cpc2svc, emplacement: v.cpc2e }
    }
  };
}

window.EDLParser = { parseEdlJson, ETAT_LABELS, ELEMENT_LABELS, normalizeEtat };
