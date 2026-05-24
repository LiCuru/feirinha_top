#!/usr/bin/env bash
#
# refresh-zarc.sh — refresh the ZARC zoning data from the MAPA open-data portal.
#
# Imports the current + next annual safras and the Perene/Olerícola/Sem Safra
# file. Designed to be run on a schedule (see the crontab entry installed
# alongside this script) a few times a year — ZARC is published progressively,
# so periodic re-imports pick up newly-released crops and the new safra.
#
# Each import is idempotent per safra (the importer replaces, never duplicates),
# so re-running is always safe. A safra that MAPA has not published yet simply
# fails its step with a warning; the run continues.
#
# Manual use:  bash scripts/refresh-zarc.sh
set -u

# Cron runs with a minimal PATH — make node / npx / docker reachable.
export PATH="/home/licuru/.nvm/versions/node/v24.11.1/bin:/usr/local/bin:/usr/bin:/bin"

API_DIR="/home/licuru/Área de trabalho/feirinha_da_esquina/API"
cd "$API_DIR" || { echo "ERRO: diretório da API não encontrado: $API_DIR"; exit 1; }

stamp() { date '+%F %T'; }

# Build DATABASE_URL from the Docker secret — the same DB the app uses.
PW="$(docker exec database cat /run/secrets/db-password 2>/dev/null)"
if [ -z "$PW" ]; then
    echo "$(stamp) ERRO: não foi possível ler a senha do banco (container 'database' no ar?)"
    exit 1
fi
ENC="$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$PW")"
export DATABASE_URL="postgresql://ecde_user:${ENC}@localhost:5432/ecde_db"

# Current safra — the Brazilian crop year starts ~July.
Y="$(date +%Y)"
M="$(date +%-m)"
if [ "$M" -ge 7 ]; then INI="$Y"; else INI="$((Y - 1))"; fi
CUR="${INI}/$((INI + 1))"
NEXT="$((INI + 1))/$((INI + 2))"

echo "$(stamp) === refresh-zarc: safra atual=$CUR  próxima=$NEXT ==="

status=0
for SPEC in "$CUR" "$NEXT" "perene"; do
    echo "--- importando: $SPEC ---"
    if npx ts-node scripts/import-zarc.ts --download "$SPEC"; then
        echo "$(stamp) ok: $SPEC"
    else
        # The next safra may not be published yet — warn, don't abort.
        echo "$(stamp) AVISO: importação de '$SPEC' falhou (safra ainda não publicada?)"
        status=1
    fi
done

echo "$(stamp) === refresh-zarc: concluído (status=$status) ==="
exit "$status"
