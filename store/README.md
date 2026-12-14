# Store

## Presentation des produits sans notes

Les fiches produits et les cartes (catalogue, promotions, recherche, favoris et
produits similaires) affichent une seule etoile decorative avec le message
« Un meuble pour sublimer votre interieur ». Ce message editorial n'est ni une
note ni un avis client, et ne contient aucun lien vers une section d'avis.

Les filtres par note et le tri « Meilleures notes » ne sont plus proposes.
Les anciens parametres `rating` et `sort=rating` sont ignores par la boutique :
ils ne filtrent plus les resultats et ne sont plus transmis a l'API.
Les donnees de notes existantes dans Strapi et les favoris locaux sont conservees.

## Favoris locaux

Les coeurs des cartes ajoutent ou retirent le produit sans quitter la page.
Le coeur de la fiche produit ajoute le produit (sans doublon), puis ouvre
`/favoris`. Cette page affiche les vrais produits sauvegardes, leurs images,
prix et liens ; la corbeille retire un favori immediatement.

Les donnees utiles des produits sont conservees dans le `localStorage`
(`lart-wishlist-v1`) et restaurees apres rechargement, sans compte ni appel API.
La liste initiale est vide. Les anciens identifiants de demonstration connus
restent lisibles ; ceux sans donnees produit ne peuvent pas etre reconstruits.
Les prix et disponibilites sont des instantanes locaux, pas une verification
du catalogue en temps reel. L'ajout groupe au panier exclut les produits
indisponibles et ceux dont le prix est sur demande ; la commande reste validee
par le serveur.

## Blog dynamique

`/blog` charge les categories et les articles publies via `BlogApi`, sans token
admin ni donnees de demonstration. Les liens de categories utilisent
`/blog/:category` et la pagination serveur utilise `?page=2` (12 articles par page).
Les categories inactives ne sont pas proposees.

`/blog/:category/:slug` charge le vrai contenu Strapi (blocs riches), les images,
l'auteur, la date, les tags et les articles associes de la meme categorie.
La categorie de l'URL doit correspondre a celle de l'article dans Strapi.
Le fil d'Ariane et l'en-tete utilisent les noms Strapi : Accueil > Blog >
categorie > titre de l'article. Les niveaux precedents sont cliquables ;
la page actuelle ne l'est pas. Le bouton retour d'un article ouvre sa categorie.
Sur mobile, les cartes occupent une colonne : image, titre complet, metadonnees
et bouton restent dans le flux, y compris sans image. Les titres longs de
l'en-tete sont tronques visuellement, sans modifier le titre complet de l'article.
Une liste vide affiche « Aucun article disponible pour le moment » ; un article
absent ou non publie affiche un message specifique. Les erreurs de connexion
restent distinctes d'une liste vide et proposent de reessayer.

## Categories du menu lateral

Le menu charge les categories a sa premiere ouverture via `CategoriesService`
(`core/data/categories.service.ts`). Le service partage son etat (chargement,
erreur, donnees) entre consommateurs, conserve les donnees cinq minutes et expose
`reload()` pour les rafraichir. Il utilise `CatalogApi` et le client HTTP Strapi
communs. Aucun repli sur les categories de demonstration n'est effectue.

`GET /api/storefront/categories` est une lecture publique dediee : seuls les
champs de navigation des categories publiees et actives sont exposes. Les
sous-categories dont le parent n'est pas une racine visible sont exclues.
Les parametres du client ne peuvent pas modifier cette projection ni sa visibilite.
La reponse contient la liste complete, sans pagination cote navigateur.

Ce point d'acces n'utilise ni le JWT admin ni un token partage dans le bundle.
Le role Strapi "Commerce Front" n'est pas attribue automatiquement aux visiteurs
anonymes et ne controle pas cette route publique. Les routes d'administration et
leurs permissions restent inchangees. Cette separation ne constitue pas un
durcissement global des autres routes de l'application.

En developpement, le proxy Angular relaie `/api` vers Strapi. En production,
servir le store et le proxy API en HTTPS, avec limitation de debit cote serveur.
CORS ne remplace pas l'authentification et n'empeche pas la consultation d'un
catalogue public par un autre client HTTP.

## Routes categories et produits

Le menu ouvre les routes Strapi suivantes :

- `/boutique/:parent` : sous-categories actives et produits de la racine et de ses enfants.
- `/boutique/:parent/:child` : produits de cette sous-categorie.
- `/boutique/:parent/:product` : fiche d'un produit de la racine ou de ses enfants.
- `/boutique/:parent/:child/:product` : fiche d'un produit appartenant a cet enfant.

Les anciens chemins sans `/boutique` redirigent vers ces routes, en conservant
les filtres, la pagination et le fragment. Les endpoints Strapi restent inchanges.

Sur deux segments, une sous-categorie existante est prioritaire sur un produit
de meme slug. Les routes fixes (`contact`, `blog`, etc.) et leurs prefixes restent
reserves. Un chemin incoherent, masque ou non publie affiche une page introuvable.

`StorefrontApi` et le resolver commun interrogent les trois routes publiques
`GET /api/storefront/catalog/:parent[/:second[/:third]]`. Le serveur verifie
l'appartenance, filtre les contenus visibles, applique les prix effectifs et ne
renvoie que les champs publics. Les requetes `page`, `pageSize` (maximum 100),
`search`, `min`, `max`, `rating`, `sort` et `sub` (slugs enfants separes par des
virgules sur une racine) sont validees. Totaux et pagination concernent le resultat
filtre ; aucun filtre n'est applique uniquement a la page courante du navigateur.

Les cartes de ces pages generent des liens hierarchiques ; les produits associes,
les titres et les fils d'Ariane utilisent egalement les donnees reelles.
Le panier accepte les images Strapi et conserve les montants numeriques.
Les erreurs API restent distinctes des 404 et disposent d'une nouvelle tentative.

## Boutique dynamique

`/boutique` utilise aussi `StorefrontApi` et le resolver commun, via
`GET /api/storefront/catalog`, sans identifiant ni token admin.
Le bloc « Explorer les categories » affiche uniquement les racines actives et
publiees, dans l'ordre Strapi, avec leurs liens hierarchiques. Les produits
actifs et publies doivent appartenir a une categorie visible (et a un parent
visible pour les enfants). Un produit multicategorie n'apparait qu'une fois.
Les produits sont tries par date de creation decroissante, puis par documentId
et id pour stabiliser la pagination. Les remises et projections publiques sont
partagees avec les routes categorie/produit ; les champs internes ne sont pas
exposes.

La pagination est serveur (`page`, `pageSize`, maximum 100 ; 12 par defaut).
Le panneau de filtres utilise les vraies racines et sous-categories renvoyees par
ce meme endpoint (`categories` et `subcategories`). Il reste visible sur desktop
et s'ouvre par le bouton de l'en-tete sur mobile. Les changements s'appliquent
directement sur desktop ; « Voir les produits » les valide sur mobile.
Les parametres d'URL `cat` (slug racine), `sub` (un ou plusieurs enfants),
`min`, `max` (DT), `q` et `sort` sont transmis au serveur
(`q` devient `search`, les enfants sont separes par des virgules pour l'API).
Sans `cat`, un `sub` permet de retrouver sa racine ; les enfants selectionnes
doivent tous appartenir a la meme racine visible. Une categorie inconnue,
masquee ou une combinaison incoherente est rejetee avec HTTP 400.
Prix et recherche se combinent avec la categorie avant le calcul des
totaux et la pagination. Les prix filtres et tries sont les prix effectifs en
centimes, remises expirees exclues. Les tris sont : plus recents (par defaut),
prix croissant et prix decroissant. Un prix absent est exclu des plages de prix et place
en fin des tris par prix.
La pagination conserve les filtres ; leur modification, la recherche ou le tri
ramene a la premiere page. L'URL restaure la selection apres rafraichissement.
Les filtres des routes de categorie et de la page promotions restent disponibles.

La recherche de l'accueil navigue vers `/recherche?q=...`. La page de resultats
interroge le catalogue public Strapi via `StorefrontApi.shop` (`q` devient `search`),
et non les produits de demonstration. Les cartes reutilisent les medias, prix,
stocks et liens hierarchiques du catalogue. Le serveur calcule le total et la
pagination ; une nouvelle recherche revient a la premiere page. Une page
enregistree hors limites charge la derniere page disponible. Un terme vide ne
charge pas le catalogue. Le chargement, l'absence de resultats et les erreurs
avec nouvelle tentative sont distingues ; une nouvelle saisie annule la requete
precedente. L'accueil est gere par le Single Type Home.

La page historique `/promotions` et ses donnees de demonstration restent
inchangees pour ce lot. Ses anciennes
cartes sans URL Strapi conservent le lien `/produit`. Les articles de demonstration
ne correspondent pas au catalogue et ne peuvent pas etre commandes.

## Parametres globaux du site

Les valeurs saisies dans l'admin `/settings` sont lues depuis `GET /api/setting`
sans authentification. `SiteSettingsService` partage un seul chargement entre
les composants ; l'application le charge au demarrage. Apres une modification
dans l'admin, recharger la boutique pour obtenir les nouvelles valeurs.
Les erreurs de chargement sont visibles dans le pied de page avec un bouton
de nouvelle tentative, sans repli sur d'anciennes coordonnees codees en dur.

- Identite : nom dans l'en-tete, menu et contact ; slogan et copyright dans
  le pied de page ; logo et favicon (y compris l'icone Apple) depuis les images
  configurees. Sans image configuree, les fichiers graphiques par defaut restent.
- Contact : email, telephones principal/secondaire, WhatsApp, adresse assemblee
  et horaires dans le contact et le pied de page. Le telephone est egalement
  utilise pour l'aide apres commande et sur la page hors ligne. Les champs
  facultatifs vides ne produisent pas de liens fictifs ; aucun fax n'est deduit.
- Carte : `mapUrl` pour le lien, ou latitude/longitude valides si le lien est vide.
  `mapEmbedUrl` doit etre une URL `https://www.google.com/maps/embed...` ou
  `https://google.com/maps/embed...` pour l'iframe. Une URL non prise en charge
  affiche une indication, sans masquer les autres coordonnees.
- Reseaux sociaux : liens HTTP(S) configures dans le pied de page.
- Livraison : `shippingInfo` dans le pied de page et le recapitulatif de commande.
- SEO : titre par defaut de l'accueil, nom ajoute aux titres des autres pages,
  description par defaut. Les titres/descriptions specifiques des pages et
  produits Strapi restent prioritaires et les valeurs globales sont restaurees
  lorsqu'on quitte la page.
- Devise : suffixe d'affichage reactif des prix, filtres et totaux. Il ne s'agit
  pas d'une conversion monetaire : les centimes, le panier et le contrat de
  commande tunisien ne sont pas modifies.

Les contenus editoriaux de Home, des produits et des pages CMS restent
independants : les textes enregistres dans Strapi ne sont pas reecrits.

## Panier et commandes

Le panier commence vide et conserve les produits selectionnes dans le stockage
local. `/panier` permet de modifier les quantites et de retirer les articles.
`/commande` valide les coordonnees tunisiennes et l'acceptation des CGV, puis envoie
`POST /api/storefront/orders` sans cookie, JWT ni token admin :

```json
{
  "requestId": "4c16a5b2-1c55-4b44-a7ed-980f4f62b321",
  "terms": true,
  "fiscalId": "1234567/A/M/000",
  "cin": "00123456",
  "customer": { "fullName": "Client", "phone": "97603211", "email": "" },
  "shipping": { "governorate": "Tunis", "city": "Tunis", "address": "1 rue Exemple", "note": "" },
  "items": [{ "id": "slug-produit", "quantity": 1, "price": 10000 }]
}
```

`price` est le prix unitaire attendu en centimes, jamais une autorisation de prix.
`fiscalId` (matricule fiscal, maximum 30 caracteres) et `cin` (exactement 8 chiffres)
sont facultatifs : renseigner l'un, les deux ou aucun n'empeche pas la commande.
Ils sont conserves comme chaines pour preserver les zeros initiaux, dans les
champs dedies de la commande Strapi. La confirmation front et le bon PDF les
affichent seulement lorsqu'ils sont renseignes. L'admin permet de les completer,
les corriger ou les effacer dans la fiche de modification.
Strapi relit les produits publies et actifs appartenant a une categorie visible,
applique les remises effectives et verifie les stocks. Un prix modifie, un produit
masque ou une quantite indisponible est refuse avec un message explicite. Dans ce
cas, corriger le panier ; pour un nouveau prix, retirer et ajouter le produit
depuis sa fiche. Les limites sont 100 lignes distinctes, 99 unites par ligne et
2 147 483 647 centimes au total.

Le serveur construit les articles et montants, impose `cash_on_delivery` et
`pending`, initialise l'historique et publie la commande pour l'administration.
Il ne reserve ni ne decremente le stock : la disponibilite et les frais de
livraison sont confirmes lors de l'appel. Les precommandes restent autorisees.
Les coordonnees, l'adresse et la remarque sont consultables dans l'admin.
Les lectures et modifications des commandes restent authentifiees.

La reponse publique contient seulement `data: { id, createdAt, total }`.
Le panier n'est vide et `/commande-confirmee` n'est affiche qu'apres cette
confirmation serveur. Un echec conserve les articles et les champs saisis.
Il n'y a pas de nouvelle tentative automatique sur POST ; le bouton est bloque
pendant l'envoi. La cle UUID est conservee pour reessayer la meme demande, meme
apres rechargement. Strapi renvoie la meme confirmation si la cle et l'empreinte
correspondent ; une cle reutilisee avec un contenu different est refusee.
Une nouvelle commande apres succes utilise une nouvelle cle.
Les demandes simultanees utilisant la meme cle sont regroupees dans le processus
Strapi. Le deploiement actuel utilise une seule instance ; un deploiement avec
plusieurs instances necessiterait un verrou d'idempotence partage en base.

La derniere confirmation est conservee sur cet appareil ; les anciennes commandes
de demonstration ne sont pas affichees comme des commandes reelles. Le navigateur
conserve aussi localement la reference de demande et ses coordonnees pour les
nouvelles tentatives. En production, HTTPS et une limitation de debit du point
d'entree public sont requis ; aucun paiement en ligne n'est realise.

En production, le serveur qui sert Angular doit renvoyer `index.html` pour les
routes du store (par exemple `try_files $uri $uri/ /index.html` avec Nginx),
sans intercepter `/api` ni `/uploads`, pour autoriser les liens directs et
le rafraichissement des URL imbriquees. La configuration Nginx actuelle a la
racine du depot sert encore l'admin et doit etre adaptee au deploiement retenu.

## Pages de contenu Strapi

Les routes `/a-propos`, `/aide`, `/confidentialite`, `/mentions-legales`,
`/garantie`, `/livraison-retours` et `/cgv` chargent leur contenu depuis
`GET /api/pages/:slug` via `ContentApi`. Chaque navigation ou nouvelle tentative
relit l'API, sans repli sur les anciens textes statiques. Une page inactive ou
absente affiche une page introuvable ; les autres erreurs proposent de reessayer.

Le composant commun affiche les blocs Strapi (titres, mise en forme, liens,
listes, citations, code et images) sans injecter de HTML brut. Les liens internes
utilisent le routeur Angular. Dans `/aide`, les titres de niveau 3 deviennent des
questions repliables, suivies de leur reponse jusqu'au prochain titre de niveau
1, 2 ou 3. Les titres de niveau 2 separent les groupes de questions.
`metaTitle` et `metaDescription` sont repris lorsqu'ils sont renseignes.
Les modifications enregistrees depuis Strapi ou l'admin sont visibles a la
prochaine navigation vers la page ou apres actualisation du navigateur.

Les liens vers ces pages sont filtres avec `GET /api/pages/navigation`, qui
renvoie uniquement les slugs actifs, sans charger leurs contenus. Le menu,
le pied de page, les fiches produit, le paiement et les liens editoriaux
partagent cet etat. Une page masquee n'a plus de lien ; les libelles dans un
texte restent lisibles, y compris dans les descriptions HTML des produits et
categories (toujours assainies par Angular). La liste est relue apres navigation
et lorsque la fenetre reprend le focus (notamment au retour de l'admin).
Avant le premier chargement ou
en cas d'erreur, les liens CMS restent masques ; le pied de page propose de
reessayer. Les autres liens et la validation des CGV ne changent pas.

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.31.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
