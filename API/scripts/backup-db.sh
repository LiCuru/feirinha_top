#!/usr/bin/env bash
# Backup diário do banco de dev (ecde_db no container `database`).
#
# Existe porque a dev virou o primeiro ambiente com DADOS REAIS (amiga/grupo
# de agricultoras controlando finanças): perder esse banco custa a confiança
# delas, não só horas de trabalho. Ver docs/BACKUP_DEV.md.
#
# Fluxo: pg_dump -Fc (em stream, sem plaintext em disco) → gpg simétrico
# (AES-256, passphrase fora do repo) → grava no disco local, copia para o
# pendrive se estiver montado, envia ao R2 se o rclone estiver configurado →
# verifica o artefato (decripta + pg_restore --list) → aplica retenção.
#
# Config e segredos moram FORA do repositório, em
#   ~/.config/feirinha-backup/config   (shell sourceável, chmod 600)
# A passphrase precisa ter uma cópia FORA desta máquina (gerenciador de
# senhas / papel): sem ela, os backups do pendrive/R2 são lixo criptografado.
set -euo pipefail

CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}/feirinha-backup/config"
[ -r "$CONFIG" ] || { echo "ERRO: config não encontrada em $CONFIG (ver docs/BACKUP_DEV.md)" >&2; exit 1; }
# shellcheck disable=SC1090
source "$CONFIG"

# Defaults — a config pode sobrescrever qualquer um.
CONTAINER="${CONTAINER:-database}"
DB_USER="${DB_USER:-ecde_user}"
DB_NAME="${DB_NAME:-ecde_db}"
LOCAL_DIR="${LOCAL_DIR:-$HOME/backups/feirinha_da_esquina}"
PENDRIVE_DIR="${PENDRIVE_DIR:-}"        # vazio = auto-detecta ponto único em /media/$USER
R2_REMOTE="${R2_REMOTE:-}"              # ex.: "r2backup:feirinha-backups-privado/db" (rclone)
KEEP_LOCAL_DAYS="${KEEP_LOCAL_DAYS:-14}"
KEEP_PENDRIVE_DAYS="${KEEP_PENDRIVE_DAYS:-60}"
KEEP_R2_DAYS="${KEEP_R2_DAYS:-30}"
LOG_FILE="${LOG_FILE:-$LOCAL_DIR/backup.log}"

[ -n "${PASSPHRASE_FILE:-}" ] && [ -r "$PASSPHRASE_FILE" ] \
    || { echo "ERRO: PASSPHRASE_FILE ausente ou ilegível na config" >&2; exit 1; }

mkdir -p "$LOCAL_DIR"
log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"; }
falha() { log "FALHA: $*"; exit 1; }

STAMP="$(date +%Y%m%d-%H%M%S)"
NOME="${DB_NAME}-${STAMP}.dump.gpg"
DESTINO="$LOCAL_DIR/$NOME"
TMP="$DESTINO.parcial"
trap 'rm -f "$TMP"' EXIT

# ── 1. Dump + criptografia em stream (nenhum plaintext toca o disco) ────────
docker exec "$CONTAINER" sh -c \
    'PGPASSWORD=$(cat /run/secrets/db-password) pg_dump -U '"$DB_USER"' -Fc '"$DB_NAME" \
  | gpg --batch --yes --symmetric --cipher-algo AES256 \
        --passphrase-file "$PASSPHRASE_FILE" -o "$TMP" \
  || falha "pg_dump/gpg (container '$CONTAINER' está de pé?)"
[ -s "$TMP" ] || falha "dump saiu vazio"

# ── 2. Verificação: o que gravamos decripta inteiro e é um dump legível ─────
# Duas passadas de propósito: (a) decriptar o arquivo INTEIRO valida a
# integridade GPG de ponta a ponta (corrupção no fim também conta); (b) o
# pg_restore --list confirma que o conteúdo é um dump com objetos. O gpg da
# passada (b) leva SIGPIPE quando o pg_restore termina o TOC e fecha o pipe —
# é esperado, por isso o `|| true`; quem sente corrupção ali é o pg_restore.
gpg --batch --quiet --decrypt --passphrase-file "$PASSPHRASE_FILE" -o /dev/null "$TMP" \
    || falha "integridade GPG do backup"
OBJETOS=$( (gpg --batch --quiet --decrypt --passphrase-file "$PASSPHRASE_FILE" "$TMP" 2>/dev/null || true) \
  | docker exec -i "$CONTAINER" pg_restore --list | grep -c '^[0-9]') \
  || falha "verificação do dump (pg_restore --list)"
[ "$OBJETOS" -gt 0 ] || falha "dump verificado mas sem objetos"

mv "$TMP" "$DESTINO"
trap - EXIT
TAMANHO=$(du -h "$DESTINO" | cut -f1)
log "OK local: $NOME ($TAMANHO, $OBJETOS objetos no TOC)"

# ── 3. Pendrive (se montado; ausência avisa mas não derruba o backup) ───────
if [ -z "$PENDRIVE_DIR" ]; then
    montados=(/media/"$USER"/*/)
    if [ -d "${montados[0]:-}" ] && [ "${#montados[@]}" -eq 1 ]; then
        PENDRIVE_DIR="${montados[0]%/}"
    fi
fi
# O udisks cria/remove o diretório em /media junto com a montagem, então
# testar o diretório basta para saber se o pendrive está plugado.
if [ -n "$PENDRIVE_DIR" ] && [ -d "$PENDRIVE_DIR" ]; then
    PEN_DEST="$PENDRIVE_DIR/feirinha-backups"
    mkdir -p "$PEN_DEST"
    cp "$DESTINO" "$PEN_DEST/" && sync "$PEN_DEST/$NOME" \
        && log "OK pendrive: $PEN_DEST/$NOME" \
        || log "AVISO: cópia para o pendrive falhou ($PEN_DEST)"
    find "$PEN_DEST" -maxdepth 1 -name "${DB_NAME}-*.dump.gpg" -mtime +"$KEEP_PENDRIVE_DAYS" -delete 2>/dev/null || true
else
    log "AVISO: pendrive não montado — backup de hoje só em disco local${R2_REMOTE:+ e R2}"
fi

# ── 4. R2 (opcional: exige rclone instalado + R2_REMOTE na config, apontando
#         para um bucket PRIVADO — nunca o bucket público do app) ───────────
if [ -n "$R2_REMOTE" ]; then
    if command -v rclone >/dev/null; then
        rclone copyto "$DESTINO" "$R2_REMOTE/$NOME" \
            && log "OK R2: $R2_REMOTE/$NOME" \
            || log "AVISO: upload ao R2 falhou"
        rclone delete --min-age "${KEEP_R2_DAYS}d" "$R2_REMOTE" 2>/dev/null || true
    else
        log "AVISO: R2_REMOTE configurado mas rclone não está instalado"
    fi
fi

# ── 5. Retenção local ───────────────────────────────────────────────────────
find "$LOCAL_DIR" -maxdepth 1 -name "${DB_NAME}-*.dump.gpg" -mtime +"$KEEP_LOCAL_DAYS" -delete

log "concluído"
