# `supabase/` : schéma proposé pour l'offre Pro

> **Statut : proposition, non appliquée.** Aucun projet Supabase n'est relié à PDFCheck, aucune clé n'est
> configurée, le site publié n'utilise rien de ce dossier. Architecture, offres et étapes d'activation :
> [`docs/MONETISATION.md`](../docs/MONETISATION.md).

## Contenu

| Fichier                                        | Rôle                                                                                                                                                                                      |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `migrations/20261207120000_initial_schema.sql` | Schéma initial : offres, espaces, membres, bibliothèque, analyses, lots, modèles, consentements, miroir de facturation Stripe (`billing`), compartiment de stockage, RLS et privilèges    |
| `tests/supabase-stub.sql`                      | Doublure minimale de Supabase : rôles `anon`, `authenticated`, `service_role`, privilèges par défaut du schéma `public`, `auth.users`, `auth.uid()`, `storage.buckets`, `storage.objects` |
| `tests/database.ts`                            | Base PostgreSQL embarquée (PGlite) migrée, exécution « en tant que » un rôle, inscription d'un utilisateur                                                                                |
| `tests/schema.test.ts`                         | Tests du schéma (isolement, droits payants, abonnements, résumés, bibliothèque, stockage, suppression, privilèges)                                                                        |

Les identifiants Stripe des tests (`cus_Test…`, `price_Test…`, `sub_Test…`, `evt_Test…`) sont des données de
test créées dans une base en mémoire, détruite après chaque test.

## Lancer les tests

```bash
pnpm test                          # toute la suite, dont ce dossier
pnpm exec vitest run supabase      # uniquement le schéma
```

Ni Docker, ni réseau, ni compte : [PGlite](https://pglite.dev) (`@electric-sql/pglite`, dépendance de
développement) exécute PostgreSQL compilé en WebAssembly dans le processus de test. La base migrée est
construite une fois, puis clonée pour chaque test.

La doublure ne reproduit pas tout Supabase : PostgREST, le serveur d'authentification, l'API Storage
(taille et type imposés par le compartiment), les Edge Functions et Stripe ne sont pas couverts, et PGlite
est en version 18 quand Supabase utilise une version plus ancienne. Avant toute mise en service, le schéma
doit être appliqué et vérifié sur un vrai projet (phase 2 de `docs/MONETISATION.md` § 14).

## Appliquer le schéma plus tard (phase 2)

Avec la CLI Supabase (version épinglée) :

```bash
supabase init                 # ajoute supabase/config.toml, conserve migrations/
supabase start                # Supabase local (Docker)
supabase db reset             # applique migrations/ sur la base locale
supabase link --project-ref <référence du projet de développement>
supabase db push              # applique migrations/ sur le projet relié
```

Puis : conseillers de sécurité et de performance du tableau de bord, et portage des scénarios de
`tests/schema.test.ts` en tests pgTAP (`supabase test db`).

## Écrire une migration

- Nouveau fichier `migrations/<AAAAMMJJHHMMSS>_<objet>.sql` ; ne jamais modifier une migration déjà
  appliquée sur un projet.
- Compatible PostgreSQL 15 : aucune fonction apparue dans une version plus récente.
- Chaque table : RLS activée, privilèges par défaut retirés à `anon` et `authenticated`, écritures
  accordées colonne par colonne, politiques fondées sur `private.member_workspace_ids()`, création
  soumise à `private.has_feature()` pour une fonction payante, index sur `workspace_id`. Le test
  « n'accorde que les privilèges prévus » échoue tant que sa matrice n'est pas mise à jour : c'est voulu.
- Fonctions : `set search_path = ''` et noms qualifiés ; `security definer` réservé au schéma `private`
  (non exposé par l'API) ; `revoke execute … from public` puis accorder au rôle voulu.
- Aucune colonne pour le texte, les métadonnées ou les URL d'un PDF. Toute clé ajoutée à
  `FORBIDDEN_RECORD_KEYS` (`src/lib/cloud/analysis-record.ts`) doit l'être aussi dans
  `private.json_has_content_keys` (vérifié par un test).
- Aucun prix ni identifiant Stripe réel dans une migration avant l'activation des paiements.
