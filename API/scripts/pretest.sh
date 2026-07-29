#!/usr/bin/env bash
# Wipes and rebuilds the TEST database from the authoritative SQL schema file.
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SQL_FILE="$SCRIPT_DIR/../banco_de_dados/criacao_das_tabelas.sql"

# The database this script is allowed to destroy. Kept separate from the dev
# database (ecde_db) on purpose: the Docker `database` service publishes 5432 to
# the host, so `localhost:5432/ecde_db` and the API container's
# `database:5432/ecde_db` are the SAME database. While this script pointed at
# `ecde_db`, every `npm test` run dropped the schema the running app was using.
DB_NAME="${TEST_DB_NAME:-ecde_db_test}"
DB_USER="${TEST_DB_USER:-ecde_user}"
DB_HOST="${TEST_DB_HOST:-localhost}"

PGPASSWORD="${PGPASSWORD:-SENHA_DO_BANCO_DE_DADOS}"
export PGPASSWORD

# Refuse to touch anything that isn't clearly a test database. This script runs
# DROP SCHEMA CASCADE; a typo in DATABASE_URL should not be able to take the dev
# data with it.
case "$DB_NAME" in
  *_test|*_test?schema=public) ;;
  *)
    echo "==> REFUSING to reset '$DB_NAME': the name must end in _test." >&2
    echo "    Set TEST_DB_NAME, or fix DATABASE_URL in API/.env.test." >&2
    exit 1
    ;;
esac

# Create it on first run so a fresh clone just works.
if ! psql -h "$DB_HOST" -U "$DB_USER" -d postgres -tAc \
      "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1; then
  echo "==> Creating $DB_NAME..."
  psql -h "$DB_HOST" -U "$DB_USER" -d postgres -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;" > /dev/null
fi

echo "==> Resetting test database schema ($DB_NAME)..."
psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c \
  "DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO $DB_USER;" \
  > /dev/null

echo "==> Applying schema from criacao_das_tabelas.sql..."
psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -f "$SQL_FILE" \
  > /dev/null

echo "==> Test database ready ($DB_NAME)."
