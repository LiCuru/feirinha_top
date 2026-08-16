# Nota Fiscal — who issues, what the platform does, what it never does

*Written 2026-08-15, ahead of the design-partner meetings. Decision recorded as
D30 in [DECISION_LOG.md](DECISION_LOG.md). Everything here is a map for the
conversation with a contador, not final tax advice — Brazilian tax law is in the
middle of the reform transition (LC 214/2025), which spans exactly the launch
window.* **[contador]**

---

## The short version

The platform does **not** issue NF for products — and "each seller issues their
own" is not just possible, it's the legally correct marketplace architecture.
The trap hides in "each": some sellers *can't* issue one, and that fact should
gate what they can do on the platform, not become a feature the platform builds.

## What the platform itself owes

Two things people conflate:

- **NF for the goods: no — actively avoid it.** The platform is an
  intermediary, not the seller. Issuing NF for products would make the platform
  the merchant of record (a consignment/reseller model), dragging in ICMS on
  goods, product liability, and a different tax life. Marketplaces (Mercado
  Livre, Shopee) don't issue NF for sellers' products; sellers do. This is the
  fiscal twin of D10 ("the platform never prices, holds, or splits delivery
  money") — same posture, different tax.
- **NFS-e for the platform's own revenue: yes, eventually.** Once the CNPJ
  exists and subscriptions are charged, the platform issues NFS-e to sellers
  for the subscription fee. During the free pilot there is no revenue, so
  nothing to issue. Slots into the existing formalization workstream.

**Tax-reform flag for the contador:** LC 214/2025 (IBS/CBS) creates new
responsibilities for digital platforms — in some situations a platform that
intermediates payment can be held liable for tax when the seller is irregular
or unregistered. Transition ramps through the launch window (test phase 2026,
CBS ~2027). This is the strongest argument for knowing, per seller, whether
they can issue NF.

## Who can issue what

| Seller type | Can issue? | How |
|---|---|---|
| **Cooperativa** | Yes, already do | NF-e normal — their routine (the IDR doc flags NF as their hard requirement) |
| **Produtor rural** com Inscrição Estadual | Yes | Nota Fiscal de Produtor — no Paraná, NFP-e eletrônica, emitida grátis pelo sistema estadual. Tirar a IE é burocrático mas gratuito e normal para quem tem DAP/CAF |
| **MEI** (artesãos, processados) | Yes | Nem é obrigatório para venda a pessoa física; obrigatório vendendo para CNPJ |
| **Pessoa física informal** | **No** | The real gap — nothing to wire, because there's nothing they can issue |

The consequence splits cleanly along the two rings:

- **Local ring** (perecíveis, entrega em mãos, retirada): informal sales inside
  a community are how feiras have always worked; low fiscal exposure, no
  document travels with the goods.
- **National ring** (Correios): a package crossing state lines **without a
  fiscal document can be seized at a barreira fiscal**. Interstate shipping
  should only be available to sellers who can issue — conveniently, the coops,
  MEIs, and IE-holders who dominate the shelf-stable categories anyway.

## How to wire it — and how not to

**Don't build NF *generation*.** SEFAZ integration, digital certificates,
per-state rules, reform migration — the swamp
[ON_TOO_MUCH.md](ON_TOO_MUCH.md) warned about, and unnecessary: coops have
their own systems; produtores rurais and MEIs get free government issuers.
Per D30: **not before 2028**, and only if a design partner demonstrates the
lean version below isn't enough.

**Do build the lean version** — it reuses existing patterns (the crioula
opt-in flag; the conferir photo):

1. **Per-seller fiscal-capability flag** — coop CNPJ / produtor rural com IE /
   MEI / informal. Self-declared, like crioula compliance.
2. **Attach an NF to an order** — upload PDF/XML or record the chave de
   acesso, same shape as the conferir photo. The platform records that a nota
   exists; it never creates one.
3. **Gate Correios/interstate shipping on the flag.** Informal sellers keep
   the full local ring; the national ring requires fiscal capability. Honest,
   protects sellers from seizure, and protects the platform under the
   platform-liability rules.

Roughly a week of work total — and steps 1–3 double as the answer when a coop
or the IDR asks "e a nota fiscal?": *"cada vendedor emite a sua, a plataforma
registra e só libera envio interestadual para quem emite."*

## Open questions the meetings will answer

Both roteiros already probe this before anything gets built:

- [ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE.md](ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE.md)
  Q4 — how delivery works today (reveals whether anything fiscal happens at all
  in the informal flow);
- [IDR_COOPERATIVAS_ANALISE_E_ROTEIRO.md](IDR_COOPERATIVAS_ANALISE_E_ROTEIRO.md)
  Q15 — "a cooperativa emite nota para cada venda? quem emite, por qual
  sistema?" (reveals whether attach-and-gate fits their real workflow).

## Checklist

- [ ] Contador consult inside the formalization workstream: confirm the
      intermediary posture, NFS-e obligations, and LC 214/2025 platform
      liability **[contador]**
- [ ] Build the fiscal-capability flag + NF attach + shipping gate (lean
      version, pre-pilot)
- [ ] Revisit D30 only on design-partner evidence, never on meeting enthusiasm
