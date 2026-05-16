# ZARC and the Financial System — Is It Actually Required?

A report on whether ZARC compliance is genuinely demanded by financial
institutions for lending and crop-insurance ("planting security") programs.
Verified against current (2025–2026) Brazilian regulation.

> Companion to `ZARC_PLANTING_RISK.md` (the feature) — this document explains
> *why the feature matters*.

---

## Bottom line

**Yes — ZARC compliance is genuinely mandatory, not advisory**, and as of the
2025/2026 *Plano Safra* its reach was significantly **expanded**. It is demanded
through three distinct official channels: rural credit rules, the Proagro
crop-guarantee program, and the subsidized rural-insurance program. Planting
outside the ZARC window can cost a producer their financing, their guarantee
coverage, and their insurance subsidy.

---

## 1. Rural credit (*crédito rural*) — Banco Central's rulebook

Rural credit in Brazil is governed by the **Manual de Crédito Rural (MCR)**,
maintained by the **Banco Central do Brasil** under resolutions of the Conselho
Monetário Nacional (CMN).

The MCR states that enrollment of **custeio agrícola** (crop working-capital
financing) is **restricted to undertakings conducted under the ZARC conditions**
published by MAPA for the município where the crop is grown. In plain terms: the
bank may only release official crop-financing if the planting falls inside the
ZARC window for that town, crop, soil and cycle.

**The 2025 expansion is the headline change.** Until 2024 this requirement
applied narrowly — only to operations **up to R$ 200 thousand** contracted by
**Pronaf family farmers** with mandatory Proagro enrollment. From the
**2025/2026 Plano Safra**, the ZARC requirement extends to:

- financings **above R$ 200 thousand**, and
- contracts **where Proagro is not even required**.

So ZARC went from a family-farming-only rule to a **broad condition across the
rural credit system**. Industry analysts (e.g. FGV Agro) framed this as making
ZARC "a rule in rural credit."

---

## 2. Proagro and Proagro Mais — the official crop guarantee

**Proagro** (Programa de Garantia da Atividade Agropecuária) exempts a producer
from financial obligations on credit when a harvest is lost to climate events.
**Proagro Mais** is its family-farming version, tied to **Pronaf**.

ZARC observance is an **explicit mandatory requirement for enrollment in
Proagro** — written into the MCR. A producer who plants outside the ZARC window
is **not eligible** for Proagro coverage, which in turn breaks the protection on
their financed crop.

This is the channel most relevant to **smallholders / family farming**: for
them, ZARC isn't abstract guidance — it's the gate to the guarantee that makes
financed planting survivable in a bad-weather year.

---

## 3. Subsidized rural insurance — the PSR

The **PSR** (*Programa de Subvenção ao Prêmio do Seguro Rural*, created by
Lei 10.823/2003, managed by MAPA's Comitê Gestor Interministerial do Seguro
Rural — CGSR) pays part of a producer's crop-insurance premium.

The PSR subsidy is **tied to ZARC** — to receive the federal premium subsidy on
a crop-insurance policy, the producer must have followed the ZARC zoning.

A newer refinement, **ZARC Níveis de Manejo (ZarcNM)**, grades the planting by
management level. Under CGSR **Resolução nº 111**, producers whose areas are
classified at **management levels 3 and 4 can access up to 50% premium
subsidy** — the program's highest tier. ZarcNM is currently restricted to the
PSR and is being expanded (e.g. to soja and milho safrinha across more states).

So ZARC affects insurance twice: it **gates eligibility** for the subsidy, and
**ZarcNM grades how large the subsidy is**.

> Private insurers also lean on ZARC in underwriting — staying within the window
> is commonly a condition for coverage even outside the subsidized program — but
> the firmest, codified requirement is the PSR subsidy link above.

---

## 4. What happens if a producer plants outside the window

- **Credit:** the bank may refuse to release official custeio financing, or the
  operation falls out of compliance.
- **Proagro:** the crop is **not covered** — a weather loss is not forgiven.
- **PSR:** the producer **loses the premium subsidy**; insurance becomes far
  more expensive or is declined.

In short, planting outside ZARC strips away the entire public risk-management
safety net at once.

---

## 5. The one exception

The requirement is waived **only when no ZARC zoning exists** for that município
or that crop. Where ZARC is published (it now covers 60+ production systems and
5,000+ municípios), there is no opt-out.

---

## 6. What this means for the feirinha_da_esquina ZARC feature

This validates the feature's premise concretely:

- The **`assess` / `avaliar`** function (the `in_window` verdict) mirrors exactly
  the compliance check a bank, Proagro, or insurer applies. A grower can use it
  to **plan a planting that keeps credit and insurance intact**.
- The **"O que plantar"** view helps a grower choose a crop/date that is *inside*
  the window from the start — i.e. pick a financeable, insurable plan.
- For the **family-farming / Proagro Mais** audience, this is the sharpest value:
  ZARC is their gate to credit guarantee, so an app that flags compliance the
  moment a planting is recorded addresses a real financial exposure.

**One honest caveat to keep in the product's framing:** the app's ZARC check is
*informational planning support*. It is **not an official ZARC consultation of
record** — banks, Proagro and insurers verify against the official ZARC/SISZARC
data themselves at contracting time. The app should help a grower *stay compliant
and plan well*, not claim to *certify* compliance. Keeping the data fresh
(re-running the open-data importer each safra) is what keeps the app's verdict
aligned with what the bank will see.

---

## Sources

- [ZARC virou regra no crédito rural — plantar fora da janela pode custar o financiamento (Tempo.com)](https://www.tempo.com/noticias/plantas/zarc-virou-regra-no-credito-rural-plantar-fora-da-janela-pode-custar-o-financiamento.html)
- [Plano Safra 2025/2026 exige ZARC para concessão de crédito (Compre Rural)](https://www.comprerural.com/plano-safra-2025-2026-exige-zarc-para-concessao-de-credito/)
- [Manual de Crédito Rural — Banco Central do Brasil](https://www3.bcb.gov.br/mcr/manual/09021771806f4863.htm)
- [Nova regra que amplia uso do Zarc trará crédito facilitado, diz FGV Agro (Canal Rural)](https://www.canalrural.com.br/agricultura/nova-regra-que-amplia-uso-do-zarc-trara-credito-facilitado-aos-produtores-diz-fgv-agro)
- [Mapa amplia Zarc Níveis de Manejo e eleva subvenção do seguro rural para até 50% (gov.br / MAPA)](https://www.gov.br/agricultura/pt-br/assuntos/noticias/mapa-amplia-zarc-niveis-de-manejo-e-eleva-subvencao-do-seguro-rural-para-ate-50)
- [Plano Safra 2025/2026 — R$ 516,2 bilhões (gov.br / MAPA)](https://www.gov.br/agricultura/pt-br/assuntos/noticias/governo-federal-lanca-plano-safra-2025-2026-com-r-516-2-bilhoes-para-impulsionar-o-agro-brasileiro)
- [Mapa atualiza cartilha de programas de apoio ao Seguro Rural (Agência Gov)](https://agenciagov.ebc.com.br/noticias/202308/mapa-atualiza-cartilha-de-programas-de-apoio-ao-seguro-rural)

---

*Report compiled 2026-05-16. Regulation changes yearly with each Plano Safra —
re-verify against the current MCR and CGSR resolutions before relying on
specifics.*
