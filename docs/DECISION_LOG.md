# Decision Log — feirinha top

Consolidated key decisions from the planning conversations of **2026-07-08 →
2026-07-13**. Each is stated once, with a one-line rationale and a pointer to the
doc that holds the detail. "Decided" unless marked **[lawyer]** (needs
professional confirmation) or **[superseded]**.

Detail lives in: [MVP_VALIDATION_STRATEGY.md](MVP_VALIDATION_STRATEGY.md) ·
[DELIVERY_ROADMAP.md](DELIVERY_ROADMAP.md) ·
[SESSION_NOTES_2026-07-08_MVP_AND_PWA.md](SESSION_NOTES_2026-07-08_MVP_AND_PWA.md) ·
[FIRST_MEETING_DEMO_PLAN.md](FIRST_MEETING_DEMO_PLAN.md) ·
[DEMO_SHOT_LIST.md](DEMO_SHOT_LIST.md) · [CONCLUSIONS.md](CONCLUSIONS.md) ·
[ON_THE_FEAR.md](ON_THE_FEAR.md)

---

## Product & scope

- **D1 — Groups stay in the MVP.** They are the product (the go-to-market is a
  farmers' group), not scope creep. → MVP_VALIDATION_STRATEGY §1
- **D2 — The product is mainly GROCERIES (perishables), not just seeds.** Real
  domain is *order during the week → harvest Friday → Saturday handoff*; feedback
  cycle is weekly, not seasonal. The crioula-only gate was already reversed. →
  SESSION_NOTES §20
- **D3 — The security dashboard is legitimate ops tooling**, not scope creep.
  Question is sequencing (acting features before conveniences), not existence. →
  MVP_VALIDATION_STRATEGY §1
- **D4 — Validation cohort: 1 artisan (single-user) + a group of 12 farmers
  (group), staged** — leadership (2–3) first, then all 12 via one in-person
  onboarding. → MVP_VALIDATION_STRATEGY §2

## Timeline

- **D5 — Two-gate launch:** M1 leadership pilot **~Jul 2027**; M2 full group +
  group-run delivery **~Nov 2027**. → DELIVERY_ROADMAP §3
- **D6 — The end-of-Aug-2026 vacation is a mapping/LGPD sprint, not a build
  sprint** — the highest-leverage two weeks (one journey map, three lenses:
  UX/LGPD/security). → DELIVERY_ROADMAP §9
- **D7 — Field work (feira visits) starts in 2026** and never stops — the slowest,
  least-compressible dependency. First presentation waits for a deployed staging
  instance. → SESSION_NOTES §16, §19
- **D8 — The date that matters is first real contact (~mid-2027), not the "finish."
  ~2 years for this scope is reasonable; the risk is drift, not length.** →
  DELIVERY_ROADMAP §11

## Delivery & legal

- **D9 — Delivery structure = LIGHT (main direction): the group delivers its own
  goods through its own members; the platform is software.** The "Path 1 / owned
  operator delivery" posture is **deferred as a scale option.** → DELIVERY_ROADMAP
  §0, §5, §10
- **D10 — The platform never prices, holds, or splits delivery money.** The group
  is the cashier; the buyer pays the group; money never touches the platform's
  account. → DELIVERY_ROADMAP §0
- **D11 — Charging for delivery is fine in any structure; the only question is
  *who holds the money.*** Light = money flows buyer↔group; Path 1 = through the
  platform (= operator). → CONCLUSIONS
- **D12 — Transparency is never the risky direction — display more, not less.
  Displaying a figure ≠ being the operator; pricing/holding/splitting money =
  being the operator.** → SESSION_NOTES / CONCLUSIONS
- **D13 — Honesty rule: a structure is legitimate only if it is *true*, not a
  trick.** Don't dodge responsibility; don't over-carry it. Own what is true, at
  its real weight. → DELIVERY_ROADMAP §0
- **D14 — Any delivery cooperative must be genuinely independent** (never a
  platform-controlled *coopergato*, Lei 12.690/2012). For the pilot, the
  group-member structure is lighter than standing up a courier co-op. **[lawyer]**
  → DELIVERY_ROADMAP §5b-context, §10
- **D15 — The data-controller duty stays with the platform regardless** — because
  it collected the buyers' addresses. Discharged by a data-handling agreement with
  the group + minimization (share only the delivery address, only for that
  delivery, expiring). → DELIVERY_ROADMAP §0, §6
- **D16 — Platform as conduit:** when the group inputs figures (delivery price,
  worker pay), the group owns their truthfulness — Marco Civil user-generated-
  content principle. Strengthen via attribution + accuracy in the agreement +
  good-faith relaying. **[lawyer]** for the consumer-context edge. →
  DELIVERY_ROADMAP §5b
- **D17 — Lawyer consult BEFORE the payment/delivery build (~Q4 2026)**, reframed
  to "confirm the software-provider posture." Accountant downstream (fiscal follows
  legal structure). No CNPJ-for-delivery in the light structure. **[lawyer]** →
  DELIVERY_ROADMAP §7, §7b

## Security

- **D18 — Security is delivered *with* the product: four layers** (CI automation +
  gitleaks over history; per-feature attack; threat-model passes; two pentests). →
  DELIVERY_ROADMAP §4
- **D19 — The ethical-hacking course + a vulnerability assessment are a *launch*
  gate (before any farmer data), NOT a *meeting* gate.** "Course and vulnerability
  assessment before *data*, not before *dialogue*." → SESSION_NOTES §17, §18
- **D33 — Security controls must not manufacture support tickets in the roça
  (2026-08-16).** Two checks made before the pilot, both fixed: (a) the
  session's device binding now compares browser family + OS family + device
  class + physical screen (orientation-free) + colour depth — NOT the full UA
  (Chrome/Samsung auto-update monthly → every phone was logged out) nor raw
  `screen.width×height` (rotating an Android phone changed it). A token
  replayed from another OS/browser class still fails; the exact fingerprint
  keeps keying device rows, blacklists and throttling. (b) The per-IP login
  limiter counts **failures only**: many farmers share one public IP (carrier
  CGNAT, the association's router), so 10 successful logins in an onboarding
  evening used to lock the 11th person out. Brute force stays covered by the
  per-account lockout + captcha. Verified topology: Cloudflare (orange cloud)
  → DO LB → ingress-nginx → pod, so the API's socket peer is a private IP
  (spoofing detector quiet, log-only anyway) and `getClientIP` takes
  `CF-Connecting-IP`. If the origin is ever exposed *without* Cloudflare, that
  header can be forged for rate-limit evasion — keep the orange cloud on.

## UX, product method & tech

- **D20 — UX-driven development for the year; design around the *week*, not a
  catalog** ("what can I get this Saturday, and by when do I order?"). Persona
  walkthroughs prepare, real users decide. → SESSION_NOTES §15, §20
- **D21 — PWA, not a native app.** Manifest shipped; distribution via a WhatsApp
  link; home-screen pinning at onboarding; **no service worker except the driver's
  delivery-confirmation**; notifications via WhatsApp. → SESSION_NOTES §8, §9, §13
- **D22 — First meeting = discovery, not a pitch.** Show a small working slice
  (photo → list → buy → group) via a **recorded video** (less expectation than a
  live app); don't lead with security features; hand over the phone and watch. →
  FIRST_MEETING_DEMO_PLAN, DEMO_SHOT_LIST
- **D23 — 0% platform revenue during the pilot;** monetization is a separate
  question (MONETIZACAO.md), not a delivery question. → DELIVERY_ROADMAP §7b

## Working principles (decided stances)

- **D24 — Users first, then the years.** Meet reality early; don't perfect guesses.
- **D25 — The perfectionist gate keeps changing costume** (polish → the extra year
  → the course → staging → the PC at the feira → "features must be ready"). Name
  it; don't obey it. → CONCLUSIONS
- **D26 — It's not too much for one person to *build*; it's too much to *operate*
  alone.** The group / cooperative shares the operational load — the solidarity
  ethos *is* the load-sharing answer. → DELIVERY_ROADMAP, CONCLUSIONS

## Fiscal (added 2026-08-15)

- **D30 — NF generation/SEFAZ integration: not before 2028.** The platform never
  issues NF for products (that would make it the merchant of record). Each seller
  issues their own; the platform only records it (attach PDF/XML or chave de
  acesso, conferir-photo pattern) and gates Correios/interstate shipping on a
  per-seller fiscal-capability flag (coop CNPJ / produtor rural com IE / MEI /
  informal). Platform's own NFS-e for subscriptions lands with formalization.
  Revisit generation only if a design partner demonstrates attach-and-gate isn't
  enough. **[contador]** — tax-reform platform-liability rules (LC 214/2025)
  span the launch window. → [NOTA_FISCAL.md](NOTA_FISCAL.md)
- **D38 — Cadastro fiscal por documento; gate da nota por obrigação (não por
  canal); CNPJ obrigatório para compra em nome do grupo; arrependimento
  desligado em compra empresarial** (2026-08-22, sprint
  `sprint/fiscal-e-compra-por-grupo`). (1) Vendedor (pessoa ou grupo) declara
  CNPJ / MEI / inscrição estadual — o perfil fiscal é **derivado** do
  documento (`nao_contribuinte` | `mei_dispensado_pf` | `produtor_rural_ie` |
  `obrigado_sempre`), nunca escolhido, e cada mudança fica em histórico
  append-only. (2) A nota é exigida no pedido quando a **obrigação** existe
  (perfil do vendedor × CPF/CNPJ do comprador × Correios), não porque o canal
  é Correios; `marcar entregue/postado` trava sem a chave válida (DV, UF,
  emitente, modelo 55/65, mês) ou o arquivo. (3) Um grupo só compra em nome
  próprio com **CNPJ** cadastrado, no endereço do grupo, por quem tem
  `compras / gerenciar`, nunca de si mesmo nem de vendedor informal; a
  compra do grupo só aparece **sob a lente** (nunca união com Minhas
  compras). (4) Compra em nome de grupo (CNPJ) **não tem arrependimento**
  (CDC art. 49 é para consumidor); devolução por vício continua. Flags:
  `FISCAL_EXIGIR_CADASTRO`, `FISCAL_GRACE_ATE`,
  `FISCAL_PRODUTOR_IE_DISPENSA_PF`. **[contador]** dispensa do produtor com IE
  para PF no PR; layout do emitente na NFP-e. **[advogado]** cláusula de
  compra empresarial; texto do modal (mandato?). →
  [PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md](PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md),
  [SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md](SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md)

## Delivery — owner as entregador (added 2026-08-15)

- **D31 — The owner may deliver on Saturdays as ONE entregador under the group's
  light structure — provisional, bootstrap + learning, not a pillar.** Origin: a
  Saturday drive to the feira (group absent — BR closed) that *felt* light; the
  feeling came from a day with zero boxes, so it must be tested with real volume
  before it counts. Rules:
  - **Same rules as any entregador.** Same `entregar` grant, same `local`-frete
    repasse, same visibility. No default, no featured placement, no nudge from
    retirada or from the group's own entregadores toward "the owner delivers."
    Same spirit as "ceiling by reputation, never purchasable."
  - **Does not reopen Path 1 (D9) or touch D10.** The owner acts as a person the
    group uses, not as the platform. Delivery money follows the group's channel
    (buyer↔group→repasse); it is never platform revenue and never a reason to
    price/hold/split.
  - **Bootstrap, not dependency.** If the pilot's finances *need* this income,
    the subscription price is wrong — fix the price, don't paper over it with
    labor. Ceiling is linear in Saturdays; SaaS is not.
  - **Cold-start use:** a fixed Saturday route in a fixed radius is a legitimate
    way to manufacture buyer density for the local ring (IDR analysis §1.2).
  - **Test first, in 2026 (D7):** 3–4 real Saturdays delivering for the group,
    off-app, before committing. Yields route/time/spoilage data nobody else has.
  - **Review after ~6 months of pilot data:** stays / handed to a group member /
    dropped.
  - **[contador] [lawyer]** — commercial goods transport is a second business:
    CNAE/tax scope of the SaaS CNPJ, commercial vehicle insurance, and CDC
    responsibility for perishables that arrive spoiled (the entregador eats it).
    Fold into the Q4-2026 consult (D17) and formalization.

## Focus — one build-target customer (added 2026-08-16)

- **D32 — One build-target customer: the informal farmers' group that already
  sells online. Everyone else is listen-only.** One person is building this and
  the backlog outruns the hours; a second build target doubles the surface for
  the same head. Why that group: it is the closest match to what exists — informal
  (no CNPJ), perishables, direct sales already happening, group-run delivery
  (D9/D10), split on trust (quinhão), a de-facto coordinator that the grupo
  permission machinery was built for. Demand there is proven; their improvised
  operation is the requirements document (ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE).
  Rules:
  - **Build only what that group needs.** Anything they don't need goes here with
    a year attached, not to the backlog (ON_TOO_MUCH tripwires, applied harder).
  - **The artisan (D4 single-user half) rides along** — the personal lens already
    works and they push no scope. Not a second build target.
  - **Cooperativas (IDR channel, incl. the dairy coop being introduced) = listen-
    only until 2028.** Attend the meetings — IDR is lending legitimacy and
    listening is cheap — but walk in as a listener, not a builder. Specifically
    deferred until after the dairy meeting: *group as sole seller* (no per-farmer
    attribution; `usuario_vendedor_id`-null listings). Today the grupo lens
    already makes the group payee + approver with the farmer as seller of record
    and a storefront credit line; dairy's shared processing would push that to
    "no farmer at all", and only their repasse rules (IDR roteiro Q15/Q17) can
    say whether that is real. Not built speculatively.
  - **Sequence unchanged:** finish grupo access control as designed → D6
    mapping/LGPD sprint → whatever the group's meeting said.
  - **Reopens if** the group's meeting shows the pain isn't coordination (they're
    fine on WhatsApp). Then the choice is re-made, not widened.

## Hosting & sustainability (added 2026-08-17)

- **D34 — Pilot hosting shape decided, execution deferred: small VPS
  (candidate: Vultr São Paulo — ~10–30 ms to Paraná vs ~120–150 ms from DO's US
  regions; data in Brazil) + compose (api, frontend, Caddy) + managed Postgres
  (PITR) in the same region + Cloudflare R2 (media — already moved off DO
  Spaces — + weekly off-provider dumps) + Cloudflare in front. k8s stays in the repo as the
  scale shape; switch back on a trigger (3+ groups, zero-downtime need, or the
  box costs sleep), not on principle.** Why: "pay itself" at pilot scale means
  covering costs, so the cost floor (~US$27/mo) matters more than price; the DB
  is the only irreplaceable state, so pay for its backups and simplify the rest;
  one person part-time can reason about a compose file at 22h, not a cluster.
  Migration either way = same ghcr images + pg_dump/restore + DNS flip; a
  later DB move (bigger node / dedicated / other provider) is the cheapest
  migration in the stack (one DATABASE_URL, vanilla Postgres, small data). Not
  built now — too much else first. → PLANO_DEPLOY_VPS.md
- **Money, honestly (same conversation):** at pilot scale the project cannot pay
  hours, only costs; the floor is set by the fiscal shape, not hosting — a SaaS
  can't be MEI, it's an ME (Simples) with a contador — online accounting
  quoted at R$174,93/mo (Conta Dev, annual) — so the floor is ≈ R$330/mo
  (hosting ≈ R$150 + contador ≈ R$175) plus Simples on revenue, and break-even
  ≈ 3–4 groups + artisans; paying a person needs
  many groups (relational work doesn't scale), the coop channel (2028) or grants
  (editais — realistic bridge; strongest shape is the association/coop as
  applicant with the tool in the budget; ask IDR which calls they use). Grant
  mapping = one item on the D6 sprint, not a project. → MONETIZACAO.md
- **D35 — The announced price: group plans by SIZE — até 10 membros
  R$120/mês, até 25 R$200/mês, acima R$300/mês (annual = 10× monthly as a
  convenience option) — plus R$25/mês per individual seller; no free tier;
  monthly cadence; free during the pilot; price posted from day one; values
  provisional until pilot data, structure firm.** Arithmetic: fixed floor ≈ R$375/mês
  (hosting ~150, contador 175, domain/R2/monitor ~10, CNPJ opening ~R$600–1.200
  amortised over 24 months ~40) + Simples on revenue (Anexo III ≈ 6% with
  fator R, else Anexo V ≈ 15,5% — D17 decides) → break-even ≈ R$400/mês gross
  without pró-labore, ≈ R$585 with a minimum pró-labore (INSS 11%). At that
  price break-even is **3–4 groups + a few artisans** (or ~12–15 artisans);
  with only the pilot group + one artisan it would take R$350/grupo (≈ R$29
  per farmer/month, one banca-day — the ceiling of "sempre menos que uma
  diária"), so break-even is a seller-count problem, not a pricing problem.
  Group plan, not per-farmer billing (the group is the cashier, D9/D10; one
  Pix, one conversation). Size bands because size is what measures the value
  the group takes from the tool, is known to the group, and doesn't move with
  the harvest; a member = anyone with an active grant. Versus marketplaces
  (12–17% of sales for traffic + payments + logistics) this is small-business
  SaaS pricing (R$30–200/month band) for a coordination tool that never
  touches money — deliberately below, structurally not flat. **No promise
  tied to sales volume**: the earlier per-band ladder ("never more
  than 10% of what you sell") and a "10% cap settled yearly" were both
  rejected — they move harvest risk onto fixed costs, rely on a number the
  platform only partly sees (manual Pix, off-app sales), and become an annual
  negotiation. The only promise about change is procedural: **3 months'
  notice**. Size bands are the only tiering, never volume. `VendedorOnboarding.vue` (`PRECO_PLANOS`) shows
  this. Ceiling by reputation, never purchasable, stays. Revisit only with
  pilot data on willingness to pay (risk #2 in ON_THE_ODDS). → MONETIZACAO.md

## Trust & disputes — reembolso por fora (added 2026-08-21)

- **D36 — Off-platform refunds get a contestation door, a timer and a cheap
  signal — not an adjudication system.** The platform never holds the money
  (manual Pix is permanent, D-monetização), so it cannot verify a seller's
  refund receipt or a buyer's "it never arrived". It can make lying costly,
  visible and **symmetric**, then hand genuine standoffs to the people and
  institutions that can resolve them. Mechanisms (lean set, all built):
  (1) buyer **"Não recebi o reembolso"** — a flag over `reembolsado`, not a new
  status (mirror of `nao_entregue` over `entregue`): stock, repasse and
  finanças don't move; seller/group is notified; a re-sent comprovante opens
  a new round; confirming closes it. (2) **Silence never hurts the seller**:
  un-contested, un-confirmed refunds auto-close after
  `MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS` (7); only an active contestation
  holds the cycle open. (3) Optional **Pix E2E id** on the comprovante —
  format-checked, rejected if reused across any order or original payment;
  the buyer checks it in their bank app, the server proves nothing. (4)
  **Visibility only**: contested badge on the Vendas card (so the group lens
  sees it for free), `contestar_reembolso`/`encerrar_reembolso` events in the
  histórico, and a read-only "Reembolsos contestados" tab in the security
  dashboard showing per-side counts over the period — the pattern is the
  signal, not the single case. Rejected: a `reembolso_contestado` status,
  operator arbitration, auto-blocking, buyer extrato upload, receipt OCR (the
  structural fix is Efí split, already modelled). Reputation isn't built yet;
  the events are its future source. ToS line ("platform doesn't hold the
  money; disputes go to the bank's Pix MED and consumidor.gov.br") → 2027
  ToS/LGPD list. → REEMBOLSO_CONTESTACAO.md
- **D37 — The buyer's Pix comprovante gets a symmetric "não confere" door;
  the extrato stays the only truth.** In manual mode the seller today can
  only confirm or cancel a pending order — there is no way to say "this
  receipt is not in my extrato", so a doctored/wrong screenshot either stalls
  the order forever (while `baixa_lembrete` nags the seller as if they had
  merely forgotten) or ends in a reasonless cancel that an honest mis-uploader
  reads as ghosting. Decided: mirror the repasse precedent
  (`GrupoRepasseComprovante.rejeitado_em/rejeitado_por/motivo`,
  `GrupoRepasseService.rejeitarComprovante`) on `pagamento_pix_comprovante`.
  (1) Seller marks the **specific** comprovante as `nao_confere` with a canned
  motivo (valor diferente / favorecido errado / não está no extrato /
  ilegível); order stays `pending`, buyer is notified and re-sends
  (append-only — the rejected one stays on record). (2) The reminder sweep
  goes quiet for that order until a comprovante **newer than the last
  rejection** arrives — doing the right thing must not be punished. (3)
  **Hostage stock closes**: a pending order whose latest comprovante is
  rejected and gets no new one in `MARKETPLACE_COMPROVANTE_RECUSADO_HORAS`
  (48) is auto-cancelled with a reason, releasing reserved units; `cancelar`
  gains a `motivo` so the buyer's notification is never bare. (4) Optional
  **E2E id** on the buyer's comprovante — same VARCHAR(32)+index as the
  refund leg (D36), checked only for format and reuse; it turns "it's not in
  my extrato" into a concrete lookup. (5) **Record, don't adjudicate**: the
  rejection rows become a per-buyer counter in the security dashboard
  ("comprovantes recusados por comprador / por vendedor", read-only) — a
  buyer rejected across several sellers is the classic fake-receipt con, and
  surfacing the pattern is the only enforcement that scales. Rejected: OCR /
  bank-statement upload / operator arbitration / auto-block (structural fix =
  Efí split). Copy rule everywhere: the comprovante is a **claim**, the
  extrato is the **proof**; no extrato, no shipment. ToS items →
  TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md. **Built same day** (all five
  mechanisms + dashboard tab + tests). → COMPROVANTE_PIX_RECUSA.md

## Code shipped during these sessions

- **D27 — PWA manifest + icons** added (`frontend/public/manifest.webmanifest`,
  `/icons/`, `index.html`).
- **D28 — Fixed the disappearing bottom-menu bug** — app-shell height now tracks
  `window.visualViewport` instead of `100dvh` (`App.vue`).
- **D29 — MinhasPlantas card work** — planta & produto-artesanal cards match
  Mercado styling; title at the top; espécie avatar linking to EspecieProfile;
  edit pencil / author-tag placement; matching bottom spacing; **recover deleted
  processamentos on produto cards** (mirrors plantas).

## Superseded along the way (kept for context)

- **[superseded]** 2026 launch → **2027** (pace + scope).
- **[superseded]** Path 1 / owned operator delivery → **light structure** (D9).
- **[superseded]** Planting-season launch anchor → **readiness anchor** (groceries
  sell year-round, so the seasonal-urgency argument was seed logic).
- **[superseded]** crioula-seeds-only marketplace → **all listings** (groceries are
  the main product).
