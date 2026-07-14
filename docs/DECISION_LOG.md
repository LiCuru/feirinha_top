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
