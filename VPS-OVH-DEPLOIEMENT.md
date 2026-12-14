# Déploiement sur un VPS OVH (Ubuntu 24.04)

Guide pas à pas pour installer le projet sur un VPS OVH (offre VPS-2 recommandée : 4 vCores, 8 Go RAM).

## Architecture finale

```
Internet ──> Nginx (80/443, HTTPS Let's Encrypt)
               ├─ www.lart-du-meuble.tn    ──── tout                ─> Angular SSR 127.0.0.1:4000
               ├─ api.lart-du-meuble.tn    ──── /api/, /uploads/    ─> Strapi  127.0.0.1:1337
               └─ admin.lart-du-meuble.tn  ──── tout                ─> fichiers statiques admin/dist
Strapi ──> PostgreSQL 127.0.0.1:5432
PM2 gère : Strapi + Angular SSR
```

> Remplacez `lart-du-meuble.tn` par votre domaine si besoin. Les domaines sont aussi codés dans
> `store/ecosystem.config.cjs`, `store/src/environments/environment.ts` (apiUrl/mediaUrl)
> et `strapi/config/middlewares.ts` (CORS) : gardez-les cohérents.

---

## 0. Avant de commencer

1. Dans l'espace client OVH, installez le VPS avec l'image **Ubuntu 24.04** (sans panneau de contrôle).
2. Ajoutez votre clé SSH publique à la création du VPS (recommandé).
3. Chez votre registrar DNS, créez des enregistrements **A** vers l'IP du VPS :
   - `lart-du-meuble.tn`
   - `www.lart-du-meuble.tn`
   - `api.lart-du-meuble.tn`
   - `admin.lart-du-meuble.tn`
4. Sur votre PC, préparez l'export des données (voir l'étape 11) : `strapi-backup-pg.tar.gz`.

---

## 1. Connexion et mise à jour du système

```bash
ssh ubuntu@IP_DU_VPS        # ou root@IP_DU_VPS selon l'image OVH

sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl build-essential ufw unzip ca-certificates gnupg
sudo timedatectl set-timezone Africa/Tunis
```

## 2. Swap de sécurité (2 Go)

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

## 3. Pare-feu

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

> Ne jamais ouvrir les ports 1337, 4000 ni 5432 : tout passe par Nginx.

## 4. Utilisateur dédié (recommandé)

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG sudo deploy
sudo mkdir -p /home/deploy/.ssh
sudo cp ~/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
sudo chown -R deploy:deploy /home/deploy/.ssh
sudo chmod 700 /home/deploy/.ssh && sudo chmod 600 /home/deploy/.ssh/authorized_keys
# Pour sudo sans mot de passe (optionnel) :
echo 'deploy ALL=(ALL) NOPASSWD:ALL' | sudo tee /etc/sudoers.d/deploy
```

Reconnectez-vous ensuite avec `ssh deploy@IP_DU_VPS`. Les étapes suivantes se font avec cet utilisateur.

## 5. Node.js 22 LTS + PM2

Strapi 5.63 exige Node `>=22 <=26`.

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v

sudo npm install -g pm2
```

## 6. PostgreSQL

```bash
sudo apt install -y postgresql postgresql-contrib
sudo systemctl enable --now postgresql
```

Créer l'utilisateur et la base (remplacez `MOT_DE_PASSE_SOLIDE`) :

```bash
sudo -u postgres psql -c "CREATE USER strapi WITH PASSWORD 'MOT_DE_PASSE_SOLIDE';"
sudo -u postgres psql -c "CREATE DATABASE strapi OWNER strapi;"
```

PostgreSQL écoute par défaut uniquement sur `127.0.0.1` : ne changez pas cela.

## 7. Récupérer le code

```bash
sudo mkdir -p /var/www && sudo chown deploy:deploy /var/www
cd /var/www
git clone URL_DE_VOTRE_DEPOT commerce
cd commerce
```

> Sans dépôt Git : depuis votre PC, `scp -r commerce deploy@IP_DU_VPS:/var/www/`
> (sans `node_modules`, `dist`, `.tmp`, `.env`).

---

## 8. Strapi (API + base de données)

### 8.1 Fichier `.env`

Générez les secrets :

```bash
for i in 1 2 3 4; do openssl rand -base64 16; done        # 4 clés pour APP_KEYS
for i in 1 2 3 4 5; do openssl rand -base64 32; done      # API_TOKEN_SALT, ADMIN_JWT_SECRET, TRANSFER_TOKEN_SALT, JWT_SECRET, ENCRYPTION_KEY
```

Créez `strapi/.env` :

```bash
cd /var/www/commerce/strapi
nano .env
```

```dotenv
HOST=127.0.0.1
PORT=1337
NODE_ENV=production

APP_KEYS="cle1,cle2,cle3,cle4"
API_TOKEN_SALT=...
ADMIN_JWT_SECRET=...
TRANSFER_TOKEN_SALT=...
JWT_SECRET=...
ENCRYPTION_KEY=...

DATABASE_CLIENT=postgres
DATABASE_HOST=127.0.0.1
DATABASE_PORT=5432
DATABASE_NAME=strapi
DATABASE_USERNAME=strapi
DATABASE_PASSWORD=MOT_DE_PASSE_SOLIDE
DATABASE_SSL=false

# Origines autorisées (CORS)
CORS_ORIGIN=https://www.lart-du-meuble.tn,https://admin.lart-du-meuble.tn

# URL publique du site (sitemap, SEO)
SITE_URL=https://www.lart-du-meuble.tn

# URL publique de Strapi (derrière Nginx)
PUBLIC_URL=https://api.lart-du-meuble.tn
IS_PROXIED=true
```

```bash
chmod 600 .env
```

### 8.2 Installation et build

```bash
cd /var/www/commerce/strapi
npm ci
NODE_ENV=production NODE_OPTIONS=--max-old-space-size=3072 npm run build
```

### 8.3 Import des données (avant le premier démarrage)

Copiez l'archive depuis votre PC (**PowerShell Windows**) :

```powershell
scp D:\project2\commerce\strapi-backup-pg.tar.gz deploy@IP_DU_VPS:/var/www/commerce/
```

Puis sur le VPS :

```bash
cd /var/www/commerce/strapi
NODE_ENV=production npx strapi import -f ../strapi-backup-pg.tar.gz --force
```

Cette commande restaure le contenu **et** les images dans `strapi/public/uploads`.
Au tout premier lancement, Strapi remplit la base depuis `data/*.json` si elle est vide ;
l'option `--force` remplace ensuite ces données par celles de l'archive.

Vérification :

```bash
sudo -u postgres psql -d strapi -c "select count(*) from products;"
ls strapi/public/uploads | head
```

### 8.4 Démarrage avec PM2

```bash
cd /var/www/commerce/strapi
cat > ecosystem.config.cjs <<'EOF'
module.exports = {
  apps: [
    {
      name: 'strapi',
      script: 'node_modules/@strapi/strapi/bin/strapi.js',
      args: 'start',
      cwd: __dirname,
      instances: 1,          // garder UN seul processus (compteurs anti-spam locaux)
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '1G',
      env: { NODE_ENV: 'production' },
    },
  ],
};
EOF

pm2 start ecosystem.config.cjs
pm2 logs strapi --lines 30
curl -i http://127.0.0.1:1337/api/products | head -5
```

### 8.5 Créer l'administrateur Strapi

Le panneau Strapi (`/admin` sur le port 1337) n'est pas exposé publiquement.
Accédez-y via un tunnel SSH depuis votre PC :

```powershell
ssh -L 1337:127.0.0.1:1337 deploy@IP_DU_VPS
```

Ouvrez `http://localhost:1337/admin` et créez (ou retrouvez) le compte administrateur.

---

## 9. Boutique Angular SSR

```bash
cd /var/www/commerce/store
```

Vérifiez `ecosystem.config.cjs` : `SSR_ALLOWED_HOSTS`, `SITE_URL` et `API_ORIGIN` doivent correspondre à votre domaine, puis :

```bash
npm ci --legacy-peer-deps
NODE_OPTIONS=--max-old-space-size=3072 npm run build

pm2 start ecosystem.config.cjs --env production
pm2 logs store-ssr --lines 30

curl -i http://127.0.0.1:4000/boutique | head -5     # 200 attendu
```

> Si la page est vide : vérifiez `SSR_ALLOWED_HOSTS` (message « Header "host" ... is not allowed »).

Pour passer en 2 instances en cluster (plus tard, si le CPU le justifie), modifiez dans `ecosystem.config.cjs` :
`instances: 2, exec_mode: 'cluster'`.

## 10. Panneau d'administration React

```bash
cd /var/www/commerce/admin
echo "VITE_API_URL=https://api.lart-du-meuble.tn" > .env.production
npm ci
NODE_OPTIONS=--max-old-space-size=3072 npm run build
ls dist
```

Les fichiers statiques sont dans `/var/www/commerce/admin/dist` (servis directement par Nginx).

### Sauvegarde du démarrage automatique PM2

```bash
pm2 save
pm2 startup systemd -u deploy --hp /home/deploy
# Exécutez la commande "sudo env PATH=..." affichée par la ligne précédente, puis :
pm2 save
pm2 status
```

---

## 11. Préparer l'archive de données sur votre PC (si pas déjà fait)

Sur votre PC, Strapi arrêté, avec Node 22 :

```powershell
cd D:\project2\commerce\strapi
npx strapi export --no-encrypt -f ..\strapi-backup
```

Si votre base locale est encore SQLite, l'archive doit être corrigée pour PostgreSQL
(champs `blocks`/`json` contenant du texte brut). Utilisez le fichier déjà prêt :
`D:\project2\commerce\strapi-backup-pg.tar.gz`.

---

## 12. Nginx

```bash
sudo apt install -y nginx
sudo systemctl enable --now nginx
sudo rm -f /etc/nginx/sites-enabled/default
```

### 12.1 Zones de limitation (une seule fois)

```bash
sudo tee /etc/nginx/conf.d/rate-limit.conf >/dev/null <<'EOF'
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=contact:10m rate=1r/m;
limit_conn_zone $binary_remote_addr zone=perip:10m;
EOF
```

### 12.2 Site de la boutique (www)

```bash
sudo tee /etc/nginx/sites-available/lart-du-meuble >/dev/null <<'EOF'
# Domaine nu -> www (canonique : https://www.lart-du-meuble.tn)
server {
    listen 80;
    server_name lart-du-meuble.tn;
    return 301 https://www.lart-du-meuble.tn$request_uri;
}

server {
    listen 80;
    server_name www.lart-du-meuble.tn;

    client_max_body_size 20m;
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    # Boutique Angular SSR (l'API et les images sont sur api.lart-du-meuble.tn)
    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
```

> Le projet contient aussi `nginx-performance.conf` et `nginx-performance-locations.conf`
> (cache, limites de contact). Reprenez-en les blocs utiles avant la mise en production.
> Vérifiez l'URL réelle du formulaire de contact dans le code, puis adaptez la regex
> `location ~ ^/api/(contact|messages?)`.

### 12.3 Site de l'administration (admin)

```bash
sudo tee /etc/nginx/sites-available/lart-du-meuble-admin >/dev/null <<'EOF'
server {
    listen 80;
    server_name admin.lart-du-meuble.tn;

    client_max_body_size 50m;
    root /var/www/commerce/admin/dist;
    index index.html;

    # L'admin appelle l'API sur https://api.lart-du-meuble.tn (VITE_API_URL)
    location / {
        try_files $uri /index.html;
    }
}
EOF
```

### 12.4 API Strapi (api)

```bash
sudo tee /etc/nginx/sites-available/lart-du-meuble-api >/dev/null <<'EOF'
server {
    listen 80;
    server_name api.lart-du-meuble.tn;

    client_max_body_size 50m;
    gzip on;
    gzip_types application/json image/svg+xml;

    # Formulaire de contact : limite stricte (déclaré avant /api/)
    location ~ ^/api/(contact|messages?)(/|$) {
        limit_req zone=contact burst=2 nodelay;
        limit_conn perip 4;
        client_max_body_size 32k;
        proxy_pass http://127.0.0.1:1337;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 10s;
    }

    location /api/ {
        limit_req zone=api burst=30 nodelay;
        proxy_pass http://127.0.0.1:1337;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }

    location /uploads/ {
        proxy_pass http://127.0.0.1:1337;
        proxy_set_header Host $host;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # Le panneau Strapi (/admin) n'est pas exposé : accès par tunnel SSH uniquement
    location / {
        return 404;
    }
}
EOF
```

### 12.5 Activation

```bash
sudo ln -s /etc/nginx/sites-available/lart-du-meuble /etc/nginx/sites-enabled/
sudo ln -s /etc/nginx/sites-available/lart-du-meuble-admin /etc/nginx/sites-enabled/
sudo ln -s /etc/nginx/sites-available/lart-du-meuble-api /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

Droits de lecture sur `admin/dist` :

```bash
chmod o+x /var/www /var/www/commerce /var/www/commerce/admin
```

## 13. HTTPS (Let's Encrypt)

Les enregistrements DNS doivent déjà pointer vers le VPS.

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx \
  -d lart-du-meuble.tn -d www.lart-du-meuble.tn -d api.lart-du-meuble.tn -d admin.lart-du-meuble.tn \
  --redirect -m votre@email.com --agree-tos --no-eff-email

sudo certbot renew --dry-run     # test du renouvellement automatique
```

Certbot ajoute les blocs `listen 443 ssl` et la redirection HTTP -> HTTPS.
La redirection `lart-du-meuble.tn` -> `https://www.lart-du-meuble.tn` est déjà gérée par le premier bloc `server` (12.2) ;
certbot y ajoute le HTTPS. Le site public est donc toujours servi sur `https://www.lart-du-meuble.tn`.

---

## 14. Sauvegardes (indispensable)

Les sauvegardes OVH ne gardent que 24 h. Mettez en place des sauvegardes de la base et des images.

```bash
sudo mkdir -p /var/backups/commerce && sudo chown deploy:deploy /var/backups/commerce

cat > /home/deploy/backup.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
D=/var/backups/commerce
STAMP=$(date +%F_%H%M)
PGPASSWORD='MOT_DE_PASSE_SOLIDE' pg_dump -h 127.0.0.1 -U strapi strapi | gzip > "$D/db_$STAMP.sql.gz"
tar -czf "$D/uploads_$STAMP.tar.gz" -C /var/www/commerce/strapi/public uploads
find "$D" -type f -mtime +14 -delete
EOF
chmod 700 /home/deploy/backup.sh

( crontab -l 2>/dev/null; echo "30 3 * * * /home/deploy/backup.sh >> /home/deploy/backup.log 2>&1" ) | crontab -
```

Récupérez régulièrement ces fichiers hors du VPS (depuis votre PC) :

```powershell
scp deploy@IP_DU_VPS:/var/backups/commerce/* D:\backups\commerce\
```

Restauration de la base :

```bash
gunzip -c db_AAAA-MM-JJ_HHMM.sql.gz | PGPASSWORD='...' psql -h 127.0.0.1 -U strapi strapi
```

---

## 15. Vérifications finales

```bash
pm2 status
curl -I https://www.lart-du-meuble.tn
curl -I https://api.lart-du-meuble.tn/api/products
curl -I https://admin.lart-du-meuble.tn
sudo ss -tlnp | grep -E '1337|4000|5432'    # doivent écouter sur 127.0.0.1 uniquement
sudo ufw status
```

---

## 16. Mises à jour ultérieures

```bash
cd /var/www/commerce
git pull

# Strapi
cd strapi && npm ci && NODE_ENV=production npm run build && pm2 reload strapi

# Boutique
cd ../store && npm ci --legacy-peer-deps && npm run build && pm2 reload store-ssr

# Admin
cd ../admin && npm ci && npm run build        # Nginx sert directement dist/, pas de redémarrage
```

## 17. Commandes utiles

```bash
pm2 status                       # état des processus
pm2 logs strapi --lines 100      # logs Strapi
pm2 logs store-ssr --lines 100   # logs SSR
pm2 restart strapi               # redémarrer Strapi
sudo nginx -t && sudo systemctl reload nginx
sudo tail -f /var/log/nginx/error.log
sudo systemctl status postgresql
htop                             # CPU / RAM (sudo apt install htop)
df -h                            # espace disque
```

## 18. Dépannage rapide

| Problème | Piste |
|---|---|
| `502 Bad Gateway` | Le processus PM2 est arrêté : `pm2 status`, `pm2 logs` |
| Build qui plante (mémoire) | Vérifier le swap (`free -h`), garder `--max-old-space-size=3072` |
| Page boutique vide | `SSR_ALLOWED_HOSTS` incorrect dans `store/ecosystem.config.cjs` |
| Erreur CORS dans l'admin | `CORS_ORIGIN` dans `strapi/.env`, puis `pm2 restart strapi` |
| Images absentes | Vérifier `strapi/public/uploads` et le bloc `/uploads/` de Nginx |
| Erreur `ECONNREFUSED 5432` | `sudo systemctl status postgresql`, identifiants du `.env` |
| `database is locked` | Le `.env` est resté sur `DATABASE_CLIENT=sqlite` |

## 19. Checklist sécurité

- [ ] Connexion SSH par clé uniquement (`PasswordAuthentication no` dans `/etc/ssh/sshd_config`, puis `sudo systemctl restart ssh`)
- [ ] `ufw` actif : ports 22, 80, 443 uniquement
- [ ] Strapi sur `127.0.0.1`, PostgreSQL sur `127.0.0.1`
- [ ] Secrets du `.env` régénérés (aucun `tobemodified`), fichier en `chmod 600`
- [ ] Mot de passe PostgreSQL fort (différent de `strapi`)
- [ ] HTTPS actif et renouvellement certbot testé
- [ ] Sauvegardes automatiques en place et copiées hors du VPS
- [ ] `sudo apt install unattended-upgrades` pour les mises à jour de sécurité automatiques
