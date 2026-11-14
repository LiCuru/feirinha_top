# 13 — Grupo: produção coletiva e individual

> Parte II do currículo. Ver `00_GUIA_GERAL.md`. Pré: `04` (lente), `05` (repasses), `12` (proveniência).

## Objetivo
Entender como o grupo se relaciona com a produção DELE (coletiva) e com a produção de CADA
pessoa (individual) — quem é dono do quê, e como o quinhão sabe disso.

## O que é
Num grupo, nem tudo é coletivo. Um produto ou planta pode ser "do grupo" (coletivo) ou "de
uma pessoa do grupo" (individual, mas vendida pelo grupo). Essa distinção decide a autoria,
o quinhão e o repasse. É o coração do modelo gestora-cêntrico (D42).

## Modelo de dados
- `grupo_pessoa` — as pessoas do grupo, com ou sem conta. É o alvo de `responsavel_pessoa_id`.
- `responsavel_pessoa_id` em `produto_venda`, `produto_artesanal`, `atividade`, `atividade_financeira`:
  de quem é o item. NULL = do grupo. Preenchido = daquela pessoa.
- `produto_venda_responsavel_historico` — trilha de mudanças de "de quem é".
- `grupo_repasse_lote.pessoa_id` — o quinhão/repasse pode ir para uma pessoa sem conta.

## Caminho no código
- Pessoas do grupo: `/auth/grupos/:grupoId/pessoas` (`API/src/index.ts:762+`) →
  `src/services/grupo/grupoPessoaService.ts` (criar, vincular a uma conta, desvincular, pix-histórico).
- Compartilhar produção: `src/services/producao/producaoGrupoService.ts` (doc 12).
- Responsável por item: campos `responsavel_pessoa_id` nos serviços de produto/planta/finança.

## Experiência do usuário e jornada
1. A gestora cadastra as pessoas do grupo (algumas nem usam o app).
2. Ao cadastrar/compartilhar um produto, ela diz de quem ele é: do grupo, ou da dona Maria.
3. Quando esse produto vende, o quinhão e o repasse seguem o responsável: se é da Maria, a
   parte vai para a Maria (mesmo sem conta); se é do grupo, fica no caixa coletivo.
4. Uma pessoa com conta pode ser vinculada à sua linha de `grupo_pessoa`.
O que a gestora sente: "administro um grupo real, com gente que vende pelo grupo mas tem a
sua própria produção, e o dinheiro de cada um chega certo".

## Regras que não são óbvias
- `responsavel_pessoa_id` NULL = do grupo; preenchido = da pessoa. É a chave que separa
  coletivo de individual em produto, planta e finança.
- `grupo_pessoa` existe sem conta de propósito (gestora-cêntrico): o app serve a gestora que
  administra pessoas fora do app.
- Horas de trabalho ficam fora da lente de grupo (D42) — a produção coletiva não absorve o
  tempo individual.
- Quinhão de grupo só na lente de grupo (ver docs 07/08).

## Autoavaliação
- O que `responsavel_pessoa_id` NULL vs preenchido significa, e em que tabelas ele aparece?
- Como o quinhão chega a uma pessoa do grupo que não tem conta?
- Qual a diferença entre "produto do grupo" e "produto de uma pessoa, vendido pelo grupo"?
