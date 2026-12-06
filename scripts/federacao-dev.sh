#!/usr/bin/env bash
#
# federacao-dev.sh — duas feirinhas na mesma máquina, com a federação ligada,
# para testar a D116. Só desenvolvimento. O desenho está em compose.federacao.yaml.
#
#   scripts/federacao-dev.sh subir    sobe a sua feirinha (A) com a federação
#                                     ligada e a Feirinha B; semeia a B; cadastra
#                                     uma na lista de confiança da outra; busca
#                                     os catálogos na hora
#       --nome-a "Nome"  --nome-b "Nome"
#                                     o nome de cada uma: aba do navegador, marca
#                                     do topo e como ela aparece na outra
#       --tuneis                      abre quatro túneis rápidos do Cloudflare
#                                     (app e API de cada uma) e configura as duas
#                                     para os endereços sorteados; precisa do
#                                     cloudflared instalado
#   scripts/federacao-dev.sh buscar   busca os catálogos de novo, nas duas
#   scripts/federacao-dev.sh estado   mostra os contêineres e a lista de cada uma
#   scripts/federacao-dev.sh parar    fecha os túneis que o script abriu, tira a
#                                     B do ar e devolve a A ao normal
#                                     (federação como estiver no API/.env.docker);
#                                     o banco da B fica guardado
#   scripts/federacao-dev.sh apagar   parar + apaga o banco da B
#
# Pode rodar `subir` quantas vezes quiser: o que já existe não é refeito.

set -Eeuo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RAIZ"

DUAS=(docker compose -f compose.yaml -f compose.federacao.yaml)
UMA=(docker compose -f compose.yaml)

SITE_A="http://localhost:5173"
SITE_B="http://127.0.0.1:5174"
API_A="http://127.0.0.1:3000"
API_B="http://127.0.0.1:3001"
MODERADORA_B="maria.seller@example.com"
REGISTRO="${TMPDIR:-/tmp}/federacao-dev-semeadura.log"
# Onde ficam o registro e o número de processo de cada túnel aberto pelo script.
TUNEIS_DIR="${XDG_RUNTIME_DIR:-/tmp}/feirinha-federacao-dev"
CATALOGO_A="http://api:3000/federacao/catalogo"
CATALOGO_B="http://api-b:3000/federacao/catalogo"

diga() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# psql dentro de cada banco, lendo o SQL da entrada. A senha nunca vai para a
# linha de comando: a da A é lida do segredo montado no contêiner dela.
sql_a() { docker exec -i database sh -c 'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 -qAt'; }
sql_b() { docker exec -i -e PGPASSWORD=feirinha_b_dev database-b psql -h 127.0.0.1 -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 -qAt; }

esperar() { # esperar <nome> <url> : até a API responder (a primeira subida compila tudo)
    local nome="$1" url="$2" i
    printf 'Esperando %s responder' "$nome"
    for i in $(seq 1 120); do
        if curl -fsS -o /dev/null --max-time 3 "$url" 2>/dev/null; then printf ' pronto.\n'; return 0; fi
        printf '.'; sleep 3
    done
    printf '\n%s não respondeu em 6 minutos. Veja: docker logs %s\n' "$nome" "$3" >&2
    return 1
}

# abrir_tunel <apelido> <porta> : abre (ou reaproveita) um túnel rápido e
# devolve o endereço https que o Cloudflare sorteou.
abrir_tunel() {
    local apelido="$1" porta="$2" reg="$TUNEIS_DIR/$1.log" pidf="$TUNEIS_DIR/$1.pid" url="" i
    if ! { [ -f "$pidf" ] && kill -0 "$(cat "$pidf")" 2>/dev/null; }; then
        : > "$reg"
        # setsid solta o túnel do terminal (um Ctrl+C no script não o derruba).
        # O macOS não tem setsid; lá o nohup sozinho resolve.
        local solta=()
        command -v setsid >/dev/null && solta=(setsid)
        ${solta[@]+"${solta[@]}"} nohup cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:$porta" >> "$reg" 2>&1 < /dev/null &
        echo $! > "$pidf"
    fi
    for i in $(seq 1 45); do
        url="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$reg" | head -1 || true)"
        [ -n "$url" ] && { echo "$url"; return 0; }
        sleep 1
    done
    echo "O túnel '$apelido' (porta $porta) não devolveu endereço. Veja $reg" >&2
    return 1
}

fechar_tuneis() {
    [ -d "$TUNEIS_DIR" ] || return 0
    local pidf
    for pidf in "$TUNEIS_DIR"/*.pid; do
        [ -f "$pidf" ] && kill "$(cat "$pidf")" 2>/dev/null || true
    done
    rm -rf "$TUNEIS_DIR"
    echo "Túneis do teste fechados."
}

# cadastrar <sql_a|sql_b> <nome> <site> <catálogo> : põe (ou atualiza) na lista
# de confiança a linha que é DESTE script, reconhecida por não ter autora
# (created_by vazio; as cadastradas pela tela sempre têm). Atualizar em vez de
# criar outra mantém uma linha só quando o endereço muda (túnel novo).
cadastrar() {
    # Apóstrofo no nome vira dois, como o SQL pede (com sed: o bash 3.2 do macOS
    # trata aspas dentro de ${var//…} de outro jeito).
    local banco="$1" nome site="$3" catalogo="$4"
    nome="$(printf '%s' "$2" | sed "s/'/''/g")"
    "$banco" <<SQL
WITH minha AS (SELECT id FROM feirinha_confiada WHERE created_by IS NULL ORDER BY created_at LIMIT 1),
     atualizada AS (UPDATE feirinha_confiada f SET nome = '$nome', url_site = '$site', url_catalogo = '$catalogo'
                    FROM minha WHERE f.id = minha.id RETURNING 1)
INSERT INTO feirinha_confiada (nome, url_site, url_catalogo)
SELECT '$nome', '$site', '$catalogo' WHERE NOT EXISTS (SELECT 1 FROM atualizada);
SQL
}

buscar() {
    local js="require('./dist/services/federacao/feirinhaConfiadaService').FeirinhaConfiadaService.buscarTodas().then(r=>{console.log(r.ok+' de '+r.feirinhas+' feirinha(s) responderam');process.exit(0)}).catch(e=>{console.error(e.message);process.exit(1)})"
    printf 'A busca o catálogo da B: '; docker exec api   node -e "$js"
    printf 'B busca o catálogo da A: '; docker exec api-b node -e "$js"
}

estado() {
    "${DUAS[@]}" ps --format 'table {{.Name}}\t{{.Status}}\t{{.Ports}}'
    local q="SELECT nome || ' | ' || url_catalogo || ' | anúncios: ' || COALESCE(ultima_contagem::text,'-') || ' | erro: ' || COALESCE(ultimo_erro,'nenhum') FROM feirinha_confiada ORDER BY nome;"
    diga "Lista de confiança da A"; echo "$q" | sql_a || true
    diga "Lista de confiança da B"; echo "$q" | sql_b || true
}

subir() {
    local tuneis=0
    while [ $# -gt 0 ]; do
        case "$1" in
            --tuneis)  tuneis=1 ;;
            --nome-a)  NOME_A="${2:?--nome-a pede um nome}"; shift ;;
            --nome-b)  NOME_B="${2:?--nome-b pede um nome}"; shift ;;
            *) echo "Opção desconhecida: $1" >&2; exit 1 ;;
        esac
        shift
    done
    export NOME_A="${NOME_A:-Feirinha Top}" NOME_B="${NOME_B:-Feirinha do Vale}"

    [ -f API/.env.docker ] && [ -f frontend/.env.docker ] || { echo "Faltam API/.env.docker ou frontend/.env.docker (veja docs/README.md)." >&2; exit 1; }

    # A B roda com as imagens da A; se ainda não existem, constrói.
    local projeto; projeto="$("${UMA[@]}" config | sed -n 's/^name: //p' | head -1)"
    if ! docker image inspect "${projeto}-server" "${projeto}-frontend" >/dev/null 2>&1; then
        diga "Construindo as imagens (só na primeira vez)"
        "${UMA[@]}" build server frontend
    fi

    if [ "$tuneis" = 1 ]; then
        command -v cloudflared >/dev/null || { echo "Não achei o cloudflared instalado." >&2; exit 1; }
        diga "Abrindo os túneis (app e API de cada feirinha)"
        mkdir -p "$TUNEIS_DIR"
        TUNEL_A_APP="$(abrir_tunel a-app 5173)"; TUNEL_A_API="$(abrir_tunel a-api 3000)"
        TUNEL_B_APP="$(abrir_tunel b-app 5174)"; TUNEL_B_API="$(abrir_tunel b-api 3001)"
        export TUNEL_A_APP TUNEL_A_API TUNEL_B_APP TUNEL_B_API
        DUAS+=(-f compose.federacao.tuneis.yaml)
        SITE_A="$TUNEL_A_APP"; SITE_B="$TUNEL_B_APP"
        CATALOGO_A="$TUNEL_A_API/federacao/catalogo"; CATALOGO_B="$TUNEL_B_API/federacao/catalogo"
    else
        # Sem --tuneis, as duas voltam aos endereços locais: túneis de uma
        # rodada anterior deixariam de servir, então saem.
        fechar_tuneis
    fi

    diga "Subindo as duas feirinhas"
    "${DUAS[@]}" up -d

    esperar "a API da A" "$API_A/recursos" api
    esperar "a API da B" "$API_B/recursos" api-b

    local semeou=0
    if [ "$(echo "SELECT count(*) FROM usuario WHERE email = '$MODERADORA_B';" | sql_b)" = "0" ]; then
        semeou=1
        diga "Semeando a Feirinha B (contas, anúncios, grupos e pedidos de exemplo; uns dois minutos)"
        docker exec api-b pnpm exec ts-node --transpile-only scripts/seed-marketplace.ts --fotos-no-acervo > "$REGISTRO" 2>&1 \
            || { tail -30 "$REGISTRO" >&2; echo "A semeadura falhou. Registro inteiro em $REGISTRO" >&2; exit 1; }
    fi
    # Sem horário de pedidos na B: o seed dá a cada vendedora uma janela de dias
    # e horas, e fora dela os anúncios saem da vitrine e do catálogo. Para o
    # teste da federação a B precisa ter o que mostrar a qualquer hora.
    sql_b <<'SQL'
UPDATE usuario SET horario_pedidos_inicio = NULL, horario_pedidos_fim = NULL, horario_pedidos_dias = NULL WHERE horario_pedidos_inicio IS NOT NULL OR horario_pedidos_fim IS NOT NULL OR horario_pedidos_dias IS NOT NULL;
UPDATE grupo   SET horario_pedidos_inicio = NULL, horario_pedidos_fim = NULL, horario_pedidos_dias = NULL WHERE horario_pedidos_inicio IS NOT NULL OR horario_pedidos_fim IS NOT NULL OR horario_pedidos_dias IS NOT NULL;
SQL
    # Perfil público para quem vende na B: é o que põe o endereço do perfil no
    # catálogo, e assim dá para testar o toque no nome de quem vende.
    echo "UPDATE usuario SET perfil_publico = TRUE WHERE email LIKE '%.seller@example.com' AND perfil_publico IS DISTINCT FROM TRUE;" | sql_b
    # Idempotente: não faz nada se ela já modera.
    docker exec api-b pnpm exec ts-node --transpile-only scripts/grant-moderacao.ts "$MODERADORA_B" >> "$REGISTRO" 2>&1 \
        || { tail -15 "$REGISTRO" >&2; echo "Não consegui dar a moderação da B a $MODERADORA_B." >&2; exit 1; }

    if [ "$semeou" = 1 ]; then
        # A API guarda o catálogo pronto por 5 minutos. Se a outra feirinha o
        # pediu enquanto o seed ainda rodava, o que ficou guardado é um catálogo
        # pela metade. Reiniciar a API da B joga essa cópia fora.
        docker restart api-b > /dev/null
        esperar "a API da B (reiniciada depois do seed)" "$API_B/recursos" api-b
    fi

    diga "Cadastrando uma na lista de confiança da outra"
    cadastrar sql_a "$NOME_B" "$SITE_B" "$CATALOGO_B"
    cadastrar sql_b "$NOME_A" "$SITE_A" "$CATALOGO_A"

    if [ "$tuneis" = 1 ]; then
        # Um túnel recém-aberto leva alguns segundos para atender pelo nome.
        esperar "o túnel da API da A" "$TUNEL_A_API/recursos" api
        esperar "o túnel da API da B" "$TUNEL_B_API/recursos" api-b
    fi

    diga "Buscando os catálogos"
    buscar

    printf '\nPronto.\n\n'
    printf '  %s\n      %s\n      entre com a sua conta\n\n' "$NOME_A (a sua)" "$SITE_A"
    printf '  %s\n      %s\n      %s  /  Senha123!   (vende e modera nela)\n\n' "$NOME_B" "$SITE_B" "$MODERADORA_B"
    if [ "$tuneis" = 1 ]; then
        cat <<FIM
As duas estão em endereço público https, e uma busca o catálogo da outra
pelo túnel, com as conferências de produção ligadas. Os endereços valem até
os túneis fecharem; na próxima vez o Cloudflare sorteia outros.
API da A: $TUNEL_A_API
API da B: $TUNEL_B_API
Nestes endereços o login do Google e a conexão com o Melhor Envio não
funcionam: os dois só aceitam endereço cadastrado no painel deles.
FIM
    else
        cat <<FIM
Na B use sempre 127.0.0.1, não localhost: é o que deixa as duas sessões
abertas ao mesmo tempo no mesmo navegador.
FIM
    fi
    cat <<FIM

Abra o Mercado de cada uma: os anúncios da outra aparecem com a marca
"De outra feirinha". A busca roda sozinha a cada 30 minutos; para não
esperar, use "Buscar agora" em /moderacao > Feirinhas ou rode:
  scripts/federacao-dev.sh buscar

Para voltar ao normal:  scripts/federacao-dev.sh parar
FIM
}

parar() {
    fechar_tuneis
    diga "Tirando a Feirinha B do ar e devolvendo a A ao normal"
    "${UMA[@]}" up -d --remove-orphans
    echo "O banco da B ficou guardado. A linha da B continua na lista de confiança"
    echo "da A; remova em /moderacao > Feirinhas se não quiser mais."
}

case "${1:-}" in
    subir)  shift; subir "$@" ;;
    buscar) buscar ;;
    estado) estado ;;
    parar)  parar ;;
    apagar)
        parar
        # Sem `xargs -r`, que o macOS antigo não tem.
        for v in $(docker volume ls -q | grep -E '_db-data-b$' || true); do docker volume rm "$v"; done
        echo "Banco da B apagado."
        ;;
    *) sed -n '3,25p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
