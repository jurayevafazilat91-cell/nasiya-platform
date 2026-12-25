#!/usr/bin/env bash
# Prepares a Claude cloud thread (Ubuntu, root) for this repository; safe to run again.
# Usage: bash scripts/cloud-setup.sh. On your own machine use `npm run db:local -- init` instead.
set -euo pipefail
if [ "${CLAUDE_CODE_REMOTE:-}" != true ]; then
  echo "For cloud threads only. Locally: npm run db:local -- init" >&2
  exit 1
fi
cd "$(dirname "$0")/.."
export PATH="/opt/node24/bin:$HOME/.local/bin:$PATH"

service postgresql start
[ -d node_modules ] || npm ci --no-audit --no-fund

if [ ! -f .env.local ]; then
  # Generated for this sandbox only, like scripts/local-db.mjs does for the local cluster.
  super_pw=$(openssl rand -hex 24) owner_pw=$(openssl rand -hex 24) app_pw=$(openssl rand -hex 24)
  runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -v owner_pw="$owner_pw" -v app_pw="$app_pw" < db/setup.sql
  runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -v super_pw="$super_pw" <<<"ALTER ROLE postgres PASSWORD :'super_pw';"
  cat > .env.local <<ENV
DATABASE_URL=postgres://nasiya_app:$app_pw@localhost:5432/nasiya_dev
MIGRATION_DATABASE_URL=postgres://nasiya_owner:$owner_pw@localhost:5432/nasiya_dev
TEST_DATABASE_URL=postgres://nasiya_app:$app_pw@localhost:5432/nasiya_test
TEST_MIGRATION_DATABASE_URL=postgres://nasiya_owner:$owner_pw@localhost:5432/nasiya_test
TEST_ADMIN_DATABASE_URL=postgres://postgres:$super_pw@localhost:5432/nasiya_test
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BETTER_AUTH_URL=http://localhost:3000
ENV
fi
npm run db:migrate

# The code graph CLAUDE.md asks for. Work can go on without it, so a failure here does not stop the setup.
if command -v graphify >/dev/null || uv tool install -q "graphifyy[sql]"; then
  graphify update . | tail -1 || true
else
  echo "graphify could not be installed: use rg instead."
fi
echo "Ready: npm run lint, npm run typecheck, npm test, npm run build, npm run dev."
