#!/bin/sh
# Run ON the server, from anywhere inside the repo checkout:  sh deploy/deploy.sh
# Idempotent. Needs deploy/.env.production. Prints no secrets.
set -eu
cd "$(dirname "$0")"

[ -f .env.production ] || { echo "Missing deploy/.env.production (copy .env.production.example)"; exit 1; }

git pull --ff-only
docker compose --env-file .env.production build
docker compose --env-file .env.production up -d
docker compose --env-file .env.production ps

echo "Health check on 127.0.0.1:3100 ..."
i=0
until curl -fsS -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3100/; do
  i=$((i + 1))
  [ "$i" -ge 15 ] && { echo "Not healthy; see: docker compose logs --tail=50 crowdcut"; exit 1; }
  sleep 2
done
