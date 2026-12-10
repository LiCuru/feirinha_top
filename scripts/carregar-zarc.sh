#!/usr/bin/env bash
#
# carregar-zarc.sh — preenche as tabelas do risco ZARC da sua feirinha.
# Só desenvolvimento (o seu computador).
#
# O ZARC (Zoneamento Agrícola de Risco Climático) é a tabela oficial do
# Ministério da Agricultura que diz, para cada cidade, cultura e tipo de solo,
# qual é o risco de perder a lavoura plantando em cada época do ano. É o que
# alimenta as telas do risco ZARC. Esses dados não vêm no repositório (são
# milhões de linhas): este script os baixa do portal de dados abertos do
# ministério (dados.agricultura.gov.br) e grava no banco.
#
# Duas tabelas são preenchidas:
#   zarc_recomendacao   uma linha por cidade + cultura + solo + safra, com o
#                       risco de cada época de plantio;
#   municipio           as cidades do Brasil (código do IBGE, nome e estado).
#                       É também a lista de cidades do Mercado.
#
# Uso (com o sistema já instalado pelo scripts/subir.sh):
#   scripts/carregar-zarc.sh                  carrega as safras do ano passado
#                                             em diante, as culturas perenes e
#                                             as cidades
#   scripts/carregar-zarc.sh listar           só mostra o que o ministério
#                                             publicou e o que já está no banco
#   scripts/carregar-zarc.sh 2026/2027        carrega só o que você pedir
#   scripts/carregar-zarc.sh perene           ("perene" é o arquivo das culturas
#                                             perenes, olerícolas e sem safra)
#
# Demora: são milhões de linhas. Deixe rodando e não feche o terminal.
# Pode rodar de novo quando quiser: cada safra é substituída pela versão mais
# nova, nada fica duplicado. Se uma safra falhar no meio, rode de novo.
#
# Como funciona por dentro: o importador é o API/scripts/import-zarc.ts. Ele
# roda num contêiner temporário, feito da mesma imagem da API, que enxerga o
# banco pela rede do Docker e some quando termina. Assim não é preciso ter
# Node.js instalado no computador.

set -Eeuo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RAIZ"

COMPOSE=(docker compose -f compose.yaml)
# A segunda feirinha (api-b, database-b...) não está neste arquivo; sem isto o
# Docker avisaria a cada comando que achou contêineres "órfãos".
export COMPOSE_IGNORE_ORPHANS=1

diga() { printf '\n\033[1m%s\033[0m\n' "$*"; }
pare() { printf '\n\033[1mNão dá para continuar:\033[0m %s\n' "$1" >&2; shift; for l in "$@"; do printf '  %s\n' "$l" >&2; done; exit 1; }

sql() { docker exec -i database sh -c 'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 -qAt'; }

# Roda um comando num contêiner temporário da API, com a pasta API/scripts à
# vista (a imagem não a traz). `< /dev/null`: sem isto ele engoliria a entrada
# do laço que lê a lista de safras.
na_api() {
    "${COMPOSE[@]}" run --rm --no-deps -T \
        -v "$RAIZ/API/scripts:/repo/API/scripts:ro" \
        server "$@" < /dev/null
}

no_banco() {
    echo "SELECT rpad(safra, 12) || lpad(count(DISTINCT zarc_crop_code)::text, 4) || ' culturas   ' || lpad(count(*)::text, 9) || ' linhas' FROM zarc_recomendacao GROUP BY safra ORDER BY safra;" | sql
    echo "SELECT 'cidades na tabela municipio: ' || count(*) FROM municipio;" | sql
}

case "${1:-}" in
    -h|--ajuda|--help) sed -n '3,36p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
esac

modo=carregar
pedidas=()
for a in "$@"; do
    case "$a" in
        listar) modo=listar ;;
        perene) pedidas+=(perene) ;;
        [0-9][0-9][0-9][0-9][/-][0-9][0-9][0-9][0-9]) pedidas+=("${a/-//}") ;;
        *) pare "não entendi \"$a\"." "Use uma safra (2026/2027), a palavra perene ou a palavra listar." "Ajuda:  scripts/carregar-zarc.sh --ajuda" ;;
    esac
done

# ── 1. O sistema está instalado? ────────────────────────────────────────────
diga "1/4  Conferindo o Docker e o banco de dados"
command -v docker >/dev/null || pare "o Docker não está instalado."
docker info >/dev/null 2>&1 || pare "o Docker não respondeu." "Abra o Docker Desktop, ou no Linux:  sudo systemctl start docker"
[ -f API/.env.docker ] || pare "falta o API/.env.docker." "Rode antes:  scripts/subir.sh"
"${COMPOSE[@]}" up -d db
for i in $(seq 1 60); do
    [ "$(docker inspect --format '{{.State.Health.Status}}' database 2>/dev/null)" = "healthy" ] && break
    sleep 2
    [ "$i" = 60 ] && pare "o banco não ficou pronto em 2 minutos." "Veja:  docker logs database"
done
[ "$(echo "SELECT to_regclass('public.zarc_recomendacao') IS NOT NULL AND to_regclass('public.municipio') IS NOT NULL;" | sql)" = t ] \
    || pare "o banco ainda não tem as tabelas do sistema." "Rode antes:  scripts/subir.sh"
echo "Banco no ar, com as tabelas zarc_recomendacao e municipio."

# ── 2. O que o ministério publicou ──────────────────────────────────────────
diga "2/4  Perguntando ao portal do Ministério da Agricultura o que está publicado"
# O importador não tem um comando "listar": pedir uma safra que não existe faz
# ele responder com a lista de tudo o que achou no portal.
catalogo="$(na_api pnpm exec ts-node --transpile-only scripts/import-zarc.ts --download list 2>&1 || true)"
publicadas="$(printf '%s\n' "$catalogo" | grep -oE '[0-9]{4}/[0-9]{4}' | sort -u || true)"
if [ -z "$publicadas" ]; then
    printf '%s\n' "$catalogo" | tail -15 >&2
    pare "o portal não devolveu a lista de safras." \
        "Pode ser o portal fora do ar (tente mais tarde), falta de internet," \
        "ou o API/.env.docker sem a senha do banco no DATABASE_URL (rode scripts/subir.sh)."
fi
echo "Safras publicadas: $(printf '%s' "$publicadas" | tr '\n' ' ')"
echo "E o arquivo das culturas perenes, olerícolas e sem safra (\"perene\")."

if [ "$modo" = listar ]; then
    diga "O que já está no seu banco"
    no_banco
    exit 0
fi

# Sem pedido: as safras que começam no ano passado ou depois, mais as perenes.
# As mais antigas são zoneamento já substituído.
if [ ${#pedidas[@]} -eq 0 ]; then
    corte=$(( $(date +%Y) - 1 ))
    while IFS= read -r s; do
        [ -n "$s" ] && [ "${s%%/*}" -ge "$corte" ] && pedidas+=("$s")
    done <<< "$publicadas"
    pedidas+=(perene)
fi

# ── 3. As safras ────────────────────────────────────────────────────────────
diga "3/4  Baixando e gravando: ${pedidas[*]}"
echo "Cada arquivo tem perto de dois milhões de linhas. Não feche o terminal."
falharam=()
for s in "${pedidas[@]}"; do
    diga "→ $s"
    if ! na_api pnpm exec ts-node --transpile-only scripts/import-zarc.ts --download "$s"; then
        falharam+=("$s")
        echo "AVISO: \"$s\" não entrou (veja o erro acima). As outras continuam." >&2
    fi
done

# ── 4. As cidades ───────────────────────────────────────────────────────────
# Os arquivos do ZARC já trazem as cidades que têm zoneamento. Este passo busca
# no IBGE as que faltarem (e os nomes certos), para a lista ficar completa.
diga "4/4  Completando a lista de cidades pelo IBGE"
na_api pnpm exec ts-node --transpile-only scripts/import-municipios.ts \
    || { falharam+=(cidades); echo "AVISO: a lista de cidades do IBGE não entrou." >&2; }

diga "O que ficou no seu banco"
no_banco

if [ ${#falharam[@]} -gt 0 ]; then
    printf '\nNão entraram: %s\nRode de novo só o que faltou, por exemplo:  scripts/carregar-zarc.sh %s\n' "${falharam[*]}" "${falharam[0]}" >&2
    exit 1
fi

cat <<'FIM'

Pronto. Abra a sua feirinha e entre no risco ZARC: escolha a cidade e veja
quais culturas têm janela de plantio aberta. Não é preciso reiniciar nada.

Para a cidade ser achada sozinha pelo GPS, preencha LOCATIONIQ_API_KEY
(seção 11 do API/.env.docker). Sem ela, a cidade é escolhida à mão.
FIM
