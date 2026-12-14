# Plan d'intégration Angular (`store`) ↔ API Strapi

> Statut : **première itération implémentée** (couche d'accès aux données, config, CORS). Décisions : checkout inchangé (reste local) ; périmètre = catalogue, blog, pages, réglages (lecture publique). Pages Angular non encore rebranchées (voir §9).

## 1. Constats

### Strapi (`./strapi`)
- Strapi **5.63.0**, Node ≥ 22, SQLite par défaut (`better-sqlite3`), plugin `users-permissions` (JWT en mode `refresh`, session `httpOnly`).
- `config/api.ts` : `maxLimit: 100`, `defaultLimit: 25`, `strictParams: true` (bon).
- Types de contenu : `product`, `category`, `blog`, `blog-category` (draft & publish), `page`, `setting` (single type), `order`.
- Routes **personnalisées** (pas les routes core) :
  - Lecture publique via `auth: false` : `GET /products(/:id)`, `/categories`, `/blogs`, `/blog-categories`, `/pages`, `/setting`.
  - Écriture et **toutes** les routes `order` : `auth: {}` (JWT users-permissions requis).
- `products` : réponse enrichie (prix effectif, produits liés fusionnés), pagination maison `{page,pageSize,pageCount,total}`, filtre `_q` et `categoryDocumentId` ; `findOne` accepte id numérique ou **slug**.
- CORS (`config/middlewares.ts`) : `headers: '*'`, origines par défaut `localhost:5173/4173` (admin) — **4200 (Angular) absent**.
- `nginx.conf` : reverse proxy `/api/`, rate limiting, en-têtes de sécurité, HTTPS commenté ; `/api/auth/local` limité à 3 req/min.
- `.env` non versionné (OK) ; clés `*.pem` ignorées par git.

### Angular (`./store`)
- Angular **21.2**, standalone, signals, lazy routes, Vitest, **aucune dépendance HTTP utilisée** : pas de `provideHttpClient`, pas de `HttpClient`, pas de dossier `environments`, pas de proxy.
- Données **100 % statiques** : `src/app/data/*.ts` (produits, catégories, blog, FAQ, légal). Modèles UI : prix en **chaînes** (`'74 DT'`), pas `priceCents`.
- Panier, favoris, dernière commande : `localStorage` (`cart.service.ts`, `wishlist.service.ts`), prévus pour être « remplacés par une API ».
- Route produit actuelle `/produit` sans paramètre ; pas d'authentification client ni de comptes.

## 2. Risques / points d'attention
1. **Commande anonyme impossible en l'état** : `POST /orders` exige un JWT. Un token d'API Strapi embarqué dans Angular serait un **secret exposé** → interdit.
2. **Ne jamais faire confiance aux prix envoyés par le navigateur** : le total de la commande doit être recalculé côté serveur à partir des produits en base.
3. `auth: false` **contourne les permissions Rôles & Permissions** : l'exposition publique dépend uniquement du code des contrôleurs (champs renvoyés, filtre `isActive`, brouillons). À auditer : ne renvoyer que les contenus publiés/actifs aux anonymes, aucun champ interne.
4. CORS trop permissif (`headers: '*'`) et origine Angular manquante.
5. `X-XSS-Protection` obsolète et CSP nginx (`script-src 'unsafe-inline'`) à durcir ; HTTPS non activé en prod ; `strapi::poweredBy` révèle la techno.
6. Contenu riche (`page.content` richtext, `blog.content` blocks) : **XSS** si injecté en `innerHTML` sans sanitisation (Angular sanitise par défaut ; ne jamais utiliser `bypassSecurityTrust*`).
7. Images : champs `image`/`images` = chaînes (chemins `/uploads/...`), pas des médias Strapi → il faut préfixer l'origine de l'API.
8. Anti-spam/abus sur la création de commandes (rate limit, validation, honeypot/captcha).

## 3. Architecture cible

```
store/src/
  environments/environment.ts, environment.development.ts   (apiUrl non secret)
  app/core/api/
    api-config.ts          InjectionToken API_BASE_URL
    api.interceptor.ts     préfixe baseUrl, Accept JSON, withCredentials désactivé (public)
    error.interceptor.ts   HttpErrorResponse -> ApiError normalisée (sans log de données perso)
    strapi.types.ts        types bruts Strapi (StrapiList<T>, StrapiPagination)
    strapi-query.ts        builder typé des paramètres (filters/sort/pagination/fields/populate)
    strapi-mappers.ts      DTO Strapi -> modèles UI (priceCents -> "74 DT", URL images)
  app/core/data/           ProductsApi, CategoriesApi, BlogApi, SettingsApi (services providedIn root)
  app/pages/**             composants consomment signals (data/loading/error) — aucun HttpClient direct
```
- Séparation : **composant → service de données → HttpClient + mappers**. Les composants ne connaissent pas Strapi.
- Chargement/erreur : un petit utilitaire `resource`-like (Angular `httpResource`/`rxResource` ou signals `{status,data,error}`) → états `loading | success | error` affichés par la page.
- Paramètres : `StrapiQuery` produit `HttpParams` (`filters[...]`, `pagination[page]`, `pagination[pageSize]`, `sort`, `_q`), valeurs encodées par `HttpParams` (pas de concaténation de chaînes). `pageSize` plafonné à 100 (comme `maxLimit`).
- Transformation : mappers purs et testés ; les types Strapi ne sortent pas de `core/api`.
- Dev : `proxy.conf.json` (`/api`, `/uploads` → `http://localhost:1337`) → même origine, **pas de CORS en dev**. Prod : nginx sert Angular et proxifie `/api` → même origine, `apiUrl = '/api'`.

## 4. Modèle de sécurité

| Accès | Mode | Détails |
|---|---|---|
| Catalogue, catégories, blog, pages, paramètres | Public lecture seule, **sans token** | GET uniquement, aucun secret dans Angular |
| Commande (checkout) | **Public contrôlé** via endpoint dédié | voir §5 |
| Comptes clients (hors périmètre initial) | JWT users-permissions | refresh token en cookie `httpOnly; Secure; SameSite`, access token **en mémoire**, jamais `localStorage` ; CSRF à traiter si cookies |
| Admin / écriture | Interdit depuis `store` | uniquement via `admin` + JWT |

Règles : aucun API token Strapi dans le bundle ; rôle **Public** limité à `find/findOne` des types listés ; aucun accès Public à `order`, `upload`, `users-permissions` ; `console.*` sans données perso/tokens ; CORS strict ; HTTPS + HSTS en prod ; rate limiting nginx ; CSP sans `unsafe-inline` pour scripts si possible.

## 5. Décision à valider : création de commande
- **Option A (recommandée)** : route Strapi dédiée `POST /api/checkout` (`auth: false`) qui **valide le payload** (schéma strict, quantités bornées), **recalcule prix/totaux depuis la base**, force `orderStatus='pending'`, ignore tout champ non prévu, rate limit nginx (zone `login`-like) + honeypot ; retourne uniquement l'identifiant/numéro de commande. Pas de token côté navigateur.
- Option B : backend/BFF séparé détenant un API token à droits minimaux (plus lourd, nouveau service).
- Option C : comptes clients obligatoires (JWT) — plus de friction.

## 6. Changements prévus (première itération minimale)
**Angular**
1. `environments/*` + `fileReplacements` dans `angular.json`, `proxy.conf.json` + option `proxyConfig` du serveur de dev.
2. `provideHttpClient(withFetch(), withInterceptors([api, error]))` dans `app.config.ts`.
3. `core/api/*` et `core/data/{products,categories,settings}.api.ts` avec mappers + tests Vitest (mappers, builder de requête, intercepteur d'erreur).
4. Branchement **progressif et non destructif** : catalogue/produit/accueil lisent l'API avec repli sur les données statiques actuelles tant que l'API est indisponible (écran de chargement/erreur), sans toucher au panier/favoris (`localStorage`).
5. Le checkout reste local tant que l'option §5 n'est pas validée.

**Strapi** (minimal, après accord)
1. `CORS_ORIGIN` : ajouter l'origine Angular ; restreindre `headers`/`methods` ; retirer `poweredBy`.
2. Audit des contrôleurs publics (`isActive`, publié uniquement, champs exposés).
3. (Option A) route/contrôleur `checkout`.
4. nginx : servir `store`, proxy `/api` et `/uploads`, CSP durcie, HTTPS/HSTS.

## 7. Vérifications prévues
`ng build`, `ng test` (Vitest), `strapi build`/démarrage, `curl` des endpoints publics (200) et des endpoints protégés sans token (401/403), test CORS (`Origin` autorisée/non autorisée), recherche de secrets dans `dist/` du store.

## 8. Informations à confirmer
1. Option de commande : A / B / C ?
2. URL(s) de production (front et API) et présence d'HTTPS.
3. Comptes clients nécessaires (connexion, historique) maintenant ou plus tard ?
4. Faut-il remplacer **toutes** les données statiques (catalogue, blog, FAQ, légal) ou seulement catalogue/catégories/produit dans cette première itération ?
5. Les produits/catégories de Strapi doivent-ils respecter les slugs actuels du front (`salon`, `canapes`, …) ?

## 9. Reste à faire
- Rebrancher les pages (catalog, product, home, log*, legal, contact, ooter) sur CatalogApi/BlogApi/ContentApi via load() : exige d'aligner les slugs de catégories Strapi (ex. ccessories) avec ceux du front (salon, canapes) ou de migrer le contenu Strapi.
- Strapi : filtrer isActive pour les anonymes sur products, categories, logs (seules les pages le font) ; produits dupliqués créés isActive:false sont aujourd'hui publics.
- Prod : nginx (front + proxy /api, /uploads), HTTPS/HSTS, CSP durcie, CORS_ORIGIN explicite.
- Checkout sécurisé (option A) à traiter séparément.

## 10. Migration du contenu Strapi (fait)
- data/storefront-catalog.json (généré depuis les données statiques d'Angular) + strapi/src/utils/migrate-storefront-catalog.ts, exécuté une seule fois au démarrage (clé storefront-catalog-migration-v1) : 39 catégories (8 racines + sous-catégories) et 19 produits upsert par slug, images en /assets/img/product/N.png.
- Catégories/produits hérités de l'import initial absents de la boutique : désactivés (isActive=false), non supprimés. Testé sur une copie de la base ; sauvegarde .tmp/before-storefront-catalog-*.db.
- Non migrés : blog (déjà dans Strapi, contenu différent), pages légales (cgv, garantie, confidentialite).
