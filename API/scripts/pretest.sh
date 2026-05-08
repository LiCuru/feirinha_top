#!/usr/bin/env bash
# Wipes and rebuilds the test database from the authoritative SQL schema file.
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SQL_FILE="$SCRIPT_DIR/../banco_de_dados/criacao_das_tabelas.sql"

echo "==> Resetting test database schema..."
PGPASSWORD='SENHA_DO_BANCO_DE_DADOS' psql -h localhost -U ecde_user -d ecde_db -c \
  "DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO ecde_user;" \
  > /dev/null

echo "==> Applying schema from criacao_das_tabelas.sql..."
PGPASSWORD='SENHA_DO_BANCO_DE_DADOS' psql -h localhost -U ecde_user -d ecde_db -f "$SQL_FILE" \
  > /dev/null

echo "==> Test database ready."
