# Documentation multi-site (store)

Un **dossier = un site**. Un nouveau site s'ajoute sans modifier aucun fichier central.

## 1. Vue d'ensemble

| Partie | Techno | Rôle |
|---|---|---|
| `store/` | Angular 21 SSR | Vitrine multi-site |
| `admin/` | React / Vite | Back-office |
| `strapi/` | Strapi 5 | API et contenu |

Le site affiché est choisi selon le **host** de la requête (`x-forwarded-host` ou `host`) : domaine exact ou sous-domaine `<id>.xxx`. L'intercepteur HTTP envoie `x-shop-slug` = id du site à Strapi. Un hôte inconnu (ex. `localhost:4200`) affiche une page vide et n'appelle pas l'API.

## 2. Architecture des fichiers

```
store/
  scripts/
    generate-sites.mjs   découverte auto des sites -> _core/sites.generated.ts
    new-site.mjs         crée un site depuis _template
    check-site.mjs       valide un site
  src/app/
    layout/footer/       footer générique
    pages/home/          accueil générique
    sites/
      SITE-GUIDE.md      contrat pour l'agent IA
      _core/             site.model.ts, registry.ts, site.service.ts, shared-styles.ts, styles/*.css (CSS partagé)
      _template/         modèle à copier (marqueurs __ID__, __NAME__, ...)
      <id>/
        index.ts         export const site: SiteDefinition
        styles/tokens.css  seul CSS propre au site
        seed/seed.json     données Strapi
        seed/images/       logo, favicon, hero, bannière, produits, blog
strapi/scripts/import-site.cjs   importeur générique du seed
```

Les dossiers commençant par `_` ne sont pas des sites.

## 3. Fonctionnement

1. `generate-sites.mjs` (lancé par les hooks npm `pre*` : start, build, test, watch…) liste `sites/*/index.ts` et écrit `sites.generated.ts`.
2. `SiteService` résout le site depuis le host, puis charge les CSS dans l'ordre : `tokens.css` du site, CSS partagés (`/sites/_shared/*`), autres CSS du site.
3. `angular.json` copie les CSS : `sites/<id>/styles/*.css` vers `/sites/<id>/styles/` et `_core/styles/*.css` vers `/sites/_shared/`.
4. `home` et `footer` sont génériques ; les textes viennent de `site.config` (`footerIntro`). Une surcharge reste possible via `views` (repli sur `DEFAULT_VIEWS`).

## 4. Créer un nouveau site

```bash
cd store
npm run site:new -- <id> --name "Nom" --domain domaine.tn --tagline "Accroche" --category "Catégorie"
# éditer styles/tokens.css, seed/seed.json et seed/images/
npm run site:check -- <id>      # sans argument : tous les sites
npm run build

cd ../strapi
npm run site:import -- ../store/src/app/sites/<id>/seed
```

`<id>` : minuscules et chiffres (2 à 40), identique au dossier, au `tenant` du seed et à `x-shop-slug`.

## 5. tokens.css

Définir tous les jetons de `_template/styles/tokens.css` : `--color-*` et `--lart-*`, dont `--lart-paper`, `--lart-brand-from`, `--lart-brand-to`, `--lart-shadow-rgb` (format `R G B`), plus le bloc `[theme-color="dark"]`. Garder un contraste suffisant (WCAG AA).

## 6. Format de seed.json

- `tenant`, `shop {name, subdomain, domain}`, `owner {username, email}`
- `settings` : siteName, tagline, email, phone, addressLine, city, postalCode, country, openingHours, currency, shippingInfo, metaTitle, metaDescription, copyright, siteUrl, logo, favicon (chemins relatifs à `seed/`)
- `categories[]`, `blogCategories[]` : `{slug, name}`
- `products[]` : `{slug, title, priceCents (entier, millimes), description, categories[], image?}`
- `blogs[]` : `{slug, title, excerpt, content?, category, image?}`
- `pages[]` : `{slug, title, sections[{heading, text}]}` ; 7 pages obligatoires : a-propos, aide, cgv, garantie, livraison-retours, mentions-legales, confidentialite
- `home` : popularTerms, homeIntro, heroSlides[] (image obligatoire), reassuranceItems, banner, categories[], et `flashProducts | popularProducts | bestSellers | featuredProducts` = `"all"` ou liste de slugs

## 7. Importeur Strapi

`import-site.cjs` est idempotent : il crée shop, owner, settings, catégories, produits, blogs et home s'ils n'existent pas, et met à jour les pages. Les images produit/blog sont copiées dans `strapi/public/uploads/<tenant>/`, logo/favicon/home sont envoyés dans la médiathèque. Le mot de passe owner vient de `SITE_OWNER_PASSWORD`, sinon il est généré et affiché une seule fois.

## 8. Vérifications de `site:check`

- `index.ts` exporte `site`, id = nom du dossier, domaines uniques entre sites
- `tokens.css` présent avec les jetons requis
- seed : clés requises, slugs uniques, références résolues, images existantes, aucun marqueur `__XXX__`, pages légales présentes

## 9. Boutiques créées depuis l'admin (sites dynamiques, sans déploiement)

Un hôte absent du registre (hors `localhost` et IP) est traité comme une boutique potentielle : au démarrage, la
vitrine appelle `GET /api/site-theme` ; Strapi retrouve la boutique **active** dont le `domain` correspond, ou dont
le `subdomain`/`slug` est sous un domaine parent (`<label>.<base>`). Sans boutique, la page reste vide.

Procédure :

1. Admin → Boutiques → Nouvelle boutique (statut « Actif », domaine ou sous-domaine). Strapi crée aussi les
   réglages par défaut et les 7 pages légales à compléter.
2. Admin → Utilisateurs → créer l'utilisateur et le définir propriétaire de la boutique.
3. L'utilisateur se connecte et renseigne Paramètres : nom, logo, **couleur principale / d'accent**, contact, texte du pied de page, produits…
4. DNS : un enregistrement `*.<domaine-de-base>` (ou le domaine propre de la boutique) vers le serveur de la vitrine.

Configuration serveur : `SHOP_BASE_DOMAINS` (Strapi, domaines parents des sous-domaines) et `SSR_ALLOWED_HOSTS` (vitrine,
accepte les jokers, ex. `*.monsite.com`). Le thème est généré par `_core/theme-css.ts` (jetons `color-mix` à partir des
deux couleurs) ; le dossier `sites/<id>/` (tokens.css sur mesure, seed, vues) reste utile pour un site au design spécifique.

### Supprimer une boutique

Admin → Boutiques → icône corbeille (impossible pour la boutique par défaut). Il faut saisir l'identifiant (tenant) pour confirmer. La suppression est **définitive** : produits, catégories, commandes, messages, réservations, blog, pages, réglages, accueil, fichiers/photos (`uploads/<slug>`, médiathèque) et la boutique elle-même ; option : supprimer aussi le compte propriétaire.

## 10. Points d'attention

- `import-site.cjs` n'a pas encore été testé contre un Strapi réel.
- `lartdumeuble` n'a pas encore de seed (`site:check` échoue dessus).
- `sites.generated.ts` est généré ; on peut l'ajouter au `.gitignore`.
- `strapi/scripts/seed-secondelife.cjs` est remplacé par l'importeur.
- Quelques tests `ng test` échouent de façon aléatoire (déjà avant ces changements).
