# 12 — Produto: proveniência e compartilhamento

> Parte II do currículo. Ver `00_GUIA_GERAL.md`. Pré: `02` (produto), `04` (lente de grupo).

## Objetivo
Entender como um anúncio é ligado à sua origem (o plantio, a colheita, o produto artesanal
que o gerou) e como uma produção pessoal é compartilhada com o grupo.

## O que é
**Proveniência:** a ligação entre o produto de venda e as atividades que o originaram
(plantio, colheita, fabricação). Dá rastreabilidade: quem olha o anúncio pode ver de onde
veio. **Compartilhamento:** mover uma planta ou produto artesanal pessoal para o grupo,
preservando a autoria e o histórico.

## Modelo de dados
- `produto_venda_atividade` — proveniência N:N (2026-09-06): uma linha por atividade ligada
  ao produto, com `vinculado_por` e `vinculado_em`.
- `atividade` — a atividade unificada (plantio/colheita/processamento) que é a origem.
- `produto_venda_responsavel_historico` — trilha de "de quem é" o produto ao longo do tempo.
- `planta_ou_semente` / `produto_artesanal` — o que pode ser compartilhado com o grupo.

## Caminho no código
- Proveniência: ligada na CRIAÇÃO do produto — `produtoVendaService.create` chama
  `linkProvenance`, que grava `produto_venda_atividade` (ver `src/services/marketplace/produtoVendaService.ts`).
  Vincular uma atividade a um produto PROMOVE a atividade a `public`.
- Atividade e seus vínculos: `/auth/atividades/:id/origem` e `/produto-artesanal` (`index.ts:1159-1162`).
- Compartilhar com o grupo: `PUT /auth/plantas/:plantaId/grupo` (`index.ts:793`) e
  `PUT /auth/produtos-artesanais/:id/grupo` (`index.ts:822`) → `src/services/producao/producaoGrupoService.ts`
  (`compartilhar` / `devolver` / `mover`).

## Experiência do usuário e jornada
**Proveniência:** ao cadastrar o produto, a vendedora marca "este maço veio deste plantio/colheita".
O anúncio passa a mostrar a origem, e a atividade de origem fica pública.
**Compartilhar:** a produtora tem uma planta sua e decide levá-la para o grupo. Ela move a
planta para o grupo; a autoria dela fica registrada, o histórico vai junto, e só quem
cadastrou pode mover. Pode devolver depois.
O que ela sente: "mostro de onde vem o que vendo" e "levo a minha produção para o grupo sem
perder que foi eu quem plantou".

## Regras que não são óbvias
- Vincular proveniência torna a atividade de origem PÚBLICA (consequência de projeto).
- Só quem cadastrou pode mover a produção para o grupo; anúncio ativo bloqueia o move.
- Produto artesanal tem `grupo_id`; a planta vira "do grupo" com autoria preservada.
- Proveniência é N:N: um produto pode vir de várias atividades.

## Autoavaliação
- O que a tabela `produto_venda_atividade` registra, e o que acontece com a atividade ao ser vinculada?
- Quais as condições para mover uma planta pessoal para o grupo?
- O que é preservado quando uma produção individual passa a ser do grupo?
