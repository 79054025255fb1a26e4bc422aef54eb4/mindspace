#!/usr/bin/env bash
# Teste les migrations Supabase et leurs règles de sécurité sur un Postgres local jetable.
# Usage : scripts/test-db.sh   (il faut Postgres : apt install postgresql, ou la CI)
set -euo pipefail
cd "$(dirname "$0")/.."
DB=mindspace_test_$$
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -d "$DB")
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
"${PSQL[@]}" -f supabase/tests/supabase_stub.sql
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f supabase/tests/rules_test.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
echo "Base : toutes les règles tiennent."
