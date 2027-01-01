/**
 * EDL 06 IMMO – Moteur de comparaison intelligent
 */

function compareEdls(edlEntree, edlSortie) {
  const anomalies = [];
  let idCounter = 1;

  const piecesMap = new Map();

  const allPieceIds = new Set([
    ...edlEntree.pieces.map(p => p.id),
    ...edlSortie.pieces.map(p => p.id)
  ]);

  for (const pid of allPieceIds) {
    const pE = edlEntree.pieces.find(p => p.id === pid);
    const pS = edlSortie.pieces.find(p => p.id === pid);
    const nom = (pS || pE)?.nom || pid;

    piecesMap.set(pid, { id: pid, nom, entree: pE, sortie: pS });

    const elementsE = pE?.elements || [];
    const elementsS = pS?.elements || [];

    const allElemKeys = new Set([
      ...elementsE.map(e => e.elemKey),
      ...elementsS.map(e => e.elemKey)
    ]);

    for (const ek of allElemKeys) {
      const elE = elementsE.find(e => e.elemKey === ek);
      const elS = elementsS.find(e => e.elemKey === ek);

      const anomaly = analyseElement(elE, elS, pid, nom, idCounter++);
      if (anomaly) {
        // Attach photos of the room
        if (pS?.photos?.length) anomaly.photosSortie = pS.photos.slice(0, 10);
        if (pE?.photos?.length) anomaly.photosEntree = pE.photos.slice(0, 10);
        anomalies.push(anomaly);
      }
    }
  }

  // General observations
  for (const obs of edlSortie.observationsGenerales || []) {
    const alreadyInEntree = (edlEntree.observationsGenerales || []).some(
      o => o.texte === obs.texte
    );
    if (!alreadyInEntree && obs.texte) {
      anomalies.push({
        id: `a${idCounter++}`,
        pieceId: 'general',
        pieceNom: 'Général / Équipements',
        elementId: null,
        designation: obs.designation || (obs.type === 'ecs' ? 'Chauffe-eau / ECS' : 'Observation générale'),
        categorie: obs.type || 'divers',
        type: 'nouvelle',
        etatEntree: null,
        etatSortie: null,
        etatEntreeLabel: null,
        etatSortieLabel: null,
        observationEntree: null,
        observationSortie: obs.texte,
        nature: obs.texte,
        qualificationProposee: obs.type === 'ecs' ? 'degradation_locataire' : 'indetermine',
        niveauConfiance: 65,
        explicationIA: `Observation présente uniquement à la sortie : « ${obs.texte} ». À qualifier manuellement.`,
        photosEntree: [],
        photosSortie: (edlSortie.generalPhotos || []).slice(0, 8),
        statut: 'a_valider'
      });
    }
  }

  const stats = {
    nouvelle: anomalies.filter(a => a.type === 'nouvelle').length,
    aggravation: anomalies.filter(a => a.type === 'aggravation').length,
    preexistante: anomalies.filter(a => a.type === 'preexistante').length,
    indetermine: anomalies.filter(a => a.type === 'indetermine').length,
    reparation: anomalies.filter(a => a.type === 'reparation').length,
    manquant: anomalies.filter(a => a.type === 'manquant').length
  };

  // Apply legal qualification
  const duree = (typeof EDLLegal !== 'undefined')
    ? EDLLegal.calcDureeLocationAnnees(edlEntree.date, edlSortie.date)
    : null;
  const dureeDetail = (typeof EDLLegal !== 'undefined' && EDLLegal.calcDureeDetaillee)
    ? EDLLegal.calcDureeDetaillee(edlEntree.date, edlSortie.date)
    : null;
  const ctx = { dureeLocationAnnees: duree };

  for (const a of anomalies) {
    if (typeof EDLLegal !== 'undefined') {
      const q = EDLLegal.qualifyAnomaly(a, ctx);
      a.qualificationProposee = q.qualification;
      a.niveauConfiance = Math.max(a.niveauConfiance || 50, q.confiance);
      a.justificationJuridique = q.justification;
      a.rulesApplied = q.rulesApplied;
    }
  }

  const locataires = [
    ...(edlSortie.meta?.locataires || []),
    ...(edlEntree.meta?.locataires || [])
  ].filter((s, i, arr) => s && arr.indexOf(s) === i);

  return {
    anomalies,
    pieces: Array.from(piecesMap.values()),
    stats,
    dureeLocationAnnees: duree,
    dureeDetail,
    meta: {
      adresse: edlSortie.meta?.adresse || edlEntree.meta?.adresse,
      client: edlSortie.meta?.client || edlEntree.meta?.client,
      dateEntree: edlEntree.date,
      dateSortie: edlSortie.date,
      reference: edlSortie.reference || edlEntree.reference,
      typeBien: edlSortie.meta?.typeBien || edlEntree.meta?.typeBien,
      locataires,
      nouvelleAdresse: edlSortie.meta?.nouvelleAdresse || edlEntree.meta?.nouvelleAdresse || '',
      locataireEmail: edlSortie.meta?.locataireEmail || edlEntree.meta?.locataireEmail || '',
      locataireTel: edlSortie.meta?.locataireTel || edlEntree.meta?.locataireTel || ''
    }
  };
}

function analyseElement(elE, elS, pieceId, pieceNom, id) {
  if (!elE && !elS) return null;

  // Only in sortie
  if (!elE && elS) {
    const hasObs = elS.observations?.length > 0;
    const isBad = elS.etat && !['BE', 'NE'].includes(elS.etat);
    if (!hasObs && !isBad) return null;

    return makeAnomaly({
      id: `a${id}`,
      pieceId, pieceNom,
      elementId: elS.id,
      designation: elS.designation,
      categorie: elS.categorie,
      materiau: elS.materiau,
      type: hasObs || isBad ? 'nouvelle' : 'indetermine',
      etatEntree: null,
      etatSortie: elS.etat,
      etatEntreeLabel: 'Non renseigné',
      etatSortieLabel: elS.etatLabel,
      observationEntree: null,
      observationSortie: elS.observations?.join(' · ') || null,
      nature: elS.observations?.[0] || `État ${elS.etatLabel}`,
      qualificationProposee: isBad ? 'degradation_locataire' : 'indetermine',
      niveauConfiance: hasObs ? 70 : 40,
      explicationIA: buildExplication(null, elS)
    });
  }

  // Only in entrée
  if (elE && !elS) {
    return makeAnomaly({
      id: `a${id}`,
      pieceId, pieceNom,
      elementId: elE.id,
      designation: elE.designation,
      categorie: elE.categorie,
      materiau: elE.materiau,
      type: 'manquant',
      etatEntree: elE.etat,
      etatSortie: null,
      etatEntreeLabel: elE.etatLabel,
      etatSortieLabel: 'Absent / Non relevé',
      observationEntree: elE.observations?.join(' · ') || null,
      observationSortie: null,
      nature: 'Élément non relevé à la sortie',
      qualificationProposee: 'indetermine',
      niveauConfiance: 50,
      explicationIA: `Élément présent à l’entrée (${elE.etatLabel}) mais absent du relevé de sortie.`
    });
  }

  // Both present
  const etatE = elE.etat;
  const etatS = elS.etat;
  const obsE = (elE.observations || []).join(' · ').trim();
  const obsS = (elS.observations || []).join(' · ').trim();

  const etatChanged = etatE !== etatS;
  const obsChanged = normalizeText(obsE) !== normalizeText(obsS);
  const obsAggravated = obsChanged && obsS && (!obsE || obsS.length > obsE.length + 8);

  const rank = { NE: 0, BE: 1, EU: 2, ME: 3, HS: 4, NV: 1.5, NF: 1.5 };
  const rankE = rank[etatE] ?? 1;
  const rankS = rank[etatS] ?? 1;
  const stateWorsened = rankS > rankE + 0.4;
  const stateImproved = rankS < rankE - 0.4;

  let type = 'identique';
  let qualification = 'usure_normale';
  let confiance = 80;
  let nature = 'Aucun changement notable';

  if (stateWorsened && obsAggravated) {
    type = 'aggravation';
    qualification = 'degradation_locataire';
    confiance = 85;
    nature = obsS || `Aggravation d’état (${etatE} → ${etatS})`;
  } else if (stateWorsened) {
    type = 'aggravation';
    qualification = 'degradation_locataire';
    confiance = 75;
    nature = `État dégradé : ${etatE} → ${etatS}`;
  } else if (obsAggravated || (obsS && !obsE)) {
    type = 'nouvelle';
    qualification = 'degradation_locataire';
    confiance = 72;
    nature = obsS;
  } else if (obsChanged && obsE && obsS) {
    type = 'indetermine';
    qualification = 'indetermine';
    confiance = 55;
    nature = `Observation modifiée`;
  } else if (stateImproved) {
    type = 'reparation';
    qualification = 'indetermine';
    confiance = 60;
    nature = `Amélioration d’état : ${etatE} → ${etatS}`;
  } else if (!etatChanged && !obsChanged) {
    return null; // identical → skip
  }

  // Pre-existing check
  if ((type === 'nouvelle' || type === 'aggravation') && obsE) {
    const normE = normalizeText(obsE);
    const normS = normalizeText(obsS);
    if (normE === normS) {
      type = 'preexistante';
      qualification = 'vice_preexistant';
      confiance = 82;
      nature = `Déjà signalé à l’entrée : ${obsE}`;
    } else if (normS.includes(normE.slice(0, Math.min(25, normE.length))) && normS.length > normE.length + 5) {
      type = 'aggravation';
      qualification = 'degradation_locataire';
      nature = `Aggravation d’une observation préexistante`;
      confiance = 80;
    }
  }

  return makeAnomaly({
    id: `a${id}`,
    pieceId, pieceNom,
    elementId: elS.id,
    designation: elS.designation || elE.designation,
    categorie: elS.categorie || elE.categorie,
    materiau: elS.materiau || elE.materiau,
    type,
    etatEntree: etatE,
    etatSortie: etatS,
    etatEntreeLabel: elE.etatLabel,
    etatSortieLabel: elS.etatLabel,
    observationEntree: obsE || null,
    observationSortie: obsS || null,
    nature,
    qualificationProposee: qualification,
    niveauConfiance: confiance,
    explicationIA: buildExplication(elE, elS, type)
  });
}

function makeAnomaly(obj) {
  return {
    photosEntree: [],
    photosSortie: [],
    statut: 'a_valider',
    ...obj
  };
}

function normalizeText(t) {
  return (t || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function buildExplication(elE, elS, type) {
  const parts = [];
  if (elE) {
    parts.push(`Entrée : état ${elE.etatLabel}${elE.observations?.length ? ' – ' + elE.observations.join(', ') : ''}`);
  } else {
    parts.push(`Entrée : non relevé`);
  }
  if (elS) {
    parts.push(`Sortie : état ${elS.etatLabel}${elS.observations?.length ? ' – ' + elS.observations.join(', ') : ''}`);
  }
  if (type === 'aggravation') {
    parts.push('Analyse : l’état ou l’observation s’est dégradé(e) entre l’entrée et la sortie. Qualification proposée : dégradation potentiellement imputable au locataire (sous réserve de validation experte).');
  } else if (type === 'nouvelle') {
    parts.push('Analyse : nouvelle observation ou dégradation non signalée à l’entrée.');
  } else if (type === 'preexistante') {
    parts.push('Analyse : l’anomalie était déjà présente à l’entrée. Elle ne devrait pas être mise à la charge du locataire.');
  }
  return parts.join('\n');
}

window.EDLComparator = { compareEdls };
