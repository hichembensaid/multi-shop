# Copilot instructions

Multi-tenant shop platform with three independent npm projects (no root package.json; run commands inside each folder):

| Folder | Stack | Role |
|---|---|---|
| `strapi/` | Strapi 5 (TypeScript, SQLite/Postgres) | API + content, port 1337 |
| `store/` | Angular 21 SSR | Multi-site storefront (port 4200) |
| `admin/` | React + Vite + TS | Back-office (port 5173) |

Both frontends proxy `/api` and `/uploads` to `http://localhost:1337` in dev. Deployment (nginx, PM2 `ecosystem.config.cjs`, OVH VPS) is documented in the root `*.md` files (French).

## Commands

**strapi/**
- `npm run dev` (develop), `npm run build`, `npm start`
- Tests use `node:test` against the *compiled* output (`require('../dist/src/...')`), so build first: `npm run build; node --test tests/` — single file: `node --test tests/shop-isolation.test.cjs`
- Import a site's seed data: `npm run site:import -- ../store/src/app/sites/<id>/seed`

**store/**
- `npm start`, `npm run build`, `npm run build:prod`, `npm run serve:ssr`
- `npm test` (`ng test`); single file: `npx ng test --include src/app/core/cart.service.spec.ts`
- `npm run site:new -- <id> --name "Nom" --domain d.tn --tagline "..." --category "..."`, `npm run site:check -- [<id>]`
- `npm run sites:generate` runs automatically via `pre*` hooks (start/build/test/watch); it regenerates `sites/_core/sites.generated.ts` — don't hand-edit that file.

**admin/**
- `npm run dev`, `npm run build` (`tsc -b && vite build`). No test/lint scripts.

## Architecture

- **Multi-tenancy by host.** The storefront picks the site from the request host (`x-forwarded-host`/`host`; exact domain or `<id>.xxx` subdomain). `core/tenant.interceptor.ts` sends `x-shop-slug` (= site id) on every API call; Strapi resolves the shop via `src/utils/shop-context` and isolates data per shop (see `tests/shop-isolation.test.cjs`). Unknown hosts (e.g. `localhost:4200`) render an empty page and make no API calls.
- **One folder = one site** in `store/src/app/sites/<id>/` (`index.ts` exporting `SiteDefinition`, `styles/tokens.css`, `seed/seed.json` + images). Folders starting with `_` (`_core`, `_template`) are not sites. Adding a site must not require editing central files. `home` and `footer` are generic; per-site customization goes through `site.config` / `views` (falls back to `DEFAULT_VIEWS`). Read `sites/SITE-GUIDE.md` and `DOCUMENTATION-MULTI-SITE.md` before touching site code. `<id>` = lowercase alphanumerics, equal to folder name, seed `tenant`, and `x-shop-slug`.
- CSS load order (`SiteService`): site `tokens.css`, shared CSS (`/sites/_shared/*` from `_core/styles`), then other site CSS; `angular.json` copies these assets.
- **Strapi APIs** (`strapi/src/api/*`): shop, product, category, order, home (single type), page, blog, booking, message, setting, seo, media… The admin uses custom `/api/manage/*` endpoints (e.g. `GET/PUT /api/manage/home`, `POST /api/manage/home/publish`) distinct from the public storefront endpoints.
- **Page builder.** A page's `sections` (JSON `[{id, type, data}]`) is built from block definitions shared by all sites, stored as `strapi/src/page-blocks/*.json` (served by `GET /api/manage/page-blocks`, validated by `src/utils/page-sections.ts`). The admin form is generated from that catalog (`admin/src/components/pageBuilder`); the storefront renders each type in `store/src/app/shared/page-sections`. A new block type = new JSON + import in `page-sections.ts` + renderer case. Legacy `content` stays as fallback for pages without sections. Images upload to the `page` folder.
- **Global layout** (announcement bar) lives in `setting.layout` (`utils/site-layout.ts`; `GET /api/layout` public, `/api/manage/layout` admin; admin page "Mise en page").
- **Page preview**: the admin iframes the real storefront route `/__apercu` (origin = setting `siteUrl`, else `VITE_STOREFRONT_URL`, default `http://localhost:4200`) and sends unsaved sections by `postMessage`; the storefront only accepts origins listed in `environment.adminOrigins` (must be set for production).
- **Admin ↔ Strapi contract** is detailed in `ARCHITECTURE-ADMIN-STRAPI.md` (French); update it when an API contract or business rule changes.

## Conventions / invariants

- `orderStatus` is the business state; `status` is Strapi's draft/publish parameter.
- Create new documents with the Strapi Document Service, not Query Engine writes of published versions.
- Home edits save as draft; publishing is explicit. Required-field validation happens only at publish.
- Commerce images are URLs; the product gallery is an array of strings. Uploads live in `uploads/product` and `uploads/category`; physical file deletion happens only after a successful mutation.
- `*Cents` fields use a factor of 100. Empty DELETE responses are normal.
- Product relations are sent as `{ set: [documentId, ...] }`; preserve unknown JSON fields and relations not exposed in forms.
- Strapi runs as a single PM2 instance on purpose (in-memory anti-spam counters).
- Secrets stay in server env (`strapi/.env`, see `.env.example`); never commit tokens. `model-dashbord-html` files are visual references only.
- Docs and UI strings are in French.
