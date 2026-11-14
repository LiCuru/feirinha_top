# Marketplace seed

> **Recuperado e atualizado em 2026-11-06 (D87).** Tinha sido removido na véspera (D84) por não rodar desde a unificação da produção (D60); a operadora pediu de volta "porque eu quero que qualquer um possa rodar o projeto em casa". Reescrito para o sistema de hoje: produção = produto de produção + atividades (sem planta/espécie), gasto no card do produto (D75), Pix manual com baixa do vendedor (sem webhook), reembolso com comprovante, identidade e cadastro fiscal aprovados para todo o elenco, dia do repasse nos grupos (D53), atraso de repasse quitado (D48), sem comissão da plataforma (D40/D78). Validado do zero num banco recriado do `criacao_das_tabelas.sql`, re-executado (idempotente), com `--reset`, encadeado com `seed-acessos-teste` e `seed-migracao-grupo`, e conferido pelo `conferir-financas` ("tudo fecha").

> Revisado em 2026-09-11: o seed cria 8 usuários (3 vendedores, 2 compradores, 3 entregadores), ~27 anúncios, dois grupos na região de Londrina/PR, roda no modo Pix MANUAL e cobre entregas, repasses e comprovantes; as contagens da seção "Data summary" são da versão antiga (5 usuários/12 anúncios/22 pedidos) e ficaram como registro.

Reference for `scripts/seed-marketplace.ts`. Run it to populate the test
database with eight users (3 sellers, 2 buyers, 3 entregadores), ~16 listings,
two grupos (Londrina e Tamarana/PR) with delivery areas, and orders across every reachable
status, so the full marketplace flow can be exercised in the UI without
clicking through PIX, checkout and seller workflows by hand.

## Run

```bash
# The usual way (dev database of the compose stack; DATABASE_URL already in the container):
docker exec -w /repo/API api npm run seed:marketplace
docker exec -w /repo/API api npm run seed:marketplace -- --reset   # wipe seeded users and reseed

# From the host, against a file:
cd API
npm run seed:marketplace:docker                     # --env docker: .env.docker (database:5432 → localhost:5432 outside Docker)
npx ts-node --transpile-only scripts/seed-marketplace.ts --env test   # .env.test
```

Seeded comprovantes (buyer Pix receipts, refund receipts) are database rows
whose `imagem_url` is a fake private-bucket key (`comprovantes/seed/…`): the
services require a private file, the seed never uploads one, so the receipt
viewer answers 404 for them. Everything else (status, audit trail, baixa)
behaves like a real order.

Payments are **manual Pix** (the only mode since 2026-10-12 — the Efí
integration and its `--with-efi` flag are gone): every payment confirmation is
the seller's own baixa (with an actor in the audit log), and extra orders cover
each state of a Pix with a buyer-attached comprovante (awaiting baixa, paid,
delivered, refunded) plus one already-expired pending charge. The platform
takes no commission (D40/D78): every split is grupo × frete × produtores.

## Login

All eight users share the password **`Senha123!`**, are created with
`email_validado: true`, and have both `usuario_nome` and `username_slug`
populated so the API surfaces them in seller/buyer listings.

| Role | Email | Nome | Slug |
|---|---|---|---|
| seller | `maria.seller@example.com` | Maria Vendedora | maria-vendedora |
| seller | `jose.seller@example.com`  | José Vendedor   | jose-vendedor   |
| seller | `ana.seller@example.com`   | Ana Vendedora   | ana-vendedora   |
| buyer  | `pedro.buyer@example.com`  | Pedro Comprador | pedro-comprador |
| buyer  | `lia.buyer@example.com`    | Lia Compradora  | lia-compradora  |
| entregador | `carlos.entregador@example.com` | Carlos Entregador | carlos-entregador |
| entregador | `duda.entregadora@example.com`  | Duda Entregadora  | duda-entregadora  |
| entregador | `rafa.entregador@example.com`   | Rafa Entregador   | rafa-entregador   |

## What each user sees on first login

- **Maria** — 4 listings (Tomate Orgânico, Alface Crespa, Cenoura Brasília,
  Manjericão Fresco). Sales spread across **6 statuses** so every chip in
  the Minhas-vendas filter strip is populated: `pending` (Pedro/Tomate +
  Lia/Tomate-cart), `pago` (Pedro/Alface), `separado` (Pedro/Cenoura),
  `conferido` (Lia/Manjericão), `entregue` (Pedro/Cenoura — a 2ª compra),
  `cancelado` (Lia/Tomate). Unread `pedido_pago` notification on the bell
  + chat threads with Pedro for two orders. 5★ from Pedro and 4★ from Lia
  on Tomate Orgânico (with her own reply on Pedro's review), and a 4★ from
  Pedro on Cenoura Brasília.
- **José** — 4 listings (Mel Silvestre, Café Especial, Ovos Caipira, Queijo
  Minas). Sales across **7 statuses** in Minhas vendas: `pago` (Lia/Mel),
  `separado` (Pedro/Ovos), `conferido` (Lia/Mel — a 2ª compra), `entregue`
  (Pedro/Café), `entregue + não-recebi` ×2 (Lia/Ovos and Pedro/Queijo —
  both show the red "Comprador não recebeu" tag next to the status, and
  fire the `pedido_nao_entregue` notification), `reembolsado` (Pedro/Café
  — a 2ª compra) and `cancelado` (Lia/Queijo). 5★ seller rating from
  Pedro, product reviews from Pedro (Café Especial 5★, with José's own
  comment) and Lia (Mel Silvestre 5★).
- **Ana** — 4 listings (Banana Prata, Mandioca Amarela, Goiaba Vermelha,
  Pimenta Biquinho). Sales across **7 statuses**: `pending` (Lia/Mandioca-
  cart), `pago` (Pedro/Mandioca — a 2ª compra), `separado` (Lia/Goiaba),
  `conferido` (Pedro/Banana), `entregue` (Lia/Pimenta), `reembolsado`
  (Lia/Banana) and `cancelado` (Pedro/Pimenta — a 2ª compra). 3★ seller
  rating from Lia (left after her refund).
- **Pedro** — buyer with 6 single-seller orders covering every state
  (`pending` → `pago` → `separado` → `entregue` → `entregue + não-recebi`
  → `cancelado`), a delivery address (Av Paulista 1000, Bela Vista, São
  Paulo), chat threads with Maria + José, and product reviews on Tomate
  Orgânico / Cenoura Brasília / Café Especial. His Queijo Minas order is
  the `entregue + não-recebi` one — Minhas compras shows it with the
  "Aguardando vendedor" tag (the buyer-side post-report state). Cannot
  rate Pimenta Biquinho — that compra is `cancelado` and the bought-gate
  excludes it.
- **Lia** — buyer with 4 orders (`conferido`, `entregue + não-recebi`,
  `reembolsado`, plus a multi-seller cart that split into two compras), a
  delivery address (Rua das Flores 42, Vila Mariana, São Paulo), seller
  ratings on José + Ana, and product reviews on Tomate Orgânico / Mel
  Silvestre / Banana Prata.

## Data summary

What `--reset && npm run seed:marketplace` produces:

- 5 usuário rows (with `usuario_password` + `usuario_nome`)
- 12 `produto_venda` rows, each with one placeholder `imagem`
- 2 endereço rows + their `usuario_endereco` links
- 22 compra rows: 20 single-seller + 2 from the cart. Every reachable
  status is covered (pending / pago / separado / conferido / entregue /
  entregue+não-recebi / reembolsado / cancelado), and the spread is wide
  *per seller* — Maria has 6 distinct statuses, José has 7, Ana has 7 —
  so the new Minhas-vendas status filter chips (`Mercado.vue:294-313`)
  are populated with non-zero counts no matter which seller is logged in.
  `entregue+não-recebi` appears twice (once per buyer) so both José's
  vendas show the Phase-8 dispute tag and both buyers' compras show the
  post-report "Aguardando vendedor" tag.
- 6 product reviews across 5 produtos — Café Especial 5★, Cenoura Brasília
  4★, Mel Silvestre 5★, Banana Prata 2★, and Tomate Orgânico with two
  reviewers (Pedro 5★ + Lia 4★, média 4.5 — the only produto whose average
  isn't trivially equal to its single rating). Two seller replies sit on
  those reviews (José on Café, Maria on Tomate). Each rating is backed by a
  non-cancelado compra so the AvaliacaoService "must have bought" gate
  passes; Pedro's cancelado order for Pimenta Biquinho is intentionally
  excluded to exercise the deny path manually in the UI.
- 4 seller ratings (so Phase 2 aggregates are non-empty)
- 3 chat threads with 6 messages between them (Phase 11b)
- ~25–30 notification rows generated as side-effects of the workflows above
  (`pedido_pago` → seller, `pedido_separado` / `pedido_conferido` /
  `pedido_entregue` → buyer, `pedido_reembolsado` → buyer,
  `pedido_nao_entregue` → seller, `nova_avaliacao` → seller — one per
  product *and* per seller rating, so the 6 + 4 = 10 ratings each emit one,
  `nova_mensagem` → recipient — one per chat message)
- Split: every `pagamento_pix` row records `seller_amount` (= the Pix total)
  and the frozen `splits` JSON (grupo × frete × produtores).

The seed is idempotent: a second run with no flag short-circuits on the first
existing `compra` for the seeded buyers, so re-running won't duplicate orders.

## Caveats

- `scripts/pretest.sh` (run automatically by `npm test`) drops the `public`
  schema and re-applies `criacao_das_tabelas.sql`. Any seed data in `ecde_db`
  is wiped the next time you run `npm test`. Re-run the seed afterwards if
  you want to use the UI again.
- The Docker `database` service hosts the only Postgres instance — both the
  test DB and any dev DB live there. `localhost:5432` (from host) and
  `database:5432` (from inside the `api` container) point at the same place;
  use the right hostname for where the script is running.
