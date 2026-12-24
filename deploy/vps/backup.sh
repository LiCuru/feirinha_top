#!/usr/bin/env bash
# deploy/vps/backup.sh — dump diário do Postgres do VPS, com rotação e cópia
# para o R2 (a "cesta diferente": conta Cloudflare ≠ conta do VPS).
#
# Instalação no servidor (uma vez; o workflow copia o script a cada deploy):
#   sudo crontab -e   →   17 3 * * * /srv/feirinha/backup.sh >> /var/log/feirinha-backup.log 2>&1
#
# Rotação local: diários dos últimos 7 dias + os de domingo por 56 dias.
# Formato: pg_dump -Fc (comprimido, ~93 MB no banco atual) — restaura com
# pg_restore; ensaio trimestral de restauração em docs/DEPLOY_VPS.md.
#
# Upload para o R2: opcional mas fortemente recomendado. Configure o rclone
# (rclone config, tipo s3/Cloudflare R2) e defina RCLONE_REMOTE em
# /srv/feirinha/backup.env, ex.:  RCLONE_REMOTE=r2:feirinha-db-backups
# Sem backup.env/RCLONE_REMOTE o script só guarda local e avisa.
#
# CRIPTOGRAFIA (recomendada; obrigatória antes de dado real): o dump é o banco
# inteiro — e-mails, CPF, chaves Pix, hashes de senha. Defina em backup.env
#   BACKUP_AGE_RECIPIENT=age1...        (chave PÚBLICA; `age-keygen` gera o par)
# e o arquivo que fica em disco e sobe para o R2 passa a ser `.dump.age`,
# ilegível sem a chave PRIVADA — que NÃO deve morar neste servidor (guarde no
# cofre de senhas). Restaurar: `age -d -i chave.txt arquivo.dump.age | pg_restore ...`.
# Requer o pacote `age` (apt install age). Sem a variável o dump fica em claro
# e o script avisa a cada execução.
#
# RETENÇÃO NO R2: o rclone só copia, nunca apaga. Configure no bucket uma regra
# de ciclo de vida (painel do R2 → Object lifecycle rules → apagar após N dias)
# e use um token de API que só ESCREVE — assim nem um invasor neste servidor
# consegue ler ou apagar o histórico de backups.

set -euo pipefail
# Arquivos de backup só para o dono (root): o padrão do cron os deixava
# legíveis por qualquer usuário da máquina.
umask 077

DIR=/srv/feirinha
BACKUP_DIR="$DIR/backups"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/ecde_db-$STAMP.dump"

[ -f "$DIR/backup.env" ] && . "$DIR/backup.env"

mkdir -p "$BACKUP_DIR"
cd "$DIR"

# O container guarda a senha em /run/secrets/db-password; -T evita TTY no cron.
docker compose exec -T database sh -c \
    'PGPASSWORD="$(cat /run/secrets/db-password)" pg_dump -U ecde_user -d ecde_db -Fc' \
    > "$OUT"

# Sanidade: um dump de banco real nunca é minúsculo. Aborta antes de rotacionar
# para nunca apagar backups bons por causa de um dump falhado.
SIZE=$(stat -c%s "$OUT")
if [ "$SIZE" -lt 1000000 ]; then
    echo "ERRO: dump suspeito de pequeno ($SIZE bytes) — mantendo antigos, abortando" >&2
    mv "$OUT" "$OUT.suspeito"
    exit 1
fi
echo "[backup] $OUT ($((SIZE / 1024 / 1024)) MB)"

# Cifra antes de qualquer coisa sair desta pasta. O dump em claro é removido
# só depois de o cifrado existir e ter tamanho.
if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
    if ! command -v age >/dev/null 2>&1; then
        echo "ERRO: BACKUP_AGE_RECIPIENT definido mas 'age' não está instalado (apt install age)" >&2
        exit 1
    fi
    age -r "$BACKUP_AGE_RECIPIENT" -o "$OUT.age" "$OUT"
    [ -s "$OUT.age" ] || { echo "ERRO: falha ao cifrar o dump" >&2; exit 1; }
    rm -f "$OUT"
    OUT="$OUT.age"
    echo "[backup] cifrado: $OUT"
else
    echo "AVISO: BACKUP_AGE_RECIPIENT não definido — o dump está EM CLARO (banco inteiro legível por quem obtiver o arquivo). Configure /srv/feirinha/backup.env." >&2
fi

# Rotação: apaga com mais de 7 dias o que NÃO é de domingo; tudo cai aos 56 dias.
find "$BACKUP_DIR" \( -name 'ecde_db-*.dump' -o -name 'ecde_db-*.dump.age' \) -mtime +7 | while read -r f; do
    d="$(basename "$f" | sed -E 's/ecde_db-([0-9]{8})-.*/\1/')"
    if [ "$(date -d "$d" +%u 2>/dev/null || echo 0)" != "7" ]; then
        rm -v "$f"
    fi
done
find "$BACKUP_DIR" \( -name 'ecde_db-*.dump' -o -name 'ecde_db-*.dump.age' \) -mtime +56 -print -delete

# Cópia para fora da máquina — só CIFRADA (revisão de 2026-12-21, A02-1). O
# dump tem o banco inteiro: CPF, chaves Pix, a semente do 2FA de cada conta.
# Antes, sem BACKUP_AGE_RECIPIENT, o script avisava e enviava em claro mesmo
# assim. PERMITIR_BACKUP_EM_CLARO=1 é a saída consciente de quem quer isso.
if [ -n "${RCLONE_REMOTE:-}" ] && [ "${OUT##*.}" != "age" ] && [ "${PERMITIR_BACKUP_EM_CLARO:-0}" != "1" ]; then
    echo "ERRO: o dump está em claro e NÃO foi enviado para $RCLONE_REMOTE. Defina BACKUP_AGE_RECIPIENT em /srv/feirinha/backup.env (o backup local ficou em $OUT)." >&2
    exit 1
fi
if [ -n "${RCLONE_REMOTE:-}" ]; then
    rclone copy "$OUT" "$RCLONE_REMOTE" --s3-no-check-bucket
    echo "[backup] enviado para $RCLONE_REMOTE"
else
    echo "AVISO: RCLONE_REMOTE não definido — backup só local. Configure /srv/feirinha/backup.env." >&2
fi
