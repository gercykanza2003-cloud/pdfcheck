# Monétisation de PDFCheck : architecture de l'offre Pro

> **Statut (décembre 2026) : préparée, non activée.** Aucun paiement n'est branché, aucun compte ni
> abonnement n'existe, aucune clé (Supabase, Stripe) n'est configurée ni nécessaire. Le site public est
> inchangé : l'analyse reste gratuite, locale et sans compte.
>
> Ce document décrit l'architecture cible (Supabase pour les comptes et les données, Stripe pour les
> paiements récurrents), le schéma de base de données proposé, déjà écrit et testé, et les étapes pour
> activer les abonnements. Les tarifs des prestataires et les points juridiques sont des relevés à vérifier
> au moment de l'activation (§ 12, § 13).

## Sommaire

1. [Engagements envers les utilisateurs](#1-engagements-envers-les-utilisateurs)
2. [Offres](#2-offres)
3. [Où s'exécute chaque fonction Pro](#3-où-sexécute-chaque-fonction-pro)
4. [Ce qui peut quitter le navigateur](#4-ce-qui-peut-quitter-le-navigateur)
5. [Architecture cible](#5-architecture-cible)
6. [Authentification](#6-authentification)
7. [Politique de sécurité du site (CSP)](#7-politique-de-sécurité-du-site-csp)
8. [Paiements avec Stripe](#8-paiements-avec-stripe)
9. [Droits et cycle de vie d'un abonnement](#9-droits-et-cycle-de-vie-dun-abonnement)
10. [Schéma de base de données](#10-schéma-de-base-de-données)
11. [Sécurité](#11-sécurité)
12. [RGPD et obligations légales (à valider)](#12-rgpd-et-obligations-légales-à-valider)
13. [Coûts (à vérifier)](#13-coûts-à-vérifier)
14. [Étapes d'activation](#14-étapes-dactivation)
15. [Décisions à prendre](#15-décisions-à-prendre)
16. [Risques et limites](#16-risques-et-limites)
17. [Ce qui est en place aujourd'hui](#17-ce-qui-est-en-place-aujourdhui)
18. [Sources](#18-sources)

---

## 1. Engagements envers les utilisateurs

Ces engagements priment sur toute considération commerciale. Ceux qui peuvent l'être sont déjà vérifiés
par des tests : analyse sans compte et aucune requête vers un tiers (E2E), contenu du résumé (tests
unitaires), consentement, droits payants et isolement des comptes (tests du schéma, § 10).

1. **L'analyse reste possible sans compte, gratuitement.** Tout ce qui est gratuit aujourd'hui le reste,
   sans inscription : les contrôles, le rapport à l'écran, le rapport PDF, l'export JSON, les guides.
   L'offre Pro **ajoute** des fonctions ; elle n'en retire aucune à la version gratuite.
2. **Aucun PDF n'est envoyé sur un serveur sans consentement explicite**, donné pour **ce fichier précis**,
   au moment du dépôt (case non cochée par défaut, texte d'information versionné). Le consentement est
   vérifié **par la base de données** (politique du stockage), pas seulement par l'interface. Au lancement
   de Pro, la conservation des PDF est **désactivée** : aucun fichier ne quitte le navigateur, même avec un
   compte.
3. **Ce qu'un compte Pro enregistre est défini par une liste blanche** (`src/lib/cloud/analysis-record.ts`) :
   statuts des contrôles, compteurs, caractéristiques techniques du fichier. Jamais le texte, les
   métadonnées (titre, auteur…), les adresses web, ni le nom du fichier (sauf choix explicite de
   l'utilisateur, dans la bibliothèque).
4. **Un visiteur sans compte ne télécharge pas le code des comptes** (SDK Supabase) et n'échange rien avec
   un service tiers. Le test de confidentialité actuel (`e2e/privacy.spec.ts`) reste valable tel quel après
   l'activation : la CSP ne s'ouvrira qu'à l'origine exacte du projet Supabase (§ 7).
5. **Aucune offre fictive.** Pas de page de tarifs, de bouton « Passer à Pro », de liste d'attente ni de prix
   affiché tant que le paiement réel n'est pas ouvert. Pas de faux témoignages ni de statistiques
   inventées (règle 7 de `CLAUDE.md`).
6. **Les droits payants sont contrôlés côté serveur** pour tout ce qui est stocké (sécurité au niveau des
   lignes, RLS). Les fonctions qui s'exécutent dans le navigateur sont déverrouillées par l'interface :
   limite assumée (§ 16), car elles ne coûtent rien au service.
7. **L'utilisateur garde la main sur ses données** : il peut consulter, exporter et supprimer ses données
   même sans abonnement, et supprimer son compte lui-même.

---

## 2. Offres

| Fonction                                                      | Gratuit (sans compte) |        Pro, 14,90 €/mois         | Offre supérieure (« Équipe », à définir) |
| ------------------------------------------------------------- | :-------------------: | :------------------------------: | :--------------------------------------: |
| Analyse d'un PDF, rapport à l'écran, PDF et JSON, guides      |           ✓           |                ✓                 |                    ✓                     |
| Compte                                                        |      non requis       |              requis              |                  requis                  |
| Analyse de plusieurs PDF en lot (dans le navigateur)          |           —           | ✓ (50 fichiers par lot, à fixer) |                    ✓                     |
| Comparaison de versions d'un même document                    |           —           |                ✓                 |                    ✓                     |
| Rapports personnalisés (logo, couleurs, sections)             |           —           |     ✓ (10 modèles, à fixer)      |                    ✓                     |
| Historique des analyses (résumés)                             |           —           |   ✓ (20 000 analyses, à fixer)   |                    ✓                     |
| Bibliothèque de documents (fiches, versions, sans le fichier) |           —           |   ✓ (2 000 documents, à fixer)   |                    ✓                     |
| Conservation des PDF (consentement par fichier)               |           —           |  désactivée au lancement (§ 15)  |                  option                  |
| Tableau de bord                                               |           —           |                ✓                 |             ✓ + vue d'équipe             |
| Membres                                                       |           —           |                1                 |        plusieurs (prix par siège)        |

- Les quotas sont des **propositions** inscrites dans le schéma (`public.plans.limits`), modifiables par une
  migration. Ils protègent le service contre les abus ; ils ne sont pas un argument commercial.
- Le **prix n'est écrit nulle part dans le code ni dans la base** : il vit dans Stripe. À l'activation, le
  montant affiché sur la future page de tarifs (statique) est vérifié contre le prix Stripe (§ 14, phase 6).
- **14,90 € TTC ou HT** : à décider (§ 15). Pour des particuliers, le prix affiché doit être TTC.
- **Offre supérieure** : le schéma la prévoit sans migration de données (l'abonnement est porté par un
  _espace de travail_, voir § 10). Elle ajoute des membres, des rôles et une facturation par siège
  (`quantity` de l'abonnement Stripe). Ajouter l'offre = une ligne dans `public.plans` (rang plus élevé) et
  un prix Stripe ; un test vérifie déjà que l'offre la plus élevée l'emporte.

---

## 3. Où s'exécute chaque fonction Pro

L'architecture reste **local-first** : le moteur d'analyse ne change pas de place. Le serveur stocke des
résumés et des préférences, jamais un traitement de document.

| Fonction                | Calcul                                                                                         | Ce qui est stocké (si l'utilisateur enregistre)          | Contrôle des droits                          |
| ----------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------- |
| Analyse en lot          | navigateur : fichiers analysés l'un après l'autre (un seul worker PDF.js), ressources libérées | un résumé par fichier + un lot (`batches`)               | interface ; base : `batch` + `history`       |
| Comparaison de versions | navigateur : écart par identifiant de contrôle (nouveaux problèmes, résolus), écart de score   | rien de plus (compare deux analyses ou un résumé stocké) | interface                                    |
| Rapports personnalisés  | navigateur : générateur actuel (`pdf-report/`) + modèle (logo, couleur, sections)              | modèles (`report_templates`, logo en data URL ≤ 300 Ko)  | base : `custom_reports`                      |
| Historique              | navigateur : `toAnalysisRecord(rapport)`                                                       | résumé (`analyses.record`) ; colonnes dérivées en base   | base : `history`                             |
| Bibliothèque            | navigateur : empreinte SHA-256 déjà calculée par le moteur                                     | fiche, versions (empreinte, taille, nom si choisi)       | base : `library`                             |
| Conservation des PDF    | —                                                                                              | le fichier, après consentement pour ce fichier           | base : `library_files` + consentement valide |
| Tableau de bord         | base : `public.issue_frequency()` + colonnes de synthèse                                       | rien de plus                                             | lecture de ses propres données (RLS)         |

Points de conception :

- **Lot** : 20 Mo par fichier comme aujourd'hui ; le lot avance fichier par fichier pour borner la mémoire
  (même budget que `performance.spec.ts`) ; un fichier illisible n'interrompt pas le lot ; export
  récapitulatif CSV généré localement.
- **Comparaison** : elle repose sur les identifiants stables des contrôles (`structure.format`…), déjà
  présents dans les exports JSON. Un contrôle apparu ou retiré entre deux versions du moteur est signalé
  comme tel, jamais compté comme « résolu ». Les versions du moteur (`engine_version`) sont affichées.
- **Rapports personnalisés** : le rapport reste un PDF balisé (le logo est une figure avec texte
  alternatif) ; la couleur choisie est refusée si son contraste est insuffisant. Le rapport personnalisé
  passe, comme aujourd'hui, par `sanitizeReportForExport`.

---

## 4. Ce qui peut quitter le navigateur

| Donnée                                                                                                                                                          | Gratuit | Compte Pro                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------- |
| Octets du PDF                                                                                                                                                   | jamais  | jamais par défaut ; si la conservation est activée, **ce fichier**, après consentement |
| Texte, extraits, métadonnées (titre, auteur, sujet, mots-clés, logiciels), URL, pièces jointes, noms de polices                                                 | jamais  | jamais                                                                                 |
| Nom du fichier                                                                                                                                                  | jamais  | seulement si l'utilisateur le choisit (bibliothèque)                                   |
| Résumé d'analyse (`AnalysisRecord`) : statuts, compteurs, pages concernées (nombre), score, version du PDF, taille, empreinte SHA-256, chiffré/balisé/linéarisé | jamais  | à l'enregistrement, à la demande de l'utilisateur                                      |
| Libellé d'un document                                                                                                                                           | —       | saisi ou validé par l'utilisateur                                                      |
| Adresse e-mail, nom affiché                                                                                                                                     | —       | compte (Supabase Auth)                                                                 |
| Carte bancaire, adresse de facturation, factures                                                                                                                | —       | **chez Stripe uniquement**, jamais dans notre base                                     |

Garanties techniques, déjà en place et testées :

- `toAnalysisRecord()` construit le résumé champ par champ ; un test fait passer par le moteur un vrai PDF
  dont le titre, l'auteur, le sujet, les mots-clés, les logiciels, le texte, un lien, une pièce jointe et le
  nom de fichier contiennent un marqueur, et vérifie que le marqueur n'apparaît pas dans le résumé. Un autre
  test fige la **forme exacte** du résumé : tout nouveau champ échoue tant qu'il n'est pas validé ici.
- La base refuse un résumé contenant une clé susceptible de porter du contenu (`excerpt`, `title`,
  `message`, `urls`…), à n'importe quel niveau (`private.json_has_content_keys`) ; un test vérifie que cette
  liste couvre `FORBIDDEN_RECORD_KEYS` du code.
- Une donnée inconnue reste `null` dans le résumé (document protégé ou illisible), comme dans le rapport.
- **Empreinte SHA-256** : elle ne révèle rien du contenu, mais permet de reconnaître un fichier déjà connu.
  À mentionner dans la politique de confidentialité.

---

## 5. Architecture cible

```
 Navigateur : site statique sur Cloudflare Pages (inchangé)
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ Moteur d'analyse local (PDF.js) ──► Rapport (en mémoire)                     │
 │     └──► toAnalysisRecord() : résumé en liste blanche, à la demande          │
 │ src/lib/cloud : chargé à la demande, pour les comptes uniquement             │
 │     supabase-js : session, lectures et écritures sous RLS, Edge Functions    │
 └───────────┬───────────────────────────────────────────────────┬──────────────┘
             │ HTTPS, seule origine                              │ navigation, sans
             │ ajoutée à la CSP                                  │ script Stripe
             ▼                                                   ▼
 Supabase (région UE)                                    Stripe
 ┌────────────────────────────────────────────┐          ┌──────────────────────────┐
 │ Auth : e-mail + code à usage unique        │          │ Checkout (page hébergée) │
 │ Postgres : public (RLS), billing           │ ◄──────► │ Portail client           │
 │ Storage : compartiment documents (inactif) │   API,   │ Factures, relances       │
 │ Edge Functions : paiement, portail,        │ webhooks │ Stripe Tax (en option)   │
 │   résiliation, rétractation, webhook,      │          └──────────────────────────┘
 │   suppression de compte, nettoyage         │
 └────────────────────────────────────────────┘
```

- **Le site reste un export statique** sur Cloudflare Pages (offre gratuite). La logique serveur
  indispensable (créer une session de paiement, recevoir les webhooks, supprimer un compte) vit dans des
  **Edge Functions Supabase**, un service distinct. La règle 2 de `CLAUDE.md` (aucun code serveur _dans le
  site_) reste vraie ; elle sera complétée à l'activation (§ 15).
- **Supabase** : Auth, Postgres avec RLS, Storage (désactivé), Edge Functions. Projet dans une **région UE
  précise** (Paris `eu-west-3`, Francfort `eu-central-1` ou Irlande `eu-west-1`), pas la région générale
  « Europe », qui peut tomber hors UE (Londres, Zurich).
- **Stripe** : produit « PDFCheck Pro », prix mensuel, Checkout hébergé (aucun script Stripe sur le site,
  aucune donnée de carte chez nous), portail client, webhooks.

### Code du navigateur (à l'activation)

- `src/lib/cloud/` est **le seul dossier** autorisé à importer un SDK de compte ou de paiement, à utiliser
  le réseau (`fetch`…) et le stockage du navigateur. **Les règles ESLint qui l'imposent sont déjà actives** ;
  l'interface ne peut l'importer que pour ses types, le module se charge à la demande (`import()`), comme le
  moteur avec `loadEngine()`.
- Modules prévus : `client.ts` (création du client avec la clé _publishable_), `session.ts` (détection d'une
  session existante sans charger le SDK : simple lecture locale de la clé de session, aucune requête),
  `entitlements.ts`, `history.ts` (`toAnalysisRecord` → `insert`), `library.ts`, `billing.ts` (appel des
  Edge Functions puis redirection), `consent.ts` (dépôt d'un fichier exigeant un reçu de consentement typé).
- Variables de build : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (clé publique par
  conception). Absentes, les fonctions en ligne sont masquées et le build produit exactement le site
  actuel ; présentes, elles sont validées au build comme `NEXT_PUBLIC_SITE_URL`.
- Pages statiques ajoutées : `/connexion`, `/compte` (abonnement, résiliation, suppression du compte),
  `/historique`, `/bibliotheque`… exclues de l'index (`noindex`), comme `/rapport`.

---

## 6. Authentification

- **Supabase Auth, e-mail + code à usage unique (6 chiffres)**, recommandé : aucun mot de passe à stocker
  ni à réinitialiser, aucune page de redirection à gérer sur un site statique, fonctionne si l'e-mail est
  ouvert sur un autre appareil. Alternative : lien magique avec PKCE (page `/auth/confirm`, même navigateur
  obligatoire). Connexion Google possible plus tard (même mécanisme PKCE).
- **SMTP personnalisé obligatoire en production** : l'envoi intégré de Supabase est limité à 2 e-mails par
  heure (documentation consultée en décembre 2026), sans garantie de distribution, réservé aux essais. Un
  fournisseur d'e-mails transactionnels avec une offre gratuite suffit au démarrage (à choisir, § 15).
  Modèles d'e-mails en français.
- **Session** : jeton d'accès court + jeton de rafraîchissement dans `localStorage`
  (clé `sb-<projet>-auth-token`), uniquement pour un utilisateur connecté. C'est le seul stockage ajouté ;
  il est strictement nécessaire au service demandé (pas de bandeau de consentement requis s'il n'y a ni
  mesure d'audience ni publicité, à confirmer, § 12).
- **Edge Functions** : vérification du jeton de l'utilisateur (`verify_jwt` de la plateforme, ou
  `supabase.auth.getClaims()` dans la fonction, recommandé par Supabase avec les nouvelles clés de
  signature) ; le webhook Stripe désactive `verify_jwt` et vérifie la signature Stripe à la place.
- **Clés** : clé _publishable_ (`sb_publishable_…`) dans le navigateur ; clé _secret_ (`sb_secret_…`) et
  clés Stripe **uniquement** dans les secrets des Edge Functions. Les anciennes clés `anon`/`service_role`
  sont en cours de dépréciation chez Supabase : utiliser directement les nouvelles.

---

## 7. Politique de sécurité du site (CSP)

Aujourd'hui : `connect-src 'self'`. La règle 6 de `CLAUDE.md` exige une décision documentée pour l'assouplir ;
voici la décision proposée, à acter à l'activation :

- `connect-src 'self' https://<projet>.supabase.co` : **l'origine exacte du projet**, sans joker. Elle couvre
  l'API REST, Auth, Storage et les Edge Functions. Pas de `wss:` (pas de temps réel).
- **Aucun changement pour Stripe** : Checkout et le portail sont des **navigations** de page entière vers
  `checkout.stripe.com` et `billing.stripe.com`, que la CSP ne restreint pas ; aucun script, aucune iframe
  Stripe sur le site.
- Les visiteurs sans compte ne contactent toujours que le site : le test E2E de confidentialité actuel est
  conservé à l'identique, et un second test couvre le parcours connecté (seule l'origine Supabase est
  contactée ; les corps de requête ne contiennent que les champs du résumé ; aucun octet de PDF).
- Mise en œuvre : `public/_headers` généré au build à partir de `NEXT_PUBLIC_SUPABASE_URL` (le fichier
  actuel est produit à l'identique sans la variable), et `e2e/deployment.spec.ts` vérifie que `connect-src`
  ne contient que `'self'` et cette origine.

---

## 8. Paiements avec Stripe

### Parcours

1. **Souscrire** : bouton sur `/compte` → Edge Function `billing-checkout` (vérifie que l'utilisateur est
   propriétaire de l'espace et qu'aucun abonnement n'est déjà actif ; crée le client Stripe une seule fois,
   enregistré dans `billing.customers`) → session Checkout en mode `subscription`, `locale: 'fr'`,
   `client_reference_id` = identifiant de l'espace, acceptation des CGV (`consent_collection`) → redirection.
2. **Gérer** : portail client Stripe (moyen de paiement, factures) par `billing-portal`.
3. **Résilier en trois clics** : lien « Résilier votre contrat » toujours visible sur `/compte` → écran de
   confirmation → Edge Function `billing-cancel` (`cancel_at_period_end`) → e-mail de confirmation
   indiquant la date de fin (obligation légale, § 12).
4. **Se rétracter** (consommateurs, 14 jours) : fonction de rétractation en ligne, obligatoire pour les
   contrats conclus en ligne depuis le 19 juin 2026 → Edge Function `billing-withdraw` (fin immédiate et
   remboursement selon la politique retenue, § 15).

### Webhook

Événements écoutés : `checkout.session.completed`, `customer.subscription.created`, `.updated`, `.deleted`,
`.paused`, `.resumed` (et, pour prévenir l'utilisateur, `invoice.payment_failed`). Traitement :

1. vérifier la signature sur le **corps brut** (`constructEventAsync` avec le fournisseur WebCrypto) ;
2. ignorer un événement dont le mode (test/production) ne correspond pas à l'environnement ;
3. `billing.claim_webhook_event()` : un événement déjà traité est acquitté sans être rejoué ;
4. **relire l'abonnement dans l'API Stripe** (état à jour, indépendant de l'ordre d'arrivée des événements) ;
5. `billing.apply_subscription_state()` : met à jour `billing.subscriptions` et recalcule l'offre de l'espace ;
   un état lu avant celui déjà enregistré est ignoré ;
6. `billing.complete_webhook_event()`, réponse 2xx ; en cas d'erreur, réponse 5xx pour que Stripe réessaie.

Les fonctions de facturation se connectent **directement à Postgres** (`SUPABASE_DB_URL`, fourni aux Edge
Functions), ce qui garde le schéma `billing` hors de l'API REST. Variante possible : exposer `billing` à
l'API ; c'est sans risque tant que ni `anon` ni `authenticated` n'y ont de privilège (vérifié par les tests).

Depuis la version d'API Stripe `2025-03-31.basil`, la fin de période est portée par l'élément d'abonnement
(`items.data[].current_period_end`), plus par l'abonnement ; l'identifiant d'abonnement d'une facture est
sous `invoice.parent.subscription_details`.

Esquisse du webhook (**non exécutée**, à écrire et tester en phase 5) :

```ts
// supabase/functions/stripe-webhook/index.ts
import Stripe from 'npm:stripe@<version exacte>';
import postgres from 'npm:postgres@<version exacte>';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false });
const LIVEMODE = Deno.env.get('STRIPE_LIVEMODE') === 'true';
const crypto = Stripe.createSubtleCryptoProvider();
const iso = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000).toISOString() : null;

Deno.serve(async (request) => {
  const signature = request.headers.get('stripe-signature') ?? '';
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await request.text(),
      signature,
      Deno.env.get('STRIPE_WEBHOOK_SECRET')!,
      undefined,
      crypto,
    );
  } catch {
    return new Response('signature invalide', { status: 400 });
  }
  if (event.livemode !== LIVEMODE) return new Response('ignoré');
  const [{ claimed }] = await sql`
    select billing.claim_webhook_event(${event.id}, ${event.type}, ${event.livemode}) as claimed`;
  if (!claimed) return new Response('déjà traité');

  const subscriptionId = subscriptionIdOf(event); // selon le type d'événement
  if (subscriptionId) {
    // Instant pris AVANT la lecture : de deux traitements concurrents, la lecture la plus récente l'emporte.
    const readAt = new Date().toISOString();
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const item = sub.items.data[0];
    await sql`select billing.apply_subscription_state(
      ${sub.id}, ${typeof sub.customer === 'string' ? sub.customer : sub.customer.id},
      ${item.price.id}, ${sub.status}, ${item.quantity ?? 1}, ${sub.cancel_at_period_end},
      ${iso(sub.cancel_at)}, ${iso(item.current_period_end)}, ${iso(sub.canceled_at)},
      ${iso(sub.ended_at)}, ${sub.livemode}, ${readAt})`;
  }
  await sql`select billing.complete_webhook_event(${event.id})`;
  return new Response('ok');
});
```

### Mode test d'abord

Stripe fournit un mode test gratuit (clés `sk_test_…`, cartes de test, horloges de test pour simuler
renouvellements et échecs de paiement, `stripe listen` pour recevoir les webhooks en local). Tout le cycle de
vie est validé en mode test avant la première clé de production.

---

## 9. Droits et cycle de vie d'un abonnement

L'offre d'un espace (`public.workspaces.plan_id`) n'est **jamais écrite par un client** : elle est recalculée
par `billing.sync_workspace_plan()` à chaque état d'abonnement reçu, en retenant l'offre la plus élevée parmi
les abonnements qui ouvrent des droits.

| Statut Stripe                                                      | Droits                | Pourquoi                                            |
| ------------------------------------------------------------------ | --------------------- | --------------------------------------------------- |
| `active`, `trialing`                                               | offre de l'abonnement | payé ou en essai                                    |
| `past_due`                                                         | offre de l'abonnement | Stripe relance le paiement : pas de coupure brutale |
| `incomplete`, `incomplete_expired`, `unpaid`, `canceled`, `paused` | Gratuit               | paiement initial non abouti, impayé ou fin          |

Fin d'abonnement : **aucune donnée n'est perdue** ; l'utilisateur peut toujours consulter, exporter et
supprimer historique, bibliothèque et modèles, mais plus en créer (testé sur l'historique). Durée de conservation après la
fin : à décider (§ 15). L'interface lit `public.plans` (fonctions, quotas) et
`public.get_workspace_billing()` (statut, résiliation programmée, échéance) ; aucune donnée de paiement n'est
exposée.

---

## 10. Schéma de base de données

Fichier : [`supabase/migrations/20261207120000_initial_schema.sql`](../supabase/migrations/20261207120000_initial_schema.sql)
(proposition **non appliquée**, PostgreSQL 15 ou plus). Il est exécuté à chaque `pnpm test` sur PostgreSQL
embarqué (PGlite) avec une doublure des schémas `auth` et `storage` de Supabase : 26 tests dans
[`supabase/tests/schema.test.ts`](../supabase/tests/schema.test.ts). Aucun abonnement ni identifiant Stripe
n'y figure ; les tests créent leurs propres données dans une base en mémoire, détruite après chaque test.

### Tables

| Table                           | Contenu                                                                       | Écrite par                         |
| ------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------- |
| `public.plans`                  | offres : fonctions (`history`, `library`…), quotas ; **aucun prix**           | migrations                         |
| `public.profiles`               | nom affiché                                                                   | inscription, l'utilisateur         |
| `public.workspaces`             | espace (personnel ou équipe), **offre en vigueur** (dérivée)                  | inscription ; nom par le titulaire |
| `public.workspace_members`      | membres et rôles (propriétaire, administrateur, membre)                       | inscription ; invitations (Équipe) |
| `public.documents`              | fiches de la bibliothèque (libellé)                                           | l'utilisateur (Pro)                |
| `public.document_versions`      | versions : empreinte, taille, nom de fichier facultatif, consentement         | l'utilisateur (Pro)                |
| `public.analyses`               | résumé `record` (liste blanche) + colonnes dérivées (score, compteurs…)       | l'utilisateur (Pro)                |
| `public.batches`                | lots d'analyses                                                               | l'utilisateur (Pro)                |
| `public.report_templates`       | modèles de rapport personnalisé                                               | l'utilisateur (Pro)                |
| `public.consents`               | consentements au dépôt d'un fichier précis (empreinte, version du texte)      | l'utilisateur                      |
| `billing.prices`                | prix Stripe reconnus (renseignés à l'activation)                              | migrations, Edge Functions         |
| `billing.customers`             | client Stripe de chaque espace                                                | Edge Functions                     |
| `billing.subscriptions`         | miroir des abonnements Stripe                                                 | webhook                            |
| `billing.webhook_events`        | événements reçus (idempotence), sans contenu                                  | webhook                            |
| `storage.objects` (`documents`) | PDF conservés : `<espace>/<document>/<version>.pdf`, 20 Mo, `application/pdf` | l'utilisateur, si consentement     |

```
auth.users ──1:1── profiles
    │
    └──< workspace_members >── workspaces ── plan_id ──► plans
                                   │
                                   ├──< documents ──< document_versions ○──► consents
                                   ├──< batches
                                   ├──< analyses ○──► document_versions, batches
                                   ├──< report_templates
                                   ├──< consents
                                   ├─── billing.customers (un par espace)
                                   └──< billing.subscriptions ──► billing.prices ──► plans

──<  un à plusieurs          ○──►  référence facultative, mise à vide si la cible est supprimée
```

### Choix de conception

- **L'espace de travail porte l'abonnement et les données.** Chaque inscription crée un espace personnel ;
  l'offre Équipe ajoute des membres au même modèle, sans migration de données.
- **Droits vérifiés en base** : chaque création exige la fonction de l'offre (`private.has_feature`), la
  lecture et la suppression restent permises sans abonnement. Les politiques de lecture utilisent
  `workspace_id in (select private.member_workspace_ids())`, évalué une fois par requête (recommandation
  de performance de Supabase), avec un index sur `workspace_id` partout.
- **Privilèges minimaux** : Supabase accorde par défaut tous les droits sur `public` aux rôles de l'API ; la
  migration les retire, puis accorde les écritures **colonne par colonne** (un client ne peut ni changer
  l'offre de son espace, ni son rôle, ni l'auteur d'une ligne). La matrice exacte est figée par un test.
- **Le schéma `billing` est inaccessible aux clients** (ni lecture, ni exécution de ses fonctions), RLS
  activée sans politique en défense en profondeur.
- **Colonnes dérivées du résumé** par déclencheur : le client n'envoie que `record` ; la base en extrait
  score, note, compteurs, version du moteur, date, empreinte, et refuse un résumé inconnu, trop grand
  (64 Ko) ou portant une clé de contenu.
- **Clés étrangères composites** (`(document_id, workspace_id)`…) : une version, une analyse ou un lot ne
  peuvent pas être rattachés à l'objet d'un autre espace ; une tentative reçoit la même erreur que pour un
  objet inexistant (rien n'est révélé d'un autre espace, testé).
- **Quotas** appliqués par déclencheur (`private.enforce_quota`), espace verrouillé pendant le comptage.
- **Webhook robuste** : idempotence, garde contre les états reçus dans le désordre, client, prix ou mode
  inconnus ignorés sans erreur (Stripe ne les renverrait pas indéfiniment).
- **Consentement vérifié par le stockage** : le dépôt n'est permis que si l'offre inclut `library_files`
  (aucune offre ne l'inclut aujourd'hui), si la version porte un consentement **de la personne qui dépose**,
  **pour cette empreinte**, non retiré, et dans la limite de fichiers de l'offre. Retirer le consentement
  coupe aussitôt l'accès au fichier ; `private.orphaned_stored_files()` liste les fichiers à supprimer par
  le nettoyage périodique (supprimer une ligne de `storage.objects` en SQL ne supprime pas le fichier).
- **Suppression du compte** : l'espace personnel et toutes ses données suivent (cascade), sans toucher aux
  autres comptes (testé). L'Edge Function de suppression résilie d'abord l'abonnement et supprime les
  fichiers par l'API Storage ; Stripe conserve les factures (obligation comptable).
- **Fonctions** : `search_path` fixé partout, `SECURITY DEFINER` réservé aux fonctions d'autorisation
  placées dans le schéma `private`, non exposé par l'API (testé).

### Ce que les tests couvrent, et ce qu'ils ne couvrent pas

Couvert (26 tests) : inscription, isolement entre comptes, refus aux visiteurs anonymes, impossibilité de
s'attribuer une offre, refus des fonctions Pro sans abonnement, cycle de vie complet (actif, impayé, résilié,
état en retard, inconnus, offre supérieure), idempotence du webhook, colonnes dérivées et refus des résumés
non conformes, agrégation du tableau de bord limitée à ses données, versions et rattachements, quotas,
stockage (désactivé, consentement par fichier, retrait, limite de fichiers), suppression du compte, matrice
des privilèges, RLS sur toutes les tables, `search_path`.

Non couvert, à valider sur un vrai projet (phase 2) : PostgREST, le serveur d'authentification, l'API
Storage (taille et type de fichier imposés par le compartiment), les Edge Functions, Stripe ; la version de
PostgreSQL de Supabase (PGlite est en version 18 : le schéma n'utilise que des fonctions de la 15).

---

## 11. Sécurité

- RLS sur toutes les tables, privilèges par colonne, `billing` fermé, fonctions sensibles hors de l'API.
- Secrets uniquement dans les secrets des Edge Functions ; clé _publishable_ seule dans le navigateur.
- Webhook : signature vérifiée, idempotence, contrôle du mode, aucune donnée de carte reçue.
- Aucune donnée de document dans les journaux, y compris dans les Edge Functions (règle 5 de `CLAUDE.md`).
- Avant la mise en production : conseillers de sécurité et de performance de Supabase (`supabase db lint`,
  tableau de bord « Advisors »), double authentification sur les comptes Supabase, Stripe, Cloudflare et le
  registraire du domaine, sauvegardes quotidiennes (offre Pro de Supabase), limites de débit d'Auth.
- Point d'attention : la CSP autorise `'unsafe-inline'` pour les scripts (export statique de Next.js). Avec
  des sessions en `localStorage`, une faille XSS permettrait de voler une session : aucun HTML fourni par
  l'utilisateur n'est rendu, aucun script tiers n'est chargé ; étudier des empreintes (`sha256-…`) pour les
  scripts en ligne avant l'ouverture des comptes.

---

## 12. RGPD et obligations légales (à valider)

> Relevé non exhaustif, à faire valider par un juriste et un expert-comptable avant d'encaisser le premier
> paiement. Les références sont à vérifier sur Légifrance.

- **Mentions légales** : les informations de l'éditeur sont encore vides (`src/config/site.ts`) ; elles sont
  obligatoires avant toute vente (raison sociale, SIREN, adresse, contact, TVA).
- **CGV** (nouvelles) et **CGU** (mises à jour), acceptées au paiement.
- **Politique de confidentialité** à compléter : nouveaux traitements (comptes, historique, bibliothèque,
  facturation), bases légales (exécution du contrat), durées de conservation, sous-traitants (Supabase,
  région UE ; Stripe ; fournisseur d'e-mails), transferts hors UE et garanties (clauses contractuelles
  types), droits des personnes. Accord de traitement (DPA) avec chaque sous-traitant. Registre des
  traitements.
- **Consentement au dépôt d'un PDF** : libre, spécifique, éclairé, retirable ; la base en conserve la preuve
  (`public.consents` : fichier, date, version du texte affiché).
- **Traceurs** : la session de connexion est un stockage strictement nécessaire ; pas de bandeau requis tant
  qu'il n'y a ni mesure d'audience ni publicité (à confirmer au regard des lignes directrices de la CNIL).
- **Résiliation en trois clics** (art. L215-1-1 et D215-1 s. du Code de la consommation, depuis le 1er juin 2023) : fonction « Résilier votre contrat » accessible directement, confirmation de la date de fin sur un
  support durable. Amende administrative jusqu'à 15 000 € (personne physique) ou 75 000 € (personne morale).
- **Droit de rétractation** de 14 jours pour les consommateurs ; exécution immédiate seulement à leur
  demande expresse (montant proportionnel en cas de rétractation) ; **fonction de rétractation en ligne**
  obligatoire pour les contrats conclus en ligne depuis le 19 juin 2026 (directive (UE) 2023/2673,
  transposée en France début 2026). En cas d'essai gratuit, informer clairement du prix dès l'essai (CJUE,
  Sofatutor, C-565/22).
- **Prix TTC** pour les consommateurs ; information sur la reconduction (à vérifier selon la durée retenue).
- **Médiateur de la consommation** à désigner (obligatoire pour vendre à des particuliers).
- **TVA** : franchise en base (« TVA non applicable, art. 293 B du CGI ») ou assujettissement. Ventes à des
  particuliers d'autres pays de l'UE : TVA du pays du client au-delà de 10 000 € par an (guichet unique
  OSS). Stripe Tax peut calculer et collecter la TVA (payant, § 13).
- **Factures** : générées par Stripe avec les mentions obligatoires ; conservées 10 ans.

---

## 13. Coûts (à vérifier)

Relevés en décembre 2026 sur les pages des prestataires et dans la presse spécialisée ; **à revérifier au
moment de l'activation** (§ 18).

| Poste            | Développement et bêta                                                                                                                                                               | Production avec abonnés payants                                                                                                                                                                                                                                                               |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloudflare Pages | gratuit                                                                                                                                                                             | gratuit (inchangé)                                                                                                                                                                                                                                                                            |
| Supabase         | offre gratuite : 2 projets actifs, base de 500 Mo, 50 000 utilisateurs actifs par mois, 1 Go de fichiers, 5 Go de trafic sortant ; **mise en pause après une semaine d'inactivité** | offre Pro à partir de 25 $ par mois : pas de mise en pause, sauvegardes quotidiennes (7 jours), 8 Go de base, 100 000 utilisateurs actifs, 100 Go de fichiers, 250 Go de trafic, 10 $ de crédit de calcul inclus                                                                              |
| Stripe           | mode test gratuit                                                                                                                                                                   | pas d'abonnement ; par paiement : 1,5 % + 0,25 € (cartes standard de l'EEE ; davantage pour les cartes premium, professionnelles ou hors EEE) ; Stripe Billing : 0,7 % du volume facturé (offre sans engagement) ; Stripe Tax : 0,5 % par transaction là où la TVA est collectée (facultatif) |
| E-mails (SMTP)   | offre gratuite d'un fournisseur                                                                                                                                                     | offre gratuite au démarrage, à surveiller                                                                                                                                                                                                                                                     |
| Domaine          | —                                                                                                                                                                                   | quelques euros à quelques dizaines d'euros par an                                                                                                                                                                                                                                             |

Exemple de calcul par abonnement (hypothèses : 14,90 € TTC, TVA à 20 %, carte standard de l'EEE, Stripe
Billing sans Stripe Tax) : 14,90 € TTC = 12,42 € HT ; frais de carte 1,5 % × 14,90 + 0,25 = 0,47 € ; Billing
0,7 % × 14,90 = 0,10 € ; reste environ **11,85 € par mois** avant charges fixes. L'offre Pro de Supabase
(25 $ par mois, hors dépassements) est alors couverte à partir de deux abonnements, selon le taux de change. Ce calcul illustre la méthode ; il ne
constitue ni une prévision ni un objectif.

Ne pas lancer de paiements réels sur l'offre gratuite de Supabase : la mise en pause et l'absence de
sauvegardes garanties ne conviennent pas à des données de clients payants.

---

## 14. Étapes d'activation

Chaque phase se termine par `pnpm check` et `pnpm test:e2e` verts ; le test E2E de confidentialité du
parcours sans compte ne change jamais.

**Phase 0 — Préparation (faite).** Schéma et tests, résumé en liste blanche et tests, garde-fous ESLint, ce
document (§ 17).

**Phase 1 — Décisions et cadre légal.**

- [ ] Trancher les décisions du § 15 (contenu de Pro, quotas, prix TTC, essai, rétractation, conservation).
- [ ] Statut de l'entreprise, régime de TVA, compte bancaire professionnel.
- [ ] Mentions légales complètes (`src/config/site.ts`), CGV, CGU, politique de confidentialité, médiateur.
- [ ] Choisir le fournisseur d'e-mails et la région Supabase (UE précise).

**Phase 2 — Projet Supabase de développement (gratuit).**

- [ ] Créer le projet (région UE), activer l'authentification à deux facteurs du compte.
- [ ] Installer la CLI Supabase (version épinglée), `supabase init`, `supabase link`, puis `supabase db push`
      (applique `supabase/migrations/`). En local : `supabase start` (Docker) et `supabase db reset`.
- [ ] Vérifier sur le vrai Postgres : conseillers de sécurité et de performance sans alerte bloquante ;
      porter les scénarios de `supabase/tests/schema.test.ts` en tests pgTAP (`supabase test db`).
- [ ] Auth : e-mail + code, modèles en français, SMTP personnalisé, URL du site, limites de débit.
- [ ] Générer les types TypeScript (`supabase gen types typescript`) dans `src/lib/cloud/`.

**Phase 3 — Comptes dans l'interface, sans paiement.**

- [ ] Acter les évolutions de `CLAUDE.md` (règles 1, 2, 4 et 6, § 15) et la décision CSP (§ 7).
- [ ] `src/lib/cloud/` (client, session, chargement à la demande), pages `/connexion` et `/compte`
      (`noindex`), suppression du compte en libre-service (Edge Function `account-delete`).
- [ ] `public/_headers` généré avec l'origine Supabase ; `deployment.spec.ts` mis à jour.
- [ ] E2E : parcours sans compte inchangé ; parcours connecté (origines contactées, corps des requêtes,
      `localStorage` limité à la session) avec un Supabase local.
- [ ] Interface masquée en production tant que la phase 6 n'est pas terminée (variables absentes du build).

**Phase 4 — Fonctions Pro.**

- [ ] Historique (`toAnalysisRecord` → `analyses`), bibliothèque et versions, comparaison, lot, rapports
      personnalisés, tableau de bord ; chacune avec ses tests unitaires et E2E.
- [ ] Mentions d'interface exactes : « vos PDF restent sur votre appareil ; seul un résumé technique est
      enregistré si vous le demandez ».
- [ ] Droits Pro de test obtenus par un abonnement Stripe en mode test (phase 5) ou dans la base locale de
      développement, jamais par une modification manuelle en production.

**Phase 5 — Stripe en mode test.**

- [ ] Compte Stripe (gratuit), produit et prix mensuel en mode test, prix inscrit dans `billing.prices`.
- [ ] Portail client configuré (moyens de paiement, factures, résiliation en fin de période), lien des CGV.
- [ ] Edge Functions `billing-checkout`, `billing-portal`, `billing-cancel`, `billing-withdraw`,
      `stripe-webhook`, `storage-cleanup` ; secrets avec `supabase secrets set` (clés de test).
- [ ] Cycle de vie complet avec cartes et horloges de test : souscription, renouvellement, échec puis
      reprise du paiement, résiliation en trois clics (e-mail de confirmation), rétractation et
      remboursement, suppression du compte avec abonnement actif.

**Phase 6 — Mise en production.**

- [ ] Supabase Pro, sauvegardes vérifiées (restauration testée), double authentification partout.
- [ ] Activation du compte Stripe (vérification d'identité), clés et prix de production, webhook de
      production, décision Stripe Tax.
- [ ] Pages légales publiées, page de tarifs publiée **seulement maintenant**, prix affiché identique au
      prix Stripe, adresse de support.
- [ ] Variables Supabase ajoutées au build de production ; vérifications du § 11.

**Phase 7 — Offre supérieure.**

- [ ] Ligne `team` dans `public.plans` (rang plus élevé, fonction `team`, `members_max`), prix par siège.
- [ ] Table d'invitations et Edge Function d'invitation ; gestion des rôles ; contrôle de `members_max` et
      de la quantité de l'abonnement ; tableau de bord d'équipe.

---

## 15. Décisions à prendre

| Sujet                       | Options                                                                                                                                                                                                                                                                                                                                                                                                        | Recommandation                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Prix                        | 14,90 € TTC ou HT ; mensuel seul ou aussi annuel                                                                                                                                                                                                                                                                                                                                                               | TTC pour les particuliers ; annuel plus tard                                                            |
| Essai gratuit               | aucun, ou N jours (statut `trialing`)                                                                                                                                                                                                                                                                                                                                                                          | aucun au lancement (la version gratuite sert d'essai)                                                   |
| Compte gratuit              | sans fonction, ou petit historique                                                                                                                                                                                                                                                                                                                                                                             | sans fonction : le compte sert à s'abonner                                                              |
| Quotas Pro                  | valeurs de `public.plans.limits`                                                                                                                                                                                                                                                                                                                                                                               | valeurs proposées, à ajuster sur l'usage réel                                                           |
| Conservation des PDF        | jamais ; option avec consentement ; chiffrée côté navigateur                                                                                                                                                                                                                                                                                                                                                   | désactivée au lancement ; si besoin, chiffrement côté navigateur (le serveur ne voit jamais le contenu) |
| Données après la fin de Pro | conservées tant que le compte existe ; suppression après inactivité                                                                                                                                                                                                                                                                                                                                            | conservées, suppression après 24 mois d'inactivité, avec préavis                                        |
| Rétractation                | remboursement intégral ou proportionnel                                                                                                                                                                                                                                                                                                                                                                        | intégral dans les 14 jours (simple, sans litige)                                                        |
| TVA                         | franchise en base ; assujettissement ; Stripe Tax                                                                                                                                                                                                                                                                                                                                                              | avec l'expert-comptable                                                                                 |
| Évolution de `CLAUDE.md`    | règle 1 : le résumé `AnalysisRecord` peut quitter le navigateur à la demande d'un utilisateur connecté, le fichier seulement avec son consentement ; règle 2 : « aucun code serveur dans le site ; Edge Functions Supabase pour les comptes et la facturation » ; règle 4 : session de connexion en `localStorage` pour un utilisateur connecté uniquement ; règle 6 : CSP élargie à l'origine Supabase exacte | à acter en phase 3                                                                                      |

---

## 16. Risques et limites

- **Fonctions locales contournables** : le code s'exécute chez l'utilisateur, un déverrouillage côté
  navigateur peut être modifié. Accepté : ces fonctions ne coûtent rien au service ; tout ce qui est stocké
  est protégé en base.
- **Confiance** : la promesse « aucun fichier envoyé » est l'atout principal du produit. Toute formulation
  doit rester exacte (résumé technique enregistré à la demande ; fichier seulement avec consentement).
- **Dépendance aux prestataires** : Supabase est du PostgreSQL standard (export `pg_dump`), Auth plus
  difficile à migrer ; Stripe permet d'exporter clients et abonnements.
- **Sécurité des sessions** : voir § 11 (`'unsafe-inline'`).
- **Conformité** : obligations de consommation récentes (rétractation en ligne) ; amendes en cas de
  manquement à la résiliation en trois clics.
- **Écart entre tests et production** : PGlite et la doublure ne remplacent pas un projet Supabase réel
  (§ 10).

---

## 17. Ce qui est en place aujourd'hui

Aucun de ces éléments ne modifie le site publié ni son comportement.

- `supabase/migrations/20261207120000_initial_schema.sql` : schéma proposé (non appliqué).
- `supabase/tests/` : doublure de Supabase (`supabase-stub.sql`), base embarquée (`database.ts`), 26 tests
  (`schema.test.ts`), exécutés par `pnpm test`. Dépendance de développement : `@electric-sql/pglite`.
- `src/lib/cloud/analysis-record.ts` (+ 5 tests) : résumé enregistrable, construit par liste blanche,
  non utilisé par l'interface.
- `eslint.config.mjs` : réseau (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`) et
  stockage (`localStorage`, `sessionStorage`, `indexedDB`, `caches`, cookies) interdits hors de
  `src/lib/cloud` ; SDK Supabase et Stripe importables seulement depuis `src/lib/cloud` ; l'interface ne peut
  importer `src/lib/cloud` que pour ses types. Seule exception existante, justifiée en ligne : le
  chargement de la police du rapport PDF (même origine).
- Ce document.

---

## 18. Sources

Consultées en décembre 2026 ; tarifs et textes susceptibles d'évoluer.

- Supabase : [tarifs](https://supabase.com/pricing), [mise en pause des projets gratuits](https://supabase.com/docs/guides/platform/project-pausing),
  [régions](https://supabase.com/docs/guides/platform/regions), [conformité RGPD](https://supabase.com/docs/guides/security/gdpr-compliance),
  [clés d'API](https://supabase.com/docs/guides/api/api-keys), [migration vers les nouvelles clés](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys),
  [sécuriser les Edge Functions](https://supabase.com/docs/guides/functions/auth), [clés de signature JWT](https://supabase.com/docs/guides/auth/signing-keys),
  [SMTP personnalisé](https://supabase.com/docs/guides/auth/auth-smtp), [limites de débit](https://supabase.com/docs/guides/platform/rate-limits),
  [mise en production](https://supabase.com/docs/guides/deployment/going-into-prod),
  [performances de RLS](https://supabase.com/docs/guides/troubleshooting/rls-performance-and-best-practices-Z5Jjwv).
- Stripe : [tarifs (France)](https://stripe.com/fr/pricing), [tarifs de Billing](https://stripe.com/fr/billing/pricing),
  [changement des périodes d'abonnement (API 2025-03-31.basil)](https://docs.stripe.com/changelog/basil/2025-03-31/deprecate-subscription-current-period-start-and-end),
  [résiliation « en 3 clics » en France](https://stripe.com/fr-lu/resources/more/3-click-contract-cancellation-requirement-for-businesses-france).
- Droit : [résiliation en ligne (Service-public)](https://entreprendre.service-public.gouv.fr/actualites/A16599),
  [droit de rétractation (Service-public)](https://www.service-public.gouv.fr/particuliers/vosdroits/F10485),
  [commerce en ligne : règles](https://entreprendre.service-public.gouv.fr/vosdroits/F23455),
  [bouton de rétractation : transposition française (Hogan Lovells)](https://www.hoganlovells.com/en/publications/transposition-under-french-law-of-the-eu-mandatory-withdrawal-button-for-online-sales),
  [guichet unique de TVA (impots.gouv.fr)](https://www.impots.gouv.fr/professionnel/suis-je-concerne-0).
