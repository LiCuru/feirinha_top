# 07 — Minhas finanças (lente individual)

> Parte II do currículo. Ver `00_GUIA_GERAL.md`. Pré: `04` (lente de grupo).

## Objetivo
Entender a lente financeira INDIVIDUAL: gastos, ganhos e "a minha parte", e por que ela
nunca se mistura com as finanças de grupo.

## O que é
A pessoa registra o que gastou e o que produziu/ganhou na própria atividade (fora de
qualquer grupo), e vê resumos. É o diário financeiro dela como produtora individual.

## Modelo de dados
- `atividade_financeira` — o ledger unificado: cada gasto/entrada é uma linha ligada a uma
  atividade (o `gasto` antigo foi consolidado aqui — ver memória do ledger unificado).
- `atividade` — plantio/colheita/processamento unificados (as horas e a produção).
- `atividade_avulsa` — entidade de atividade solta, para quando não há uma planta/produto.
- `trabalho_registro` — horas de trabalho (via `atividade_id`).

## Caminho no código
- Tela: `frontend/src/components/GastosResumo.vue` e telas de "Minhas finanças".
- Rotas: `/auth/gastos/resumo`, `/auth/gastos/resumo-minha-parte` (`API/src/index.ts:1185+`);
  lançar: `/auth/gastos/atividades` e `/auth/gastos/atividades-avulsas` → `src/services/gasto/gastoService.ts`.
- Alvos de gasto: `/auth/gastos/alvos` (a que atividade um gasto se refere).

## Experiência do usuário e jornada
1. A produtora abre "Minhas finanças".
2. Lança um gasto (semente, adubo, frete) e diz a que atividade ele pertence.
3. Registra horas e produção nas suas atividades.
4. Vê o resumo: quanto gastou, quanto entrou, e "a minha parte" (quando algo é partilhado).
O que ela sente: "enxergo se a minha roça dá lucro, com o meu dinheiro separado do grupo".

## Regras que não são óbvias
- **Partição de lente (regra forte):** ganho/gasto de grupo fica SÓ sob a lente de grupo;
  nunca entra em "Minhas finanças" individuais. Doc 08 é o outro lado.
- "Resumo da minha parte" existe porque uma atividade pode ter custo partilhado; a minha
  parte é o recorte do que é meu.
- Gasto apagado não some: vai para excluídos (`/auth/gastos/excluidos`) e pode ser restaurado.

## Autoavaliação
- O que é o "ledger unificado" e por que gasto virou linha de `atividade_financeira`?
- Por que as finanças de grupo nunca aparecem aqui?
- Qual a diferença entre o resumo geral e o "resumo da minha parte"?
