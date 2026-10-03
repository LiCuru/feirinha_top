# 02 — Cadastro de produto de venda

> Parte I do currículo. Ver `00_GUIA_GERAL.md`. Pré: `01_login_e_sessao.md`.

## Objetivo
Entender o que é um produto de venda, como ele é criado, e quais regras decidem se ele
aparece na feirinha. É o objeto central do marketplace; a compra depende dele.

## O que é
Um anúncio de algo à venda, com uma ou mais **variantes/unidades** (ex.: "maço", "kg") e
preço por unidade, estoque, visibilidade (private/public) e autoria (quem cadastrou).
Existe também o **produto artesanal** (processado), num fluxo irmão.

## Modelo de dados
- `produto_venda` — título, descrição, visibilidade, `usuario_vendedor_id` / `grupo_vendedor_id`,
  `responsavel_pessoa_id` (de quem é, numa venda de grupo), flags fiscais, frete.
- `produto_unidade_tipo` / `produto_unidade` — as variantes e o estoque.
- `produto_venda_imagem` — as fotos.
- `produto_venda_atividade` — proveniência N:N (ligação ao plantio/colheita — ver doc 12).
- `produto_artesanal` e tabelas irmãs — o fluxo do processado.

## Caminho no código
- Tela: `frontend/src/components/ProdutoCard.vue`, telas de cadastro de produto.
- Rota: `POST /auth/produtos` (`API/src/index.ts:918`) → controller `createProduto`
  → `src/services/marketplace/produtoVendaService.ts` (`create`).
- Artesanal: `POST /auth/produtos-artesanais` (`index.ts:812`) → `produtoArtesanalService.ts`.

## Experiência do usuário e jornada
1. A vendedora toca em "novo produto".
2. Preenche título, descrição, foto, e as unidades com preço e quantidade.
3. Decide a visibilidade (só ela / público).
4. Opcional: liga o produto à sua produção (o plantio/colheita que o originou — doc 12).
5. Publica. O produto passa a aparecer na feirinha dentro da janela de horário que ela
   definir (ou sempre, se não definir).
O que ela sente: "cadastrei o que tenho para vender, com o meu preço, do meu jeito".

## Regras que não são óbvias
- Visibilidade é de dois degraus: private ou public (sem meio-termo).
- Numa venda de grupo, `responsavel_pessoa_id` diz de quem é o item (pode ser pessoa do
  grupo sem conta); NULL = do grupo. Distinto de quem cadastrou.
- O anúncio só mostra dentro da janela de horário de pedidos do vendedor, quando definida.
- Ligar proveniência promove a atividade vinculada a public (ver doc 12).

## Autoavaliação
- O que é uma "variante/unidade" e por que o preço fica nela, não no produto?
- O que decide se um produto aparece na feirinha agora?
- Num produto de grupo, qual a diferença entre quem cadastrou e `responsavel_pessoa_id`?
