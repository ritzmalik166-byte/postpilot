#!/usr/bin/env bash
# Runs ON THE SERVER, from the repo root, after `git pull`. Called by .github/workflows/ci-cd.yml.
# Installs dependencies, runs database migrations, builds the frontend, then reloads the PM2 processes.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Backend: install + migrate"
cd backend
npm ci --omit=dev
npm run migrate
cd ..

echo "==> Frontend: install + build"
cd frontend
npm ci
npm run build
cd ..

echo "==> Reload processes"
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

echo "==> Health check"
PORT="$(grep -E '^PORT=' backend/.env 2>/dev/null | cut -d= -f2 | tr -d '[:space:]' || true)"
for i in $(seq 1 15); do
  if curl -fsS "http://127.0.0.1:${PORT:-4100}/api/health" >/dev/null; then echo "Deployed $(git rev-parse --short HEAD)"; exit 0; fi
  sleep 2
done
echo "API did not answer /api/health after the reload" >&2
pm2 logs postpilot-api --lines 40 --nostream >&2 || true
exit 1
