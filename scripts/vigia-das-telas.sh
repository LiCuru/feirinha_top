#!/usr/bin/env bash
#
# vigia-das-telas.sh — confere, DE FORA do servidor, se as telas que o site
# entrega são as mesmas que você construiu.
#
# Para que serve: quem invade o servidor, ou toma o domínio, pode trocar só as
# telas. O servidor continua guardando o código Pix certo, e quem compra vê e
# paga outro. De dentro do servidor nada acusa. Este script olha o site pelo
# mesmo caminho de quem compra: baixa cada arquivo das telas pelo endereço
# público e compara com a lista feita na hora da construção.
#
# Rode no SEU computador (ou em outra máquina de fora), nunca no servidor: uma
# conferência feita de dentro pode ser enganada por quem o invadiu.
#
# Uso, na raiz do repositório:
#
#   # 1. Logo depois de construir a imagem das telas, guarde a lista:
#   scripts/vigia-das-telas.sh gerar ghcr.io/SEU-USUARIO/feirinha-frontend:TAG > telas-TAG.txt
#   #    (também aceita uma pasta já construída: scripts/vigia-das-telas.sh gerar frontend/dist)
#
#   # 2. Quando quiser conferir (de tempos em tempos, e depois de cada deploy):
#   scripts/vigia-das-telas.sh conferir https://SEU-DOMINIO telas-TAG.txt
#
# A lista (uma linha por arquivo: resumo sha256 e caminho) não tem segredo,
# mas guarde-a FORA do servidor: é ela que diz o que é o certo.
#
# Saída: 0 se tudo confere; 1 se algum arquivo veio diferente ou não veio.
#
# O que ele NÃO pega:
#   · telas trocadas só para alguns visitantes (por país, aparelho ou hora):
#     o script é um visitante só. A opção VIGIA_AGENTE muda como ele se
#     apresenta (por padrão, um celular Android);
#   · alteração no programa da API ou no banco de dados: isto confere telas;
#   · quem trocou as telas E a sua lista: por isso a lista fica fora.
#
# Alarme falso conhecido: a Cloudflare pode reescrever o HTML (ofuscação de
# e-mail, "Rocket Loader", minificação automática). Se o index.html vier
# diferente logo no primeiro uso, com o servidor recém-instalado, desligue
# essas opções no painel e confira de novo. Se a Cloudflare barrar o script
# como robô, os arquivos aparecem como "não veio".
#
set -euo pipefail

AGENTE="${VIGIA_AGENTE:-Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36}"

erro() { echo "vigia-das-telas: $*" >&2; exit 2; }

listar() { # pasta → "sha256  caminho", em ordem
    local pasta="$1"
    [ -f "$pasta/index.html" ] || erro "não achei index.html em $pasta"
    (cd "$pasta" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sed 's#  \./#  #')
}

gerar() {
    local alvo="${1:-}"
    [ -n "$alvo" ] || erro "diga a imagem das telas ou a pasta construída"
    if [ -d "$alvo" ]; then listar "$alvo"; return; fi
    command -v docker >/dev/null || erro "\"$alvo\" não é uma pasta, e o docker não está instalado para ler a imagem"
    local tmp id
    tmp="$(mktemp -d)"
    id="$(docker create "$alvo")" || erro "não consegui abrir a imagem $alvo"
    # shellcheck disable=SC2064
    trap "docker rm -f '$id' >/dev/null 2>&1 || true; rm -rf '$tmp'" EXIT
    docker cp "$id:/app/dist" "$tmp/dist" >/dev/null || erro "a imagem não tem /app/dist: não é a imagem das telas?"
    listar "$tmp/dist"
}

conferir() {
    local site="${1:-}" lista="${2:-}"
    [ -n "$site" ] && [ -f "$lista" ] || erro "uso: conferir https://SEU-DOMINIO lista.txt"
    site="${site%/}"
    case "$site" in
        https://*) ;;
        http://localhost*|http://127.0.0.1*) ;;  # só para ensaiar no próprio computador
        *) erro "o endereço precisa começar com https://" ;;
    esac
    local total=0 ruins=0 resumo caminho veio
    while IFS= read -r linha; do
        [ -n "$linha" ] || continue
        resumo="${linha%%  *}"; caminho="${linha#*  }"
        total=$((total + 1))
        veio="$(curl -fsS --max-time 30 -A "$AGENTE" "$site/$caminho" 2>/dev/null | sha256sum | cut -d' ' -f1 || true)"
        # sha256 de nada: o arquivo não veio (erro, bloqueio ou tempo esgotado).
        if [ "$veio" = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" ]; then
            echo "NÃO VEIO    $caminho"; ruins=$((ruins + 1))
        elif [ "$veio" != "$resumo" ]; then
            echo "DIFERENTE   $caminho"; ruins=$((ruins + 1))
        fi
    done < "$lista"
    # A página de entrada é o index.html servido em "/": é por ela que quem compra chega.
    local entrada esperado
    esperado="$(grep -E '  index\.html$' "$lista" | cut -d' ' -f1 || true)"
    entrada="$(curl -fsS --max-time 30 -A "$AGENTE" "$site/" 2>/dev/null | sha256sum | cut -d' ' -f1 || true)"
    if [ -n "$esperado" ] && [ "$entrada" != "$esperado" ]; then
        echo "DIFERENTE   / (a página de entrada)"; ruins=$((ruins + 1))
    fi
    if [ "$ruins" -gt 0 ]; then
        echo "ATENÇÃO: $ruins de $total arquivo(s) não conferem com a lista. Se você não acabou de publicar outra versão, trate como incidente: tire o site do ar e confira o servidor." >&2
        exit 1
    fi
    echo "Tudo confere: $total arquivo(s) iguais aos da lista."
}

case "${1:-}" in
    gerar) shift; gerar "$@" ;;
    conferir) shift; conferir "$@" ;;
    *) sed -n '2,45p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
