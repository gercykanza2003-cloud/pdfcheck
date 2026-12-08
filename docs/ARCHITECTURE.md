# PDFCheck — Architecture & plan de développement

> Document de référence, tenu à jour. Toute évolution structurante (nouveau dossier racine, nouvelle dépendance
> runtime, changement d'hébergement) doit être reflétée ici **et** dans `CLAUDE.md`.

---

## 1. Environnement

| Élément            | Valeur                     | Conséquence                                           |
| ------------------ | -------------------------- | ----------------------------------------------------- |
| Node.js            | ≥ 22.13                    | Exigé par pdfjs-dist 6 (CI et postes locaux)          |
| Gestionnaire       | pnpm 10                    | Lockfile strict, versions exactes dans `package.json` |
| Navigateur de test | Chromium (Playwright 1.63) | E2E sous la CSP de production                         |

Versions retenues : Next 16.4, React 19.3, pdfjs-dist 6.5.438 (build legacy), Tailwind 4.3, lucide-react 1.85,
TypeScript 6.0 (la 7 n'est pas encore compatible avec typescript-eslint ni avec l'intégration TS de Next).

---

## 2. Décisions d'architecture

### 2.1 Application 100 % statique

`next.config.ts` → `output: 'export'`. Aucun code serveur n'existe : c'est la garantie technique que les fichiers
ne peuvent pas être reçus. Routes : `/` (accueil + zone d'analyse), `/analyser-un-pdf-en-ligne` (page d'analyse
dédiée), `/rapport` (rapport en mémoire, état vide après rechargement), `/guides` et six guides
(`/guides/<slug>`, registre `src/content/guides.ts`), `/mentions-legales`, `/confidentialite`, `/conditions`,
`sitemap.xml`, `robots.txt`, `opengraph-image` (PNG généré au build), `apple-icon.png`, 404.

### 2.2 Hébergement gratuit

| Option               | Usage commercial en gratuit                                   | Verdict        |
| -------------------- | ------------------------------------------------------------- | -------------- |
| **Cloudflare Pages** | Oui, bande passante illimitée, en-têtes via `public/_headers` | **Recommandé** |
| Netlify (Free)       | Oui, `_headers` supporté                                      | Alternative    |
| Vercel (Hobby)       | **Non** : usage commercial interdit                           | À éviter       |
| GitHub Pages         | Pas d'en-têtes HTTP personnalisés (pas de CSP réelle)         | Déconseillé    |

Variable de build : `NEXT_PUBLIC_SITE_URL` (URL canonique, sitemap, Open Graph), validée par
`src/config/site-url.ts` et **obligatoire sur Cloudflare Pages** (le build échoue sinon). `next.config.ts`
régénère les assets pdf.js et polices s'ils manquent : le build est complet même lancé par `next build`.
Vérifié depuis un clone vierge et avec l'émulateur `wrangler pages dev` ; guide :
`docs/DEPLOIEMENT-CLOUDFLARE.md`.

### 2.3 Confidentialité vérifiable

- **CSP stricte** (`public/_headers`) : `connect-src 'self'`, `worker-src 'self'`, `object-src 'none'`,
  `frame-ancestors 'none'`, `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'`.
- `scripts/serve-out.mjs` applique ces en-têtes en local et en E2E : les tests vérifient qu'aucune requête ne
  part vers un tiers, qu'aucune n'envoie de données et qu'aucune violation CSP ne survient.
- pdf.js n'exécute jamais le JavaScript des PDF (QuickJS n'est pas copié). Rien n'est stocké (vérifié en E2E :
  localStorage, sessionStorage, IndexedDB et Cache API vides après une analyse).
- **Exports expurgés** : le rapport PDF et l'export JSON passent par `sanitizeReportForExport` (aucun extrait du
  contenu du document ; l'extrait n'est affiché qu'à l'écran).
- **Journaux sans contenu** : seuls un identifiant de contrôle et un type d'erreur sont journalisés ; pdf.js est en
  `verbosity: 0`. Testé avec des espions sur la console (`privacy.integration.test.ts`) et en E2E.
- Erreurs d'interface : `src/app/error.tsx` et `global-error.tsx`, sans détail technique affiché ni journalisé.

### 2.4 Offre Pro (préparée, non activée)

Abonnement mensuel envisagé (Pro à 14,90 €/mois, offre supérieure ensuite) : offres, architecture, schéma de
base de données et étapes d'activation dans `docs/MONETISATION.md`. Rien n'est branché : aucun compte, aucun
paiement, aucune clé ; le site publié est inchangé.

- L'analyse reste locale, gratuite et sans compte. Les fonctions Pro de calcul (lot, comparaison de versions,
  rapports personnalisés) s'exécutent dans le navigateur ; le compte (Supabase : Auth, Postgres avec RLS, Edge
  Functions) n'enregistre qu'un résumé technique construit par liste blanche
  (`src/lib/cloud/analysis-record.ts`). Paiements récurrents : Stripe Checkout et portail client, pages
  hébergées par Stripe (aucun script Stripe sur le site).
- Aucun PDF ne quitte le navigateur sans consentement explicite pour ce fichier précis, vérifié en base ; la
  conservation des fichiers est désactivée au lancement.
- `src/lib/cloud/` est la seule frontière autorisée vers le réseau, le stockage du navigateur et les SDK de
  comptes ou de paiement (règles ESLint) ; l'interface la chargera à la demande.
- Schéma proposé : `supabase/migrations/` (non appliqué), exécuté et testé à chaque `pnpm test` sur PGlite
  (`supabase/tests/`, voir `supabase/README.md`).

---

## 3. Moteur d'analyse

### 3.1 Principes

1. **Absent ≠ inconnu.** Une donnée qu'une opération PDF.js n'a pas pu lire est consignée comme indisponible
   (`DocumentFacts.unavailable`, `PageFacts.failures`) ; une page hors des limites d'analyse est consignée comme
   non analysée (`PageFacts.skipped`). Aucun contrôle ne conclut sur une donnée inconnue.
2. **Statut par contrôle** (`checkStatus()`) : réussi, avertissement, problème détecté, non vérifié (toujours
   accompagné de sa raison et d'une recommandation) ou non applicable. L'affichage les classe en **trois
   catégories** (`resultGroup()`) : problèmes détectés, avertissements et informations (réussis et non vérifiés).
3. **Un document protégé ou illisible produit un rapport partiel**, jamais une conclusion inventée : seuls le
   format et la structure lisibles sont vérifiés, le reste est « non vérifié », le score n'est pas calculé.
4. **Un PDF numérisé n'est pas un PDF invalide** : il est lisible, ses pages sont des images. Une page sans
   texte n'est pas une anomalie ; seul un document entièrement constitué d'images est un point d'attention.
5. **Aucune attestation de conformité** (WCAG, RGAA, PDF/UA, PDF/A) : rappelée dans chaque rapport.
6. **Ressources libérées** après chaque analyse, sur tous les chemins (vérifié par les tests).

### 3.2 Pipeline

```
File ──► validation          input/validate-file.ts : taille ≤ 20 Mo, type réel d'après les octets
     │                       (PNG, Word, HTML… renommés en .pdf sont refusés en nommant leur format)
     ├─► lecture locale      input/read-file.ts (par blocs, progression) + SHA-256
     ├─► scan des octets     collect/raw/scan-bytes.ts : en-tête, %%EOF, startxref, marqueurs sensibles,
     │                       noms obfusqués, paramètres de chiffrement (asynchrone, par tranches)
     └─► PDF.js              pdfjs/load-document.ts → opened | password-required | unreadable
            document         collect/document-facts.ts : métadonnées, XMP (collect/xmp.ts), langue,
                             permissions, balisage, signets, pièces jointes, JavaScript, formulaires
            pages            collect/page-facts.ts : texte (collect/text.ts), liens (collect/annotations.ts),
                             structure balisée, actions, opérateurs (collect/operators.ts)
                 ▼
             PdfFacts (sérialisable, sans référence à PDF.js)
                 ▼
         contrôles           checks/*.ts : fonctions pures ; `requires` → « non vérifié » automatique
                 ▼
         rapport             report/ : constats, pénalités, score (ou null), couverture, limites
```

- **Limites de pages** : texte, liens et structure sur 500 pages ; polices, images et dessins sur 200 pages.
  Au-delà, les pages sont listées dans les limites du rapport.
- **Délais** : ouverture 30 s (suspendu pendant la saisie du mot de passe), opérations de page 20 s. Un
  dépassement interrompt l'analyse des pages suivantes, consigné dans les limites.
- **Mot de passe** : demandé via `requestPassword` ; `null` = continuer sans (rapport partiel).
- **Annulation** : `AbortSignal` propagé jusqu'à PDF.js ; la tâche est détruite.

### 3.3 Les 12 contrôles fondamentaux

| #   | Contrôle                     | Identifiant                          | Source                                      |
| --- | ---------------------------- | ------------------------------------ | ------------------------------------------- |
| 1   | Format PDF (type réel)       | `structure.format`                   | octets (signature `%PDF-`), extension       |
| 2   | Lisibilité du document       | `structure.readability`              | ouverture PDF.js, lecture de chaque page    |
| 3   | Nombre total de pages        | `pages.count`                        | arborescence des pages (PDF.js)             |
| 4   | Extraction du texte          | `content.text-extraction`            | `getTextContent`, encodage Unicode          |
| 5   | Pages sans texte extractible | `content.pages-without-text`         | texte + contenu graphique (nature)          |
| 6   | Présence des métadonnées     | `metadata.presence`                  | dictionnaire d'informations, XMP            |
| 7   | Présence du titre            | `metadata.title`                     | Info /Title, XMP dc:title                   |
| 8   | Présence de l'auteur         | `metadata.author`                    | Info /Author, XMP dc:creator                |
| 9   | Déclaration de langue        | `accessibility.language`             | /Lang, XMP dc:language, structure balisée   |
| 10  | Détection des liens          | `content.links`                      | annotations Link, URL écrites dans le texte |
| 11  | Protection par mot de passe  | `security.password-protection`       | ouverture PDF.js, chiffrement               |
| 12  | Limites de l'analyse         | `Report.limits` (`report/limits.ts`) | faits collectés                             |

S'y ajoutent 32 contrôles complémentaires : intégrité (startxref, %%EOF, révisions), sécurité (algorithme de
chiffrement, restrictions, JavaScript, `/Launch`, pièces jointes, obfuscation…), accessibilité (balisage,
signets, textes alternatifs), pages, polices, images, formulaires et optimisation.

### 3.4 Score

100 − Σ pénalités (seul le constat le plus grave de chaque contrôle compte) : avertissement −5 × poids, critique
−15 × poids, information, conforme et non vérifié 0 ; un critique plafonne à 49. Notes A ≥ 90, B ≥ 75,
C ≥ 60, D ≥ 40. **Pas de score** si le contenu est inaccessible ou si moins des 2/3 des contrôles applicables
sont vérifiés. Le rapport publie la **grille de calcul** (chaque contrôle exécuté, son poids, son statut, les
points retirés, le total et le plafond éventuel) et rappelle que ce score est un indicateur interne, ni un score
officiel de conformité, ni une mesure de l'accessibilité (`src/lib/i18n/report-text.ts`, partagé écran/PDF).

### 3.5 Modèle de données (extrait)

```ts
type Severity = 'critical' | 'warning' | 'unverified' | 'info' | 'pass';
type DocumentAccess = 'opened' | 'password-required' | 'unreadable';

interface Check {
  id: string;
  category: CategoryId;
  label: string;
  weight: number;
  requires: Requirement[]; // 'opened' | 'metadata' | … | 'text' | 'annotations' | 'content'
  run(facts: PdfFacts): FindingDraft[];
}

type CheckStatus = 'passed' | 'warning' | 'problem' | 'unverified' | 'not-applicable';

interface CheckResult {
  id: string;
  label: string;
  category: CategoryId;
  weight: number;
  status: CheckStatus;
  penalty: number;
  findings: Finding[]; // excerpt? : extrait du contenu, affiché à l'écran, retiré des exports
}

interface Report {
  schemaVersion: 3;
  engineVersion: string;
  generatedAt: string;
  file: FileFacts;
  access: DocumentAccess;
  summary: {
    score: number | null;
    grade: Grade | null;
    checks: Record<CheckStatus, number>;
    executed: number; // contrôles exécutés = total − non applicables
    penaltyTotal: number;
    capped: boolean; // plafond de 49 appliqué
    findings: Record<Severity, number>;
  };
  checks: CheckResult[];
  categories: CategoryResult[];
  limits: AnalysisLimit[]; // kind : 'scope' | 'coverage' | 'error'
  facts: PdfFacts;
}
```

### 3.6 Rapport PDF téléchargeable

`src/lib/export/pdf-report/` (chargé à la demande au clic sur « Télécharger mon rapport ») :

- **pdf-lib + @pdf-lib/fontkit**, police **Inter incorporée**. Le sous-ensemble calculé par fontkit affiche des
  glyphes manquants : les polices sont donc réduites **au build** avec HarfBuzz (`subset-font`, dans
  `scripts/copy-assets.mjs` → `public/fonts/`, ~64 Ko par graisse) et incorporées telles quelles
  (`subset: false`). Caractères absents de la police → « ? ».
- **PDF balisé** : arbre de structure (Document, H1–H3, P, Table/TR/TH/TD), contenu marqué (MCID), décors et
  pieds de page en artefacts, signets, titre affiché à l'ouverture, langue `fr-FR`, métadonnées.
- Contenu : date, document (nom, taille, pages, version, SHA-256), synthèse et compteurs, problèmes détectés,
  avertissements, informations (non vérifiés regroupés par raison), grille des contrôles effectués, limites
  du diagnostic, « À propos ». Rapport expurgé : aucun extrait du document.
- Testé : génération sur des diagnostics réels, relecture par PDF.js (texte, structure, signets) et **auto-analyse
  par le moteur de PDFCheck** (aucun problème détecté, balisage, langue, titre, polices incorporées).

### 3.7 Référencement

Détail, intentions de recherche visées et checklist Google Search Console : [SEO.md](SEO.md).

- `pageMetadata()` (`src/config/metadata.ts`) : titre (sans suffixe au-delà de 60 caractères), description
  ≤ 160 caractères, URL canonique, Open Graph et carte Twitter avec l'image générée par
  `src/app/opengraph-image.tsx`. `guideMetadata()` l'applique aux guides (titre `seoTitle`, dates d'article).
- Registre `src/content/guides.ts` : six guides en deux groupes, guides liés choisis à la main (`related`),
  dates de publication et de mise à jour ; `GUIDE_FOR_CHECK` relie les constats du rapport aux guides.
- Données structurées (`<JsonLd>`) : Organization (avec logo), WebSite, WebApplication et FAQPage (accueil),
  WebPage avec image (page d'analyse), CollectionPage, TechArticle et BreadcrumbList. Aucune note ni avis.
- Plan du site généré depuis le registre (dates de modification réelles, image de la page d'analyse) ;
  `robots.txt` n'exclut rien (`/rapport` porte `noindex`) ; `X-Robots-Tag: noindex` sur les fichiers RSC
  `*.txt` (`public/_headers`).
- Balises de validation Search Console et Bing facultatives (`src/config/site-verification.ts`).
- Les guides citent les contrôles par identifiant (`CheckName`, `CheckList`) : le build échoue si un contrôle cité
  disparaît, les guides restent exacts.

---

## 4. Arborescence

```
pdfcheck/
├── README.md · CLAUDE.md · docs/ (ARCHITECTURE.md, DEPLOIEMENT-CLOUDFLARE.md, AUDIT-QA.md, SEO.md,
│                                    MONETISATION.md)
├── .github/workflows/ci.yml          lint · typecheck · tests · build · E2E
├── public/_headers                   CSP + en-têtes de sécurité
├── public/pdfjs/                     GÉNÉRÉ (worker legacy, cmaps, iccs, wasm) — gitignoré
├── public/fonts/                     GÉNÉRÉ (Inter réduite pour le rapport PDF) — gitignoré
├── scripts/ (copy-assets.mjs, serve-out.mjs, render-apple-icon.mjs)
├── e2e/ (upload, files, analyze, performance, privacy, accessibility, responsive, seo, deployment
│         .spec.ts ; capture.spec.ts à la demande ; helpers.ts ; fixtures/ chiffrées + README)
├── supabase/ (README ; migrations/ : schéma proposé, non appliqué ; tests/ : doublure, PGlite, tests)
└── src/
    ├── app/ (accueil, analyser-un-pdf-en-ligne/, guides/, rapport/, pages légales, error, global-error,
    │         opengraph-image, apple-icon.png, robots, sitemap)
    ├── assets/ (exemple-rapport-pdfcheck-1200/800.webp : capture d'un rapport de démonstration)
    ├── components/ (ui/, layout/, seo/JsonLd, category-icons.ts, severity.tsx, check-status.tsx)
    ├── content/ (guides.ts, faq.ts)
    ├── features/ (analyzer/, report/ : ReportView, SummaryPanel, ResultsSection, CheckCard, ScoreGrid,
    │              LimitsSection, ReportActions, DocumentDetails)
    ├── state/ (AnalysisSession.tsx, analysis-reducer.ts)
    ├── config/ (site.ts, site-url.ts, site-verification.ts, metadata.ts)
    ├── lib/
    │   ├── analysis/
    │   │   ├── index.ts · types.ts · constants.ts · catalog.ts · errors.ts · pdf-date.ts · page-formats.ts
    │   │   ├── input/ (detect-type, validate-file, read-file)
    │   │   ├── pdfjs/ (load-document, resources, timeout)
    │   │   ├── collect/ (collect-facts, document-facts, page-facts, text, annotations, operators, xmp,
    │   │   │             shared, raw/scan-bytes)
    │   │   ├── checks/ (un fichier par catégorie + tests, requirements, helpers, registry)
    │   │   ├── report/ (scoring, grouping, limits, build-report + tests)
    │   │   └── analyze.integration.test.ts · privacy.integration.test.ts
    │   ├── export/ (report-export.ts, pdf-report/ : writer, content, theme, index + tests)
│   ├── cloud/ (analysis-record.ts + test : résumé enregistrable de l'offre Pro, non utilisé)
    │   ├── i18n/ (fr.ts, report-text.ts) · utils/ (cn, format)
    └── test/ (factories, pdf-fixtures, node-engine, pdf-inspect)
```

---

## 5. Dépendances

| Paquet                                                         | Rôle                                                 |
| -------------------------------------------------------------- | ---------------------------------------------------- |
| `next`, `react`, `react-dom`                                   | framework                                            |
| `pdfjs-dist` (exact, build legacy)                             | parsing PDF dans le navigateur                       |
| `pdf-lib`, `@pdf-lib/fontkit`                                  | rapport PDF (chargés à la demande)                   |
| `lucide-react`                                                 | icônes                                               |
| `clsx` + `tailwind-merge`                                      | composition de classes via `cn()`                    |
| _dév._ `typescript@6.0`, `tailwindcss`, `eslint@9`, `prettier` | outillage                                            |
| _dév._ `@fontsource-variable/*`                                | polices auto-hébergées                               |
| _dév._ `@expo-google-fonts/inter`, `subset-font`               | police du rapport PDF, réduite au build              |
| _dév._ `vitest`                                                | tests unitaires et intégration PDF.js                |
| _dév._ `@playwright/test`, `@axe-core/playwright`              | E2E et audit d'accessibilité                         |
| _dév._ `@electric-sql/pglite`                                  | tests du schéma Supabase (PostgreSQL en WebAssembly) |

---

## 6. Avancement

| Phase             | Contenu                                                                                             | État     |
| ----------------- | --------------------------------------------------------------------------------------------------- | -------- |
| 0 — Socle         | configuration, assets pdf.js, CSP, serveur de test, CI                                              | ✅       |
| 1 — Interface     | accueil, zone d'upload, rapport, pages légales, responsive, accessibilité                           | ✅       |
| 2 — Moteur v2     | 12 contrôles fondamentaux + 32 complémentaires, non vérifié, limites, 20 Mo, type réel              | ✅       |
| 3 — Résultats     | statuts par contrôle, grille du score, rapport PDF balisé, relance, guides, SEO                     | ✅       |
| 4 — Mise en ligne | renseigner `src/config/site.ts`, `NEXT_PUBLIC_SITE_URL`, Cloudflare Pages, en-têtes                 | à faire  |
| 5 — Offre Pro     | schéma testé, résumé en liste blanche, garde-fous ESLint ; activation : `docs/MONETISATION.md` § 14 | préparée |

### Backlog

- Favicon multi-formats et icônes d'application ; PWA hors ligne.
- Profils d'analyse (impression, web, archivage, accessibilité) ; vignettes de pages annotées.
- Analyse par lot, comparaison de versions, rapports personnalisés : prévus dans l'offre Pro
  (`docs/MONETISATION.md`).
- Version anglaise (textes des contrôles à extraire) ; mode sombre.
