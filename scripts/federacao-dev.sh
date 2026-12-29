#!/usr/bin/env bash
#
# federacao-dev.sh — duas feirinhas na mesma máquina, com a federação ligada,
# para testar a D116. Só desenvolvimento. O desenho está em compose.federacao.yaml.
#
#   scripts/federacao-dev.sh subir    sobe a sua feirinha (A) com a federação
#                                     ligada e a Feirinha B; cadastra uma na
#                                     lista de confiança da outra; busca os
#                                     catálogos na hora. Se já existe um banco
#                                     da B de outra vez, é ele que volta (com
#                                     tudo o que você fez nela), atualizado com
#                                     as migrações que saíram depois; se não
#                                     existe, nasce um novo e é semeado
#       --nome-a "Nome"  --nome-b "Nome"
#                                     o nome de cada uma: aba do navegador, marca
#                                     do topo e como ela aparece na outra
#       --tuneis                      abre quatro túneis rápidos do Cloudflare
#                                     (app e API de cada uma) e configura as duas
#                                     para os endereços sorteados; precisa do
#                                     cloudflared instalado
#       --webhook                     abre UM túnel só, o da API da sua
#                                     feirinha, e passa o endereço a ela para o
#                                     aviso do banco (webhook do Pix). As telas
#                                     continuam em localhost. Para testar o
#                                     Pix pelo banco sem pôr o app na internet.
#                                     (Com --tuneis isto já vem junto.)
#   scripts/federacao-dev.sh buscar   busca os catálogos de novo, nas duas
#   scripts/federacao-dev.sh estado   mostra os contêineres e a lista de cada uma
#   scripts/federacao-dev.sh parar    fecha os túneis que o script abriu, tira a
#                                     B do ar e devolve a A ao normal
#                                     (federação como estiver no API/.env.docker);
#                                     o banco da B fica guardado
#   scripts/federacao-dev.sh apagar   parar + apaga o banco da B
#
# Pode rodar `subir` quantas vezes quiser: o que já existe não é refeito.
# Numa instalação nova (banco da sua feirinha ainda sem tabelas), rode antes o
# scripts/subir.sh: é ele que cria as tabelas e depois chama este aqui.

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
sql_b() { docker exec -i -e PGPASSWORD=feirinha_b_dev database-b psql -h 127.0.0.1 -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 -qAt "$@"; }

# atualizar_banco_da_b <novo: 0|1> <volume> : deixa o banco da B com o esquema
# de hoje, aplicando as migrações (API/banco_de_dados/migracao_*.sql) que ele
# ainda não recebeu. Diz em ATUALIZOU quantas aplicou.
#
# Por que existe: o banco da B fica guardado entre um teste e outro, e nasce
# do criacao_das_tabelas.sql do dia em que foi criado. Quando o sistema ganha
# uma coluna depois disso, a API da B (que roda o código de hoje) pede uma
# coluna que o banco velho não tem e as telas dela abrem vazias.
#
# As migrações não podem ser aplicadas duas vezes, então o banco da B guarda
# numa tabela só dele (federacao_dev_migracao) o nome das que já recebeu:
#   · banco criado agora: já nasceu com tudo; todas são anotadas como recebidas;
#   · banco antigo, de antes de esta tabela existir: vale a data em que o
#     volume foi criado. Migração de dia anterior já estava no arquivo de
#     criação; de dia posterior é aplicada; do mesmo dia não dá para saber,
#     então é tentada, e se o banco recusar é porque já tinha;
#   · daí em diante: aplica as que não estão anotadas.
# Cada migração roda inteira numa transação, junto com a anotação dela: ou
# entram as duas, ou nenhuma. Para isso as linhas `BEGIN;` e `COMMIT;` do
# próprio arquivo são tiradas antes (sem_transacao_propria): com elas, o
# `COMMIT` do arquivo fechava a transação antes da anotação. Só saem linhas
# que são exatamente `BEGIN;` ou `COMMIT;`: o `BEGIN` e o `END;` de um bloco
# DO ficam.
#
# Migração que o banco recusa porque o que ela cria JÁ EXISTE (coluna, tabela,
# índice ou restrição) foi aplicada por fora deste script, por exemplo à mão.
# Ela é só anotada, com um aviso, e o `subir` segue. Qualquer outro erro para
# o `subir`, como antes.
sem_transacao_propria() { sed -E '/^[[:space:]]*(BEGIN|COMMIT)[[:space:]]*;[[:space:]]*(--.*)?$/Id' "$1"; }
# Códigos do Postgres: 42701 coluna, 42P07 tabela ou índice, 42710 restrição
# ou outro objeto, todos "já existe". O VERBOSITY=verbose põe o código no erro.
ja_existia() { grep -qE 'ERROR:[[:space:]]+(42701|42P07|42710):' "$1"; }
ATUALIZOU=0
atualizar_banco_da_b() {
    local novo="$1" volume="$2" modo=anotado criado="" ja arq nome data fazer
    if [ "$(echo "SELECT to_regclass('public.federacao_dev_migracao') IS NOT NULL;" | sql_b)" != t ]; then
        if [ "$novo" = 1 ]; then
            modo=novo
        else
            modo=antigo
            criado="$(docker volume inspect -f '{{.CreatedAt}}' "$volume" 2>/dev/null | cut -c1-10)"
            case "$criado" in
                [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]) ;;
                *) echo "Não consegui saber de quando é o banco da B (volume $volume), então não sei quais migrações faltam nele. Para começar de um banco novo: scripts/federacao-dev.sh apagar" >&2; exit 1 ;;
            esac
        fi
        echo "CREATE TABLE federacao_dev_migracao (arquivo TEXT PRIMARY KEY, aplicada_em TIMESTAMP NOT NULL DEFAULT now());" | sql_b
    fi
    ja="$(echo "SELECT arquivo FROM federacao_dev_migracao;" | sql_b)"
    for arq in API/banco_de_dados/migracao_*.sql; do
        [ -f "$arq" ] || continue
        nome="$(basename "$arq")"
        printf '%s\n' "$ja" | grep -qxF "$nome" && continue
        data="$(printf '%s' "$nome" | cut -c10-19)"   # migracao_AAAA-MM-DD_…
        fazer=aplicar
        if [ "$modo" = novo ]; then fazer=anotar
        elif [ "$modo" = antigo ]; then
            if   [ "$data" \< "$criado" ]; then fazer=anotar
            elif [ "$data" = "$criado" ];  then fazer=tentar
            fi
        fi
        if [ "$fazer" != anotar ]; then
            if { sem_transacao_propria "$arq"; printf "\nINSERT INTO federacao_dev_migracao (arquivo) VALUES ('%s');\n" "$nome"; } | sql_b -v VERBOSITY=verbose -1 -f - > "$REGISTRO.migracao" 2>&1; then
                ATUALIZOU=$((ATUALIZOU + 1))
                echo "  aplicada no banco da B: $nome"
                continue
            fi
            if [ "$fazer" = aplicar ] && ja_existia "$REGISTRO.migracao"; then
                echo "  já estava no banco da B (aplicada por fora deste script): $nome. Só anotei."
            elif [ "$fazer" = aplicar ]; then
                cat "$REGISTRO.migracao" >&2
                echo "A migração $nome não entrou no banco da B (nada dela ficou pela metade). Para começar de um banco novo: scripts/federacao-dev.sh apagar" >&2
                exit 1
            fi
        fi
        echo "INSERT INTO federacao_dev_migracao (arquivo) VALUES ('$nome') ON CONFLICT DO NOTHING;" | sql_b
    done
}

# conferir_banco_da_a : para o `subir` se o banco da sua feirinha (A) ainda não
# tem tabelas. Este script não cria as tabelas da A (quem cria é o
# subir.sh); sem esta conferência, num clone novo a API subiria sobre um
# banco vazio e as telas abririam quebradas, sem dizer por quê.
conferir_banco_da_a() {
    local i tabelas
    "${UMA[@]}" up -d db
    for i in $(seq 1 60); do
        [ "$(docker inspect --format '{{.State.Health.Status}}' database 2>/dev/null)" = "healthy" ] && break
        sleep 2
        if [ "$i" = 60 ]; then echo "O banco da sua feirinha não ficou pronto em 2 minutos. Veja: docker logs database" >&2; exit 1; fi
    done
    tabelas="$(echo "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" | sql_a)" \
        || { echo "Não consegui entrar no banco da sua feirinha com a senha de API/secrets/db-password.txt." >&2; exit 1; }
    if [ "$tabelas" = "0" ]; then
        cat >&2 <<'FIM'

O banco da sua feirinha ainda não tem tabelas (instalação nova).
Este script não cria as tabelas dela. Rode antes:

  scripts/subir.sh               (com túneis)
  scripts/subir.sh --sem-tuneis  (só no seu computador)

Ele cria as tabelas, sorteia os segredos em branco e depois chama este script.
FIM
        exit 1
    fi
}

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

# na_api_a <comando...> : roda um comando num contêiner descartável da API da
# A, com a pasta API/scripts montada. O contêiner `api` em si não tem essa
# pasta (a imagem não a copia; só a `api-b` a recebe do compose da federação).
na_api_a() {
    COMPOSE_IGNORE_ORPHANS=1 "${UMA[@]}" run --rm --no-deps -T \
        -v "$RAIZ/API/scripts:/repo/API/scripts:ro" \
        server "$@" < /dev/null
}

# semear_a_se_vazia : numa feirinha A que ainda não tem NENHUMA conta
# (instalação nova), põe nela o mesmo seed da B: contas, anúncios, grupos e
# pedidos de exemplo. Uma A que já tem qualquer conta nunca é tocada. Para
# começar com a A vazia: FEIRINHA_SEM_EXEMPLOS=1 scripts/subir.sh
SEMEOU_A=0
semear_a_se_vazia() {
    [ "${FEIRINHA_SEM_EXEMPLOS:-0}" = 1 ] && return 0
    [ "$(echo "SELECT count(*) FROM usuario;" | sql_a)" = "0" ] || return 0
    SEMEOU_A=1
    diga "Semeando a sua feirinha, que está vazia (as mesmas contas e anúncios de exemplo; uns dois minutos)"
    na_api_a pnpm exec ts-node --transpile-only scripts/seed-marketplace.ts --fotos-no-acervo > "$REGISTRO.a" 2>&1 \
        || { tail -30 "$REGISTRO.a" >&2; echo "A semeadura da sua feirinha falhou. Registro inteiro em $REGISTRO.a" >&2; exit 1; }
    # Os mesmos acertos da B: sem janela de horário (para ter o que mostrar a
    # qualquer hora), perfil público para quem vende, e a Maria na moderação.
    # Só rodam aqui, logo depois do seed, quando tudo no banco é de exemplo.
    sql_a <<'SQL'
UPDATE usuario SET horario_pedidos_inicio = NULL, horario_pedidos_fim = NULL, horario_pedidos_dias = NULL;
UPDATE grupo   SET horario_pedidos_inicio = NULL, horario_pedidos_fim = NULL, horario_pedidos_dias = NULL;
UPDATE usuario SET perfil_publico = TRUE WHERE email LIKE '%.seller@example.com';
SQL
    na_api_a pnpm exec ts-node --transpile-only scripts/grant-moderacao.ts "$MODERADORA_B" >> "$REGISTRO.a" 2>&1 \
        || { tail -15 "$REGISTRO.a" >&2; echo "Não consegui dar a moderação da sua feirinha a $MODERADORA_B." >&2; exit 1; }
    # Joga fora o catálogo que a API guardou de antes do seed.
    docker restart api > /dev/null
    esperar "a API da A (reiniciada depois do seed)" "$API_A/recursos" api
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

# fechar_tuneis_menos <apelido> : fecha os túneis de uma rodada anterior e
# deixa só o do apelido dado (se estiver vivo, é reaproveitado com o mesmo
# endereço, e a API não precisa ser recriada).
fechar_tuneis_menos() {
    [ -d "$TUNEIS_DIR" ] || return 0
    local manter="$1" pidf nome
    for pidf in "$TUNEIS_DIR"/*.pid; do
        [ -f "$pidf" ] || continue
        nome="$(basename "$pidf" .pid)"
        [ "$nome" = "$manter" ] && continue
        kill "$(cat "$pidf")" 2>/dev/null || true
        rm -f "$pidf" "$TUNEIS_DIR/$nome.log"
    done
}

# gravar_endereco_do_webhook <endereço|""> : escreve no API/.env.docker a
# linha PIX_BANCO_WEBHOOK_URL_BASE, o endereço público da API que o banco usa
# para mandar o aviso de Pix recebido (webhook).
#   • com endereço: a linha fica ativa com ele (tira o # da linha do modelo,
#     ou troca o endereço do túnel anterior; se não houver linha, acrescenta);
#   • sem endereço (subida sem túnel, ou `parar`): desliga a linha, mas só se
#     ela apontar para um túnel (*.trycloudflare.com) — endereço escrito à mão
#     não é tocado.
# Só essa linha muda; o resto do arquivo e as permissões dele ficam como estão.
gravar_endereco_do_webhook() {
    local url="$1" arq="API/.env.docker" tmp linha feito=0
    [ -f "$arq" ] || return 0
    tmp="$(mktemp)"
    while IFS= read -r linha || [ -n "$linha" ]; do
        case "$linha" in
            PIX_BANCO_WEBHOOK_URL_BASE=*)
                if [ -n "$url" ]; then
                    [ "$feito" = 0 ] && printf 'PIX_BANCO_WEBHOOK_URL_BASE=%s\n' "$url"
                    feito=1
                else
                    case "$linha" in
                        PIX_BANCO_WEBHOOK_URL_BASE=https://*.trycloudflare.com*) printf '# %s\n' "$linha" ;;
                        *) printf '%s\n' "$linha" ;;
                    esac
                fi ;;
            "# PIX_BANCO_WEBHOOK_URL_BASE="*|"#PIX_BANCO_WEBHOOK_URL_BASE="*)
                if [ -n "$url" ] && [ "$feito" = 0 ]; then
                    printf 'PIX_BANCO_WEBHOOK_URL_BASE=%s\n' "$url"; feito=1
                else
                    printf '%s\n' "$linha"
                fi ;;
            *) printf '%s\n' "$linha" ;;
        esac
    done < "$arq" > "$tmp"
    if [ -n "$url" ] && [ "$feito" = 0 ]; then
        printf '\n# Endereço público da API para o aviso do banco (webhook). Posto pelo scripts/subir.sh.\nPIX_BANCO_WEBHOOK_URL_BASE=%s\n' "$url" >> "$tmp"
    fi
    if ! cmp -s "$tmp" "$arq"; then
        cat "$tmp" > "$arq"
        if [ -n "$url" ]; then echo "Escrevi no $arq: PIX_BANCO_WEBHOOK_URL_BASE=$url"
        else echo "Desliguei no $arq a linha PIX_BANCO_WEBHOOK_URL_BASE (o túnel dela não existe mais)."; fi
    fi
    rm -f "$tmp"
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

# senha_das_contas_de_exemplo <senha> : põe a senha de TODAS as contas de
# exemplo (*@example.com, criadas pelo seed) nas duas feirinhas e encerra as
# sessões abertas delas. A senha é sempre a fixa abaixo, a mesma do seed, com
# ou sem túnel. Atenção: ela está escrita no código, então com túnel aberto
# quem tiver o endereço entra nessas contas (na B, como moderadora).
SENHA_FIXA='Senha123!'
SENHA_EXEMPLO="$SENHA_FIXA"
senha_das_contas_de_exemplo() {
    local senha="$1" hash banco
    hash="$(docker exec -e SENHA="$senha" api node -e "require('bcryptjs').hash(process.env.SENHA,10).then(h=>console.log(h))")"
    case "$hash" in '$2'*) ;; *) echo "Não consegui gerar a senha das contas de exemplo." >&2; exit 1 ;; esac
    for banco in sql_a sql_b; do
        "$banco" <<SQL
UPDATE usuario_password SET senha_hash = '$hash' WHERE usuario_id IN (SELECT id FROM usuario WHERE email LIKE '%@example.com');
DELETE FROM sessao WHERE usuario_id IN (SELECT id FROM usuario WHERE email LIKE '%@example.com');
SQL
    done
    SENHA_EXEMPLO="$senha"
}

# despacho_de_exemplo_na_b : liga o despacho por transportadora para quem tem
# anúncio enviável na B, e devolve (na saída) quantas linhas mudou.
#
# Desde a D117 um anúncio só "vai por transportadora" se quem vende ligou a
# chave E tem a conta do Melhor Envio conectada. O seed não tem conta, então
# desliga a chave de todo mundo no fim, e a B ficava só com entrega na cidade
# e retirada: de outra cidade ninguém via nada dela que pudesse receber.
#
# Aqui cada vendedora (e grupo) do seed com anúncio enviável ganha uma conta
# DE MENTIRA: uma linha com um token inventado, cifrado com a chave do
# servidor, que não abre nada no Melhor Envio. Serve para a vitrine e para o
# catálogo da federação mostrarem "Envio por transportadora". Fechar um pedido
# com despacho na B continua exigindo conta de verdade: a cotação responde
# "conecte a conta de novo". Só o banco descartável da B recebe isso.
despacho_de_exemplo_na_b() {
    local cifra
    cifra="$(docker exec api-b node -e "console.log(require('./dist/services/marketplace/melhorEnvioService').cifrar('conta-de-mentira-do-teste-da-federacao'));process.exit(0)" 2>/dev/null || true)"
    # Sem a integração configurada no API/.env.docker não há chave para cifrar,
    # e o servidor também não mostraria o despacho: fica como está.
    case "$cifra" in ''|*[!A-Za-z0-9+/=:._-]*) echo 0; return 0 ;; esac
    sql_b <<SQL
WITH enviavel AS (
         SELECT DISTINCT grupo_vendedor_id AS grupo_id,
                CASE WHEN grupo_vendedor_id IS NULL THEN usuario_vendedor_id END AS usuario_id
         FROM produto_venda WHERE enviavel_correios),
     dono AS (
         SELECT e.usuario_id, e.grupo_id FROM enviavel e
         WHERE (e.grupo_id IS NOT NULL AND e.grupo_id IN (
                    SELECT g.id FROM grupo g JOIN usuario u ON u.id = g.created_by WHERE u.email LIKE '%@example.com'))
            OR (e.usuario_id IN (SELECT id FROM usuario WHERE email LIKE '%@example.com'))),
     conta AS (
         INSERT INTO melhor_envio_conta (usuario_id, grupo_id, access_token_cifrado, refresh_token_cifrado, access_expira_em, refresh_expira_em)
         SELECT d.usuario_id, d.grupo_id, '$cifra', '$cifra', now() + interval '1 year', now() + interval '1 year'
         FROM dono d
         WHERE NOT EXISTS (SELECT 1 FROM melhor_envio_conta c
                           WHERE c.grupo_id = d.grupo_id OR (c.grupo_id IS NULL AND c.usuario_id = d.usuario_id))
         RETURNING 1),
     pessoa AS (
         UPDATE usuario SET envio_correios = TRUE
         WHERE envio_correios IS DISTINCT FROM TRUE AND id IN (SELECT usuario_id FROM dono WHERE usuario_id IS NOT NULL)
         RETURNING 1),
     coletivo AS (
         UPDATE grupo SET envio_correios = TRUE
         WHERE envio_correios IS DISTINCT FROM TRUE AND id IN (SELECT grupo_id FROM dono WHERE grupo_id IS NOT NULL)
         RETURNING 1)
SELECT (SELECT count(*) FROM conta) + (SELECT count(*) FROM pessoa) + (SELECT count(*) FROM coletivo);
SQL
}

buscar() {
    local js="require('./dist/services/federacao/feirinhaConfiadaService').FeirinhaConfiadaService.buscarTodas().then(r=>{console.log(r.ok+' de '+r.feirinhas+' feirinha(s) responderam');process.exit(0)}).catch(e=>{console.error(e.message);process.exit(1)})"
    printf 'A busca o catálogo da B: '; buscar_em api   "$js"
    printf 'B busca o catálogo da A: '; buscar_em api-b "$js"
}

# A busca também escreve o registro da moderação das fotos (uma linha por
# foto). Aqui só interessa a resposta; se der errado, aparece tudo.
buscar_em() {
    local saida
    if saida="$(docker exec "$1" node -e "$2" 2>&1)"; then
        printf '%s\n' "$saida" | grep 'feirinha(s) responderam' | tail -1
    else
        printf '\n%s\n' "$saida" >&2; return 1
    fi
}

estado() {
    "${DUAS[@]}" ps --format 'table {{.Name}}\t{{.Status}}\t{{.Ports}}'
    local q="SELECT nome || ' | ' || url_catalogo || ' | anúncios: ' || COALESCE(ultima_contagem::text,'-') || ' | erro: ' || COALESCE(ultimo_erro,'nenhum') FROM feirinha_confiada ORDER BY nome;"
    diga "Lista de confiança da A"; echo "$q" | sql_a || true
    diga "Lista de confiança da B"; echo "$q" | sql_b || true
}

subir() {
    local tuneis=0 webhook=0
    while [ $# -gt 0 ]; do
        case "$1" in
            --tuneis)  tuneis=1 ;;
            --webhook) webhook=1 ;;
            --nome-a)  NOME_A="${2:?--nome-a pede um nome}"; shift ;;
            --nome-b)  NOME_B="${2:?--nome-b pede um nome}"; shift ;;
            *) echo "Opção desconhecida: $1" >&2; exit 1 ;;
        esac
        shift
    done
    export NOME_A="${NOME_A:-Feirinha Top}" NOME_B="${NOME_B:-Feirinha do Vale}"

    [ -f API/.env.docker ] && [ -f frontend/.env.docker ] || { echo "Faltam API/.env.docker ou frontend/.env.docker (veja docs/README.md)." >&2; exit 1; }
    # Pasta dos segredos do Pix pelo banco: o compose.yaml a monta na API. Criada
    # aqui para nascer com o seu usuário (se o Docker criasse, nasceria do root).
    mkdir -p API/secrets/pix-banco && chmod 700 API/secrets/pix-banco

    conferir_banco_da_a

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
        # O endereço público da API vai para o API/.env.docker: é nele que o
        # banco manda o aviso de Pix recebido (webhook).
        gravar_endereco_do_webhook "$TUNEL_A_API"
    elif [ "$webhook" = 1 ]; then
        # Só o endereço público da API da A, para o aviso do banco (webhook do
        # Pix). As telas e a federação ficam nos endereços locais.
        command -v cloudflared >/dev/null || { echo "Não achei o cloudflared instalado." >&2; exit 1; }
        fechar_tuneis_menos a-api
        diga "Abrindo o túnel da API da sua feirinha (para o aviso do banco)"
        mkdir -p "$TUNEIS_DIR"
        TUNEL_A_API="$(abrir_tunel a-api 3000)"
        export TUNEL_A_API
        DUAS+=(-f compose.pix-webhook.yaml)
        gravar_endereco_do_webhook "$TUNEL_A_API"
    else
        # Sem --tuneis, as duas voltam aos endereços locais: túneis de uma
        # rodada anterior deixariam de servir, então saem.
        fechar_tuneis
        gravar_endereco_do_webhook ""
    fi

    # O banco da B mora num volume que fica guardado entre um teste e outro.
    local volume_b="${projeto}_db-data-b" banco_novo=1
    if docker volume inspect "$volume_b" >/dev/null 2>&1; then
        banco_novo=0
        diga "Já existe um banco da Feirinha B: é ele que volta (para começar do zero: scripts/federacao-dev.sh apagar)"
    fi

    diga "Subindo as duas feirinhas"
    "${DUAS[@]}" up -d

    # O contêiner do banco da B só fica "pronto" com o esquema já criado, e a
    # API dela espera por isso: aqui o banco já responde.
    atualizar_banco_da_b "$banco_novo" "$volume_b"
    if [ "$ATUALIZOU" != 0 ]; then
        echo "Banco da B atualizado ($ATUALIZOU migração(ões)). Reiniciando a API dela para enxergar as colunas novas."
        docker restart api-b > /dev/null
    elif [ "$banco_novo" = 0 ]; then
        echo "O banco da B já está com o esquema de hoje."
    fi

    esperar "a API da A" "$API_A/recursos" api
    esperar "a API da B" "$API_B/recursos" api-b

    semear_a_se_vazia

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

    # Anúncios que viajam: sem isto a B só teria entrega na própria região e
    # quem navega de outra cidade não veria nada dela que pudesse receber.
    local despacho; despacho="$(despacho_de_exemplo_na_b)"
    [ "${despacho:-0}" != 0 ] && echo "Despacho por transportadora ligado na B para quem tem anúncio enviável (conta do Melhor Envio de mentira)."

    if [ "$semeou" = 1 ] || [ "${despacho:-0}" != 0 ]; then
        # A API guarda o catálogo pronto por 5 minutos. Se a outra feirinha o
        # pediu enquanto o seed ainda rodava (ou antes de o despacho ser
        # ligado), o que ficou guardado é um catálogo velho. Reiniciar a API da
        # B joga essa cópia fora.
        docker restart api-b > /dev/null
        esperar "a API da B (reiniciada depois do seed)" "$API_B/recursos" api-b
    fi

    # A senha das contas de exemplo é sempre a fixa, com ou sem túnel (decisão
    # de 2026-12-10; antes, com túnel, era sorteada a cada `subir`).
    senha_das_contas_de_exemplo "$SENHA_FIXA"

    diga "Cadastrando uma na lista de confiança da outra"
    cadastrar sql_a "$NOME_B" "$SITE_B" "$CATALOGO_B"
    cadastrar sql_b "$NOME_A" "$SITE_A" "$CATALOGO_A"

    if [ "$tuneis" = 1 ]; then
        # Um túnel recém-aberto leva alguns segundos para atender pelo nome.
        esperar "o túnel da API da A" "$TUNEL_A_API/recursos" api
        esperar "o túnel da API da B" "$TUNEL_B_API/recursos" api-b
    elif [ "$webhook" = 1 ]; then
        esperar "o túnel da API da A" "$TUNEL_A_API/recursos" api
    fi

    diga "Buscando os catálogos"
    buscar

    printf '\nPronto.\n\n'
    if [ "$(echo "SELECT count(*) FROM usuario WHERE email = '$MODERADORA_B';" | sql_a)" != "0" ]; then
        printf '  %s\n      %s\n      %s  /  %s   (vende e modera nela)\n\n' "$NOME_A (a sua)" "$SITE_A" "$MODERADORA_B" "$SENHA_EXEMPLO"
    else
        printf '  %s\n      %s\n      entre com a sua conta\n\n' "$NOME_A (a sua)" "$SITE_A"
    fi
    printf '  %s\n      %s\n      %s  /  %s   (vende e modera nela)\n\n' "$NOME_B" "$SITE_B" "$MODERADORA_B" "$SENHA_EXEMPLO"
    if [ "$tuneis" = 1 ]; then
        cat <<FIM
As duas estão em endereço público https, e uma busca o catálogo da outra
pelo túnel, com as conferências de produção ligadas. Os endereços valem até
os túneis fecharem; na próxima vez o Cloudflare sorteia outros.

A senha acima vale para todas as contas de exemplo (*@example.com) das duas
feirinhas. Ela é fixa e está escrita no código: quem tiver estes endereços
entra nessas contas. Quando terminar o teste, rode
  scripts/federacao-dev.sh parar
com túnel aberto, o seu banco de desenvolvimento está na internet.
API da A: $TUNEL_A_API
API da B: $TUNEL_B_API
Nestes endereços o login do Google e a conexão com o Melhor Envio só
funcionam depois que o endereço da sua feirinha (acima) for cadastrado no
painel de cada um. O passo 6 do README.md mostra onde.
FIM
    else
        cat <<FIM
Na B use sempre 127.0.0.1, não localhost: é o que deixa as duas sessões
abertas ao mesmo tempo no mesmo navegador.
FIM
        if [ "$webhook" = 1 ]; then
            cat <<FIM

Endereço público da API da sua feirinha, para o aviso do banco (webhook):
  $TUNEL_A_API
A API já recebeu esse endereço e cadastra o aviso no banco sozinha, nas
contas que têm PIX_BANCO_<n>_WEBHOOK_SEGREDO no API/.env.docker. Confira:
  docker logs --since 3m api 2>&1 | grep '🏦'
As telas continuam só no seu computador, mas com este túnel aberto a API (e,
por ela, o seu banco de desenvolvimento) está na internet. Quando terminar:
  scripts/federacao-dev.sh parar
FIM
        fi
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
    gravar_endereco_do_webhook ""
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
    *) sed -n '3,31p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
