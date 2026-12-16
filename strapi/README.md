# 🚀 Getting started with Strapi

Strapi comes with a full featured [Command Line Interface](https://docs.strapi.io/dev-docs/cli) (CLI) which lets you scaffold and manage your project in seconds.

## Initial product prices

Product imports (initial JSON, storefront catalog and PrestaShop) fill a missing
`originalPriceCents` with `priceCents`, set `discountPercent` to `0` and clear
`discountEndDate`. Existing initial prices and their discounts are preserved,
including a valid zero price.

At startup, a transactional, idempotent repair applies the same rule to existing
products with a final price. Drafts and published versions are repaired separately
without publishing pending edits. Products without a final price are not repaired.
Back up the database before deployment and restart Strapi to apply the repair.

From `strapi`, validate with:

```powershell
npx tsc --incremental false
node --test tests\import-product-pricing.test.cjs
```

## Dynamic promotions

The storefront `/promotions` page reads the public catalog with
`GET /api/storefront/catalog?promotions=true`. It includes only published, active
products in visible categories, with a positive discount, a future discount end
date and a final price strictly below the initial price. Expired discounts and
identical prices are excluded before filtering, sorting, counting and pagination.

Manage the initial price, discount and future end date in the product editor,
then publish the product. No separate promotions list or demonstration products
are used. Category, price, rating and search filters stay on `/promotions`;
product links lead to the real catalog detail. Empty results and API errors are
shown explicitly, with a retry action for errors.

## Shop name migration

The commerce bootstrap runs `migrateShopBrand` after the initial content imports.
It replaces the previous shop name with `L'Art du Meuble Office` in explicitly
selected editorial and SEO fields of products, categories, blogs, blog
categories, pages and site settings, including structured rich text.

The migration updates stored drafts and published versions independently,
without publishing pending edits. It does not change slugs, identifiers,
relations, prices, media paths, publication dates or contact details. All updates
and the `shop-brand-office-v1` completion marker in the commerce core store are
transactional. Existing Office names are preserved; completed migrations are
skipped on subsequent starts.

Back up the target database before deploying this bootstrap change. The local
development database was backed up separately before applying it. Production
data is only migrated when this code is deployed and Strapi starts there.
Future imports or manual edits must use the new name; this is a one-time content
migration, not a rewrite of arbitrary API responses.

## Remplacement explicite du blog

Les fichiers `..\data\blog-categories.json` et `..\data\blogs.json` contiennent
deux catégories et quatre articles originaux en français sur le mobilier, avec
deux articles par catégorie. Ils servent aussi à l'import initial des nouvelles
installations. Les images réutilisent les fichiers produits locaux existants.

Sur l'instance locale SQLite déjà initialisée, avec Strapi accessible sur
`http://localhost:1337`, depuis le dossier `strapi` :

```powershell
node .\scripts\replace-blog.cjs --verify
node .\scripts\replace-blog.cjs --replace --backup-dir "C:\chemin\vers\sauvegardes"
```

**`--replace` est destructif : tous les articles et catégories du blog,
brouillons et versions publiées, sont remplacés.** Une sauvegarde JSON datée
des anciennes versions et de leurs relations est écrite et relue avant toute
suppression. Elle permet une restauration manuelle avec le Document Service
(recréer les catégories avant les articles et remapper leurs `documentId`).
Gardez ce fichier hors du dépôt et accessible uniquement aux personnes autorisées.

Le script utilise le Document Service dans une transaction et initialise
uniquement les métadonnées de Strapi 5.63 : aucun bootstrap, import global,
migration de schéma ou contrôleur HTTP de suppression n'est exécuté. Aucun
fichier média n'est supprimé. Les tables sans lien avec le blog sont contrôlées
par empreinte avant validation de la transaction. Évitez les écritures
administratives concurrentes pendant cette maintenance. Les nouvelles données
sont publiées ; les listes publiques, le filtre `categoryDocumentId`, chaque
détail par slug et les images sont vérifiés après validation. `--verify` effectue
uniquement ces contrôles publics, sans connexion à la base ni écriture.

## Page content editor

Pages use Strapi's native Rich Text (Blocks) editor for the `content` field.
The database migration converts existing Markdown to blocks before schema
synchronization; initial page imports also convert Markdown. Back up the database
before deployment, then restart Strapi to apply the migration and load the editor.
The pages API now returns `content` as a blocks array, like blog content.
The separate commerce admin also provides a visual editor for pages and saves
the same structured blocks, preserving formatting and existing images.

Public page reads (`GET /api/pages` and `/api/pages/:id`) only expose active
pages. The commerce admin uses `GET /api/manage/pages` and
`/api/manage/pages/:id`, which include inactive pages and require the existing
`api::page.page.update` permission. Strapi authenticates these management reads
normally, so an expired access token returns 401 and the admin can refresh its
session instead of silently receiving a public, filtered list.
The Vite admin proxy forwards the user's Authorization header unchanged; it
does not inject a shared Strapi API token.

`GET /api/pages/navigation` is public and returns `{ data: ["slug", ...] }` for
all active pages, ordered by slug, with no content or pagination. Its fixed
projection and active filter ignore caller query parameters. The storefront
uses it to hide links to inactive CMS pages throughout its navigation and content.

## Single Type Home : page d'accueil

### Structure retenue

`src\api\home\content-types\home\schema.json` définit le Single Type **Home**
avec **Draft & Publish**. Les textes sont séparés des sélections de produits.
Il n'existait aucun composant Strapi dans cette application : cinq composants
sont ajoutés, dont `shared.button`, réutilisé pour les boutons éditoriaux et les termes populaires.
Pas de Dynamic Zone ni de JSON libre : chaque section possède un formulaire
structuré dans le Content Manager natif.

Le modèle existant `api::product.product` est conservé sans modification :
ses prix en centimes, remises, médias stockés sous forme de chemins, catégories
et états de stock restent la source de vérité. Les images éditoriales utilisent
au contraire la **médiathèque Strapi**, plus simple à administrer ; aucune
image de produit n'est dupliquée dans Home.

| Champ de Home | Type | Obligatoire à la publication | Validation |
| --- | --- | --- | --- |
| `popularTerms` (Termes populaires) | Composant répétable `shared.button` | Non | Liste vide autorisée ; libellé et lien obligatoires pour chaque terme publié ; ordre éditorial |
| `homeIntro` | Composant unique `home.intro` | Oui | Champs ci-dessous |
| `heroSlides` | Composant répétable `home.hero-slide` | Oui | Au moins un slide ; ordre éditorial |
| `reassuranceItems` | Composant répétable `home.reassurance-item` | Non | Liste vide autorisée ; ordre éditorial |
| `banner` | Composant unique `home.banner` | Oui | Champs ci-dessous |
| `categories` (Nos catégories) | Relation unidirectionnelle `manyToMany` vers Category | Non | Catégories existantes, liste vide autorisée |
| `flashProducts` (Offres spéciales) | Relation unidirectionnelle `manyToMany` vers Product | Non | Produits existants, liste vide autorisée |
| `popularProducts` | Relation unidirectionnelle `manyToMany` vers Product | Non | Produits existants, liste vide autorisée |
| `bestSellers` | Relation unidirectionnelle `manyToMany` vers Product | Non | Produits existants, liste vide autorisée |
| `featuredProducts` | Relation unidirectionnelle `manyToMany` vers Product | Non | Produits existants, liste vide autorisée |

Ces relations multiples sont indépendantes : un produit peut apparaître dans
plusieurs sélections et n'a pas besoin d'un champ inverse. Elles correspondent
à des **sélections manuelles**, pas à un calcul automatique des ventes ou de la
popularité. Aucun nouveau modèle de produit n'est créé. Aucun plafond arbitraire
n'est imposé aux listes ; privilégier des sélections courtes pour la page d'accueil.

### Champs des composants

Les textes sont du texte brut, pas du HTML. Les textes obligatoires doivent
contenir au moins un caractère non blanc. Les contraintes de publication sont
validées par Strapi ; les brouillons peuvent rester incomplets selon le
fonctionnement natif de Draft & Publish.

**`shared.button`**, réutilisé pour les boutons de l'introduction, des slides
et de la bannière ainsi que pour les termes populaires :

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| `label` | string | Oui | 1 à 80 caractères, non blanc |
| `link` | string | Oui | Maximum 2048 caractères ; chemin interne commençant par `/` ou URL `http://` / `https://` avec hôte |

Exemples : `/boutique`, `/boutique?cat=salons#collection`,
`https://exemple.com/collection`. Les chemins relatifs sans `/`, liens `//`,
espaces, antislashs et autres protocoles ne sont pas acceptés. L'existence de
la route ou du site cible reste à vérifier par l'éditeur.

**`home.intro`** :

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| `eyebrow` | string | Oui | Non blanc, maximum 120 caractères |
| `title` | string | Oui | Non blanc, maximum 200 caractères ; affiché en h1 |
| `description` | text | Oui | Non blanc, maximum 1000 caractères |
| `primaryButton` | Composant unique `shared.button` | Oui | Libellé et lien obligatoires |
| `secondaryButton` | Composant unique `shared.button` | Oui | Libellé et lien obligatoires |

**`home.hero-slide`** :

| Champ | Type | Obligatoire | Validation / défaut |
| --- | --- | --- | --- |
| `tone` | enumeration | Oui | `sand`, `clay`, `stone` ; défaut `sand` |
| `eyebrow` | string | Oui | Non blanc, maximum 120 caractères |
| `title` | string | Oui | Non blanc, maximum 200 caractères |
| `text` | text | Oui | Non blanc, maximum 1000 caractères |
| `button` | Composant unique `shared.button` | Oui | Devient `cta` et `ctaLink` côté Angular |
| `image` | media, image unique | Oui | Médiathèque, uniquement les images |
| `alt` | string | Oui | Non blanc, maximum 250 caractères |
| `width` | integer | Oui | Entier supérieur ou égal à 1, en pixels |
| `height` | integer | Oui | Entier supérieur ou égal à 1, en pixels |
| `priority` | boolean | Oui | Défaut `false` |

Saisir des dimensions correspondant au ratio du visuel pour éviter les décalages
de mise en page. Mettre de préférence `priority=true` sur le premier slide :
le front applique `fetchpriority="high"` et `loading="eager"` ; les autres
images sont chargées avec `loading="lazy"`. Un seul slide est autorisé et
fonctionne sans nécessiter plusieurs images. Plusieurs images prioritaires
restent possibles, mais sont déconseillées pour les performances.

**`home.reassurance-item`** :

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| `icon` | string | Oui | Maximum 80 caractères ; classe unique au format `ti-*` (lettres minuscules, chiffres et tirets) |
| `title` | string | Oui | Non blanc, maximum 120 caractères |
| `text` | text | Oui | Non blanc, maximum 500 caractères |

Exemples d'icônes : `ti-truck-delivery`, `ti-headset`, `ti-tools`. La validation
contrôle la syntaxe ; choisir une icône présente dans Tabler Icons du storefront.

**`home.banner`** :

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| `eyebrow` | string | Oui | Non blanc, maximum 120 caractères |
| `title` | string | Oui | Non blanc, maximum 200 caractères ; affiché en h2 |
| `description` | text | Oui | Non blanc, maximum 1000 caractères |
| `button` | Composant unique `shared.button` | Oui | Libellé et lien obligatoires |
| `image` | media, image unique | Oui | Médiathèque, uniquement les images |
| `alt` | string | Non | Maximum 250 caractères ; vide pour une image décorative |

Les dimensions de la bannière proviennent du média uploadé. Son image est
chargée paresseusement. Le texte alternatif local au composant permet de
réutiliser le même média dans des contextes différents.

### Gestion depuis l'administration commerce

Les routes suivantes utilisent le JWT Users & Permissions de l'utilisateur
(`Authorization: Bearer …`), jamais un jeton partagé ni un accès public :

| Route | Contrat |
| --- | --- |
| `GET /api/manage/home` | `{ data: Home }` entièrement peuplé, version **brouillon** ; `data: null` si absent |
| `PUT /api/manage/home` | Corps `{ data: { ...champs de Home } }` ; crée ou met à jour uniquement le **brouillon**, puis renvoie `{ data: Home }` |
| `POST /api/manage/home/publish` | Sans corps ; valide nativement et publie le brouillon, renvoie `{ data: Home }` publié ; 404 si absent |

Le GET et les réponses de sauvegarde incluent les boutons, les images de la
médiathèque (notamment leur **`id` numérique**) et les quatre sélections produits.
Les produits sélectionnés incluent leurs champs natifs et leurs catégories
avec le parent, sans filtre de visibilité imposé à l'administration.
Les paramètres `status`/`populate` du client ne peuvent pas modifier ces contrats.
Les trois réponses de gestion incluent `meta: { publishedAt: string | null }`,
date de la dernière version publique (ou `null` si jamais publiée).
Le `publishedAt` du brouillon reste `null` et ne doit pas servir à déduire
l'état de publication de la page.
Les champs inconnus, identifiants de composants, dates et auteurs sont ignorés
avant validation et sanitisation natives. Les brouillons incomplets restent
autorisés ; les contraintes obligatoires sont contrôlées à la publication.
Une sauvegarde ne change jamais la version visible sur `GET /api/home`.

Envoyer `image: 123` pour choisir un média, pas son URL ni son `documentId`.
Envoyer les relations produits comme tableaux de `documentId` pour remplacer
une sélection, par exemple `popularProducts: ["document-id-produit"]`.
La forme native `popularProducts: { set: ["document-id-produit"] }` est
également acceptée pour remplacer explicitement la sélection.
Utiliser `[]` pour vider une sélection ; omettre un champ pour le conserver.
`GET /api/upload/files` liste la médiathèque avec ses IDs et
`POST /api/upload` accepte un formulaire multipart `files`, renvoyant les IDs
natifs des médias créés. Ne pas supprimer une image encore utilisée par une
version publiée de Home.

#### Uploads par section et médiathèque

Le provider local range physiquement chaque média dans un sous-dossier de
`public/uploads/` (`product/`, `blog/`, `category/`, `setting/`, `home/`) selon le
paramètre `?mediaFolder=` ajouté par le back-office (`admin/src/api.ts`).
Le service upload enregistre aussi le dossier correspondant dans la
médiathèque Strapi (tables `upload_folders` / `files_folder_lnk`), donc les
dossiers et leurs fichiers apparaissent dans l'onglet Médias de l'admin.
Si des fichiers existent déjà sur disque sans être enregistrés en base
(reprise de données, imports manuels), exécuter depuis `strapi` :

```powershell
node .\scripts\register-uploads-library.cjs
```

Le script est idempotent : il crée les dossiers manquants, enregistre les
fichiers absents de la base et supprime les lignes dont le fichier a disparu
(les déclinaisons `thumbnail_`, `small_`, `medium_`, `large_` sont ignorées).

Au bootstrap, les rôles non publics possédant déjà la permission de mise à
jour des paramètres ou des produits reçoivent les trois permissions Home
(`manageFind`, `manageUpdate`, `publish`) et les permissions upload
`find`, `findOne`, `upload`. Aucun rôle client supplémentaire ne reçoit
ces droits. Les éventuels droits publics sur ces actions sont retirés.
Redémarrer Strapi après déploiement pour charger les routes et permissions.

### Remplissage local explicite de Home

Depuis `strapi`, après compilation (`npx tsc --incremental false`), exécuter :

```powershell
node .\scripts\seed-home.cjs --fill --backup-dir .\home-backups
node .\scripts\seed-home.cjs --verify --base-url http://localhost:1337
# Remplacer volontairement un Home existant et le publier :
node .\scripts\seed-home.cjs --fill --replace --backup-dir .\home-backups
```

Le remplissage préserve par défaut tout Home existant (idempotence). Avant
toute écriture, il sauvegarde les deux versions existantes avec leurs composants,
médias et relations dans `home-backups` (ignoré par Git). Le contenu éditorial
est extrait du Home original du dépôt parent (`git show HEAD:store/...`) :
introduction, trois slides, trois engagements et bannière. Les quatre fichiers
locaux du storefront sont ajoutés par le provider upload local et enregistrés
comme vrais médias Strapi avec IDs numériques ; le hash évite les doublons.
Les sélections utilisent uniquement les produits actuellement publiés, actifs
et appartenant à une catégorie visible, jamais les anciens produits fictifs.
La curation privilégie une variété de familles réelles : salons, salles à
manger, chambres, bureaux, rangement, chaises et tables, sans cartes dupliquées
entre sections lorsque le catalogue le permet. Ces listes sont des choix
éditoriaux manuels ; `bestSellers` n'est pas calculé depuis les ventes et ne
constitue pas une affirmation de classement commercial. Si une famille manque,
le script choisit des produits disponibles d'autres familles.

Le script SQLite charge uniquement les métadonnées puis utilise une transaction
Document Service, sans bootstrap global, synchronisation du schéma ou migration
sans rapport avec Home. Il contrôle l'empreinte des tables sans rapport avec
Home/médias/permissions et retire les nouveaux fichiers en cas d'échec.
Préparer les tables Home au préalable avec le démarrage normal de Strapi.
Éviter les écritures administratives concurrentes ; le script ne redémarre aucun
processus. `--verify` ne fait que lire l'API publique et vérifier les quatre
réponses image ; il n'écrit pas en base.

### API publique et intégration Angular

**`GET /api/home`** est une route publique en lecture seule, sans jeton.
Sa réponse utilise le format Strapi 5 plat `{ "data": { ... } }`.
Le contrôleur charge explicitement :

- `homeIntro.primaryButton` et `homeIntro.secondaryButton` ;
- `heroSlides.button` et `heroSlides.image` ;
- `reassuranceItems`, `banner.button` et `banner.image` ;
- les quatre relations produits avec les catégories et leur parent.

Il n'est donc pas nécessaire d'ajouter `populate=*`. Les paramètres du client
ne peuvent pas changer la projection ou demander un brouillon. Le contrôleur
lit uniquement la version **publiée** et renvoie **404** si elle n'existe pas.
Les produits et catégories doivent être actifs et publiés ; un produit sans
slug ou catégorie visible, ou dont la seule catégorie dépend d'un parent
inactif/non publié, est exclu. Le prix effectif est calculé avec le même helper
que le catalogue : une remise expirée ne reste pas affichée.

Dans `..\store\src\app\core\data\home.api.ts`, `HomeApi` récupère Home et mappe :

- les URLs des médias avec `API_CONFIG.mediaUrl` ;
- `button.label` / `button.link` vers `cta` / `ctaLink` des slides ;
- les produits vers les cartes existantes avec le mapper du storefront,
  les URLs hiérarchiques, les prix et la disponibilité ;
- l'image de bannière vers son URL et ses dimensions.

La page `..\store\src\app\pages\home\home.html` affiche désormais ces données.
Les liens internes utilisent `Router.parseUrl` afin de conserver paramètres
et fragments ; les liens HTTP(S) utilisent un lien HTML normal. L'ordre des
listes reçu de Strapi est conservé. Les sections facultatives vides sont
masquées. Le chargement et les erreurs sont visibles avec un bouton de nouvelle
tentative : aucun contenu de démonstration ne remplace silencieusement Home.

Le bloc **Termes populaires** se gère dans **Admin > Page d'accueil > Termes populaires**.
Ajouter, modifier, retirer et réordonner les couples `label` / `link`, puis enregistrer
et publier. Il s'agit de liens éditoriaux, indépendants des sélections de produits
et de catégories, réutilisant `shared.button` et ses validations. Exemple :
`{ "label": "Canapés", "link": "/boutique?cat=salon&sub=canapes" }`.
Préférer les liens internes sans hôte `localhost` pour fonctionner sur tous les
environnements. Le formulaire de recherche reçoit cette liste depuis Home et
l'affiche sous **Populaire :**, sans modifier la recherche de produits. Les
paramètres et fragments restent intacts ; les URL HTTP(S) sont également acceptées.
Une liste vide, absente ou nulle masque les termes et leur intitulé, pas le moteur
de recherche. Les Home existants démarrent avec cette liste vide : la renseigner
dans l'admin si le bloc doit être affiché. Aucun terme n'est imposé automatiquement.

Le bloc **Offres spéciales** utilise `flashProducts` et les cartes flash
existantes. Dans **Admin > Page d'accueil > Offres spéciales**, rechercher et
ajouter des produits comme pour **Produits populaires**, puis enregistrer et
publier. La sélection est manuelle et indépendante des autres listes ; aucune
remise n'est obligatoire. Une liste vide masque le bloc, sans produits fictifs.
La boucle du carrousel est désactivée si la sélection contient quatre produits
ou moins. La nouvelle relation est vide sur les Home existants : les remplir
depuis l'admin si ce bloc doit être affiché.

Le bloc **Nos catégories** utilise la relation `categories` vers le modèle
Category existant. Dans **Admin > Page d'accueil > Nos catégories**, rechercher
ou parcourir les catégories, les cocher et les réordonner, puis enregistrer et
publier Home. Les sous-catégories indiquent leur parent dans le sélecteur.
La requête de gestion peuple `categories.parent` et accepte
`categories: { set: ["documentId", ...] }`, comme les relations produits.

L'API publique charge les catégories actives et publiées, avec leur parent.
Les catégories sans slug et les branches dont le parent est inactif, non publié
ou n'est pas une catégorie principale sont exclues, conformément aux routes
du catalogue à deux niveaux. Le front conserve l'ordre de sélection, le nom
et l'icône (icône générique si absente) et crée les liens `/boutique/:categorie`
ou `/boutique/:parent/:sous-categorie`.
**Promotions** est une tuile front-end ajoutée une seule fois à la fin, liée
à `/promotions`, uniquement si au moins une catégorie est affichée.
Une sélection vide masque tout le bloc, y compris Promotions. Les Home existants
ont initialement cette nouvelle relation vide ; aucune sélection n'est imposée.

Les collections restent inchangées et hors du
périmètre de ce Single Type.

### Mise en service

1. Sauvegarder la base avant le déploiement et redémarrer Strapi pour charger
   les nouveaux schémas et composants. Aucun contenu existant n'est réécrit.
2. Dans le Content Manager natif Strapi, ouvrir **Single Types > Home**.
   Pour les rôles éditoriaux non super-admin, accorder les droits de lecture,
   création/modification et publication de Home ainsi que l'accès à la médiathèque
   et à la sélection des produits.
3. Saisir l'introduction et ses boutons, ajouter au moins un slide, uploader
   les images, puis remplir la bannière. Ajouter si nécessaire les engagements
   et sélectionner les produits dans les quatre relations.
4. Enregistrer le brouillon, vérifier les liens et textes alternatifs, puis
   **publier** Home. Les modifications ultérieures restent en brouillon jusqu'à
   une nouvelle publication.
5. Vérifier `GET /api/home`, puis la page d'accueil Angular.

Aucun Home n'est créé ou publié automatiquement : les médias et les sélections
réelles doivent être choisis par l'éditeur. Déployer/remplir Home avant de
basculer le storefront vers cette version, sinon il affichera le message
explicite « La page d'accueil n'est pas encore publiée ». L'admin commerce
React séparé propose aussi **Page d'accueil** pour éditer les sections et les
quatre sélections, enregistrer un brouillon et publier explicitement.

Tests ciblés depuis les dossiers respectifs :

```powershell
# strapi
npx tsc
node --test tests\home.test.cjs
# store
npm test -- --watch=false --include=src/app/core/data/home.api.spec.ts --include=src/app/core/data/storefront.api.spec.ts
```

### `develop`

Start your Strapi application with autoReload enabled. [Learn more](https://docs.strapi.io/dev-docs/cli#strapi-develop)

```
npm run develop
# or
yarn develop
```

### `start`

Start your Strapi application with autoReload disabled. [Learn more](https://docs.strapi.io/dev-docs/cli#strapi-start)

```
npm run start
# or
yarn start
```

### `build`

Build your admin panel. [Learn more](https://docs.strapi.io/dev-docs/cli#strapi-build)

```
npm run build
# or
yarn build
```

## ⚙️ Deployment

Strapi gives you many possible deployment options for your project including [Strapi Cloud](https://cloud.strapi.io). Browse the [deployment section of the documentation](https://docs.strapi.io/dev-docs/deployment) to find the best solution for your use case.

```
yarn strapi deploy
```

## 📚 Learn more

- [Resource center](https://strapi.io/resource-center) - Strapi resource center.
- [Strapi documentation](https://docs.strapi.io) - Official Strapi documentation.
- [Strapi tutorials](https://strapi.io/tutorials) - List of tutorials made by the core team and the community.
- [Strapi blog](https://strapi.io/blog) - Official Strapi blog containing articles made by the Strapi team and the community.
- [Changelog](https://strapi.io/changelog) - Find out about the Strapi product updates, new features and general improvements.

Feel free to check out the [Strapi GitHub repository](https://github.com/strapi/strapi). Your feedback and contributions are welcome!

## ✨ Community

- [Discord](https://discord.strapi.io) - Come chat with the Strapi community including the core team.
- [Forum](https://forum.strapi.io/) - Place to discuss, ask questions and find answers, show your Strapi project and get feedback or just talk with other Community members.
- [Awesome Strapi](https://github.com/strapi/awesome-strapi) - A curated list of awesome things related to Strapi.

---

<sub>🤫 Psst! [Strapi is hiring](https://strapi.io/careers).</sub>
