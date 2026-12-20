# Checklist mise en production – EDL 06 IMMO v1.6

## Prérequis techniques
- [ ] Servir l’application en **HTTPS** (obligatoire pour PWA installable et Service Worker en production)
- [ ] Ne pas ouvrir en `file://` (IndexedDB et SW indisponibles)
- [ ] Navigateur récent : Chrome, Edge, Firefox ou Safari

## Contenu à vérifier
- [ ] Logo affiché correctement (`public/logo.png`)
- [ ] Catalogue tarifaire à jour (`data/catalogue_tarifs.json`)
- [ ] Identité expert : ARMANA Frédéric, SIREN 518 242 540, adresse La Gaude
- [ ] Exemple Saint-Aygulf chargeable (optionnel en prod)

## Tests fonctionnels minimaux
- [ ] Import de 2 JSON (entrée + sortie)
- [ ] Lancement comparaison → anomalies listées
- [ ] Ouverture d’une anomalie → photos + justification juridique
- [ ] Sélection poste → quantité proposée
- [ ] Ajout au chiffrage → total TTC
- [ ] Sauvegarde dossier → visible dans **Dossiers**
- [ ] Export Excel chiffrage
- [ ] Export Excel complet
- [ ] Rapport PDF (téléchargement)
- [ ] Installation PWA (si HTTPS)

## Sécurité & RGPD
- [ ] Aucune donnée envoyée vers un serveur tiers (100 % client-side)
- [ ] Informer l’utilisateur que les données restent sur son appareil
- [ ] Prévoir procédure d’effacement (suppression dossiers + vider données site)

## Évolutions possibles (hors v1.6)
- Support d’un second format JSON (mapping déclaratif)
- Surfaces exactes si présentes dans le JSON source
- Backend optionnel multi-utilisateurs / synchronisation cloud
- Modèle IA photo plus avancé (TensorFlow.js)
- Génération PDF côté serveur pour archives signées

## Déploiement simple
```bash
# Exemple avec un serveur statique
npx serve -s edl06-immo -l 443 --ssl-cert cert.pem --ssl-key key.pem
# ou dépôt sur Netlify / Cloudflare Pages / nginx
```

## Contact
EDL 06 IMMO – ARMANA Frédéric  
485, chemin Thomas Garbies · 06610 La Gaude  
SIREN 518 242 540
