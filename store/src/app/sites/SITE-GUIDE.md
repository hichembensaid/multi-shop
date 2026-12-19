# Guide « nouveau site » (contrat pour l'agent IA)

**Un dossier = un site.** Aucun fichier central à modifier : le site est découvert automatiquement.

## Commandes

```bash
cd store
npm run site:new -- <id> --name "Nom" --domain domaine.tn --tagline "Accroche" --category "Catégorie"
npm run site:check -- <id>      # valide structure, tokens CSS, seed (sans argument : tous les sites)
npm run build                   # régénère le registre puis compile

cd ../strapi
npm run site:import -- ../store/src/app/sites/<id>/seed   # importe le seed dans Strapi (idempotent)
```

`<id>` : minuscules/chiffres, identique au dossier, au `tenant` du seed et à l'en-tête `x-shop-slug`.

## Structure

```
sites/<id>/
  index.ts          export const site: SiteDefinition (id, domains, config.footerIntro)
  styles/tokens.css jetons de couleurs (seul CSS propre au site ; le reste est partagé dans _core/styles)
  styles/<nom>.css    un fichier vide par CSS partagée de _core/styles (base, header, home, product-cards, product,
                      home-sections, footer, motion), chargé juste après elle pour la surcharger
  styles/overrides.css surcharges CSS du site (vide à la création, chargé en dernier)
  seed/seed.json    données Strapi
  seed/images/      logo, favicon, hero, bannière, images produits/blog
```

Les dossiers commençant par `_` (`_core`, `_template`) ne sont pas des sites. Référence complète : `secondelife/`.

## tokens.css

Définir tous les jetons de `_template/styles/tokens.css` (`--color-*`, `--lart-*`, dont `--lart-paper`,
`--lart-brand-from`, `--lart-brand-to`, `--lart-shadow-rgb` au format `R G B`), plus le bloc sombre
(`[theme-color="dark"]`, comme la référence). Garder un contraste de texte suffisant (WCAG AA).

## seed.json

- `tenant` = `<id>` ; `shop {name, subdomain, domain}` ; `owner {username, email}`
- `settings` : `siteName, tagline, email, phone, addressLine, city, postalCode, country, openingHours, currency, shippingInfo, metaTitle, metaDescription, copyright, siteUrl, logo, favicon, layout` (logo/favicon = chemins relatifs à `seed/` ; `layout.announcement` = bandeau d'annonce `{enabled, message, linkLabel, linkUrl, tone, dismissible}`)
- `categories[]`, `blogCategories[]` : `{slug, name}` — slugs préfixés par l'id (ex. `<id>-mobilier`)
- `products[]` : `{slug, title, priceCents (millimes, entier), description, categories[slugs], image?}`
- `blogs[]` : `{slug, title, excerpt, content?, category, image?}`
- `pages[]` : `{slug, title, sections[{heading, text}], blocks?}` — `blocks` (optionnel) = page builder `[{id, type, data}]` (types : `strapi/src/page-blocks/*.json` ; `richtext.data.content` peut être une chaîne), validé à l'import ; `sections` reste le contenu de repli. Les 7 pages légales sont obligatoires :
  `a-propos, aide, cgv, garantie, livraison-retours, mentions-legales, confidentialite`
- `home` : `popularTerms, homeIntro, heroSlides[{…, image}]` (image obligatoire), `reassuranceItems, banner, categories[slugs]`,
  et `flashProducts | popularProducts | bestSellers | featuredProducts` = `"all"` ou liste de slugs produits

Slugs uniques, références résolues, images existantes, aucun marqueur `__XXX__` restant : `site:check` le vérifie.

## Checklist

1. `site:new` → 2. écrire `tokens.css` → 3. écrire `seed.json` + images → 4. `site:check` OK → 5. `npm run build` OK
→ 6. `site:import` → 7. ouvrir `http://<id>.localhost:4200` (ou le domaine).

Les vues `home`/`footer` sont génériques ; ne les surcharger (`views` dans `SiteDefinition`) qu'en dernier recours.
