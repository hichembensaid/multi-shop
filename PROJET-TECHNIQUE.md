# Projet « L'Art du Meuble » — Description technique

> Document de synthèse à soumettre à un assistant IA (ChatGPT, etc.) pour discuter d'évolutions.
> Généré le 16 décembre 2026 à partir du code réel du dépôt (monorepo `multi-shop`).

---

## 1. Vue d'ensemble

Plateforme e-commerce **multi-applications** pour la vente de meubles (marché tunisien, devise DT, français). Le dépôt contient **3 applications indépendantes** dans un même monorepo, sans tooling monorepo (chaque app a son propre `package.json` et `npm install` séparé) :

```
multi-shop/
├── strapi/    → Backend : API REST, CMS, authentification, médias (Strapi 5, TypeScript)
├── store/     → Frontend boutique : Angular 21, SSR, standalone + signals
├── admin/     → Backend commercial sur-mesure : React 18 + Vite (pas le panel Strapi)
├── data/      → Données JSON de référence / import (produits, catégories, pages, blog)
├── plan/      → Notes de plan d'intégration Angular ↔ Strapi
└── *.md       → Docs : ARCHITECTURE-ADMIN-STRAPI.md, DEPLOYMENT.md, VPS-OVH-DEPLOIEMENT.md
```

**Point clé** : l'admin n'est **pas** l'admin Strapi. C'est une interface React maison (palette verte, DM Sans/Georgia, icônes Lucide) qui consomme l'API Strapi via les routes `/api/manage/*` protégées par JWT (Users & Permissions). Le panel Strapi natif reste accessible mais n'est pas l'outil quotidien.

```mermaid
graph LR
    A[Admin React + Vite<br/>port 5173 / statique] -->|JWT /api/manage/*| S[Strapi 5<br/>port 1337]
    B[Store Angular SSR<br/>port 4200 / 4000] -->|REST public /api/storefront/*, /api/home...| S
    S --> DB[(SQLite dev<br/>PostgreSQL prod)]
    N[Nginx 80/443] --> A
    N --> B
    N --> S
```

---

## 2. Stack technique par application

### 2.1 `strapi/` — Backend (nom interne `art-meuble`)

| Élément | Valeur |
|---|---|
| Framework | **Strapi 5.66** (TypeScript, Node ≥ 22) |
| DB | SQLite (`better-sqlite3`) en dev, **PostgreSQL** (`pg`) en prod — config pilotée par `DATABASE_CLIENT` |
| Auth | Plugin `@strapi/plugin-users-permissions` (JWT, rôles) |
| Médias | Upload natif Strapi + **sharp** (optimisation/redimensionnement d'images) |
| Riche | `markdown-it`, champs `blocks`/`richtext` |

**Content types** (`src/api/`) :

- **`product`** (collection, draft & publish) : `externalId`, `slug` (uniques), `title`, `description` (blocks), SEO (`metaTitle`, `metaDescription`), `image` (string) + `images` (json), `tags` (json), `stockStatus` (enum in_stock/out_of_stock/pre_order), `stockQuantity`, `isActive`, `variants` (json), prix en **centimes** (`priceCents`, `originalPriceCents`), `discountPercent`, `discountEndDate`, `promotion` (json), `rating` (json), `stock` (json), relations M2M vers `category` et auto-relations `relatedProducts`/`relatedBy`.
- **`category`** (collection) : arborescence catégories/sous-catégories (jusqu'à 3 niveaux d'URL), `isActive`, draft & publish.
- **`order`** (collection) : `externalId`, `checkoutRequestHash` (private, idempotence), `customer`/`shipping`/`items` (json), `subtotalCents`/`totalCents`, `paymentMethod` (paiement à la livraison), `orderStatus` (enum pending → delivered/cancelled), `statusHistory` (json), champs légaux TN : `fiscalId`, `cin` (regex 8 chiffres).
- **`blog`** + **`blog-category`** (collections, draft & publish, contenu riche en blocs).
- **`page`** (collection) : pages CMS éditoriales (routes dynamiques `/legal`, `/about`, slugs arbitraires).
- **`message`** (collection, sans draft & publish) : messages de contact avec `isRead` + route `PUT /api/messages/:documentId/read`.
- **`home`** (Single Type) : page d'accueil en 10 sections via composants répétables (`home/hero-slide`, `home/banner`, `home/intro`, `home/reassurance-item`, `shared.button`) + relations vers catégories et 4 sélections de produits (flash/populaires/meilleures ventes/spéciaux).
- **`setting`** (Single Type) : paramètres globaux du site (identité, coordonnées, horaires, réseaux sociaux, logo, favicon, devise, livraison).
- **`seo`** : gestion SEO globale.

**Routes personnalisées** (les routes core ne sont pas exposées telles quelles) :

- **Lecture publique** (`auth: false`, contrôleurs dédiés qui ne projettent que les champs nécessaires, publiés + actifs uniquement) : `GET /api/home`, `GET /api/setting`, `GET /api/storefront/categories`, `GET /api/storefront/products`, blog, pages, `POST /api/storefront/messages` (contact), checkout.
- **Gestion** (`/api/manage/*`, JWT + permissions Users & Permissions) : CRUD brouillon/publication pour home, produits, catégories, blog, pages, commandes, messages, setting, seo.
- **Cycle brouillon/publication explicite** : `GET/PUT /api/manage/home` (brouillon) + `POST /api/manage/home/publish`. Les contraintes obligatoires sont validées à la publication seulement (brouillons incomplets permis).

**Middlewares custom** (`src/middlewares/`) :

- `checkout-guard` : anti-abus création de commandes (quota IP, délai, concurrence).
- `contact-guard` : anti-spam contact — quotas IP + globaux, plafond 16 Kio, **challenge signé + proof-of-work à usage unique** (`GET /api/storefront/messages/challenge`), le tout avant le parsing du body.
- `noindex` : en-têtes noindex pour environnements non-prod.

**Sécurité déjà en place** : `api.ts` avec `maxLimit: 100`, `strictParams: true` ; nginx avec rate limiting (ex. `/api/auth/local` 3 req/min), en-têtes de sécurité ; `.env` non versionné ; prix **recalculés côté serveur** au checkout (jamais confiance au navigateur) ; `checkoutRequestHash` pour l'idempotence.

**Scripts utilitaires** (`scripts/`) : `generate-product-variants.cjs`, `optimize-existing-images.cjs`, `seed-home.cjs`, `replace-blog.cjs`, `update-site-seo.cjs`, import de produits avec pricing.

**Tests** (`tests/*.test.cjs`) : checkout, contact-protection, home, import-product-pricing, message, page-visibility, storefront-promotions (scripts node autonomes).

### 2.2 `store/` — Boutique (Angular 21)

| Élément | Valeur |
|---|---|
| Framework | **Angular 21.2**, standalone components, **signals**, lazy routes |
| Rendu | **SSR** (`@angular/ssr` + Express 5, `main.server.ts` / `server.ts`), build `dist/store/server/server.mjs` |
| Tests | **Vitest** (jsdom), `app.spec.ts`, `cart.service.spec.ts`, `strapi-client.spec.ts`, etc. |
| Slider | Swiper 12 |
| Dev | proxy `/api` → Strapi (`proxy.conf.json`) |

**Structure** : `src/app/core/` (services), `layout/`, `pages/`, `shared/`, `data/` (données de démo historiques, en cours d'abandon au profit de Strapi).

**Couche API** (`core/api/`) : `strapi-client.ts` (client HTTP générique), `strapi-query.ts` (construction de query strings Strapi), `strapi-mappers.ts` (DTO → modèles UI), `strapi.types.ts`, `api-config.ts` (apiUrl/mediaUrl via `environments/`).

**Services métier** (`core/`) : `cart.service.ts` (panier, localStorage), `wishlist.service.ts` (favoris, localStorage `lart-wishlist-v1`, **sans compte client**), `catalog-query.ts` (filtres/tri), `categories.service.ts` (cache 5 min, `reload()`), `site-seo.service.ts` + `SiteTitleStrategy` (métadonnées depuis Setting), `seo-jsonld.ts` (données structurées), `theme.service.ts`, `storefront-resolver.ts`.

**Routes boutique** (françaises, SEO-friendly) :

- `/` accueil, `/boutique`, `/boutique/:parent`, `/boutique/:parent/:second`, `/boutique/:parent/:second/:third` (arborescence catégories)
- `/produit` (fiche produit), `/panier`, `/commande` (checkout), `/commande-confirmee`
- `/favoris`, `/promotions`, `/recherche`, `/contact`, `/hors-ligne` (mode maintenance piloté par Setting)
- `/blog`, `/blog/:category`, `/blog/:category/:slug`
- Pages CMS dynamiques par slug (`:parent`, `:parent/:second`, …)

**État actuel fonctionnel** :

- **Pas de comptes clients** : panier/favoris en localStorage, commande anonyme (cash on delivery / paiement à la livraison).
- Checkout : le frontend envoie un panier, le serveur Strapi **recalcule les totaux** et valide ; hash d'idempotence.
- Notes/avis clients **désactivés volontairement** (placeholder éditorial « Un meuble pour sublimer votre interieur », filtres par note supprimés).
- Blog 100 % dynamique depuis Strapi (pagination serveur 12/page, pas de démo).
- Images : champs `image`/`images` = chaînes `/uploads/...` préfixées par l'origine API (pas des médias Strapi liés — héritage de l'import).

### 2.3 `admin/` — Back-office commerce (React 18 + Vite)

| Élément | Valeur |
|---|---|
| Framework | **React 18** + TypeScript + **Vite 6** (SPA statique) |
| Routage | react-router-dom 7 |
| Éditeur riche | **Slate** (slate/slate-react/slate-history) — `PageContentEditor` |
| PDF | **jspdf + jspdf-autotable** (génération de bons de livraison côté client) |
| Icônes | lucide-react |
| Auth | Login via `POST /api/auth/local` (JWT Users & Permissions), permissions par rôle Strapi |

**Écrans** (`src/pages/`) : Dashboard, Products, Categories, Blog, BlogCategories, Pages, Orders, Messages, Home (builder 10 sections), Seo, Settings.

**Architecture interne** : système générique « resource manager » (`adminModules.ts` déclaratif + `ResourceManager.tsx` + hooks `useResourceEntries`, `useResourceMutation`, `useResourceManagerState`) → un même composant pilote listes paginées/triées/filtrées + formulaires (composants `ProductFields`, `CategoryFields`, `BlogFields`, `OrderFields`, `PageFields`…). `api.ts` centralise les appels `/api/manage/*`.

**Fonctionnalités notables** : upload d'images vers la médiathèque native (`POST /api/upload`) avec association par ID ; relations produits envoyées en `{ set: [documentId] }` ; bons de livraison PDF téléchargeables par commande ; cycle brouillon → « Enregistrer et publier » avec confirmation ; messages contact avec marquage lu au détail.

---

## 3. Données & conventions transverses

- **Prix en centimes** (`priceCents`, integer) partout côté API ; formatage en DT (dinar tunisien) côté Angular. Le suffixe devise vient de `setting`.
- **Identifiants doubles** : `documentId` Strapi (API) + `externalId` unique (import/historique). `findOne` produit accepte id numérique ou **slug**.
- **Pagination maison** côté storefront : `{ page, pageSize, pageCount, total }`.
- **Visibilité** : un contenu n'est visible en boutique que si `published && isActive` (et parent visible pour les catégories).
- Le dossier `data/*.json` + schémas JSON (`products.schema.json`, etc.) = source d'import historique (script `import-product-pricing`).
- `model-dashbord-html` : maquette HTML Sneat d'inspiration, non importée.
- **Multi-site (store)** : le site est choisi d'après le host (domaine ou sous-domaine), découverte automatique des dossiers `store/src/app/sites/<id>/index.ts` par `store/scripts/generate-sites.mjs` (lancé avant start/build/test). Un hôte sans site (ex. `localhost:4200`) affiche une page vide et n'appelle pas l'API. Un site = un dossier `store/src/app/sites/<id>/` : `index.ts` (SiteDefinition : domaines, styles, `config` pour les textes du footer) et `styles/` (CSS servies sur `/sites/<id>/styles/*.css` via l'entrée `assets` de `angular.json`). Les templates `home` et `footer` sont génériques (`pages/home/`, `layout/footer/`) ; une surcharge de composant reste possible via `views` (repli sur `DEFAULT_VIEWS`). Nouveau site : `npm run site:new -- <id> ...` (copie `sites/_template`), `npm run site:check -- <id>`, puis `npm run site:import -- <chemin du seed>` côté strapi (voir `store/src/app/sites/SITE-GUIDE.md`) ; CSS partagé dans `sites/_core/styles/` (servi sur `/sites/_shared/`), seul `styles/tokens.css` est propre au site ; aucun autre fichier à modifier. Vues surchargeables : `footer` et `home` ; pour en ajouter, étendre `SiteViewName` et `DEFAULT_VIEWS`.

---

## 4. Infrastructure & déploiement (prod)

- **VPS OVH** Ubuntu 24.04, Nginx (80/443, Let's Encrypt), **PM2** (`ecosystem.config.cjs` pour Strapi et store-SSR), PostgreSQL local.
- Topologie : `www.` → Angular SSR (127.0.0.1:4000), `api.` → Strapi (127.0.0.1:1337) + `/uploads/`, `admin.` → fichiers statiques `admin/dist`.
- Domains actuels : `lart-du-meuble.tn` (codés dans `store/environments`, `ecosystem.config.cjs`, CORS Strapi — à garder cohérents).
- SSR : anti-SSRF via `SSR_ALLOWED_HOSTS`, `API_ORIGIN` interne, `SITE_URL` pour canonical/og/JSON-LD.
- Nginx : rate limiting, en-têtes de sécurité, `/api/auth/local` limité à 3 req/min.
- Zonage : `Africa/Tunis`.

---

## 5. Limites connues / dettes techniques (auto-identifiées dans le code et les docs)

1. **Pas de comptes clients** : pas d'auth boutique, pas d'historique de commandes client, pas de wishlist synchronisée multi-appareils (localStorage only).
2. **Pas de paiement en ligne** : uniquement paiement à la livraison. Aucune intégration (Konnect, ClicToPay, Stripe…) ni webhook de statut de paiement.
3. **Images produits = chaînes** (`/uploads/...`) et champs `json` (`variants`, `images`, `tags`, `promotion`, `rating`, `stock`) au lieu de vrais médias/relations/composants Strapi typés → pas de validation de schéma sur ces JSON, pas de rendu alternatif automatique.
4. **Pas de stock décrémenté transactionnellement** à la commande (à vérifier/renforcer) ; `stockQuantity` déclaratif.
5. **Multi-instance limité** : quotas contact/checkout en mémoire (non partagés Redis), sessions PM2 single-instance.
6. **CSP nginx** encore permissif (`script-src 'unsafe-inline'`), `X-XSS-Protection` obsolète.
7. **Contenu riche** : risque XSS si `innerHTML`/`bypassSecurityTrust` était utilisé (Angular sanitize par défaut — à maintenir).
8. **Pas de search engine dédié** : recherche via `_q` LIKE de Strapi (pas de typo-tolerance, facets limitées).
9. **Pas d'observabilité** : pas de Sentry/logs structurés/metrics ; tests = scripts node ad-hoc, pas de CI.
10. **Pas de tooling monorepo** (pas de workspaces npm/turborepo) — installations et versions dupliquées.
11. **Admin** : permissions héritées du rôle Strapi (les routes message sont accordées aux rôles ayant `order.find` au démarrage) — granularité à expliciter ; pas de 2FA.
12. **SEO** : sitemap, hreflang, images next-gen automatisées partiellement (script sharp manuel).

---

## 6. Pistes d'évolution à discuter

### Produit / métier
- **Comptes clients** (auth boutique Strapi users-permissions, historique commandes, wishlist sync) — ou rester guest-only assumé ?
- **Paiement en ligne** : intégration **Konnect / ClicToPay / Paymee** (Tunisie) avec webhooks + réconciliation, en gardant le paiement à la livraison.
- **Gestion de stock réelle** : décrément transactionnel au checkout, seuils d'alerte, réapprovisionnement, précommandes (`pre_order` existe déjà dans l'enum).
- **Avis clients vérifiés** (le champ `rating` json existe, désactivé volontairement — modèle à redéfinir).
- **Promotions** avancées (codes promo, remises par catégorie, le champ `promotion` json est embryonnaire).
- **Multi-boutique / multi-marque** (nom du repo « multi-shop » — l'ambition est-elle là ? isolation par shop ID ?).

### Technique
- **Typage des JSON** : migrer `variants`, `images`, `promotion`, `stock` vers des **composants Strapi** (validés, typés, migrables) et les images vers des **médias liés**.
- **CI/CD** : GitHub Actions (lint + tests strapi/store/admin + build + déploiement PM2 via SSH).
- **Workspaces npm** à la racine pour unifier les dépendances.
- **Recherche** : Meilisearch (plugin Strapi) ou au moins facets + synonymes.
- **Cache** : HTTP cache/CDN (Cloudflare) sur les routes storefront, invalidation à la publication ; cache SSR partiel.
- **Redis** pour les quotas/anti-spam partagés si multi-instance.
- **Observabilité** : Sentry (Angular + Strapi), logs structurés, uptime monitoring.
- **Durcissement** : CSP stricte (nonce), suppression `X-XSS-Protection`, 2FA admin, rotation des secrets.
- **PWA** (le store Angular s'y prête : offline `/hors-ligne` existe déjà).
- **Internationalisation** (fr pour l'instant — arabe/en à prévoir ?) et **devise** multi.

### QA
- Passer les tests Strapi sur une vraie suite (Jest/Vitest + supertest) et **couvrir le checkout** (idempotence, recalcul prix, stock concurrent).
- Tests E2E (Playwright) sur les parcours catalogue → panier → commande.

---

## 7. Commandes utiles

```bash
# Dev
cd strapi && npm run develop      # API + panel : http://localhost:1337
cd store  && npm start            # Angular SSR dev : http://lartdumeuble.localhost:4200 (proxy /api)
cd admin  && npm run dev          # Admin React : http://localhost:5173 (proxy Vite /api)

# Build prod
cd strapi && npm run build
cd store  && npm run build:prod   # puis PM2 : pm2 start ecosystem.config.cjs --env production
cd admin  && npm run build:prod   # fichiers statiques dans admin/dist

# Tests
cd store  && npm test                                   # Vitest
node strapi/tests/checkout.test.cjs                     # scripts de test Strapi
```

---

*Ce document reflète l'état du dépôt au 2026-12-16. Les fichiers sources, schémas Strapi et `package.json` restent la référence en cas de doute.*
