# Marketplace seed

Reference for `scripts/seed-marketplace.ts`. Run it to populate the test
database with five users, twelve listings, and orders across every reachable
status, so the full marketplace flow can be exercised in the UI without
clicking through PIX, checkout and seller workflows by hand.

## Run

```bash
cd API
unset DATABASE_URL                                  # if it's pointing somewhere other than .env.test
npm run seed:marketplace                            # idempotent re-run
npx ts-node scripts/seed-marketplace.ts --reset     # wipe seeded users and reseed
npx ts-node scripts/seed-marketplace.ts --env prod  # against .env instead of .env.test
npx ts-node scripts/seed-marketplace.ts --with-efi  # use real EfiPixService (needs EFI_* env vars)
```

EFI PIX is stubbed in-process by default — no real credentials needed. The
PIX `txid` / `qr_code_text` produced by the stubs are recognisable by their
`seedtx…` / `BRPIX<centavos>` prefixes.

## Login

All five users share the password **`Senha123!`**, are created with
`email_validado: true`, and have both `usuario_nome` and `username_slug`
populated so the API surfaces them in seller/buyer listings.

| Role | Email | Nome | Slug |
|---|---|---|---|
| seller | `maria.seller@example.com` | Maria Vendedora | maria-vendedora |
| seller | `jose.seller@example.com`  | José Vendedor   | jose-vendedor   |
| seller | `ana.seller@example.com`   | Ana Vendedora   | ana-vendedora   |
| buyer  | `pedro.buyer@example.com`  | Pedro Comprador | pedro-comprador |
| buyer  | `lia.buyer@example.com`    | Lia Compradora  | lia-compradora  |

## What each user sees on first login

- **Maria** — 4 listings (Tomate Orgânico, Alface Crespa, Cenoura Brasília,
  Manjericão Fresco). Sales to Pedro in `pending` / `pago` / `separado`
  states plus part of Lia's cart order. Unread `pedido_pago` notification on
  the bell + chat threads with Pedro for two orders.
- **José** — 4 listings (Mel Silvestre, Café Especial, Ovos Caipira, Queijo
  Minas). Sales to Lia in `conferido`, to Pedro in `entregue`, and Lia's
  `entregue + não-recebi` dispute (the `pedido_nao_entregue` notification
  fires on the bell). 5★ seller rating from Pedro and a product review on
  Café Especial with his own comment thread.
- **Ana** — 4 listings (Banana Prata, Mandioca Amarela, Goiaba Vermelha,
  Pimenta Biquinho). A `reembolsado` sale to Lia, a `cancelado` order from
  Pedro, and a share of Lia's cart. 3★ seller rating from Lia.
- **Pedro** — buyer with 5 single-seller orders covering every state
  (`pending` → `pago` → `separado` → `entregue` → `cancelado`), a delivery
  address (Av Paulista 1000, Bela Vista, São Paulo), and chat threads with
  Maria + José.
- **Lia** — buyer with 4 orders (`conferido`, `entregue + não-recebi`,
  `reembolsado`, plus a multi-seller cart that split into two compras), a
  delivery address (Rua das Flores 42, Vila Mariana, São Paulo), and seller
  ratings on José + Ana.

## Data summary

What `--reset && npm run seed:marketplace` produces:

- 5 usuário rows (with `usuario_password` + `usuario_nome`)
- 12 `produto_venda` rows, each with one placeholder `imagem`
- 2 endereço rows + their `usuario_endereco` links
- 10 compra rows: 8 single-seller (one per reachable status) + 2 from the cart
- 1 product review with a seller comment (Phase 3)
- 4 seller ratings (so Phase 2 aggregates are non-empty)
- 3 chat threads with 6 messages between them (Phase 11b)
- ~15–20 notification rows generated as side-effects of the workflows above
  (`pedido_pago` → seller, `pedido_separado` / `pedido_conferido` /
  `pedido_entregue` → buyer, `pedido_reembolsado` → buyer,
  `pedido_nao_entregue` → seller, `nova_avaliacao` → seller,
  `nova_mensagem` → recipient)
- Commission split: `MARKETPLACE_COMMISSION_PCT=10` is set for the seed run,
  so every `pagamento_pix` row records non-zero `seller_amount` /
  `platform_amount` / `splits.commission_pct`.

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
