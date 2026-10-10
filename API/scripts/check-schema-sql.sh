#!/usr/bin/env bash
#
# check-schema-sql.sh — prova que banco_de_dados/criacao_das_tabelas.sql
# descreve EXATAMENTE o schema do banco em uso (dev por padrão).
#
#   1. cria um banco temporário no container do Postgres
#   2. carrega criacao_das_tabelas.sql nele (qualquer erro = falha)
#   3. pg_dump --schema-only dos dois bancos, normalizado (sem comentários do
#      dump, sem \restrict, colunas/constraints de cada CREATE TABLE em ordem
#      alfabética — ordem de coluna não é diferença de schema)
#   4. diff; depois compara a contagem das tabelas de referência que o arquivo
#      semeia (funcionalidade, acesso, clima, solo, unidade, usuário de sistema)
#   5. apaga o banco temporário, sempre (trap)
#
# Por que: o arquivo é o que sobe em produção no primeiro boot
# (compose.prod.yaml → /docker-entrypoint-initdb.d/init.sql), mas é mantido à
# mão em paralelo às migracao_*.sql. Rodar isto antes de cada deploy garante
# que nada ficou para trás. Só lê o banco real; nunca escreve nele.
#
# Uso:
#   scripts/check-schema-sql.sh              # banco do DATABASE_URL do container api
#   scripts/check-schema-sql.sh outro_banco
#   KEEP=1 scripts/check-schema-sql.sh       # mantém os dumps em /tmp para inspeção
#
# Sai 0 se idêntico, 1 se houver diferença (o diff é impresso: "<" = banco,
# ">" = arquivo).

set -Eeuo pipefail

CONTAINER_DB="${CONTAINER_DB:-database}"
CONTAINER_API="${CONTAINER_API:-api}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCHEMA_FILE="${SCHEMA_FILE:-$REPO_ROOT/banco_de_dados/criacao_das_tabelas.sql}"

# Conexão lida do container da API: nenhum segredo neste arquivo nem na linha
# de comando (PGPASSWORD vai por ambiente, não aparece em `ps`).
DB_USER="$(docker exec "$CONTAINER_API" node -e 'console.log(new URL(process.env.DATABASE_URL).username)')"
DB_PASS="$(docker exec "$CONTAINER_API" node -e 'console.log(new URL(process.env.DATABASE_URL).password)')"
DB_NAME="${1:-$(docker exec "$CONTAINER_API" node -e 'console.log(new URL(process.env.DATABASE_URL).pathname.slice(1))')}"
TMP_DB="schema_check_$$"

psql_in() { docker exec -i -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" psql -U "$DB_USER" -d "$1" -v ON_ERROR_STOP=1 -q "${@:2}"; }
pgdump()  { docker exec    -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" pg_dump -U "$DB_USER" -d "$1" --schema-only --no-owner --no-privileges; }

WORK="$(mktemp -d /tmp/schema-check-XXXXXX)"
cleanup() {
    psql_in postgres -c "DROP DATABASE IF EXISTS $TMP_DB" >/dev/null 2>&1 || true
    if [[ "${KEEP:-0}" == "1" ]]; then echo "dumps mantidos em $WORK"; else rm -rf "$WORK"; fi
}
trap cleanup EXIT

echo "→ criando $TMP_DB e carregando $(basename "$SCHEMA_FILE")"
psql_in postgres -c "CREATE DATABASE $TMP_DB"
# O arquivo vai por stdin: tem ~300 KB, bem abaixo do tamanho em que o pipe do
# docker exec já deu problema (ver rebuild-db-from-schema.sh).
psql_in "$TMP_DB" < "$SCHEMA_FILE"

# Normalização: tira o que não é schema e ordena o corpo de cada CREATE TABLE.
normalize() {
    grep -v '^--' | grep -v '^$' | grep -v '^\\restrict' | grep -v '^\\unrestrict' \
    | grep -v "^COMMENT ON SCHEMA public" \
    | awk '
        /^CREATE TABLE / { print; inblk=1; n=0; next }
        inblk && /^\);/  {
            for (i=1;i<=n;i++) sub(/,$/, "", lines[i]);
            cmd="sort"; for (i=1;i<=n;i++) print lines[i] | cmd; close(cmd);
            print; inblk=0; next
        }
        inblk { lines[++n]=$0; next }
        { print }
    '
}

echo "→ dump e normalização"
pgdump "$DB_NAME" | normalize > "$WORK/banco.sql"
pgdump "$TMP_DB"  | normalize > "$WORK/arquivo.sql"

status=0
echo "→ comparando schema ($DB_NAME × arquivo)"
if diff "$WORK/banco.sql" "$WORK/arquivo.sql" > "$WORK/schema.diff"; then
    echo "   schema idêntico"
else
    status=1
    echo "   DIFERENÇAS DE SCHEMA (< = $DB_NAME, > = arquivo):"
    sed 's/^/   /' "$WORK/schema.diff"
fi

echo "→ comparando seeds de referência"
for t in funcionalidade acesso clima solo unidade; do
    a="$(psql_in "$DB_NAME" -At -c "SELECT count(*) FROM $t")"
    b="$(psql_in "$TMP_DB"  -At -c "SELECT count(*) FROM $t")"
    if [[ "$a" == "$b" ]]; then
        echo "   $t: $a"
    else
        status=1
        echo "   $t: $DB_NAME=$a arquivo=$b  ← DIFERENTE"
    fi
done
sys="$(psql_in "$TMP_DB" -At -c "SELECT count(*) FROM usuario")"
[[ "$sys" == "1" ]] && echo "   usuário de sistema: ok" || { status=1; echo "   usuário de sistema: esperava 1 linha, arquivo cria $sys"; }

if [[ $status -eq 0 ]]; then
    echo "✔ criacao_das_tabelas.sql está fiel a $DB_NAME"
else
    echo "✘ criacao_das_tabelas.sql diverge de $DB_NAME"
fi
exit $status
