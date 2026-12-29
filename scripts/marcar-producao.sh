#!/usr/bin/env bash
#
# marcar-producao.sh — guarda no git qual versão está no servidor.
#
# Para que serve: o desenvolvimento continua na `main`, que anda todo dia. O
# servidor roda uma versão parada, conferida. Este script anota QUAL: assim
# ninguém precisa lembrar de cabeça o que está no ar, o que mudou desde então,
# nem quais migrações de banco ainda faltam aplicar.
#
# Ele cria duas marcas no git, as duas apontando para o mesmo commit:
#   · a branch `producao`            — sempre "o que está no servidor agora";
#   · uma etiqueta `producao-AAAA-MM-DD` — o histórico: cada deploy fica com a
#     sua, e dá para voltar a qualquer uma.
# O código é o mesmo da `main`. Nada é copiado nem alterado: são só marcas.
#
# Uso, na raiz do repositório, no SEU computador (não no servidor):
#
#   scripts/marcar-producao.sh ver       # só mostra; não muda nada (é o padrão)
#   scripts/marcar-producao.sh marcar    # marca o commit atual como "no servidor"
#   scripts/marcar-producao.sh marcar <commit>   # marca outro commit
#
# Quando usar (docs/DEPLOY_VPS.md, seções 6 e 10):
#   · ANTES de atualizar o servidor: `ver`, para saber o que vai entrar e quais
#     migrações aplicar;
#   · DEPOIS que o deploy passou na conferência: `marcar`.
#
# Com a esteira (docs/DEPLOY_VPS.md, seção 10.1) a ordem muda: `ver`, depois
# `marcar` e enviar. É o envio da branch `producao` que dispara o deploy; a
# conferência vem depois, no servidor já atualizado.
#
# O `marcar` não envia nada para o GitHub sozinho: no fim ele pergunta.
#
set -euo pipefail

cd "$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "Rode de dentro do repositório." >&2; exit 1; }

RAMO=producao
MIGRACOES='API/banco_de_dados/migracao_*.sql'

diga() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# O que está marcado hoje como "no servidor" (vazio = nunca houve deploy marcado).
no_servidor() { git rev-parse --verify --quiet "refs/heads/$RAMO" || true; }

descreve() { git log -1 --format='%h  %ad  %s' --date=short "$1"; }

mostrar() {
    local alvo="$1" atual; atual="$(no_servidor)"

    diga "No servidor hoje"
    if [ -z "$atual" ]; then
        echo "  Nada marcado ainda: este vai ser o primeiro deploy."
    else
        echo "  $(descreve "$atual")"
        git tag --points-at "$atual" --list "$RAMO-*" | sed 's/^/  etiqueta: /'
    fi

    diga "O que seria marcado"
    echo "  $(descreve "$alvo")"
    echo "  nome da versão das imagens (o TAG da seção 4 do guia): $(git rev-parse --short "$alvo")"

    if [ -n "$atual" ]; then
        if [ "$atual" = "$(git rev-parse "$alvo")" ]; then
            diga "É o mesmo commit que já está no servidor. Nada a atualizar."
            return
        fi
        if ! git merge-base --is-ancestor "$atual" "$alvo"; then
            diga "ATENÇÃO"
            echo "  O commit escolhido não vem depois do que está no servidor."
            echo "  Isso é VOLTAR ATRÁS (ou outra linha de histórico). Voltar o código"
            echo "  não desfaz o banco: veja \"Voltar atrás\" na seção 10 do guia."
        fi
        diga "Commits que entram ($(git rev-list --count "$atual..$alvo"))"
        git log -n 40 --format='  %h  %ad  %s' --date=short "$atual..$alvo"
        if [ "$(git rev-list --count "$atual..$alvo")" -gt 40 ]; then echo "  … (mostrados os 40 mais novos)"; fi

        diga "Migrações de banco que ainda NÃO estão no servidor"
        local novas; novas="$(git diff --name-only --diff-filter=A "$atual" "$alvo" -- $MIGRACOES | sort)"
        if [ -z "$novas" ]; then
            echo "  Nenhuma. Não há o que aplicar no banco."
        else
            echo "$novas" | sed 's/^/  /'
            echo
            echo "  Aplique nesta ordem, DEPOIS do backup manual (seção 10 do guia, passos 3 e 4)."
        fi
    else
        diga "Migrações de banco"
        echo "  Instalação nova nasce com todas as migrações que existem neste commit."
        echo "  A mais recente: $(git ls-tree -r --name-only "$alvo" -- API/banco_de_dados | grep -E '/migracao_[^/]*\.sql$' | sort | tail -1 | sed 's#.*/##')"
    fi
}

marcar() {
    local alvo="$1" commit; commit="$(git rev-parse "$alvo")"

    # O que está no servidor tem de ser um commit de verdade: imagem construída
    # com mudança ainda não commitada não tem como ser reencontrada depois.
    if [ "$commit" = "$(git rev-parse HEAD)" ] && [ -n "$(git status --porcelain --untracked-files=no)" ]; then
        echo >&2
        echo "Há mudanças não commitadas nesta pasta. Se as imagens do servidor foram" >&2
        echo "construídas com elas, faça o commit antes e construa de novo: o que está" >&2
        echo "no servidor precisa ser um commit, senão não dá para saber o que roda lá." >&2
        echo "Se as imagens vieram de um commit anterior, diga qual:" >&2
        echo "  scripts/marcar-producao.sh marcar <commit>" >&2
        exit 1
    fi
    if [ "$(git rev-parse --abbrev-ref HEAD)" = "$RAMO" ]; then
        echo "Você está na branch '$RAMO'. Volte para a main (git switch main) e rode de novo." >&2
        exit 1
    fi

    mostrar "$commit"

    # Um nome por dia; no segundo deploy do mesmo dia, -2, -3…
    local base nome n=1; base="$RAMO-$(date +%Y-%m-%d)"; nome="$base"
    while git rev-parse --verify --quiet "refs/tags/$nome" >/dev/null; do n=$((n + 1)); nome="$base-$n"; done

    local ultima; ultima="$(git ls-tree -r --name-only "$commit" -- API/banco_de_dados | grep -E '/migracao_[^/]*\.sql$' | sort | tail -1 | sed 's#.*/##')"

    echo
    read -r -p "Marcar este commit como o que está no servidor? [s/N] " resp
    case "$resp" in s|S|sim|Sim) ;; *) echo "Nada foi marcado."; exit 0 ;; esac

    git tag -a "$nome" "$commit" -m "No servidor em $(date +%Y-%m-%d).
Versão das imagens (IMAGE_TAG): $(git rev-parse --short "$commit")
Última migração de banco deste commit: ${ultima:-nenhuma}"
    git update-ref -m "marcar-producao: $nome" "refs/heads/$RAMO" "$commit"

    diga "Marcado"
    echo "  branch $RAMO  → $(descreve "$commit")"
    echo "  etiqueta      → $nome"

    local remotos; remotos="$(git remote)"
    if [ -n "$remotos" ]; then
        echo
        echo "Com a esteira ligada (docs/DEPLOY_VPS.md, seção 10.1), enviar a branch"
        echo "$RAMO é o que DISPARA o deploy: o GitHub constrói as imagens e o servidor"
        echo "busca a versão nova em alguns minutos."
        read -r -p "Enviar a branch e a etiqueta para: $(echo $remotos)? [s/N] " resp
        case "$resp" in
            s|S|sim|Sim)
                for r in $remotos; do git push "$r" "refs/heads/$RAMO" "refs/tags/$nome"; done ;;
            *)
                echo "Não enviei. Para enviar depois:"
                for r in $remotos; do echo "  git push $r $RAMO $nome"; done ;;
        esac
    fi
}

case "${1:-ver}" in
    ver)    mostrar "${2:-HEAD}"
            echo; echo "Nada foi alterado. Para marcar depois do deploy: scripts/marcar-producao.sh marcar" ;;
    marcar) marcar "${2:-HEAD}" ;;
    *)      sed -n '3,27p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
