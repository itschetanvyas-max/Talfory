#!/usr/bin/env bash
# Applies the migrations and seed to a throwaway local Postgres and runs the
# RLS tests. Usage: PGURL=postgres://... ./supabase/tests/run_db_tests.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PGURL:?Set PGURL to an empty test database}"
psql "$PGURL" -q -v ON_ERROR_STOP=1 -f tests/00_auth_stub.sql
for f in migrations/*.sql; do echo "applying $f"; psql "$PGURL" -q -v ON_ERROR_STOP=1 -f "$f"; done
echo "applying seed.sql"; psql "$PGURL" -q -v ON_ERROR_STOP=1 -f seed.sql
psql "$PGURL" -v ON_ERROR_STOP=1 -f tests/rls_test.sql
