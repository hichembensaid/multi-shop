# Guide de déploiement production

## Architecture

```
                    Nginx (port 80)
                          |
          +---------------+---------------+
          |               |               |
      /admin/         /api/          /uploads/
          |               |               |
          v               v               v
    Admin (4173)    Strapi (1337)    Strapi (1337)
```

## Étapes de déploiement

### 1. Builder l'admin React

```powershell
cd admin
npm run build
```

Le build est généré dans `admin/dist/`.

### 2. Servir l'admin en static

Utiliser `vite preview` ou un serveur static :

```powershell
cd admin
npm run preview -- --port 4173
```

Ou avec un serveur static (serve, http-server, etc.)

### 3. Configurer Nginx

Copier `nginx.conf` vers `/etc/nginx/nginx.conf` (Linux) ou adapter pour Windows.

### 4. Démarrer les services

```powershell
# Terminal 1: Strapi
cd strapi
npm run start

# Terminal 2: Admin preview
cd admin
npm run preview -- --port 4173

# Terminal 3: Nginx
nginx -c /path/to/commerce/nginx.conf
```

## Configuration HTTPS

### Option 1 : Certificats Let's Encrypt (gratuit)

```bash
# Installer certbot
sudo apt install certbot python3-certbot-nginx

# Obtenir le certificat
sudo certbot --nginx -d domain.com

# Renouvellement automatique
sudo certbot renew --dry-run
```

### Option 2 : Certificats auto-signés (développement)

```bash
# Générer les certificats
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout ssl/key.pem -out ssl/cert.pem \
  -subj "/C=FR/ST=Region/L=Ville/O=Organisation/CN=domain.com"
```

### Option 3 : Certificats purchased

Acheter un certificat auprès d'une autorité de certification (DigiCert, GlobalSign, etc.)

### Configuration Nginx avec HTTPS

```nginx
server {
    listen 443 ssl http2;
    server_name domain.com;

    # Certificats
    ssl_certificate /path/to/ssl/cert.pem;
    ssl_certificate_key /path/to/ssl/key.pem;

    # Configuration SSL recommandée
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # HSTS (force HTTPS)
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Rediriger HTTP vers HTTPS
    server {
        listen 80;
        server_name domain.com;
        return 301 https://$server_name$request_uri;
    }
}
```

### Certificats pour Strapi

Strapi nécessite HTTPS pour les cookies sécurisés. Configurer dans `strapi/config/plugins.ts` :

```typescript
'users-permissions': {
  config: {
    jwtManagement: 'refresh',
    sessions: {
      httpOnly: true,
      secure: true, // Requis pour HTTPS
      sameSite: 'strict',
    },
  },
},
```

## Variables d'environnement production

### Strapi (strapi/.env)
```
HOST=127.0.0.1
PORT=1337
DATABASE_CLIENT=sqlite
DATABASE_FILENAME=.tmp/data.db
APP_KEYS=...
ADMIN_JWT_SECRET=...
API_TOKEN_SALT=...
TRANSFER_TOKEN_SALT=...
ENCRYPTION_KEY=...
```

### Protection du formulaire de contact

Les protections applicatives sont actives sans cle externe :

- Strapi limite les tentatives de contact a **5 par IP / 10 minutes** et
  **100 au total / 10 minutes**, y compris les requetes refusees.
- Les challenges anti-robot sont limites a **20 par IP / minute** et **300 au total / minute**.
- Chaque envoi exige une preuve de travail SHA-256 signee par le serveur, liee a l'IP,
  valable 5 minutes et utilisable une seule fois. Le navigateur la calcule automatiquement.
  Ce mecanisme ralentit les robots ; il ne prouve pas qu'un visiteur est humain.
- Champ piege anti-spam, JSON non compresse de **16 Kio maximum**, taille obligatoire
  (les envois chunked directs sont refuses), maximum **16 requetes simultanees**
  et delai de traitement de **10 secondes**. Les erreurs conservent la saisie du formulaire.
- Nginx applique une limite supplementaire de **1 envoi / minute / IP**, avec une
  tolerance de 2 envois rapproches, et borne les connexions et les delais.
  Copier aussi les deux emplacements de contact dans le serveur HTTPS de production.

**Perimetre obligatoire en production :**

1. Servir la boutique en HTTPS (Web Crypto exige HTTPS ou localhost).
2. Garder Strapi sur `127.0.0.1` et fermer le port 1337 au public dans le pare-feu.
   Un ancien `HOST=0.0.0.0` dans l'environnement doit etre remplace.
   En conteneurs, un reseau prive peut necessiter `HOST=0.0.0.0`, mais ne pas publier
   le port Strapi et ne pas faire confiance aux en-tetes d'IP d'un client.
3. Nginx doit ecraser `X-Real-IP`. Strapi n'accepte cet en-tete que d'un pair loopback.
   Avec un CDN, configurer `set_real_ip_from` uniquement pour ses plages officielles
   et son en-tete d'IP documente ; ne jamais faire confiance a toutes les IP.
4. Activer la protection DDoS/WAF chez l'hebergeur ou un CDN et restreindre l'origine
   aux adresses de ce proxy. Le code applicatif ne peut pas empecher une saturation
   de la bande passante.
5. Ces compteurs et les preuves consommees sont bornes et **locaux au processus**.
   Un redemarrage les reinitialise. Garder un seul processus Strapi derriere ce Nginx ;
   avant un deploiement multi-instance, utiliser un stockage partage atomique
   pour les compteurs et les preuves consommees.

Verifier `nginx -t` avant de recharger la configuration adaptee au serveur.
Surveiller les reponses 429/408/413 et l'espace disque ; ajuster les plafonds apres
observation du trafic reel, sans desactiver les controles.

### Admin (admin/.env)
```
VITE_API_URL=
```
- `VITE_API_URL` vide = utilise le proxy Nginx (même origine)
- `VITE_API_URL=https://api.example.com` = appelle une origine différente

## CORS

Le CORS est configuré dans `strapi/config/middlewares.ts` via la variable d'environnement `CORS_ORIGIN`.

### Configuration

```bash
# Dans strapi/.env
CORS_ORIGIN=http://localhost:5173,http://localhost:4173,https://admin.example.com
```

### Origines par défaut

- Développement : `http://localhost:5173` (Vite), `http://localhost:4173` (preview)
- Production : origine(s) du frontend configurée(s) dans `CORS_ORIGIN`
- Multi-site : les domaines et sous-domaines des boutiques actives sont ajoutés automatiquement (cache 60 s)

### Multi-site : sécurité du tenant

```bash
# strapi/.env et environnement du SSR du store : même valeur secrète (ex. openssl rand -hex 32)
INTERNAL_API_KEY=...
# Domaines parents des sous-domaines de boutiques (défaut en production : lart-du-meuble.tn)
SHOP_BASE_DOMAINS=lart-du-meuble.tn
```

- Un visiteur ne choisit pas sa boutique librement : `x-shop-slug` n'est accepté que si l'`Origin`/`Referer` appartient à cette boutique (domaine, slug ou sous-domaine).
- Le SSR du store envoie `x-internal-key` : avec la bonne clé, `x-shop-slug` et `x-forwarded-host` sont acceptés.
- En production, sans `INTERNAL_API_KEY`, aucun appel n'est considéré comme interne (hors production, tout l'est).

### Avec Nginx (même origine)

Si l'admin et l'API passent par le même Nginx, le CORS n'est pas nécessaire car c'est la même origine.

## Rate Limiting

Le rate limiting est configuré dans `nginx.conf` pour protéger contre les attaques par force brute et les abus API.

### Zones configurées

| Zone | Limite | Usage |
|------|--------|-------|
| `common` | 10 req/s | Pages statiques, uploads |
| `api` | 5 req/s | API Strapi |
| `login` | 3 req/min | Connexion (protection brute force) |

### Personnalisation

```nginx
# Ajuster les limites
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=login:10m rate=5r/m;
```

### Tester le rate limiting

```bash
# Tester avec curl
for i in {1..10}; do curl -I http://domain.com/api/products; done
```

Après 5 requêtes, Nginx retournera `503 Service Temporarily Unavailable`.

## Security Headers

Les headers de sécurité sont configurés dans `nginx.conf` pour protéger contre les attaques courantes.

### Headers activés

| Header | Valeur | Protection |
|--------|--------|------------|
| X-Frame-Options | SAMEORIGIN | Empêche le clickjacking |
| X-Content-Type-Options | nosniff | Empêche le MIME sniffing |
| X-XSS-Protection | 1; mode=block | Protection XSS (legacy) |
| Referrer-Policy | strict-origin-when-cross-origin | Contrôle le referer |
| Content-Security-Policy | default-src 'self'... | Prévention XSS et injections |

### HSTS (HTTPS uniquement)

Activer HSTS en HTTPS pour forcer les connexions sécurisées :

```nginx
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
```

- `max-age=31536000` = 1 an
- `includeSubDomains` = s'applique aux sous-domaines