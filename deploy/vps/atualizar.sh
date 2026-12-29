#!/usr/bin/env bash
# deploy/vps/atualizar.sh — o servidor busca a versão nova e se atualiza.
#
# Como funciona a esteira (docs/DEPLOY_VPS.md, seção 10.1):
#   1. no seu computador, um push na branch `producao`;
#   2. o GitHub (.github/workflows/deploy.yml) constrói as duas imagens e
#      publica no registro dele, com o nome `producao`;
#   3. ESTE script, rodando no servidor de tempos em tempos, vê que o nome
#      `producao` aponta para imagens novas e troca as que estão rodando.
#
# O GitHub nunca entra no servidor: nenhuma porta se abre para ele e nenhuma
# chave do servidor fica guardada lá. Quem tem de alcançar alguém é o
# servidor, e só para BAIXAR imagem.
#
# Mora em /srv/feirinha/atualizar.sh. Rode sempre com sudo (precisa do Docker).
#
#   sudo ./atualizar.sh primeira-vez   instalação nova: baixa as imagens, tira de
#                                      dentro delas o arquivo que cria o banco,
#                                      sobe tudo e anota as migrações (um banco
#                                      novo já nasce com todas)
#   sudo ./atualizar.sh                o que o relógio (timer) roda: se há
#                                      versão nova, faz o backup, troca e
#                                      confere a saúde; se a versão nova não
#                                      ficar saudável, volta à anterior
#   sudo ./atualizar.sh migrar         aplica as migrações de banco que a
#                                      versão nova traz (backup antes, uma por
#                                      uma, cada uma inteira ou nada) e depois
#                                      atualiza
#   sudo ./atualizar.sh estado         o que está rodando e o que está pendente
#   sudo ./atualizar.sh voltar         volta à versão anterior e deixa de buscar
#                                      a versão recusada. NÃO desfaz o banco
#   sudo ./atualizar.sh pausar         o relógio continua, mas não troca nada
#   sudo ./atualizar.sh retomar        desfaz o `pausar` e o `voltar`
#
# MIGRAÇÃO DE BANCO NUNCA ENTRA SOZINHA. Se a versão nova traz migração que
# este servidor ainda não recebeu, o script NÃO troca a versão: avisa e
# espera você rodar `migrar`. Motivo: mudança de banco não se desfaz voltando
# o código, então é a única parte que pede uma pessoa olhando.
#
# O que este script usa do /srv/feirinha/.env:
#   IMAGE_REPO=ghcr.io/seu-usuario     de onde vêm as imagens (minúsculas)
#   IMAGE_TAG=producao                 com outro valor (um commit), o script
#                                      entende que a versão está FIXADA e não
#                                      busca nada
# Aviso no celular: o mesmo canal do backup (ALERTA_URL em backup.env).
#
# Saídas: 0 nada a fazer ou atualizado · 1 erro · 3 migração pendente ·
#         4 a versão nova não ficou saudável e a anterior voltou.

set -uo pipefail
export LC_ALL=C   # ordenação igual em toda máquina (sort e comm)

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR" || exit 1

ANOTADAS="$DIR/migracoes-aplicadas.txt"   # uma migração recebida por linha
HISTORICO="$DIR/atualizacoes.log"         # uma linha por troca de versão
PAUSA="$DIR/.atualizar-pausado"
RECUSADA="$DIR/.atualizar-recusada"       # id da imagem que não deve voltar a subir
AVISADA="$DIR/.atualizar-avisada"         # id da imagem com migração pendente já avisada
TRAVA="$DIR/.atualizar.trava"
ESPERA_SAUDE="${ESPERA_SAUDE:-240}"       # segundos esperando a API ficar saudável

[ -f "$DIR/backup.env" ] && . "$DIR/backup.env"

diga()  { echo "[atualizar] $(date '+%F %T') $*"; }
anote() { echo "$(date '+%F %T') $*" >> "$HISTORICO"; }
pare()  { diga "ERRO: $*" >&2; exit 1; }

avise() {
    local msg="$1"
    diga "$msg"
    [ -n "${ALERTA_URL:-}" ] || return 0
    curl -fsS -m 15 -H "Title: Feirinha: deploy" -d "$msg" "$ALERTA_URL" >/dev/null 2>&1 \
        || diga "não consegui mandar o aviso pelo ALERTA_URL" >&2
}

# Lê uma chave do .env sem executar o arquivo (ele tem valores com aspas e
# símbolos que o shell interpretaria).
do_env() {
    local v
    v="$(grep -E "^$1=" "$DIR/.env" 2>/dev/null | tail -1 | cut -d= -f2-)"
    v="${v%\"}"; v="${v#\"}"; v="${v%\'}"; v="${v#\'}"
    printf '%s' "$v"
}

id_da_imagem()    { docker image inspect -f '{{.Id}}' "$1" 2>/dev/null || true; }
# O contêiner de um serviço do compose (api, frontend), pelo nome do serviço.
conteiner_de()    { docker compose ps -aq "$1" 2>/dev/null | head -1; }
id_do_conteiner() { local c; c="$(conteiner_de "$1")"; [ -n "$c" ] && docker inspect -f '{{.Image}}' "$c" 2>/dev/null || true; }
saude_da_api()    { local c; c="$(conteiner_de api)"; [ -n "$c" ] && docker inspect -f '{{.State.Health.Status}}' "$c" 2>/dev/null || echo ausente; }
telas_rodando()   { local c; c="$(conteiner_de frontend)"; [ -n "$c" ] && [ "$(docker inspect -f '{{.State.Running}}' "$c" 2>/dev/null)" = true ]; }
versao_de()       { docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$1" 2>/dev/null | cut -c1-7; }

# As migrações que uma imagem da API traz, em ordem (o nome começa pela data).
migracoes_da_imagem() {
    docker run --rm --network none --entrypoint sh "$1" -c 'ls /repo/banco 2>/dev/null' \
        | grep -E '^migracao_[A-Za-z0-9_.-]+\.sql$' | sort
}

pendentes_de() {
    [ -f "$ANOTADAS" ] || { migracoes_da_imagem "$1"; return; }
    comm -23 <(migracoes_da_imagem "$1") <(sort -u "$ANOTADAS")
}

sql_do_banco() {
    docker compose exec -T database sh -c \
        'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 -q "$@"' sh "$@"
}

espere_a_saude() {
    local i
    for ((i = 0; i < ESPERA_SAUDE; i += 5)); do
        if [ "$(saude_da_api)" = healthy ] && telas_rodando; then return 0; fi
        sleep 5
    done
    return 1
}

prepare() {
    command -v docker >/dev/null || pare "o Docker não está instalado."
    docker info >/dev/null 2>&1 || pare "sem acesso ao Docker. Rode com sudo."
    [ -f "$DIR/.env" ] || pare "falta o $DIR/.env."
    [ -f "$DIR/compose.yaml" ] || pare "falta o $DIR/compose.yaml."
    REPO="$(do_env IMAGE_REPO)"
    TAG="$(do_env IMAGE_TAG)"
    [ -n "$REPO" ] || pare "falta IMAGE_REPO no .env (por exemplo ghcr.io/seu-usuario)."
    [ -n "$TAG" ] || pare "falta IMAGE_TAG no .env (com a esteira: producao)."
    IMG_API="$REPO/feirinha-api:$TAG"
    IMG_APP="$REPO/feirinha-frontend:$TAG"
    exec 9>"$TRAVA"
    flock -n 9 || { diga "outra execução está em andamento; saindo."; exit 0; }
}

# Devolve o nome `producao` local às imagens que estão rodando. Assim um
# `docker compose up -d` dado à mão não sobe a versão nova por engano.
devolva_o_nome() {
    [ -n "$1" ] && docker tag "$1" "$IMG_API"
    [ -n "$2" ] && docker tag "$2" "$IMG_APP"
    return 0
}

# ── primeira-vez ────────────────────────────────────────────────────────────
primeira_vez() {
    [ -f "$ANOTADAS" ] && pare "este servidor já foi instalado (existe $ANOTADAS). Para atualizar: sudo ./atualizar.sh"
    [ -n "$(docker compose ps -aq database 2>/dev/null)" ] && pare "já existe um contêiner do banco aqui. Não mexo em instalação que já começou."
    [ -s "$DIR/secrets/db-password.txt" ] || pare "falta a senha do banco em secrets/db-password.txt (seção 5.1 do guia)."

    diga "baixando as imagens ($IMG_API e $IMG_APP)"
    docker compose pull api frontend || pare "não consegui baixar as imagens. Se o pacote for privado no GitHub, faça antes: sudo docker login ghcr.io"

    diga "tirando da imagem o arquivo que cria o banco"
    mkdir -p "$DIR/init"
    docker run --rm --network none --entrypoint cat "$IMG_API" /repo/banco/criacao_das_tabelas.sql > "$DIR/init/criacao_das_tabelas.sql.novo" \
        && [ -s "$DIR/init/criacao_das_tabelas.sql.novo" ] \
        || pare "a imagem da API não traz /repo/banco/criacao_das_tabelas.sql. Ela foi construída de um commit antigo?"
    mv "$DIR/init/criacao_das_tabelas.sql.novo" "$DIR/init/criacao_das_tabelas.sql"

    diga "subindo o sistema (o banco cria as tabelas agora, uma vez só)"
    docker compose up -d || pare "o docker compose up falhou. Veja: sudo docker compose logs api"

    if espere_a_saude; then
        # Banco novo nasce do criacao_das_tabelas.sql, que já tem tudo.
        migracoes_da_imagem "$IMG_API" > "$ANOTADAS"
        anote "primeira-vez versão=$(versao_de "$IMG_API") migrações anotadas=$(wc -l < "$ANOTADAS")"
        avise "Feirinha no ar pela primeira vez. Versão $(versao_de "$IMG_API")."
        diga "pronto. Confira: sudo docker compose ps"
    else
        pare "a API não ficou saudável em ${ESPERA_SAUDE}s. Veja o motivo: sudo docker compose logs api   (falta de variável no .env aparece ali). Depois de corrigir: sudo docker compose up -d, e então rode de novo este comando com 'anotar' no lugar de 'primeira-vez'."
    fi
}

# Para quem corrigiu o .env depois de uma primeira-vez que não ficou saudável.
anotar_tudo() {
    [ -f "$ANOTADAS" ] && pare "as migrações já estão anotadas em $ANOTADAS."
    espere_a_saude || pare "a API ainda não está saudável. Veja: sudo docker compose logs api"
    migracoes_da_imagem "$IMG_API" > "$ANOTADAS"
    anote "anotar versão=$(versao_de "$IMG_API") migrações anotadas=$(wc -l < "$ANOTADAS")"
    diga "anotadas $(wc -l < "$ANOTADAS") migrações como já recebidas."
}

# ── a troca de versão ───────────────────────────────────────────────────────
# conferir <modo>: `relogio` não fala nada quando não há o que fazer.
conferir() {
    local modo="${1:-relogio}"
    [ -f "$ANOTADAS" ] || pare "instalação ainda não feita. Rode: sudo ./atualizar.sh primeira-vez"
    if [ -f "$PAUSA" ]; then [ "$modo" = relogio ] || diga "pausado (sudo ./atualizar.sh retomar)."; return 0; fi
    if [ "$TAG" != producao ]; then
        [ "$modo" = relogio ] || diga "versão fixada em IMAGE_TAG=$TAG: não busco nada. Para voltar à esteira, ponha IMAGE_TAG=producao no .env."
        return 0
    fi

    local rodando_api rodando_app novo_api novo_app
    rodando_api="$(id_do_conteiner api)"
    rodando_app="$(id_do_conteiner frontend)"
    [ -n "$rodando_api" ] && [ -n "$rodando_app" ] || pare "os contêineres api e frontend não existem. Rode: sudo docker compose up -d"

    if ! docker compose pull -q api frontend >/dev/null 2>&1; then
        diga "não consegui falar com o registro de imagens agora; tento na próxima." >&2
        return 0
    fi
    novo_api="$(id_da_imagem "$IMG_API")"
    novo_app="$(id_da_imagem "$IMG_APP")"

    if [ "$novo_api" = "$rodando_api" ] && [ "$novo_app" = "$rodando_app" ]; then
        [ "$modo" = relogio ] || diga "já está na versão mais nova ($(versao_de "$IMG_API"))."
        return 0
    fi
    if [ -f "$RECUSADA" ] && [ "$(cat "$RECUSADA")" = "$novo_api+$novo_app" ]; then
        devolva_o_nome "$rodando_api" "$rodando_app"
        [ "$modo" = relogio ] || diga "a versão publicada ($(versao_de "$novo_api")) foi recusada antes. Publique outra, ou: sudo ./atualizar.sh retomar"
        return 0
    fi

    local versao pend
    versao="$(versao_de "$novo_api")"
    pend="$(pendentes_de "$novo_api")"
    if [ -n "$pend" ]; then
        devolva_o_nome "$rodando_api" "$rodando_app"
        if [ "$modo" != relogio ] || [ "$(cat "$AVISADA" 2>/dev/null)" != "$novo_api" ]; then
            avise "Versão $versao esperando: traz migração de banco. No servidor: cd $DIR && sudo ./atualizar.sh migrar
$(echo "$pend" | sed 's/^/- /')"
            echo "$novo_api" > "$AVISADA"
        fi
        return 3
    fi
    rm -f "$AVISADA"

    diga "versão nova: $versao. Backup antes de trocar."
    if [ -x "$DIR/backup.sh" ]; then
        if ! "$DIR/backup.sh"; then
            devolva_o_nome "$rodando_api" "$rodando_app"
            avise "Deploy da versão $versao NÃO feito: o backup falhou. Veja o backup.sh no servidor."
            return 1
        fi
    else
        diga "AVISO: sem backup.sh executável em $DIR; troco sem backup." >&2
    fi

    # Guarda a que está rodando com o nome `anterior`, para o `voltar`.
    docker tag "$rodando_api" "$REPO/feirinha-api:anterior"
    docker tag "$rodando_app" "$REPO/feirinha-frontend:anterior"

    if docker compose up -d && espere_a_saude; then
        anote "atualizado para versão=$versao (antes: $(versao_de "$rodando_api"))"
        avise "Feirinha atualizada para a versão $versao."
        docker image prune -f >/dev/null 2>&1 || true
        return 0
    fi

    diga "a versão $versao não ficou saudável em ${ESPERA_SAUDE}s. Voltando à anterior." >&2
    docker compose logs --tail 40 api 2>&1 | sed 's/^/    /' >&2
    echo "$novo_api+$novo_app" > "$RECUSADA"
    devolva_o_nome "$rodando_api" "$rodando_app"
    docker compose up -d
    if espere_a_saude; then
        anote "versão=$versao recusada (não ficou saudável); voltou a $(versao_de "$rodando_api")"
        avise "Deploy da versão $versao FALHOU: ela não ficou saudável. A anterior voltou e está no ar. Motivo: sudo journalctl -u feirinha-atualizar -n 80"
    else
        anote "versão=$versao recusada e a anterior TAMBÉM não ficou saudável"
        avise "URGENTE: a versão $versao falhou e a anterior também não ficou saudável. O site pode estar fora do ar. No servidor: cd $DIR && sudo docker compose ps"
    fi
    return 4
}

# ── migrar ──────────────────────────────────────────────────────────────────
migrar() {
    [ -f "$ANOTADAS" ] || pare "instalação ainda não feita. Rode: sudo ./atualizar.sh primeira-vez"
    local rodando_api rodando_app novo_api pend nome resp
    rodando_api="$(id_do_conteiner api)"
    rodando_app="$(id_do_conteiner frontend)"
    docker compose pull -q api frontend >/dev/null 2>&1 || pare "não consegui baixar as imagens."
    novo_api="$(id_da_imagem "$IMG_API")"
    pend="$(pendentes_de "$novo_api")"
    # Enquanto as migrações não entram, o nome `producao` continua na versão
    # que está rodando.
    devolva_o_nome "$rodando_api" "$rodando_app"

    if [ -z "$pend" ]; then
        diga "nenhuma migração pendente."
    else
        echo
        echo "A versão $(versao_de "$novo_api") traz estas migrações, que este banco ainda não recebeu:"
        echo "$pend" | sed 's/^/  /'
        echo
        echo "Vou fazer o backup e aplicar uma por uma, nesta ordem. Cada uma entra"
        echo "inteira ou não entra. Migração aplicada não se desfaz voltando a versão:"
        echo "a volta completa é restaurar o backup."
        echo
        read -r -p "Aplicar agora? [s/N] " resp
        case "$resp" in s|S|sim|Sim) ;; *) echo "Nada foi aplicado."; exit 0 ;; esac

        if [ -x "$DIR/backup.sh" ]; then
            "$DIR/backup.sh" || pare "o backup falhou. Nada foi aplicado."
        else
            pare "sem backup.sh executável em $DIR. Não aplico migração sem backup."
        fi

        while IFS= read -r nome; do
            [ -n "$nome" ] || continue
            diga "aplicando $nome"
            # As linhas BEGIN; e COMMIT; do arquivo saem: quem abre e fecha a
            # transação é o psql (-1), para a migração entrar inteira ou nada.
            if docker run --rm --network none --entrypoint cat "$novo_api" "/repo/banco/$nome" \
                | sed -E '/^[[:space:]]*(BEGIN|COMMIT)[[:space:]]*;[[:space:]]*(--.*)?$/Id' \
                | sql_do_banco -1 -f - ; then
                echo "$nome" >> "$ANOTADAS"
                anote "migração aplicada: $nome"
            else
                pare "a migração $nome NÃO entrou (nada dela ficou pela metade). As anteriores desta lista já entraram e estão anotadas. A versão continua a que estava. Mande o erro acima a quem cuida do código."
            fi
        done <<< "$pend"
        diga "migrações aplicadas."
    fi
    rm -f "$AVISADA"
    conferir manual
}

# ── estado, voltar, pausar ──────────────────────────────────────────────────
estado() {
    echo "Pasta:            $DIR"
    echo "Imagens:          $IMG_API"
    echo "                  $IMG_APP"
    echo "Versão rodando:   API $(versao_de "$(id_do_conteiner api)")  telas $(versao_de "$(id_do_conteiner frontend)")"
    echo "Saúde da API:     $(saude_da_api)"
    if [ -f "$ANOTADAS" ]; then
        echo "Migrações anotadas: $(wc -l < "$ANOTADAS") (a última: $(sort "$ANOTADAS" | tail -1))"
    else
        echo "Migrações anotadas: nenhuma (instalação ainda não feita)"
    fi
    [ "$TAG" = producao ] || echo "Esteira:          DESLIGADA, versão fixada em IMAGE_TAG=$TAG"
    [ -f "$PAUSA" ] && echo "Esteira:          PAUSADA (sudo ./atualizar.sh retomar)"
    [ -f "$RECUSADA" ] && echo "Versão recusada:  há uma; ela não volta a subir sozinha"
    [ -f "$AVISADA" ] && echo "Esperando você:   há versão nova com migração (sudo ./atualizar.sh migrar)"
    [ -f "$HISTORICO" ] && { echo; echo "Últimas trocas:"; tail -5 "$HISTORICO" | sed 's/^/  /'; }
    return 0
}

voltar() {
    local ant_api ant_app resp
    ant_api="$(id_da_imagem "$REPO/feirinha-api:anterior")"
    ant_app="$(id_da_imagem "$REPO/feirinha-frontend:anterior")"
    [ -n "$ant_api" ] && [ -n "$ant_app" ] || pare "não há versão anterior guardada neste servidor."
    echo "Rodando agora:  $(versao_de "$(id_do_conteiner api)")"
    echo "Voltaria para:  $(versao_de "$ant_api")"
    echo
    echo "Isto volta o CÓDIGO. O banco fica como está: se a versão de agora aplicou"
    echo "migração, a volta completa é restaurar o backup (seção 8 do guia)."
    read -r -p "Voltar? [s/N] " resp
    case "$resp" in s|S|sim|Sim) ;; *) echo "Nada mudou."; exit 0 ;; esac
    echo "$(id_do_conteiner api)+$(id_do_conteiner frontend)" > "$RECUSADA"
    docker tag "$ant_api" "$IMG_API"
    docker tag "$ant_app" "$IMG_APP"
    docker compose up -d || pare "o docker compose up falhou."
    if espere_a_saude; then
        anote "voltou para versão=$(versao_de "$ant_api") por pedido"
        avise "Feirinha voltou para a versão $(versao_de "$ant_api"), por pedido."
    else
        pare "a versão anterior não ficou saudável. Veja: sudo docker compose logs api"
    fi
}

case "${1:-}" in
    "")            prepare; conferir relogio ;;
    agora)         prepare; conferir manual ;;
    primeira-vez)  prepare; primeira_vez ;;
    anotar)        prepare; anotar_tudo ;;
    migrar)        prepare; migrar ;;
    estado)        prepare; estado ;;
    voltar)        prepare; voltar ;;
    pausar)        touch "$PAUSA"; diga "pausado. O relógio continua rodando, mas não troca nada." ;;
    retomar)       rm -f "$PAUSA" "$RECUSADA"; diga "retomado." ;;
    -h|--ajuda|--help) sed -n '2,/^set -uo pipefail/p' "$DIR/$(basename "${BASH_SOURCE[0]}")" | grep '^#' | sed 's/^# \{0,1\}//' ;;
    *) echo "Não conheço '$1'. Veja: ./atualizar.sh --ajuda" >&2; exit 1 ;;
esac
