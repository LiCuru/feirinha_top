#!/usr/bin/env bash
# deploy/vps/testar-restauracao.sh — prova que o backup mais recente do VPS VOLTA.
#
# Irmão do API/scripts/testar-restauracao-backup.sh (máquina de desenvolvimento,
# backup em gpg). Aqui o backup é o do deploy/vps/backup.sh: `.dump` em claro
# ou `.dump.age` cifrado. Restaura num banco SEPARADO, compara a contagem das
# tabelas principais com o banco em uso e apaga o banco de teste, sempre.
# Nunca escreve no banco em uso.
#
# A chave PRIVADA do age não mora no servidor (ver backup.sh). Para testar um
# backup cifrado, traga a chave só para o teste e apague depois:
#   AGE_IDENTITY=/root/chave-age.txt /srv/feirinha/testar-restauracao.sh
#
# As linhas de zarc_recomendacao (dado público do ZARC, reimportável) ficam de
# fora para caber no disco; COM_ZARC=1 restaura tudo.
#
# Rodar uma vez por mês e depois de qualquer mudança no backup.sh.
# Sai 0 se restaurou e as tabelas principais têm linhas; 1 se não.
set -Eeuo pipefail
umask 077

DIR=/srv/feirinha
BACKUP_DIR="$DIR/backups"
ARQUIVO="${1:-$(ls -1t "$BACKUP_DIR"/ecde_db-*.dump "$BACKUP_DIR"/ecde_db-*.dump.age 2>/dev/null | head -1)}"
[ -n "$ARQUIVO" ] && [ -r "$ARQUIVO" ] || { echo "ERRO: nenhum backup em $BACKUP_DIR" >&2; exit 1; }

TMP_DB="restore_check_$$"
LISTA="/tmp/restore_check_$$.toc"
cd "$DIR"

no_db() { docker compose exec -T database sh -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; exec "$@"' sh "$@"; }
sql()   { no_db psql -U ecde_user -d "$1" -v ON_ERROR_STOP=1 -tAc "$2"; }
abre() {
    case "$ARQUIVO" in
        *.age)
            [ -n "${AGE_IDENTITY:-}" ] && [ -r "$AGE_IDENTITY" ] \
                || { echo "ERRO: backup cifrado — informe AGE_IDENTITY=/caminho/da/chave-privada" >&2; return 1; }
            age -d -i "$AGE_IDENTITY" "$ARQUIVO" ;;
        *) cat "$ARQUIVO" ;;
    esac
}
cleanup() {
    sql postgres "DROP DATABASE IF EXISTS $TMP_DB" >/dev/null 2>&1 || true
    docker compose exec -T database rm -f "$LISTA" >/dev/null 2>&1 || true
}
trap cleanup EXIT

INICIO=$(date +%s)
echo "→ backup: $(basename "$ARQUIVO") ($(du -h "$ARQUIVO" | cut -f1), de $(date -r "$ARQUIVO" '+%d/%m/%Y %H:%M'))"

# Índice do dump, sem as LINHAS do ZARC. Quem lê o arquivo pode levar SIGPIPE
# quando o pg_restore termina o índice: esperado.
set +o pipefail
(abre 2>/dev/null || true) | docker compose exec -T database pg_restore --list \
  | { if [ "${COM_ZARC:-0}" = "1" ]; then cat; else grep -v 'TABLE DATA public zarc_recomendacao '; fi; } \
  | docker compose exec -T database sh -c "cat > $LISTA"
set -o pipefail
[ "$(docker compose exec -T database sh -c "grep -c '^[0-9]' $LISTA || true")" -gt 0 ] \
    || { echo "✘ FALHA: não consegui ler o índice do backup (chave errada ou arquivo corrompido)" >&2; exit 1; }

echo "→ criando $TMP_DB e restaurando"
sql postgres "CREATE DATABASE $TMP_DB" >/dev/null
# Quem decide é o pg_restore (PIPESTATUS[1]); ver o comentário no script de dev.
set +o pipefail
(abre 2>/dev/null || true) | no_db pg_restore -U ecde_user -d "$TMP_DB" --no-owner --no-privileges --exit-on-error -L "$LISTA"
RC=${PIPESTATUS[1]}
set -o pipefail
[ "$RC" = "0" ] || { echo "✘ FALHA: o backup não restaurou (pg_restore saiu com $RC)" >&2; exit 1; }

PRINCIPAIS="usuario grupo grupo_pessoa produto_venda compra compra_produto pagamento_pix repasse atividade atividade_financeira imagem"
FALHOU=0
printf '   %-24s %12s %12s\n' "tabela" "restaurado" "em uso"
for t in $PRINCIPAIS; do
    r=$(sql "$TMP_DB" "select count(*) from $t" 2>/dev/null || echo "ausente")
    u=$(sql ecde_db "select count(*) from $t" 2>/dev/null || echo "ausente")
    marca=""
    if [ "$r" = "ausente" ] || { [ "$r" = "0" ] && [ "$u" != "0" ] && [ "$u" != "ausente" ]; }; then
        marca="  ✘"; FALHOU=1
    fi
    printf '   %-24s %12s %12s%s\n' "$t" "$r" "$u" "$marca"
done
echo "→ levou $(( $(date +%s) - INICIO )) s"
[ "$FALHOU" = "0" ] || { echo "✘ FALHA: tabela principal ausente ou vazia no backup restaurado" >&2; exit 1; }
echo "✔ o backup restaura. Diferença pequena nas contagens = o que entrou depois do backup (é o que se perderia)."
