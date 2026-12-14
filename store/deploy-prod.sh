#!/usr/bin/env bash
# Déploiement production du front Angular SSR.
# Usage :
#   SSR_ALLOWED_HOSTS=monsite.com,www.monsite.com ./deploy-prod.sh
# Variables (valeurs par défaut entre parenthèses) :
#   API_ORIGIN (http://localhost:1337)  PORT (4000)  SSR_ALLOWED_HOSTS (obligatoire)
set -euo pipefail

cd "$(dirname "$0")"

export API_ORIGIN="${API_ORIGIN:-http://localhost:1337}"
export PORT="${PORT:-4000}"
: "${SSR_ALLOWED_HOSTS:?Définir SSR_ALLOWED_HOSTS, ex. monsite.com,www.monsite.com}"
: "${SITE_URL:?Définir SITE_URL, ex. https://monsite.com}"
export SSR_ALLOWED_HOSTS SITE_URL

echo "==> Installation des dépendances"
npm ci --legacy-peer-deps

echo "==> Build production"
npm run build

if command -v pm2 >/dev/null 2>&1; then
  echo "==> (Re)démarrage avec pm2 (port $PORT)"
  pm2 startOrReload ecosystem.config.cjs --env production --update-env
  pm2 save
else
  echo "==> pm2 introuvable : démarrage direct (Ctrl+C pour arrêter)"
  exec npm run serve:ssr
fi

echo "==> Terminé : http://127.0.0.1:$PORT"

