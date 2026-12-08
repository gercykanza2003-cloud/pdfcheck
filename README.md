# PDFCheck

Diagnostic technique de documents PDF, réalisé **entièrement dans le navigateur** : le fichier n'est jamais
envoyé à un serveur. PDFCheck contrôle le format, la lisibilité, le texte, les liens, les métadonnées, la
sécurité et des indices d'accessibilité, puis produit un rapport (à l'écran et en PDF téléchargeable).

- Next.js 16 (App Router) en **export statique**, React 19, TypeScript, Tailwind CSS 4
- Analyse : PDF.js (`pdfjs-dist`, build legacy), auto-hébergé ; rapport PDF : pdf-lib
- Aucun backend, aucune API payante, aucun service tiers

## Démarrer

Prérequis : Node.js 22.13 ou plus récent (version de référence dans `.nvmrc`) et pnpm 10
(`corepack enable` active la version déclarée dans `package.json`).

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

## Commandes

| Commande        | Rôle                                                                      |
| --------------- | ------------------------------------------------------------------------- |
| `pnpm build`    | export statique dans `out/` (génère d'abord les assets PDF.js et polices) |
| `pnpm start`    | sert `out/` avec les en-têtes de production (CSP)                         |
| `pnpm check`    | lint, TypeScript, tests unitaires et d'intégration, build                 |
| `pnpm test:e2e` | tests de bout en bout Playwright (après `pnpm build`)                     |

## Déploiement

Le site est un ensemble de fichiers statiques, hébergeable gratuitement sur Cloudflare Pages :
voir **[docs/DEPLOIEMENT-CLOUDFLARE.md](docs/DEPLOIEMENT-CLOUDFLARE.md)**.

Variable de build obligatoire en production : `NEXT_PUBLIC_SITE_URL` (adresse publique du site, par exemple
`https://pdfcheck.pages.dev`). Sur Cloudflare Pages, le build échoue volontairement si elle manque.
Facultatives : `GOOGLE_SITE_VERIFICATION` et `BING_SITE_VERIFICATION` (validation de Google Search Console et
de Bing Webmaster Tools par balise meta, voir [docs/SEO.md](docs/SEO.md)).

## Documentation

- [CLAUDE.md](CLAUDE.md) : règles techniques du projet
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) : architecture, moteur d'analyse, choix techniques
- [docs/SEO.md](docs/SEO.md) : référencement, maillage interne, checklist Google Search Console
- [docs/MONETISATION.md](docs/MONETISATION.md) : offre Pro par abonnement (préparée, non activée) : architecture
  Supabase et Stripe, schéma de base de données, étapes d'activation

Composants tiers : PDF.js (Mozilla, licence Apache 2.0), polices Inter et Plus Jakarta Sans (SIL OFL 1.1).
