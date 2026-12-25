set -euo pipefail
psql -X -v ON_ERROR_STOP=1 -f tests/fixture.sql
cat >.env <<'EOF'
DATABASE_URL=postgresql://arena_worker:disposable_local@127.0.0.1:5432/postgres
SUPABASE_URL=http://127.0.0.1:9091
SUPABASE_KEY=fixture
ORIGIN=http://localhost:5173
PORT=8080
RATING_TOKEN=disposable-only-00000000000000000000000
DB_LOCAL=1
ALLOW_ISOLATED_TEST=yes
TEST_A=a@example.test
TEST_B=b@example.test
TEST_PASSWORD=disposable_only
EOF
node tests/auth-fixture.mjs &
auth=$!
node --env-file=.env apps/game-server/server.ts &
game=$!
trap 'kill "$auth" "$game" || true' EXIT
for i in {1..30}; do if nc -z 127.0.0.1 8080; then break; fi; sleep 1; done
timeout 60 npm run smoke
test "$(psql -Atc "select count(*) from arena.games where finished is not null and state->>'outcome'='1-0'")" = 1
test "$(psql -Atc 'select count(*) from arena.seats')" = 0
