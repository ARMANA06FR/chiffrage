/**
 * EDL 06 IMMO – Module de qualification juridique & technique
 * Références : loi n° 89-462 du 6 juillet 1989, décret n° 87-712 du 26 août 1987,
 * Code civil (art. 1720, 1730, 1731), jurisprudence usuelle sur usure / vétusté / dégradations.
 */

const QUALIF_RULES = [
  {
    id: 'preexistante',
    when: (a) => a.type === 'preexistante',
    qualification: 'vice_preexistant',
    confiance: 90,
    justification: 'L’anomalie était déjà constatée à l’entrée. Elle ne peut être mise à la charge du locataire (art. 1731 C. civ. a contrario ; charge de la preuve de l’état initial).'
  },
  {
    id: 'usure_legere_longue_duree',
    when: (a, ctx) => {
      const years = ctx.dureeLocationAnnees || 0;
      const mild = /trace|usure|légère|legere|normale|frottement|terni/i.test(a.nature || a.observationSortie || '');
      return years >= 3 && mild && ['nouvelle', 'aggravation'].includes(a.type);
    },
    qualification: 'usure_normale',
    confiance: 75,
    justification: 'Compte tenu de la durée d’occupation et du caractère léger de l’observation, il s’agit vraisemblablement d’usure normale liée à un usage conforme des lieux (art. 7 loi 6 juillet 1989).'
  },
  {
    id: 'manque_entretien',
    when: (a) => /encrass|sale|salissure|moisissure|noirci|graisse|calcaire|détartr|nettoyage|poussière/i.test(
      (a.nature || '') + ' ' + (a.observationSortie || '')
    ),
    qualification: 'defaut_entretien_locataire',
    confiance: 80,
    justification: 'L’observation relève d’un défaut d’entretien courant incombant au locataire (décret 26 août 1987 – réparations locatives : entretien courant, menu entretien, nettoyage).'
  },
  {
    id: 'casse_choc_impact',
    when: (a) => /éclat|impact|casse|cassé|fêlure|trou|rayure|choc|bris|fendu|déchiré/i.test(
      (a.nature || '') + ' ' + (a.observationSortie || '')
    ),
    qualification: 'degradation_locataire',
    confiance: 85,
    justification: 'Trace de choc, d’impact ou de casse non constitutive d’usure normale. Dégradation susceptible d’être imputée au locataire sous réserve de l’état d’entrée et de la vétusté applicable.'
  },
  {
    id: 'fuite_plomberie',
    when: (a) => /fuite|écoulement|humidité|infiltration/i.test(
      (a.nature || '') + ' ' + (a.observationSortie || '')
    ),
    qualification: 'indetermine',
    confiance: 55,
    justification: 'Une fuite peut relever soit d’un défaut d’entretien (joint, flexible), soit d’un vice de l’installation (responsabilité bailleur). Analyse technique complémentaire recommandée.'
  },
  {
    id: 'element_manquant',
    when: (a) => a.type === 'manquant' || /absent|manquant|disparu|non restitué/i.test(a.nature || ''),
    qualification: 'degradation_locataire',
    confiance: 80,
    justification: 'Élément présent à l’entrée et absent à la sortie (ou non restitué). À charge du locataire sauf justification contraire.'
  },
  {
    id: 'amelioration',
    when: (a) => a.type === 'reparation',
    qualification: 'hors_scope',
    confiance: 90,
    justification: 'Amélioration ou réparation constatée : aucun chiffrage à la charge du locataire.'
  }
];

/**
 * Applique les règles juridiques et retourne la meilleure qualification
 */
function qualifyAnomaly(anomaly, context = {}) {
  const matches = [];

  for (const rule of QUALIF_RULES) {
    try {
      if (rule.when(anomaly, context)) {
        matches.push({
          ruleId: rule.id,
          qualification: rule.qualification,
          confiance: rule.confiance,
          justification: rule.justification
        });
      }
    } catch (e) {
      console.warn('Rule error', rule.id, e);
    }
  }

  if (!matches.length) {
    return {
      qualification: anomaly.qualificationProposee || 'indetermine',
      confiance: anomaly.niveauConfiance || 50,
      justification: 'Aucune règle automatique n’a permis de qualifier précisément cette anomalie. Qualification laissée à l’appréciation de l’expert.',
      rulesApplied: []
    };
  }

  // Take highest confidence match
  matches.sort((a, b) => b.confiance - a.confiance);
  const best = matches[0];

  return {
    qualification: best.qualification,
    confiance: best.confiance,
    justification: best.justification,
    rulesApplied: matches.map(m => m.ruleId)
  };
}

/**
 * Durée de location en années (décimal) – pour vétusté
 */
function calcDureeLocationAnnees(dateEntree, dateSortie) {
  if (!dateEntree || !dateSortie) return null;
  const d1 = new Date(dateEntree);
  const d2 = new Date(dateSortie);
  if (isNaN(d1) || isNaN(d2) || d2 <= d1) return null;
  const days = (d2 - d1) / (1000 * 60 * 60 * 24);
  return Math.round((days / 365.25) * 100) / 100;
}

/**
 * Durée arrondie au mois le plus proche : { annees, mois, label }
 * Ex. 2 ans et 9 mois
 */
function calcDureeDetaillee(dateEntree, dateSortie) {
  if (!dateEntree || !dateSortie) return null;
  const d1 = new Date(dateEntree);
  const d2 = new Date(dateSortie);
  if (isNaN(d1) || isNaN(d2) || d2 <= d1) return null;
  let months = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
  // arrondi au mois le plus proche selon le jour
  if (d2.getDate() - d1.getDate() >= 15) months += 1;
  else if (d2.getDate() - d1.getDate() < -15) months -= 1;
  if (months < 0) months = 0;
  const annees = Math.floor(months / 12);
  const mois = months % 12;
  const parts = [];
  if (annees > 0) parts.push(annees + (annees > 1 ? ' ans' : ' an'));
  if (mois > 0) parts.push(mois + (mois > 1 ? ' mois' : ' mois'));
  if (!parts.length) parts.push('moins d\'1 mois');
  return { annees, mois, totalMois: months, label: parts.join(' et ') };
}

/** Format date ISO ou Date → JJ-MM-AAAA */
function formatDateFR(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d)) {
    // already formatted or partial
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return String(dateStr);
  }
  const jj = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const aaaa = d.getFullYear();
  return jj + '-' + mm + '-' + aaaa;
}

window.EDLLegal = { qualifyAnomaly, calcDureeLocationAnnees, calcDureeDetaillee, formatDateFR, QUALIF_RULES };
