# PDFCheck — règles du projet

PDFCheck est un SaaS qui analyse des PDF **entièrement dans le navigateur** et produit un rapport de
diagnostic technique. Architecture détaillée et plan : `docs/ARCHITECTURE.md` (à lire avant toute tâche
structurante).

## Règles non négociables

1. **Aucun octet du fichier utilisateur ne quitte le navigateur.** Pas de `fetch`/`XMLHttpRequest`/`sendBeacon`/
   WebSocket qui transporte le fichier, son contenu, son nom, ses métadonnées ou le rapport.
2. **Aucun code serveur.** L'app est un export statique (`output: 'export'`). Interdits : Route Handlers
   (`route.ts`), Server Actions (`'use server'`), `proxy.ts`/middleware, `cookies()`, `headers()`, ISR.
3. **Aucune API payante, aucun appel IA, aucun CDN tiers.** Assets pdf.js (`public/pdfjs/`) et police du rapport
   PDF (`public/fonts/`) générés par `scripts/copy-assets.mjs`, jamais commités ; polices du site via `@fontsource`.
4. **Pas de persistance du PDF ni du rapport** (ni localStorage, ni IndexedDB, ni Cache API ; testé en E2E).
   Les exports (PDF, JSON) passent par `sanitizeReportForExport` : **aucun extrait du contenu du document**.
5. **Aucun contenu du document dans les journaux** : nom de fichier, métadonnées, texte ou message d'erreur
   pdf.js ne sont jamais passés à `console.*` ; seuls un identifiant de contrôle et un type d'erreur le sont.
6. Ne jamais affaiblir la CSP de `public/_headers` (`connect-src 'self'`) sans décision explicite documentée.
7. **Ne jamais fabriquer de résultat.** Une donnée qu'on n'a pas pu lire est _inconnue_, pas _absente_ : le
   contrôle concerné produit « non vérifié » avec sa raison. Aucun faux chiffre dans l'interface (statistiques,
   témoignages, logos) ; les textes qui décrivent le moteur sont générés depuis son code.
8. **Ne jamais affirmer une conformité** (WCAG, RGAA, PDF/UA, PDF/A) : PDFCheck relève des indices techniques. Le
   score est un « score de diagnostic » interne, jamais présenté comme officiel.
9. **Un PDF numérisé n'est pas un PDF invalide**, et une page sans texte n'est pas une anomalie en soi.

## Stack et versions

- Node ≥ 22.13 (exigé par pdfjs-dist 6), **pnpm**.
- Next.js 16 (App Router, Turbopack), React 19, **TypeScript 6.0.x** (pas la 7 : incompatible avec
  typescript-eslint et l'intégration TS de Next à ce jour).
- Tailwind CSS v4 : configuration **dans `src/app/globals.css` via `@theme`**, pas de `tailwind.config.js`.
- `pdfjs-dist` **épinglé en version exacte**, **build `legacy` uniquement** (`pdfjs-dist/legacy/build/pdf.mjs`) :
  la build moderne utilise des API JS très récentes sans polyfill (ex. `Map.getOrInsertComputed`) et casse sur
  Safari et en Node 22. Toute montée de version = relancer les tests d'intégration et E2E.
- Icônes : `lucide-react` uniquement, imports nommés (`import { FileText } from 'lucide-react'`).
- Toutes les versions de `package.json` sont exactes. Nouvelle dépendance runtime : la justifier et la consigner
  dans `docs/ARCHITECTURE.md` §4. Préférer l'API de la plateforme (`Intl`, `crypto.subtle`…).

## Commandes

```bash
pnpm assets       # génère public/pdfjs et public/fonts (lancé par dev, build et test ; next.config.ts
                  # les régénère aussi s'ils manquent, même pour un `next build` lancé directement)
pnpm dev          # copie les assets puis lance Next
pnpm build        # export statique dans out/
pnpm start        # sert out/ avec les en-têtes de production (CSP) — scripts/serve-out.mjs
pnpm lint         # eslint .
pnpm typecheck    # next typegen (next-env.d.ts et types des routes, absents d'un clone neuf)
                  # puis tsc --noEmit
pnpm test         # assets puis vitest run (unitaires, intégration PDF.js, rapport PDF, confidentialité,
                  # schéma Supabase sur PGlite)
pnpm test:e2e     # playwright test --trace off (nécessite pnpm build au préalable)
E2E_BASE_URL=https://pdfcheck.pages.dev pnpm test:e2e   # même suite contre le site publié, sans build
pnpm check        # lint + typecheck + test + build
```

Avant de déclarer une tâche terminée : `pnpm check` puis `pnpm test:e2e` doivent passer.
`@playwright/test` est épinglé sur la version du Chromium préinstallé dans les conteneurs cloud (1.63.0).

## Architecture (résumé)

```
src/app/              routing ; pages minces, Server Components par défaut ; error/global-error ; opengraph-image
  _components/        compositions de pages (landing/, LegalPage)
  guides/             index + 6 guides (GuideLayout, guideMetadata, CheckName/CheckList générés depuis le registre)
  analyser-un-pdf-en-ligne/  page d'analyse dédiée
src/components/       ui/, layout/, seo/JsonLd, category-icons.ts, severity.tsx, check-status.tsx
src/content/          guides.ts (registre des guides, liens rapport → guide), faq.ts
src/assets/           images importées (capture du rapport d'exemple, régénérée par e2e/capture.spec.ts)
src/features/         analyzer/ (zone d'upload), report/ (rapport) — Client Components
src/state/            état de session partagé (AnalysisSession : fichier, progression, rapport en mémoire)
src/config/           site.ts (site et informations légales, à compléter), metadata.ts (pageMetadata, JSON-LD)
src/lib/analysis/     MOTEUR : TypeScript pur, zéro import React/Next
  index.ts            analyzePdf(file) [navigateur] · analyzeBytes(bytes) [cœur, testable en Node]
  input/              type réel du fichier (signatures binaires), taille ≤ 20 Mo, lecture locale
  pdfjs/              ouverture (opened | password-required | unreadable), délais, suivi des ressources
  collect/            faits : octets bruts, document, pages (texte, liens, structure, opérateurs), XMP
  checks/             contrôles purs par catégorie + requirements.ts (données requises)
  report/             scoring, limites de l'analyse, construction du rapport
src/lib/export/       report-export.ts (expurgation, JSON, téléchargement) ; pdf-report/ (rapport PDF balisé)
src/lib/i18n/         fr.ts (libellés), report-text.ts (synthèse et score : mêmes phrases à l'écran et en PDF)
src/lib/cloud/        offre Pro (préparée, non activée) : analysis-record.ts (résumé enregistrable)
src/test/             fabriques de faits (makeFacts), PDF de test (pdf-lib), moteur sous Node, lecture PDF.js
e2e/                  tests Playwright (dépôt, fichiers, rapport, performance, confidentialité, accessibilité,
                      affichage, SEO, déploiement) + helpers.ts + fixtures chiffrées
supabase/             schéma proposé pour l'offre Pro (migrations/, non appliqué) + tests sur PGlite (tests/)
```

Pipeline : **validation (type réel, 20 Mo) → lecture locale → scan des octets + SHA-256 → PDF.js →
`PdfFacts` → contrôles → `Report` (constats, score, limites)**. Points clés :

- `src/lib` n'importe jamais depuis `app/`, `components/`, `features/` ni `state/` (règle ESLint).
- Seuls `src/lib/analysis/pdfjs/` et `src/lib/analysis/collect/` importent `pdfjs-dist` (règle ESLint).
- L'interface ne charge le moteur qu'à la demande via `loadEngine()` (`src/state/AnalysisSession.tsx`) :
  import statique de `@/lib/analysis` interdit hors types (règle ESLint).
- Réseau (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`) et stockage du navigateur
  (`localStorage`, `sessionStorage`, `indexedDB`, `caches`, cookies) interdits hors de `src/lib/cloud/`, tout
  comme les SDK Supabase et Stripe (règles ESLint). Seule exception, commentée : la police du rapport PDF.
- Un PDF protégé (mot de passe non fourni) ou illisible **produit un rapport partiel**, pas une erreur.
  `AnalysisError` est réservée à l'impossibilité d'analyser (pas un PDF, > 20 Mo, annulation, moteur).
- Pas de Web Worker maison : Turbopack ne compile pas `new Worker(new URL(...))`. Le scan des octets est
  asynchrone et découpé en tranches (`scanBytesAsync`).

## Modèle de résultat

- `Severity` d'un constat : `pass`, `info`, `warning`, `critical`, `unverified`.
- `CheckStatus` d'un contrôle (`checkStatus()`, constat le plus grave) : réussi, avertissement, problème détecté,
  non vérifié, non applicable. `resultGroup()` → trois catégories affichées : **problèmes détectés**,
  **avertissements**, **informations** (réussis + non vérifiés). `groupCheckResults()` ordonne,
  `batchUnverified()` regroupe les non vérifiés de même raison (≥ 3). `Report.schemaVersion` = 3.
- Tout constat non vérifié porte une recommandation (le runner la complète) ; testé par `recommendations.test.ts`.
- `Finding.excerpt` : extrait du contenu, affiché à l'écran uniquement.
- `DocumentFacts.unavailable` et `PageFacts.failures`/`skipped` consignent ce qui n'a pas pu être lu ou ce qui
  est hors limites. Ne jamais utiliser une valeur par défaut (tableau vide, `false`) pour une donnée inconnue.
- `Report.summary.score` vaut `null` si le contenu est inaccessible ou si moins des 2/3 des contrôles
  applicables sont vérifiés. Sans score, l'interface n'affiche pas de pénalités.
- `Report.limits` liste la portée de l'outil, les parties non analysées et les erreurs rencontrées.

## Écrire un contrôle

1. Les contrôles sont regroupés **par catégorie** : `src/lib/analysis/checks/<catégorie>.ts` + test.
   Le registre `checks/registry.ts` les agrège ; la page d'accueil et le rapport s'en servent automatiquement.
2. Déclarer **`requires`** (`'opened'`, une opération de document comme `'metadata'`, ou `'text'`,
   `'annotations'`, `'content'`). Si une donnée manque, le runner produit « non vérifié » sans exécuter le
   contrôle. Les couvertures partielles (pages en échec ou hors limites) sont gérées dans le contrôle
   (`coverageNote`, `failedPagesFinding`).
3. `run(facts)` est une **fonction pure et synchrone** — pas d'I/O, pas de pdf.js. Tableau vide = non applicable.
4. `id` stable `<catégorie>.<kebab-case>` (présent dans les exports JSON) ; `label` court (page d'accueil).
5. Textes en français, factuels, avec une action concrète. Ne jamais promettre ce que le contrôle ne vérifie
   pas ; une détection fondée sur les octets bruts porte `heuristic: true`.
6. Seuils dans `constants.ts`. `weight` (0,5 à 3) : avertissement −5 × poids, critique −15 × poids, plafond 49.
7. Tests : cas positif, négatif, limite et « non vérifié » via `makeFacts()` ; cas réels dans
   `analyze.integration.test.ts` avec les fabriques de `src/test/pdf-fixtures.ts`.

## Pièges pdf.js connus

- `getDocument({ data })` **détache** le tampon : `analyzeBytes` travaille sur une copie sauf
  `transferOwnership`.
- Le worker est publié sous le nom `public/pdfjs/pdf.worker.min.js` (extension `.js` : type JavaScript garanti
  chez tous les hébergeurs statiques, condition d'un worker de module).
- Options obligatoires (`pdfjs/load-document.ts`) : `workerSrc`, `cMapUrl` + `cMapPacked`, `iccUrl`, `wasmUrl`,
  `useSystemFonts: true`, `disableFontFace: true`, `fontExtraProperties: true`. **Pas de `standardFontDataUrl`** :
  sinon les 14 polices standard sont substituées et `missingFile` devient faux.
- **Libérer les ressources** : `loadingTask.destroy()` sur tous les chemins (succès, échec, annulation, mot de
  passe refusé), `page.cleanup()` après chaque page. `openDocumentCount()` est vérifié à 0 après chaque test.
- Chaque appel pdf.js est isolé et borné (`withTimeout`) ; un dépassement interrompt l'analyse des pages
  suivantes (le worker est occupé) et apparaît dans les limites.
- `getAttachments()` ne contient plus le contenu : `getAttachmentContent(id)` à la demande.
- XMP : `dc:title` arrive en chaîne, `dc:creator` en tableau, `dc:language` concaténé (« fr-FRen ») : relire le
  XML brut (`collect/xmp.ts`).
- Un `startxref` faux est reconstruit par pdf.js avec une table classique, pas avec des flux de références.
- `isEvalSupported` n'existe plus en v6. Les API renvoient `Map`, `Set`, tableau ou objet : normaliser
  (`entriesOf`).

## Rapport PDF (`src/lib/export/pdf-report/`)

- Chargé à la demande (`import()` au clic) : pdf-lib + fontkit pèsent ~0,5 Mo compressés.
- **Ne pas utiliser `subset: true`** de pdf-lib : le sous-ensemble fontkit produit des glyphes manquants. Les
  polices sont réduites au build (HarfBuzz, `subset-font`) et incorporées telles quelles.
- Tout texte passe par `PdfWriter.clean()` (NFC, caractères absents de la police → « ? ») puis `paragraph()` ou
  `drawLine()` : chaque texte est rattaché à un élément de structure ; les décors passent par `box()`, `rule()`,
  `decorText()` (artefacts). Vérifier le rendu avec `pdftoppm` en cas de changement de mise en page.

## Référencement

Stratégie, maillage, données structurées et checklist Search Console : `docs/SEO.md`.

- Chaque page exporte `metadata = pageMetadata({ title, description, path })` : titre affiché ≤ 60 caractères,
  description de 70 à 160 caractères (testé), un seul `h1`, aucun niveau de titre sauté (testé en E2E).
- Guides : registre `src/content/guides.ts` (`seoTitle` si le titre dépasse 60 caractères, `group`, `related`
  choisis à la main, `published`/`updated`) ; page avec `metadata = guideMetadata(guide)`. Plan du site, index,
  accueil, pied de page et « Guides liés » suivent. Citer les contrôles via `CheckName`/`CheckList` et
  associer les contrôles concernés dans `GUIDE_FOR_CHECK` (lien « Guide : … » du rapport). Ne rien affirmer
  d'invérifiable.
- `updated` (et `HOME_UPDATED`, `ANALYZER_PAGE.updated`) = date de la dernière modification **de fond** :
  reprise telle quelle dans `lastmod` du plan du site.
- Données structurées : jamais de note, d'avis ni de statistique d'usage (inexistants). Logo de l'organisation :
  `src/app/apple-icon.png` (`node scripts/render-apple-icon.mjs`).
- `robots.txt` ne bloque rien : `/rapport` est exclu par `noindex`. Les charges utiles RSC (`*.txt`) reçoivent
  `X-Robots-Tag: noindex` via `public/_headers`.
- Images du contenu : import statique (URL versionnée, dimensions), `width`/`height` déclarés, chargement
  différé, `alt` descriptif (testé en E2E) ; plusieurs largeurs WebP + `srcset` quand l'image est large
  (`next/image` n'en produit pas en export statique) ; aucune capture de document réel.
- `NEXT_PUBLIC_SITE_URL` doit être défini au build de production (URL canoniques, plan du site, Open Graph).
  Validée par `src/config/site-url.ts` depuis `next.config.ts` : **obligatoire sur Cloudflare Pages**
  (`CF_PAGES`), le build échoue sinon ; localhost par défaut ailleurs.
- Facultatifs : `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` (jetons de validation, balises meta
  émises par `src/config/site-verification.ts` ; valeur mal formée = échec du build).

## Déploiement

- Cible : Cloudflare Pages, offre gratuite, guide pas à pas dans `docs/DEPLOIEMENT-CLOUDFLARE.md`. Production :
  <https://pdfcheck.pages.dev>, redéployée à chaque push sur `main`.
- Commande de build `pnpm build`, dossier `out`. Versions : Node `.nvmrc` (22.23.5), pnpm `packageManager`.
- Les en-têtes (CSP, cache, type de `/opengraph-image`) viennent de `public/_headers`, appliqué par Pages
  et par `scripts/serve-out.mjs`. Vérification locale possible avec `npx wrangler@4.164.0 pages dev out`.
- `e2e/deployment.spec.ts` vérifie le worker PDF.js, les ressources à la demande, les en-têtes et les routes.

## Monétisation (préparée, non activée)

Offres, architecture (Supabase, Stripe), schéma et étapes d'activation : `docs/MONETISATION.md`. Rien n'est
branché : aucun compte, aucun paiement, aucune clé.

- L'analyse locale reste gratuite, complète et sans compte ; l'offre Pro ajoute des fonctions, elle n'en retire
  aucune à la version gratuite.
- **Aucune page de tarifs, aucun prix, aucun bouton « Passer à Pro » ni liste d'attente** tant que le paiement
  réel n'est pas ouvert (règle 7).
- `src/lib/cloud/` est la seule frontière vers un service en ligne ; l'interface ne l'importe que pour ses types
  et la chargera à la demande (`import()`). Les règles 1, 2, 4 et 6 restent en vigueur jusqu'à leur révision
  documentée (`docs/MONETISATION.md` § 15).
- Ce qu'un compte enregistrera : `toAnalysisRecord()` (`src/lib/cloud/analysis-record.ts`), liste blanche dont
  la forme est figée par ses tests ; toute clé ajoutée à `FORBIDDEN_RECORD_KEYS` l'est aussi dans
  `private.json_has_content_keys` (testé).
- Aucun PDF envoyé sans consentement explicite pour ce fichier précis, vérifié en base ; conservation des
  fichiers désactivée (`library_files` absent de toutes les offres).
- Schéma : `supabase/migrations/`, exécuté à chaque `pnpm test` sur PGlite ; droits payants vérifiés en base
  (RLS, `private.has_feature`) ; règles d'écriture d'une migration dans `supabase/README.md`.

## Tests de bout en bout (`e2e/`)

- Importer `test` et `expect` depuis `e2e/helpers.ts` : chaque test échoue sur une erreur JavaScript ou un
  `console.error` ; tolérer explicitement une erreur attendue avec `consoleGuard.allow(/motif/)`.
- Naviguer avec `openPage(page, chemin)` : attend l'hydratation (`html[data-hydrated]`, posé par
  `HydrationMarker`). Avant, les boutons sont visibles mais inactifs.
- Démarrer `page.waitForEvent('filechooser')` avant l'action qui ouvre le sélecteur (interception asynchrone).
- Glisser-déposer : `dropFiles(dropZone(page), fichiers)` ; gros fichiers : `buildSizedPdf(octets)`.
- Projets : `desktop`, `mobile` (Pixel 7), `tablet` (iPad, rendu Chromium). `responsive.spec.ts` fixe ses
  largeurs (320 → 1920 px) et ne tourne que sur `desktop`.
- Budgets de `performance.spec.ts` : aucune tâche longue ≥ 300 ms pendant une analyse de 20 Mo ou la
  génération du rapport PDF ; PDF.js et pdf-lib absents du chargement initial. Toute boucle longue côté
  navigateur doit rendre la main (`createTicker`, `src/lib/export/pdf-report/writer.ts`).
- `e2e/capture.spec.ts` (capture du rapport d'exemple publiée sur la page d'analyse) est ignoré sauf avec
  `CAPTURE_SCREENSHOTS=1` ; le relancer quand l'apparence du rapport change.
- Rapport d'audit QA et tests manuels restants : `docs/AUDIT-QA.md`.

## Conventions de code

- TypeScript `strict` + `noUncheckedIndexedAccess`. Pas de `any` (utiliser `unknown` + garde de type),
  pas de `@ts-ignore` (au pire `@ts-expect-error` avec justification).
- Fichiers en `kebab-case.ts` ; composants React en `PascalCase.tsx`, un composant principal par fichier.
- Exports nommés uniquement (sauf fichiers spéciaux de Next). Alias d'import `@/` → `src/`.
- `'use client'` le plus bas possible dans l'arbre. Règles React Compiler : pas d'accès aux refs pendant le rendu.
- Code et identifiants en anglais ; textes visibles en français. Commentaires : le _pourquoi_, pas le _quoi_.
- Pas de `console.log` commité (ESLint) ; `console.warn/error` uniquement pour l'inattendu.

## UI et design system

- Thème clair uniquement : fonds blanc et `ink-25/50`, textes bleu nuit `ink-*`, accent violet `accent-*`,
  sévérités `critical/warning/info/pass-*` ; « non vérifié » en tons `ink` neutres. **La palette Tailwind par
  défaut est désactivée** : seules les couleurs de `@theme` existent.
- Typographie : Inter (texte), Plus Jakarta Sans (`font-display`). Cartes `rounded-xl`, boutons `rounded-lg`.
- Animations discrètes uniquement, neutralisées par `prefers-reduced-motion`.
- Mobile d'abord ; aucun défilement horizontal (testé en E2E). Tableaux de contenu : `ResponsiveTable`
  (`src/components/ui/`), empilé ligne par ligne sous 640 px plutôt qu'une zone à défilement horizontal. Accessibilité : éléments natifs, focus visible,
  contraste AA, sévérité jamais portée par la couleur seule, audit axe WCAG 2.1 AA en E2E.

## Git

- Branches `feat/…`, `fix/…`, `chore/…` ; commits au format Conventional Commits.
- Ne jamais commiter `public/pdfjs/`, `public/fonts/`, `out/`, `.next/`, ni de PDF contenant des données réelles
  (fixtures : générées, documentées dans `e2e/fixtures/README.md`).
