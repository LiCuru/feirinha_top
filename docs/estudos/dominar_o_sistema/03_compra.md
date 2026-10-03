# 03 — Compra

> Parte I do currículo. Ver `00_GUIA_GERAL.md`. Pré: `01`, `02`.

## Objetivo
Seguir um pedido do clique em comprar até "entregue": por quais estados ele passa e quem
controla cada passo. É o fluxo mais rico; junta produto, usuário e pagamento.

## O que é
Uma compra é um pedido de uma ou mais unidades de produto, com pagamento por **Pix manual**
(BR Code para a chave do vendedor), comprovante enviado pelo comprador, baixa pelo vendedor,
e um ciclo de entrega com frete local ou Correios.

## Modelo de dados
- `compra` — comprador/vendedor (pessoa ou grupo), `status`, frete, valores, nota fiscal,
  campos de reembolso, `grupo_comprador_id`.
- `compra_produto` / `compra_produto_imagem_snapshot` — os itens e o retrato deles no momento.
- `pagamento_pix` / `pagamento_pix_comprovante` — a cobrança e os comprovantes.
- `compra_status_evento` — a trilha de estados.
- `repasse` — o que o grupo deve repassar ao produtor (ver doc 05).

## Caminho no código
- Tela: `frontend/src/views/Mercado.vue` e o carrinho.
- Criar: `POST /auth/compras` (`index.ts:1020`) → `createCompra` → `src/services/marketplace/compraService.ts`.
- Ciclo (POSTs em `index.ts`): anexar comprovante (`/:compraId/comprovante`), confirmar
  pagamento (`/confirmar-pagamento`), `separar`, `conferir`, `entregar`.
- Autorização por passo: `podeAtuarComoComprador` / `isSellerParty` / `podeEntregar` no `compraService.ts`.

## Experiência do usuário e jornada
**Comprador:** escolhe produtos → monta o pedido → recebe o BR Code Pix → paga no banco →
envia o comprovante → acompanha até receber.
**Vendedor:** vê o pedido → confere o comprovante ("confere" ou "não confere") → dá baixa no
pagamento → separa → confere a mercadoria (foto opcional) → entrega.
O que cada um sente: comprador, "paguei e sei onde está meu pedido"; vendedor, "controlo
cada passo e só libero quando o dinheiro é meu de verdade".

## Regras que não são óbvias
- Pix é manual: o dinheiro cai direto na conta do vendedor, não na plataforma.
- O vendedor pode recusar o comprovante ("não confere"), com porta de reembolso e contestação.
- Perecível libera o repasse na hora; não-perecível conta 7 dias do recebimento (CDC art. 49).
- Cada arquivo (comprovante, nota, QR) é servido por proxy autenticado, escopado à compra (IDOR).

## Autoavaliação
- Liste os estados de uma compra, na ordem, e quem dispara cada transição.
- Por que o Pix manual muda quem assume o risco e a responsabilidade?
- O que acontece com o repasse se o item é perecível vs não-perecível?
