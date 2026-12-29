#!/usr/bin/env bash
#
# subir.sh — põe o sistema no ar: na primeira vez, logo depois de clonar o
# repositório, e em todas as seguintes. Só desenvolvimento (o seu computador).
# (Chamava-se primeira-vez.sh.)
#
# Antes dele, você já fez (docs/README.md, "Como fazer funcionar em casa"):
#   1. instalou o Docker;
#   2. clonou o repositório e entrou na pasta;
#   3. gravou a senha do banco em API/secrets/db-password.txt;
#   4. copiou os dois modelos de ambiente e preencheu o que quis.
#
# O que este script faz, nesta ordem:
#   1. confere se o Docker está instalado e ligado;
#   2. confere a senha do banco e os dois arquivos de ambiente (se um deles
#      não existir, copia do modelo);
#   3. põe a senha do banco no DATABASE_URL, se ali ainda estiver o texto do
#      modelo;
#   4. sobe o banco de dados;
#   5. se o banco está vazio (instalação nova): sorteia os segredos que ainda
#      estão em branco no API/.env.docker e cria as tabelas;
#   6. chama scripts/federacao-dev.sh subir --tuneis, que sobe a sua feirinha
#      e uma segunda feirinha de exemplo (a "Feirinha do Vale"), já ligadas uma
#      à outra pela federação, cada uma com endereço público por túnel do
#      Cloudflare. Com túnel aberto, o endereço público da API é escrito
#      sozinho no API/.env.docker, na linha PIX_BANCO_WEBHOOK_URL_BASE: é para
#      ele que o banco manda o aviso de Pix recebido (webhook). Sem túnel
#      (--sem-tuneis) essa linha é desligada.
#
# Uso:
#   scripts/subir.sh                 com túneis (precisa do cloudflared)
#   scripts/subir.sh --sem-tuneis    só no seu computador
#   scripts/subir.sh --webhook       só no seu computador, mais UM túnel: o da
#                                    API da sua feirinha, para o banco conseguir
#                                    mandar o aviso de Pix recebido (webhook).
#                                    As telas continuam em localhost. Precisa
#                                    do cloudflared. Ver a seção 15 de
#                                    docs/COMO_LIGAR_O_PIX_PELO_BANCO.md.
#   Qualquer outra opção vai para o federacao-dev.sh (--nome-a, --nome-b).
#
# Pode rodar de novo quantas vezes quiser: o que já está feito não é refeito,
# e num banco que já tem tabelas ele não toca em segredo nenhum.

set -Eeuo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RAIZ"

ENV_API="API/.env.docker"
ENV_APP="frontend/.env.docker"
SENHA="API/secrets/db-password.txt"
TEXTO_DO_MODELO="SENHA_DO_BANCO_DE_DADOS"

diga()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
pare()  { printf '\n\033[1mNão dá para continuar:\033[0m %s\n' "$1" >&2; shift; for l in "$@"; do printf '  %s\n' "$l" >&2; done; exit 1; }

tuneis=1
webhook=0
resto=()
for a in "$@"; do
    case "$a" in
        --sem-tuneis) tuneis=0 ;;
        # Só o túnel da API (aviso do banco): as telas ficam no computador.
        --webhook) tuneis=0; webhook=1 ;;
        -h|--ajuda|--help) sed -n '3,44p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) resto+=("$a") ;;
    esac
done

# ── 1. Docker ───────────────────────────────────────────────────────────────
diga "1/6  Conferindo o Docker"
command -v docker >/dev/null || pare "o Docker não está instalado." \
    "Como instalar: https://docs.docker.com/get-started/get-docker/"
docker compose version >/dev/null 2>&1 || pare "o Docker está instalado, mas sem o Docker Compose." \
    "Como instalar: https://docs.docker.com/compose/install/"
docker info >/dev/null 2>&1 || pare "o Docker está instalado, mas não respondeu." \
    "Abra o Docker Desktop, ou no Linux:  sudo systemctl start docker" \
    "Se o erro for de permissão no Linux: https://docs.docker.com/engine/install/linux-postinstall/"
echo "Docker $(docker version --format '{{.Server.Version}}') e Compose $(docker compose version --short) respondendo."

if { [ "$tuneis" = 1 ] || [ "$webhook" = 1 ]; } && ! command -v cloudflared >/dev/null; then
    pare "o cloudflared (o programa dos túneis do Cloudflare) não está instalado." \
        "Como instalar: https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/" \
        "Ou rode sem túneis, só no seu computador:  scripts/subir.sh --sem-tuneis"
fi

# ── 2. Senha do banco e arquivos de ambiente ────────────────────────────────
diga "2/6  Conferindo a senha do banco e os arquivos de ambiente"
[ -s "$SENHA" ] || pare "falta a senha do banco em $SENHA." \
    "Crie com (troque pela sua senha; prefira só letras e números):" \
    "  mkdir -p API/secrets && echo 'uma-senha-forte' > $SENHA"
for par in "API/exemplo.env.docker:$ENV_API" "frontend/exemplo.env.docker:$ENV_APP"; do
    modelo="${par%%:*}"; real="${par##*:}"
    if [ ! -f "$real" ]; then
        cp "$modelo" "$real"
        echo "$real não existia: copiei de $modelo. Abra e preencha quando puder."
    fi
done
# A pasta onde a API compila o próprio código não vem no clone. Se o Docker a
# criasse, ela nasceria com outro dono e a compilação falharia.
if [ ! -d API/dist ]; then
    mkdir -p API/dist
    [ "$(id -u)" = "1000" ] || chmod a+rwx API/dist
fi
echo "Senha do banco e arquivos de ambiente no lugar."

# ── 3. DATABASE_URL ─────────────────────────────────────────────────────────
# Troca o texto do modelo pela senha de verdade, em "url-encoding" (símbolos
# como @ e / viram %40 e %2F). A senha nunca aparece na tela.
urlencode() {
    local s="$1" out="" c i
    local LC_ALL=C
    for ((i = 0; i < ${#s}; i++)); do
        c="${s:i:1}"
        case "$c" in
            [a-zA-Z0-9._~-]) out+="$c" ;;
            *) out+="$(printf '%%%02X' "'$c")" ;;
        esac
    done
    printf '%s' "$out"
}
diga "3/6  Conferindo o endereço do banco (DATABASE_URL)"
senha="$(tr -d '\r\n' < "$SENHA")"
if grep -qE "^DATABASE_URL=.*:${TEXTO_DO_MODELO}@" "$ENV_API" && [ "$senha" != "$TEXTO_DO_MODELO" ]; then
    codificada="$(urlencode "$senha")"
    # Sem sed: a senha pode ter qualquer símbolo. Reescreve só a linha certa.
    tmp="$(mktemp)"
    while IFS= read -r linha || [ -n "$linha" ]; do
        case "$linha" in
            DATABASE_URL=*":${TEXTO_DO_MODELO}@"*) printf '%s\n' "${linha/:${TEXTO_DO_MODELO}@/:${codificada}@}" ;;
            *) printf '%s\n' "$linha" ;;
        esac
    done < "$ENV_API" > "$tmp"
    cat "$tmp" > "$ENV_API"; rm -f "$tmp"
    echo "Pus a senha do banco no DATABASE_URL de $ENV_API."
else
    echo "DATABASE_URL já está preenchido."
fi
unset senha codificada

# ── 4. Banco no ar ──────────────────────────────────────────────────────────
diga "4/6  Subindo o banco de dados"
docker compose -f compose.yaml up -d db
printf 'Esperando o banco ficar pronto'
for i in $(seq 1 60); do
    [ "$(docker inspect --format '{{.State.Health.Status}}' database 2>/dev/null)" = "healthy" ] && { printf ' pronto.\n'; break; }
    printf '.'; sleep 2
    [ "$i" = 60 ] && pare "o banco não ficou pronto em 2 minutos." "Veja:  docker logs database"
done
sql() { docker exec -i database sh -c 'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 -qAt'; }
tabelas="$(echo "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" | sql)" \
    || pare "não consegui entrar no banco com a senha de $SENHA." \
        "Se você trocou a senha depois de já ter subido o banco uma vez, o banco guardou a antiga." \
        "Para recomeçar do zero (APAGA os dados):  docker compose down --volumes"

# ── 5. Instalação nova: segredos e tabelas ──────────────────────────────────
if [ "$tabelas" = "0" ]; then
    diga "5/6  Instalação nova: sorteando os segredos em branco e criando as tabelas"
    # 32 bytes aleatórios do sistema, escritos como 64 letras e números.
    sorteia() { od -An -tx1 -N32 /dev/urandom | tr -d ' \n'; }
    # preenche <NOME> <valor atual que conta como "em branco">
    preenche() {
        local nome="$1" vazio="$2"
        if grep -qxE "${nome}=${vazio}" "$ENV_API"; then
            local novo; novo="$(sorteia)"
            sed -i.bak "s|^${nome}=${vazio}\$|${nome}=${novo}|" "$ENV_API" && rm -f "$ENV_API.bak"
            echo "  $nome: sorteado."
        fi
    }
    preenche EMAIL_VERIFY_SECRET  'crie_uma_secret_extensa_e_aleatoria'
    preenche EMAIL_VERIFY_SECRET  ''
    preenche PASSWORD_PEPPER      ''
    preenche SESSION_TOKEN_PEPPER ''
    preenche ARGON2_PEPPER        ''
    echo "  Guarde uma cópia do $ENV_API fora deste computador: sem o PASSWORD_PEPPER ninguém mais entra."
    sql < API/banco_de_dados/criacao_das_tabelas.sql > /dev/null
    echo "  Tabelas criadas: $(echo "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" | sql)."
else
    diga "5/6  O banco já tem $tabelas tabelas: não mexo em segredos nem em tabelas"
fi

# ── 6. As duas feirinhas, federadas ─────────────────────────────────────────
diga "6/6  Subindo a sua feirinha e a Feirinha do Vale, federadas"
echo "Na primeira vez isto constrói as imagens e semeia as duas feirinhas:"
echo "conte de 10 a 20 minutos, conforme a internet e o computador."
opcoes=()
[ "$tuneis" = 1 ] && opcoes+=(--tuneis)
[ "$webhook" = 1 ] && opcoes+=(--webhook)
scripts/federacao-dev.sh subir ${opcoes[@]+"${opcoes[@]}"} ${resto[@]+"${resto[@]}"}

cat <<'FIM'

──────────────────────────────────────────────────────────────────────────────
O QUE FAZER AGORA

1. Abra o endereço da SUA feirinha (acima). Numa instalação nova ela já vem
   com as contas de exemplo: entre com o e-mail e a senha mostrados acima.
   Para criar a SUA conta você precisa de e-mail configurado (seção 7 do
   API/.env.docker) ou do "Entrar com Google" (seção 4).

2. Dê a si mesma os acessos de administração (troque pelo e-mail da conta):
     docker exec -w /repo/API api npx ts-node scripts/grant-moderacao.ts    voce@exemplo.org --env prod
     docker exec -w /repo/API api npx ts-node scripts/grant-seguranca.ts    voce@exemplo.org --env prod
     docker exec -w /repo/API api npx ts-node scripts/grant-legal.ts        voce@exemplo.org --env prod
     docker exec -w /repo/API api npx ts-node scripts/grant-mensalidades.ts voce@exemplo.org --env prod

3. Para ver a federação: abra o Mercado da sua feirinha. Os anúncios da
   Feirinha do Vale aparecem com a marca "De outra feirinha".

Para desligar tudo:        scripts/federacao-dev.sh parar && docker compose down
Para subir de novo depois: scripts/subir.sh
O guia completo está em docs/README.md.
──────────────────────────────────────────────────────────────────────────────
FIM
