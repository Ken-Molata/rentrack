#!/usr/bin/env bash
# Drop and reload the demo seed, then apply migrations.
#   npm run db:reset          load the seed as is (snapshot 2026-12-10)
#   npm run db:reset:today    shift the seed so the snapshot day is today, then load it
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a
SEED=seed/renttrack_demo_seed.sql
if [ "${1:-}" = "--today" ]; then
  python3 tools/shift_seed_dates.py seed/renttrack_demo_seed.sql seed/renttrack_demo_seed.today.sql
  SEED=seed/renttrack_demo_seed.today.sql
fi
# The seed drops its own tables; drop ours first so foreign keys to users do not block it.
psql "$DATABASE_URL" -q -c "DROP TABLE IF EXISTS sessions, password_reset_tokens, schema_migrations CASCADE;"
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -f "$SEED" 2>&1 | grep -v -e NOTICE -e '^ setval' -e '^--------' -e '^ *[0-9]* *$' -e '^([0-9]* row' || true
npx tsx --env-file=.env scripts/migrate.ts
