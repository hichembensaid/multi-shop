# Administration commerce et integration Strapi

> Guide de reprise technique, etabli a partir du code present le 23 novembre 2026.
> Ce document decrit le fonctionnement actuel, pas une architecture cible deja livree.
> Les fichiers source, schemas et fichiers de verrouillage restent la reference.

## Sommaire

1. [Perimetre et architecture](#1-perimetre-et-architecture)
2. [Installation et configuration](#2-installation-et-configuration)
3. [Authentification et droits](#3-authentification-et-droits)
4. [Organisation du code](#4-organisation-du-code)
5. [Modeles de donnees](#5-modeles-de-donnees)
6. [Fonctionnalites de ladministration](#6-fonctionnalites-de-ladministration)
7. [Contrat REST et flux CRUD](#7-contrat-rest-et-flux-crud)
8. [Images et suppression physique](#8-images-et-suppression-physique)
9. [Brouillons, publication et import](#9-brouillons-publication-et-import)
10. [Maintenance et verification](#10-maintenance-et-verification)
11. [Limites et evolution](#11-limites-et-evolution)
12. [Consignes pour un developpeur ou une IA](#12-consignes-pour-un-developpeur-ou-une-ia)

## 1. Perimetre et architecture

### Page d'accueil

L'admin React propose **Page d'accueil** (`/home`) pour le Single Type Strapi
**Home**. Le formulaire reprend les dix sections : termes populaires, introduction, diaporama,
reassurance, banniere, categories et quatre selections de produits (Offres speciales,
Produits populaires, Meilleures ventes et Produits speciaux). Les slides et engagements
peuvent etre ajoutes, retires et reordonnes. Les selections reutilisent la
recherche de produits du catalogue, sans creer de nouveau modele.

Les lectures de gestion utilisent `GET /api/manage/home` et chargent le brouillon
avec ses composants, medias et relations. `PUT /api/manage/home` enregistre
uniquement le brouillon ; `POST /api/manage/home/publish` le publie explicitement.
Le bouton **Enregistrer et publier** demande confirmation, puis enregistre
la saisie avant de publier le brouillon. Les erreurs restent visibles et ne suppriment
pas les modifications. Les contraintes obligatoires sont controlees par Strapi
a la publication, afin de permettre les brouillons incomplets.

L'upload envoie les images a la mediatheque native (`POST /api/upload`) et
associe leurs identifiants numeriques aux composants. Retirer une image du
formulaire ne supprime pas son fichier, qui peut etre partage avec un autre
contenu. Les relations produits sont envoyees sous la forme
`{ set: [documentId, ...] }`.
La relation `flashProducts` alimente le carrousel **Offres speciales** du
storefront ; sa selection utilise le meme composant que **Produits populaires**.
Une selection vide masque le bloc. Aucun produit de demonstration n'est injecte.
La relation `categories` permet de choisir les categories du bloc **Nos categories**
avec recherche, pagination, cases a cocher et reorganisation. Les liens du
storefront respectent les categories/sous-categories du catalogue ; seuls les
elements actifs et publies dans une branche visible sont affiches. Une tuile
**Promotions** vers `/promotions` est ajoutee automatiquement a la fin si au
moins une categorie est visible. Sinon, tout le bloc est masque.
La liste editoriale `popularTerms` reutilise le composant repetable `shared.button`
(`label`, `link`). Le bloc **Termes populaires** permet la saisie, le retrait et
la reorganisation des liens sous la recherche de l'accueil. Les liens internes
comme `/boutique?cat=salon&sub=canapes` conservent leurs parametres et fragments.
Une liste vide masque « Populaire : » et ses liens, sans masquer la recherche.
La liste est initialement vide et suit le meme cycle brouillon/publication.

`GET /api/home` reste public et sert uniquement la version publiee a Angular.
Les routes de gestion exigent l'authentification et les droits Home ; elles
ne sont pas ouvertes au role Public. Voir `strapi\README.md` pour les schemas,
validations, droits et instructions de remplissage.

### Parametres globaux cote boutique

L'admin `/settings` gere le Single Type Setting. Angular lit `GET /api/setting`
via ContentApi et partage les valeurs dans SiteSettingsService, charge au
demarrage de l'application. Les composants d'identite, pied de page, contact,
confirmation de commande et etat hors ligne utilisent les coordonnees configurees.
Les logos, favicon, horaires, liens sociaux et informations de livraison ne
dupliquent plus les valeurs commerciales en dur. Les champs vides sont masques,
les erreurs sont affichees avec une nouvelle tentative dans le pied de page.

SiteTitleStrategy et SiteSeoService appliquent le nom et les metadonnees par
defaut, tout en conservant la priorite des metadonnees specifiques des pages et
produits. La devise configuree remplace uniquement le suffixe visible ; les
montants et le contrat de commande restent inchanges. Recharger la boutique
apres modification dans l'admin. Home et les pages CMS restent des contenus
editoriaux independants.

### Pages en blocs, mise en page et apercu

Les pages (`/pages`) se construisent bloc par bloc. Le champ JSON `sections`
(`[{id, type, data}]`) est valide cote serveur par `strapi\src\utils\page-sections.ts`
(50 blocs maximum, liens et images filtres, champs inconnus retires). Les modeles de
blocs (richtext, hero, slider, card, grid, accordion, tabs, testimonials) sont partages
par toutes les boutiques : un fichier JSON par type dans `strapi\src\page-blocks\`,
expose par `GET /api/manage/page-blocks`. L'admin genere les formulaires depuis ce
catalogue ; Angular affiche chaque type dans `shared\page-sections`. L'ancien champ
`content` reste en secours et est converti en bloc texte a la premiere edition.

La mise en page globale (bandeau d'annonce) est stockee dans `setting.layout`
(`GET /api/layout` public, `GET/PUT /api/manage/layout` pour l'admin, page « Mise en page »).
Le menu lateral reste gere dans « Navigation ».

Le bouton « Aperçu » ouvre la vraie boutique (`/__apercu`) dans une iframe et lui envoie
les blocs non enregistres par `postMessage`. L'adresse est le champ `siteUrl` des
parametres, sinon `VITE_STOREFRONT_URL` (`http://localhost:4200` par defaut). La boutique
n'accepte que les origines de `environment.adminOrigins` : a renseigner pour la production.

### Messages de contact

La boutique Angular (`http://localhost:4200/contact`) enregistre les demandes dans
le type de contenu Strapi **Message**, sans brouillon/publication : nom, email,
sujet, lien facultatif, texte et `isRead` (false par defaut).
`POST /api/storefront/messages` est public, valide les champs et retourne seulement
un accuse de reception. Aucun message ni statut de lecture n'est exposable par cette route.

L'admin commerce propose **Messages** (`/messages`), avec une pagination serveur
de 10 messages et un tri `createdAt:desc`, puis `id:desc` pour les dates identiques.
La liste distingue **Non lu** et **Lu**. L'ouverture du detail enregistre la lecture
via `PUT /api/messages/:documentId/read` ; charger la liste ne marque rien comme lu.
Les routes de consultation et de lecture exigent les permissions Users & Permissions.
Au demarrage, elles sont ajoutees aux roles non publics ayant deja le droit de consulter
les commandes. Pour un autre role de gestion, activer `message.find`,
`message.findOne` et `message.markRead` dans Strapi. Ne pas les accorder au role Public.
Le formulaire confirme uniquement apres enregistrement et conserve la saisie en cas d'erreur.
Le contact est protege avant le parsing du corps par des quotas par IP et globaux,
un plafond de 16 Kio, un delai et une limite de concurrence. Un challenge signe
`GET /api/storefront/messages/challenge` et une preuve de travail a usage unique
sont obligatoires pour l'envoi ; le frontend les gere automatiquement.
Voir `DEPLOYMENT.md` pour les quotas, les limites multi-instance et le perimetre DDoS.

Le projet comporte deux applications independantes :

- `admin` : interface de gestion commerce, en React et TypeScript.
- `strapi` : serveur de donnees, API REST, authentification et stockage des medias.

`model-dashbord-html` contient le modele HTML Sneat ayant servi d'inspiration visuelle.
Ce dossier n'est pas le code executable de l'administration et n'est pas importe par celle-ci.
L'identite actuelle de l'admin est celle d'un atelier maison et mobilier : palette verte,
typographie DM Sans, titres Georgia et icones Lucide.

Il n'existe pas encore de boutique frontend dans cette racine. L'admin ne constitue pas un
backend supplementaire : la logique serveur reside dans Strapi. Le proxy Vite est un outil
de developpement, pas un service d'autorisation deployable en l'etat.

```text
Navigateur
  |
  +-- http://localhost:5173              React / Vite
         |
         +-- /api/* ------------------> Strapi :1337
         |                               |
         |                               +-- SQLite : .tmp\data.db
         |                               +-- Document Service / schemas commerce
         |                               +-- Users & Permissions / upload
         |
         +-- /uploads/* --------------> Strapi :1337
                                         |
                                         +-- public\uploads\product
                                         +-- public\uploads\category
```

### Choix techniques

| Element | Implementation | Raison / consequence |
| --- | --- | --- |
| Admin | React 18, TypeScript, Vite 6 | SPA separee et compilable independamment |
| UI | CSS personnalise, lucide-react | Inspiration Sneat sans couplage au template |
| Navigation | Etat React `view` | Pas de routeur dans l'admin ; pas de liens profonds par ressource |
| Etat / requetes | Hooks React, `fetch` | Pas de bibliotheque de cache ou de gestion globale |
| API | Strapi 5.63.0, TypeScript | CRUD standard, Document Service et extensions ciblees |
| Base locale | SQLite, better-sqlite3 12.11.1 | Donnees persistantes dans un fichier local |
| Images | Provider upload local Strapi | Originaux et miniatures dans `strapi\public\uploads` |
| Champs image commerce | URL string / tableau JSON | Compatibilite avec les donnees existantes, pas de relation media Strapi |

Les versions exactes installees dependent des `package-lock.json`. Les deux dossiers ont
leur propre `package.json`, leurs dependances et leurs scripts ; aucun workspace npm
commun ni script de lancement global n'est configure a la racine.

### Production

En production, utiliser un reverse proxy (Nginx) avec HTTPS :

- Nginx transmet les requetes vers Strapi (port 1337) et l'admin (port 4173)
- Certificats SSL requis (Let's Encrypt, achetes ou auto-signes)
- Strapi configure avec `secure: true` pour les cookies de session
- Fichiers de configuration : `nginx.conf` et `DEPLOYMENT.md`

## 2. Installation et configuration

### Prerequis

Le manifeste Strapi accepte Node.js de 22 a 26 inclus et npm >= 6.
Utiliser une version de Node compatible avec Strapi et les modules natifs SQLite.
Les commandes ci-dessous sont des commandes PowerShell executees depuis la racine.

Pour une nouvelle installation, restaurer les dependances dans chaque application :

```powershell
Set-Location .\strapi
npm ci
```

```powershell
Set-Location .\admin
npm ci
```

Chaque bloc est destine a un terminal initialement place a la racine. Ne pas executer le
second `Set-Location` depuis le dossier `strapi`.

### Lancement local

Terminal Strapi :

```powershell
Set-Location .\strapi
npm run develop
```

Terminal admin :

```powershell
Set-Location .\admin
npm run dev
```

| Adresse | Usage |
| --- | --- |
| `http://localhost:5173` | Administration commerce |
| `http://localhost:1337/api` | Prefixe API REST Strapi |
| `http://localhost:1337/admin` | Administration native Strapi |
| `http://localhost:1337/uploads/product/...` | Images des produits |
| `http://localhost:1337/uploads/category/...` | Images des categories |

Le port Vite demande est 5173 ; verifier l'adresse affichee si ce port est occupe.
Le proxy cible actuellement `http://localhost:1337` en dur dans `admin\vite.config.ts`.
Changer `PORT` dans Strapi ne change pas automatiquement la cible du proxy.

En production, le proxy Vite ne doit pas etre deploye. Utiliser un reverse proxy (Nginx)
ou un BFF pour transmettre les requetes.

### Variables d'environnement

Ne jamais copier les valeurs des fichiers `.env` dans la documentation, les logs ou le
code source. Aucun identifiant de connexion ni secret n'est fourni par ce guide.

| Variable | Application | Fonction |
| --- | --- | --- |
| `VITE_API_URL` | Admin, navigateur | Origine optionnelle des appels API ; vide par defaut |
| `VITE_STOREFRONT_URL` | Admin, navigateur | Boutique utilisee pour l'apercu des pages si `siteUrl` est vide |
| `CORS_ORIGIN` | Strapi | Origines autorisees separees par virgule |
| `HOST`, `PORT` | Strapi | Ecoute HTTP ; valeurs par defaut `127.0.0.1`, `1337` ; fermer le port au public |
| `APP_KEYS` | Strapi | Cles applicatives |
| `ADMIN_JWT_SECRET` | Strapi | Secret de l'administration native |
| `API_TOKEN_SALT` | Strapi | Configuration des tokens API |
| `TRANSFER_TOKEN_SALT` | Strapi | Configuration des tokens de transfert |
| `ENCRYPTION_KEY` | Strapi | Cle de chiffrement interne |
| `DATABASE_CLIENT` | Strapi | `sqlite` par defaut ; configuration aussi prevue pour `postgres` et `mysql` |
| `DATABASE_FILENAME` | Strapi | Fichier SQLite ; `.tmp\data.db` par defaut |
| `DATABASE_URL` et `DATABASE_*` | Strapi | Connexion, SSL et pool selon le moteur |

La configuration des plugins est dans `strapi\config\plugins.ts`, celle de l'admin native
dans `strapi\config\admin.ts`. Verifier aussi les variables exigees par les plugins installes.
Les configurations MySQL/PostgreSQL ne garantissent pas que les pilotes necessaires sont
installes : verifier les dependances avant de changer de moteur.

`admin\.env.local` est ignore par `admin\.gitignore`. Un ancien `STRAPI_API_TOKEN`
peut y subsister, mais le proxy ne l'utilise plus. Seules les variables prefixees
`VITE_` sont destinees au navigateur ; ne jamais y placer de secret.

`VITE_API_URL` contourne le proxy pour les appels API si une autre origine est fournie.
Il ne modifie pas actuellement `resolveImage`, qui laisse les URLs `/uploads/...` relatives
a l'origine du navigateur. Une configuration multi-origines doit donc traiter aussi les medias.

## 3. Authentification et droits

### Connexion de l'admin commerce

`admin\src\api.ts` utilise :

1. `POST /api/auth/local` avec `identifier` et `password`.
2. Conservation du JWT uniquement en memoire.
3. `POST /api/auth/refresh`, puis `GET /api/users/me` pour restaurer la session.
4. En-tete Bearer sur les appels navigateur lorsqu'un JWT est present.
5. `POST /api/auth/logout`, puis suppression du JWT et remise a zero de l'etat React.

Il faut un utilisateur du plugin **Users & Permissions**. Un compte super-admin natif
Strapi n'est pas interchangeable avec ce compte, meme si le texte du formulaire laisse
actuellement entendre une connexion avec un compte d'administration Strapi.

### Particularite importante du proxy

Le proxy Vite transmet l'en-tete Authorization de l'utilisateur sans le remplacer
par un token API partage. Strapi applique ainsi les permissions de son role.
Les lectures de gestion des pages utilisent `/api/manage/pages` et
`/api/manage/pages/:id`, avec la permission `api::page.page.update`.
Elles incluent les pages masquees. Les lectures publiques `/api/pages` et
`/api/pages/:id` ne renvoient que les pages actives.

Ne pas exposer ce serveur Vite sur un reseau non fiable. Pour la production, utiliser
un reverse proxy (Nginx) qui transmet le header Authorization du navigateur vers Strapi.

### Gestion des sessions

Users & Permissions est configure avec `jwtManagement: 'refresh'` et des sessions
`httpOnly`. Les cookies de session sont envoyes automatiquement avec `credentials: 'include'`
sur toutes les requetes API. Sur une erreur 401, l'admin renouvelle le JWT via
`/api/auth/refresh` puis rejoue la requete une fois. Si le renouvellement echoue,
la session locale est effacee.

## 4. Organisation du code

```text
commerce\
  ARCHITECTURE-ADMIN-STRAPI.md
  admin\
    package.json
    package-lock.json
    vite.config.ts
    src\
      main.tsx
      App.tsx
      api.ts
      styles.css
      vite-env.d.ts
  strapi\
    config\
      admin.ts
      api.ts
      database.ts
      middlewares.ts
      plugins.ts
      server.ts
    src\
      index.ts
      api\
        product\...
        category\...
        order\...
      utils\
        commerce-uploads.ts
        removed-images.ts
        restore-missing-drafts.ts
    types\generated\contentTypes.d.ts
    public\uploads\
      product\
      category\
    .tmp\data.db
  model-dashbord-html\
```

### Points d'entree a connaitre

| Fichier / symbole | Responsabilite |
| --- | --- |
| `admin\src\main.tsx` | Montage de React et chargement des styles |
| `admin\src\App.tsx` / `App`, `Login` | Session, navigation, structure et connexion |
| `Overview` | Resume des collections et commandes recentes |
| `ResourceView` | Chargement, recherche, modales, mutations et messages |
| `ResourceTable`, `OrdersTable` | Affichage des ressources et actions |
| `EntryEditor` | Etat du formulaire, uploads puis sauvegarde |
| `ProductFields`, `CategoryFields`, `OrderFields` | Sections des formulaires |
| `ImageUploadField` | Fichiers selectionnes, apercus, retrait, URLs existantes |
| `StructuredOrderField`, `OrderJsonEditor`, `OrderNumberField` | Edition structuree des objets/listes JSON |
| `initialFormValues`, `formData` | Conversion API -> formulaire -> payload |
| `orderedCategories`, `categoryParentId`, `CategorySelector` | Hierarchie et selection des categories |
| `relationRecords`, `relationDocumentIds` | Normalisation des relations Strapi |
| `admin\src\api.ts` | Types d'entrees, requetes REST, auth, CRUD et upload |
| `admin\src\styles.css` | Layout, responsive, tables, modales et sections |
| `strapi\src\index.ts` | Bootstrap et import historique |
| `strapi\src\utils\commerce-uploads.ts` | Adaptation du provider upload local aux sous-dossiers |
| `strapi\src\utils\removed-images.ts` | Nettoyage des photos retirees ou supprimees |
| `strapi\src\utils\restore-missing-drafts.ts` | Reparation des documents publies sans brouillon |

Les schemas sont dans `strapi\src\api\<ressource>\content-types\<ressource>\schema.json`.
Les routes/services sont principalement les factories CRUD de Strapi. Les controllers
produit et categorie surchargent `update` et `delete` pour le nettoyage physique.
Le controller commande reste standard.

La majeure partie de l'admin est encore dans `App.tsx`. Pour une evolution importante,
extraire progressivement les composants et conversions metier plutot que dupliquer des
helpers. `types\generated\contentTypes.d.ts` est genere par Strapi : ne pas en faire
la source de verite des schemas.

## 5. Modeles de donnees

Les trois collections activent `draftAndPublish`. `documentId` identifie le document
logique ; `id` identifie une ligne/version en base. Utiliser `documentId` pour le REST
Strapi 5 et les relations du Document Service.

### Produit : `api::product.product`

| Champ | Type / usage |
| --- | --- |
| `title` | Nom obligatoire |
| `externalId`, `slug` | Strings uniques, optionnelles |
| `description` | Texte |
| `metaTitle`, `metaDescription` | SEO, string et texte |
| `image` | URL string de la photo principale |
| `images` | JSON, convention admin : tableau de strings URL |
| `priceCents` | Prix de vente, entier |
| `originalPriceCents` | Prix initial, entier optionnel |
| `discountPercent` | Remise en pourcentage (entier 0-100) |
| `discountEndDate` | Fin de la remise ; sans date ou date depassee, l'API renvoie le prix initial |
| `stockStatus` | `in_stock`, `out_of_stock`, `pre_order` |
| `tags` | JSON, convention admin : tableau de strings |
| `categories` | Relation many-to-many vers categorie |
| `variants`, `promotion`, `rating`, `stock` | JSON existants, sans editeur dedie dans l'admin actuel |

La galerie et la photo principale sont independantes. Une URL peut etre dans les deux.
La promotion du tableau est determinee par `priceCents < originalPriceCents`, pas par
le contenu du JSON `promotion`.

### Categorie : `api::category.category`

| Champ | Type / usage |
| --- | --- |
| `name` | Nom obligatoire |
| `externalId`, `slug` | Strings uniques |
| `description` | Texte |
| `parent` | Relation many-to-one vers une categorie |
| `children` | Relation one-to-many vers categorie |
| `products` | Relation many-to-many avec `inversedBy: categories` |
| `image` | URL string |
| `icon` | String |
| `sortOrder` | Entier, defaut 0 |
| `isActive` | Booleen, defaut true |
| `metaTitle`, `metaDescription` | SEO |

Le formulaire expose `description`, mais pas `icon`.
Les attributs `parent` et `children` ne declarent pas de paire `mappedBy`/`inversedBy`.
L'interface construit l'arbre en lisant `parent`, pas en supposant que `children` est
synchronise. Toute correction du schema relationnel exige une migration et une verification
des liens existants.

### Commande : `api::order.order`

| Champ | Type / usage |
| --- | --- |
| `externalId` | Reference unique ; requise dans le formulaire |
| `orderStatus` | Enum metier : `pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled` |
| `paymentMethod` | String libre |
| `subtotalCents`, `totalCents` | Entiers monetaires |
| `customer`, `shipping`, `items`, `statusHistory` | JSON |

Le champ API s'appelle **`orderStatus`**, avec `columnName: "status"` pour conserver
la colonne SQL historique. Ne pas reintroduire un attribut API `status` : ce nom entre
en conflit avec la publication Strapi. `?status=draft` est un filtre de publication,
pas l'etat commercial d'une commande.

Les JSON de commande ne sont pas des relations ou composants Strapi. Les articles sont
des instantanes : noms, prix, quantites et references peuvent etre conserves independamment
des modifications du catalogue. `productId` peut etre numerique ou string selon l'origine
des donnees ; ne pas le convertir aveuglement en documentId.

Exemple fictif de structure prise en charge par le formulaire :

```json
{
  "customer": {
    "fullName": "Client exemple",
    "email": "client@example.test",
    "phone": "",
    "shippingAddress": "Adresse exemple",
    "comment": ""
  },
  "shipping": {
    "method": "delivery",
    "amountCents": 750
  },
  "items": [
    {
      "name": "Article exemple",
      "quantity": 2,
      "priceCents": 1599,
      "productId": "reference-exemple",
      "image": "/uploads/product/exemple.jpg",
      "url": "/produits/exemple"
    }
  ],
  "statusHistory": [
    {
      "status": "pending",
      "date": "2026-11-23T12:00:00Z",
      "comment": ""
    }
  ]
}
```

Cet exemple est une convention d'interface, pas une validation serveur stricte des JSON.

### Convention monetaire actuelle

Les helpers divisent/multiplient les champs `*Cents` par **100**. Les champs de formulaire
sont etiquetes DT, mais `formatPrice` utilise encore `currency: 'EUR'`.
Ne pas supposer que la devise est deja unifiee. Avant une normalisation TND, decider
explicitement la precision et la migration : le dinar utilise habituellement trois
decimales, alors que les donnees actuelles utilisent un facteur 100.

## 6. Fonctionnalites de l'administration

### Fonctionnalites communes

- Connexion, restauration locale de session et deconnexion.
- Tableau de bord avec comptages, somme des commandes et cinq commandes recentes.
- Consultation des listes et recherche cote client par nom/reference.
- Ajout, modification, suppression avec confirmation.
- Messages de chargement, erreur et succes ; rafraichissement apres mutation.
- Consultation d'une fiche complete sous forme de JSON dans `EntryDetails`.
- Formulaires regroupes en sections, champs sur deux colonnes et adaptation mobile.

Les indicateurs du dashboard utilisent les donnees chargees, au maximum 100 entrees
par collection. La somme des commandes inclut les etats presents, sans filtrage paiement
ou annulation : ce n'est pas une statistique comptable fiable.

### Produits

Sections : informations, prix/disponibilite, classement, photos et SEO.
Les tags sont saisis separes par des virgules. Les categories sont selectionnees avec
des checkboxes ; parent et enfant restent independants.

Le tableau affiche nom/photo, categories principales, sous-categories, prix, prix promo,
disponibilite, date et actions. La colonne identifiant a ete retiree.

### Categories

Sections : informations, classement/visibilite, photo et SEO.
Le select parent contient une option sans parent pour une categorie principale.
L'edition preselectionne la relation existante et exclut la categorie elle-meme ainsi
que ses descendants connus pour eviter un cycle depuis cette interface.

Le tableau et le select utilisent un parcours en profondeur pour regrouper les enfants
sous leur parent. Le tableau applique un retrait, une fleche et un libelle precisant le
parent. La recherche conserve la profondeur a partir de la liste complete deja chargee.
La colonne identifiant a ete retiree.

### Commandes : edition sans manipulation obligatoire de JSON

Sections : commande, client/adresse, livraison, articles, montants et historique.

Un bouton « Telecharger le bon de livraison (PDF) » est disponible en bas des
fiches de consultation et de modification d'une commande existante. Le PDF A4
est genere localement avec jsPDF et jsPDF-AutoTable, charges a la demande :
aucune donnee client n'est transmise a un service externe et aucune route publique
de commande n'est ajoutee. Il utilise la commande enregistree et les coordonnees
de boutique relues depuis les parametres. Enregistrer les modifications avant
de generer un nouveau bon.

Le bon contient reference, date de commande, destinataire, telephone, adresse,
remarque, articles, quantites, prix et montants, avec pagination et emplacements
de date/signatures. Les champs absents ne sont pas inventes ; les anciens prix
`price` en dinars et les nouveaux `priceCents` sont pris en charge. Une commande
sans articles ou une erreur de chargement des parametres bloque la generation
et affiche une erreur. Ce document n'est ni une facture ni une preuve de paiement.

Les commandes possedent deux champs Strapi facultatifs : `fiscalId` (matricule
fiscal, 30 caracteres maximum) et `cin` (chaine de 8 chiffres, zeros initiaux
conserves). Ils peuvent etre saisis au checkout ou completes/corriges dans
l'admin. Laisser les champs vides les enregistre a `null` ; les commandes
existantes n'ont pas besoin d'etre migrees. La consultation et le bon PDF affichent
les identifiants seulement lorsqu'ils sont renseignes. Enregistrer une correction
avant de telecharger le PDF afin qu'il utilise les valeurs enregistrees.

`StructuredOrderField` transforme les objets JSON en champs visibles et garde un mode
avance JSON repliable. L'editeur recursif :

- conserve les proprietes supplementaires et les objets imbriques ;
- affiche les nombres comme nombres et les booleens comme checkboxes ;
- affiche un select pour les etats connus ;
- permet d'ajouter/retirer des articles et des evenements ;
- convertit les champs numeriques finissant par `Cents` en montants affiches /100 ;
- permet de renseigner une valeur `null` sans la remplacer avant une action utilisateur ;
- refuse une racine incorrecte : objet attendu pour client/livraison, liste pour articles/historique.

Les nouveaux articles ont par defaut un nom, une quantite, un prix, une reference produit,
une image et un lien. Ils ne sont pas selectionnes automatiquement depuis le catalogue.
Les evenements ont `status`, `date`, `comment` ; changer `orderStatus` n'ajoute pas
automatiquement un evenement.

Les montants de commande restent manuels : changer une quantite ou des frais ne recalcule
ni `subtotalCents` ni `totalCents`. Les dates JSON restent des champs texte.
Le tableau commande compose actuellement le nom client depuis `firstName`/`lastName`,
puis l'email, alors que les donnees courantes utilisent aussi `fullName`.

## 7. Contrat REST et flux CRUD

### Routes utilisees

| Methode | Route | Fonction |
| --- | --- | --- |
| POST | `/api/auth/local` | Connexion Users & Permissions |
| GET | `/api/users/me` | Utilisateur connecte |
| GET | `/api/products`, `/api/categories`, `/api/orders` | Listes |
| GET | `/api/<collection>/<documentId>` | Lecture unitaire Strapi |
| POST | `/api/<collection>` | Creation |
| PUT | `/api/<collection>/<documentId>` | Modification |
| DELETE | `/api/<collection>/<documentId>` | Suppression |
| POST | `/api/upload?mediaFolder=product` | Upload produit |
| POST | `/api/upload?mediaFolder=category` | Upload categorie |
| DELETE | `/api/upload/files/<id>` | Suppression par la mediathèque/API upload |
| GET | `/api/manage/shops/:id/site-export` | Admin : ZIP de refonte (binaire) |
| POST | `/api/manage/shops/:id/site-import` | Admin : multipart `file` + `apply` (`true`/`false`) |
| GET | `/api/manage/shops/:id/site-backups` | Admin : liste des sauvegardes de contenu |
| POST | `/api/manage/shops/:id/site-restore` | Admin : restaure la sauvegarde `name` |

### Pack de refonte d'une boutique (page « Boutiques », icone palette)

`GET site-export` renvoie un ZIP : `site/` (modifiable : `styles/*.css` — les 10 fichiers du site, `seed/seed.json`,
`seed/images/*`, `index.ts` en lecture seule), `_reference/` (lecture seule : CSS partagees, templates HTML/CSS des
composants, HTML rendu par la vitrine `STOREFRONT_URL`, SITE-GUIDE, blocs de pages), `INSTRUCTIONS-IA.md` et
`manifest.json`. Il exige le dossier du store sur le serveur (`STORE_DIR` en production), sinon 409.

`POST site-import` valide le ZIP (perimetre, tenant, CSS, seed, images, pages legales, blocs) sans rien ecrire si
`apply` != `true`. Avec `apply=true` et aucune erreur, le contenu de la boutique (catalogue, categories, blog, pages,
accueil, reglages, navigation) est **remplace** par le seed ; commandes, messages et reservations sont conserves. Les CSS
validees sont concatenees (ordre tokens → overrides) dans `setting.customCss` (champ prive) ; un pack sans CSS conserve
celles en place. La vitrine les recupere via `GET /api/site-styles` (public, par hote) et les injecte dans une balise
`<style data-site-custom>` **apres** les feuilles du depot (`SiteService.loadCustomStyles`). Elles restent aussi
renvoyees dans la reponse (`styles`) pour archivage ; `PUT /api/setting` ignore `customCss`.

**Sauvegardes** (`utils/site-backup.ts`) : avant chaque import (`applyBundle`) et chaque restauration, le contenu de la
boutique (categories, categories de blog, produits, articles, pages, accueil, reglages dont `navigation`, `layout`,
`customCss`) est ecrit dans `backups/<tenant>/<date>-<label>.json` (`BACKUP_DIR` pour changer le dossier, 10 conservees,
dossier ignore par git ; en production il doit etre persistant et sauvegarde). Si la sauvegarde echoue, l'import est
annule. Les medias sont conserves par leur identifiant (les fichiers ne sont jamais supprimes) ; seule la version
brouillon est restituee, publiee si le document l'etait. Routes admin : `GET /api/manage/shops/:id/site-backups` et
`POST /api/manage/shops/:id/site-restore` (`{ "name": "<fichier>.json" }`), qui remplace le contenu et re-mappe les
`documentId` des pages dans la navigation. Commandes, messages et reservations ne sont pas touches.

Les ecritures de contenu ont une enveloppe `{ "data": { ... } }`.
Les reponses de contenu ont normalement `{ "data": ..., "meta": ... }`.
L'upload retourne directement un tableau de fichiers avec leurs URLs.
La suppression de contenu peut retourner **204 sans corps** : `deleteEntry` demande
explicitement une reponse vide au helper et ne tente pas `response.json()`.

Les helpers privilegient `documentId`, avec repli sur `id` pour certaines anciennes entrees.
Ce repli n'est pas une garantie que toutes les routes Strapi 5 acceptent un ID numerique.

### Requetes de liste

```text
/api/products?pagination[pageSize]=100&sort=createdAt:desc&populate[categories][populate][0]=parent
/api/categories?pagination[pageSize]=100&sort=createdAt:desc&populate[parent]=true
/api/orders?pagination[pageSize]=100&sort=createdAt:desc
```

Ne pas utiliser `populate[parent]` sans valeur : cela a provoque une erreur interne
Strapi dans la conversion des parametres. La valeur explicite `=true` est necessaire.

`getEntries` ignore actuellement les metadonnees de pagination et ne charge pas les pages
suivantes. Les relations sont normalisees pour les entrees plates Strapi 5 et certaines
enveloppes historiques `data`/`attributes`.

### Flux de sauvegarde

1. `initialFormValues` initialise les champs et les relations.
2. `EntryEditor` charge les categories si necessaire.
3. La soumission valide les conversions de prix et les racines JSON.
4. Les fichiers selectionnes sont uploades, puis les URLs remplacees/ajoutees dans l'etat.
5. `formData` cree le payload ; les categories produit utilisent `{ set: [...] }`.
6. `ResourceView.saveEntry` appelle `createEntry` ou `updateEntry`.
7. La modale se ferme sur succes, puis la liste est rechargee.

Un echec de rechargement est distingue d'un echec de sauvegarde : le message indique
que l'enregistrement a reussi mais que la liste n'a pas pu etre actualisee.
Les champs/boutons sont bloques pendant upload ou sauvegarde.

## 8. Images et suppression physique

### Stockage et contrat

| Usage | Dossier physique | URL enregistree |
| --- | --- | --- |
| Produit, principale et galerie | `strapi\public\uploads\product` | `/uploads/product/<fichier>` |
| Categorie | `strapi\public\uploads\category` | `/uploads/category/<fichier>` |
| Upload Strapi sans option commerce | `strapi\public\uploads` | `/uploads/<fichier>` |

Les URLs en base ne doivent jamais etre des chemins Windows.
Les images ne sont copiees ni dans `admin` ni dans le futur frontend.
Les apercus de fichiers non encore uploades utilisent `URL.createObjectURL`, libere
lorsque les fichiers selectionnes changent ou que le composant est demonte.

`uploadImages` envoie un `FormData` avec une ou plusieurs entrees `files`.
Ne pas fixer `Content-Type: application/json` ni ecrire manuellement la boundary :
le navigateur genere l'en-tete multipart.

### Adaptation du provider local

Au bootstrap, `configureCommerceUploads` cree les sous-dossiers et enveloppe les methodes
upload, remplacement et suppression du provider local. Le parametre `mediaFolder`
est lu dans le contexte de requete Strapi et limite a `product`/`category`.

Le helper transmet au provider une copie du fichier dont le hash est prefixe par le
sous-dossier ; la valeur URL produite est reportee sur le fichier original.
Les fichiers et formats generes conservent ainsi des hashes non prefixes dans la
mediathèque, avec des URLs prefixees. La suppression reconstruit le chemin a partir
du dossier reconnu dans l'URL.

Ce mecanisme concerne aussi les miniatures et variantes generees par Strapi.
Le remplacement preserve le dossier du fichier precedent si aucun dossier n'est demande.
Les autres uploads restent dans le dossier racine.

**Le provider local est obligatoire dans cette implementation.** Configurer directement
un provider S3 declencherait une erreur au bootstrap. Pour un stockage distant, adapter
le helper et la politique de suppression ensemble, pas uniquement `config\plugins.ts`.

L'admin accepte des fichiers image et refuse SVG. Le plugin serveur applique aussi ses
restrictions MIME, plus larges que l'admin : images, audio, video, certains documents,
avec plusieurs formats executables et SVG interdits. Il n'existe pas de taille maximale
specifique affichee dans l'interface ; verifier les limites Strapi/provider/proxy.

### Regles de suppression choisies

**Une photo retiree ou remplacee est supprimee physiquement apres une sauvegarde reussie,
meme si un autre produit ou une categorie l'utilise encore.** Ce comportement a ete
explicitement choisi ; ne pas introduire de conservation des photos partagees sans
decision metier.

Sur `PUT`, les controllers produit/categorie comparent les URLs precedentes aux URLs
encore presentes dans le payload fusionne avec l'entree precedente. Une photo principale
deplacee dans la galerie du meme produit n'est pas supprimee.

Sur `DELETE`, ils chargent les URLs de toutes les versions du document avant sa suppression,
puis nettoient les fichiers uniquement si la suppression retourne un statut 2xx.
Les doublons d'URL sont dedupliques.

`removeImages` :

1. Ignore les URLs externes et les chemins hors prefixe `/uploads/`.
2. Refuse les segments de traversee et verifie le chemin reel dans le dossier upload.
3. Cherche un fichier dans `plugin::upload.file` par URL.
4. S'il est gere par Strapi, utilise le service upload pour supprimer original, formats et fiche media.
5. Sinon, supprime le fichier local historique avec `unlink`.
6. Journalise les fichiers deja absents et remonte les autres erreurs.

Les chemins historiques de certaines images ont ete migres de `/img/product/...` et
`/img/category/...` vers `/uploads/product/...` et `/uploads/category/...`.
Ces fichiers copies manuellement ne possedent pas necessairement une fiche media.

### Consequences a connaitre

- Annuler avant la sauvegarde ne declenche pas d'upload ni de suppression.
- Un upload peut reussir puis l'enregistrement echouer : le fichier reste dans Strapi.
  Les URLs deja uploadees sont conservees dans l'etat pour une nouvelle tentative, mais
  abandonner le formulaire peut laisser des medias orphelins.
- L'ecriture en base et le nettoyage disque ne sont pas une transaction atomique.
  Une erreur de nettoyage peut produire une reponse 500 indiquant que le contenu a
  deja ete enregistre/supprime. Lire ce message avant de repeter la mutation.
- Les controllers personnalises couvrent l'API commerce. Une mutation directe via le
  Document Service, un script, l'import ou l'admin native ne passe pas automatiquement
  par ces controllers. Ne pas supposer une politique de suppression globale.
- Une photo encore utilisee dans une version publiee peut etre effacee lors d'une
  modification du brouillon : la politique actuelle ne protege pas les autres references.
- Il n'existe pas de nettoyage retroactif des fichiers orphelins d'anciennes suppressions.

## 9. Brouillons, publication et import

### Incident historique et reparation

L'ancien import creait directement les lignes avec `strapi.db.query(...).create()` et
`publishedAt`. Certains documents n'avaient alors qu'une version publiee, sans brouillon.
La creation d'un produit lie a une telle categorie echouait avec :

```text
Document with id "<documentId>", locale "null" not found
```

La cause etait le brouillon de categorie manquant, pas necessairement une langue absente
ou un probleme de fichier. Le cas confirme concernait une categorie Fitness.

`restoreMissingDrafts` s'execute au demarrage avant l'import :

1. Dans une transaction, parcourt categories, produits puis commandes.
2. Detecte les documentIds publies sans brouillon.
3. Utilise `discardDraft` du Document Service pour recreer un brouillon depuis le publie.
4. Apres creation de toutes les cibles, retablit les relations des documents restaures :
   parent/enfants/produits pour les categories, categories pour les produits.
5. Ne remplace pas les brouillons deja presents et ne republie pas les documents.

Le nom `discardDraft` est trompeur dans ce contexte : il sert ici a copier le publie en
brouillon **uniquement lorsque ce brouillon est absent**. Ne pas l'appeler sans ce garde,
au risque d'ecraser un brouillon contenant des modifications.

La reparation verifie les documents a chaque demarrage. Elle n'est pas une migration
ponctuelle marquee comme executee. Elle suppose les schemas actuels non localises ; une
introduction de l'i18n imposerait de distinguer aussi les locales.

### Import historique

`strapi\src\index.ts` cherche `..\data` depuis le repertoire de lancement Strapi :

| Fichier | Structure attendue |
| --- | --- |
| `data\categories.json` | Tableau de categories |
| `data\products.json` | Objet contenant `products` |
| `data\order.json` | Objet contenant `orders` |

Si ce dossier est absent, l'import est ignore et Strapi continue son demarrage. L'import
est marque comme termine uniquement apres une execution complete ; si le dossier n'existe
pas encore, il pourra donc etre importe lors d'un prochain demarrage apres son ajout.

L'import actuel utilise `strapi.documents(...).create({ status: 'published', data })`.
Les categories et leurs relations utilisent les documentIds ; les references JSON
`items.productId` des commandes restent issues des IDs de produits ou de l'identifiant
historique en repli. Les entrees trouvees par `externalId` sont ignorees, pas mises a jour.
Le `status` des anciennes commandes est mappe vers `orderStatus`.

L'import initial est execute par `importInitialDataOnce` au bootstrap. Le marqueur
`initial-json-import-v1` est conserve dans le core store Strapi avec `type: 'core'` et
`name: 'commerce'`, et n'est ecrit qu'apres la fin complete de l'import. Une fois ce marqueur
present, les redemarrages ne relisent plus les fichiers et affichent un message de saut.
Les nouveaux changements aux JSON ne sont donc pas synchronises automatiquement. Pour
relancer volontairement l'import, retirer ce marqueur du core store ; les enregistrements
deja presents seront toujours ignores par `externalId`, et seuls les enregistrements
manquants seront crees. Ne pas supprimer le contenu de la base pour faire disparaitre les
messages de demarrage.

L'import est sequentiel et depend de l'ordre des categories : un parent doit avoir ete
traite avant son enfant. Une categorie produit introuvable est filtree ; un parent
introuvable devient `null`. Il n'y a pas encore de rapport strict de references manquantes,
de validation runtime complete des JSON ni de transaction globale de l'import.
Les dates historiques et les anciennes URLs ne sont pas automatiquement normalisees.
Un futur import peut donc reintroduire des chemins `/img/...` s'ils sont presents dans
ses fichiers.

### Publication : limite a traiter avant une boutique publique

Les lectures admin ne fournissent pas de `status` explicite. L'admin ajoute encore
`publishedAt` dans le payload de creation et ne propose pas de commande explicite de
publication lors des modifications.

Ne pas considerer cette date comme un substitut fiable a l'API de publication Strapi 5.
L'import publie explicitement, mais le flux admin doit encore definir une politique
coherente : travailler en brouillon puis publier, ou publier les changements immediatement.
Verifier les lectures `status=draft` et `status=published` avant de brancher un frontend.
Cette distinction est aussi critique pour la suppression physique des photos.

L'ancien content type `product-detail` a ete retire : pas de route, schema ou editeur
actuel. Ne pas le reutiliser implicitement ; un remplacement futur exige un nouveau modele.

## 10. Maintenance et verification

### Commandes disponibles

Depuis chaque dossier concerne :

```powershell
# Dans admin
npm run build
npm run preview
```

```powershell
# Dans strapi
npx tsc --noEmit
npm run build
npm run start
```

`admin:build` execute `tsc -b` puis `vite build`.
`strapi:start` sert l'application preparee pour la production ; construire avant.
Le preview Vite sert le build statique mais ne configure pas le proxy API de
developpement. Ce n'est pas une solution de deploiement de l'API.

Aucun script `test` ni suite automatisee dediee a l'admin commerce n'est defini dans les
manifestes actuels. Des verifications ponctuelles ont couvert creation/modification de
commande, creation de produit avec relations, uploads multiples, fichiers physiques,
miniatures, suppression et reponses 204. Ces scripts ponctuels ne constituent pas une
suite persistante disponible via `npm test`.

### Checklist de non-regression

| Modification | Verification minimale |
| --- | --- |
| Formulaire | Creation et edition ; fermeture/annulation ; champs supplementaires preserves |
| Relations categories | Parent, enfant, categorie profonde, exclusion de cycle, liste > 100 |
| Prix | Valeurs nulles, zero, decimales, promotion et unite API |
| JSON commande | Racines invalides, nombres/booleens/null, objets imbriques, ajout/retrait d'article |
| Upload | Principale, galerie multiple, categorie, URLs et existence disque des formats |
| Retrait photo | Aucune suppression avant sauvegarde ; remplacement ; maintien dans la galerie |
| Suppression contenu | 204 sans erreur JSON ; disparition de toutes les versions et des medias |
| Publication | Comparer brouillon et publie avant/apres mutation |
| Auth | Login Users & Permissions, expiration, droits insuffisants, deconnexion |
| Provider / Strapi upgrade | Upload, remplacement, formats et suppression dans chaque sous-dossier |

Utiliser des entrees et fichiers de test explicitement identifies, puis les nettoyer.
Ne pas tester la suppression avec une vraie photo partagee : la politique actuelle
la supprime definitivement pour tous les utilisateurs de cette URL.

### Sauvegardes

Les donnees SQLite et les images sont deux ensembles distincts : sauvegarder la base
**et** `strapi\public\uploads`. Restaurer la base seule ne restaure pas les images effacees.
Pour SQLite en cours d'utilisation, privilegier une sauvegarde coherente via l'API
`better-sqlite3.backup()` ou arreter le serveur avant une copie.

Des sauvegardes locales ont ete creees avant la migration des chemins et la reparation
des brouillons, sous `strapi\.tmp\before-image-paths-*.db` et
`strapi\.tmp\before-draft-repair-*.db`. Leur presence ne remplace pas une politique
de sauvegarde testee. Ne jamais publier ces bases : elles peuvent contenir des donnees client.

Ne pas supprimer `.tmp` comme simple cache : il contient la base par defaut.
`dist`, `node_modules` et les declarations generees ne doivent pas remplacer les sources
comme point d'edition.

### Diagnostic rapide

| Symptome | Premier controle |
| --- | --- |
| 400 document introuvable lors d'une relation | documentId valide, versions draft/published, relation cible |
| 500 sur categories avec populate | Utiliser `populate[parent]=true` |
| Erreur JSON apres DELETE | Retour 204 : ne pas parser un corps vide |
| Photo conservee apres suppression | Mutation via controller commerce ? URL `/uploads/` ? Fiche media ? Logs de nettoyage ? |
| 500 mais contenu disparu/enregistre | Lire le message de nettoyage ; verifier base et disque avant de reessayer |
| Photo affichee en local mais pas en production | Proxy `/uploads`, origine, volume persistant et URL stockee |
| Login refuse avec compte Strapi admin | Utiliser un compte Users & Permissions |
| 403 upload/CRUD | Permissions du role Users & Permissions de l'utilisateur connecte |
| Produit modifie invisible sur boutique | Version publiee non mise a jour |

## 11. Limites et evolution

### Avant un deploiement

1. Definir l'autorisation serveur et supprimer la dependance a un token privilegie
   injecte par le serveur de developpement. (FAIT : injection retiree du proxy Vite)
2. Configurer HTTPS, CORS, rate limiting et reverse proxy `/api` et `/uploads`. (FAIT: nginx.conf + DEPLOYMENT.md)
3. Definir publication, devise et precision monetaire.
4. Mettre les uploads et la base sur un stockage persistant, avec sauvegarde/restauration.
5. Gerer refresh/logout et l'expiration de session dans l'admin. (FAIT: cookies httpOnly)

### Ameliorations fonctionnelles et techniques

- Pagination et recherche serveur : les limites actuelles impactent aussi les selections,
  les statistiques et l'exclusion des descendants.
- Selection produit : `CategorySelector` affiche les racines et enfants directs seulement ;
  le tableau/select parent gerent deja des profondeurs arbitraires.
- Prevention des cycles serveur : l'exclusion actuelle appartient uniquement a l'UI.
- Normalisation de `parent`/`children` avec migration controlee.
- Calcul des totaux et validation metier des articles commandes, si cette fonctionnalite
  est souhaitee ; ne pas l'introduire silencieusement.
- Affichage `fullName` dans le tableau commandes et fiches de consultation non JSON.
- Validation serveur stricte des donnees JSON et reduction des `any` dans l'import.
- Gestion atomique ou file de nettoyage des medias, rapport d'orphelins sans suppression aveugle.
- Migration de la reparation des brouillons vers une migration versionnee.
- Extraction des composants de `App.tsx` et ajout de tests permanents.
- Accessibilite des modales : focus initial, piege de focus et touche Escape a completer.
- Stockage objet/CDN : remplacer l'adaptation locale en preservant le contrat d'URLs.

Le futur frontend doit consommer uniquement les donnees autorisees/publications souhaitees,
sans token privilegie dans son bundle. Les SEO actuels sont des valeurs de contenu :
leur presence dans l'API ne genere pas automatiquement les balises HTML de la boutique.

## 12. Consignes pour un developpeur ou une IA

Avant de modifier une fonctionnalite :

1. Lire le schema concerne, le helper API, `initialFormValues` et `formData`.
2. Verifier les controllers et helpers serveur affectes, pas uniquement l'interface.
3. Distinguer ce qui est stocke en base, affiche dans l'admin et publie pour les clients.
4. Reutiliser les helpers d'images, relations, montant et JSON existants.
5. Preserver les champs JSON inconnus et les relations non exposes dans les formulaires.
6. Sauvegarder avant migration, et verifier les anciennes versions publiees ainsi que les liens.
7. Executer les commandes de verification adaptees et tester le resultat persistant.
8. Mettre a jour ce document si le contrat API ou une regle metier change.

Invariants a ne pas perdre :

- `orderStatus` est l'etat metier ; `status` reste le parametre de publication Strapi.
- Les ecritures de nouveaux documents utilisent le Document Service, pas la creation
  directe de versions publiees avec le Query Engine.
- Les images commerce restent des URLs, et la galerie produit reste un tableau de strings.
- Les dossiers attendus sont `uploads\product` et `uploads\category`.
- Une suppression physique intervient apres une mutation reussie, pas au clic de retrait.
- La politique actuelle supprime les fichiers partages ; tout changement exige une decision.
- Les reponses DELETE vides sont normales et ne constituent pas une erreur de parsing.
- Les champs `*Cents` utilisent actuellement un facteur 100.
- Les secrets restent dans l'environnement serveur ; aucun token dans le code/documentation.
- Les fichiers `model-dashbord-html` sont une reference visuelle, pas une application a modifier.

Le contenu de ce guide est une photographie du code. Pour une reprise ulterieure, commencer
par comparer les manifestes, schemas, controllers et helpers cites avec leur etat courant.
