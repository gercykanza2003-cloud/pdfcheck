# Référencement naturel de PDFCheck

Ce document décrit ce qui a été mis en place pour que Google (et les autres moteurs) comprennent, explorent
et présentent correctement PDFCheck, comment le maintenir, et comment connecter Google Search Console.

> **Aucune garantie de classement.** Ces mesures rendent le site exploitable et pertinent pour les moteurs ;
> la position obtenue dépend aussi de la concurrence, de la notoriété du site (liens entrants), de l'ancienneté
> du domaine et des algorithmes de Google, sur lesquels nous n'avons aucune prise. Pour un site neuf, comptez
> quelques jours à quelques semaines pour l'indexation, et plusieurs mois avant des positions stables.

## 1. Principes retenus

- **Une page par intention de recherche**, avec une réponse complète et vérifiable. Pas de pages
  « satellites » (variantes par ville, par synonyme), pas de bourrage de mots-clés, pas de contenu généré en
  masse.
- **Rien d'invérifiable** : les guides citent les contrôles du moteur par leur identifiant (`CheckName`,
  `CheckList`) ; les nombres affichés (contrôles, domaines, seuils de résolution, limite de taille) sont lus
  dans le code. Aucune note, aucun avis, aucune statistique d'usage n'est déclaré, ni à l'écran ni dans les
  données structurées.
- **Le site reste statique et rapide** : toutes les mesures ci-dessous sont des fichiers générés au build.

## 2. Pages et intentions visées

| URL                                    | Requête principale visée            | Intention                   | Titre (`<title>`)                                            |
| -------------------------------------- | ----------------------------------- | --------------------------- | ------------------------------------------------------------ |
| `/`                                    | vérifier un PDF en ligne ; marque   | outil, découverte           | PDFCheck : vérifiez vos PDF en ligne, sans les envoyer       |
| `/analyser-un-pdf-en-ligne`            | analyser un PDF en ligne            | outil + explications        | Analyser un PDF en ligne gratuitement, sans l’envoyer        |
| `/guides`                              | (page de regroupement)              | navigation                  | Guides PDF : diagnostiquer et vérifier vos documents         |
| `/guides/pdf-ne-s-ouvre-pas`           | pourquoi mon PDF ne s’ouvre pas     | dépannage                   | Pourquoi mon PDF ne s’ouvre-t-il pas ? Causes et solutions   |
| `/guides/savoir-si-un-pdf-est-scanne`  | comment savoir si un PDF est scanné | diagnostic                  | Comment savoir si un PDF est scanné ? 5 tests simples        |
| `/guides/pdf-texte-non-selectionnable` | texte PDF non sélectionnable        | dépannage                   | Texte d’un PDF non sélectionnable : 5 causes et solutions    |
| `/guides/verifier-qualite-pdf`         | vérifier la qualité d’un PDF        | contrôle avant diffusion    | Vérifier la qualité d’un PDF : critères et checklist         |
| `/guides/verifier-metadonnees-pdf`     | vérifier les métadonnées d’un PDF   | contrôle, confidentialité   | Vérifier et modifier les métadonnées d’un PDF · PDFCheck     |
| `/guides/accessibilite-pdf`            | accessibilité PDF, PDF accessible   | compréhension puis contrôle | Accessibilité d’un PDF : comprendre et vérifier (WCAG, RGAA) |

Les requêtes indiquées sont des cibles éditoriales, pas des volumes mesurés : vérifiez-les avec le rapport
**Performances** de Search Console une fois le site indexé (§ 9).

Ce que chaque guide apporte de propre (pour éviter les doublons entre pages) :

- **PDF qui ne s’ouvre pas** : tableau symptôme → cause, test du faux PDF (`%PDF-`), réparation avec qpdf et
  Ghostscript (sur une copie, jamais sur un document signé), XFA, messagerie (`winmail.dat`), DRM.
- **PDF scanné** : cinq tests rapides sans outil, cas des scans déjà passés à l’OCR, faux positifs (texte
  vectorisé, page exportée en image), rendre le document exploitable (OCRmyPDF).
- **Texte non sélectionnable** : cinq causes distinctes (image, texte vectorisé, aplatissement, encodage des
  polices, restrictions), chacune avec sa solution.
- **Qualité** : priorités selon l’usage (impression, écran, archivage, accessibilité), calcul de résolution
  détaillé, checklist en dix points, ce que PDFCheck ne remplace pas (contrôle en amont de l’impression, PDF/A).
- **Métadonnées** : lecture, correction (Acrobat, LibreOffice, exiftool, qpdf), risques de confidentialité.
- **Accessibilité** : ce qui rend un PDF accessible, référentiels (WCAG, RGAA, PDF/UA), trois niveaux de
  vérification, et la limite assumée : aucune attestation de conformité.

`/` et `/analyser-un-pdf-en-ligne` proposent toutes deux l’outil : l’accueil présente le produit, la page
d’analyse répond à la requête « analyser un PDF en ligne » (fonctionnement, confidentialité, contrôles,
contenu du rapport, limites). Si Search Console montre qu’elles se disputent les mêmes requêtes, renforcez
la différence de leurs titres plutôt que de dupliquer leurs contenus.

## 3. Maillage interne

| Depuis                 | Vers                                                                            |
| ---------------------- | ------------------------------------------------------------------------------- |
| En-tête (toutes pages) | Contrôles, Avantages, FAQ (ancres de l’accueil), Guides                         |
| Pied de page           | page d’analyse, chaque guide (titre court), index des guides, pages légales     |
| Accueil                | section « Guides pratiques » : chaque guide par son titre complet, index, outil |
| Index des guides       | guides classés en deux groupes (« Résoudre un problème », « Contrôler un PDF ») |
| Chaque guide           | fil d’Ariane, sommaire, liens contextuels, appel à l’analyse, « Guides liés »   |
| Page d’analyse         | guides qualité et « PDF qui ne s’ouvre pas » en contexte, tous les guides       |
| Rapport (`/rapport`)   | pour chaque problème ou avertissement : « Guide : … » (`GUIDE_FOR_CHECK`)       |
| Page 404               | accueil, page d’analyse, guides                                                 |

- Les guides liés sont choisis à la main dans le registre (`related` dans `src/content/guides.ts`) : ce sont
  les lectures qui prolongent réellement le sujet, pas une liste automatique.
- Les textes des liens décrivent la page cible (« vérifier la qualité d’un PDF »), jamais « cliquez ici ».
- Depuis le rapport, le lien vers un guide est une navigation interne : le rapport, gardé en mémoire, est
  retrouvé avec le bouton Retour (testé en E2E).

## 4. Balises et métadonnées

- `pageMetadata()` (`src/config/metadata.ts`) : titre, description, URL canonique, Open Graph, carte Twitter
  et image de partage (`/opengraph-image`, 1200 × 630, générée au build). Le suffixe « · PDFCheck » est
  retiré quand le titre complet dépasserait 60 caractères.
- Titres uniques d’au plus 60 caractères et descriptions d’au plus 160 caractères sur toutes les pages
  (`e2e/seo.spec.ts`, sur les pages servies) ; pour les guides, descriptions d’au moins 70 caractères
  (`src/content/guides.test.ts`).
- Un seul `h1` par page, hiérarchie sans saut de niveau dans le contenu principal (vérifié en E2E).
- Chaque guide a un titre affiché (`title`, souvent une question) et, si besoin, un titre de résultat de
  recherche plus explicite (`seoTitle`).
- `lang="fr"` sur toutes les pages ; `/rapport` et la page 404 portent `noindex`.

## 5. Données structurées (JSON-LD)

| Page             | Types                                          | Remarques                                                                  |
| ---------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| Accueil          | Organization, WebSite, WebApplication, FAQPage | logo : `/apple-icon.png` (180 × 180) ; FAQ = questions visibles de la page |
| Page d’analyse   | WebPage, BreadcrumbList                        | `primaryImageOfPage` : capture du rapport d’exemple                        |
| Index des guides | CollectionPage, BreadcrumbList                 | liste des guides (`hasPart`)                                               |
| Chaque guide     | TechArticle, BreadcrumbList                    | dates de publication et de mise à jour, éditeur avec logo                  |

À savoir :

- Le balisage du fil d’Ariane (BreadcrumbList) est pris en charge par Google, qui peut s’en servir pour
  présenter le chemin de la page dans ses résultats. Depuis 2023, Google réserve les résultats enrichis FAQ
  aux sites gouvernementaux et de santé reconnus : le balisage FAQPage décrit correctement la page mais ne
  produira pas d’affichage particulier.
- Google n’affiche les résultats enrichis « application » qu’avec une note ou des avis. PDFCheck n’en déclare
  aucun : il n’en a pas, et les inventer enfreindrait à la fois les règles du projet et celles de Google.
- Contrôle après déploiement : [test des résultats enrichis](https://search.google.com/test/rich-results) et
  [validateur Schema.org](https://validator.schema.org/) sur l’accueil, la page d’analyse et un guide.

## 6. Exploration et indexation

- **Plan du site** (`src/app/sitemap.ts` → `/sitemap.xml`) : les 12 pages indexables, chacune avec sa date de
  dernière modification **réelle** (`updated` des guides, `HOME_UPDATED`, `ANALYZER_PAGE.updated`, date des
  pages légales), et l’image de la page d’analyse. `changefreq` et `priority` sont omis : Google les ignore.
  Google n’utilise `lastmod` que s’il est fiable : ne changez une date qu’en cas de modification de fond.
- **robots.txt** : tout est explorable et le plan du site y est déclaré. `/rapport` n’y est pas bloqué : la
  page porte `noindex`, et un blocage empêcherait justement les robots de lire cette balise.
- **Fichiers techniques** : Next.js publie, pour la navigation côté client, des fichiers `*.txt` (charges
  utiles RSC). `public/_headers` leur ajoute `X-Robots-Tag: noindex` (vérifié avec l’émulateur Cloudflare et
  en E2E) pour qu’ils n’apparaissent pas dans les résultats.
- **URL** : courtes, en minuscules, sans accents, mots séparés par des tirets, sans barre oblique finale.
  Cloudflare Pages redirige `/guides/` et `/guides.html` vers `/guides` (308) : une seule URL par page, qui
  est aussi l’URL canonique. Une page inexistante renvoie un vrai statut 404.
- **Domaine personnalisé** : si vous en ajoutez un, mettez `NEXT_PUBLIC_SITE_URL` à jour ; l’adresse
  `*.pages.dev` reste accessible mais ses pages déclarent le domaine comme URL canonique. Une redirection
  permanente de `*.pages.dev` vers le domaine (règle « Bulk Redirects » de Cloudflare, gratuite) est un plus.
- **Changer une URL** : à éviter. Si c’est nécessaire après publication, ajoutez une redirection 301 dans un
  fichier `public/_redirects` (format Cloudflare Pages) et mettez à jour le registre des guides.

## 7. Performances, mobile et images

- Pages HTML statiques, polices auto-hébergées, moteur PDF.js et générateur de rapport chargés uniquement au
  moment de l’analyse (testé en E2E : absents du chargement initial).
- Mesures de laboratoire du 7 décembre 2026 (Lighthouse 13.6, build de production servi localement par
  `pnpm start`, ralentissement simulé ; accueil, page d’analyse, index et trois guides) :

  | Profil     | Performance | Accessibilité | Bonnes pratiques | SEO | LCP         | CLS | TBT          |
  | ---------- | ----------- | ------------- | ---------------- | --- | ----------- | --- | ------------ |
  | Mobile     | 95 à 99     | 100           | 100              | 100 | 0,8 à 0,9 s | 0   | 120 à 250 ms |
  | Ordinateur | 100         | 100           | 100              | 100 | 0,2 à 0,3 s | 0   | 0 à 50 ms    |

  Ce sont des mesures de laboratoire, sans latence réseau réelle : elles ne préjugent pas des **Core Web
  Vitals réels** (données CrUX), qui n’apparaissent dans Search Console qu’une fois le trafic suffisant. À
  refaire après chaque évolution notable de l’interface.

- Mobile : aucune largeur entre 320 et 1 920 px ne provoque de défilement horizontal (E2E) ; les tableaux
  s’empilent ligne par ligne sous 640 px (`ResponsiveTable`) au lieu de défiler horizontalement ; les champs
  de saisie sont en 16 px sur mobile pour éviter le zoom automatique de Safari iOS.
- Images :
  - capture d’un vrai rapport, obtenu sur un document de démonstration généré (`src/assets/`) : WebP en
    1200 et 800 px servis avec `srcset` (le navigateur choisit selon la largeur et la densité de l’écran),
    dimensions déclarées (aucun décalage de mise en page), chargement différé, texte alternatif descriptif
    et légende ; à régénérer après `pnpm build` quand l’apparence du rapport change, avec la commande
    indiquée en tête de `e2e/capture.spec.ts` ;
  - icône Apple et logo : `src/app/apple-icon.png`, régénérée par `node scripts/render-apple-icon.mjs` ;
  - les pictogrammes sont des SVG décoratifs (`aria-hidden`), sans texte alternatif à fournir ;
  - toute image du contenu principal doit avoir `alt`, `width` et `height` (vérifié en E2E).

## 8. Ajouter ou modifier un guide

1. Ajoutez l’entrée dans `GUIDES` (`src/content/guides.ts`) : `slug`, `title`, `seoTitle` si le titre dépasse
   60 caractères ou n’est pas assez explicite, `description` (70 à 160 caractères), `group`, `related`
   (2 ou 3 guides), `published`, `updated`.
2. Créez `src/app/guides/<slug>/page.tsx` avec `GuideLayout` et `export const metadata = guideMetadata(guide)`.
3. Citez les contrôles par `CheckName`/`CheckList` ; associez les contrôles concernés dans `GUIDE_FOR_CHECK`.
4. Ajoutez le nouveau guide dans les `related` d’au moins un autre guide, et des liens contextuels là où il
   répond à une question posée ailleurs.
5. `pnpm check` puis `pnpm test:e2e` : plan du site, liens, titres, données structurées et accessibilité sont
   vérifiés automatiquement.

Lors d’une modification de fond d’une page existante, mettez à jour sa date `updated` (affichée dans le guide
et reprise dans le plan du site).

## 9. Checklist : connecter Google Search Console

**Avant de commencer**

- [ ] Le site est en ligne sur son adresse définitive et `NEXT_PUBLIC_SITE_URL` vaut cette adresse.
- [ ] Les informations légales de `src/config/site.ts` sont renseignées (les pages légales affichent sinon un
      avertissement, mauvais signal de confiance pour les visiteurs comme pour les évaluateurs de Google).
- [ ] `https://<domaine>/robots.txt` et `https://<domaine>/sitemap.xml` s’ouvrent et ne contiennent que des
      URL du domaine définitif (pas `localhost`).

**1. Créer la propriété** sur [search.google.com/search-console](https://search.google.com/search-console)
(gratuit, compte Google) :

- **Domaine personnalisé** : choisissez une propriété **Domaine** (couvre http, https et sous-domaines). La
  validation se fait par un enregistrement DNS TXT ; si le domaine est géré par Cloudflare, ajoutez-le dans
  l’onglet DNS du domaine (Search Console propose parfois de le faire automatiquement).
- **Adresse `*.pages.dev`** : choisissez une propriété **Préfixe d’URL** (`https://pdfcheck.pages.dev/`, avec
  la barre oblique), le DNS n’étant pas modifiable. Deux méthodes de validation :
  - **balise HTML** : copiez la valeur de `content` de la balise proposée par Google dans la variable
    `GOOGLE_SITE_VERIFICATION` du projet Cloudflare Pages (environnement Production), relancez un
    déploiement, puis cliquez sur **Valider** ; le build refuse une valeur mal formée ;
  - **fichier HTML** : déposez le fichier fourni par Google dans `public/`, commitez, poussez, validez.
- [ ] Ne supprimez ni la variable, ni le fichier, ni l’enregistrement DNS après validation : Google revérifie.

**2. Déclarer le plan du site** : menu **Sitemaps**, saisissez `sitemap.xml`, **Envoyer**.

- [ ] État « Opération effectuée » et 12 pages découvertes.

**3. Inspecter les pages clés** : outil **Inspection de l’URL** sur l’accueil, la page d’analyse et un guide.

- [ ] « Tester l’URL en ligne » : page accessible, capture d’écran rendue correctement, URL canonique
      retenue par Google identique à l’URL déclarée.
- [ ] « Demander l’indexation » pour ces pages (quota quotidien limité : inutile de le faire pour toutes).

**4. Suivre l’indexation** (menu **Pages**, après quelques jours) :

- [ ] Exclusions attendues, sans action : `/rapport` et, si Google les découvre, les fichiers `*.txt`
      (« Exclue par la balise noindex »), l’adresse `*.pages.dev` si un domaine est configuré (« Autre page
      avec balise canonique correcte »).
- [ ] « Explorée, actuellement non indexée » ou « Détectée, actuellement non indexée » : fréquent pour un site
      neuf ; si cela persiste plusieurs semaines sur un guide, enrichissez-le ou renforcez les liens vers lui.
- [ ] Toute erreur 404 ou 5xx sur une URL du plan du site est à corriger immédiatement.

**5. Contrôler les améliorations** : rapport **Fils d’Ariane** sans erreur ; test des résultats enrichis sur
une page de chaque type (§ 5).

**6. Signaux d’expérience** : rapport **Core Web Vitals** (« Données insuffisantes » tant que le trafic est
faible) et **HTTPS** (toutes les pages servies en HTTPS par Cloudflare).

**7. Paramètres** : ajoutez un second propriétaire (compte de secours) et activez les notifications par
e-mail.

**8. Bing Webmaster Tools** (gratuit, alimente aussi d’autres moteurs) : importez la propriété depuis Search
Console (le plus simple), ou validez avec la variable `BING_SITE_VERIFICATION` (balise `msvalidate.01`), puis
déclarez `sitemap.xml`.

**Routine mensuelle**

- [ ] **Performances** : requêtes et pages avec des impressions ; pour une page affichée souvent mais peu
      cliquée, retravaillez son titre et sa description ; pour une requête où une page se classe entre la
      8ᵉ et la 20ᵉ position, complétez la page sur ce point précis (sans la dupliquer).
- [ ] **Pages** : nouvelles exclusions ou erreurs.
- [ ] **Liens** : sites qui citent PDFCheck.
- [ ] Après une modification de fond : date `updated` mise à jour, puis inspection de l’URL.

## 10. Notoriété (hors site)

Les liens provenant d’autres sites restent un facteur important et ne s’achètent pas (les liens payants
enfreignent les règles anti-spam de Google). Pistes légitimes : présenter l’outil dans des communautés
concernées (accessibilité numérique, documentation, administrations, imprimeurs), le proposer dans des
annuaires d’outils en ligne pertinents, répondre à des questions où un guide apporte une vraie réponse, et
le citer depuis vos propres sites ou profils professionnels.
