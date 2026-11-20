#!/usr/bin/env bash
# Confere se os serviços externos aceitam as chaves que a API está usando.
# Para rodar depois de trocar uma chave em API/.env.docker.
#
#   bash API/scripts/conferir-chaves.sh
#
# Ele recria o container da API antes (para ela reler o .env.docker; um
# "docker restart" não relê) e roda a conferência lá dentro, com o mesmo
# ambiente que a API recebeu. Para conferir sem recriar:
#
#   bash API/scripts/conferir-chaves.sh --sem-recriar
#
# Sai com 0 se tudo passou, 1 se alguma chave falhou.

set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
CONTAINER="${CONTAINER:-api}"
SERVICO="${SERVICO:-server}"

cd "$RAIZ"

if [ "${1:-}" != "--sem-recriar" ]; then
  echo "Recriando o container da API para reler o API/.env.docker ..."
  SAIDA="$(docker compose up -d "$SERVICO" 2>&1)" || { echo "$SAIDA" >&2; echo "ERRO: não consegui recriar a API." >&2; exit 2; }
  # Espera a API responder (até 60 s).
  for _ in $(seq 1 30); do
    if docker exec "$CONTAINER" node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
      break
    fi
    sleep 2
  done
  echo
fi

docker ps --format '{{.Names}}' | grep -qx "$CONTAINER" \
  || { echo "ERRO: o container \"$CONTAINER\" não está rodando." >&2; exit 2; }

# A pasta scripts/ não é montada no container: o arquivo vai pela entrada padrão.
docker exec -i "$CONTAINER" node - < "$AQUI/conferir-chaves.js"
