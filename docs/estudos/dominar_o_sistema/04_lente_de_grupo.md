# 04 — Lente de grupo

> Parte I do currículo. Ver `00_GUIA_GERAL.md`. Pré: `01`, `02`, `03`.

## Objetivo
Entender o que muda numa requisição quando a pessoa age "como grupo" em vez de como ela
mesma. É a parte mais sua e a que mais confunde se vista cedo demais — por isso vem depois
de ver compra/produto como pessoa física.

## O que é
A "lente" é um modo de atuação: a mesma pessoa, o mesmo app, mas as telas passam a mostrar e
escrever os dados do GRUPO em vez dos dela. O que liga a lente é um cabeçalho em cada
requisição: `x-grupo-contexto` com o id do grupo.

## Modelo de dados
- `grupo` — o grupo em si (nome, @, perfil público).
- `grupo_pessoa` — as pessoas do grupo (com ou sem conta); alvo de `responsavel_pessoa_id`.
- `usuario_funcionalidade_acesso` / tabelas de grant de grupo — quem pode o quê (ver doc 11).
- Os objetos (produto, compra, atividade, repasse) carregam `grupo_*_id`.

## Caminho no código
- Frontend: `frontend/src/stores/GrupoContexto.ts` guarda o contexto; `utils/api.ts` injeta
  o cabeçalho `x-grupo-contexto` em cada chamada.
- Backend: `src/middleware/grupoContexto.ts` lê o cabeçalho; os serviços decidem servir/escrever
  os dados do grupo quando a lente está ativa, checando grant com `GrupoAuthService.hasGrupoGrant`.

## Experiência do usuário e jornada
1. No topo do app, a pessoa troca o contexto: "eu" ↔ "Grupo X".
2. Ao escolher o grupo, a feirinha, as finanças, os produtos passam a ser os do grupo.
3. Ela só vê a lente de um grupo se tiver identidade aprovada e grant naquele grupo.
4. Ao voltar para "eu", tudo volta a ser individual.
O que ela sente: "é como vestir o chapéu do grupo; enquanto estou com ele, tudo que faço é
em nome do grupo, e minhas coisas pessoais não se misturam".

## Regras que não são óbvias
- `grupo_id` NUNCA vem do body — sempre do cabeçalho de contexto, validado no servidor.
- A lente de grupo exige identidade aprovada (`usuario_identidade` status=aprovada).
- Finanças de grupo só aparecem sob a lente de grupo; nunca misturam com "Minhas finanças"
  (ver docs 07 e 08).

## Autoavaliação
- O que exatamente muda numa requisição quando `x-grupo-contexto` está presente?
- Por que `grupo_id` nunca pode vir do body? O que isso previne?
- Que condições a pessoa precisa cumprir para enxergar a lente de um grupo?
