#!/usr/bin/env bash
#
# rebuild-db-from-schema.sh — rebuild a database's SCHEMA from
# banco_de_dados/criacao_das_tabelas.sql while keeping all of its DATA.
#
#   1. full pg_dump (schema + data) as a rollback point
#   2. data-only dump, with column names, of every table
#   3. DROP SCHEMA public CASCADE  ← everything goes
#   4. replay criacao_das_tabelas.sql — the canonical schema
#   5. replay the data
#   6. compare per-table row counts before/after; any mismatch on a table that
#      existed before is a failure (tables the file just introduced are listed
#      separately — they are empty by construction)
#
# Why you'd run it: criacao_das_tabelas.sql is the source of truth for a fresh
# install, but a long-lived database is the accumulation of ad-hoc migrations.
# This proves the two still agree — and leaves the database sitting on exactly
# the schema the file describes. Any column the file has forgotten shows up
# immediately as lost data, which the row-count check refuses to ignore.
#
# On ANY error the script restores step 1 and exits non-zero, so a failed run
# leaves the database as it found it.
#
# Usage:
#   scripts/rebuild-db-from-schema.sh [database_name]
#   BACKUP_ROOT=/elsewhere scripts/rebuild-db-from-schema.sh   # backups off-repo
#
# Defaults to the database in the api container's DATABASE_URL.

set -Eeuo pipefail

CONTAINER_DB="${CONTAINER_DB:-database}"
CONTAINER_API="${CONTAINER_API:-api}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCHEMA_FILE="$REPO_ROOT/banco_de_dados/criacao_das_tabelas.sql"

# ── Connection, read from the api container so there are no secrets here ─────
DB_URL="$(docker exec "$CONTAINER_API" printenv DATABASE_URL)"
DB_USER="$(docker exec "$CONTAINER_API" node -e 'console.log(new URL(process.env.DATABASE_URL).username)')"
DB_PASS="$(docker exec "$CONTAINER_API" node -e 'console.log(new URL(process.env.DATABASE_URL).password)')"
DB_NAME="${1:-$(docker exec "$CONTAINER_API" node -e 'console.log(new URL(process.env.DATABASE_URL).pathname.slice(1))')}"

STAMP="$(date +%Y%m%d-%H%M%S)"
# BACKUP_ROOT: where the rollback point + dumps land (~2× the data size).
# Override when the repo's partition is short on space.
BACKUP_ROOT="${BACKUP_ROOT:-$REPO_ROOT/banco_de_dados/backup}"
BACKUP_DIR="$BACKUP_ROOT/rebuild-$DB_NAME-$STAMP"
mkdir -p "$BACKUP_DIR"

FULL_DUMP="$BACKUP_DIR/full.dump"
DATA_SQL="$BACKUP_DIR/data.sql"
RESTORE_SQL="$BACKUP_DIR/restore.sql"
COUNTS_BEFORE="$BACKUP_DIR/counts-before.txt"
COUNTS_AFTER="$BACKUP_DIR/counts-after.txt"

# Every psql/pg_dump call goes through these so the password never lands in a
# command line (and therefore never in `ps` or the shell history).
psql_q()  { docker exec -i -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" psql  -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 "$@"; }
psql_adm(){ docker exec -i -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" psql  -U "$DB_USER" -d postgres  -v ON_ERROR_STOP=1 "$@"; }
pgdump()  { docker exec    -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" pg_dump -U "$DB_USER" -d "$DB_NAME" "$@"; }

# Big inputs are NEVER streamed through `docker exec -i` stdin: with a ~1 GB
# restore.sql the pipe was cut mid-statement ("unterminated quoted string"),
# the restore died half-way and the rollback — same pipe — died too. Files go
# INTO the container with `docker cp` and psql/pg_restore read them from disk.
IN_CONTAINER_DIR="/tmp/rebuild-$STAMP"
ship_in() {   # ship_in <local file>  → prints the in-container path
    docker exec "$CONTAINER_DB" mkdir -p "$IN_CONTAINER_DIR"
    docker cp "$1" "$CONTAINER_DB:$IN_CONTAINER_DIR/$(basename "$1")"
    echo "$IN_CONTAINER_DIR/$(basename "$1")"
}
cleanup_in_container() { docker exec "$CONTAINER_DB" rm -rf "$IN_CONTAINER_DIR" >/dev/null 2>&1 || true; }

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

# Per-table row counts. Uses a real count(*), not the planner estimate in
# pg_stat_user_tables — an estimate would happily "match" while data was lost.
COUNT_SQL="
SELECT string_agg(format('SELECT %L AS t, count(*) AS n FROM %I.%I', tablename, schemaname, tablename), ' UNION ALL ')
FROM pg_tables WHERE schemaname='public';"

count_rows() {
    local inner
    inner="$(psql_q -t -A -c "$COUNT_SQL")"
    if [[ -z "${inner// }" ]]; then echo "(no tables)"; return; fi
    psql_q -t -A -F'|' -c "SELECT t, n FROM ($inner) x ORDER BY t;"
}

# ── Pre-flight: does the schema file only ADD, or does it transform data? ─────
# The rebuild preserves data by dumping it and replaying it on top of the schema
# the file describes. That is lossless ONLY for additive, backward-compatible
# changes. A dropped/renamed column, an incompatible type change, a column that
# becomes NOT NULL, or a NEW NOT NULL column with no default all make the data
# replay (step 5) fail — safely, via rollback, but only AFTER the whole schema
# was dropped and rebuilt. This check runs that comparison up front, against a
# throwaway DB built from the file (Postgres parses the DDL, not a regex), and
# refuses to start when a change needs a manual data step. It never touches the
# real database. UNIQUE/CHECK constraints violated by existing data are NOT
# visible here — those still surface only in the restore.
TMP_DB_GLOBAL=""
is_safe_widening() {   # is_safe_widening <from_type> <to_type>
    case "$1|$2" in
        "smallint|integer"|"smallint|bigint"|"integer|bigint") return 0;;
        *) return 1;;
    esac
}
preflight_schema_check() {
    say "0/6  Pre-flight: comparing live columns with the schema file"
    local TMP_DB="rebuild_preflight_$STAMP" schema_in line key sig
    if ! psql_adm -c "DROP DATABASE IF EXISTS \"$TMP_DB\";" >/dev/null 2>&1 \
       || ! psql_adm -c "CREATE DATABASE \"$TMP_DB\" OWNER \"$DB_USER\";" >/dev/null 2>&1; then
        echo "     ! could not create a temp DB (role lacks CREATEDB?) — skipping pre-flight."
        echo "       The rebuild still runs with its full backup + rollback + row-count guard."
        return 0
    fi
    TMP_DB_GLOBAL="$TMP_DB"
    schema_in="$(ship_in "$SCHEMA_FILE")"
    if ! docker exec -i -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" \
          psql -U "$DB_USER" -d "$TMP_DB" -v ON_ERROR_STOP=1 -q -f "$schema_in" >/dev/null 2>&1; then
        echo "     ! the schema file did not apply cleanly to a fresh DB — skipping column check."
        echo "       (If step 4 fails later, this is why: fix the file first.)"
        psql_adm -c "DROP DATABASE IF EXISTS \"$TMP_DB\";" >/dev/null 2>&1 || true
        TMP_DB_GLOBAL=""
        return 0
    fi

    local COLQ="SELECT table_name||'.'||column_name||'|'||data_type||'|'||coalesce(character_maximum_length::text,'-')||'|'||coalesce(numeric_precision::text,'-')||'|'||coalesce(numeric_scale::text,'-')||'|'||is_nullable||'|'||CASE WHEN column_default IS NULL THEN 'nodefault' ELSE 'hasdefault' END FROM information_schema.columns WHERE table_schema='public';"

    local -A CUR TGT
    while IFS= read -r line; do
        [[ -z "$line" ]] && continue
        key="${line%%|*}"; sig="${line#*|}"; CUR["$key"]="$sig"
    done < <(psql_q -t -A -c "$COLQ")
    while IFS= read -r line; do
        [[ -z "$line" ]] && continue
        key="${line%%|*}"; sig="${line#*|}"; TGT["$key"]="$sig"
    done < <(docker exec -i -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" psql -U "$DB_USER" -d "$TMP_DB" -t -A -c "$COLQ")

    psql_adm -c "DROP DATABASE IF EXISTS \"$TMP_DB\";" >/dev/null 2>&1 || true
    TMP_DB_GLOBAL=""

    if (( ${#TGT[@]} == 0 )); then
        echo "     ! could not read the file's columns — skipping check (rebuild still guarded)."
        return 0
    fi
    if (( ${#CUR[@]} == 0 )); then
        echo "     live DB has no columns yet (empty) — nothing to lose; skipping check."
        return 0
    fi

    local -a BLOCK=() INFO=()
    local ct cl cp cs cn cd tt tl tp ts tn td
    for key in "${!CUR[@]}"; do
        IFS='|' read -r ct cl cp cs cn cd <<< "${CUR[$key]}"
        if [[ -z "${TGT[$key]+x}" ]]; then
            BLOCK+=("DROP    $key — existe no banco, sumiu do arquivo. O restore a mencionaria e falharia. Para remover mesmo: ALTER TABLE ... DROP COLUMN à mão antes (o dado dessa coluna se perde de propósito).")
            continue
        fi
        IFS='|' read -r tt tl tp ts tn td <<< "${TGT[$key]}"
        if [[ "$ct" != "$tt" ]]; then
            if is_safe_widening "$ct" "$tt"; then
                INFO+=("widen  $key — $ct → $tt (alargamento seguro)")
            else
                BLOCK+=("TYPE    $key — $ct → $tt. A conversão pode falhar ou truncar. Faça ALTER TABLE ... ALTER COLUMN ... TYPE ... USING ... à mão antes.")
            fi
        elif [[ "$ct" == "character varying" && "$cl" != "$tl" ]]; then
            if [[ "$tl" == "-" ]] || { [[ "$cl" != "-" ]] && (( tl >= cl )); }; then
                INFO+=("widen  $key — varchar($cl) → varchar(${tl/-/ilimitado})")
            else
                BLOCK+=("SHRINK  $key — varchar($cl) → varchar($tl). Valores mais longos que $tl falhariam. Encurte o dado antes, ou mantenha o tamanho.")
            fi
        elif [[ "$ct" == "numeric" && ( "$cp" != "$tp" || "$cs" != "$ts" ) ]]; then
            BLOCK+=("NUMERIC $key — ($cp,$cs) → ($tp,$ts). Mudança de precisão/escala pode falhar. Ajuste à mão antes.")
        fi
        if [[ "$cn" == "YES" && "$tn" == "NO" ]]; then
            BLOCK+=("NOTNULL $key — passou a NOT NULL. Linhas com NULL aí quebram o restore. Preencha (UPDATE) e/ou ALTER à mão antes.")
        fi
    done
    for key in "${!TGT[@]}"; do
        [[ -n "${CUR[$key]+x}" ]] && continue
        IFS='|' read -r tt tl tp ts tn td <<< "${TGT[$key]}"
        if [[ "$tn" == "NO" && "$td" == "nodefault" ]]; then
            BLOCK+=("NEW-NN  $key — coluna nova NOT NULL sem default. O restore insere linhas sem valor pra ela e falha. Dê um DEFAULT no arquivo, torne-a nullable, ou preencha por passo manual.")
        else
            INFO+=("add    $key — coluna nova (aditiva, ok)")
        fi
    done

    if (( ${#INFO[@]} )); then
        echo "     mudanças aditivas seguras: ${#INFO[@]}"
        printf '       + %s\n' "${INFO[@]}"
    fi
    if (( ${#BLOCK[@]} )); then
        printf '\n\033[1m==> PRÉ-VOO REPROVADO — nada foi tocado no banco.\033[0m\n'
        echo "Estas mudanças transformam dado, e o rebuild não faz isso sozinho:"
        printf '       x %s\n' "${BLOCK[@]}"
        echo
        echo "Resolva cada uma com um passo manual (ALTER/UPDATE) e rode de novo."
        echo "Constraints UNIQUE/CHECK novas violadas pelos dados NÃO aparecem aqui — só no restore."
        cleanup_in_container
        exit 2
    fi
    echo "     ok — nenhuma mudança destrutiva de coluna; seguindo."
}

# ── Rollback ─────────────────────────────────────────────────────────────────
ROLLBACK_ARMED=0
on_error() {
    local code=$?
    [[ -n "${TMP_DB_GLOBAL:-}" ]] && psql_adm -c "DROP DATABASE IF EXISTS \"$TMP_DB_GLOBAL\";" >/dev/null 2>&1 || true
    if [[ "$ROLLBACK_ARMED" == "1" && -s "$FULL_DUMP" ]]; then
        say "FAILED (exit $code) — restoring $DB_NAME from $FULL_DUMP"
        # The rollback is the one step that must NOT fail quietly: an error here
        # is exactly the moment the operator needs to see it. Everything is
        # logged to rollback.log and echoed; the row counts are re-checked.
        local rb_log="$BACKUP_DIR/rollback.log" dump_in
        {
            psql_q -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;"
            dump_in="$(ship_in "$FULL_DUMP")"
            docker exec -e PGPASSWORD="$DB_PASS" "$CONTAINER_DB" \
                pg_restore -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges --exit-on-error "$dump_in"
        } >"$rb_log" 2>&1 && count_rows > "$BACKUP_DIR/counts-rolled-back.txt" \
          && diff -q "$COUNTS_BEFORE" "$BACKUP_DIR/counts-rolled-back.txt" >/dev/null \
          && echo "Rolled back. The database is as it was before this run (row counts verified)." \
          || { echo "!!! ROLLBACK DID NOT COMPLETE — see $rb_log"; tail -20 "$rb_log"; echo "Restore by hand from: $FULL_DUMP"; }
    else
        say "FAILED (exit $code) before any destructive step — database untouched."
    fi
    cleanup_in_container
    echo "Artifacts kept in: $BACKUP_DIR"
    exit "$code"
}
trap on_error ERR

say "Target: $DB_NAME  (container: $CONTAINER_DB)"
echo "Schema file: $SCHEMA_FILE"
echo "Backups:     $BACKUP_DIR"
[[ -f "$SCHEMA_FILE" ]] || { echo "Schema file not found"; exit 1; }

# Runs BEFORE the backup and before anything destructive: on a blocking change
# it exits here with the real database untouched.
preflight_schema_check

say "1/6  Full backup (rollback point)"
pgdump -Fc --no-owner --no-privileges > "$FULL_DUMP"
echo "     $(du -h "$FULL_DUMP" | cut -f1)  $FULL_DUMP"

say "2/6  Recording row counts + dumping data"
count_rows > "$COUNTS_BEFORE"
echo "     $(wc -l < "$COUNTS_BEFORE") tables, $(awk -F'|' '{s+=$2} END{print s+0}' "$COUNTS_BEFORE") rows"
# --column-inserts names every column, so the restore does not depend on column
# ORDER matching — only on the columns still existing. That is precisely the
# drift this script is meant to surface, and it surfaces it as a clear error
# rather than as silently shifted values.
pgdump --data-only --column-inserts --no-owner --no-privileges > "$DATA_SQL"
echo "     $(du -h "$DATA_SQL" | cut -f1)  $DATA_SQL"

# session_replication_role=replica switches off FK checks and triggers for the
# restoring session, so tables can be inserted in dump order without solving the
# dependency graph. Requires superuser; the app role is one here.
{
    echo "SET session_replication_role = replica;"
    cat "$DATA_SQL"
    echo "SET session_replication_role = DEFAULT;"
} > "$RESTORE_SQL"

say "3/6  Dropping schema public"
# DROP SCHEMA ... CASCADE needs an ACCESS EXCLUSIVE lock on every table, so a
# single idle-in-transaction connection from the API pool will hang it. Boot the
# other sessions first; the pool reconnects on its own afterwards. Without this
# the script can sit here indefinitely instead of failing or finishing.
OTHERS="$(psql_adm -t -A -c "
  SELECT count(*) FROM pg_stat_activity
  WHERE datname='$DB_NAME' AND pid <> pg_backend_pid();")"
if [[ "${OTHERS:-0}" -gt 0 ]]; then
    echo "     terminating $OTHERS other connection(s) to $DB_NAME"
    psql_adm -t -A -c "
      SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE datname='$DB_NAME' AND pid <> pg_backend_pid();" >/dev/null
fi
ROLLBACK_ARMED=1
psql_q -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" >/dev/null
echo "     dropped"

say "4/6  Recreating schema from criacao_das_tabelas.sql"
psql_q -q -f "$(ship_in "$SCHEMA_FILE")" >/dev/null
echo "     $(psql_q -t -A -c "SELECT count(*) FROM pg_tables WHERE schemaname='public';") tables created"

# criacao_das_tabelas.sql is not pure DDL — it also SEEDS lookup tables (acesso,
# clima, funcionalidade, solo, unidade and a system usuario). Those same rows
# are already in the data dump, having been seeded when this database was first
# built, so restoring on top of them collides on the unique keys.
#
# Emptying the freshly-created tables makes the dump the single source of truth
# for data, which is the whole contract here: the FILE decides the schema, the
# DATABASE decides the contents. Note the consequence — if a seed VALUE in the
# file changed since this database was created, the database keeps its existing
# value rather than picking up the new one. Preserving data is the point.
SEEDED="$(psql_q -t -A -c "
  SELECT count(*) FROM (
    SELECT 1 FROM pg_tables t WHERE t.schemaname='public'
      AND (xpath('/row/c/text()', query_to_xml(
            format('SELECT count(*) AS c FROM %I.%I', t.schemaname, t.tablename),
            false, true, '')))[1]::text::int > 0
  ) s;")"
echo "     $SEEDED table(s) arrived pre-seeded — emptying before restore"
psql_q -c "
DO \$\$
DECLARE stmt text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
    INTO stmt FROM pg_tables WHERE schemaname='public';
  IF stmt IS NOT NULL THEN
    EXECUTE 'TRUNCATE TABLE ' || stmt || ' RESTART IDENTITY CASCADE';
  END IF;
END \$\$;" >/dev/null

say "5/6  Restoring data"
# Single transaction: a partial restore is worse than none, and the ERR trap
# would then be rolling back on top of half-loaded tables. Read from a file
# inside the container (see ship_in) — never from the docker exec stdin pipe.
psql_q --single-transaction -q -f "$(ship_in "$RESTORE_SQL")" >"$BACKUP_DIR/restore.log" 2>&1 \
    || { tail -20 "$BACKUP_DIR/restore.log"; false; }
echo "     restored"

say "6/6  Verifying row counts"
count_rows > "$COUNTS_AFTER"
# A table that exists only AFTER the rebuild is a table the schema file just
# introduced — it is empty by construction and is not lost data. It is listed
# separately; the diff below covers every table that existed before (so a
# table the file FORGOT still shows up as missing rows and fails the run).
NEW_TABLES="$(comm -13 <(cut -d'|' -f1 "$COUNTS_BEFORE" | sort) <(cut -d'|' -f1 "$COUNTS_AFTER" | sort))"
if [[ -n "$NEW_TABLES" ]]; then
    echo "     new table(s) introduced by the schema file (empty):"
    echo "$NEW_TABLES" | sed 's/^/       + /'
fi
grep -v -F -x -f <(echo "$NEW_TABLES" | sed 's/$/|0/') "$COUNTS_AFTER" > "$BACKUP_DIR/counts-after-existing.txt" || true
if diff -u "$COUNTS_BEFORE" "$BACKUP_DIR/counts-after-existing.txt" > "$BACKUP_DIR/counts.diff"; then
    rm -f "$BACKUP_DIR/counts.diff" "$BACKUP_DIR/counts-after-existing.txt"
    trap - ERR
    cleanup_in_container
    say "OK — $(wc -l < "$COUNTS_AFTER") tables, $(awk -F'|' '{s+=$2} END{print s+0}' "$COUNTS_AFTER") rows, every pre-existing table matches"
    echo "$DB_NAME now runs on the schema in criacao_das_tabelas.sql, with its data intact."
    echo "Rollback point kept at: $FULL_DUMP"
else
    echo "Row counts DIFFER (see $BACKUP_DIR/counts.diff):"
    head -40 "$BACKUP_DIR/counts.diff"
    false   # hands over to the ERR trap, which restores the full backup
fi
