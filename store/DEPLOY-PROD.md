# Déploiement production (Angular SSR)

## Prérequis
- Node.js 20+ (idéalement 22 LTS), npm
- Strapi lancé (par défaut `http://localhost:1337`)
- `pm2` (optionnel mais recommandé) : `npm i -g pm2`

## Variables d'environnement
| Variable | Rôle | Défaut |
|---|---|---|
| `API_ORIGIN` | Adresse interne de Strapi, utilisée par le serveur SSR | `http://localhost:1337` |
| `SSR_ALLOWED_HOSTS` | Domaines autorisés (séparés par des virgules). **Obligatoire en prod** | `localhost,127.0.0.1` |
| `SITE_URL` | URL publique du site (https, sans slash final) : canonical, `og:url`, JSON-LD. **Obligatoire en prod** | `http://localhost:4000` |
| `PORT` | Port du serveur Node SSR | `4000` |

## Déploiement rapide
```bash
cd store
SSR_ALLOWED_HOSTS=monsite.com,www.monsite.com ./deploy-prod.sh
```

## Déploiement manuel
```bash
cd store
npm ci --legacy-peer-deps
npm run build
API_ORIGIN=http://localhost:1337 SSR_ALLOWED_HOSTS=monsite.com,www.monsite.com PORT=4000 npm run serve:ssr
```

## Avec pm2
Adapter `SSR_ALLOWED_HOSTS` dans `ecosystem.config.cjs`, puis :
```bash
pm2 start ecosystem.config.cjs --env production
pm2 save && pm2 startup
```

## Nginx
`/api` et `/uploads` restent routés vers Strapi ; le reste va vers le SSR.
```nginx
location /api/     { proxy_pass http://127.0.0.1:1337; }
location /uploads/ { proxy_pass http://127.0.0.1:1337; }

location / {
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Vérification
```bash
curl -i http://127.0.0.1:4000/boutique          # 200 + HTML complet
curl -i http://127.0.0.1:4000/page-inexistante  # 404
```
Si la réponse contient peu de HTML (`<app-root></app-root>` vide), vérifier `SSR_ALLOWED_HOSTS`
(le log signale « Header "host" ... is not allowed »).

