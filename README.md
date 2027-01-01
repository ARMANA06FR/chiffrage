# EDL 06 IMMO – Assistant Expert en Chiffrage Locatif

Application PWA professionnelle pour le chiffrage des dégradations locatives  
**ARMANA Frédéric** · SIREN 518 242 540 · 485, chemin Thomas Garbies, 06610 La Gaude

## Démarrage

```bash
cd edl06-immo
python3 -m http.server 8080
```

Ouvrir http://localhost:8080

> **Important** : servir via HTTP (pas en `file://`) pour IndexedDB, Service Worker et import de fichiers.

## Fonctionnalités

### Phase 1
- Import de deux JSON distincts (entrée + sortie)
- Parser du format propriétaire EDL
- Comparaison pièce / élément
- Interface côte-à-côte
- Suggestions tarifaires (catalogue 246 postes)
- Validation experte
- Récapitulatif de chiffrage

### Phase 2
- Qualification juridique (loi 1989, décret 1987)
- Vétusté selon durée de location
- Mémoire métier (apprentissage des décisions)

### Phase 3
- Tableau de bord des dossiers sauvegardés
- Galerie photos entrée / sortie
- Analyse photo indicative (luminosité, netteté)
- Rapport PDF avec logo
- Export Excel (CSV)

### Phase 4
- PWA installable (manifest + service worker)
- Indicateur en ligne / hors ligne
- Cache des assets essentiels
- Raccourci Ctrl+S pour sauvegarder
- Bouton « Installer »

## Catalogue tarifaire

Fichier : `data/catalogue_tarifs.json`  
Source : votre CSV (Nettoyage, Plomberie, Électricité, Peinture, etc.) avec règles de vétusté intégrées.

## Données locales

- **Dossiers** : IndexedDB `edl06_immo`
- **Mémoire métier** : IndexedDB `edl06_memoire`
- Aucune donnée n’est envoyée sur un serveur (100 % client-side)

## Installation PWA

1. Ouvrir l’app dans Chrome, Edge ou Safari
2. Menu navigateur → « Installer l’application » / « Ajouter à l’écran d’accueil »
3. Ou utiliser le bouton **Installer** lorsqu’il apparaît

## Structure

```
edl06-immo/
├── index.html
├── manifest.webmanifest
├── sw.js
├── public/logo.png
├── data/
│   ├── catalogue_tarifs.json
│   ├── edl_entree_exemple.json
│   └── edl_sortie_exemple.json
└── src/
    ├── parser.js
    ├── comparator.js
    ├── legal.js
    ├── catalog.js
    ├── memory.js
    ├── storage.js
    ├── photo.js
    └── app.js
```

## Limites actuelles

- Le style Tailwind CDN nécessite une première connexion réseau
- Les JSON d’exemple lourds (photos base64) ne sont pas mis en cache SW
- L’analyse photo reste heuristique (pas de modèle deep learning embarqué)
- La restauration d’un dossier sauvegardé recharge les décisions/chiffrage ; la re-comparaison visuelle complète demande de réimporter les JSON

## Contact

EDL 06 IMMO – ARMANA Frédéric  
485, chemin Thomas Garbies · 06610 La Gaude  
SIREN 518 242 540

### Phase 5
- Estimation automatique des quantités (m², carreaux, éclats, ml)
- Export PDF natif (jsPDF) avec logo, tableaux, téléchargement direct
- Hint de quantité lié au poste sélectionné

### Phase 6
- Export Excel complet (anomalies + chiffrage + compteurs + métadonnées)
- Affichage index compteur électrique dans l’en-tête dossier
- Dashboard enrichi (cumul € TTC des dossiers)
- Checklist de mise en production
- Version applicative v1.6

### Correctif v1.7
- Visionneuse photo intégrée (lightbox) : plus d’ouverture about:blank sur les photos base64
- Navigation Précédente / Suivante, Échap pour fermer

### v1.8
- Recherche catalogue dynamique (saisie)
- Rapport PDF sans tableau de synthèse des anomalies
- Dates Entrée/Sortie sans caractère parasite dans le PDF

### v1.9
- Annexe PDF : détail entrée/sortie par dégradation chiffrée
- Dates JJ-MM-AAAA
- Durée d'occupation en années et mois
- Locataire(s) + nouvelle adresse dans le rapport
- Suppression de la mention Signature
