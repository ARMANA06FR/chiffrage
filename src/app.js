/**
 * EDL 06 IMMO – Application principale (Phase 1)
 */

let state = {
  edlEntree: null,
  edlSortie: null,
  comparison: null,
  selectedAnomalyId: null,
  filter: 'all',
  hideSame: false,
  decisions: {},
  chiffrageLines: []
};

const QUALIF_LABELS = {
  usure_normale: 'Usure normale',
  vetuste: 'Vétusté',
  degradation_locataire: 'Dégradation locataire',
  defaut_entretien_locataire: 'Défaut d’entretien locataire',
  vice_preexistant: 'Vice préexistant',
  responsabilite_bailleur: 'Responsabilité bailleur',
  indetermine: 'Indéterminé',
  hors_scope: 'Hors scope'
};

const TYPE_LABELS = {
  nouvelle: 'Nouvelle',
  aggravation: 'Aggravation',
  preexistante: 'Préexistante',
  reparation: 'Réparation / Amélioration',
  manquant: 'Manquant',
  indetermine: 'Indéterminée',
  identique: 'Identique'
};

document.addEventListener('DOMContentLoaded', async () => {
  await EDLCatalog.loadCatalog();
  document.getElementById('catalog-count').textContent =
    `${EDLCatalog.getCatalog().length} postes · Vétusté intégrée`;

  bindImport();
  bindFilters();
  document.getElementById('btn-comparer').addEventListener('click', runComparison);
  document.getElementById('btn-load-exemple').addEventListener('click', loadExemple);
  document.getElementById('btn-back-import').addEventListener('click', () => {
    document.getElementById('section-results').classList.add('hidden');
    document.getElementById('section-import').classList.remove('hidden');
  });
  document.getElementById('btn-new-dossier').addEventListener('click', () => location.reload());
});

function bindImport() {
  document.getElementById('file-entree').addEventListener('change', e => handleFile(e.target.files[0], 'entree'));
  document.getElementById('file-sortie').addEventListener('change', e => handleFile(e.target.files[0], 'sortie'));
  setupDrop('drop-entree', 'entree');
  setupDrop('drop-sortie', 'sortie');
}

function setupDrop(id, type) {
  const el = document.getElementById(id);
  el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('border-brand-500'); });
  el.addEventListener('dragleave', () => el.classList.remove('border-brand-500'));
  el.addEventListener('drop', e => {
    e.preventDefault();
    el.classList.remove('border-brand-500');
    if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0], type);
  });
}

async function handleFile(file, type) {
  if (!file) return;
  try {
    const text = await file.text();
    const json = JSON.parse(text);
    const parsed = EDLParser.parseEdlJson(json, type);
    if (type === 'entree') {
      state.edlEntree = parsed;
      showFileInfo('entree', file.name, parsed);
    } else {
      state.edlSortie = parsed;
      showFileInfo('sortie', file.name, parsed);
    }
    updateCompareButton();
  } catch (err) {
    alert(`Erreur de lecture du fichier ${type} : ${err.message}`);
    console.error(err);
  }
}

function showFileInfo(type, name, parsed) {
  document.getElementById(`info-${type}`).classList.remove('hidden');
  document.getElementById(`name-${type}`).textContent = name;
  const photoCount = parsed.pieces.reduce((s, p) => s + (p.photos?.length || 0), 0) + (parsed.generalPhotos?.length || 0);
  document.getElementById(`meta-${type}`).textContent =
    `${parsed.date || 'Date inconnue'} · ${parsed.pieces.length} pièces · ${photoCount} photos · ${parsed.meta?.adresse || ''}`;
}

function updateCompareButton() {
  document.getElementById('btn-comparer').disabled = !(state.edlEntree && state.edlSortie);
}

async function loadExemple() {
  try {
    const [entRes, sorRes] = await Promise.all([
      fetch('data/edl_entree_exemple.json'),
      fetch('data/edl_sortie_exemple.json')
    ]);
    state.edlEntree = EDLParser.parseEdlJson(await entRes.json(), 'entree');
    state.edlSortie = EDLParser.parseEdlJson(await sorRes.json(), 'sortie');
    showFileInfo('entree', 'edl_entree_exemple.json', state.edlEntree);
    showFileInfo('sortie', 'edl_sortie_exemple.json', state.edlSortie);
    updateCompareButton();
  } catch (err) {
    alert('Impossible de charger les exemples : ' + err.message);
  }
}

function runComparison() {
  if (!state.edlEntree || !state.edlSortie) return;
  state.comparison = EDLComparator.compareEdls(state.edlEntree, state.edlSortie);
  state.selectedAnomalyId = null;
  state.chiffrageLines = [];

  document.getElementById('section-import').classList.add('hidden');
  document.getElementById('section-results').classList.remove('hidden');

  renderSummary();
  renderRoomsNav();
  renderAnomaliesList();
  renderDetailEmpty();
  renderChiffrageSummary();
}

function renderSummary() {
  const c = state.comparison;
  document.getElementById('dossier-title').textContent = c.meta.adresse || 'Dossier en cours';
  const fmt = (d) => (typeof EDLLegal !== 'undefined' && EDLLegal.formatDateFR) ? EDLLegal.formatDateFR(d) : (d || '—');
  const dureeStr = c.dureeDetail?.label
    ? ` · Durée ${c.dureeDetail.label}`
    : (c.dureeLocationAnnees != null ? ` · Durée ${c.dureeLocationAnnees} an(s)` : '');
  const cpt = state.edlSortie?.compteurs?.electricite;
  const cptStr = cpt?.index ? ` · Élec. index ${cpt.index}` : '';
  const locStr = (c.meta.locataires && c.meta.locataires.length) ? ` · Loc. ${c.meta.locataires.join(', ')}` : '';
  document.getElementById('dossier-meta').textContent =
    `Réf. ${c.meta.reference || '—'} · Entrée ${fmt(c.meta.dateEntree)} → Sortie ${fmt(c.meta.dateSortie)}${dureeStr}${locStr}${cptStr} · ${c.meta.client || ''} · ${c.meta.typeBien || ''}`;
  document.getElementById('count-new').textContent = c.stats.nouvelle;
  document.getElementById('count-aggrav').textContent = c.stats.aggravation;
  document.getElementById('count-indet').textContent = c.stats.indetermine + (c.stats.manquant || 0);
  document.getElementById('count-same').textContent = c.stats.preexistante || 0;
}

function renderRoomsNav() {
  const nav = document.getElementById('rooms-nav');
  nav.innerHTML = state.comparison.pieces.map(p => {
    const count = state.comparison.anomalies.filter(a => a.pieceId === p.id).length;
    return `<button data-piece="${p.id}" class="w-full text-left px-4 py-3 hover:bg-slate-50 flex justify-between items-center text-sm">
      <span class="font-medium">${p.nom}</span>
      ${count ? `<span class="bg-red-100 text-red-700 text-xs px-2 py-0.5 rounded-full">${count}</span>` : '<span class="text-slate-300 text-xs">0</span>'}
    </button>`;
  }).join('');
  nav.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      state.filter = 'all';
      document.querySelectorAll('.filter-btn').forEach(b => {
        b.classList.remove('active', 'bg-slate-800', 'text-white');
        b.classList.add('bg-white', 'border', 'border-slate-200');
      });
      renderAnomaliesList(btn.dataset.piece);
    });
  });
}

function bindFilters() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => {
        b.classList.remove('active', 'bg-slate-800', 'text-white');
        b.classList.add('bg-white', 'border', 'border-slate-200');
      });
      btn.classList.add('active', 'bg-slate-800', 'text-white');
      btn.classList.remove('bg-white', 'border', 'border-slate-200');
      state.filter = btn.dataset.filter;
      renderAnomaliesList();
    });
  });
}

function getFilteredAnomalies(pieceFilter = null) {
  let list = state.comparison.anomalies;
  if (pieceFilter) list = list.filter(a => a.pieceId === pieceFilter);
  if (state.filter !== 'all') list = list.filter(a => a.type === state.filter);
  return list;
}

function renderAnomaliesList(pieceFilter = null) {
  const list = getFilteredAnomalies(pieceFilter);
  document.getElementById('anomalies-count').textContent = `${list.length}`;
  const container = document.getElementById('anomalies-list');
  if (!list.length) {
    container.innerHTML = `<div class="p-6 text-center text-slate-400 text-sm">Aucune anomalie pour ce filtre</div>`;
    return;
  }
  container.innerHTML = list.map(a => {
    const decision = state.decisions[a.id];
    const statut = decision?.statut || a.statut;
    return `<button data-id="${a.id}" class="w-full text-left px-4 py-3 hover:bg-slate-50 transition ${state.selectedAnomalyId === a.id ? 'bg-brand-50 border-l-4 border-brand-500' : ''}">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="text-xs text-slate-500 mb-0.5">${a.pieceNom}</div>
          <div class="font-medium text-sm truncate">${a.designation}</div>
          <div class="text-xs text-slate-600 mt-1 line-clamp-2">${a.nature || ''}</div>
        </div>
        <div class="flex flex-col items-end gap-1 shrink-0">
          <span class="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded
            ${a.type === 'nouvelle' ? 'bg-red-100 text-red-700' : a.type === 'aggravation' ? 'bg-orange-100 text-orange-700' : a.type === 'preexistante' ? 'bg-slate-100 text-slate-600' : 'bg-slate-100 text-slate-500'}">${TYPE_LABELS[a.type] || a.type}</span>
          ${statut === 'validee' ? '<span class="text-[10px] text-green-600 font-medium">✓ Validée</span>' : ''}
          ${statut === 'rejetee' ? '<span class="text-[10px] text-slate-400">Rejetée</span>' : ''}
        </div>
      </div>
    </button>`;
  }).join('');
  container.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => selectAnomaly(btn.dataset.id));
  });
}

async function selectAnomaly(id) {
  state.selectedAnomalyId = id;
  state._memoryHints = [];
  const a = state.comparison?.anomalies?.find(x => x.id === id);
  if (a && typeof EDLMemory !== 'undefined') {
    try {
      state._memoryHints = await EDLMemory.findSimilarPatterns(a, 5);
    } catch (e) { console.warn(e); }
  }
  renderAnomaliesList();
  renderDetail(id);
}

function renderDetailEmpty() {
  document.getElementById('detail-panel').innerHTML = `
    <div class="text-center text-slate-400 py-20">
      <div class="text-5xl mb-4">🔍</div>
      <p>Sélectionnez une anomalie pour afficher le détail,<br>les photographies et la proposition de chiffrage.</p>
    </div>`;
}

async function renderDetail(id) {
  const a = state.comparison.anomalies.find(x => x.id === id);
  if (!a) return renderDetailEmpty();
  const decision = state.decisions[id] || {};
  const suggestions = EDLCatalog.suggestPosts(a, 6, state._memoryHints || []);
  const photosHtml = renderPhotosSection(a);
  const photoAnalysisHtml = await enrichPhotosWithAnalysis(a);

  document.getElementById('detail-panel').innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div class="text-sm text-slate-500">${a.pieceNom} · ${a.categorie || ''}</div>
          <h3 class="text-xl font-semibold mt-0.5">${a.designation}</h3>
          ${a.materiau ? `<div class="text-sm text-slate-500 mt-0.5">Matériau : ${a.materiau}</div>` : ''}
          <div class="flex flex-wrap gap-2 mt-2">
            <span class="text-xs font-semibold uppercase px-2 py-1 rounded ${a.type === 'nouvelle' ? 'bg-red-100 text-red-700' : a.type === 'aggravation' ? 'bg-orange-100 text-orange-700' : a.type === 'preexistante' ? 'bg-slate-200 text-slate-700' : 'bg-slate-100 text-slate-600'}">${TYPE_LABELS[a.type]}</span>
            <span class="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded">Confiance IA : ${a.niveauConfiance}%</span>
          </div>
        </div>
        <div class="text-right text-sm">
          <div class="text-slate-500">Qualification proposée</div>
          <div class="font-medium">${QUALIF_LABELS[a.qualificationProposee] || a.qualificationProposee}</div>
        </div>
      </div>

      <div class="grid md:grid-cols-2 gap-4">
        <div class="bg-slate-50 rounded-lg p-4 border border-slate-200">
          <div class="text-xs font-semibold text-slate-500 uppercase mb-2">Entrée · ${state.comparison.meta.dateEntree || ''}</div>
          <div class="text-sm"><span class="font-medium">État :</span> ${a.etatEntreeLabel || '—'}</div>
          <div class="text-sm mt-2"><span class="font-medium">Observation :</span></div>
          <div class="text-sm text-slate-700 mt-1 whitespace-pre-wrap">${a.observationEntree || '<span class="text-slate-400 italic">Aucune</span>'}</div>
        </div>
        <div class="bg-orange-50 rounded-lg p-4 border border-orange-200">
          <div class="text-xs font-semibold text-orange-600 uppercase mb-2">Sortie · ${state.comparison.meta.dateSortie || ''}</div>
          <div class="text-sm"><span class="font-medium">État :</span> ${a.etatSortieLabel || '—'}</div>
          <div class="text-sm mt-2"><span class="font-medium">Observation :</span></div>
          <div class="text-sm text-slate-700 mt-1 whitespace-pre-wrap">${a.observationSortie || '<span class="text-slate-400 italic">Aucune</span>'}</div>
        </div>
      </div>

      ${photosHtml}
      ${photoAnalysisHtml || ''}

      <div class="bg-brand-50 border border-brand-100 rounded-lg p-4">
        <div class="text-xs font-semibold text-brand-700 uppercase mb-1">Analyse technique de l’assistant</div>
        <div class="text-sm text-slate-700 whitespace-pre-wrap">${a.explicationIA}</div>
      </div>
      ${a.justificationJuridique ? `
      <div class="bg-amber-50 border border-amber-200 rounded-lg p-4">
        <div class="text-xs font-semibold text-amber-800 uppercase mb-1">Justification juridique</div>
        <div class="text-sm text-slate-700">${a.justificationJuridique}</div>
        ${state.comparison.dureeLocationAnnees != null ? `<div class="text-xs text-slate-500 mt-2">Durée de location : ${state.comparison.dureeLocationAnnees} an(s)</div>` : ''}
      </div>` : ''}

      <div class="border border-slate-200 rounded-lg p-4 space-y-4">
        <div class="font-medium">Validation experte</div>
        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs text-slate-500 mb-1">Qualification</label>
            <select id="sel-qualif" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
              ${Object.entries(QUALIF_LABELS).map(([k, v]) => `<option value="${k}" ${(decision.qualification || a.qualificationProposee) === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-500 mb-1">Statut</label>
            <select id="sel-statut" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
              <option value="a_valider" ${(!decision.statut || decision.statut === 'a_valider') ? 'selected' : ''}>À valider</option>
              <option value="validee" ${decision.statut === 'validee' ? 'selected' : ''}>Validée</option>
              <option value="modifiee" ${decision.statut === 'modifiee' ? 'selected' : ''}>Modifiée</option>
              <option value="rejetee" ${decision.statut === 'rejetee' ? 'selected' : ''}>Rejetée</option>
              <option value="exclue" ${decision.statut === 'exclue' ? 'selected' : ''}>Exclue du chiffrage</option>
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs text-slate-500 mb-1">Commentaire expert</label>
          <textarea id="txt-comment" rows="2" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Précisions, réserves…">${decision.commentaire || ''}</textarea>
        </div>
        <div class="flex flex-wrap gap-2">
          <button id="btn-validate" class="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium">Valider</button>
          <button id="btn-reject" class="bg-slate-200 hover:bg-slate-300 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium">Rejeter</button>
        </div>
      </div>

      <div class="border border-slate-200 rounded-lg p-4 space-y-4">
        <div class="font-medium">Chiffrage – catalogue & recherche</div>
        ${(state._memoryHints && state._memoryHints.length) ? `<div class="text-xs bg-violet-50 text-violet-800 rounded px-3 py-2">Mémoire métier : ${state._memoryHints.length} décision(s) similaire(s)</div>` : ''}

        <!-- Search engine -->
        <div>
          <label class="block text-xs text-slate-500 mb-1">Rechercher une réparation dans le catalogue</label>
          <div class="flex gap-2">
            <input type="search" id="catalog-search" placeholder="Ex. joint silicone, carreau, peinture, VMC…" class="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <button type="button" id="btn-catalog-search" class="bg-slate-800 hover:bg-slate-700 text-white px-3 py-2 rounded-lg text-sm">Rechercher</button>
          </div>
          <div id="catalog-search-results" class="mt-2 space-y-1 max-h-48 overflow-y-auto scrollbar-thin hidden"></div>
        </div>

        <!-- Auto suggestions -->
        <div>
          <div class="text-xs text-slate-500 mb-1">Suggestions automatiques</div>
          ${suggestions.length === 0 ? '<p class="text-sm text-slate-400">Aucune suggestion – utilisez la recherche ci-dessus.</p>' :
            `<div class="space-y-1 max-h-40 overflow-y-auto scrollbar-thin" id="auto-suggestions">
              ${suggestions.map((p, i) => `
                <label class="flex items-start gap-2 p-2 rounded-lg border border-slate-100 hover:bg-slate-50 cursor-pointer text-sm">
                  <input type="radio" name="post-suggest" value="auto-${i}" data-src="auto" data-idx="${i}" class="mt-1" />
                  <div class="min-w-0">
                    <div class="font-medium">${p.designation}</div>
                    <div class="text-xs text-slate-500">${p.categorie} · ${p.unite} · <span class="font-semibold">${p.prixTTC.toFixed(2)} € TTC</span></div>
                  </div>
                </label>`).join('')}
            </div>`}
        </div>

        <!-- Free repair -->
        <div class="border-t border-slate-100 pt-3">
          <div class="text-xs font-semibold text-slate-600 uppercase mb-2">Réparation libre (hors catalogue)</div>
          <div class="grid sm:grid-cols-2 gap-2">
            <input type="text" id="free-designation" placeholder="Désignation de la réparation" class="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2" />
            <input type="text" id="free-categorie" placeholder="Catégorie (ex. Plomberie)" class="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input type="text" id="free-unite" placeholder="Unité (u, m², ml…)" value="u" class="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input type="number" id="free-prix" min="0" step="0.01" placeholder="Prix unitaire TTC €" class="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input type="number" id="free-qty" min="0" step="0.5" value="1" placeholder="Quantité" class="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <button type="button" id="btn-add-free" class="mt-2 text-sm bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg">+ Ajouter réparation libre</button>
        </div>

        <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <label class="text-sm">Quantité (catalogue) :</label>
          <input type="number" id="input-qty" min="0" step="0.5" value="${decision.quantite || 1}" class="w-20 border border-slate-300 rounded-lg px-2 py-1 text-sm" />
          <span id="qty-hint" class="text-xs text-slate-400"></span>
          <button id="btn-apply-post" class="bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium">Ajouter sélection catalogue</button>
        </div>
      </div>
    </div>`;

  document.getElementById('btn-validate').addEventListener('click', () => {
    saveDecision(id, { qualification: document.getElementById('sel-qualif').value, statut: 'validee', commentaire: document.getElementById('txt-comment').value });
  });
  document.getElementById('btn-reject').addEventListener('click', () => {
    saveDecision(id, { qualification: document.getElementById('sel-qualif').value, statut: 'rejetee', commentaire: document.getElementById('txt-comment').value });
  });
  bindLightboxThumbs();

  // ---- Catalog search ----
  const searchInput = document.getElementById('catalog-search');
  const searchResults = document.getElementById('catalog-search-results');
  let searchHits = [];

  function renderSearchResults(hits) {
    searchHits = hits;
    if (!hits.length) {
      searchResults.innerHTML = '<p class="text-xs text-slate-400 p-2">Aucun résultat</p>';
      searchResults.classList.remove('hidden');
      return;
    }
    searchResults.classList.remove('hidden');
    searchResults.innerHTML = hits.map((p, i) => `
      <label class="flex items-start gap-2 p-2 rounded-lg border border-slate-100 hover:bg-slate-50 cursor-pointer text-sm">
        <input type="radio" name="post-suggest" value="search-${i}" data-src="search" data-idx="${i}" class="mt-1" />
        <div class="min-w-0">
          <div class="font-medium">${p.designation}</div>
          <div class="text-xs text-slate-500">${p.categorie} · ${p.unite} · <span class="font-semibold">${p.prixTTC.toFixed(2)} € TTC</span>
            ${p.posteLourd ? ' · <span class="text-amber-600">poste lourd</span>' : ''}</div>
        </div>
      </label>`).join('');
    bindRadioQty();
  }

  function runSearch() {
    const q = searchInput?.value || '';
    const hits = EDLCatalog.searchCatalog(q, { includeHeavy: true, limit: 25 });
    renderSearchResults(hits);
  }

  document.getElementById('btn-catalog-search')?.addEventListener('click', runSearch);
  searchInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } });
  // Recherche dynamique (saisie)
  let searchTimer = null;
  searchInput?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = searchInput.value || '';
    if (q.trim().length < 2) {
      searchResults.classList.add('hidden');
      searchResults.innerHTML = '';
      searchHits = [];
      return;
    }
    searchTimer = setTimeout(runSearch, 200);
  });

  function getSelectedPost() {
    const checked = document.querySelector('input[name="post-suggest"]:checked');
    if (!checked) return null;
    const src = checked.dataset.src;
    const idx = parseInt(checked.dataset.idx);
    if (src === 'auto') return suggestions[idx] || null;
    if (src === 'search') return searchHits[idx] || null;
    return null;
  }

  function bindRadioQty() {
    document.querySelectorAll('input[name="post-suggest"]').forEach(radio => {
      radio.addEventListener('change', () => {
        const post = getSelectedPost();
        if (!post || typeof EDLQuantities === 'undefined') return;
        const sq = EDLQuantities.suggestQuantity(a, post);
        const qtyInput = document.getElementById('input-qty');
        const hint = document.getElementById('qty-hint');
        if (qtyInput) qtyInput.value = sq.quantite;
        if (hint) hint.textContent = sq.note || '';
      });
    });
  }
  bindRadioQty();

  document.getElementById('btn-apply-post')?.addEventListener('click', async () => {
    const post = getSelectedPost();
    const qty = parseFloat(document.getElementById('input-qty').value) || 1;
    if (!post) { alert('Sélectionnez un poste (suggestion ou recherche).'); return; }
    const rule = EDLCatalog.parseVetusteRule(post.vetuste);
    const ageYears = state.comparison.dureeLocationAnnees || 0;
    const coeff = EDLCatalog.calculCoefficientVetuste(rule, ageYears);
    const montantTTC = Math.round(post.prixTTC * qty * coeff * 100) / 100;
    const line = {
      anomalyId: id, pieceNom: a.pieceNom, designation: post.designation, categorie: post.categorie,
      unite: post.unite, quantite: qty, prixUnitaireTTC: post.prixTTC, vetusteRule: post.vetuste || 'Aucune (100 % à charge)',
      coefficientVetuste: coeff, ageYears, montantTTC,
      qualification: document.getElementById('sel-qualif').value,
      libre: false
    };
    state.chiffrageLines.push(line);
    const dec = { qualification: document.getElementById('sel-qualif').value, statut: 'validee', commentaire: document.getElementById('txt-comment').value, quantite: qty };
    saveDecision(id, dec);
    if (typeof EDLMemory !== 'undefined') {
      try { await EDLMemory.recordDecision(a, dec, post); } catch(e) { console.warn(e); }
    }
    renderChiffrageSummary();
    showToast('Poste ajouté au chiffrage');
  });

  // Free repair
  document.getElementById('btn-add-free')?.addEventListener('click', () => {
    const designation = document.getElementById('free-designation')?.value?.trim();
    const categorie = document.getElementById('free-categorie')?.value?.trim() || 'Divers';
    const unite = document.getElementById('free-unite')?.value?.trim() || 'u';
    const prix = parseFloat(document.getElementById('free-prix')?.value);
    const qty = parseFloat(document.getElementById('free-qty')?.value) || 1;
    if (!designation) { alert('Indiquez une désignation.'); return; }
    if (isNaN(prix) || prix < 0) { alert('Indiquez un prix unitaire TTC valide.'); return; }
    const montantTTC = Math.round(prix * qty * 100) / 100;
    state.chiffrageLines.push({
      anomalyId: id,
      pieceNom: a.pieceNom,
      designation,
      categorie,
      unite,
      quantite: qty,
      prixUnitaireTTC: prix,
      vetusteRule: 'Aucune (100 % à charge) – saisie libre',
      coefficientVetuste: 1,
      ageYears: state.comparison.dureeLocationAnnees || 0,
      montantTTC,
      qualification: document.getElementById('sel-qualif')?.value || 'degradation_locataire',
      libre: true
    });
    saveDecision(id, {
      qualification: document.getElementById('sel-qualif')?.value,
      statut: 'validee',
      commentaire: document.getElementById('txt-comment')?.value
    });
    renderChiffrageSummary();
    showToast('Réparation libre ajoutée');
  });
}

function renderPhotosSection(a) {
  const hasE = a.photosEntree?.length > 0;
  const hasS = a.photosSortie?.length > 0;
  if (!hasE && !hasS) return `<div class="text-sm text-slate-400 italic">Aucune photographie associée à cette pièce.</div>`;

  const allPhotos = [
    ...(a.photosEntree || []).map((p, i) => ({ ...p, label: 'Entrée ' + (i + 1) })),
    ...(a.photosSortie || []).map((p, i) => ({ ...p, label: 'Sortie ' + (i + 1) }))
  ];
  // store for lightbox navigation
  state._lightboxPhotos = allPhotos;

  return `
    <div class="space-y-3">
      <div class="flex items-center justify-between">
        <div class="text-sm font-medium text-slate-700">Photographies de la pièce</div>
        <div class="text-xs text-slate-400">Cliquez pour agrandir</div>
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div class="bg-slate-50 rounded-lg p-3 border border-slate-200">
          <div class="text-xs font-semibold text-slate-500 uppercase mb-2">Entrée · ${a.photosEntree?.length || 0} photo(s)</div>
          <div class="flex flex-wrap gap-2 max-h-56 overflow-y-auto scrollbar-thin">
            ${(a.photosEntree || []).map((p, i) => {
              const globalIdx = i;
              return `<img src="${p.src}" alt="Entrée ${i+1}" data-lb-idx="${globalIdx}" class="h-24 w-24 object-cover rounded-lg border border-slate-200 cursor-pointer hover:ring-2 hover:ring-brand-500 lb-thumb" loading="lazy" />`;
            }).join('') || '<span class="text-xs text-slate-400">Aucune</span>'}
          </div>
        </div>
        <div class="bg-orange-50 rounded-lg p-3 border border-orange-200">
          <div class="text-xs font-semibold text-orange-600 uppercase mb-2">Sortie · ${a.photosSortie?.length || 0} photo(s)</div>
          <div class="flex flex-wrap gap-2 max-h-56 overflow-y-auto scrollbar-thin">
            ${(a.photosSortie || []).map((p, i) => {
              const globalIdx = (a.photosEntree?.length || 0) + i;
              return `<img src="${p.src}" alt="Sortie ${i+1}" data-lb-idx="${globalIdx}" class="h-24 w-24 object-cover rounded-lg border border-orange-200 cursor-pointer hover:ring-2 hover:ring-orange-500 lb-thumb" loading="lazy" />`;
            }).join('') || '<span class="text-xs text-slate-400">Aucune</span>'}
          </div>
        </div>
      </div>
    </div>`;
}


function saveDecision(id, partial) {
  state.decisions[id] = { ...(state.decisions[id] || {}), ...partial, updatedAt: new Date().toISOString() };
  renderAnomaliesList();
  renderDetail(id);
  renderChiffrageSummary();
}

function renderChiffrageSummary() {
  let container = document.getElementById('chiffrage-summary');
  if (!container) {
    const results = document.getElementById('section-results');
    const div = document.createElement('div');
    div.id = 'chiffrage-summary';
    div.className = 'bg-white rounded-xl shadow-sm border border-slate-200 p-6 mt-6';
    results.appendChild(div);
    container = div;
  }
  const lines = state.chiffrageLines;
  if (!lines.length) {
    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="font-semibold text-lg">Récapitulatif du chiffrage</h3>
        <div class="flex flex-wrap gap-2">
          <button onclick="saveCurrentDossier()" class="text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg">💾 Sauvegarder</button>
          <button onclick="exportDossierExcelComplet()" class="text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg">📋 Export complet</button>
          <button onclick="openReportPreview()" class="text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg">📄 Rapport PDF</button>
        </div>
      </div>
      <p class="text-sm text-slate-500 mt-2">Validez des anomalies et ajoutez des postes du catalogue pour construire le chiffrage.</p>`;
    return;
  }
  const total = lines.reduce((s, l) => s + l.montantTTC, 0);
  container.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
      <h3 class="font-semibold text-lg">Récapitulatif du chiffrage</h3>
      <div class="flex flex-wrap items-center gap-3">
        <div class="text-right mr-2">
          <div class="text-sm text-slate-500">${lines.length} poste(s)</div>
          <div class="text-xl font-bold text-brand-700">${total.toFixed(2)} € TTC</div>
        </div>
        <button onclick="saveCurrentDossier()" class="text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg">💾 Sauvegarder</button>
        <button onclick="exportChiffrageExcel()" class="text-sm bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-lg">📊 Chiffrage Excel</button>
        <button onclick="exportDossierExcelComplet()" class="text-sm bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-lg">📋 Export complet</button>
        <button onclick="openReportPreview()" class="text-sm bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg">📄 Rapport PDF</button>
      </div>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead><tr class="border-b border-slate-200 text-left text-slate-500">
          <th class="py-2 pr-3">Pièce</th><th class="py-2 pr-3">Désignation</th>
          <th class="py-2 pr-3 text-right">Qté</th><th class="py-2 pr-3 text-right">P.U. TTC</th>
          <th class="py-2 pr-3 text-right">Vétusté</th><th class="py-2 pr-3 text-right">Montant TTC</th><th class="py-2"></th>
        </tr></thead>
        <tbody>
          ${lines.map((l, i) => `<tr class="border-b border-slate-100 hover:bg-slate-50">
            <td class="py-2 pr-3">${l.pieceNom}</td>
            <td class="py-2 pr-3">${l.designation}${l.libre ? ' <span class="text-xs text-amber-600">(libre)</span>' : ''}</td>
            <td class="py-2 pr-3 text-right">${l.quantite}</td>
            <td class="py-2 pr-3 text-right">${l.prixUnitaireTTC.toFixed(2)} €</td>
            <td class="py-2 pr-3 text-right text-xs">${l.coefficientVetuste < 1 ? (l.coefficientVetuste * 100).toFixed(0) + ' %' : '—'}</td>
            <td class="py-2 pr-3 text-right font-medium">${l.montantTTC.toFixed(2)} €</td>
            <td class="py-2"><button data-remove="${i}" class="text-red-500 hover:text-red-700 text-xs">Retirer</button></td>
          </tr>`).join('')}
        </tbody>
        <tfoot><tr class="font-semibold">
          <td colspan="5" class="py-3 text-right">Total TTC</td>
          <td class="py-3 text-right text-brand-700">${total.toFixed(2)} €</td><td></td>
        </tr></tfoot>
      </table>
    </div>
    <div class="mt-4 border-t border-slate-100 pt-4">
      <div class="text-sm font-medium mb-2">Ajouter une réparation libre (par pièce)</div>
      <div class="grid sm:grid-cols-3 gap-2 text-sm">
        <select id="free-global-piece" class="border border-slate-300 rounded-lg px-2 py-1.5">
          ${(state.comparison?.pieces || []).map(p => `<option value="${p.nom}">${p.nom}</option>`).join('')}
          <option value="Général">Général</option>
        </select>
        <input type="text" id="free-global-des" placeholder="Désignation" class="border border-slate-300 rounded-lg px-2 py-1.5 sm:col-span-2" />
        <input type="text" id="free-global-cat" placeholder="Catégorie" value="Divers" class="border border-slate-300 rounded-lg px-2 py-1.5" />
        <input type="text" id="free-global-unit" value="u" class="border border-slate-300 rounded-lg px-2 py-1.5" />
        <input type="number" id="free-global-qty" value="1" step="0.5" min="0" class="border border-slate-300 rounded-lg px-2 py-1.5" />
        <input type="number" id="free-global-prix" step="0.01" min="0" placeholder="Prix TTC unit." class="border border-slate-300 rounded-lg px-2 py-1.5" />
      </div>
      <button type="button" id="btn-free-global" class="mt-2 text-sm bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg">+ Ajouter au chiffrage</button>
    </div>
    <div class="mt-4 text-xs text-slate-400">Montants indicatifs. Vétusté selon règles du catalogue. Validation humaine obligatoire. Utilisez « Aperçu du rapport » pour modifier les textes avant export.</div>`;
  container.querySelectorAll('[data-remove]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.chiffrageLines.splice(parseInt(btn.dataset.remove), 1);
      renderChiffrageSummary();
    });
  });
  document.getElementById('btn-free-global')?.addEventListener('click', () => {
    const pieceNom = document.getElementById('free-global-piece')?.value || 'Général';
    const designation = document.getElementById('free-global-des')?.value?.trim();
    const categorie = document.getElementById('free-global-cat')?.value?.trim() || 'Divers';
    const unite = document.getElementById('free-global-unit')?.value?.trim() || 'u';
    const quantite = parseFloat(document.getElementById('free-global-qty')?.value) || 1;
    const prix = parseFloat(document.getElementById('free-global-prix')?.value);
    if (!designation) { alert('Indiquez une désignation.'); return; }
    if (isNaN(prix) || prix < 0) { alert('Indiquez un prix unitaire TTC.'); return; }
    state.chiffrageLines.push({
      anomalyId: 'libre-' + Date.now(),
      pieceNom,
      designation,
      categorie,
      unite,
      quantite,
      prixUnitaireTTC: prix,
      vetusteRule: 'Aucune (100 % à charge) – saisie libre',
      coefficientVetuste: 1,
      ageYears: state.comparison?.dureeLocationAnnees || 0,
      montantTTC: Math.round(prix * quantite * 100) / 100,
      qualification: 'degradation_locataire',
      libre: true
    });
    renderChiffrageSummary();
    showToast('Réparation libre ajoutée');
  });
}

// ---------- Persistence (Point 2) ----------
async function saveCurrentDossier() {
  if (!state.comparison) {
    alert('Aucune comparaison en cours.');
    return;
  }
  const id = state.dossierId || EDLStorage.generateId();
  state.dossierId = id;

  const dossier = {
    id,
    reference: state.comparison.meta.reference || id,
    adresse: state.comparison.meta.adresse,
    client: state.comparison.meta.client,
    dateEntree: state.comparison.meta.dateEntree,
    dateSortie: state.comparison.meta.dateSortie,
    // Store only decisions + chiffrage (not full raw JSON to keep size reasonable)
    decisions: state.decisions,
    chiffrageLines: state.chiffrageLines,
    anomaliesSummary: state.comparison.anomalies.map(a => ({
      id: a.id,
      pieceNom: a.pieceNom,
      designation: a.designation,
      type: a.type,
      nature: a.nature,
      qualificationProposee: a.qualificationProposee,
      statut: (state.decisions[a.id]?.statut) || a.statut
    })),
    stats: state.comparison.stats,
    status: 'en_cours'
  };

  try {
    await EDLStorage.saveDossier(dossier);
    showToast('Dossier sauvegardé localement');
  } catch (err) {
    console.error(err);
    alert('Erreur de sauvegarde : ' + err.message);
  }
}

function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'fixed bottom-6 right-6 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg text-sm z-50 transition-opacity';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  setTimeout(() => { t.style.opacity = '0'; }, 2500);
}

// ---------- Export Excel (Point 3) ----------
function exportChiffrageExcel() {
  const lines = state.chiffrageLines;
  if (!lines.length) {
    alert('Aucun poste dans le chiffrage.');
    return;
  }

  // Simple CSV (Excel-compatible with BOM)
  const headers = ['Pièce', 'Désignation', 'Catégorie', 'Unité', 'Quantité', 'Prix unitaire TTC', 'Coefficient vétusté', 'Montant TTC', 'Qualification'];
  const rows = lines.map(l => [
    l.pieceNom,
    l.designation,
    l.categorie,
    l.unite,
    l.quantite,
    l.prixUnitaireTTC.toFixed(2),
    l.coefficientVetuste,
    l.montantTTC.toFixed(2),
    QUALIF_LABELS[l.qualification] || l.qualification
  ]);

  const total = lines.reduce((s, l) => s + l.montantTTC, 0);
  rows.push(['', '', '', '', '', '', 'TOTAL TTC', total.toFixed(2), '']);

  const meta = state.comparison?.meta || {};
  const preamble = [
    ['EDL 06 IMMO – Chiffrage des dégradations locatives'],
    ['Expert', 'ARMANA Frédéric'],
    ['SIREN', '518 242 540'],
    ['Adresse', meta.adresse || ''],
    ['Client', meta.client || ''],
    ['Référence', meta.reference || ''],
    ['Date entrée', meta.dateEntree || ''],
    ['Date sortie', meta.dateSortie || ''],
    [],
    headers
  ];

  const csvContent = [...preamble, ...rows]
    .map(row => row.map(cell => {
      const s = String(cell ?? '');
      if (s.includes(';') || s.includes('"') || s.includes('\n')) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    }).join(';'))
    .join('\n');

  const bom = '\uFEFF';
  const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Chiffrage_${(meta.reference || 'EDL').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export Excel (CSV) téléchargé');
}

// ---------- Rapport PDF simple (Point 4 – ébauche) ----------
function generateReportPDF() {
  if (!state.comparison) {
    alert('Aucune comparaison en cours.');
    return;
  }

  const meta = state.comparison.meta;
  const lines = state.chiffrageLines;
  const total = lines.reduce((s, l) => s + l.montantTTC, 0);
  const anomalies = state.comparison.anomalies;

  // Build a printable HTML page
  const html = `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Rapport chiffrage – ${meta.reference || 'EDL'}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; font-size: 11pt; color: #1e293b; margin: 2cm; }
    h1 { font-size: 16pt; margin-bottom: 4px; }
    h2 { font-size: 13pt; margin-top: 24px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    .meta { color: #64748b; font-size: 10pt; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10pt; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; }
    .right { text-align: right; }
    .total { font-weight: bold; background: #f8fafc; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
    .logo-text { font-weight: 700; font-size: 14pt; color: #1e3a8a; }
    .small { font-size: 9pt; color: #64748b; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 8pt; font-weight: 600; }
    .badge-new { background: #fee2e2; color: #b91c1c; }
    .badge-agg { background: #ffedd5; color: #c2410c; }
    .badge-pre { background: #f1f5f9; color: #475569; }
    @media print { body { margin: 1.5cm; } }
  </style>
</head>
<body>
  <div class="header">
    <div style="display:flex;align-items:center;gap:12px">
      <img src="public/logo.png" alt="EDL 06 IMMO" style="height:56px;width:56px;object-fit:contain" onerror="this.style.display='none'" />
      <div>
        <div class="logo-text">EDL 06 IMMO</div>
        <div class="small">ARMANA Frédéric · SIREN 518 242 540<br>485, chemin Thomas Garbies · 06610 La Gaude<br>Expert en état des lieux locatif</div>
      </div>
    </div>
    <div class="small" style="text-align:right">
      Rapport de chiffrage des dégradations locatives<br>
      Généré le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'})}<br>
      ${state.comparison.dureeLocationAnnees != null ? 'Durée de location : ' + state.comparison.dureeLocationAnnees + ' an(s)' : ''}
    </div>
  </div>

  <h1>Chiffrage des dégradations locatives</h1>
  <div class="meta">
    <strong>Adresse :</strong> ${meta.adresse || '—'}<br>
    <strong>Client / Bailleur :</strong> ${meta.client || '—'}<br>
    <strong>Référence :</strong> ${meta.reference || '—'} · 
    <strong>Type :</strong> ${meta.typeBien || '—'}<br>
    <strong>État des lieux d’entrée :</strong> ${(typeof EDLLegal !== 'undefined' ? EDLLegal.formatDateFR(meta.dateEntree) : meta.dateEntree) || '—'} · 
    <strong>État des lieux de sortie :</strong> ${(typeof EDLLegal !== 'undefined' ? EDLLegal.formatDateFR(meta.dateSortie) : meta.dateSortie) || '—'}<br>
    ${state.comparison.dureeDetail?.label ? '<strong>Durée d’occupation :</strong> ' + state.comparison.dureeDetail.label + '<br>' : ''}
    ${(meta.locataires && meta.locataires.length) ? '<strong>Locataire(s) :</strong> ' + meta.locataires.join(', ') + '<br>' : ''}
    ${meta.nouvelleAdresse ? '<strong>Nouvelle adresse :</strong> ' + meta.nouvelleAdresse + '<br>' : ''}
  </div>

  <h2>1. Chiffrage proposé</h2>
  ${lines.length === 0 ? '<p class="small">Aucun poste chiffré validé.</p>' : `
  <table>
    <thead>
      <tr>
        <th>Pièce</th>
        <th>Désignation</th>
        <th class="right">Qté</th>
        <th class="right">P.U. TTC</th>
        <th class="right">Vétusté</th>
        <th class="right">Montant TTC</th>
      </tr>
    </thead>
    <tbody>
      ${lines.map(l => `<tr>
        <td>${l.pieceNom}</td>
        <td>${l.designation}</td>
        <td class="right">${l.quantite}</td>
        <td class="right">${l.prixUnitaireTTC.toFixed(2)} €</td>
        <td class="right">${l.coefficientVetuste < 1 ? (l.coefficientVetuste * 100).toFixed(0) + ' %' : '—'}</td>
        <td class="right">${l.montantTTC.toFixed(2)} €</td>
      </tr>`).join('')}
      <tr class="total">
        <td colspan="5" class="right">Total TTC</td>
        <td class="right">${total.toFixed(2)} €</td>
      </tr>
    </tbody>
  </table>`}

  <h2>Annexe – Détail des dégradations chiffrées</h2>
  <p class="small">Comparaison entrée / sortie pour chaque poste validé.</p>
  ${lines.filter(l => l.anomalyId).map(l => {
    const a = anomalies.find(x => x.id === l.anomalyId);
    if (!a) return '';
    const dE = (typeof EDLLegal !== 'undefined' ? EDLLegal.formatDateFR(meta.dateEntree) : meta.dateEntree) || '';
    const dS = (typeof EDLLegal !== 'undefined' ? EDLLegal.formatDateFR(meta.dateSortie) : meta.dateSortie) || '';
    return `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:12px;page-break-inside:avoid">
      <div style="font-weight:600;margin-bottom:6px">${a.pieceNom || ''} – ${a.designation || l.designation}</div>
      <div class="small" style="margin-bottom:8px">${TYPE_LABELS[a.type] || a.type} · ${QUALIF_LABELS[l.qualification] || l.qualification || ''} · ${l.montantTTC.toFixed(2)} € TTC</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div style="background:#f8fafc;padding:8px;border-radius:6px">
          <div class="small" style="font-weight:600;color:#1e3a8a">ENTRÉE · ${dE}</div>
          <div>État : ${a.etatEntreeLabel || '—'}</div>
          <div class="small">Observation : ${a.observationEntree || '—'}</div>
        </div>
        <div style="background:#fff7ed;padding:8px;border-radius:6px">
          <div class="small" style="font-weight:600;color:#c2410c">SORTIE · ${dS}</div>
          <div>État : ${a.etatSortieLabel || '—'}</div>
          <div class="small">Observation : ${a.observationSortie || '—'}</div>
        </div>
      </div>
      <div class="small" style="margin-top:6px">Chiffrage : ${l.designation} · Qté ${l.quantite} · ${l.montantTTC.toFixed(2)} € TTC</div>
    </div>`;
  }).join('')}

  <h2>2. Réserves et observations</h2>
  <p class="small">
    Ce document est un outil d’aide à la décision. Les montants sont indicatifs et issus du catalogue tarifaire EDL 06 IMMO.
    La vétusté est appliquée selon les règles du catalogue ; l’âge exact des éléments n’étant pas toujours connu, le coefficient maximal a pu être retenu.
    Toute mise à charge du locataire doit être justifiée au regard de la loi du 6 juillet 1989 et du décret du 26 août 1987.
    Validation humaine de l’expert obligatoire avant transmission aux parties.
  </p>

  <div style="margin-top: 40px; display: flex; justify-content: space-between;">
    <div class="small">
      <strong>L’expert</strong><br>
      ARMANA Frédéric<br>
      EDL 06 IMMO
    </div>
    <div class="small" style="text-align:right">
      Date : ${(typeof EDLLegal !== 'undefined' ? EDLLegal.formatDateFR(new Date().toISOString()) : new Date().toLocaleDateString('fr-FR'))}
    </div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  setTimeout(() => {
    win.print();
  }, 400);
  showToast('Rapport ouvert – utilisez Imprimer → Enregistrer en PDF');
}

// Wire buttons if present
document.addEventListener('DOMContentLoaded', () => {
  // These buttons are added dynamically in renderChiffrageSummary; also add global shortcuts
});

// ---------- Phase 3 : Dashboard ----------
document.getElementById('btn-dashboard')?.addEventListener('click', showDashboard);
document.getElementById('btn-dash-back')?.addEventListener('click', () => {
  document.getElementById('section-dashboard').classList.add('hidden');
  document.getElementById('section-import').classList.remove('hidden');
  document.getElementById('section-results').classList.add('hidden');
});

async function showDashboard() {
  document.getElementById('section-import').classList.add('hidden');
  document.getElementById('section-results').classList.add('hidden');
  document.getElementById('section-dashboard').classList.remove('hidden');

  const listEl = document.getElementById('dashboard-list');
  listEl.innerHTML = '<div class="text-center text-slate-400 py-10">Chargement…</div>';

  try {
    const dossiers = await EDLStorage.listDossiers();
    if (!dossiers.length) {
      listEl.innerHTML = `<div class="text-center text-slate-400 py-10">
        <div class="text-4xl mb-3">📂</div>
        <p>Aucun dossier sauvegardé pour le moment.</p>
        <p class="text-sm mt-2">Les dossiers apparaissent ici après un clic sur « Sauvegarder ».</p>
      </div>`;
    } else {
      listEl.innerHTML = dossiers.map(d => `
        <div class="border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50">
          <div class="min-w-0">
            <div class="font-medium truncate">${d.adresse || d.reference || d.id}</div>
            <div class="text-xs text-slate-500 mt-0.5">
              Réf. ${d.reference || '—'} · ${d.client || ''} · 
              Entrée ${d.dateEntree || '—'} → Sortie ${d.dateSortie || '—'} · 
              Maj ${d.updatedAt ? new Date(d.updatedAt).toLocaleString('fr-FR') : '—'}
            </div>
            <div class="text-xs text-slate-400 mt-1">
              ${(d.anomaliesSummary || []).length} anomalies · ${(d.chiffrageLines || []).length} postes chiffrés · 
              Total ${((d.chiffrageLines || []).reduce((s, l) => s + (l.montantTTC || 0), 0)).toFixed(2)} € TTC
            </div>
          </div>
          <div class="flex gap-2 shrink-0">
            <button data-load="${d.id}" class="text-sm bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg">Ouvrir</button>
            <button data-del="${d.id}" class="text-sm bg-slate-100 hover:bg-red-100 text-slate-600 hover:text-red-700 px-3 py-1.5 rounded-lg">Supprimer</button>
          </div>
        </div>
      `).join('');

      listEl.querySelectorAll('[data-load]').forEach(btn => {
        btn.addEventListener('click', () => loadSavedDossier(btn.dataset.load));
      });
      listEl.querySelectorAll('[data-del]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Supprimer ce dossier de la mémoire locale ?')) return;
          await EDLStorage.deleteDossier(btn.dataset.del);
          showDashboard();
        });
      });
    }
  } catch (e) {
    listEl.innerHTML = `<div class="text-red-600 p-4">Erreur : ${e.message}</div>`;
  }

  // Memory + catalog stats
  try {
    if (typeof EDLMemory !== 'undefined') {
      const st = await EDLMemory.getMemoryStats();
      document.getElementById('mem-stats').textContent = `${st.patterns} schémas · ${st.totalValidations} validations`;
    }
  } catch (e) {}
  try {
    const dossiers = await EDLStorage.listDossiers();
    const totalChif = dossiers.reduce((s, d) => s + (d.chiffrageLines || []).reduce((ss, l) => ss + (l.montantTTC || 0), 0), 0);
    const el = document.getElementById('mem-stats');
    if (el) el.textContent += ` · ${dossiers.length} dossier(s) · ${totalChif.toFixed(0)} € TTC cumulés`;
  } catch (e) {}
}

async function loadSavedDossier(id) {
  const d = await EDLStorage.loadDossier(id);
  if (!d) { alert('Dossier introuvable'); return; }
  // Restore decisions & chiffrage; full re-compare needs original JSON (not stored fully)
  state.dossierId = d.id;
  state.decisions = d.decisions || {};
  state.chiffrageLines = d.chiffrageLines || [];
  alert('Décisions et chiffrage restaurés.\n\nNote : pour revoir la comparaison complète pièce par pièce, réimportez les deux JSON d’origine puis les décisions seront réappliquées si la référence correspond.\n\nMontant sauvegardé : ' +
    (state.chiffrageLines.reduce((s, l) => s + (l.montantTTC || 0), 0)).toFixed(2) + ' € TTC');
  document.getElementById('section-dashboard').classList.add('hidden');
  document.getElementById('section-import').classList.remove('hidden');
}

// ---------- Phase 3 : Photo analysis in detail ----------
async function enrichPhotosWithAnalysis(a) {
  if (typeof EDLPhoto === 'undefined') return '';
  const notes = [];
  try {
    if (a.photosSortie?.length) {
      const analyses = await EDLPhoto.analyzePhotoSet(a.photosSortie, 3);
      const issues = analyses.filter(x => x.notes?.length);
      if (issues.length) {
        notes.push(`Sortie : ${issues.map(x => x.notes.join(', ')).join(' · ')}`);
      }
      const ok = analyses.filter(x => x.exploitable).length;
      notes.push(`${ok}/${analyses.length} photo(s) de sortie exploitables (échantillon)`);
    }
  } catch (e) {
    console.warn(e);
  }
  if (!notes.length) return '';
  return `<div class="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-600">
    <span class="font-medium">Analyse photo (indicative) :</span> ${notes.join(' — ')}
  </div>`;
}

// Patch renderPhotosSection usage: we'll enhance renderDetail to call analysis
const _origRenderDetail = typeof renderDetail === 'function' ? renderDetail : null;

// ---------- Phase 4 : PWA install ----------
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = document.getElementById('btn-install-pwa');
  if (btn) btn.classList.remove('hidden');
});

document.addEventListener('DOMContentLoaded', () => {
  // Inject install button near header actions if missing
  if (!document.getElementById('btn-install-pwa')) {
    const headerBtns = document.getElementById('btn-new-dossier')?.parentElement;
    if (headerBtns) {
      const b = document.createElement('button');
      b.id = 'btn-install-pwa';
      b.className = 'hidden bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded-lg text-sm font-medium transition';
      b.textContent = '⬇ Installer';
      b.addEventListener('click', async () => {
        if (!deferredInstallPrompt) {
          alert('L’installation est gérée par le navigateur.\nSur Chrome/Edge : menu ⋮ → « Installer l’application ».\nSur mobile : « Ajouter à l’écran d’accueil ».');
          return;
        }
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') showToast('Application installée');
        deferredInstallPrompt = null;
        b.classList.add('hidden');
      });
      headerBtns.insertBefore(b, headerBtns.firstChild);
    }
  }
});

// Keyboard shortcut save
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (state.comparison) saveCurrentDossier();
  }
});

// ---------- Phase 5 : PDF natif (jsPDF) ----------
async function generateReportPDFNative() {
  if (!state.comparison) {
    alert('Aucune comparaison en cours.');
    return;
  }
  if (typeof window.jspdf === 'undefined' && typeof window.jsPDF === 'undefined') {
    // fallback to print version
    generateReportPDF();
    return;
  }

  const { jsPDF } = window.jspdf || window;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const meta = state.comparison.meta;
  const lines = state.chiffrageLines;
  const total = lines.reduce((s, l) => s + l.montantTTC, 0);
  const anomalies = state.comparison.anomalies;
  const pageW = doc.internal.pageSize.getWidth();
  let y = 16;

  // Logo
  try {
    const img = new Image();
    img.src = 'public/logo.png';
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    doc.addImage(img, 'PNG', 14, 12, 18, 18);
  } catch (e) {}

  doc.setFontSize(14);
  doc.setTextColor(30, 58, 138);
  doc.text('EDL 06 IMMO', 36, 18);
  doc.setFontSize(8);
  doc.setTextColor(100);
  doc.text('ARMANA Frédéric · SIREN 518 242 540', 36, 23);
  doc.text('485, chemin Thomas Garbies · 06610 La Gaude', 36, 27);
  doc.text('Expert en état des lieux locatif', 36, 31);

  const fmtDate = (d) => (typeof EDLLegal !== 'undefined' && EDLLegal.formatDateFR)
    ? EDLLegal.formatDateFR(d) : (d || '-');
  const dateEntreeFR = fmtDate(meta.dateEntree);
  const dateSortieFR = fmtDate(meta.dateSortie);
  const dureeLabel = state.comparison.dureeDetail?.label
    || (state.comparison.dureeLocationAnnees != null
      ? state.comparison.dureeLocationAnnees + ' an(s)' : null);
  const locatairesStr = (meta.locataires && meta.locataires.length)
    ? meta.locataires.join(', ') : '';
  const nouvelleAdr = meta.nouvelleAdresse || '';

  doc.setFontSize(8);
  doc.text('Rapport de chiffrage', pageW - 14, 18, { align: 'right' });
  doc.text(fmtDate(new Date().toISOString()), pageW - 14, 23, { align: 'right' });
  if (dureeLabel) {
    doc.text('Duree : ' + dureeLabel, pageW - 14, 28, { align: 'right' });
  }

  y = 42;
  doc.setFontSize(13);
  doc.setTextColor(30, 41, 59);
  doc.text((state.reportText?.title || 'Chiffrage des degradations locatives').slice(0, 80), 14, y);
  y += 8;
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaLines = [
    'Adresse : ' + (meta.adresse || '-'),
    'Client / Bailleur : ' + (meta.client || '-'),
    'Reference : ' + (meta.reference || '-') + '  |  Type : ' + (meta.typeBien || '-'),
    'Entree : ' + dateEntreeFR + '  ->  Sortie : ' + dateSortieFR
  ];
  if (dureeLabel) metaLines.push('Duree d\'occupation : ' + dureeLabel);
  if (locatairesStr) metaLines.push('Locataire(s) : ' + locatairesStr);
  if (nouvelleAdr) metaLines.push('Nouvelle adresse : ' + nouvelleAdr);
  metaLines.forEach(t => { doc.text(t, 14, y); y += 5; });

  y += 4;
  if (state.reportText?.intro) {
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const introLines = doc.splitTextToSize(state.reportText.intro, pageW - 28);
    doc.text(introLines, 14, y);
    y += introLines.length * 4 + 4;
  }
  if (state.reportText?.observations) {
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text('Observations de l\'expert', 14, y);
    y += 5;
    doc.setTextColor(71, 85, 105);
    const obsLines = doc.splitTextToSize(state.reportText.observations, pageW - 28);
    doc.text(obsLines, 14, y);
    y += obsLines.length * 4 + 4;
  }

  y += 2;
  if (y > 250) { doc.addPage(); y = 20; }
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text('1. Chiffrage propose', 14, y);
  y += 2;

  const chRows = lines.map(l => [
    l.pieceNom || '',
    (l.designation || '').slice(0, 45),
    String(l.quantite),
    l.prixUnitaireTTC.toFixed(2) + ' EUR',
    l.coefficientVetuste < 1 ? (l.coefficientVetuste * 100).toFixed(0) + ' %' : '-',
    l.montantTTC.toFixed(2) + ' EUR'
  ]);
  chRows.push(['', '', '', '', 'TOTAL TTC', total.toFixed(2) + ' EUR']);

  if (typeof doc.autoTable === 'function') {
    doc.autoTable({
      startY: y,
      head: [['Piece', 'Designation', 'Qte', 'P.U. TTC', 'Vetuste', 'Montant TTC']],
      body: chRows,
      styles: { fontSize: 8, cellPadding: 1.5 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255 },
      margin: { left: 14, right: 14 }
    });
    y = doc.lastAutoTable.finalY + 10;
  }

  // --- Annexe : detail entree / sortie pour chaque ligne chiffree ---
  const anomById = {};
  (anomalies || []).forEach(a => { anomById[a.id] = a; });
  const annexLines = lines.filter(l => l.anomalyId && anomById[l.anomalyId]);

  if (annexLines.length) {
    doc.addPage();
    y = 20;
    doc.setFontSize(12);
    doc.setTextColor(30, 41, 59);
    doc.text('Annexe - Detail des degradations chiffrees', 14, y);
    y += 6;
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text('Comparaison etat des lieux d\'entree / sortie pour chaque poste valide', 14, y);
    y += 8;

    for (const l of annexLines) {
      const a = anomById[l.anomalyId];
      if (!a) continue;
      if (y > 250) { doc.addPage(); y = 20; }

      doc.setFillColor(241, 245, 249);
      doc.rect(14, y - 4, pageW - 28, 7, 'F');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text((a.pieceNom || '') + '  |  ' + (a.designation || l.designation || ''), 16, y);
      y += 6;

      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      const qualif = (QUALIF_LABELS[l.qualification] || l.qualification || '');
      doc.text(
        'Type : ' + (TYPE_LABELS[a.type] || a.type || '-') +
        '  |  Qualification : ' + qualif +
        '  |  Montant : ' + l.montantTTC.toFixed(2) + ' EUR',
        16, y
      );
      y += 5;

      // Deux colonnes texte Entree / Sortie
      const colW = (pageW - 32) / 2;
      const leftX = 16;
      const rightX = 16 + colW + 4;
      const etatE = a.etatEntreeLabel || '-';
      const etatS = a.etatSortieLabel || '-';
      const obsE = (a.observationEntree || '-').toString();
      const obsS = (a.observationSortie || '-').toString();

      doc.setFontSize(8);
      doc.setTextColor(30, 58, 138);
      doc.text('ENTREE  ' + dateEntreeFR, leftX, y);
      doc.setTextColor(194, 65, 12);
      doc.text('SORTIE  ' + dateSortieFR, rightX, y);
      y += 4;

      doc.setTextColor(71, 85, 105);
      doc.text('Etat : ' + etatE, leftX, y);
      doc.text('Etat : ' + etatS, rightX, y);
      y += 4;

      const obsELines = doc.splitTextToSize('Observation : ' + obsE, colW - 2);
      const obsSLines = doc.splitTextToSize('Observation : ' + obsS, colW - 2);
      const maxObs = Math.max(obsELines.length, obsSLines.length);
      doc.text(obsELines, leftX, y);
      doc.text(obsSLines, rightX, y);
      y += maxObs * 3.5 + 3;

      doc.setTextColor(30, 41, 59);
      doc.text(
        'Chiffrage : ' + (l.designation || '').slice(0, 50) +
        '  |  Qte ' + l.quantite + '  |  ' + l.montantTTC.toFixed(2) + ' EUR TTC',
        16, y
      );
      y += 8;
      // separateur
      doc.setDrawColor(226, 232, 240);
      doc.line(14, y - 3, pageW - 14, y - 3);
    }
  }

  if (y > 250) { doc.addPage(); y = 20; }
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text('2. Reserves', 14, y);
  y += 6;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const reservesTxt = state.reportText?.reserves || 'Document d\'aide a la decision. Montants issus du catalogue EDL 06 IMMO.';
  const reserves = doc.splitTextToSize(reservesTxt, pageW - 28);
  doc.text(reserves, 14, y);
  y += reserves.length * 4 + 6;
  if (state.reportText?.conclusion) {
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    const concl = doc.splitTextToSize(state.reportText.conclusion, pageW - 28);
    doc.text(concl, 14, y);
    y += concl.length * 4 + 10;
  } else {
    y += 6;
  }

  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('L\'expert', 14, y);
  doc.text('ARMANA Frederic - EDL 06 IMMO', 14, y + 5);
  doc.text('Date : ' + fmtDate(new Date().toISOString()), pageW - 14, y, { align: 'right' });

  const filename = `Rapport_EDL06_${(meta.reference || 'dossier').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  showToast('PDF telecharge : ' + filename);
}

// Override button to prefer native PDF
const _genPDF = generateReportPDF;
generateReportPDF = function () {
  if (typeof window.jspdf !== 'undefined' || typeof window.jsPDF !== 'undefined') {
    generateReportPDFNative().catch((e) => {
      console.warn(e);
      _genPDF();
    });
  } else {
    _genPDF();
  }
};


// ---------- Phase 6 : Export Excel complet ----------
function exportDossierExcelComplet() {
  if (!state.comparison) {
    alert('Aucune comparaison en cours.');
    return;
  }
  const meta = state.comparison.meta;
  const anomalies = state.comparison.anomalies;
  const lines = state.chiffrageLines;
  const total = lines.reduce((s, l) => s + l.montantTTC, 0);

  const bom = '\uFEFF';
  const sep = ';';
  const esc = (v) => {
    const s = String(v ?? '');
    if (s.includes(sep) || s.includes('"') || s.includes('\n')) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const row = (arr) => arr.map(esc).join(sep);

  const blocks = [];
  blocks.push(row(['EDL 06 IMMO – Export complet dossier']));
  blocks.push(row(['Expert', 'ARMANA Frédéric']));
  blocks.push(row(['SIREN', '518 242 540']));
  blocks.push(row(['Adresse logement', meta.adresse || '']));
  blocks.push(row(['Client', meta.client || '']));
  blocks.push(row(['Référence', meta.reference || '']));
  blocks.push(row(['Type', meta.typeBien || '']));
  blocks.push(row(['Date entrée', meta.dateEntree || '']));
  blocks.push(row(['Date sortie', meta.dateSortie || '']));
  blocks.push(row(['Durée location (ans)', state.comparison.dureeLocationAnnees ?? '']));
  blocks.push(row([]));

  // Compteurs if available
  const ce = state.edlSortie?.compteurs?.electricite;
  const cg = state.edlSortie?.compteurs?.gaz;
  if (ce || cg) {
    blocks.push(row(['COMPTEURS']));
    if (ce) blocks.push(row(['Électricité', ce.numero || '', 'Index', ce.index || '', ce.service || '', ce.emplacement || '']));
    if (cg) blocks.push(row(['Gaz', cg.numero || '', 'Index', cg.index || '', cg.service || '', cg.emplacement || '']));
    blocks.push(row([]));
  }

  blocks.push(row(['ANOMALIES DÉTECTÉES']));
  blocks.push(row(['Pièce', 'Élément', 'Catégorie', 'Type', 'État entrée', 'État sortie', 'Observation entrée', 'Observation sortie', 'Nature', 'Qualification proposée', 'Qualification validée', 'Statut', 'Confiance %', 'Commentaire expert']));
  for (const a of anomalies) {
    const d = state.decisions[a.id] || {};
    blocks.push(row([
      a.pieceNom, a.designation, a.categorie, TYPE_LABELS[a.type] || a.type,
      a.etatEntreeLabel, a.etatSortieLabel,
      a.observationEntree, a.observationSortie, a.nature,
      QUALIF_LABELS[a.qualificationProposee] || a.qualificationProposee,
      QUALIF_LABELS[d.qualification] || d.qualification || '',
      d.statut || a.statut, a.niveauConfiance, d.commentaire || ''
    ]));
  }
  blocks.push(row([]));

  blocks.push(row(['CHIFFRAGE']));
  blocks.push(row(['Pièce', 'Désignation', 'Catégorie', 'Unité', 'Quantité', 'P.U. TTC', 'Coeff. vétusté', 'Âge retenu (ans)', 'Montant TTC', 'Qualification']));
  for (const l of lines) {
    blocks.push(row([
      l.pieceNom, l.designation, l.categorie, l.unite, l.quantite,
      l.prixUnitaireTTC.toFixed(2), l.coefficientVetuste, l.ageYears ?? '',
      l.montantTTC.toFixed(2), QUALIF_LABELS[l.qualification] || l.qualification
    ]));
  }
  blocks.push(row(['', '', '', '', '', '', '', 'TOTAL TTC', total.toFixed(2), '']));

  const csv = blocks.join('\n');
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `EDL06_Complet_${(meta.reference || 'dossier').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export Excel complet téléchargé');
}

// ---------- Aperçu rapport modifiable ----------
state.reportText = {
  title: '',
  intro: '',
  observations: '',
  reserves: '',
  conclusion: ''
};

function openReportPreview() {
  if (!state.comparison) {
    alert('Aucune comparaison en cours.');
    return;
  }
  const meta = state.comparison.meta;
  const total = state.chiffrageLines.reduce((s, l) => s + l.montantTTC, 0);

  // Defaults if empty
  if (!state.reportText.title) {
    state.reportText.title = 'Rapport de chiffrage des dégradations locatives';
  }
  if (!state.reportText.intro) {
    state.reportText.intro =
      'Le présent document compare l’état des lieux d’entrée et l’état des lieux de sortie du logement situé à ' +
      (meta.adresse || '—') +
      '. Les anomalies ont été détectées automatiquement puis qualifiées et chiffrées sous contrôle de l’expert. ' +
      (state.comparison.dureeLocationAnnees != null
        ? 'Durée de la location retenue : ' + state.comparison.dureeLocationAnnees + ' an(s).'
        : '');
  }
  if (!state.reportText.reserves) {
    state.reportText.reserves =
      'Montants issus du catalogue tarifaire EDL 06 IMMO. La vétusté est appliquée selon les règles du catalogue ; l’âge exact des éléments n’étant pas toujours connu, le coefficient peut être maximal. Toute mise à charge du locataire doit être justifiée au regard de la loi du 6 juillet 1989 et du décret du 26 août 1987. Validation humaine de l’expert obligatoire avant transmission aux parties.';
  }
  if (!state.reportText.conclusion) {
    state.reportText.conclusion =
      'Le montant total proposé s’élève à ' + total.toFixed(2) +
      ' € TTC, sous réserve des observations et exclusions validées par l’expert.';
  }

  document.getElementById('report-title').value = state.reportText.title;
  document.getElementById('report-intro').value = state.reportText.intro;
  document.getElementById('report-observations').value = state.reportText.observations || '';
  document.getElementById('report-reserves').value = state.reportText.reserves;
  document.getElementById('report-conclusion').value = state.reportText.conclusion;

  // Chiffrage preview table
  const lines = state.chiffrageLines;
  document.getElementById('report-preview-chiffrage').innerHTML = lines.length
    ? `<table class="w-full text-xs"><thead><tr class="text-left text-slate-500 border-b">
        <th class="py-1">Pièce</th><th>Désignation</th><th class="text-right">Qté</th><th class="text-right">Montant TTC</th>
      </tr></thead><tbody>
      ${lines.map(l => `<tr class="border-b border-slate-100">
        <td class="py-1 pr-2">${l.pieceNom}</td>
        <td class="pr-2">${l.designation}${l.libre ? ' <span class="text-amber-600">(libre)</span>' : ''}</td>
        <td class="text-right pr-2">${l.quantite}</td>
        <td class="text-right font-medium">${l.montantTTC.toFixed(2)} €</td>
      </tr>`).join('')}
      <tr class="font-semibold"><td colspan="3" class="py-2 text-right">Total TTC</td><td class="text-right">${total.toFixed(2)} €</td></tr>
      </tbody></table>`
    : '<p class="text-slate-400">Aucun poste chiffré</p>';

  // Anomalies summary
  const anoms = state.comparison.anomalies;
  document.getElementById('report-preview-anomalies').innerHTML = anoms.length
    ? `<ul class="space-y-1 text-xs">${anoms.map(a => {
        const d = state.decisions[a.id] || {};
        return `<li><span class="font-medium">${a.pieceNom}</span> – ${a.designation} · ${TYPE_LABELS[a.type] || a.type} · ${QUALIF_LABELS[d.qualification || a.qualificationProposee] || ''} · ${d.statut || a.statut}</li>`;
      }).join('')}</ul>`
    : '<p class="text-slate-400">Aucune anomalie</p>';

  document.getElementById('section-report-preview').classList.remove('hidden');
}

function closeReportPreview() {
  // Save edits
  state.reportText.title = document.getElementById('report-title')?.value || '';
  state.reportText.intro = document.getElementById('report-intro')?.value || '';
  state.reportText.observations = document.getElementById('report-observations')?.value || '';
  state.reportText.reserves = document.getElementById('report-reserves')?.value || '';
  state.reportText.conclusion = document.getElementById('report-conclusion')?.value || '';
  document.getElementById('section-report-preview').classList.add('hidden');
}

function collectReportTextFromForm() {
  state.reportText.title = document.getElementById('report-title')?.value || state.reportText.title;
  state.reportText.intro = document.getElementById('report-intro')?.value || state.reportText.intro;
  state.reportText.observations = document.getElementById('report-observations')?.value || '';
  state.reportText.reserves = document.getElementById('report-reserves')?.value || state.reportText.reserves;
  state.reportText.conclusion = document.getElementById('report-conclusion')?.value || state.reportText.conclusion;
  return state.reportText;
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btn-preview-close')?.addEventListener('click', closeReportPreview);
  document.getElementById('btn-preview-pdf')?.addEventListener('click', () => {
    collectReportTextFromForm();
    generateReportPDFNative().catch(() => generateReportPDF());
  });
  document.getElementById('btn-preview-excel')?.addEventListener('click', () => {
    collectReportTextFromForm();
    exportDossierExcelComplet();
  });
  // Close on backdrop click
  document.getElementById('section-report-preview')?.addEventListener('click', (e) => {
    if (e.target.id === 'section-report-preview') closeReportPreview();
  });
});

// Replace PDF/Excel buttons to open preview first when possible
function openPreviewOrPdf() {
  openReportPreview();
}

// Patch chiffrage buttons: Rapport PDF opens preview
const _origGenPDF = typeof generateReportPDF === 'function' ? generateReportPDF : null;


// ---------- Lightbox photos (évite about:blank sur data URL) ----------
state._lightboxPhotos = [];
state._lightboxIndex = 0;

function openLightbox(idx) {
  const photos = state._lightboxPhotos || [];
  if (!photos.length) return;
  state._lightboxIndex = Math.max(0, Math.min(idx, photos.length - 1));
  const p = photos[state._lightboxIndex];
  const box = document.getElementById('photo-lightbox');
  const img = document.getElementById('lightbox-img');
  const cap = document.getElementById('lightbox-caption');
  if (!box || !img) return;
  img.src = p.src;
  if (cap) cap.textContent = (p.label || 'Photo') + ' · ' + (state._lightboxIndex + 1) + ' / ' + photos.length;
  box.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  const box = document.getElementById('photo-lightbox');
  const img = document.getElementById('lightbox-img');
  if (box) box.classList.add('hidden');
  if (img) img.src = '';
  document.body.style.overflow = '';
}

function lightboxNav(delta) {
  const photos = state._lightboxPhotos || [];
  if (!photos.length) return;
  let i = state._lightboxIndex + delta;
  if (i < 0) i = photos.length - 1;
  if (i >= photos.length) i = 0;
  openLightbox(i);
}

function bindLightboxThumbs() {
  document.querySelectorAll('.lb-thumb').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const idx = parseInt(el.dataset.lbIdx || '0', 10);
      openLightbox(idx);
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('lightbox-close')?.addEventListener('click', closeLightbox);
  document.getElementById('lightbox-prev')?.addEventListener('click', () => lightboxNav(-1));
  document.getElementById('lightbox-next')?.addEventListener('click', () => lightboxNav(1));
  document.getElementById('photo-lightbox')?.addEventListener('click', (e) => {
    if (e.target.id === 'photo-lightbox') closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    const box = document.getElementById('photo-lightbox');
    if (!box || box.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') lightboxNav(-1);
    if (e.key === 'ArrowRight') lightboxNav(1);
  });
});
