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
