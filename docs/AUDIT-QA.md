# Audit QA de PDFCheck avant lancement — 2 décembre 2026

## Conditions de test

- Conteneur Linux, Node.js 22.23.5, Playwright 1.63.0 avec **Chrome for Testing 158** (seul navigateur
  disponible : ni Firefox ni Safari).
- Trois profils Playwright : `desktop` (1280 × 720), `mobile` (émulation Pixel 7), `tablet` (gabarit
  iPad, rendu Chromium). Six largeurs supplémentaires testées de 320 à 1 920 px.
- Site servi en export statique avec les en-têtes de production (CSP) et la compression gzip.
- Aucun appareil réel, aucun lecteur d'écran, aucune vérification en production sur Cloudflare.

## Résultats automatisés

| Suite                                    | Résultat                                                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Vitest (unitaires et intégration PDF.js) | 26 fichiers, **150 tests réussis**                                                                           |
| Playwright (3 profils)                   | **224 réussis, 0 échec, 0 instable**, sur 3 passages consécutifs (~160 s chacun) ; 34 ignorés par conception |
| Lighthouse 13.6.0, profil mobile         | Performance 96 à 99 ; accessibilité, bonnes pratiques, SEO : 100                                             |
| Lighthouse 13.6.0, profil ordinateur     | Performance 100 ; accessibilité, bonnes pratiques, SEO : 100                                                 |

Tests ignorés par conception : 24 tests d'affichage (ils fixent leur largeur et ne tournent que sur
`desktop`), 8 tests clavier (hors profils tactiles), 2 tests du menu (écrans de moins de 768 px seulement).
Le SEO de `/rapport` est à 66 dans Lighthouse : la page est volontairement exclue de l'indexation.

Chaque test de bout en bout échoue sur toute erreur JavaScript ou `console.error` inattendue : aucune n'a
été relevée sur l'ensemble des parcours.

### Couverture par thème

| Thème                   | Vérifié automatiquement                                                                                                                                                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Glisser-déposer         | survol signalé et annulé, dépôt puis analyse, plusieurs fichiers refusés, fichier lâché hors de la zone sans ouverture par le navigateur, remplacement                                                                                                     |
| Explorateur de fichiers | sélecteur à fichier unique filtré sur `.pdf`, « Analyser mon PDF » sans fichier, resélection du même fichier, ouverture au clavier                                                                                                                         |
| Taille                  | PDF de exactement 20 Mio analysé ; 20 Mio + 1 octet refusé sans lecture ni moteur démarré                                                                                                                                                                  |
| Fichiers endommagés     | illisible (rapport partiel, jamais confondu avec un scan), tronqué, table de références cassée                                                                                                                                                             |
| Fichiers protégés       | AES-256 (déverrouillage, mot de passe erroné, poursuite sans mot de passe, relance), RC4 avec restrictions, annulation pendant la demande de mot de passe                                                                                                  |
| Faux PDF                | fichier vide, JPEG, PNG, Word, HTML, texte : refusés avec leur type réel ; vrai PDF en `.txt` accepté et signalé                                                                                                                                           |
| Scan et texte           | scan signalé « sans texte » et lisible ; texte reconnu ; page sans texte isolée = information                                                                                                                                                              |
| Rapports                | compteurs, grille et formule du score identiques à l'export ; recommandation sur chaque problème et avertissement                                                                                                                                          |
| Export                  | PDF (contenu, signets, structure, sans extrait), PDF d'un rapport partiel, JSON sans extrait                                                                                                                                                               |
| Affichage               | 8 pages et un rapport au nom de fichier très long, de 320 à 1 920 px, sans débordement                                                                                                                                                                     |
| Confidentialité         | aucune requête tierce, aucun corps de requête, nom de fichier absent des URL, ni WebSocket, ni balise d'envoi, ni service worker, ni cookie, ni stockage ; la CSP bloque `fetch` POST, `sendBeacon` et image vers un autre domaine ; journaux sans contenu |
| Accessibilité           | axe WCAG 2.2 AA sur 13 pages et 4 états de l'interface (fichier choisi, erreur, mot de passe, rapport partiel filtré) ; lien d'évitement, focus visible, filtres, grille et mot de passe au clavier                                                        |
| Performance et mémoire  | budgets ci-dessous, worker PDF.js terminé après chaque analyse, fichier non retenu en mémoire                                                                                                                                                              |

## Mesures (Chromium, ce conteneur)

| Mesure                                                   | Valeur                                                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Accueil : premier affichage / plus grand élément (local) | 160 à 196 ms ; décalage de mise en page 0                                                                                        |
| JavaScript au chargement de l'accueil                    | 536 Ko non compressés, sans PDF.js ni pdf-lib                                                                                    |
| Analyse d'un PDF de 20 Mio (après sélection)             | 0,45 à 0,5 s ; 1,5 s avec processeur ralenti 4×                                                                                  |
| Plus longue tâche pendant cette analyse                  | 56 ms (146 ms ralenti 4×)                                                                                                        |
| Mémoire après analyse de 20 Mio puis retour à l'accueil  | tas +3,3 Mo, tampons +0,6 Mo (fichier libéré)                                                                                    |
| Analyses successives                                     | +1,2 Mo de tas sur 8 analyses, aucun worker restant                                                                              |
| Génération du rapport PDF                                | ~0,5 s ; plus longue tâche ≤ 90 ms (≤ 270 ms ralenti 4×)                                                                         |
| Moteur seul, Node.js (médiane)                           | 1 page 10 ms · 100 pages 139 ms · 500 pages 221 ms · 1 000 pages 321 ms (limites déclarées) · scan 50 pages 38 ms · 20 Mio 50 ms |

## Défauts trouvés et corrigés

1. **Génération du rapport PDF bloquant l'interface** (majeur) : une tâche de 468 ms d'un seul tenant
   (2,6 s avec processeur ralenti 4×). Correction : largeurs de texte mémorisées, composition découpée en
   tranches qui rendent la main au navigateur, polices incorporées une à une, écriture par lots. Après :
   ≤ 90 ms (≤ 270 ms ralenti). Test de non-régression ajouté.
2. **Débordement horizontal à 320 px** (majeur, critère WCAG 1.4.10) : section « Avantages » de
   l'accueil, grille sans colonne explicite. Corrigé ; test sur six largeurs ajouté.
3. **Fichier lâché hors de la zone avant le chargement complet** (mineur) : le navigateur ouvrait le PDF
   à la place du site. Corrigé par un script en tête de page actif avant React.
4. Outillage : compression gzip ajoutée au serveur de prévisualisation (mesures réalistes) ; tests
   synchronisés sur l'hydratation et sur l'ouverture du sélecteur de fichiers.

## Observations non corrigées

- **Chromium conserve des éléments DOM détachés** via son mécanisme interne de suivi des navigations
  (`SoftNavigationPaintAttributionTracker`), environ 0,1 Mo par analyse. L'analyse d'un instantané mémoire
  montre que le code de l'application ne retient que la dernière analyse (propriétés alternatives de React).
- Le routeur Next.js précharge les liens visibles (requêtes `GET`/`HEAD` sans corps, même domaine).
- Lighthouse signale ~30 Kio de JavaScript inutilisé et ~14 Kio de polyfills hérités (Next.js).
- Premier téléchargement du rapport PDF : chargement du module pdf-lib (~0,5 Mo compressé).
- Le barème du score reste sévère (5 avertissements sans problème = 35/100) : décision produit.

## Tests restant à effectuer manuellement

1. **Navigateurs réels** : Safari (macOS, iOS), Firefox (ordinateur, Android), Edge, Samsung Internet.
2. **Appareils réels** : iPhone à petit écran, Android d'entrée de gamme (mémoire avec un PDF de 20 Mo),
   iPad sous WebKit.
3. **Glisser-déposer depuis le système** : Finder, Explorateur Windows, fichiers de OneDrive / iCloud
   non téléchargés, dossiers, plusieurs fichiers.
4. **Corpus de PDF réels** : exports Word, LibreOffice et InDesign, scans multipages lourds, PDF/A,
   PDF balisés, formulaires AcroForm et XFA, PDF signés, chiffrements variés, fichiers abîmés « du terrain » ;
   comparer la plausibilité des résultats avec Acrobat ou PAC.
5. **Lecteurs d'écran** : NVDA (Windows), VoiceOver (macOS, iOS), TalkBack, sur tout le parcours.
6. **Affichage** : zoom 200 % et 400 %, contraste élevé de Windows, réduction des animations.
7. **Rapport PDF** : ouverture dans Acrobat Reader, Aperçu, lecteurs des navigateurs ; impression ;
   validation du balisage avec PAC ou veraPDF.
8. **Production Cloudflare** : en-têtes et CSP réels, compression, cache, 404, plan du site, aperçus de
   partage (LinkedIn, X, Facebook), Search Console.
9. **Contenu** : relecture des pages légales (informations de l'éditeur à compléter) et des guides.
