# 08 — Nossas finanças (lente de grupo)

> Parte II do currículo. Ver `00_GUIA_GERAL.md`. Pré: `04` (lente de grupo), `07` (minhas finanças), `05` (repasses).

## Objetivo
Entender a lente financeira do GRUPO: os ganhos e gastos coletivos, o quinhão por pessoa, e
por que isso vive separado das finanças individuais.

## O que é
Sob a lente de grupo, as finanças mostram o dinheiro do coletivo: o que o grupo gastou, o
que vendeu, e como isso se divide entre as pessoas (o quinhão). É a contabilidade do grupo,
não a soma das contabilidades individuais.

## Modelo de dados
- `atividade_financeira` com `grupo_id` — as entradas/gastos do grupo.
- `grupo_pessoa` — as pessoas (com ou sem conta) entre quem o quinhão se divide.
- `grupo_repasse_lote` / `repasse` — a ponte entre o ganho do grupo e o que vai para cada um (doc 05).

## Caminho no código
- As mesmas rotas de `/auth/gastos/...` e de grupo, mas **sob a lente** (`x-grupo-contexto`
  ativo, ver doc 04): o `gastoService` e os serviços de grupo filtram por `grupo_id`.
- Repasses por pessoa: `/auth/grupos/:grupoId/repasses/por-pessoa` (`API/src/index.ts:989`).

## Experiência do usuário e jornada
1. A gestora troca o contexto para "Grupo X".
2. "Nossas finanças" mostra o caixa do grupo: gastos coletivos, vendas, saldo.
3. Vê o quinhão: quanto cabe a cada pessoa do grupo.
4. De lá, encaminha os repasses (doc 05).
O que ela sente: "vejo a conta do grupo inteira, separada da minha, e sei quanto é de cada um".

## Regras que não são óbvias
- **Partição de lente (regra forte, decidida 2026-08-12):** o quinhão de grupo aparece SÓ
  na lente de grupo; nunca entra em "Minhas finanças". Misturar foi proibido de propósito.
- O quinhão pode ser calculado para `grupo_pessoa` sem conta (modelo gestora-cêntrico):
  a gestora administra pessoas que não usam o app.
- Horas de trabalho ficam FORA da lente de grupo (decisão do D42) — são do indivíduo.

## Autoavaliação
- Por que "nossas finanças" não é a soma das "minhas finanças" de cada membro?
- Onde o quinhão aparece e onde ele é proibido de aparecer?
- Como o sistema lida com uma pessoa do grupo que não tem conta no app?
