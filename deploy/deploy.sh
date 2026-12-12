#!/bin/sh
# Run ON the server, from anywhere inside the repo checkout:  sh deploy/deploy.sh
# Idempotent. Needs deploy/.env. Prints no secrets.
set -eu
cd "$(dirname "$0")"

[ -f .env ] || { echo "Missing deploy/.env (copy .env.example)"; exit 1; }

if git symbolic-ref -q HEAD >/dev/null; then
  git pull --ff-only
else
  echo "Detached HEAD (rollback state): skipping git pull."
fi
docker compose build
docker compose up -d
docker image prune -f >/dev/null
docker compose ps

echo "Health check on 127.0.0.1:3100 ..."
i=0
until curl -fsS -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3100/; do
  i=$((i + 1))
  [ "$i" -ge 15 ] && { echo "Not healthy; see: docker compose logs --tail=50 crowdcut"; exit 1; }
  sleep 2
done
