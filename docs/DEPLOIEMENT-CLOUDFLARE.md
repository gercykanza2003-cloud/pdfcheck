# Déployer PDFCheck sur Cloudflare Pages (offre gratuite)

PDFCheck est un **export statique** Next.js (`output: 'export'`) : le build produit un dossier `out/` de
fichiers HTML, JavaScript et ressources. Aucun serveur Node.js, aucune fonction, aucun backend n'est
nécessaire en production : Cloudflare Pages sert simplement ces fichiers.

## Ce qui a été vérifié

Avant la mise en ligne, depuis l'environnement de développement :

| Vérification                                                                                      | Résultat |
| ------------------------------------------------------------------------------------------------- | -------- |
| Build depuis un clone ne contenant que les fichiers versionnés (`pnpm install --frozen-lockfile`) | ✅       |
| Build lancé par `pnpm build` **et** par `npx next build` (sans les scripts pnpm)                  | ✅       |
| Build « type Cloudflare » (`CF_PAGES=1`) sans `NEXT_PUBLIC_SITE_URL` : échec explicite voulu      | ✅       |
| 17 routes statiques, 285 fichiers (8,9 Mo), plus gros fichier 1,3 Mo (worker PDF.js)              | ✅       |
| Émulateur officiel `wrangler pages dev` (4.164.0) : URL sans `.html`, 404, en-têtes, types MIME   | ✅       |
| Suite E2E complète exécutée contre cet émulateur : 69 tests réussis (1 ignoré par conception)     | ✅       |

En production sur <https://pdfcheck.pages.dev>, le 8 décembre 2026 (premier déploiement par l'intégration Git
de Cloudflare Pages) :

| Vérification                                                                                                         | Résultat |
| -------------------------------------------------------------------------------------------------------------------- | -------- |
| Toutes les routes du plan du site, `/rapport`, `robots.txt` et `/opengraph-image` (`image/png`) : statut 200         | ✅       |
| Page inexistante : statut 404 ; worker PDF.js servi en `application/javascript`                                      | ✅       |
| En-têtes de sécurité (CSP `connect-src 'self'`, `nosniff`, `DENY`, etc.) identiques à `public/_headers`              | ✅       |
| `robots.txt`, plan du site (12 URL), URL canoniques et Open Graph en `https://pdfcheck.pages.dev`                    | ✅       |
| Suite E2E complète contre la production (`E2E_BASE_URL`) : 242 tests réussis, 37 ignorés par conception, aucun échec | ✅       |

Restent non vérifiables depuis l'environnement de développement : les libellés exacts du tableau de bord
Cloudflare (ceux de l'étape 2 viennent de captures d'écran du 8 décembre 2026) et les versions de Node.js et
de pnpm installées par défaut dans l'image de build (le projet les fixe avec `NODE_VERSION` et
`PNPM_VERSION`).

## Prérequis

- Un compte GitHub et un compte Cloudflare (offres gratuites).
- Le code du projet dans un dépôt GitHub (public ou privé).

## Étape 1 — Publier le code sur GitHub

1. Sur GitHub : **New repository**, nom `pdfcheck` (par exemple), visibilité au choix, **sans** README ni
   `.gitignore` (le projet les contient déjà).
2. Dans le dossier du projet :

   ```bash
   git init -b main
   git add .
   git status        # public/pdfjs, public/fonts, out, .next et node_modules ne doivent PAS apparaître
   git commit -m "chore: version initiale de PDFCheck"
   git remote add origin https://github.com/<votre-compte>/pdfcheck.git
   git push -u origin main
   ```

   Les dossiers `public/pdfjs/` et `public/fonts/` sont **générés au build** : ils ne doivent jamais être
   commités (`.gitignore` s'en charge).

## Étape 2 — Créer le projet Pages relié au dépôt

1. Ouvrez <https://dash.cloudflare.com> puis **Workers & Pages** dans le menu.
2. **Create** (ou _Create application_), puis l'onglet **Pages** : **Connect to Git** / _Import an existing Git
   repository_. Le tableau de bord met en avant les **Workers** : un écran _Set up your application_ avec un
   champ _Deploy command_ (`npx wrangler deploy`) et sans champ de dossier de sortie appartient au parcours
   Workers, qui ne convient pas ici. Revenez à l'écran _Make something new_ et suivez le lien **Continue to
   Pages** (libellés observés le 8 décembre 2026).
3. **Connect GitHub** : autorisez l'application GitHub de Cloudflare, de préférence sur **ce seul dépôt**.
4. Sélectionnez le dépôt `pdfcheck`, puis **Begin setup**.

## Étape 3 — Paramètres de build

| Champ                  | Valeur                                                                      |
| ---------------------- | --------------------------------------------------------------------------- |
| Project name           | `pdfcheck` (donne l'adresse `https://pdfcheck.pages.dev` si elle est libre) |
| Production branch      | `main`                                                                      |
| Framework preset       | `None` (le préréglage _Next.js (Static HTML Export)_ fonctionne aussi)      |
| Build command          | `pnpm build`                                                                |
| Build output directory | `out`                                                                       |
| Root directory         | laisser vide (racine du dépôt)                                              |

**Variables d'environnement** (section avancée de cet écran, ou plus tard dans les paramètres du projet),
à définir pour **Production** et pour **Preview** :

| Variable               | Valeur                       | Rôle                                                                   |
| ---------------------- | ---------------------------- | ---------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | `https://pdfcheck.pages.dev` | **Obligatoire** : URL canoniques, plan du site, robots.txt, Open Graph |
| `NODE_VERSION`         | `22.23.5`                    | Même version que `.nvmrc` (pdf.js exige Node ≥ 22.13)                  |
| `PNPM_VERSION`         | `10.28.0`                    | Même version que `packageManager` (fichier de verrouillage pnpm 10)    |

Facultatives (Production uniquement), pour valider la propriété du site par balise meta :
`GOOGLE_SITE_VERIFICATION` (Google Search Console) et `BING_SITE_VERIFICATION` (Bing Webmaster Tools). Voir
l'étape 6.

Remplacez l'adresse par celle que Cloudflare attribue réellement au projet (affichée après la création) ou
par votre domaine personnalisé. Sans `NEXT_PUBLIC_SITE_URL`, le build s'arrête volontairement avec un
message explicite : publier des URL canoniques pointant vers `localhost` nuirait au référencement.

Cliquez sur **Save and Deploy**.

## Étape 4 — Lire le journal du premier build

Le build (installation comprise) prend quelques minutes. Dans le journal, vérifiez :

- la version de Node.js (22.13 ou plus) et l'installation des dépendances par pnpm ;
- `pdf.js 6.5.438 : assets copiés dans public/pdfjs/` et `Inter : polices du rapport PDF générées` ;
- `Generating static pages … (20/20)` (nombre à la date du 8 décembre 2026) puis la réussite du déploiement.

| Message d'erreur                                   | Correction                                                |
| -------------------------------------------------- | --------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL n’est pas défini`            | Ajouter la variable (Production et Preview), relancer     |
| `NEXT_PUBLIC_SITE_URL doit commencer par https://` | Corriger la valeur (adresse racine, sans chemin)          |
| Erreur pnpm sur le fichier de verrouillage         | Définir `PNPM_VERSION=10.28.0`, relancer                  |
| Version de Node.js trop ancienne                   | Définir `NODE_VERSION=22.23.5`, relancer                  |
| `out` introuvable                                  | Vérifier la commande (`pnpm build`) et le dossier (`out`) |

Pour relancer après une modification de variable : onglet **Deployments**, menu du dernier déploiement,
**Retry deployment** (une variable modifiée ne s'applique qu'au déploiement suivant).

## Étape 5 — Contrôler le site en ligne

1. Ouvrez `https://pdfcheck.pages.dev` : accueil, analyse d'un PDF, rapport, téléchargement du rapport PDF,
   pages guides.
2. Outils de développement du navigateur, onglet **Réseau**, pendant une analyse : uniquement des requêtes
   vers votre domaine, dont `/pdfjs/pdf.worker.min.js` (statut 200).
3. En ligne de commande :

   ```bash
   curl -sI https://pdfcheck.pages.dev/ | grep -i content-security-policy   # CSP présente
   curl -s https://pdfcheck.pages.dev/robots.txt                             # Sitemap: https://…/sitemap.xml
   curl -s https://pdfcheck.pages.dev/sitemap.xml | head                     # URL en https://pdfcheck.pages.dev
   curl -sI https://pdfcheck.pages.dev/page-inexistante | head -1            # HTTP/2 404
   curl -sI https://pdfcheck.pages.dev/opengraph-image | grep -i content-type # image/png
   ```

4. Suite de bout en bout complète contre le site publié, depuis un clone du dépôt après `pnpm install` (aucun
   build local ; la première fois, installez le navigateur de test avec
   `pnpm exec playwright install chromium`) :

   ```bash
   E2E_BASE_URL=https://pdfcheck.pages.dev pnpm test:e2e
   ```

## Étape 6 — Référencement

Suivez la checklist détaillée de [docs/SEO.md § 9](SEO.md#9-checklist--connecter-google-search-console). En
résumé :

1. [Google Search Console](https://search.google.com/search-console) (gratuit) : propriété **Domaine** pour un
   domaine personnalisé (validation DNS), ou **Préfixe d'URL** `https://pdfcheck.pages.dev/`. Validation par
   balise : collez le jeton fourni par Google dans la variable `GOOGLE_SITE_VERIFICATION` (Production) et
   relancez un déploiement ; ou placez le fichier HTML fourni dans `public/`, commitez et poussez.
2. Soumettez le plan du site : `https://pdfcheck.pages.dev/sitemap.xml` (12 pages).
3. Inspectez l'accueil, la page d'analyse et un guide, puis demandez leur indexation.

## Étape 7 — Domaine personnalisé (facultatif)

1. Projet Pages, onglet **Custom domains**, **Set up a custom domain**, puis suivez les instructions DNS
   (automatiques si le domaine est géré par Cloudflare).
2. Mettez `NEXT_PUBLIC_SITE_URL` à jour avec le nouveau domaine (Production et Preview), puis relancez un
   déploiement : URL canoniques et plan du site basculent sur le domaine.

## Fonctionnement au quotidien

- Chaque `git push` sur `main` déclenche un déploiement de production ; les autres branches et les pull
  requests obtiennent une URL de prévisualisation. Grâce à `NEXT_PUBLIC_SITE_URL` défini aussi en Preview,
  ces prévisualisations déclarent l'adresse de production comme URL canonique.
- Vérifiez avec `curl -sI <url-de-prévisualisation>` si un en-tête `X-Robots-Tag: noindex` est présent ; à
  défaut, limitez les prévisualisations dans les paramètres du projet si vous ne voulez pas qu'elles soient
  publiques.
- La CI GitHub (`.github/workflows/ci.yml`) reste indépendante de Cloudflare : lint, types, tests, build et
  E2E à chaque push.

## Rester gratuit et confidentiel

- Aucun service payant n'est requis : offre gratuite de Cloudflare Pages, aucune fonction, aucune base de
  données.
- **N'activez pas Cloudflare Web Analytics** : il injecte un script tiers, bloqué par la CSP et contraire à
  la politique de confidentialité du site. Sur un domaine personnalisé, laissez **Rocket Loader** désactivé
  (il réécrit les scripts de la page).
- Avant l'ouverture au public, complétez les informations légales dans `src/config/site.ts` (les pages
  légales affichent « à compléter » tant qu'elles manquent).

## Vérifier localement avec l'émulateur Cloudflare (facultatif)

```bash
NEXT_PUBLIC_SITE_URL=http://localhost:4173 pnpm build
npx wrangler@4.164.0 pages dev out --port 4173   # sert out/ comme Cloudflare Pages
pnpm test:e2e                                     # dans un autre terminal : réutilise le serveur du port 4173
```
