#!/usr/bin/env bash
# testar-restauracao-backup.sh — prova que o backup mais recente VOLTA.
#
# Backup que nunca foi restaurado não é garantia. O backup-db.sh já confere que
# o arquivo decripta e tem índice (pg_restore --list); isto vai até o fim:
# restaura de verdade num banco SEPARADO e compara com o banco em uso.
#
#   1. pega o .dump.gpg mais recente (ou o que for passado como argumento)
#   2. cria um banco temporário no container do Postgres
#   3. decripta em stream e restaura nele (nenhum plaintext toca o disco)
#   4. confere: nº de tabelas e contagem de linhas das tabelas principais,
#      lado a lado com o banco em uso
#   5. apaga o banco temporário, sempre (trap)
#
# Nunca escreve no banco em uso: só lê as contagens dele.
#
# A tabela zarc_recomendacao (3 GB de dado público do ZARC, reimportável com
# refresh-zarc.sh) é restaurada SEM as linhas, para caber no disco e terminar
# em poucos minutos. COM_ZARC=1 restaura tudo.
#
# Uso:
#   scripts/testar-restauracao-backup.sh                 # backup mais recente
#   scripts/testar-restauracao-backup.sh caminho.dump.gpg
#
# Sai 0 se o backup restaurou e as tabelas principais têm linhas; 1 se não.
set -Eeuo pipefail

CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}/feirinha-backup/config"
[ -r "$CONFIG" ] || { echo "ERRO: config não encontrada em $CONFIG" >&2; exit 1; }
# shellcheck disable=SC1090
source "$CONFIG"

CONTAINER="${CONTAINER:-database}"
DB_USER="${DB_USER:-ecde_user}"
DB_NAME="${DB_NAME:-ecde_db}"
LOCAL_DIR="${LOCAL_DIR:-$HOME/backups/feirinha_da_esquina}"
[ -n "${PASSPHRASE_FILE:-}" ] && [ -r "$PASSPHRASE_FILE" ] \
    || { echo "ERRO: PASSPHRASE_FILE ausente ou ilegível na config" >&2; exit 1; }

ARQUIVO="${1:-$(ls -1t "$LOCAL_DIR"/"${DB_NAME}"-*.dump.gpg 2>/dev/null | head -1)}"
[ -n "$ARQUIVO" ] && [ -r "$ARQUIVO" ] || { echo "ERRO: nenhum backup em $LOCAL_DIR" >&2; exit 1; }

TMP_DB="restore_check_$$"
LISTA="/tmp/restore_check_$$.toc"

# Roda um comando no container com a senha do banco no ambiente (não aparece em `ps`).
no_db()  { docker exec -i "$CONTAINER" sh -c 'export PGPASSWORD=$(cat /run/secrets/db-password); exec "$@"' sh "$@"; }
sql()    { no_db psql -U "$DB_USER" -d "$1" -v ON_ERROR_STOP=1 -tAc "$2"; }
decripta() { gpg --batch --quiet --decrypt --passphrase-file "$PASSPHRASE_FILE" "$ARQUIVO"; }

cleanup() {
    sql postgres "DROP DATABASE IF EXISTS $TMP_DB" >/dev/null 2>&1 || true
    docker exec "$CONTAINER" rm -f "$LISTA" >/dev/null 2>&1 || true
}
trap cleanup EXIT

INICIO=$(date +%s)
echo "→ backup: $(basename "$ARQUIVO") ($(du -h "$ARQUIVO" | cut -f1), de $(date -r "$ARQUIVO" '+%d/%m/%Y %H:%M'))"

# Índice do dump, sem as LINHAS do ZARC (a tabela em si é restaurada).
# O gpg leva SIGPIPE quando o pg_restore termina o índice: esperado.
(decripta 2>/dev/null || true) | docker exec -i "$CONTAINER" pg_restore --list \
  | { if [ "${COM_ZARC:-0}" = "1" ]; then cat; else grep -v 'TABLE DATA public zarc_recomendacao '; fi; } \
  | docker exec -i "$CONTAINER" sh -c "cat > $LISTA"

echo "→ criando $TMP_DB e restaurando (alguns minutos)"
sql postgres "CREATE DATABASE $TMP_DB" >/dev/null
# Quem decide é o pg_restore (PIPESTATUS[1]). O gpg pode levar SIGPIPE quando o
# pg_restore termina antes do fim do arquivo (as linhas do ZARC, puladas, ficam
# no fim), e isso não é erro. A integridade do arquivo inteiro já é conferida
# pelo backup-db.sh no momento em que ele é gravado.
set +o pipefail
(decripta 2>/dev/null || true) | no_db pg_restore -U "$DB_USER" -d "$TMP_DB" --no-owner --no-privileges \
    --exit-on-error -L "$LISTA"
RC=${PIPESTATUS[1]}
set -o pipefail
[ "$RC" = "0" ] || { echo "✘ FALHA: o backup não restaurou (pg_restore saiu com $RC)" >&2; exit 1; }

conta_tabelas() { sql "$1" "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"; }
T_REST=$(conta_tabelas "$TMP_DB")
T_USO=$(conta_tabelas "$DB_NAME")
echo "→ tabelas: restaurado $T_REST × em uso $T_USO"
[ "$T_REST" -gt 0 ] || { echo "✘ FALHA: banco restaurado sem tabelas" >&2; exit 1; }
[ "$T_REST" = "$T_USO" ] || echo "   (diferença esperada se o schema mudou depois do backup)"

# Tabelas que, perdidas, custam a confiança de quem usa: contas, anúncios,
# pedidos, pagamentos, repasses, finanças.
PRINCIPAIS="usuario grupo grupo_pessoa produto_venda compra compra_produto pagamento_pix repasse atividade atividade_financeira imagem"
FALHOU=0
printf '   %-24s %12s %12s\n' "tabela" "restaurado" "em uso"
for t in $PRINCIPAIS; do
    r=$(sql "$TMP_DB" "select count(*) from $t" 2>/dev/null || echo "ausente")
    u=$(sql "$DB_NAME" "select count(*) from $t" 2>/dev/null || echo "ausente")
    marca=""
    # O banco em uso andou depois do backup, então "em uso" pode ser um pouco
    # maior. O que não pode: tabela ausente, ou vazia quando a de uso tem linhas.
    if [ "$r" = "ausente" ] || { [ "$r" = "0" ] && [ "$u" != "0" ] && [ "$u" != "ausente" ]; }; then
        marca="  ✘"; FALHOU=1
    fi
    printf '   %-24s %12s %12s%s\n' "$t" "$r" "$u" "$marca"
done

echo "→ levou $(( $(date +%s) - INICIO )) s"
if [ "$FALHOU" = "1" ]; then
    echo "✘ FALHA: tabela principal ausente ou vazia no backup restaurado" >&2
    exit 1
fi
echo "✔ o backup restaura. Diferença pequena nas contagens = o que entrou depois do backup (é o que se perderia)."
