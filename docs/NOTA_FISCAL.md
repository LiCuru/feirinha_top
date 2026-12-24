# Nota Fiscal — who issues, what the platform does, what it never does

> Revisado em 2026-12-20 (D161): **não se vende mais só com CPF.** O cadastro fiscal perdeu a opção "Nenhum — só CPF"; para pedir a venda, anunciar, receber Pix ou ligar o despacho é preciso MEI, CNPJ ou Inscrição Estadual. O perfil `nao_contribuinte` continua existindo no banco como o valor de quem ainda não respondeu, e os cadastros antigos gravados assim passam a contar como não respondidos. O que este documento diz sobre o vendedor informal vale como registro histórico.

> Revisado em 2026-12-20 (D158): **todo despacho sai com nota fiscal.** A etiqueta do Melhor Envio só é gerada com a chave da nota (44 dígitos) anexada ao pedido, qualquer que seja o perfil fiscal de quem vende; como sem etiqueta não há despacho (D156), o pacote nunca sai com declaração de conteúdo. Quem vende só com CPF continua podendo ligar o despacho (D112), mas na prática não consegue despachar: a chave anexada precisa ter como emitente o documento cadastrado na venda. Entrega em mãos e retirada seguem como antes (aviso sem trava, D51). O que este documento diz abaixo sobre declaração de conteúdo vale como registro histórico.

> Revisado em 2026-11-29 (D112): o despacho (Correios ou transportadora) **não é mais recusado** a quem vende só com CPF (`nao_contribuinte`). Basta o cadastro fiscal respondido; a tela avisa que o pacote vai com declaração de conteúdo e que a responsabilidade por poder usá-la é de quem vende. Onde este documento diz "informal não usa Correios" ou "gate Correios on the flag", vale o registro histórico: a regra foi revista por decisão da operadora. O risco que motivava a trava (pacote retido, responsabilidade solidária da plataforma) continua descrito abaixo e não foi resolvido, só assumido.

> Revisado em 2026-09-26 (D51): a nota **não trava mais** entregue/postado — o pedido mostra o aviso "a lei exige nota fiscal nesta venda", a baixa segue e o servidor registra o evento `entregue_sem_nota` (evidência de que avisou). Postura de intermediária: informa, não fiscaliza. Revisado em 2026-09-11: a "versão enxuta" (cadastro fiscal por documento, nota anexada ao pedido, gate dos Correios, "quero nota", CSV) está CONSTRUÍDA desde 2026-08-22 — a linha do tempo e o "how to wire it" abaixo descreviam o plano; o gate fica atrás de `FISCAL_EXIGIR_CADASTRO` (default ligado) e `FISCAL_GRACE_ATE`.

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

**Built 2026-08-22** (see the checklist at the end): `FiscalService` derives one of
four profiles from the documents (`nao_contribuinte` · `mei_dispensado_pf` ·
`produtor_ie` · `obrigado_sempre`), the order stores a snapshot of the expected
issuer, the seller attaches the 44-digit chave and/or the file
(`POST /auth/compras/:id/nota-fiscal`), the buyer can request one
(`/solicitar-nota`), `marcarEntregue` refuses "entregue"/"postado" when a nota is
owed and missing, Correios opt-in is refused to informal sellers, and the operator
exports `GET /auth/admin/fiscal/operacoes.csv`. Steps 1–3 double as the answer when a coop
or the IDR asks "e a nota fiscal?": *"cada vendedor emite a sua, a plataforma
registra e só libera envio interestadual para quem emite."*

## Em português simples: o que o site precisa fazer sobre impostos, e por quê

*Adicionado 2026-08-21, depois da análise em
`RESPONSABILIDADE_LEGAL_PLATAFORMA.md` §5. Versão para eu entender; a de lá é
para o contador.*

O assunto confunde porque são **três impostos diferentes, de três pessoas
diferentes**, e costumam ser falados misturados.

| Quem | Sobre o quê | Quem emite nota | O site faz o quê |
|---|---|---|---|
| **Eu (a plataforma)** | A **assinatura** que o grupo/artesão me paga | Eu (NFS-e) | Nada no site — é contador + CNPJ |
| **O vendedor** | O **produto** que ele vendeu | O vendedor (NF-e / nota de produtor) — **se** for obrigado | Registrar e, quando ele é obrigado, **exigir a nota** |
| **Ninguém** | Produto vendido por PF informal abaixo do teto | Ninguém — não existe imposto | Registrar que ele declarou isso |

O site **não cobra, não calcula, não recolhe** imposto de ninguém e **não
emite nota de produto** de ninguém. O site é um caderno: anota quem vendeu o
quê, por quanto, para quem — e, para quem é obrigado a emitir nota, **cobra a
nota, não o imposto**. O "split payment" da reforma (a parcela de imposto
que sai direto no pagamento) é feito pelo **banco**, não por mim; não ligo
nem desligo.

### O que fazer, em ordem

1. **Meus próprios impostos (fora do site).** CNPJ; contador define o regime
   (provável Simples, serviço de tecnologia); todo mês, uma **NFS-e** por
   assinatura recebida + DAS. Zero código.

2. **Saber quem é cada vendedor (no site).** No cadastro de quem vende:
   **CPF obrigatório** e a pergunta **"Qual destes você tem?"** (não "você
   emite nota?" — isso é pergunta de advogado; a resposta certa está na
   gaveta da pessoa):
   - **Nenhum** (só CPF) → agricultor/artesão informal. Não há nota a emitir
     nem imposto novo sobre a venda dele. Fim.
   - **MEI** → dispensado de emitir para pessoa física; emite se o comprador
     pedir ou se o comprador for empresa.
   - **Inscrição Estadual de produtor rural** (no Paraná, CAD/PRO) → emite
     NFP-e; pode haver dispensa na venda direta ao consumidor (confirmar).
   - **CNPJ** (cooperativa, empresa, agroindústria) → emite sempre.

   O sistema deriva o perfil fiscal a partir do documento informado.
   "Perecível" **não entra** na conta — a lei olha quem vende, para quem e
   se a mercadoria cruza fronteira, não se o produto estraga.

   **Por quê:** a LC 214/2025 (art. 22) só põe a plataforma para responder
   **junto** com o vendedor quando ele **é obrigado a emitir nota e não
   emite**. Logo, a proteção é saber quem é obrigado e não deixar esse
   vendedor fechar a venda sem nota.

3. **Exigir a nota de quem é obrigado (no site).** A nota não entra no
   checkout (o comprador paga antes de o vendedor saber da venda). Entra
   **depois**, no clique que corresponde ao momento legal da nota:
   - entrega local / retirada → o vendedor não consegue marcar
     **"entregue"** sem anexar a nota;
   - Correios → não consegue marcar **"enviado"** (a nota viaja no pacote).

   Quem é exigido: **CNPJ** e **produtor com IE** sempre; **MEI** só se o
   comprador pediu (há um botão "quero nota fiscal", direito do comprador)
   ou se o comprador é empresa; **informal** nunca — e informal não usa
   Correios (mercadoria sem nota pode ser apreendida na estrada).

   Nunca trava a entrega física nem o pagamento — e, desde 2026-09-26 (D51),
   também não trava o clique administrativo: o pedido mostra o aviso "a lei
   exige nota fiscal nesta venda" (vendedor e comprador), a baixa segue e o
   servidor grava o evento `entregue_sem_nota`. Travar só prendia um pedido
   cuja entrega já tinha acontecido; avisar e registrar é o que uma
   intermediária faz (e não a aproxima da "plataforma digital" da LC 214).

   **O que o vendedor anexa — e o que o site nunca pede.** O vendedor emite
   a nota **no sistema dele** (SEFAZ, app do MEI, sistema da coop), como já
   faz. Toda nota eletrônica sai com uma **chave de acesso de 44 dígitos**,
   impressa no DANFE/cupom e no PDF — é o "número" da nota em versão longa
   (o número curto está dentro dela). É um identificador público, não um
   segredo. No pedido ele cola essa chave e/ou anexa o PDF/foto. O site só
   confere o óbvio na chave: 44 dígitos, estado = estado do vendedor,
   documento do emitente = documento cadastrado. **O site nunca pede
   certificado digital, senha da SEFAZ ou qualquer código de emissão** —
   isso seria emitir em nome do vendedor, e aí a nota (e o problema) viraria
   minha.

4. **Guardar e poder exportar (no site).** Exportação por período:
   vendedor, CPF/CNPJ, pedido, valor, data do pagamento, chave da nota.
   **Por quê:** a mesma lei obriga plataformas a **informar** as operações
   ao fisco mesmo sem dever imposto; o regulamento ainda não saiu, mas vai
   pedir essa lista. Serve ao contador do vendedor também.

5. **Dizer nos Termos (texto).** "Cada vendedor é responsável pelos próprios
   tributos e pela emissão da nota fiscal. A plataforma não emite nota de
   produto, não recolhe e não calcula imposto de vendas." É verdade — e ser
   verdade é o que protege.

### O que NÃO fazer

- **Não emitir nota dos produtos** — viraria vendedora de tudo que passa no site.
- **Não calcular nem "cobrar" imposto no checkout** — não sou fisco nem banco.
- **Não tentar ligar o split payment** — é do banco do vendedor.
- **Não reter dinheiro "para garantir o imposto"** — viraria intermediação
  financeira, com outro mundo de obrigações.

### Linha do tempo

- **Já construído (2026-08-22):** itens 2, 3 e 4 — cadastro "qual documento
  você tem?" (perfil e grupo, com histórico), gate da nota em
  entregue/postado, "quero nota" do comprador, lembrete ao vendedor e CSV do
  operador. O gate do cadastro é exigido por padrão (`FISCAL_EXIGIR_CADASTRO`,
  com período de tolerância `FISCAL_GRACE_ATE`); vendedor informal responde
  "nenhum" e segue vendendo no anel local.
- **Agora:** piloto gratuito, sem CNPJ; vendedores informais no anel local.
- **2027 (formalização):** CNPJ + contador + NFS-e (item 1) e texto nos
  Termos (item 5).
- **Quando o regulamento sair:** ajustar o layout da exportação ao que for
  pedido; eventual identificador no QR, se o Bacen pedir.

**Em uma frase:** cuido do meu imposto (assinatura), obrigo quem deve emitir
nota a emitir, anoto tudo, e não encosto no imposto de mais ninguém.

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
- [x] Build the fiscal-capability flag + NF attach + shipping gate (lean
      version, pre-pilot) — **built 2026-08-22** (branch
      `sprint/fiscal-e-compra-por-grupo`): cadastro fiscal por documento
      (perfil derivado + histórico), nota no pedido (chave/arquivo, aviso em
      entregue/postado — trava removida em 2026-09-26, D51 —, "quero nota"
      para MEI, lembrete, CSV do operador).
      Plan: `PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md` (frentes A, B); guia
      `SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md`
- [x] Compra em nome do grupo (frente C) — **built 2026-08-22**: grant
      `compras`, checkout "Comprar como", CNPJ + endereço do grupo, nota
      modelo 55 exigida, sem arrependimento, lista só sob a lente
- [ ] **[contador]** dispensa do produtor com IE para PF no PR
      (`FISCAL_PRODUTOR_IE_DISPENSA_PF`); layout do emitente na chave da
      NFP-e (CPF); MEI vendendo a CNPJ — NF-e 55 ou NFA-e basta?
- [ ] Revisit D30 only on design-partner evidence, never on meeting enthusiasm
