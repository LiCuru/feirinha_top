#!/usr/bin/env bash
# deploy/vps/capacidade.sh — vigia de capacidade do KVM 1 (1 vCPU / 4 GB / 50 GB).
# Lê quatro números uma vez por dia e só AVISA quando algum passa do limiar,
# para a troca de máquina acontecer antes do sábado lento, não depois.
# Complementa o UptimeRobot (que avisa quando já caiu) — ver docs/DEPLOY_VPS.md §9.
#
# Instalação no servidor (uma vez; o workflow copia o script a cada deploy):
#   sudo crontab -e   →   47 7 * * * /srv/feirinha/capacidade.sh >> /var/log/feirinha-capacidade.log 2>&1
#
# Canal de aviso e limiares em /srv/feirinha/backup.env (o mesmo do backup):
#   ALERTA_URL=https://ntfy.sh/<tópico-secreto>   # push no celular (app ntfy), grátis
#   ALERTA_EMAIL=voce@exemplo.com                  # alternativa: precisa de msmtp configurado
#   LIM_DISCO=70  LIM_BANCO_GB=10  LIM_MEM=80  LIM_CARGA=0.8   # opcionais (padrões abaixo)
#
# Toda execução grava UMA linha no log mesmo sem alerta — é ela que mostra a
# tendência mensal ("chegando perto" é uma inclinação, não um número).

set -uo pipefail

DIR=/srv/feirinha
[ -f "$DIR/backup.env" ] && . "$DIR/backup.env"
LIM_DISCO="${LIM_DISCO:-70}"        # % do disco /
LIM_BANCO_GB="${LIM_BANCO_GB:-10}"  # GB do Postgres (dev inteiro = 2,2 GB)
LIM_MEM="${LIM_MEM:-80}"            # % de RAM usada (sem cache)
LIM_CARGA="${LIM_CARGA:-0.8}"       # load average de 15 min (1 vCPU → 1.0 = saturado)

cd "$DIR"

DISCO="$(df --output=pcent / | tail -1 | tr -dc '0-9')"
MEM="$(free | awk '/^Mem:/ { printf "%d", $3 * 100 / $2 }')"
CARGA="$(cut -d' ' -f3 /proc/loadavg)"
BANCO_B="$(docker compose exec -T database sh -c \
    'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -Atc "SELECT pg_database_size(current_database())"' \
    2>/dev/null || echo 0)"
BANCO_GB="$(awk "BEGIN { printf \"%.1f\", ${BANCO_B:-0} / 1024 / 1024 / 1024 }")"

echo "[capacidade] $(date +%F) disco=${DISCO}% banco=${BANCO_GB}GB mem=${MEM}% carga15=${CARGA}"

ALERTAS=()
[ "$DISCO" -ge "$LIM_DISCO" ] && ALERTAS+=("disco / em ${DISCO}% (limiar ${LIM_DISCO}%)")
[ "$MEM" -ge "$LIM_MEM" ]     && ALERTAS+=("RAM em ${MEM}% (limiar ${LIM_MEM}%)")
[ "${BANCO_B:-0}" -eq 0 ]     && ALERTAS+=("não consegui medir o banco (container parado?)")
awk "BEGIN { exit !($BANCO_GB >= $LIM_BANCO_GB) }" && ALERTAS+=("banco com ${BANCO_GB} GB (limiar ${LIM_BANCO_GB} GB)")
awk "BEGIN { exit !($CARGA >= $LIM_CARGA) }"       && ALERTAS+=("carga de 15 min em ${CARGA} (limiar ${LIM_CARGA})")

[ "${#ALERTAS[@]}" -eq 0 ] && exit 0

MSG="Feirinha VPS chegando no limite:"$'\n'"$(printf -- '- %s\n' "${ALERTAS[@]}")"$'\n'"Saída: docs/DEPLOY_VPS.md §9 (upgrade KVM 2 no painel da Hostinger)."
echo "$MSG" >&2

ENVIADO=0
if [ -n "${ALERTA_URL:-}" ]; then
    curl -fsS -H "Title: Feirinha VPS" -H "Priority: high" -d "$MSG" "$ALERTA_URL" >/dev/null \
        && ENVIADO=1 || echo "AVISO: falha ao avisar via ALERTA_URL" >&2
fi
if [ -n "${ALERTA_EMAIL:-}" ] && command -v msmtp >/dev/null; then
    printf 'Subject: [Feirinha VPS] capacidade\n\n%s\n' "$MSG" | msmtp "$ALERTA_EMAIL" \
        && ENVIADO=1 || echo "AVISO: falha ao avisar via msmtp" >&2
fi
[ "$ENVIADO" -eq 0 ] && echo "AVISO: alerta só no log — defina ALERTA_URL ou ALERTA_EMAIL em backup.env" >&2
exit 1
