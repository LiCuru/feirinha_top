# Registro de decisões — feirinha top

> **Nota de 2026-11-02.** Várias decisões apontam (→) para um documento de apoio. Os que não estão mais neste repositório (reflexões, roteiros de contato, análises de estratégia e de exposição jurídica, revisões de segurança com itens abertos, runbooks desta instância, planos de sprint já executados) foram para uma pasta fora do git quando o repositório se preparou para ficar público; a decisão em si está inteira aqui.


Decisões-chave consolidadas das conversas de planejamento de **2026-07-08 →
2026-07-13**, com acréscimos datados depois (até **2026-09-17**). Cada uma é
dita uma vez, com a razão em uma linha e um ponteiro para o documento que tem o
detalhe. "Decidido" salvo quando marcado **[advogado]** / **[contador]**
(precisa de confirmação profissional) ou **[superada]**.

O detalhe mora em: [MVP_VALIDATION_STRATEGY.md](MVP_VALIDATION_STRATEGY.md) ·
[DELIVERY_ROADMAP.md](DELIVERY_ROADMAP.md) ·
[SESSION_NOTES_2026-07-08_MVP_AND_PWA.md](SESSION_NOTES_2026-07-08_MVP_AND_PWA.md) ·
[FIRST_MEETING_DEMO_PLAN.md](FIRST_MEETING_DEMO_PLAN.md) ·
[DEMO_SHOT_LIST.md](DEMO_SHOT_LIST.md) · [CONCLUSIONS.md](CONCLUSIONS.md) ·
[ON_THE_FEAR.md](ON_THE_FEAR.md)

---

## Produto e escopo

- **D1 — Os grupos ficam no MVP.** Eles *são* o produto (o caminho de mercado
  é um grupo de agricultores), não escopo a mais. → MVP_VALIDATION_STRATEGY §1
- **D2 — O produto é principalmente HORTIFRÚTI (perecíveis), não só sementes.**
  O domínio real é *pedir na semana → colher sexta → entregar sábado*; o ciclo
  de retorno é semanal, não por safra. O filtro "só crioula" já foi revertido.
  → SESSION_NOTES §20
- **D3 — O painel de segurança é ferramenta legítima de operação**, não escopo
  a mais. A questão é sequência (o que age antes do que é conveniência), não
  existência. → MVP_VALIDATION_STRATEGY §1
- **D4 — Coorte de validação: 1 artesã (uso individual) + um grupo de 12
  agricultores (grupo), em etapas** — liderança (2–3) primeiro, depois os 12
  num onboarding presencial. → MVP_VALIDATION_STRATEGY §2

## Cronograma

- **D5 — Lançamento em dois portões:** M1 piloto com a liderança **~jul 2027**;
  M2 grupo inteiro + entrega feita pelo grupo **~nov 2027**. →
  DELIVERY_ROADMAP §3
- **D6 — As férias do fim de agosto de 2026 são uma sprint de mapeamento/LGPD,
  não de construção** — as duas semanas de maior alavancagem (um mapa de
  jornadas, três lentes: UX/LGPD/segurança). → DELIVERY_ROADMAP §9
- **D7 — O trabalho de campo (visitas à feira) começa em 2026** e nunca para —
  a dependência mais lenta e menos compressível. A primeira apresentação
  espera um staging implantado. → SESSION_NOTES §16, §19
- **D8 — A data que importa é o primeiro contato real (~meados de 2027), não o
  "terminar". ~2 anos para este escopo é razoável; o risco é deriva, não
  duração.** → DELIVERY_ROADMAP §12

## Entrega e jurídico

- **D9 — Estrutura de entrega = LEVE (direção principal): o grupo entrega os
  próprios produtos pelos próprios membros; a plataforma é software.** A
  postura "Caminho 1 / entrega própria como operadora" fica **adiada como opção
  de escala**. → DELIVERY_ROADMAP §0, §5, §10
- **D10 — A plataforma nunca precifica, guarda ou divide o dinheiro da
  entrega.** O grupo é o caixa; o comprador paga o grupo; o dinheiro nunca
  passa pela conta da plataforma. → DELIVERY_ROADMAP §0
- **D11 — Cobrar pela entrega é aceitável em qualquer estrutura; a única
  pergunta é *quem fica com o dinheiro*.** Leve = dinheiro comprador↔grupo;
  Caminho 1 = pela plataforma (= operadora). → CONCLUSIONS
- **D12 — Transparência nunca é a direção arriscada — mostrar mais, não menos.
  Exibir um número ≠ ser operadora; precificar/guardar/dividir dinheiro = ser
  operadora.** → SESSION_NOTES / CONCLUSIONS
- **D13 — Regra da honestidade: uma estrutura só é legítima se for
  *verdadeira*, não um truque.** Não fugir da responsabilidade; não carregar
  responsabilidade a mais. Assumir o que é verdade, no peso real. →
  DELIVERY_ROADMAP §0
- **D14 — Qualquer cooperativa de entrega tem de ser genuinamente
  independente** (nunca uma *coopergato* controlada pela plataforma, Lei
  12.690/2012). Para o piloto, a estrutura de membro do grupo é mais leve do
  que montar uma coop de entregadores. **[advogado]** → DELIVERY_ROADMAP §5b, §10
- **D15 — O dever de controladora fica com a plataforma de qualquer jeito** —
  porque foi ela que coletou os endereços dos compradores. Cumprido por um
  acordo de tratamento com o grupo + minimização (compartilhar só o endereço
  de entrega, só para aquela entrega, com validade). → DELIVERY_ROADMAP §0, §6
- **D16 — Plataforma como conduto:** quando o grupo informa números (preço de
  entrega, pagamento a membro), o grupo é dono da veracidade deles — princípio
  de conteúdo de terceiro do Marco Civil. Reforçar com atribuição + cláusula
  de exatidão no acordo + repasse de boa-fé. **[advogado]** para a borda do
  contexto de consumo. → DELIVERY_ROADMAP §5b
- **D17 — Consulta ao advogado ANTES da construção de pagamento/entrega (~T4
  2026)**, reenquadrada como "confirmar a postura de fornecedora de software".
  Contador em seguida (o fiscal segue a estrutura jurídica). Sem CNPJ-para-
  entrega na estrutura leve. **[advogado]** → DELIVERY_ROADMAP §7, §7b

## Segurança

- **D18 — Segurança entregue *junto* com o produto: quatro camadas** (automação
  de CI + gitleaks no histórico; ataque por funcionalidade; passadas de modelo
  de ameaças; dois pentests). → DELIVERY_ROADMAP §8
- **D19 — O curso de hacking ético + uma avaliação de vulnerabilidades são
  portão de *lançamento* (antes de qualquer dado de agricultor), NÃO portão de
  *reunião*.** "Curso e avaliação antes dos *dados*, não antes do *diálogo*."
  → SESSION_NOTES §17, §18
- **D33 — Controles de segurança não podem fabricar chamados de suporte na
  roça (2026-08-16).** Duas verificações feitas antes do piloto, ambas
  corrigidas: (a) o vínculo da sessão com o dispositivo agora compara família
  do navegador + família do sistema + classe do aparelho + tela física (sem
  orientação) + profundidade de cor — NÃO o UA inteiro (Chrome/Samsung
  atualizam todo mês → todo celular era deslogado) nem `screen.width×height`
  cru (virar um Android mudava). Um token reaproveitado de outro sistema/
  navegador continua falhando; a impressão exata segue indexando aparelhos,
  bloqueios e limites. (b) O limite de login por IP conta **só falhas**: muitos
  agricultores dividem um IP público (CGNAT da operadora, roteador da
  associação), então 10 logins bem-sucedidos numa noite de cadastro travavam a
  11ª pessoa. Força bruta continua coberta pelo bloqueio por conta + captcha.
  Topologia verificada: Cloudflare (nuvem laranja) → LB da DO → ingress-nginx
  → pod, então o par de socket da API é IP privado (detector de spoofing
  quieto, e só de log) e `getClientIP` usa `CF-Connecting-IP`. Se a origem
  algum dia ficar exposta *sem* Cloudflare, esse header pode ser forjado para
  driblar limites — manter a nuvem laranja.

## UX, método de produto e tecnologia

- **D20 — Desenvolvimento guiado por UX no ano; desenhar em torno da
  *semana*, não de um catálogo** ("o que consigo neste sábado e até quando
  peço?"). Passeios por persona preparam; usuários reais decidem. →
  SESSION_NOTES §15, §20
- **D21 — PWA, não app nativo.** Manifesto entregue; distribuição por link de
  WhatsApp; fixar na tela inicial no onboarding; **sem service worker exceto a
  confirmação de entrega do entregador**; avisos pelo WhatsApp. →
  SESSION_NOTES §8, §9, §13
- **D22 — Primeira reunião = descoberta, não pitch.** Mostrar uma fatia
  pequena funcionando (foto → anúncio → compra → grupo) em **vídeo gravado**
  (menos expectativa do que app ao vivo); não abrir com segurança; entregar o
  celular e observar. → FIRST_MEETING_DEMO_PLAN, DEMO_SHOT_LIST
- **D23 — 0% de receita da plataforma durante o piloto;** monetização é
  pergunta separada (MONETIZACAO.md), não de entrega. → DELIVERY_ROADMAP §7b

## Princípios de trabalho (posturas decididas)

- **D24 — Pessoas primeiro, depois os anos.** Encontrar a realidade cedo; não
  aperfeiçoar palpites.
- **D25 — O portão perfeccionista troca de fantasia** (polimento → o ano extra
  → o curso → staging → o notebook na feira → "as funcionalidades têm de
  estar prontas"). Nomear; não obedecer. → CONCLUSIONS
- **D26 — Não é demais para uma pessoa *construir*; é demais para *operar*
  sozinha.** O grupo / a cooperativa divide a carga operacional — o ethos
  solidário *é* a resposta para dividir carga. → DELIVERY_ROADMAP, CONCLUSIONS

## Fiscal (acrescentado 2026-08-15; ampliado 2026-08-22)

- **D30 — Emissão de NF / integração com a SEFAZ: não antes de 2028.** A
  plataforma nunca emite nota de produto (isso a tornaria vendedora de
  registro). Cada vendedor emite a própria; a plataforma só registra (anexar
  PDF/XML ou chave de acesso, padrão da foto de conferência) e trava
  Correios/interestadual numa flag de capacidade fiscal por vendedor (CNPJ de
  coop / produtor rural com IE / MEI / informal). A NFS-e da própria
  plataforma pelas assinaturas chega com a formalização. Rever emissão só se
  um grupo-parceiro mostrar que anexar-e-travar não basta. **[contador]** —
  as regras de responsabilidade de plataforma da reforma tributária (LC
  214/2025) caem dentro da janela de lançamento. → [NOTA_FISCAL.md](NOTA_FISCAL.md)
- **D38 — Cadastro fiscal por documento; gate da nota por obrigação (não por
  canal); CNPJ obrigatório para compra em nome do grupo; arrependimento
  desligado em compra empresarial** (2026-08-22, sprint
  `sprint/fiscal-e-compra-por-grupo`, mesclada em `main`). (1) Vendedor
  (pessoa ou grupo) declara *qual documento tem* — CNPJ / MEI / inscrição
  estadual / nenhum — e o perfil fiscal é **derivado** do documento
  (`nao_contribuinte` | `mei_dispensado_pf` | `produtor_ie` |
  `obrigado_sempre`), nunca escolhido; cada mudança vai para um histórico
  append-only (quem, quando, IP); o público vê só o documento mascarado.
  Anunciar, pedir autorização de vendedor e ligar Correios exigem o cadastro
  (`FISCAL_EXIGIR_CADASTRO`, grace por `FISCAL_GRACE_ATE`). (2) O pedido grava
  no checkout um **snapshot do emitente** (perfil, documento, UF — o que vale é
  o perfil *da venda*); a nota é exigida quando a **obrigação** existe
  (perfil do vendedor × comprador CNPJ × Correios × pedido do comprador), não
  porque o canal é Correios; `marcar entregue/postado` trava sem a chave de 44
  dígitos conferida offline (DV, UF, emitente, modelo 55/65, competência) ou o
  arquivo no bucket privado; o comprador pode **pedir** nota ao MEI /
  produtor dispensado; o informal nunca trava. Lembrete matinal e CSV por
  período para o operador (com `admin_action_log`). (3) **Perecível vira
  pergunta obrigatória** do anúncio e passa a decidir a janela do CDC art. 49
  (antes era inferido de `enviavel_correios` — o artesanato vendido
  localmente perdia o direito); desistir antes de receber passa a valer em
  `pago/separado/conferido` com item não perecível. (4) Um grupo só compra em
  nome próprio com **CNPJ** cadastrado, no endereço do grupo, por quem tem
  `compras / gerenciar` (conferido pelo id do *body*, nunca pela lente), nunca
  de si mesmo (anúncio do grupo ou produtor membro) nem de vendedor informal;
  `usuario_comprador_id` segue sendo a pessoa; o comprador de registro é
  `grupo_comprador_id` + snapshot do destinatário; a compra do grupo só
  aparece **sob a lente** (nunca união com Minhas compras); eventos do lado
  comprador levam `ator_grupo_id`; o vendedor vê o destinatário da nota
  copiável; comprador CNPJ exige NF-e modelo 55. (5) Compra em nome de grupo
  (CNPJ) **não tem arrependimento** (o art. 49 é do consumidor PF); devolução
  por vício continua. Flags: `FISCAL_EXIGIR_CADASTRO`, `FISCAL_GRACE_ATE`,
  `FISCAL_PRODUTOR_IE_DISPENSA_PF`. **[contador]** dispensa do produtor com IE
  para PF no PR; layout do emitente (CPF) na chave da NFP-e; MEI vendendo a
  CNPJ (55 ou NFA-e). **[advogado]** cláusula de compra empresarial; CNPJ
  "destinatário final" (finalismo mitigado); texto do modal como mandato;
  retenção do histórico fiscal (sugestão: 5 anos). *Exceção consciente ao
  D32:* a compra em nome do grupo não foi pedida por ninguém, mas custou pouco
  (em cima do grant de grupo já existente) e responde à mesma pergunta fiscal
  — a reunião de agosto decide se fica visível ("vocês compram junto?"). →
  [PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md](PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md),
  [SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md](SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md)
- **D39 — "Pronto" inclui o app aberto de verdade: smoke em três camadas
  (API automatizada, navegador, celular) fecha toda sprint que toca tela
  (2026-08-22).** A etapa 12 da sprint fiscal estava "verde" — 1504 testes na
  API, `vue-tsc` e 150 Vitest — e o app **não abria**: um bloco de estilo com
  chaves dentro de `<style lang="sass">` só o Vite pega. O smoke do mesmo dia
  achou 19 coisas (18 corrigidas na hora), entre elas uma que não era da
  sprint: cada requisição autenticada rodava `argon2.verify` contra **todas**
  as sessões ativas (97 ≈ 1,5 s fixos em qualquer endpoint — na roça, pelo
  túnel, era o app "lento") — resolvido com `sessao.token_lookup` (SHA-256 de
  busca; o Argon2 continua sendo o segredo). Regras que ficam: (a) a camada A
  (`scripts/smoke-fiscal-api.py`, 59 checagens) roda depois de qualquer
  mudança em nota/compras/permissões; (b) a camada B (Claude in Chrome; a
  pessoa faz os logins, o agente clica e lê) é o olho barato para contraste,
  textos na voz errada e portas sem atalho; (c) a camada C (celular, Firefox +
  PWA, ≈ 2 h) é da dona e fica registrada no guia; (d) um seed dedicado
  (`seed-fiscal-smoke.ts`: um vendedor por perfil fiscal, um grupo comprador
  com CNPJ e um vendedor MEI fora dos grupos) é parte do entregável, porque
  sem ele a compra em nome do grupo não fecha em dev. →
  [SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md](SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md)

## Entrega — a dona como entregadora (acrescentado 2026-08-15)

- **D31 — A dona pode entregar aos sábados como UMA entregadora sob a
  estrutura leve do grupo — provisório, bootstrap + aprendizado, não pilar.**
  Origem: um sábado de carro até a feira (grupo ausente — BR fechada) que
  *pareceu* leve; a sensação veio de um dia com zero caixas, então tem de ser
  testada com volume real antes de contar. Regras:
  - **Mesmas regras de qualquer entregador.** Mesmo grant `entregar`, mesmo
    repasse do frete `local`, mesma visibilidade. Sem padrão, sem destaque,
    sem empurrão da retirada ou dos entregadores do grupo para "a dona
    entrega". Mesmo espírito de "teto por reputação, nunca comprável".
  - **Não reabre o Caminho 1 (D9) nem toca o D10.** A dona age como pessoa
    que o grupo usa, não como plataforma. O dinheiro da entrega segue o canal
    do grupo (comprador↔grupo→repasse); nunca é receita da plataforma nem
    razão para precificar/guardar/dividir.
  - **Bootstrap, não dependência.** Se as finanças do piloto *precisarem*
    dessa renda, o preço da assinatura está errado — corrigir o preço, não
    tapar com trabalho braçal. O teto é linear em sábados; SaaS não é.
  - **Uso de partida a frio:** uma rota fixa de sábado num raio fixo é um jeito
    legítimo de fabricar densidade de compradores no anel local (análise IDR
    §1.2).
  - **Testar primeiro, em 2026 (D7):** 3–4 sábados reais entregando pelo
    grupo, fora do app, antes de se comprometer. Rende dados de rota/tempo/
    perda que ninguém mais tem.
  - **Rever depois de ~6 meses de piloto:** fica / passa a um membro / cai.
  - **[contador] [advogado]** — transporte comercial de mercadoria é um
    segundo negócio: CNAE/escopo tributário do CNPJ SaaS, seguro de veículo
    comercial, e responsabilidade do CDC por perecível que chega estragado (o
    entregador arca). Entra na consulta do T4 2026 (D17) e na formalização.

## Foco — um cliente-alvo de construção (acrescentado 2026-08-16)

- **D32 — Um cliente-alvo de construção: o grupo informal de agricultores que
  já vende online. Todos os outros só são ouvidos.** Uma pessoa constrói isto
  e o backlog corre mais que as horas; um segundo alvo dobra a superfície
  para a mesma cabeça. Por que esse grupo: é o mais parecido com o que
  existe — informal (sem CNPJ), perecíveis, venda direta já acontecendo,
  entrega feita pelo grupo (D9/D10), divisão na confiança (quinhão), uma
  coordenadora de fato para quem a máquina de permissões de grupo foi feita.
  A demanda ali está provada; a operação improvisada deles é o documento de
  requisitos (ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE). Regras:
  - **Construir só o que esse grupo precisa.** O que eles não precisam vem
    para cá com um ano anexado, não para o backlog (fios de disparo do
    ON_TOO_MUCH, aplicados com mais força).
  - **A artesã (metade individual do D4) vem junto** — a lente pessoal já
    funciona e ela não empurra escopo. Não é um segundo alvo.
  - **Cooperativas (canal IDR, inclusive o laticínio sendo apresentado) = só
    ouvir até 2028.** Ir às reuniões — o IDR empresta legitimidade e ouvir é
    barato — mas entrar como ouvinte, não construtora. Adiado especificamente
    até depois da reunião do laticínio: *grupo como único vendedor* (sem
    atribuição por agricultor; anúncios com `usuario_vendedor_id` nulo). Hoje a
    lente já faz do grupo o recebedor + aprovador com o agricultor como
    vendedor de registro e uma linha de crédito na vitrine; o processamento
    compartilhado do laticínio empurraria isso para "nenhum agricultor", e só
    as regras de repasse deles (roteiro IDR Q15/Q17) dizem se é real. Não se
    constrói por especulação.
  - **Sequência inalterada:** terminar o controle de acesso do grupo como
    desenhado → sprint D6 de mapeamento/LGPD → o que a reunião do grupo
    disser. *(A sprint fiscal entrou antes da D6 por ser obrigação legal, não
    pedido de cliente — D38.)*
  - **Reabre se** a reunião do grupo mostrar que a dor não é coordenação
    (eles estão bem no WhatsApp). Aí a escolha é refeita, não alargada.

## Hospedagem e sustentabilidade (acrescentado 2026-08-17)

- **D34 — Formato de hospedagem do piloto decidido, execução adiada: VPS
  pequena (candidata: Vultr São Paulo — ~10–30 ms até o Paraná vs ~120–150 ms
  das regiões americanas da DO; dados no Brasil) + compose (api, frontend,
  Caddy) + Postgres gerenciado (PITR) na mesma região + Cloudflare R2 (mídia —
  já tirada do DO Spaces — + dumps semanais fora do provedor) + Cloudflare na
  frente. k8s fica no repositório como formato de escala; volta por gatilho
  (3+ grupos, necessidade de zero-downtime, ou a máquina custar sono), não por
  princípio.** Por quê: "se pagar" na escala do piloto significa cobrir
  custos, então o piso de custo (~US$27/mês) importa mais que o preço; o banco
  é o único estado insubstituível, então pagar pelos backups dele e
  simplificar o resto; uma pessoa meio período raciocina sobre um compose às
  22h, não sobre um cluster. Migração em qualquer direção = mesmas imagens do
  ghcr + pg_dump/restore + troca de DNS; uma mudança de banco depois (nó
  maior / dedicado / outro provedor) é a migração mais barata da pilha (um
  DATABASE_URL, Postgres puro, dados pequenos). Não construído agora — há
  muito antes. → PLANO_DEPLOY_VPS.md
- **Dinheiro, com honestidade (mesma conversa):** na escala do piloto o
  projeto não paga horas, só custos; o piso vem do formato fiscal, não da
  hospedagem — SaaS não pode ser MEI, é ME (Simples) com contador —
  contabilidade online orçada em R$174,93/mês (Conta Dev, anual) — então o
  piso é ≈ R$330/mês (hospedagem ≈ R$150 + contador ≈ R$175) mais Simples
  sobre a receita, e o break-even ≈ 3–4 grupos + artesãs; pagar uma pessoa
  exige muitos grupos (trabalho relacional não escala), o canal das coops
  (2028) ou editais (ponte realista; o formato mais forte é a associação/coop
  como proponente com a ferramenta no orçamento; perguntar ao IDR quais
  chamadas usam). Mapear editais = um item da sprint D6, não um projeto. →
  MONETIZACAO.md
- **D35 — O preço anunciado: planos de grupo por TAMANHO — até 10 membros
  R$120/mês, até 25 R$200/mês, acima R$300/mês (anual = 10× o mensal, como
  conveniência) — mais R$25/mês por vendedor individual; sem plano gratuito;
  cadência mensal; grátis durante o piloto; preço publicado desde o primeiro
  dia; valores provisórios até dados do piloto, estrutura firme.**
  Aritmética: piso fixo ≈ R$375/mês (hospedagem ~150, contador 175,
  domínio/R2/monitor ~10, abertura do CNPJ ~R$600–1.200 amortizada em 24
  meses ~40) + Simples sobre a receita (Anexo III ≈ 6% com fator R, senão
  Anexo V ≈ 15,5% — D17 decide) → break-even ≈ R$400/mês brutos sem
  pró-labore, ≈ R$585 com pró-labore mínimo (INSS 11%). Nesse preço o
  break-even é **3–4 grupos + algumas artesãs** (ou ~12–15 artesãs); só com o
  grupo do piloto + uma artesã seriam R$350/grupo (≈ R$29 por agricultor/mês,
  um dia de banca — o teto do "sempre menos que uma diária"), então break-even
  é problema de número de vendedores, não de preço. Plano de grupo, não
  cobrança por agricultor (o grupo é o caixa, D9/D10; um Pix, uma conversa).
  Faixas por tamanho porque tamanho é o que mede o valor que o grupo tira da
  ferramenta, é conhecido pelo grupo e não se move com a safra; membro =
  qualquer um com grant ativo. Frente a marketplaces (12–17% das vendas por
  tráfego + pagamento + logística) isto é preço de SaaS de pequeno negócio
  (faixa R$30–200/mês) para uma ferramenta de coordenação que nunca toca
  dinheiro — deliberadamente abaixo, estruturalmente não plano. **Nenhuma
  promessa atrelada a volume de vendas**: a escada por faixa anterior ("nunca
  mais de 10% do que você vende") e um "teto de 10% acertado por ano" foram
  rejeitados — transferem risco de safra para custo fixo, dependem de um
  número que a plataforma só vê em parte (Pix manual, venda fora do app) e
  viram negociação anual. A única promessa sobre mudança é procedimental:
  **3 meses de aviso**. Faixas por tamanho são o único escalonamento, nunca
  volume. `VendedorOnboarding.vue` (`PRECO_PLANOS`) mostra isso. Teto por
  reputação, nunca comprável, continua. Rever só com dados do piloto sobre
  disposição a pagar (risco nº 2 em ON_THE_ODDS). → MONETIZACAO.md

## Confiança e disputas — reembolso por fora (acrescentado 2026-08-21)

- **D36 — Reembolsos fora da plataforma ganham uma porta de contestação, um
  relógio e um sinal barato — não um sistema de arbitragem.** A plataforma
  nunca guarda o dinheiro (Pix manual é permanente, D-monetização), então não
  consegue verificar o comprovante de reembolso do vendedor nem o "nunca
  chegou" do comprador. Consegue tornar a mentira cara, visível e
  **simétrica**, e entregar os impasses genuínos a quem pode resolvê-los.
  Mecanismos (conjunto enxuto, todos construídos): (1) comprador **"Não recebi
  o reembolso"** — flag sobre `reembolsado`, não status novo (espelho do
  `nao_entregue` sobre `entregue`): estoque, repasse e finanças não se movem;
  vendedor/grupo é avisado; um comprovante reenviado abre nova rodada;
  confirmar fecha. (2) **Silêncio nunca prejudica o vendedor**: reembolsos não
  contestados e não confirmados fecham sozinhos após
  `MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS` (7); só uma contestação ativa
  segura o ciclo. (3) **E2E do Pix** opcional no comprovante — conferido só no
  formato, recusado se reaproveitado em qualquer pedido ou pagamento; o
  comprador confere no app do banco, o servidor não prova nada. (4) **Só
  visibilidade**: selo de contestado no card de Vendas (a lente do grupo vê de
  graça), eventos `contestar_reembolso`/`encerrar_reembolso` no histórico, e
  uma aba só-leitura "Reembolsos contestados" no painel de segurança com
  contagens por lado no período — o padrão é o sinal, não o caso isolado.
  Rejeitados: status `reembolso_contestado`, arbitragem do operador, bloqueio
  automático, upload de extrato do comprador, OCR de recibo (a correção
  estrutural é o split da Efí, já modelado). Reputação ainda não existe; os
  eventos são a fonte futura dela. Linha dos Termos ("a plataforma não guarda
  o dinheiro; disputas vão ao MED do Pix do banco e ao consumidor.gov.br") →
  lista de Termos/LGPD de 2027. → REEMBOLSO_CONTESTACAO.md
- **D37 — O comprovante de Pix do comprador ganha a porta simétrica "não
  confere"; o extrato continua sendo a única verdade.** No modo manual o
  vendedor só podia confirmar ou cancelar um pedido pendente — não havia como
  dizer "esse recibo não está no meu extrato", então um print adulterado ou
  errado ou travava o pedido para sempre (com o `baixa_lembrete` cobrando o
  vendedor como se tivesse esquecido) ou acabava num cancelamento sem motivo
  que quem errou o anexo de boa-fé lê como abandono. Decidido: espelhar o
  precedente do repasse (`GrupoRepasseComprovante.rejeitado_em/rejeitado_por/
  motivo`, `GrupoRepasseService.rejeitarComprovante`) em
  `pagamento_pix_comprovante`. (1) O vendedor marca o comprovante
  **específico** como `nao_confere` com motivo pronto (valor diferente /
  favorecido errado / não está no extrato / ilegível); o pedido fica
  `pending`, o comprador é avisado e reenvia (append-only — o recusado fica no
  registro). (2) A varredura de lembrete silencia para aquele pedido até
  chegar um comprovante **mais novo que a última recusa** — fazer o certo não
  pode ser punido. (3) **Estoque refém fecha**: pedido pendente cujo último
  comprovante foi recusado e não recebe outro em
  `MARKETPLACE_COMPROVANTE_RECUSADO_HORAS` (48) é cancelado sozinho com
  motivo, liberando as unidades; `cancelar` ganha `motivo` para o aviso ao
  comprador nunca ser seco. (4) **E2E** opcional no comprovante do comprador
  — mesmo VARCHAR(32)+índice da perna do reembolso (D36), conferido só no
  formato e no reaproveitamento; transforma "não está no meu extrato" numa
  busca concreta. (5) **Registrar, não arbitrar**: as linhas de recusa viram
  contador por comprador no painel de segurança ("comprovantes recusados por
  comprador / por vendedor", só-leitura) — comprador recusado por vários
  vendedores é o golpe clássico do recibo falso, e expor o padrão é a única
  fiscalização que escala. Rejeitados: OCR / upload de extrato / arbitragem do
  operador / bloqueio automático (correção estrutural = split da Efí). Regra
  de texto em todo lugar: o comprovante é uma **alegação**, o extrato é a
  **prova**; sem extrato, sem envio. Itens dos Termos →
  TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md. **Construído no mesmo dia** (os
  cinco mecanismos + aba do painel + testes). → COMPROVANTE_PIX_RECUSA.md

## Código entregue durante essas sessões

- **D27 — Manifesto PWA + ícones** (`frontend/public/manifest.webmanifest`,
  `/icons/`, `index.html`).
- **D28 — Corrigido o menu inferior que sumia** — a altura do app-shell segue
  `window.visualViewport` em vez de `100dvh` (`App.vue`).
- **D29 — Cards de MinhasPlantas** — cards de planta e produto artesanal no
  estilo do Mercado; título no topo; avatar da espécie ligando ao
  EspecieProfile; posição do lápis de edição / etiqueta de autor; espaçamento
  inferior igual; **recuperar processamentos apagados nos cards de produto**
  (espelha plantas).
- **2026-08-22 — D35 executada** (`SPRINT_COBRANCA.md`): tabela `assinatura`
  append-only com vencida derivada; `AssinaturaService` (faixa por membros,
  registrar/renovar/cortesia, gate `exigirAtiva` atrás de `COBRANCA_ATIVA`,
  avisos de vencimento); gate em anunciar / publicar pelo grupo; tela do
  admin financeiro; situação própria no onboarding e no grupo. Sem decisão
  nova — é a D35 no código, desligada até o CNPJ.
- **2026-08-22 (com D38/D39)** — `sessao.token_lookup` (validação de sessão
  deixa de ser O(sessões ativas) em argon2); `/auth/me` com tentativas
  0/0,4/2/5 s e recheck na próxima navegação (reiniciar a API ou sinal fraco
  não desloga); logout limpa o `sessionStorage` (estado de tela da pessoa que
  saiu não vaza para o próximo login no mesmo aparelho); página "não
  encontrada"; aba "Compras do grupo" na barra da lente; contexto em lote no
  DTO de pedidos; contraste do tema escuro nos blocos novos.

## Superadas pelo caminho (mantidas por contexto)

- **[superada]** Lançamento em 2026 → **2027** (ritmo + escopo).
- **[superada]** Caminho 1 / entrega própria como operadora → **estrutura
  leve** (D9).
- **[superada]** Âncora de lançamento na época de plantio → **âncora de
  prontidão** (hortifrúti vende o ano todo, então o argumento da urgência
  sazonal era lógica de semente).
- **[superada]** Marketplace só de sementes crioulas → **todos os anúncios**
  (hortifrúti é o produto principal).
- **[superada]** "Comprar em nome do grupo" fora de propósito
  (PERMISSOES_DE_GRUPO, 2026-08-17: `grupo_comprador_id` reservado, nunca
  escrito) → **construído** como grant `compras` com CNPJ obrigatório (D38),
  condicionado à reunião de agosto para continuar visível.

- **D40 — Preço reancorado no avulso a R$75/mês (2026-08-23): grupo até 10
  R$350/mês, até 25 R$600/mês, acima R$900/mês (anual = 10× o mensal); sem
  plano gratuito; cadência mensal; grátis no piloto com preço publicado —
  substitui os VALORES do D35, mantendo toda a estrutura (faixas por
  tamanho, nunca por volume; grupo é o caixa; aviso de 3 meses; teto por
  reputação nunca comprável).** Âncora dita pela fundadora: "R$75 por
  usuário único; 20 usuários ≈ R$1.500/mês". Bandas = mesmas proporções do
  D35 (avulso ×4,8/×8/×12, arredondado). Consequências aceitas com aviso:
  (1) per-capita do grupo de 10 vira R$35 — acima da âncora "menos que uma
  diária de banca" (~R$30), que SAI do discurso (recuo declarado: 1ª banda a
  R$300 se a frase voltar a importar); (2) plano de grupo só ganha de contas
  avulsas a partir de ~5 membros — recursos de grupo justificam abaixo
  disso; (3) break-even cai para 1–2 grupos, e o risco muda de "quantidade
  de grupos" para "disposição a pagar" — que o piloto mede (risco #2 de
  ON_THE_ODDS continua o dono disso). Valores seguem provisórios até dado
  real do piloto; a tabela do D35 (120/200/300 + 25) fica registrada como
  piso de recuo. → MONETIZACAO.md, `assinaturaService.PLANOS`,
  `VendedorOnboarding.PRECO_PLANOS`.

- **D41 — Plantio, colheita e processamento viram UMA entidade `atividade`
  (2026-08-30), com `tipo` (plantio | colheita | fabricacao), poucos campos
  opcionais por tipo e `origem_id` encadeando (colheita → plantio, fabricação
  → colheita). Horas trabalhadas ganham vínculo por atividade
  (`trabalho_registro.atividade_id`) — e continuam sendo a fonte única do
  R$/h de Minhas finanças (nada de coluna `horas` na atividade).** Por quê:
  as três tabelas eram ~80 % iguais (12 modelos Prisma, três controllers
  espelhados, três blocos de lista/modal em Minhas plantas); para quem usa,
  é tudo "atividade" com um rótulo. IDs preservados na migração
  (`migracao_atividade_unificada.sql` → `rebuild-db-from-schema.sh`), rotas
  antigas do front redirecionam para `/atividades/:id`. Anúncio passa a ter
  UM vínculo de proveniência (`produto_venda.atividade_id`, o elo mais à
  jusante; a cadeia aparece pela origem). → docs/ATIVIDADE_UNIFICADA.md.

- **D42 — Modelo gestora-cêntrico (2026-09-03): a lente de grupo é a
  ferramenta de UMA gestora operando em nome de todas. Nasce `grupo_pessoa`
  (quem produz/vende pelo grupo, com conta opcional e vinculável depois),
  `responsavel_pessoa_id` ("de quem é") em planta, produto artesanal, anúncio
  e lançamento — distinto de `created_by`, que segue sendo o humano que
  digitou —, o quinhão do split passa a ser da pessoa responsável do anúncio
  (sem responsável, vale quem publicou) e o repasse do grupo aceita pessoa
  sem conta como favorecida. Horas trabalhadas saem da lente de grupo.**
  Por quê: grupos de baixa maturidade digital não vão ter cada produtora
  cadastrando o próprio produto nem registrando horas; sem responsável
  separada de autoria, todo quinhão caía na gestora. Regras: pessoa NÃO
  confere permissão (grants continuam de `usuario`); membro com conta ganha
  linha vinculada ao ser listado; uma conta é uma pessoa por grupo; venda do
  grupo não exige Pix do produtor (o dinheiro entra no grupo; repasse é
  interno); pessoa sem conta → split `ledger`/`manual`, lote sem
  confirmação no app (a gestora anexa o comprovante); página pública e
  contagem do plano (D40) não incluem pessoas sem conta — pendência
  declarada. → docs/SPRINT_GESTORA_PESSOAS_E_RESPONSAVEL.md,
  PERMISSOES_DE_GRUPO.md ("Pessoas do grupo e responsável").

- **D42 (adendo 2026-10-13) — Horas trabalhadas continuam fora da lente de
  grupo, agora por três motivos, não um.** O motivo original era adoção
  (produtoras não vão manter diário). Dois outros pesam tanto quanto:
  (1) **fraude** — em organização, o registro de horas é alvo de má-fé dos
  dois lados, de quem gere e de quem trabalha, porque mexe em dinheiro e em
  direito; fazer isso direito pede estrutura (conferência, testemunha,
  trilha, contestação) que vira overengineering e que uma pessoa só não
  sustenta; (2) **vínculo** — uma associação que registra horas dos membros
  com valor por hora produz o documento que caracteriza relação de emprego
  (habitualidade, subordinação, remuneração por tempo), prova contra ela
  mesma. Regra que fica: no grupo, o dinheiro se divide pela venda e pelo
  responsável, nunca pelo tempo; horas são diário da pessoa consigo mesma,
  na lente pessoal. O servidor recusa horas sob a lente
  (`GastoService.addHorasTrabalhadas`) e a tela não oferece o botão.

- **D42 (adendo 2026-10-14) — Toda produção tem dono, as finanças filtram
  por dono, e a face "Minhas finanças" da lente lança em nome próprio.**
  (1) A atividade avulsa ganha `responsavel_pessoa_id` (planta, produto e
  lançamento já tinham); "trocar dono" nos cards de Finanças do grupo
  (plantação = todas as plantas da espécie na lente, `producao/gerenciar`;
  produto idem; atividade, `financeiro/gerenciar`;
  `PUT /gastos/atividades-avulsas/:id/responsavel`). (2) `GET /gastos/resumo
  ?dono=` (pessoa | `grupo` | `eu`) recorta por ITEM — o dono de um gasto,
  venda ou lançamento é o responsável dele ou, sem ele, o da planta / do
  produto / da atividade em que pendura — e recalcula totais; a linha fica
  quando a produção é do dono mesmo zerada. (3) **Porta do próprio**
  (`resolveGrupoContextoFinanceiro`): membro SEM grant `financeiro` lê
  (`dono=eu`, sem identidade) e escreve (com identidade) só no que é dele,
  sempre em nome próprio; edita/apaga o que lançou em seu nome; não troca
  dono. Por quê: a gestora-cêntrica (D42) continua — mas cada produtora
  precisa de um lugar para dizer "gastei isto na minha roça" sem receber o
  financeiro do grupo inteiro; e "pessoa NÃO confere permissão" segue
  valendo: a pessoa só abre a fatia DELA, nunca a dos outros. O gasto de
  produção (`/plantas|atividades/:id/gastos`) continua pedindo
  `producao/gerenciar`; na face própria o gasto com atividade vai como
  lançamento manual ligado a ela. Junto: sob a lente o produto artesanal é
  do grupo (`grupo_id`), não do autor — a gestora lança nele e a linha dele
  entra no resumo da lente. Mesmo dia, segunda rodada: **a atividade de
  produção também tem dona** (`atividade.responsavel_pessoa_id`): nasce
  herdando a dona da planta / do produto em que pendura (como o anúncio
  herda), aceita valor explícito, troca por `PUT /atividades/:id/responsavel`
  (`producao/gerenciar`, lente do grupo dono). Por quê: "toda produção
  deve ser atribuível" — a fabricação solta e a atividade criada pelo
  "vincular a" do + gasto não têm planta, e sem dona própria a linha delas
  em Finanças não tinha a quem pertencer. O "trocar dono" do card de
  Finanças troca em toda a produção da linha; a linha de anúncio vendido
  troca a dona do anúncio. → PERMISSOES_DE_GRUPO.md ("Pessoas do grupo e
  responsável").



- **D42 (adendo 2026-09-06) — A pessoa sem conta mora no quadro de membros;
  removê-la exclui os anúncios em nome dela, com auditoria.** O cartão do
  membro sem conta ganha a chave Pix editável (com histórico: chave, quem
  registrou, quando — `grupo_pessoa_pix_historico`), "vincular conta" e a
  lixeira; o painel "Pessoas sem conta" vira só formulário de cadastro.
  Excluir a pessoa marca `produto_venda.excluido_em` nos anúncios de que
  ela é responsável (somem das prateleiras; a linha fica) e
  `GET /grupos/:id/anuncios-excluidos` mostra para conferência. Por quê:
  a mesma pessoa aparecia duas vezes na tela (quadro + painel); o repasse
  pago para uma chave antiga precisa de prova de quem a cadastrou; e um
  anúncio em nome de quem saiu do grupo não pode continuar à venda, mas
  também não pode sumir sem rastro. → PERMISSOES_DE_GRUPO.md ("Pessoas do
  grupo e responsável").

- **D42 (adendo 2026-09-06) — O "de quem é" do anúncio tem histórico.**
  `produto_venda_responsavel_historico` guarda cada definição do
  responsável (na criação, explícita ou herdada da produção) e cada troca na
  edição, com o nome da pessoa na época, quem registrou e quando; eventos
  correspondentes entram no histórico geral do anúncio e a trilha aparece no
  modal de edição sob "De quem é". Por quê: o quinhão do split de uma venda
  segue o responsável vigente; sem trilha, uma troca depois da venda apaga a
  prova de quem era a dona quando o dinheiro entrou. Junto: o modal
  "Vincular produção" ganhou o seletor de responsável (antes enviava o valor
  de outro formulário e podia limpar o campo sem ninguém pedir).
  → PERMISSOES_DE_GRUPO.md ("Pessoas do grupo e responsável").
  **Adendo 2026-10-20 — anúncio de grupo é sempre de alguém.** Todo produto
  anunciado tem quem o produziu; "do grupo" não existe para anúncio (segue
  existindo para planta, produto artesanal e lançamento). Regra: pessoa
  escolhida no seletor → ela; senão a dona da produção vinculada; senão quem
  publicou (a pessoa do grupo vinculada à conta de quem anunciou). `null` no
  body vale como "automático", na criação e na edição (limpar volta para quem
  publicou). Nas Finanças do grupo, anúncio antigo ainda sem responsável
  gravado é mostrado como de quem publicou — a mesma regra que o repasse e a
  face "Minhas finanças" já usavam. Por quê: na jornada, a farinha da Maria e
  o feijão do José apareceram como "Feirinha da Esquina" nas Finanças do
  grupo. Dados: os 9 anúncios de grupo sem dona (2 criados pelo app, 7 do
  seed) receberam quem os publicou, com linha `herdado` na trilha; a rede de
  sementes ganhou suas pessoas (`garantirParaMembros`) para isso.
  **Adendo 2026-10-20 (2) — anúncio "do grupo", sem repasse.** Existe o
  produto que é do grupo mesmo (cesta coletiva, mutirão): `produto_venda.do_grupo`
  (opção "Do grupo" no seletor "De quem é" do anúncio, na criação, na edição,
  no vincular produção e no "trocar dono" das Finanças). Sem produtor: no
  split o subtotal dele vai inteiro para o grupo (`splits.grupo.proprio` +
  `proprios[]` por anúncio), fora da porcentagem e do rateio, sem favorecido,
  nada em Repasses; a visão Comissão mostra "Do grupo" como linha própria e a
  porcentagem incide só sobre os anúncios com produtor. Apontar uma pessoa
  desfaz; limpar sem `do_grupo` volta para quem publicou. Distinto de
  responsável NULL sem a flag (dado antigo = de quem publicou).
  → REGRAS_DO_MARKETPLACE.md §5.

- **D44 — Proveniência do anúncio é N:N (2026-09-06).** Um anúncio pode
  apontar mais de uma atividade ao mesmo tempo (o plantio, a colheita e a
  fabricação de onde o produto veio). `produto_venda.atividade_id` (+
  `vinculado_por/em`) morre; nasce `produto_venda_atividade` (produto,
  atividade, quem vinculou, quando; único por par). API: `atividade_ids[]` é o
  conjunto completo (`atividade_id`, um só, segue aceito); a resposta traz
  `atividades[]` + `atividade_ids[]`. Vincular promove cada atividade a
  public; cada vínculo vira um slide no card do produto; a edição grava um
  evento por vínculo adicionado/removido. Responsável herdado (D42) vale a
  primeira atividade escolhida que tenha dona; Minhas finanças atribui a
  venda à primeira atividade com espécie e soma os gastos de todas as cadeias.
  Por quê: a fabricação (farinha) não conta a história inteira sem o plantio
  e a colheita, e a cadeia por `origem` só existe quando quem cadastrou
  encadeou — vincular os três é o caminho que a agricultora entende. Dado
  existente migra por `migracao_produto_venda_atividades.sql` ANTES do rebuild
  (mesmo ritual do D41). → PERMISSOES_DE_GRUPO.md, ATIVIDADE_UNIFICADA.md.

- **D45 — Foto é normalizada no servidor antes de guardar (2026-09-06).**
  `ImageService.createImage` passa toda foto pelo `sharp`: gira pelo EXIF,
  reduz o lado maior a **1600 px**, reencoda em **JPEG 80**, descarta
  metadados, fundo branco onde havia transparência. Só essa versão vai para
  o R2, para o SightEngine e para `imagem.file_size/mime_type`. O teto do
  multer sobe de 3 MB para 10 MB (segurança do original em trânsito); as
  paredes de 3 MB do front sobem junto. A redução no navegador
  (`comprimirParaUpload`, agora compartilhada por Mercado e plantas) segue
  como economia de dados, não como regra. Comprovantes ficam fora (PDF,
  legibilidade). Por quê: foto de feira é vista em card de celular; 3 MB por
  foto era 10× o armazenamento e o tráfego necessários, e a regra de tamanho
  só no cliente não é garantia — qualquer cliente gravava o original. Fotos
  antigas não mudam (reprocessar o acervo fica como rotina futura, se valer).
  Junto: o handler de erro do multer estava registrado antes do router e
  nunca rodava — "arquivo grande" virava 500 sem motivo.

- **D43 — Entrar com Google (2026-09-04).** Botão oficial do Google Identity
  Services na tela de login; `POST /auth/google` verifica o ID token e resolve
  a conta pelo e-mail **verificado** (existente → entra; cadastro por senha
  nunca confirmado → valida e entra; inexistente → cria já validada, sem
  senha). O restante do login é o mesmo da senha (sessão, aparelho,
  limitador, 2FA, aceite dos termos). Por quê: quase todo Android já tem
  conta Google; tira senha e link de verificação do caminho de quem tem baixa
  maturidade digital. Junto: páginas públicas `/privacidade` e
  `/termos-de-uso` (exigidas pela LGPD e pela tela de consentimento do
  Google; mostram a versão publicada em /admin/termos). Ligar = criar o ID
  do cliente no Google Cloud e preencher `GOOGLE_CLIENT_ID` (API) e
  `VITE_GOOGLE_CLIENT_ID` (front). → docs/LOGIN_COM_GOOGLE.md.

## Renda além da assinatura (acrescentado 2026-09-14)

- **D46 — Serviços e capacidades além da mensalidade (2026-09-14). SUPERADA
  por D78 (2026-11-01): o serviço é gratuito.** Registrava que a renda da
  plataforma viria de serviço pago por instituição (implantação, prestação
  de contas em PDF, capacitação de gestoras, instância própria para órgão
  público, documentação PNAE/PAA) e nunca de reputação, destaque ou venda
  de dados agregados ("o grupo dá o dado com consentimento, a plataforma não
  cobra"). A recusa à venda de dados continua valendo; o resto saiu com a
  cobrança. Os números e a análise de carreira ficaram fora do repositório
  público.

## Boca a boca: link com prévia (acrescentado 2026-09-15)

- **D47 — Compartilhar com prévia; página do anúncio segue exigindo login
  (2026-09-15).** O canal de venda que combina com o público é o boca a boca
  com link no WhatsApp da vendedora, não tráfego que "o site traz". Para o
  link funcionar ele precisa aparecer com foto, título e preço, e o app, por
  ser SPA, mostrava só "Feirinha Top". Construído: botão "Compartilhar" nas
  três páginas públicas (anúncio já tinha; vitrine da pessoa e do grupo
  ganharam), com texto pronto junto do link; rotas `/previa/*` na API com
  as tags Open Graph, mesmo portão da vitrine pública; proxy que reconhece
  o robô (plugin do Vite na dev, `@robos` no Caddy do VPS). **Decisão
  deixada em aberto:** `/produto/:id` continua atrás do login (o roteador
  guarda o destino e devolve o comprador ao anúncio depois de entrar). Abrir
  o anúncio a deslogados aumentaria a conversão do link, mas a página carrega
  compra, endereço e conversa; é mudança de produto a decidir com o grupo,
  não efeito colateral desta. → EXPLICADOR 7.1, previaLink.test.ts.

## Estoque de grupo: rastro e trava do atraso (acrescentado 2026-09-16)

- **D48 — Repasse atrasado suspende o grupo como vendedor; todo ajuste de
  estoque deixa rastro (2026-09-16).** Ao escrever a suíte de estoque do
  grupo (`estoqueGrupo.test.ts`, 6 casos) apareceram dois buracos. (1) A
  trava de 2026-09-07 era só do anunciar: com quinhão vencido há mais de 30
  dias, o grupo continuava vendendo o que estava no ar e podia editar +
  re-aprovar para "renovar" o anúncio sem pagar ninguém. Agora a trava é do
  grupo inteiro enquanto vendedor: anunciar e aprovar recusam (mensagem com
  valor e favorecidos, para quem gere), a vitrine esconde e o checkout recusa
  (mensagem ao comprador sem valores — a dívida do grupo não é assunto dele).
  Pedido já feito segue; editar segue (a edição derruba o endosso e é a
  re-aprovação que trava). Por quê: a obrigação com quem já produziu vale
  mais que a venda seguinte, e "os anúncios no ar continuam" era uma porta
  larga demais. (2) Reduzir estoque não deixava rastro nenhum no histórico
  (só a reposição, por dedução das unidades criadas, e só depois de 1
  minuto). Agora todo ajuste — absoluto, reposição, retirada — grava
  `estoque_adicionado` / `estoque_removido` com o delta, o rótulo da variante
  e quem fez. → PERMISSOES_DE_GRUPO.md (Repasses), EXPLICADOR 7,
  TESTE_MANUAL_ESTOQUE_DE_GRUPO.md.

## Cobrança: mês de teste do avulso (acrescentado 2026-09-17)

- **D49 — Vendedor avulso ganha um mês de teste; o relógio começa no
  primeiro anúncio publicado (2026-09-17).** Não é plano grátis (o D40 segue:
  sem faixa gratuita, R$75/mês anunciado desde o primeiro dia) — é teste com
  prazo, o modelo comum de assinatura e o mesmo espírito do piloto gratuito
  com preço avisado. Regras: (1) o mês conta a partir do primeiro anúncio
  publicado, não do cadastro — quem cria conta na entressafra não queima o
  teste à toa; (2) um teste por CPF, nunca por e-mail — a identidade aprovada
  (2026-08-23) já resolve isso, então o teste só começa DEPOIS da identidade
  aprovada; (3) sem cartão e sem cobrança automática — Pix manual como sempre;
  ao vencer, os anúncios PAUSAM (mecanismo que já existe), nada some;
  (4) o preço e a data do fim ficam visíveis o tempo todo. Por quê: o freio
  real ao avulso é o concorrente gratuito (catálogo do WhatsApp Business),
  e um mês para sentir o app custa R$75 de receita, não um risco novo — o
  risco de golpe (anunciar, enganar, sumir sem pagar) é o mesmo de hoje e já
  está atrás da fila de identidade. Mesma conversa, sem virar decisão:
  identificar o vendedor não é freio (todo marketplace exige), o gargalo é a
  revisão MANUAL — automatizar a checagem de CPF fica para 2027, junto do
  CNPJ. Nada a construir agora: cobrança só existe em 2027; quando a
  `assinatura` (D35/D40) for ligada, o teste entra como estado inicial dela.
  → MONETIZACAO.md (a atualizar ao ligar a cobrança), D40, D47.
- **D50 — A data do piloto é consequência do portão de segurança, não uma
  meta (2026-09-17).** Os cursos (Solyd + Hackers do Bem) vão até perto do
  fim de 2027 e a avaliação de vulnerabilidades tem de ser feita COM CALMA
  depois deles; entregar sem isso é irresponsável. Então "M1 em jul–set
  2027" deixa de ser data e vira "quando o portão fechar", provavelmente em
  **2028**; a âncora de plantio não prende (hortifrúti vende todo sábado,
  correção de 2026-07-09). Portão em seis itens: módulo web do curso
  concluído (Android NÃO é pré-requisito, o sistema é web); avaliação
  própria sem pressa, com relatório em `docs/relatorios/` e achados +
  correções + reteste em `docs/ACHADOS_DE_SEGURANCA.md`; passada com
  ferramentas livres (ZAP, Semgrep, npm audit, Trivy); revisão trocada com
  colegas de curso; um backup restaurado de verdade; e o que já estava na
  lista (LGPD, termos, CNPJ, UX). Fora do portão, de propósito: pentest
  pago (não há orçamento — vira camada posterior, com grupo pagando) e
  "todas as certificações" — a lista é fechada: certificado do curso,
  Hackers do Bem, SYCP e SYAP, nada mais. Por quê: certificação prova
  competência; diligência é o caderno de achados mantido, e é isso que a
  LGPD pede (medidas documentadas proporcionais ao risco). O portão não
  cresce: item novo desloca um dos seis. Contato com a artesã e a liderança
  continua enquanto o portão está aberto; só dado real do grupo espera.
  Os marcos de renda (RENDA_SOFTWARE_LIVRE_E_CARREIRA) andam um ano junto.
  → MVP_VALIDATION_STRATEGY.md §"Launch gate, not launch date",
  DELIVERY_ROADMAP.md §4, D18/D19, D34.
- **D51 — A nota fiscal avisa, não trava** (2026-09-26). Revisão do item (2)
  de D38: `marcar entregue/postado` **não bloqueia mais** quando a nota é
  exigida e falta. O pedido mostra a vendedor e comprador o aviso "a lei
  exige nota fiscal nesta venda" (motivo: perfil, comprador CNPJ, Correios,
  pedido do comprador), a baixa segue e o servidor grava o evento
  `entregue_sem_nota` com o motivo — a evidência de que a plataforma avisou.
  No app: "Separado" e a fila de entregas não retêm mais o pedido; o lembrete
  matinal vira lembrete de fato (sem "não pode ser marcado como entregue").
  Por quê: (a) a trava era fiscalização sem poder — a entrega/postagem já
  tinha acontecido no mundo físico, o bloqueio só prendia o registro e
  irritava a vendedora; (b) a postura que protege a Feirinha é a de
  intermediária que informa, não a de controladora — bloquear a entrega até
  cumprir obrigação fiscal é "controlar elementos essenciais da operação",
  o critério que puxa uma plataforma para a responsabilidade tributária da
  LC 214/2025; (c) a obrigação de emitir é do vendedor (Termos 4.3), e o que
  torna isso defensável é o aviso registrado, não o bloqueio. Mantidos:
  perfil fiscal, cálculo de exigência, anexar chave/arquivo, "quero nota",
  CSV. Congelado: nada de emissão, SEFAZ ou parceiro emissor. Confirmar com
  contador em 2027 se Correios para pessoa física aceita declaração de
  conteúdo em vez de nota (ajuste de uma linha em `motivoNota`).
  → NOTA_FISCAL.md, D38, TERMOS_E_PRIVACIDADE.md §4.3.

## Repasse do grupo: dia definido, escada de cobrança, contestação (acrescentado 2026-10-03)

- **D53 — O grupo escolhe o dia do repasse; o atraso conta dele; quem recebe
  é avisado e cobra; comprovante recusado reabre a dívida (2026-10-03).**
  Pergunta de origem: "posso ser responsabilizada se um produtor deixar de
  receber e o grupo continuar recebendo?". A resposta jurídica (não é parecer)
  é que quem deve é o grupo — mas a exposição residual da plataforma vem de
  **saber e não agir** e de **prometer o que não faz**. Daí o conjunto:
  (1) **Dia do repasse** obrigatório por grupo (`repasse_ciclo` semanal/mensal
  + `repasse_dia`, Configurações do grupo): cada venda liberada VENCE no
  primeiro dia de repasse a partir da liberação (`utils/repasseCiclo.ts`,
  São Paulo). Sem ciclo o grupo não anuncia nem aprova (`exigirCicloDefinido`);
  os anúncios no ar seguem. A regra passa a ser do grupo, declarada por ele —
  a plataforma só aplica (postura de intermediária que informa, D51).
  (2) **Tolerância de 15 dias** depois do vencimento (`ATRASO_DIAS`, era 30
  contados da liberação): o grupo já teve o ciclo inteiro. Pior caso com ciclo
  mensal: ~45 dias sem o produtor receber (era 30; a opção de 30 dias de
  tolerância daria ~60). (3) **Escada de cobrança** diária às 9h a quem cuida
  do financeiro, cada degrau uma vez por vencimento: V-2, V, V+7, V+12 (3 dias
  antes do bloqueio); V+15 bloqueia (D48). O produtor com conta é avisado no
  dia do vencimento (`quinhao_vencido`), no bloqueio (`quinhao_atrasado`) e
  lembrado de **confirmar** o lote aos 2 e 7 dias do registro — a confirmação
  é a prova de que o dinheiro chegou. Nada diário: aviso diário ensina a
  ignorar. (4) **E-mail** em todo aviso de repasse, ligado por padrão (execução
  dos termos), com link de descadastro assinado por categoria
  (`usuario_email_opt_out`, `EmailAvisoService`); sem `EMAIL_VERIFY_SECRET`
  não sai e-mail nenhum (sem "parar de receber" seria spam). (5) **Link
  direto**: o aviso abre a face certa e o lote certo
  (`/repasses?face=meus|grupo&lote=`); produtor com lote aberto já vê o
  diálogo de confirmação; o login preserva o destino. (6) **Comprovante
  recusado sem confirmação = lote contestado**: a linha do ledger deixa de
  contar como paga, o quinhão volta às pendências com o MESMO vencimento (o
  atraso volta junto), e pagar de novo MOVE a linha para o lote novo (a UNIQUE
  por compra+favorecido impede a dupla). Antes, um lote com comprovante falso
  destravava a venda. (7) **O "i" da tela de Repasses** (`politica()`): dia,
  próximo vencimento, tolerância, quem responde hoje (criador + financeiro/
  gerenciar, com quem concedeu), histórico de gestoras (`historicoGrants`,
  concessões e revogações), e QUANDO cada aviso sai — tudo gerado das mesmas
  constantes que disparam os avisos (`ESCADA_COBRANCA`,
  `LEMBRETES_CONFIRMACAO`): a tela nunca descreve um aviso que o código não
  manda. Abre sozinho na primeira visita por grupo. O convite com
  financeiro/gerenciar já diz o que a pessoa assume. Termos 7.4–7.8.
  Testes: `repasseCiclo.test.ts`, `grupoRepasseEscada.test.ts`,
  `emailAviso.test.ts`; `grupoRepasseAtraso`/`estoqueGrupo` ajustados ao
  relógio novo. Migração: `banco_de_dados/migracao_2026-10-03_d53_dia_do_repasse.sql`.
  → PERMISSOES_DE_GRUPO.md (Repasses), EXPLICADOR 7, TERMOS_E_PRIVACIDADE.md
  §7, TESTE_MANUAL_REPASSES_DE_GRUPO.md, D48, D51.

- **D54 — Aceite dos termos: um clique, sem "revogar", conferido com cache
  (2026-10-06).** Pergunta de origem: "um link na tela de login dizendo que ao
  usar a pessoa concorda não basta?". Não: isso é *browsewrap*, e o que a
  plataforma precisa provar numa disputa (nota fiscal do vendedor, Termos 4.3;
  responsabilidades do grupo, 7.4–7.8; reembolso) é que AQUELA pessoa aceitou
  AQUELA versão — CDC art. 46 (oportunidade de conhecer o conteúdo) e LGPD
  art. 8 §1 (ônus da prova é do controlador). Fica o *clickwrap* com versões,
  carência de 30 dias e evidência (IP, navegador, SHA-256 do texto). O que
  saiu: (1) **dois aceites viraram um** — `POST /terms/sign` recebe
  `termosId` e/ou `politicaId` e grava, numa transação, uma linha por
  documento (a prova continua por documento e por versão; a política é
  documento de transparência, LGPD art. 9, e não precisava de clique
  próprio). A tela `/termos` mostra os dois textos e um botão; numa versão
  nova de um documento só, só aquele vai no pedido. (2) **Sem "revogar
  aceite"**: revogar era "parar de usar" com um botão; quem não quer mais os
  termos apaga a conta (`DELETE /auth/me/dados`). O histórico append-only e
  as linhas revogadas antigas continuam em `/terms/my-docs`. (3) **Cache do
  resultado positivo** no `sessionAuth` (`TermsService.consentPendente`,
  5 min, por usuário): a conferência rodava QUATRO consultas em toda
  requisição autenticada. Só o "em dia" é guardado — um "deve" é sempre
  recalculado, então quem acaba de aceitar nunca fica preso num cache velho,
  mesmo com mais de uma instância; invalida por usuário ao assinar e para
  todos ao publicar. Seguro porque publicar dá 30 dias de carência à versão
  anterior: o positivo só vira negativo quando `data_limite` passa.
  (4) `middleware/consentCheck.ts` (`requireConsent`) apagado: importado e
  nunca montado desde MED-3. Testes: `terms.test.ts` (aceite único, evidência,
  cache, endpoints antigos 404), `revisaoSeguranca.test.ts`.
  → TERMOS_E_PRIVACIDADE.md, REVISAO_SEGURANCA_2026-10-06.md (MED-3), D38.

- **D55 — No Pix manual, o carrinho segura o pedido até o comprovante
  (2026-10-07).** Pergunta de origem, no QA do caminho do comprador: ao
  "Confirmar e gerar Pix" os itens sumiam do carrinho e um pedido "aguardando
  pagamento" aparecia em Compras feitas — mesmo que a pessoa só tivesse olhado
  o QR e fechado. Decisão: **enquanto não há comprovante, o pedido ainda é
  carrinho.** (1) `createFromCart` no modo manual **não apaga** as linhas do
  carrinho; no PSP continua apagando na transação (ali o pagamento é
  automático). (2) **Reserva aberta** = pedido `pending`, Pix manual, sem
  comprovante, cobrança válida. "Finalizar com PIX" de novo com as MESMAS
  linhas (mesmo endereço, frete e lente) **devolve a reserva existente, com o
  mesmo txid** — não há segundo Pix do mesmo pedido, que era o motivo original
  de apagar o carrinho no servidor. Linhas diferentes **cancelam a reserva
  antiga** na mesma transação (unidades voltam, evento `cancelar` com ator =
  comprador e nota "Pix refeito a partir do carrinho", **sem notificação**: o
  vendedor não tinha nada a fazer com ela) e criam a nova. O teto de pedidos
  pendentes ignora as reservas que o próprio checkout substitui. (3) As
  linhas saem do carrinho em `anexarComprovante` e também em `markPaidByTxid`
  (baixa pelo extrato quando o comprovante veio só pelo WhatsApp). (4) O
  "disponível" que o comprador vê no carrinho (`CarrinhoService`) soma as
  unidades livres às **reservadas para ele** numa reserva aberta — sem isso,
  reservar 3 de 3 zerava o stepper da própria linha. (5) Front: Compras feitas
  **esconde** reservas abertas (`pix.chave` preenchida + sem comprovante); o
  modal do Pix avisa "os itens continuam no carrinho até você anexar o
  comprovante"; anexar ressincroniza o carrinho. A API `/compras/minhas`
  **continua devolvendo** as reservas — a share sheet do Android procura ali
  o pedido para anexar o comprovante. O estoque segue reservado desde o
  primeiro Pix (expira como antes, `expirarPedidosNaoPagos`); para o vendedor
  nada muda em Vendas feitas. Testes: `pagamentoManual.test.ts` ("o carrinho
  segura o pedido até o comprovante"). → PAGAMENTO_MANUAL.md, D37.

- **D56 — Comprovante falso não trava mais o estoque: freio automático,
  moderação enxerga o comprovante, vendedor bloqueia (2026-10-07).** Pergunta
  de origem: "se uma pessoa de má fé mandar comprovantes falsos em várias
  compras zerando o estoque, ela quebra o sistema". Quebrava: o teto de
  pedidos pendentes excluía quem tinha comprovante (anexar qualquer imagem
  tirava o pedido da conta); o pedido com comprovante só saía pela recusa do
  vendedor + 48h, e o reenvio zerava o relógio — uma conta prendia o estoque
  para sempre; suspender não soltava o estoque; a moderação não via o
  comprovante (proxy só para comprador/vendedor) nem chegava ao pedido pela
  denúncia (texto solto). Cinco camadas: (1) **freio automático** —
  `assertLimitePedidosPendentes` conta TODO `pending`; **terceira recusa
  cancela** (`MARKETPLACE_MAX_RECUSAS_COMPROVANTE`=3); **quarentena de
  compra** (`usuario.compra_bloqueada_*`) automática com 2+ vendedores
  distintos recusando em 30 dias — não fecha pedido novo (checkout e compra
  avulsa 403), pedidos com recusa cancelados, aviso sem a palavra "golpe",
  reversível só pela moderação; **suspensão cancela os pendentes**
  (`cancelarPendentesDoComprador`, require tardio para não ciclar
  user↔marketplace). Automático só o que é reversível; banir fica com gente.
  (2) **visibilidade** — alerta `comprador_em_quarentena` no painel; aba
  "Comprovantes recusados" com estado da conta e botões Quarentena/Suspender
  (motivo obrigatório); `getComprovanteArquivo` abre para moderacao/gerenciar
  e seguranca/* com `admin_action_log` `ver_comprovante_pix` (LGPD: acesso
  restrito, com finalidade e rastro). (3) **canal** — `denuncia.compra_id`
  (contexto, não alvo; só parte do pedido anexa) e a fila da moderação mostra
  pedido + histórico de comprovantes (`ComprovantesPix`); botão "Denunciar
  comprador" também no pedido pendente. (4) **termos** — cláusula 3.10 e
  12.2 em `banco_de_dados/termos_de_uso.md` (comprovante é declaração;
  quarentena, cancelamento automático, suspensão com acesso da moderação ao
  comprovante; bloqueio pelo vendedor; números fora dos termos) — **falta
  publicar em /admin/termos** para virar aceite. (5) **vendedor bloqueia** —
  `compra_bloqueio_comprador` (pessoa OU grupo; um vigente por par; revogável):
  nasce no "não confere" com "bloquear", cancela SÓ os `pending` do par
  (nunca pago), abre a denúncia de golpe com o pedido, esconde os anúncios
  (`search` com `forUserId`), barra `setItem` e checkout; gerencia em
  Perfil/Grupo → Compradores bloqueados. Fora: filtro no feed não autenticado
  (sem viewer não há o que esconder), poda de comprovantes (D17), e-mail de
  aviso. Testes: `pagamentoManual.test.ts` ("freios contra comprovante falso"),
  7 casos. SQL: `migracao_2026-10-07_d56_antifraude_comprovante.sql`.
  → PAGAMENTO_MANUAL.md §6, COMPROVANTE_PIX_RECUSA.md, D37, D55.

- **D57 — Apagar a conta tem 30 dias de arrependimento; dados fiscais ficam
  6 anos; logs de acesso, 2 anos (2026-10-10).** Decisão da operadora ao
  revisar a Política. (1) **Carência**: `DELETE /auth/me` passa a registrar
  o pedido (`usuario.exclusao_solicitada_em`), encerrar as sessões, tirar os
  anúncios da vitrine (`bannedSellerIds` inclui quem pediu) e avisar por
  e-mail com a data; o `sessionAuth` devolve `ACCOUNT_DELETION_PENDING` fora
  das rotas de conta, e o app leva à tela `/conta-em-exclusao` ("Manter minha
  conta" → `POST /auth/me/exclusao/cancelar`). A varredura diária
  (`ContaExclusaoService`) chama `UserService.deleteUser` quando o pedido
  completa 30 dias (`CONTA_EXCLUSAO_CARENCIA_DIAS`). Por quê: um toque errado
  ou um dia ruim não pode custar o caderno de finanças de uma produtora; o
  padrão de mercado é 14–30 dias. (2) **Fiscal, 6 anos**: `deleteUser` grava um
  retrato final de cpf/cnpj/razão social/MEI/IE/perfil em
  `cadastro_fiscal_historico` (motivo `exclusao_de_conta`) e ZERA as colunas
  vivas — o CPF tem índice único (`uq_usuario_cpf`), e manter a coluna
  impediria a pessoa de se cadastrar de novo por 6 anos. Os retratos nos
  pedidos já ficavam. A mesma varredura apaga o histórico fiscal de contas
  excluídas há mais de 6 anos. Por quê: CTN arts. 173/174
  (cinco anos contados do exercício seguinte) e CDC art. 27 — a LGPD permite
  guardar para cumprir obrigação legal (art. 16, I). (3) **Logs, 2 anos**:
  `SECURITY_LOG_RETENTION_DAYS` e `ADMIN_AUDIT_RETENTION_DAYS` passam de
  90/365 para 730. Por quê: fecha a pendência do Marco Civil (art. 15, seis
  meses) com folga, sem esperar o CNPJ. Textos: Termos 15, Política 5.
  (4) **Mesmo CPF, conta nova, sem herança automática**: o retrato fiscal
  retido não se liga a uma conta nova só porque o CPF bate — quem sabe o CPF
  de alguém não pode "virar" essa pessoa. A fila de identidades da moderação
  mostra "conta apagada com o mesmo CPF/CNPJ" e, SÓ depois de aprovar o
  documento, oferece "Vincular histórico" (`usuario.conta_anterior_id`,
  único por conta apagada, auditado em `admin_action_log`). A conta nova
  passa a ver o cadastro fiscal e os pedidos da antiga em Perfil → "Conta
  anterior" e em "Baixar meus dados". Política 5.8.
  (5) **Trilha própria** (`conta_exclusao_historico`, append-only, FORA da
  poda de logs): pedido, cancelamento, execução, retrato fiscal retido (só
  "tem CPF/CNPJ", nunca o número), vínculo (evento nas duas contas, com o
  moderador e o IP) e purga. Botão "Histórico de exclusão e recuperação" na
  fila de identidades abre a trilha. (6) **Conta suspensa não entra**: o
  login por senha não conferia `banned` (só o validateSession derrubava a
  sessão na chamada seguinte); agora `login` e `loginComProvedor` recusam
  depois de conferir a senha (para não virar oráculo de existência) e
  `suspender` encerra as sessões abertas na hora — uma conta invadida e
  suspensa morre de vez.
  Migrações: `banco_de_dados/migracao_2026-10-10_exclusao_de_conta_30_dias.sql`,
  `migracao_2026-10-10_conta_anterior.sql`,
  `migracao_2026-10-10_conta_exclusao_historico.sql`.
  Testes: `contaExclusao.test.ts`, `userService.test.ts`.
  → TERMOS_E_PRIVACIDADE.md, D54.

- **D58 — Versão nova dos Termos/Política exige aceite na hora; a tolerância
  de 30 dias saiu do portão (2026-10-10).** Ao testar a publicação, a
  operadora publicou uma versão nova e o app não pediu aceite: o aceite da
  versão anterior seguia valendo pelos 30 dias de `data_limite` (D54). Ela
  decidiu o contrário: "exija o aceite dos novos termos". Agora
  `getUserConsentStatus` só considera em dia quem assinou a VERSÃO VIGENTE;
  `data_limite` continua sendo gravado, mas só como informação no histórico.
  Em `/admin/termos`, publicar recarrega o navegador em `/termos?redirect=`
  e a pessoa aceita antes de voltar para publicar o outro documento. Termos
  16.1 reescrito. Testes em `terms.test.ts` invertidos para a regra nova.

- **D59 — Chat interno removido; a conversa do pedido vai pelo WhatsApp, e
  comprar exige o WhatsApp do comprador (2026-10-11).** A operadora avaliou
  que manter um mensageiro próprio era engenharia demais para quem não vai
  usar ("a maioria dos usuários não vai usar o mensageiro online"); a
  pré-venda já ia pelo WhatsApp desde 2026-10-05 e o chat estava congelado.
  Saíram `ChatModal`/`ChatIcon`/`ChatStore`, as rotas `/auth/conversas*`,
  `chatService`, as tabelas `conversa`/`mensagem` e as colunas
  `denuncia.mensagem_id/conversa_id` (migração
  `migracao_2026-10-11_remocao_do_chat.sql`). No lugar: (1) a porta do
  carrinho (`EnderecoObrigatorioModal`) pede o WhatsApp junto do endereço
  quando a pessoa não tem número, e `CompraService.create/createFromCart`
  recusam a compra sem número (`assertCompradorTemWhatsapp`); (2) o pedido
  carrega `contato_whatsapp_vendedor` (número público do grupo, ou o número
  de quem vende) e `contato_whatsapp_comprador`, e os botões "Conversar com
  o vendedor/comprador" abrem o wa.me com o texto do pedido. O número do
  comprador é privado (`publico=false`) e só circula dentro do pedido. Custo
  assumido: a moderação deixa de ver a conversa em disputa — fica com
  comprovantes, linha do tempo e prints. Vendedor sem número não mostra o
  botão ao comprador (pendência: exigir número de quem vende ao anunciar).

- **D60 — Produção com tipo ÚNICO: acabou a escolha plantio / colheita /
  fabricação (2026-10-11).** A operadora: "as pessoas vão se atrapalhar com
  todos esses tipos. Coloque apenas produção." `atividade.tipo` passa a
  aceitar só `producao` (CHECK no banco; as 63 linhas da dev migradas por
  `migracao_2026-10-11_producao_tipo_unico.sql`); a validação e o rótulo da
  API (`atividadeRotulo.ts`) só conhecem "Produção" (+ `subtipo` livre entre
  parênteses, quando houver). Na tela "+ produção" não há seletor: data,
  quantidade + unidade, tempo trabalhado, lote, origem, descrição e fotos —
  os mesmos campos para tudo; taxa de germinação e "tipo de fabricação"
  saíram do cadastro (seguem editáveis só nos registros antigos que os têm).
  A aba "Plantios" da página da planta virou "Produções" e lista todas as
  atividades da planta. Proveniência nos cards: um só rótulo ("Ver
  produção") e um só ícone (folha). Custo assumido: o veredito ZARC saiu do
  detalhe da atividade — "dentro/fora da janela de plantio" só fazia sentido
  num plantio; as janelas continuam em "O que plantar". Finanças agrupa
  gastos por atividade como antes (um grupo por registro), só que todos com
  o rótulo "Produção".

## Pagamento: sem PSP, a plataforma não intermedeia dinheiro (acrescentado 2026-10-12)

- **D61 — A integração com a Efí saiu do código; o Pix manual é o único
  modo; a plataforma não é intermediadora financeira (2026-10-12).**
  A operadora: "retire toda a parte do Efí, já que vai ser tudo feito pelo
  Pix e a plataforma não vai ser intermediadora financeira. Use a confirmação
  de que o Pix chegou apenas para receber os pagamentos dos assinantes deste
  SaaS, e não para intermediar dinheiro dos produtores. Todo o dinheiro vai
  direto para eles via Pix." O D40 já dizia que o manual era permanente; a
  Efí sobrevivia "atrás de env" como opção. Opção que ninguém ligaria (ver
  `RESPONSABILIDADE_LEGAL_PLATAFORMA.md` §6: ligar o split `ledger` faria a
  plataforma virar facilitadora de pagamento perante o Bacen e marketplace
  que intermedeia perante o CDC) é código morto com custo jurídico latente.
  Saíram: `efiPixService` (cobrança dinâmica, split nativo, envio de Pix,
  reembolso pelo PSP, webhook `/webhooks/efi/pix`), o sandbox `EFI_FAKE` com
  o botão "Simular pagamento", a fila de **repasses da plataforma** no
  `/financeiro` (`repasseService`, rotas `/auth/financeiro/repasses*`) — não
  há o que a plataforma repassar quando ela nunca recebeu —, as colunas
  `usuario.efi_conta`, `grupo.efi_conta` e `pagamento_pix.split_config_id`
  (`migracao_2026-10-12_remocao_efi.sql`), as 11 variáveis `EFI_*` e a
  própria `PAGAMENTO_MANUAL` (não há mais o que ligar). Ficam: o BR Code
  estático para a chave do vendedor/grupo, o comprovante do comprador, a
  baixa do vendedor, a divisão informativa em `splits` (sempre `manual`), a
  janela do CDC (`liberacao_prevista`) como relógio do repasse interno do
  grupo e do arrependimento, e a tabela `repasse` (ledger do repasse
  grupo→pessoa). A **única** confirmação de Pix recebido pela plataforma é a
  da mensalidade de quem vende (`assinaturaService`: chave da plataforma,
  comprovante, operador confirma). Custo assumido: nenhum caminho automático
  de confirmação de pagamento de compra — é a baixa humana, por desenho.

## Postagem nos Correios: quem pagou, e o reembolso pelo grupo (acrescentado 2026-10-12)

- **D62 — Numa venda de grupo pelos Correios, a baixa pergunta quem pagou a
  postagem; do bolso do membro vira reembolso na tela Repasses (2026-10-12).**
  Antes, o frete dos Correios entrava na chave do grupo e quem postava pagava
  o balcão com dinheiro próprio sem o sistema registrar que o grupo lhe devia
  — o repasse de entrega recusava Correios de propósito ("só Delivery").
  Agora a baixa da postagem (fila de Entregas e workflow de Vendas feitas)
  pergunta **"Quem pagou a postagem?"** — *do meu bolso* ou *dinheiro do
  grupo* — e grava `compra.frete_custo_pago_por` ('membro' | 'grupo'), só em
  venda de grupo (a pessoal ignora: o frete já entrou na conta de quem
  postou). 'membro' entra na fila de Repasses do grupo como pendência de
  **reembolso**: papel `entrega`, valor = `frete_custo_real` (o que saiu do
  bolso, não o frete cobrado do comprador — a diferença fica com o grupo),
  favorecido = quem deu a baixa, mesma regra de um repasse de entrega por
  pedido; 'grupo' não gera nada. O Histórico de entregas mostra a resposta
  numa tag no card ("do bolso de Fulano" / "dinheiro do grupo"), soma o
  reembolso em "a repassar" e ganha chips para filtrar por quem pagou. Custo
  assumido: mais uma pergunta obrigatória na baixa dos Correios do grupo.

## Dicas de cultivo removidas (acrescentado 2026-10-12)

- **D67 — O card padrão de Produção e de Finanças é o ANÚNCIO (2026-10-16).**
  A operadora, olhando Finanças do grupo: "a farinha de mandioca artesanal
  está listada sob mandioca. Coloque apenas cards referentes aos anúncios,
  de tal forma que, por padrão, tenha apenas cards dos anúncios na parte de
  finanças e produção. Daí a pessoa pode adicionar produção". Até aqui
  Finanças agrupava por ESPÉCIE (a farinha, vinculada a uma produção da
  mandioca, caía em "mandioca") e Produção mostrava produtos artesanais mais
  uma seção de anúncios sem produção — telas que não batiam. Regras: (1) todo
  anúncio da lente é um card nas duas telas, com as produções vinculadas
  dentro (`GET /auth/produtos/producao`); o "+ produção" do card segue o
  caminho da D65; (2) o produto artesanal só tem card próprio quando não
  abastece anúncio nenhum — o criado pela D65 vive dentro do card do anúncio;
  (3) em Finanças, gasto, venda, hora e lançamento caem na linha do anúncio
  que a produção abastece, resolvido do vínculo mais direto ao mais largo:
  a própria produção → a planta dela → o produto artesanal → a espécie; o
  "+ gasto / + ganho" do card do anúncio grava `produto_venda_id`; (4) a
  linha de espécie não é mais semeada — só aparece para dado antigo sem
  anúncio que tenha item no período, e aí ainda lista as plantas e produções
  da espécie para o "trocar dono". Horas continuam só em espécie/produto.
  → `gastoService.ts` (resumo), `producaoDoAnuncioService.ts`,
  `ATIVIDADE_UNIFICADA.md`.

- **D66 — Sai o encadeamento origem → derivada das atividades (2026-10-16).**
  A operadora: "retire a origem e a derivada das atividades da produção. É
  overengineering". O `origem_id` nasceu com a D41 para ligar colheita →
  plantio → fabricação quando os três tipos existiam; com o tipo único (D60)
  toda atividade é "produção" e já se pendura na planta / no produto
  artesanal, que é o agrupamento que a tela mostra — a cadeia virou uma
  segunda árvore que ninguém olhava e que ainda carregava regras próprias
  (sem ciclo, mesma lente, herança de espécie, fechamento transitivo ao
  compartilhar com o grupo, dois degraus na herança de responsável e nos
  gastos por anúncio). Saem: a coluna e a FK, `PUT/DELETE …/origem`,
  `GET …/derivadas[/deleted]` (autenticado e público), as seções "Origem" e
  "Derivadas" do detalhe e o "+ produção derivada". O dado antigo é
  descartado pela migração (37 vínculos no dev, nenhum em produção). →
  `migracao_2026-10-16_remocao_origem_atividade.sql`, `ATIVIDADE_UNIFICADA.md`.

- **D65 — O anúncio sem produção aparece em Produção, e o "+ produção" dele
  já nasce vinculado (2026-10-16).** A operadora, caminhando a jornada da
  venda: "botar cada produto que aparece nas finanças na parte da produção,
  de tal forma que a pessoa apenas adiciona a atividade vinculada". Antes a
  pessoa pensava em dois lugares — cadastrava a produção em Produção e ia ao
  Mercado abrir o anúncio e "Vincular produção" num seletor; Finanças já
  denunciava a lacuna com a linha "produto do mercado" (anúncio vendido sem
  produção por trás, 2026-10-14). Mesmo raciocínio da D60: quem produz pensa
  "meu mel", que é o anúncio; produto artesanal é abstração nossa. Regras:
  (1) a tela de Produção lista, numa seção própria, os anúncios da lente
  sem nenhuma produção vinculada (`GET /auth/produtos/sem-producao`, mesma
  partição do `listMine` do Mercado); (2) o "+ produção" dessa seção envia
  `produto_venda_id` no `POST /auth/atividades`; a API acha o produto
  artesanal de alguma produção já vinculada ou **cria um com o título do
  anúncio** (mesma lente, mesma dona), pendura a produção nele e vincula pelo
  MESMO caminho do "Vincular produção" (`ProdutoVendaService.update`): a
  produção vira pública, o histórico do anúncio ganha o evento e, em anúncio
  do grupo, ele volta para a fila de aprovação como qualquer edição; (3) o
  formulário avisa antes de salvar que a produção nasce pública e que um
  produto com aquele nome passa a guardá-la; (4) depois da primeira produção
  o anúncio sai da seção e vive no card do produto — as duas telas passam a
  mostrar as mesmas linhas (a venda deixa "produto do mercado" e cai na linha
  do produto). Gerenciar o anúncio (vendedor, ou produtos/gerenciar no grupo)
  é conferido além de producao/gerenciar da lente; anúncio pessoal sob a
  lente do grupo (e vice-versa) é recusado antes de criar qualquer coisa. O
  modal do Mercado continua existindo para vincular uma produção a mais de um
  anúncio. Fora da lista de fechamento (congelamento de 2026-10-13); feito
  por decisão explícita da operadora no mesmo dia da ideia. →
  `producaoDoAnuncioService.ts`, `ATIVIDADE_UNIFICADA.md`.

- **D64 — Pix pelo Open Finance é a opção padrão de pagamento do pedido; a
  chave Pix com comprovante é a segunda (2026-10-13).** Por quê: a D61 tirou
  a plataforma do meio do dinheiro, e o preço foi a confirmação manual
  (comprovante do comprador, baixa de quem vende). A iniciação de pagamento
  pelo Open Finance confirma sozinha SEM intermediação: um iniciador
  licenciado pelo Banco Central dispara o Pix da conta do comprador direto
  para a chave de quem vende, e a plataforma só recebe o resultado. Custódia
  é o que define intermediação; confirmação não. Regras: o pedido nasce
  igual (cobrança manual com txid e chave); "Pagar pelo meu banco" cria uma
  iniciação (`pagamento_iniciacao`, append-only) e manda ao banco; o
  resultado (webhook assinado por HMAC, consulta, ou o simulador em dev) dá
  a baixa pelo MESMO caminho da baixa manual, com ator sistema e o E2E do
  Pix; recusa/desistência deixa o pedido pendente e a chave Pix visível;
  uma iniciação em curso nos últimos 30 min segura a expiração do pedido.
  Quem vende não precisa de nada além da chave Pix que já tem. Pré-condições
  reais: CNPJ e contrato com um iniciador (`OPEN_FINANCE_PROVEDOR=http`);
  até lá o banco de mentira (`fake`, nunca em produção) deixa a jornada ser
  caminhada. A plataforma segue sem conta de pagamento, sem split e sem
  saldo de terceiros. → `openFinanceService.ts`, `REGRAS_DO_MARKETPLACE.md`
  §6.

- **D63 — "Dicas de cultivo", revisor botânico, discussão por espécie e o
  perfil da espécie saem do sistema (2026-10-12).** A operadora: "desconfio
  fortemente que não vai ser usada" — e os dados concordam: zero dicas e zero
  discussões no banco em meses de uso, nenhum revisor jamais concedido. Era o
  resto do desenho de base botânica colaborativa abandonado em julho de 2026,
  com atrito alto para quem produz (declarar tipo de conhecimento, citar
  fonte), dependência de um papel a recrutar (agrônomos como revisores) e
  partida fria inevitável num piloto de dezenas de pessoas. Saem: a tela
  `EspecieProfile` e a sub-aba de Plantas, a rota `/perfil-especie`, as
  rotas `/auth/especies/:id/profile*` e `/auth/especies/:id/discussao*`, os
  services `especieProfileService` e `discussaoBotanicaService`, as tabelas
  `especie_dicas_cultivo` e `botanical_discussao`, a funcionalidade de
  plataforma `revisor_botanico` (matriz de grants, flag no login/`/auth/me`,
  script de concessão), a política de conhecimento tradicional
  (`API/docs/politica_conhecimento_tradicional.md`) e o link "ver perfil da
  espécie" no card da planta (`migracao_2026-10-12_remocao_dicas_cultivo.sql`).
  Fica o catálogo de espécies: busca, variedades, nomes populares e a
  unificação de duplicatas (`planta_admin`). A posição sobre conhecimento
  tradicional (Lei 13.123/2015) que a política registrava continua valendo
  como princípio: a plataforma não coleta nem publica conhecimento
  tradicional associado, porque não tem como verificar consentimento prévio
  informado. Custo assumido: nenhum lugar para quem quer explicar como
  cultivar — o grupo do WhatsApp e o YouTube já fazem isso melhor.

## Confirmação automática pelo banco de quem vende (acrescentado 2026-10-21)

- **D68 — A vendedora (ou o grupo) pode ligar a PRÓPRIA conta com API Pix e
  ter os pedidos confirmados pelo banco; a plataforma segue sem receber
  dinheiro (2026-10-21).** A operadora perguntou se dava para "cadastrar uma
  conta Efí para receber a confirmação dos Pix automaticamente sem
  intermediação financeira do aplicativo", e depois: "escolher o banco mais
  abrangente e mais barato e orientar quem queira a confirmação automática a
  abrir uma conta naquele banco". Dá, e é o oposto do que saiu na D61: lá a
  conta era da plataforma (split, envio, repasse — custódia); aqui as
  credenciais são da vendedora, criadas no painel do banco dela, e só criam
  e leem cobranças na conta dela. A API Pix é padrão do Banco Central, então
  o núcleo é agnóstico (`clienteApiPix.ts`) e cada banco é um perfil
  (`perfisBanco.ts`); a Efí entra primeiro por ser a única com API para
  pessoa física (Efí Pro), e o guia da tela ensina a abrir e a criar a
  aplicação SEM a permissão de enviar Pix. Precauções: credenciais cifradas
  (`COFRE_CHAVE` fora do banco de dados), ativação recusa escopo que mova
  dinheiro, senha para salvar/ativar/remover, webhook como gatilho com
  reconsulta no banco antes da baixa, varredura e consulta sob demanda como
  redundância, banco fora do ar cai no estático. Entra como terceiro caminho
  atrás do Open Finance e da chave com comprovante, para quem vende com
  frequência. Custo assumido: a plataforma guarda credenciais de terceiros
  (daí o cofre) e orienta a abrir conta num banco específico — registrado
  como recomendação com o porquê, não como exigência do sistema.
  → `docs/CONFIRMACAO_AUTOMATICA_PIX.md`, `REGRAS_DO_MARKETPLACE.md` §6.

## Afiliação: a Feirinha vende a própria assinatura pelo seu grupo (acrescentado 2026-10-23)

- **D69 — O primeiro grupo servido é o da própria Feirinha; a assinatura é o
  produto; quem indica pelo link recebe 1/3 de cada mensalidade paga; livro
  aberto no financeiro do grupo (2026-10-23).** A operadora propôs: "o
  primeiro grupo a ser servido for na verdade o grupo da própria empresa,
  contabilizando as vendas como produto e a venda dos produtos for a venda da
  assinatura, a cada pagamento, marcada como venda daquele usuário que faz
  parte do grupo; aí eu faço os repasses com o quinhão toda semana ou todo
  mês; a venda do software é feita por um link que identifica o vendedor".
  Motivo dito: "no começo vai ser só nós duas e eu aprendendo como fazer o
  site funcionar e aprendendo a lidar com parceria honesta no trabalho". É
  dogfooding da jornada de grupo com dinheiro real e cabe na onda 1 (lente de
  grupo interna). Regras fixadas: **1/3 para quem indicou, 2/3 para a loja**
  (percentual do grupo = 66,67; congelado por venda; vale para todas as
  mensalidades da conta/grupo indicado enquanto ativas); a vendedora **não
  faz atendimento** nem representa a empresa; contrato de afiliação não
  exclusivo, sem meta, encerrável por qualquer parte, com aceite por versão;
  **a primeira indicação vale** e ninguém indica a si nem o próprio grupo;
  mensalidade sem indicação válida fica inteira com o grupo; pró-labore e
  custos lançados como gastos do grupo (jeito de cooperativa, não forma
  jurídica). Pendentes da operadora: contador (comissão a PF com RPA vs. nota
  de MEI/PJ), fundo de reserva desde o primeiro mês, revisão do acordo de
  renda quando entrar um terceiro vendedor ou ~10 grupos pagantes. Como
  funciona: link `/?v=@slug` guardado 30 dias no app e enviado no cadastro,
  no Google e na criação de grupo; cada assinatura paga vira uma **venda
  interna** (compra paga e entregue, sem frete, liberação imediata) de um
  **anúncio interno** do grupo da plataforma (`GRUPO_PLATAFORMA_ID`), fora
  do Mercado e sem página; o split normal congela o quinhão e o repasse corre
  nos lotes do grupo. → `docs/CONTRATO_AFILIACAO.md`,
  `docs/PERMISSOES_DE_GRUPO.md`, `REGRAS_DO_MARKETPLACE.md` §5,
  `migracao_2026-10-23_afiliacao.sql`.

## Lançamento em três ondas (acrescentado 2026-10-23)

- **D70 — O lançamento sai em três ondas: (1) só a lente de pessoa, para
  clientes; (2) a lente de grupo no ar só para o grupo da própria Feirinha,
  com a operadora e a parceira como membros; (3) grupos abertos para
  clientes (2026-10-23).** A operadora questionou lançar as duas lentes de
  uma vez: "preciso ver a jornada de cada tipo de usuário [...] não tenho
  noção de como funciona o atendimento ao cliente, nem do trabalho de manter
  a versão prod online [...] lançar ambos vai contra o princípio de MVP e
  iteração". E fechou a forma: "a segunda versão do aplicativo vai ser a
  versão com o grupo Feirinha Top rodando comigo e a minha amiga como
  membros para testar e validar várias funcionalidades do grupo".
  **Onda 1 — pessoa.** Vender, comprar, Pix, entrega, perfil. Criar grupo
  travado no servidor; a aba Grupos some ou diz "em breve". O objetivo é
  aprender a operar (atendimento, produção no ar), não validar receita: a
  pessoa sozinha contra WhatsApp + caderno é a proposta mais fraca, e pouca
  conversão a R$75 não é veredito do produto. Clientes escolhidos à mão,
  sem divulgação pública (regra de outubro do @feirinha.top).
  **Onda 2 — o grupo da Feirinha.** A lente de grupo liga, mas a trava de
  criar grupo continua para todo mundo, com exceção do grupo da plataforma
  (`GRUPO_PLATAFORMA_ID`). Operadora e parceira vivem a jornada de grupo com
  dinheiro real pela D69 (venda da assinatura pelo link, quinhão, lotes de
  repasse, prestação de contas, Minhas finanças, horas, anúncio interno e
  fila de aprovação). O que a onda 2 **não** valida, e fica para as jornadas
  da onda 3: membro sem conta, produção compartilhada por outra pessoa,
  membro que sai ou é removido, moderação de anúncio alheio.
  **Onda 3 — grupos para clientes.** Abre criar grupo; segunda rodada menor
  de pentest, só sobre o que abriu; episódios 19–20 do canal.
  Cursos e pentest acompanham cada onda: episódios 16–18 e pentest da
  superfície de pessoa (conferindo que os endpoints de grupo estão fechados)
  na onda 1. O código de grupo já construído fica no repositório, adormecido
  onde não estiver ligado — não se desfaz nada. Pendente de código: a trava
  de criar grupo com a exceção da plataforma. → memória do projeto
  (`lancamento-em-ondas-2026-10-23`), `docs/AFILIACAO_PASSO_A_PASSO.md`, D69.

- **D71 — Cupom de quem vende a Feirinha: preço de tabela e preço com cupom
  para sempre; a vendedora recebe a parte dela em cada mês pago enquanto o
  cliente paga e enquanto ela estiver no grupo; aba "Indicações" (2026-10-24).**
  A operadora propôs: "o preço é R$ 99,00, mas se for com cupom de desconto, é
  R$ 75 e daí o vendedor tem comissão vitalícia de R$ 25,00", e decidiu: a
  comissão **não** continua se a pessoa sair do grupo; o desconto vale **para
  sempre**; o cupom vale **também nos planos de grupo**. Como ficou: (1) **dois
  preços** em `PLANOS` — tabela 99 / 462 / 792 / 1.188 e com cupom 75 / 350 /
  600 / 900 (os valores da D40; a tabela é a D40 × 99/75, mantendo as
  proporções entre faixas); (2) **um cupom por vendedora** (`cupom_afiliado`,
  código = o @), criado no aceite do contrato v2; o link `?v=@slug` aplica o
  cupom sozinho e quem já tem conta digita na tela de assinatura; (3) o
  **desconto é da conta/grupo** (`preco_cupom_desde`) e não some se o cupom for
  desativado ou a vendedora sair; (4) a **parte do grupo fica congelada na
  indicação** (`indicacao_grupo_percent`) — a da vendedora é o resto, sobre o
  que o cliente paga (R$ 25 de R$ 75 com 66,67%); (5) travas: primeira
  indicação vale, ninguém usa o próprio cupom nem o de alguém do próprio
  grupo, e quem entra no grupo que indicou deixa de receber por ele; (6) a
  **comissão vale com o aceite de qualquer versão** do contrato (os termos
  econômicos não pioraram), mas usar o cupom pede a v2; (7) operação liga e
  desliga cupons (`/auth/afiliacao/cupons`, financeiro/gerenciar do grupo da
  Feirinha); (8) **aba "Indicações"** no menu de cima, só para quem faz parte
  do grupo da Feirinha: cupom e link para copiar ou mandar pelo WhatsApp,
  preços com a parte dela, clientes (só nome, plano, situação — sem contato) e
  o registro de cada mensalidade paga com a comissão e o repasse, lido das
  mesmas vendas internas que Finanças mostra. Nome da aba e do papel:
  "Indicações" e "quem vende/afiliada", não "funcionário" (a relação é de
  indicação, sem meta nem subordinação — conferir com o contador). Documentos:
  Termos e Política na versão de 24/10/2026 e Contrato de Afiliação v2.
  Pendente da operadora: publicar os dois textos em /admin/termos (todo mundo
  reaceita na hora, D58), perguntar ao contador/advogado sobre o "de R$ 99 por
  R$ 75" (o preço de tabela precisa ser cobrado de verdade de quem chega sem
  indicação) e sobre o pagamento de comissão a pessoa física.
  → `docs/CONTRATO_AFILIACAO.md`, `docs/TERMOS_E_PRIVACIDADE.md`,
  `migracao_2026-10-24_cupom_afiliado.sql`, `cupomAfiliado.test.ts`.

- **D72 — O Mercado Pago passa a ser o provedor recomendado da confirmação
  automática; a Efí continua como "outro banco" (2026-10-26).** A operadora
  pediu "ao invés da Efí, o Mercado Pago". Como o Mercado Pago não fala a
  API Pix do Banco Central, ele não é mais um perfil: é um segundo tipo de
  cliente (`clienteMercadoPago.ts`) atrás da mesma interface que o núcleo já
  usava (provar credencial, criar cobrança com o nosso txid, consultar a
  prova, aviso + reconsulta). Vantagens que decidiram: conta grátis para PF
  e PJ, sem certificado, uma credencial só (Access Token), ambiente de
  testes só trocando o token. Custo assumido e escrito na tela: o token não
  tem escopos (vale para tudo que a conta faz), então a precaução "a
  credencial não pode mover dinheiro" da D68 não se aplica — a Feirinha
  nunca chama estorno/transferência/saque, guarda o token no cofre e pede
  uma aplicação só para ela, revogável no painel. **Mais tarde no mesmo
  dia a operadora pediu "remova o Efí":** saíram o perfil, o guia e toda
  menção na tela e nos textos legais (Termos 6.8 e Política, versão de
  26/10 — precisam ser publicados em /admin/termos). O motor da API Pix do
  BC (`clienteApiPix.ts`) ficou, usado só pelo Banco de Mentira e coberto
  por um banco falso registrado em teste; um banco com API do BC volta a
  entrar como perfil, se um dia fizer sentido.
  → `docs/CONFIRMACAO_AUTOMATICA_PIX.md` (seções "Mercado Pago" e "A API
  Pix do Banco Central: o motor que ficou").

- **D73 — Sai a confirmação automática pela conta da própria vendedora; fica
  só a conta da plataforma (2026-10-26).** A operadora, ao tentar criar a
  credencial pelo celular: "na prática é impossível e inseguro integrar a
  conta de cada pessoa via API". Concordamos nos dois pontos: criar a
  aplicação no painel do Mercado Pago é tarefa de computador, inviável para
  quem vende pelo celular; e o token do Mercado Pago vale para tudo que a
  conta faz, então a plataforma ficaria guardando, cifrada, uma credencial
  que move o dinheiro de cada vendedora — alvo grande demais para um sistema
  de uma pessoa só. Decisão: "remova essa automatização e deixe como estava
  originalmente", mantendo a conta da plataforma (uma, ligada pela operadora
  no computador) para a mensalidade. Pedidos voltam ao Pix manual (D40/D61).
  Saíram: rotas e caixa da conta no perfil e no grupo, `pagamento_pix.
  conta_bancaria_api_id`, `conta_bancaria_api.usuario_id/grupo_id` (migração
  `2026-10-26_conta_bancaria_so_da_plataforma.sql`, contas de vendedoras
  apagadas), o "já caiu?" do pedido, Termos 6.8 e as linhas da Política. O
  núcleo (`contaBancariaApiService`, `clienteMercadoPago`, cofre, webhook,
  varredura) ficou, agora só para a mensalidade. Alternativa anotada e não
  escolhida: OAuth "Conectar com Mercado Pago" resolveria o celular, não o
  risco do token.
  → `docs/CONFIRMACAO_AUTOMATICA_PIX.md`, `docs/PAGAMENTO_MANUAL.md`.

- **D74 — Sai o "Pagar pelo meu banco" (Pix pelo Open Finance, D64); e a
  chave Pix de telefone ganha o +55 (2026-10-26).** Na jornada de compra a
  operadora viu o bloco "Pagar pelo meu banco" (banco de mentira em dev) e
  pediu "deixe como era antigamente sem essa opção": nunca houve iniciador
  contratado, e a arquitetura permanente é a chave + comprovante + baixa
  (D40/D61). Saíram `openFinanceService.ts`, o controlador, as rotas
  `/auth/pagamento/config`, `…/pagamento/open-finance`,
  `/webhooks/open-finance` e `/open-finance/simulador/*`, a tabela
  `pagamento_iniciacao` (migração `2026-10-26_remocao_open_finance_e_chave_
  telefone.sql`), as envs e o teste. No mesmo passeio o banco do comprador
  respondeu "404 Chave não encontrada: 11974468497": a chave de telefone da
  o grupo da amiga estava salva sem o +55, e o BR Code leva a chave crua. Decisão:
  normalizar na gravação por tipo (`utils/chavePix.ts`: telefone →
  `+55DDDNÚMERO`, CPF/CNPJ dígitos, e-mail minúsculo) e corrigir o que já
  estava salvo na migração.
  → `API/REGRAS_DO_MARKETPLACE.md` §6, `docs/PAGAMENTO_MANUAL.md`.

- **D75 — O gasto não pendura mais em produção; o caderno de gastos de
  Finanças fica (2026-10-31).** A operadora percorreu a jornada de finanças
  e concluiu: "vincular gasto com produção é overengineering, mas a parte de
  gastos na aba de Finanças é essencial". Saem os dois pontos de entrada do
  vínculo: o "+ gasto" dentro do card de produção (slot `#gastos` de
  `AtividadeDetailView`, só o modal de Minha produção fornecia) e o seletor
  "Atividade" do "+ gasto" do card de Finanças (que escolhia uma produção ou
  criava uma nova com o texto digitado). O gasto do card vai sempre como
  lançamento no produto/planta do card (`POST /gastos/atividades` sem
  `atividade_id`); o seletor sobra só na categoria (sub-rótulo da atividade
  avulsa) e no "+ ganho", que não mudou. Por quê: contabilidade de custo por
  lote é gestão agrícola, não feirinha — ninguém registra que o adubo foi no
  plantio de março e não no de abril; e o que uma associação precisa é dizer
  aos membros em que gastou (valor, data, comprovante, categoria), que é o
  caderno de Finanças. Só a superfície saiu: a API (`/plantas|atividades/:id/
  gastos`, `GastoService`) e os gastos já pendurados continuam, visíveis
  nas gavetas de Finanças; se ninguém sentir falta na onda do grupo, o motor
  é desmontado depois, fora do congelamento. Horas trabalhadas seguem na
  produção (são outra coisa: tempo, não dinheiro).
  **Adendo, mesmo dia — o motor saiu junto, a pedido da operadora.** Saíram
  da API as rotas `/auth/atividades|plantas/:id/gastos` (listar, criar,
  editar, excluir, fotos) e `/auth/gastos/:gastoId/restore`, o CRUD de
  "gasto de produção" no `GastoService` (com `GastoAlvoTipo`,
  `GASTO_PRODUCAO_WHERE`, `findGastoProducao`), a lista `gastos` do
  `listExcluidos`, os `processos` do resumo e os "gastos da produção de
  origem" (`gastos_producao`, `saldo`, `gastos_sobrepostos`) do quinhão em
  `resumoMinhaParte` — o quinhão passa a ser o saldo da pessoa. O lançamento
  manual de GASTO com `atividade_id` é recusado; o de GANHO continua (venda
  de um lote). `moverGastos` perde o destino "produção dentro do card". As
  linhas já gravadas foram apagadas de vez (49 no dev, todas de teste), com
  as fotos em cascata (`migracao_2026-10-31_sem_gasto_por_producao.sql`).
  No front: `GastosSection.vue` apagado; em `GastosResumo.vue` saíram os
  drawers de gasto por produção, o modal "Editar gasto", a lixeira de gastos
  e as barras/colunas de gasto e saldo da face "minhas". As colunas
  `atividade_id` e `planta_ou_semente_id` FICAM no ledger: a primeira ainda
  serve ao ganho; a segunda é lida pelas migrações de produção (pessoa →
  grupo, planta → produto) e por `cardHistoricoService` — apagar a coluna é
  uma limpeza à parte, sem pressa.

- **D76 — Na produção do grupo, o `@` de quem postou é de dentro; para quem
  é de fora, o autor é o grupo (2026-10-31).** O card "ver a produção"
  (detalhe, fotos e anotações) assinava cada item com o `@` do membro que
  o registrou, com link para o perfil — inclusive para o visitante
  deslogado que chega pelo anúncio. A operadora perguntou se isso é invasão
  de privacidade ou reconhecimento do esforço de cada um. Resposta: as duas
  coisas, conforme o público. Dentro do grupo é reconhecimento e
  responsabilidade (quem fez a foto, quem escreveu a anotação, quem mudou
  a visibilidade); fora, é exposição — a pessoa pode ter o perfil privado
  ou ter deixado desligado "mostrar grupos" (mesmo dia), e o card do grupo
  desfazia essa escolha pelo outro lado. Regra: dois públicos, não três.
  *De dentro* (dona, raiz para moderação, membro com `producao /
  visualizar` — quem só vê incluído, porque é quem mais tem interesse em
  saber quem tornou pública a produção com a foto dele) recebe a pessoa em
  todas as chips, inclusive "quem definiu a visibilidade". *De fora*
  (visitante, outra conta numa produção pública) recebe o GRUPO — nome e
  logo, link para `/g/:slug` — como autor da produção, de cada foto e de
  cada anotação, e nada na chip de visibilidade (assunto interno). O id
  cru (`created_by`) da produção e das anotações também sai como `null`
  para quem é de fora, porque há rota pública por id de usuário. Produção
  pessoal não muda: a autora é a dona, que já assina o anúncio. Motor:
  `ResourceAuthService.isInsider` (a porta "por direito" de `canView`),
  `atividadeAutor.ts` (`mascaraDeAutor`), `toGrupoChip` em
  `userProfileSelect.ts`; no front, `UserChip` desenha `grupo: true` como
  logo + nome. Gerenciar × ver continua definindo quem mexe, não quem sabe.

- **D77 — Hora trabalhada não se liga a produção; fica só no card de
  Finanças (2026-10-31).** Mesma régua do D75: "vincular as horas a uma
  atividade cadastrada na parte de produção é overengineering". Saem o
  "+ horas" e a lista de horas do card de produção, o seletor "Atividade"
  do "+ hr trabalhada" de Finanças (e o link "Produção · data" no item), o
  `horas` na criação da atividade, as rotas `GET/POST
  /auth/atividades/:id/horas` e o `atividade_id` em `POST/PUT
  /auth/gastos/horas`. As horas continuam funcionando normalmente nas abas
  de Finanças: registro pelo card (anúncio, espécie, produto), edição,
  gráfico de horas por dia, R$/h e quinhão. A coluna
  `trabalho_registro.atividade_id` fica (nula daqui em diante; migração
  `migracao_2026-10-31_sem_hora_por_producao.sql` desfez o único vínculo do
  dev, que já tinha card). Consequência pequena e aceita: compartilhar ou
  migrar uma planta para o grupo não leva horas junto — nunca houve coluna
  de planta em `trabalho_registro`, e espécie é partilhada; as horas do
  produto artesanal acompanham o produto, como antes.

- **D78 — Fim da cobrança mensal: o serviço é gratuito, custeado por doação
  (2026-11-01).** Decisão da operadora depois de concluir que não vai
  administrar empresa nem entrar numa cooperativa de desconhecidos, e que o
  objetivo da Feirinha é ver o sistema usado por quem produz, não renda: "o
  serviço vai ser oferecido de forma gratuita". Saem, de verdade e não
  dormentes (mesma régua do D75): a mensalidade de quem vende (`assinatura`,
  `assinatura_comprovante`, `assinatura_cobranca`, as rotas `/auth/assinatura/*`
  e `/auth/financeiro/assinaturas*`, a trava `COBRANCA_ATIVA`), a conta da
  plataforma com API Pix e o Mercado Pago (`conta_bancaria_api`, o cofre, o
  webhook `/webhooks/pix/:token`, o Banco de Mentira `/pix-simulador`, a
  varredura), a afiliação do D69/D71 (contrato, aceite, link `?v=@slug`,
  indicação no cadastro, cupom, painel "Indicações", a venda interna da
  assinatura e o anúncio interno) e a tela `/financeiro` do admin da
  plataforma, que ficou sem conteúdo. Migração
  `migracao_2026-11-01_sem_mensalidade.sql`: apaga as seis tabelas e as
  colunas de indicação/cupom em `usuario` e `grupo` e `produto_venda.interno`
  (os anúncios internos viram excluídos antes). Ficam: o Pix manual dos
  pedidos (comprador → vendedora, nunca pela plataforma), o quinhão do grupo
  e os repasses, `plataforma_comissao` (sempre 0, histórico). O grant
  `financeiro / gerenciar` no nível da plataforma continua existindo, sem
  tela. Consequências: Termos de Uso e Política de Privacidade precisam de
  versão nova (sem mensalidade, cupom, afiliação e Mercado Pago como
  operador; responsável pessoa física; doação voluntária sem contrapartida);
  `docs/MONETIZACAO.md`, `SPRINT_COBRANCA.md`, `CONFIRMACAO_AUTOMATICA_PIX.md`,
  `AFILIACAO_PASSO_A_PASSO.md` e `CONTRATO_AFILIACAO.md` viram histórico.
  Superfície de ataque menor: sem token de provedor, sem webhook público,
  sem cofre.

- **D79 — Prestação de contas: as finanças do grupo da plataforma são
  abertas a qualquer pessoa logada, em consulta (2026-11-01).** Pedido da
  operadora, por coerência com a economia solidária (autogestão exige ver
  para onde foi o dinheiro) e com a doação (quem vê as contas confia em
  doar): "um acesso só para visualizar apenas a aba finanças do grupo, sem
  repasse, concedido a todos os usuários por padrão e que não estão listados
  nos usuários da feirinha top para não floodar a página de configuração".
  Desenho: um nível implícito **consultar**, só em `financeiro`, só no grupo
  da plataforma (`GRUPO_PLATAFORMA_ID`, que deixa de servir à afiliação e
  passa a servir a isto). Sem linha em `grupo_usuario_funcionalidade_acesso`,
  sem convite, sem identidade aprovada: consultar não é agir pelo grupo. Só
  o resumo de Finanças passa (`resolveGrupoContextoConsulta` → `GastoService.
  resumo(..., { consulta: true })`), e mascarado por
  `GastoService.mascararParaConsulta`: "de quem é" some (o gasto de uma pessoa
  do grupo aparece como gasto do grupo — "mostre os gastos individuais
  marcados como gastos do grupo"), somem quem comprou, quem lançou e a
  lista de pedidos do frete; ficam as fotos dos cards (as dos anúncios e da
  produção, as mesmas da vitrine — 2026-11-01), lançamentos,
  totais, categorias e as HORAS trabalhadas (total e gráfico de todo o
  grupo, `GET /auth/gastos/horas/periodo?escopo=grupo`, sem a anotação
  livre, mas COM quem fez cada hora e o total da semana por pessoa): são a
  medida pública do trabalho e a base da retirada por hora que a operadora
  pretende publicar — "na prestação de contas, hora é por pessoa". **Mudou
  em D88 (2026-11-09): o nome só sai com a autorização da pessoa, e a
  retirada não é por hora.** As demais rotas de `financeiro /
  visualizar` (excluídos, alvos, comissão, horas, repasses, pessoas, Pix,
  CNPJ) continuam exigindo o grant real. `GET /auth/grupos/:id/minhas-
  permissoes` devolve `consulta: true` + `financeiro / consultar`; `GET
  /auth/grupos/consulta` é a entrada do seletor de lente ("Prestação de
  contas") para quem não é membro. No front a lente de consulta mostra só a
  aba de Finanças (sem Perfil, Mercado, produção, repasses, "Minhas
  finanças", "De quem é" ou visões). Membro do grupo da plataforma SEM
  `financeiro / visualizar` também recebe o nível `consultar` na lista de
  permissões (a lente dele é normal; só a aba de Finanças fica em consulta).
  Nenhum outro grupo tem essa porta. O router também fecha o resto: na
  lente de consulta qualquer rota logada que não seja Finanças cai em
  Finanças, nem por link (`destinoNaConsulta` em `utils/lente.ts`), e
  entrar na lente leva direto a Finanças. Lição operacional do mesmo dia: a
  variável nova entrou no `.env.docker`, mas `docker restart` não relê o
  `env_file` — foi preciso `docker compose up -d --force-recreate server`.
  Entra no escopo do pentest como superfície nova de leitura.

- **D80 — Produto de origem animal só se anuncia com o registro da inspeção
  sanitária (2026-11-01).** Pergunta da operadora: "posso ser processada se
  uma pessoa vender queijo sem autorização?". Quem responde pela
  regularidade sanitária é quem vende; a plataforma, gratuita, sem comissão
  e sem intermediar o dinheiro, fica fora da cadeia de fornecimento do CDC,
  mas um juiz pode perguntar por que se permitiu anunciar queijo sem
  perguntar nada. Resposta no sistema, pelo mesmo caminho da semente crioula:
  o anúncio tem `origem_animal` (queijo, leite, carne, ovos, mel, embutidos…)
  e, quando marcado, `registro_sanitario` obrigatório (SIM, SIE, SIF ou selo
  ARTE — Lei 13.680/2018), declarado por quem vende, guardado com data
  (`updated_at`) e exibido no card do produto ("Inspeção sanitária: …").
  A regra vale na criação e na edição (`ProdutoVendaService.
  registroSanitarioDe`); produto comum descarta o registro; CHECK no banco.
  A plataforma não inspeciona nem confere o número: registra a declaração e
  a mostra; quem declara errado mentiu para a plataforma e para o comprador,
  e a moderação age pela denúncia como em qualquer anúncio. Anúncios
  anteriores nascem "não é de origem animal" — quem vende marca ao editar.
  Pendência da operadora: os Termos novos dizem que quem vende responde pela
  regularidade sanitária e fiscal do produto e que a plataforma não
  inspeciona nem garante.

- **D81 — Trilha de moderação e linha do tempo por anúncio e por conta
  (2026-11-01).** Da conversa sobre o queijo sem inspeção: a lei não pede
  que a plataforma inspecione; pede que aja quando avisada e saiba dizer o
  que fez, quando e por quê (Marco Civil art. 19 na leitura do STF de 2025).
  O que já existia estava espalhado: a denúncia guardava a decisão, o
  anúncio tinha eventos próprios, as autorizações tinham trilha, a suspensão
  ficava no `admin_action_log`; e três lugares perdiam informação —
  retirar anúncio pela moderação não deixava rastro no anúncio, a identidade
  reenviada apagava a rejeição anterior, e nada juntava tudo por alvo.
  Solução: tabela append-only `moderacao_evento` (alvo, ação, motivo,
  denúncia de origem, conta e anúncio atingidos, quem, quando;
  `migracao_2026-11-01_moderacao_evento.sql`) escrita pela revisão de
  denúncia (decisão + ação executada), pela retirada de anúncio (que agora
  também grava `retirado_moderacao` em `produto_evento`) e pelo documento de
  identidade (enviado, aprovado, rejeitado). A suspensão continua no
  `admin_action_log`, sem duplicar. `ModeracaoEventoService.linhaDoTempo`
  junta tudo por anúncio (eventos de moderação, eventos do anúncio,
  denúncias) e por conta (idem + denúncias dos anúncios da pessoa, suspensão
  e reativação, eventos de autorização de vendedor e de sementes), da mais
  recente para a mais antiga; quem denunciou nunca aparece. Rotas
  `GET /auth/moderacao/linha-do-tempo/(produto|usuario)/:id`, só para quem
  modera. Na tela de Moderação, botões "Linha do tempo" nos cards de
  denúncia (anúncio e vendedora; conta) e de identidade, abrindo um modal
  (`LinhaDoTempoModeracao.vue`). A lista de denúncias passou a trazer título
  e vendedora do anúncio.

- **D82 — Doação pelo Apoia.se, com o convite na prestação de contas
  (2026-11-01).** Fechando o D78: o canal de doação é UMA página no
  Apoia.se, em nome da Feirinha Top, sem recompensas (a doação continua
  "voluntária, sem contrapartida", como dirão os Termos) e sem o rosto da
  operadora. O que entra no sistema é só o link: env `LINK_DOACAO` (só https;
  vazio ou inválido = sem link), lida por `linkDoacao()` em
  `services/grupo/plataforma.ts` e anexada como `doacao_url` à resposta de
  `GET /auth/gastos/resumo` quando a lente é o grupo da plataforma — para
  quem consulta (D79) e para quem é do grupo. No front, `GastosResumo` mostra
  um aviso ("A Feirinha é gratuita e se mantém por doação. Estas são as
  contas.") com o botão "Apoiar pelo Apoia.se", azul info ghost, abrindo em
  aba nova; nada aparece em outro grupo nem na lente pessoal. Por que no
  Apoia.se e não na chave Pix: o nome e o CPF de quem doa ficam com o
  Apoia.se, não com a operadora; o que entra no livro-razão do grupo é um
  lançamento de ganho por mês ("repasse Apoia.se") com o comprovante da
  transferência Apoia.se → operadora anexado — sem nome de doador —, e a taxa
  deles entra como gasto, para a conta fechar. Comprovante de doação direta
  NÃO vai na foto do lançamento: as fotos dos lançamentos vão para o bucket
  público e a consulta as mostra (D79). Fora do código: a prefeitura e
  qualquer órgão público ficam de fora da doação (dinheiro público não sai
  por doação a pessoa física; a etapa da prefeitura, quando vier, é ela
  hospedar a própria instância, a operadora como voluntária pela Lei
  9.608/1998); doação de particular ou empresa privada pode. Pendências da
  operadora: criar a página no Apoia.se (CPF, sem recompensas), pôr o link
  no `.env.docker` e recriar o container, citar o Apoia.se nos Termos novos
  como intermediário da doação. Testes: 3 na API (`consultaFinancas.test.ts`),
  3 no front (`GastosResumo.test.ts`).

- **D83 — Primeiro deploy e abertura do código em 10 de abril de 2027,
  ao meio-dia (2026-11-04).** Depois de uma conversa sobre se o sistema já
  podia ir ao ar: os achados de segurança que dependiam de código estão
  fechados; o que falta é operação (ambiente em modo produção, segredos
  trocados, bucket privado, túnel nomeado, frontend de produção, Termos
  publicados) e percorrer as jornadas da onda 1 e as do repasse. A data
  fixa resolve a tensão entre "não quero mais esperar" e "preciso
  conhecer o sistema andando por ele". Pentest e curso não são porta de
  entrada: são aprendizado, no tempo deles. Lançar e abrir o código no
  mesmo dia é uma história só. A data só muda por decisão da operadora;
  o que escorrega é escopo (jornadas de grupo primeiro), nunca a data.
  Congelamento de funcionalidades vale até o dia 10. O grupo das
  agricultoras com repasse começa a vender em maio de 2027, depois de o
  grupo da amiga fechar um ciclo em produção. Calendário e painel de
  acompanhamento em arquivo fora do repositório. (**Mudou em 2026-11-24, D98:**
  as duas datas se separaram e o curso e o scan viraram condição do
  deploy.)

- **D84 — A planta sai do sistema: produção é um tipo só, o produto
  (2026-11-05).** A operadora, conferindo "Minha produção" e "Produção do
  grupo": "não deve existir 2 tipos, apenas um tipo. Foi tudo unificado. Se
  tiver as 2 categorias ainda, corrija isso". Na tela já era um tipo só
  desde a D60 (11/10), e em 26/10 as 24 plantas do dev tinham virado
  produtos com o mesmo id; o que sobrava era esqueleto: tooltips e textos
  "planta", a página morta de editar planta, a opção "Plantação" no trocar
  dono de Finanças, 30 rotas `/auth/plantas/*`, cinco serviços, a votação
  de visibilidade por contribuidor (LGPD) que só a planta tinha, as colunas
  `planta_ou_semente_id` em atividade, lançamento e denúncia, e sete
  tabelas. Tudo isso sai — regra: não se mantém no código um segundo tipo
  que a pessoa não vê. Consequências: (1) a espécie e a variedade vivem na
  produção (atividade), não no produto; a popularidade da espécie no admin
  passa a contar produções; (2) sob a face "próprio" de Finanças, a espécie
  é "minha" quando tenho uma produção dela em meu nome (ou pendurada num
  produto meu) — antes era ter uma plantação; (3) o lançamento em espécie
  continua existindo para dado antigo, mas a foto da linha de espécie vem só
  dos anúncios; (4) a denúncia tem três alvos (anúncio, pessoa, produção);
  (5) o seed `seed-marketplace.ts`, morto desde a D60 (importava serviços de
  plantio/colheita que não existem), foi removido com os scripts npm dele.
  Dado: zero planta viva, zero vínculo — nada se perde. Não é funcionalidade
  nova (congelamento D83): é limpeza. → `migracao_2026-11-05_sem_planta.sql`,
  `criacao_das_tabelas.sql`, `ATIVIDADE_UNIFICADA.md`.

- **D85 — A espécie sai do sistema; o ZARC lê só o próprio catálogo
  (2026-11-05).** A operadora, depois da D84: "a parte que liga espécie ao
  produto é parte do sistema que está morto. Precisa remover isso, já que não
  é usado mais no sistema a parte de cadastramento de espécie a não ser que
  seja estritamente usado para o risco ZARC". Conferido: as duas telas de
  ZARC (`O que plantar`, `Risco ZARC`) usam `/auth/zarc/culturas`,
  `risco-anual?crop=`, `o-que-plantar` e `municipios` — nenhuma passa pela
  tabela `especie`; a única tela que a lia era o admin de espécies
  (`/admin/plantas`), que ninguém usava (zero grants de `planta_admin`).
  Saem: as tabelas `especie`, `especie_nome_popular`, `variedade` e
  `especie_unificacao`; as colunas `especie_id`/`variedade_id` em produção,
  anúncio, lançamento e horas; o card de espécie em Finanças (linha,
  lançamento, horas, histórico, mover despesas); as rotas `/auth/especies/*`,
  `/admin/especies/*` e `/auth/zarc/avaliar` (avaliava uma produção pela
  espécie); a funcionalidade `planta_admin`, a aba "Admin de plantas" e o
  flag `hasPlantaAdminAccess`; os scripts `seed-especies`, `map-especie-zarc`
  e `grant-planta-admin`. Fica: `observacao_localizacao` (contexto geo da
  produção), `zarc_recomendacao`, `municipio`, clima/solo. Consequências: (1)
  a produção não carrega mais espécie nem variedade — só o produto; (2) o
  lançamento e as horas têm dois alvos (produto, anúncio) além da categoria;
  (3) no dev, 2 lançamentos e 4 registros de horas no card de espécie e 14
  linhas de histórico foram apagados (eram dado de teste); as 63 produções
  com espécie perderam só o vínculo. Não é funcionalidade nova (D83): é
  limpeza. → `migracao_2026-11-05_sem_especie.sql`, `criacao_das_tabelas.sql`,
  `EXPLICADOR_GERAL_DO_SISTEMA.md` §6.1, `ZARC_PLANTING_RISK.md`.

- **D86 — O "admin financeiro" da plataforma sai de vez (2026-11-06).** A
  operadora, ao ver `scripts/grant-financeiro.ts`: "não precisa mais porque a
  plataforma não cobra mensalidade mais. Remova todo esse código morto e esse
  grant". Desde D78 o grant `financeiro / gerenciar` de plataforma não abria
  tela nem rota (a matriz do painel de segurança já só concede seguranca,
  compliance e moderacao), e a tabela `plataforma_comissao` não era lida nem
  escrita (o % da plataforma é 0 desde D40; o serviço lê só a env de
  dev/teste). Na mesma sessão, a operadora foi além: "remova o código em
  volta do MARKETPLACE_COMMISSION_PCT. O marketplace não vai cobrar
  comissão" — ou seja, nem como botão de teste. Saem: o script, o flag
  `hasFinanceiroAccess` do login e do `/auth/me` (API e AuthStore), o modelo
  e a tabela `plataforma_comissao`, `PlataformaComissaoService`, a env
  `MARKETPLACE_COMMISSION_PCT`, a coluna `pagamento_pix.platform_amount`, as
  chaves `platform`/`commission_pct` do JSON `splits` de compras novas, a
  linha "Feirinha (plataforma)" na divisão do checkout/Minhas compras, e
  `parte_plataforma`/`totais.plataforma` dos resumos de Finanças (Comissão
  do grupo e Minhas vendas). O split de uma compra passa a ser só grupo ×
  frete × produtores; `seller_amount` = total do Pix. Compras antigas com
  `platform: {amount: 0}` no JSON seguem fechando (0 somado ou ignorado).
  Fica: `financeiro` como funcionalidade **de grupo** (caixa, Pix, repasses —
  `grupo_usuario_funcionalidade_acesso`). Migração
  `migracao_2026-11-06_sem_comissao_da_plataforma.sql`: soft-delete dos
  grants de plataforma `financeiro/*` (1 ativo no dev), `DROP TABLE`
  (0 linhas no dev) e `DROP COLUMN platform_amount`. Não é funcionalidade
  nova (D83): é limpeza.

- **D87 — O seed do marketplace volta, reescrito, porque qualquer pessoa tem
  de conseguir rodar o projeto em casa (2026-11-06).** A operadora, um dia
  depois da D84 ter apagado o `seed-marketplace.ts`: "recupere e atualize o
  seed-marketplace porque eu quero que qualquer um possa rodar o projeto em
  casa". O repositório é público e o `docs/README.md` ensina a subir; sem
  dados, quem clona vê telas vazias e não entende o sistema. Recuperado do
  git e adaptado a tudo que mudou desde a D60: produção = produto de produção
  + atividades com subtipo (plantio, colheita, secagem, farinha…), sem planta
  nem espécie (D84/D85); gasto no card do produto, não na atividade (D75);
  proveniência N:N do anúncio (`atividade_ids`); baixa manual do vendedor no
  lugar do webhook de PSP (D61); reembolso só com comprovante; comprovante
  = chave de bucket privado; cadastro fiscal respondido e identidade
  aprovada para todo o elenco; dia do repasse nos grupos (D53); o histórico
  de entregas recua as vendas no tempo só no fim da fase e quita a parcela
  vencida há mais de 15 dias, senão a regra D48 suspende os anúncios do
  grupo no meio do seed; pendências de entregador (D53) não viram lote de
  produtor; anúncio pendente não vende; sem comissão nem repasse da
  plataforma (D40/D78). Validação: banco recriado do `criacao_das_tabelas.sql`
  → seed → seed de novo (nada duplica) → `seed-acessos-teste` →
  `seed-migracao-grupo` → `--reset` → `conferir-financas` ("tudo fecha").
  Consequências: `npm run seed:marketplace` (e `:docker`, `seed:acessos:docker`,
  `seed:migracao:docker`) no `package.json`; passo "5b. Dados de exemplo" no
  `docs/README.md`; `MARKETPLACE_SEED.md` deixa de ser histórico. Não é
  funcionalidade nova (D83): é a porta de entrada de quem vai ler o código.

- **D88 — Na prestação de contas, o nome nas horas só aparece com a
  autorização da pessoa; a retirada não é calculada pelas horas
  (2026-11-09).** Muda dois pontos da D79. (1) **Nome.** A D79 mostrava, a
  qualquer pessoa logada, quem fez cada hora e o total da semana por pessoa.
  Hora com nome mostra a rotina de alguém, não o caixa do site. Agora a
  autoria só sai para quem consulta se a própria pessoa ligou
  `usuario.prestacao_contas_mostra_nome` (Configurações → "Prestação de
  contas", visível só para quem faz parte do grupo da plataforma; nasce
  desligada; `PATCH /usuarios/me/prestacao-contas-mostra-nome`). É lida a
  cada consulta, então desligar tira o nome na leitura seguinte. Sem ela a
  hora vem com `autor: null` e o gráfico soma essas horas numa linha "sem
  nome"; se ninguém autorizou, a linha de pessoas some e fica só o total.
  Quem tem `financeiro / visualizar` de verdade continua vendo quem fez cada
  hora. Não se optou por consentimento dentro dos Termos gerais: aceite
  embutido num texto que todo mundo aceita para usar o site não é escolha
  específica, e a exposição só atinge quem trabalha nesse grupo. (2)
  **Retirada.** A D79 tratava as horas como "base da retirada por hora".
  Decisão da operadora: por enquanto só ela trabalha no grupo; as doações
  não devem cobrir o custo por muito tempo; e, se um dia houver retirada,
  ela **não** é calculada pelas horas registradas (nem por hora, nem em
  proporção). As horas ficam como medida pública de quanto trabalho o site
  consome. Textos: Política 3.7, 3.8 e 4.3; Termos 10.4, 10.6 (retirada) e
  12.4 ("o registro de horas não é ponto": anotação da própria pessoa, a
  plataforma não confere nem controla jornada, vale para todos os grupos);
  versão de 09/11/2026 dos dois textos, ainda não publicada.
  `docs/TERMO_DE_PARTICIPACAO_GRUPO_FEIRINHA_TOP.md` é o combinado para a
  primeira pessoa que entrar no grupo (rascunho, aceite por escrito, sem
  tela). Limite conhecido: cláusula não tira o valor de prova de um
  registro; o que sustenta o item da retirada é a prática seguir o texto.
  Achados no caminho: `GET /auth/profile/full` não devolvia
  `perfil_mostra_grupos` (o interruptor "Grupos" gravava, mas reabria
  sempre desligado), e o teste das horas em consulta nunca criava a hora
  (`addHoras` sem card com `.catch`), então verificava listas vazias; os
  dois corrigidos. Não é funcionalidade nova no sentido da D83: fecha uma
  exposição de dado pessoal na rota de consulta.

- **D89 — As horas saem da prestação de contas; hora só existe em "Minhas
  finanças" (2026-11-09).** Revoga a parte de horas da D79 e a parte (1) da
  D88, no mesmo dia em que a D88 foi escrita. Motivo da operadora: hora é
  número que a própria pessoa digita e ninguém confere; publicada como
  "prestação de contas" ela ganha cara de dado auditado e abre mais brecha
  para má-fé (inflar horas para parecer trabalho, ou usar o registro
  público contra alguém) do que informa. O que a prestação de contas mostra
  passa a ser só dinheiro: o que entrou e o que foi gasto. **Como ficou:**
  o gráfico e os registros de hora aparecem apenas onde a hora é de quem
  olha — lente pessoal e face "Minhas finanças" da lente de grupo (qualquer
  grupo, inclusive o da plataforma). Na face do grupo ("Nossas finanças")
  já não apareciam (D42) e seguem assim. No servidor:
  `GET /auth/gastos/horas/periodo` só devolve as horas de quem pede (o
  `escopo=grupo` e os modos `doGrupo`/`mascarar` de `GastoService.
  horasPeriodo` saíram, então nem a gestora lê hora de outra pessoa por
  essa rota); `mascararParaConsulta` zera `horas`, anula `valor_hora` e
  esvazia `registros_horas`. Saiu tudo o que a D88 criou para o nome:
  coluna `usuario.prestacao_contas_mostra_nome`
  (`migracao_2026-11-09_sem_horas_na_prestacao_de_contas.sql` faz o DROP;
  a migração que a criava nunca foi commitada e foi apagada), rota
  `PATCH /usuarios/me/prestacao-contas-mostra-nome`, campo
  `participa_grupo_plataforma` do perfil, seção "Prestação de contas" de
  Configurações e a linha "por pessoa" do gráfico. **Continua valendo da
  D88:** a retirada não é calculada pelas horas (Termos 10.6) e "o
  registro de horas não é ponto" (Termos 12.4). **Não mudou:** o histórico
  do card ("i") ainda mostra linhas de horas a quem tem `financeiro` no
  grupo, e quem tem `financeiro / gerenciar` ainda pode corrigir ou apagar
  um registro de hora do grupo; nada disso é visível a quem consulta.
  Textos (versão de 09/11/2026, ainda não publicada): Política 3.7, 3.8 e
  4.3; Termos 10.4 e 10.6; rascunho do termo de participação (itens 1.1,
  3.1, 4 e 8.1).

- **D90 — Repasse do grupo: comprovante anexado = pago; o produtor só
  contesta (2026-11-10).** Pedido da operadora, ao ver os repasses da
  Feirinha da Esquina parados em "aguardando confirmação do produtor": em
  vez de cobrar a confirmação de quem recebe, o repasse conta como pago
  assim que o comprovante é anexado, e só deixa de contar se o produtor
  contestar. Substitui a regra de 2026-09-07 ("pago = confirmado por quem
  recebeu"). **Como ficou:** `lotePago` = confirmado OU com comprovante não
  recusado; "Por pessoa" troca `confirmado`/`aguardando_confirmacao` por
  `pago`/`aguardando_comprovante`; saíram os lembretes ao produtor
  (`lembrarConfirmacoes`, `repasse_confirmar_2d`/`_7d`) e o modal de
  confirmação que abria sozinho pelo link do aviso; os textos dos avisos
  não pedem mais confirmação. Em Meus repasses, o lote com comprovante
  mostra "pago — comprovante anexado" e um só botão, "Não recebi /
  comprovante inválido". **Não mudou:** a contestação (comprovante recusado
  ou "não recebi") reabre a pendência como antes, e comprovante recusado
  não trava o grupo; confirmar o recebimento continua existindo, opcional,
  só no lote sem comprovante (dá baixa em Pix combinado por fora e sela o
  lote); lote registrado sem comprovante não vira dívida sozinho — fica
  como "aguardando comprovante". Sem migração: os lotes antigos com
  comprovante passaram a contar como pagos pela regra. O prazo para
  contestar veio na D91.

- **D91 — Prazo de 15 dias para contestar o repasse, com aviso 5 dias
  antes (2026-11-10).** Fecha o ponto que a D90 deixou aberto: sem prazo,
  um repasse de meses atrás podia voltar a ser pendência e mexer em contas
  que o grupo já deu por fechadas. **Como ficou:** quem recebe tem
  `PRAZO_CONTESTACAO_DIAS` (15) dias, contados do comprovante válido mais
  recente, para marcá-lo como inválido. Passado o prazo o lote fica selado
  como se confirmado: `rejeitarComprovante` e `anexarComprovante` recusam.
  É derivado da data do comprovante (`contestarAte`,
  `prazoContestacaoEncerrado`; `serializarLote()` devolve `contestar_ate` e
  `prazo_contestacao_encerrado`) — sem coluna nova e sem migração. Um
  aviso único, `repasse_contestar_prazo`, sai 5 dias antes
  (`avisarPrazoContestacao`, na rodada diária das 9h): não pede
  confirmação, só diz até que dia dá para avisar. O "i" da tela de
  repasses ganhou o parágrafo "Quando o repasse conta como pago".
  **Escolhas:** comprovante novo (só possível antes de selar) reabre a
  contagem; lote sem comprovante não tem prazo, e o "não recebi" segue
  sempre possível; o prazo fecha só o registro no app — a dívida, se
  existir, se resolve entre a pessoa e o grupo. **Efeito imediato:** lotes
  cujo comprovante tem mais de 15 dias já nascem selados, sem aviso prévio.
  O prazo começou em 30 dias e a operadora o igualou, no mesmo dia, à
  tolerância de atraso do grupo (`ATRASO_DIAS` = 15): o grupo tem 15 dias
  para pagar, quem recebe tem 15 para reclamar. **Termos:** item 9.6
  reescrito (versão de 10/11/2026, ainda não publicada).

- **D92 — Entrega não realizada: quem foi entregar registra a tentativa e
  o motivo (2026-11-13).** A fila de entregas só tinha "Registrar entrega".
  Quando a entrega não dava certo, o pedido ficava parado sem explicação e
  quem comprou não sabia de nada. **Como ficou:** no card da fila, o botão
  "Não consegui entregar" abre a escolha do motivo (ninguém para receber,
  endereço não encontrado, recusou, pediu para remarcar; na retirada, "não
  veio buscar"; nos Correios, "não consegui postar"; e "outro", com
  explicação obrigatória). `CompraService.registrarEntregaNaoRealizada`
  grava um evento `tentativa_entrega` na história do pedido, **sem mudar o
  status**: o pedido continua aguardando entrega e pode haver várias
  tentativas. Quem comprou recebe o aviso `pedido_entrega_falhou` com o
  motivo; quem vende recebe `entrega_nao_realizada` quando foi outra pessoa
  que tentou. O card da fila mostra quantas tentativas houve e a última.
  Sem coluna nova e sem migração. **Escolhas:** é anotação, não etapa (não
  entra no "desfazer", não mexe em repasse nem em prazo de arrependimento);
  quem pode registrar é quem pode marcar a entrega; toque duplo no mesmo
  minuto grava uma vez. De passagem, `workflow.pago/separado/...` passou a
  ignorar anotações no mesmo status, que antes roubavam a data e o autor da
  etapa. Entrou durante o congelamento, a pedido da operadora.

- **D93 — A mensalidade volta, em versão manual: quem vende paga, por Pix e
  comprovante (2026-11-18).** Revoga a D78 (serviço gratuito por doação). A
  operadora: "eu posso cobrar pelo serviço de rodar a feirinha sem que isso
  passe por um gateway de pagamento" e "eu sou uma trabalhadora". Volta a
  cobrança que saiu em 1º de novembro, sem nada do que a tornava pesada (sem
  provedor, sem webhook, sem cofre, sem cupom, sem afiliação, sem faixa por
  tamanho de grupo). **Quem paga:** a pessoa que anuncia em nome próprio e o
  grupo que anuncia; quem só compra nunca paga; o grupo da plataforma é
  isento. **Como:** Pix estático para a chave do grupo da plataforma
  (`GRUPO_PLATAFORMA_ID`), comprovante anexado em Configurações →
  Mensalidade, e a operadora confere o extrato e confirma: mais 1 mês,
  contado do fim do período em curso. É o mesmo desenho do pagamento de um
  pedido. **Mês de teste:** o primeiro, criado quando o cliente publica o
  primeiro anúncio (ou pela varredura diária, para quem já vendia quando a
  regra entrou). **Cortesia:** a operadora dispensa de 1 a 12 meses; no
  começo, sem CNPJ, ela vai conceder sempre. **Vencimento:** aviso 7 dias
  antes ao cliente E à operadora; vencido, 7 dias de tolerância em que nada
  muda; depois, suspensão. **Suspensão** = não publica anúncio novo, os
  anúncios saem da vitrine, o checkout recusa pedido novo. Nunca toca em
  pedido já feito, repasse, finanças ou dados ("nunca trave o que já está em
  andamento"). Comprovante aguardando conferência segura a suspensão: o
  cliente não paga pela demora de quem confere. **Preço:** um valor para
  pessoa e um para grupo, definidos pela operadora na aba (tabela
  `mensalidade_preco`, append-only); sem valor definido ninguém paga. Cada
  período guarda o preço de tabela do dia, inclusive teste e cortesia: é o
  que deixa a operadora "fazer as contas de quanto vou ganhar antes de abrir
  o CNPJ" (recebido, dispensado e quanto entraria por mês se todos pagassem).
  **Operadora** = `financeiro / gerenciar` no grupo da plataforma; a aba
  Mensalidades aparece em Finanças sob a lente desse grupo. Não volta o
  grant de plataforma que a D86 removeu. (**Mudou em 2026-11-23, D97:**
  permissão de plataforma própria e aba de administração própria.) Código: `MensalidadeService`,
  `mensalidade.controllers.ts`, `MensalidadeLembreteService` (8h),
  `MensalidadeCaixa.vue`, `MensalidadesPlataforma.vue`; travas em
  `ProdutoVendaService.create/aprovar/search` e `CompraService`. Migração
  `migracao_2026-11-18_mensalidade.sql` (três tabelas, aditiva). Testes: 14
  na API, 9 no front. O seed dá 12 meses de cortesia às contas dele.
  **Escolhas minhas, a confirmar com a operadora:** 7 dias de tolerância; o
  mês de teste começa no primeiro anúncio, não no cadastro; um preço único
  por grupo, sem faixa por tamanho. Entrou durante o congelamento (D83), por
  decisão dela. Pendências dela: definir os dois valores, cadastrar a chave
  Pix do grupo da plataforma, ler e publicar os Termos de 18/11, e a
  conversa com contador sobre receber como pessoa física.

- **D94 — Sai a prestação de contas pública da plataforma e o convite de
  doação (2026-11-18).** Consequência da D93: sem doação, não há o que
  prestar ao público. Revoga a D79 (nível implícito `financeiro /
  consultar` no grupo da plataforma, lente de consulta, `GET
  /auth/grupos/consulta`, máscara do resumo) e a D82 (`LINK_DOACAO`, botão
  do Apoia.se). As finanças do grupo da plataforma passam a exigir
  `financeiro / visualizar`, como em qualquer grupo. **Fica intacto:** a
  prestação de contas e os repasses de cada grupo para as suas produtoras.
  Efeito colateral aceito: quem tinha a lente de consulta gravada no
  navegador vê uma vez o aviso "o grupo do contexto não está mais
  disponível". `GRUPO_PLATAFORMA_ID` continua, agora servindo à D93.
  Pendência: `docs/TERMO_DE_PARTICIPACAO_GRUPO_FEIRINHA_TOP.md` ainda
  pressupõe as contas abertas (itens 4 e 91) e precisa de decisão da
  operadora.

- **D95 — A moderação pode pedir um documento que faltou, em vez de só
  aprovar ou rejeitar a solicitação de vendedor (2026-11-18).** Pedido da
  operadora: "caso a pessoa preencha o formulário para vender e faltar um
  documento, faça com que seja possível responder a solicitação exigindo o
  tal documento e escrevendo uma mensagem". Antes a única saída era
  rejeitar, e a pessoa refazia o pedido inteiro. **Como ficou:** no card da
  solicitação, "Pedir documento" abre dois campos (qual documento falta e a
  mensagem que a pessoa vai ler). A solicitação passa ao estado novo
  `aguardando_documento`: sai da contagem da fila, a pessoa recebe o aviso
  (sino e push) e, em "Quero vender", vê o nome do documento, a mensagem e
  o botão para enviar a foto, com prévia antes de mandar. A foto vai para o
  bucket privado, entra na mesma solicitação com o nome do que foi pedido,
  a solicitação volta a `pendente` e a moderação é avisada. **Escolhas:**
  enquanto espera, a moderação ainda pode aprovar (dispensando o documento)
  ou rejeitar; pedir de novo troca o pedido em aberto; a pessoa não abre
  outra solicitação enquanto há uma esperando documento; não há prazo para
  responder. Cada pedido e cada envio ficam no histórico da solicitação
  (`documento_pedido`, `documento_enviado`). Vale para a solicitação da
  PESSOA; a fila de autorização de venda do grupo não ganhou isso. Código:
  `VendedorAutorizacaoService.pedirDocumento/enviarDocumentoPedido`, rotas
  `POST /auth/vendedor/autorizacao/:id/pedir-documento` (moderação) e
  `…/documento-pedido` (a dona), `PedirDocumentoVendedor.vue`,
  `VendedorOnboarding.vue`. Migração
  `migracao_2026-11-18_vendedor_documento_pedido.sql` (um estado, dois tipos
  de evento, quatro colunas). Testes: 6 na API, 5 no front. Entrou durante o
  congelamento, a pedido da operadora.

- **D96 — Comprar exige CPF; ele fica gravado no pedido, aparece para quem
  vende e sai na planilha; resumo do ano mês a mês (2026-11-22).** Pedido
  da operadora, depois de percorrer as jornadas de compra e venda: o site
  existe para facilitar a vida fiscal de quem vende, e quem vende precisa
  identificar para quem vendeu (nota fiscal com destinatário, declaração de
  conteúdo dos Correios, fechamento do ano). Os marketplaces grandes pedem
  CPF em toda compra pelo mesmo motivo. **Como ficou:** (1) a porta do
  carrinho, que já pedia WhatsApp e endereço, pede também o CPF de quem
  ainda não informou; o servidor recusa a compra pessoal sem CPF
  (`cpfDoCompradorExigido`). Compra em nome de grupo não pede: o documento
  do pedido é o CNPJ do grupo. (2) O CPF é copiado para
  `compra.comprador_documento` na hora da compra (a coluna já existia e só
  recebia CNPJ de grupo; sem migração). Por ser um retrato no pedido, ele
  continua lá pelo prazo fiscal de 6 anos (D57) mesmo que a conta seja
  apagada: o nome vira "Conta removida", o CPF do cadastro é zerado, o do
  pedido fica. (3) O pedido mostra o CPF por extenso às duas partes
  (`comprador_cpf` no DTO): "CPF no pedido" em Minhas Compras, "CPF de quem
  comprou" em Vendas feitas. A lista de entregas (entregador do grupo) não
  mostra. (4) A planilha "Exportar CSV" traz o CPF na coluna
  `comprador_documento`. (5) "Resumo do ano para a declaração", em Vendas
  feitas: vendas, produtos, frete, recebido, devolvido e líquido de cada
  mês e do ano, pela data do pagamento, na tela e em CSV
  (`GET /auth/compras/vendas/resumo-fiscal?ano=`). **Escolhas minhas, a
  confirmar:** o mês é o do pagamento (regime de caixa) no horário de
  Brasília; pedido pago e depois reembolsado ou cancelado conta em
  "devolvido" no mês em que foi pago, não no mês da devolução; o frete vem
  em coluna separada porque não sei se entra na receita de cada tipo de
  vendedora; o NOME de quem comprou continua sendo apagado com a conta (só
  o CPF fica); pedidos anteriores a esta data não têm CPF. **Não
  resolvido:** quem vende dentro de um grupo declara o REPASSE recebido,
  não a venda do grupo, e o resumo sob a lente é o do grupo; quais colunas
  cada tipo de vendedora declara é pergunta para a contadora. Textos:
  Política 3.6, 4.3, 5.3 e 5.7(c); Termos 6.1; versão de 22/11/2026, não
  publicada. Entrou durante o congelamento, a pedido da operadora.
  **Complemento (22/11):** comprar exige também NOME. A porta do carrinho
  pede o de quem ainda não tem e o servidor recusa o pedido sem nome
  (`assertCompradorTemNome`), inclusive na compra pelo grupo. O nome NÃO é
  copiado para o pedido: continua vindo da conta e vira "Conta removida"
  quando ela é apagada (só o CPF fica).

- **D97 — A conferência das mensalidades ganha aba e permissão próprias
  (2026-11-23).** Pergunta da operadora: "a parte da moderação dos
  pagamentos das mensalidades na verdade deveria ter uma tab própria? Me
  parece melhor do que misturar com as finanças do grupo Feirinha Top" — e,
  em seguida, "crie uma nova permissão e faça essa mudança". Na D93 a
  operadora era quem tinha `financeiro / gerenciar` no grupo da plataforma, e
  o painel aparecia dentro das Finanças desse grupo, sob a lente dele. Eram
  duas coisas diferentes no mesmo lugar: a prestação de contas de um grupo e
  a cobrança dos clientes da plataforma. **Como ficou:** funcionalidade nova
  de PLATAFORMA `mensalidades` (nível `gerenciar`), pessoal como `seguranca`,
  `compliance` e `moderacao`: entra na matriz do painel de Segurança, vale só
  fora da lente de grupo e é checada por `requireGrant` em todas as rotas
  `/auth/plataforma/mensalidades*`. A tela é a aba de administração
  Mensalidades (`/mensalidades`, `views/Mensalidades.vue`), ao lado de
  Moderação. O login e o `/auth/me` devolvem `hasMensalidadesAccess`. Os
  avisos da operadora (comprovante recebido, mensalidade de cliente vencendo)
  passam a ser pessoais e abrem `/mensalidades`; os já emitidos, carimbados
  com o grupo da plataforma, abrem no mesmo lugar. **O que não mudou:** o
  grupo da plataforma segue sendo o recebedor (a chave Pix é a dele, e ele é
  isento), e cada pagamento confirmado segue virando um ganho no card
  "Mensalidades" das Finanças dele; só a fila, os preços e as cortesias
  saíram de lá. **Em relação à D86:** ela tirou o grant de plataforma
  `financeiro` porque não havia cobrança; a cobrança voltou na D93. O nome
  novo é `mensalidades`, não `financeiro`, para não se confundir com a
  funcionalidade de grupo. **Atenção na migração:** ter `financeiro /
  gerenciar` no grupo da plataforma deixa de bastar, e ninguém ganha a
  permissão nova sozinho. Quem é root concede em Segurança → Permissões, ou
  roda `scripts/grant-mensalidades.ts <email>`. Saem: a rota
  `/auth/plataforma/mensalidades/operadora` (o painel perguntava "sou
  operadora?"; agora a rota e o servidor decidem) e o recarregar das Finanças
  ao confirmar. Migração `migracao_2026-11-23_permissao_mensalidades.sql`
  (uma linha no catálogo `funcionalidade`, aditiva).

- **D98 — Código aberto em 11 de abril de 2027; primeiro deploy em 25 de
  março de 2028, depois do curso e do scan (2026-11-24).** Substitui a
  D83 no que ela dizia sobre datas. A operadora: "eu não confio em lançar
  o sistema sem fazer o scan de vulnerabilidade com propriedade depois de
  terminar o curso". **Como ficou:** o código abre primeiro, sem nada em
  produção; o deploy espera o curso de cibersegurança concluído e o scan
  de vulnerabilidade feito por ela, com os achados graves corrigidos e
  conferidos. Curso e scan, que na D83 eram só aprendizado, passam a ser
  condição do deploy. **Pausa:** até o scan, ninguém de fora usa o
  sistema; o grupo que já funcionava com uma amiga fica parado, e o
  ambiente de desenvolvimento serve só à operadora. **Consequências:** o
  grupo das agricultoras com repasse, previsto para maio de 2027, passa
  para depois do deploy (data a confirmar); a mensalidade (D93) só começa
  a valer com o sistema no ar; para abrir o código o que tem prazo é a
  higiene do repositório (varredura de segredos no histórico inteiro,
  segredos trocados, `SECURITY.md` dizendo que ainda não há produção), e
  não as jornadas, que passam a ter até o início de 2028. **Em aberto:**
  se o congelamento de funcionalidades vale também entre a abertura do
  código e o scan (do scan ao deploy vale, porque o scan só cobre o
  código que foi escaneado). O agente tinha sugerido subir uma primeira
  onda pequena antes, com critérios objetivos em vez do curso; a
  operadora preferiu esperar, e a responsabilidade pelo sistema é dela.
  (**Mudou em 2026-11-25, D100:** a pausa de uso por gente de fora acaba
  em 11/04/2027, com um teste fechado só de convidados. A abertura ao
  público continua esperando o curso e o scan.)

- **D99 — Devolução por item: quem compra escolhe quais itens e quantas
  unidades devolver (2026-11-24).** Até aqui o arrependimento (CDC art. 49)
  era do pedido inteiro: quem queria devolver um item de um pedido com
  vários, do mesmo vendedor, devolvia tudo ou combinava por fora, sem
  registro. Um pedido com perecível e não perecível era reembolsado
  inteiro, perecível incluído. Pedido da operadora: no "Quero devolver", um
  modal com os itens; os que podem voltar vêm com caixa de marcar, e a
  pessoa escreve o motivo. **Como ficou:** depois da entrega, a pessoa
  marca itens e, em item com mais de uma unidade, quantas voltam;
  perecível e item marcado como não recebido aparecem desligados, com o
  motivo; o motivo continua opcional (a lei não exige). A escolha fica em
  `compra_devolucao_item`. No aceite (manual com comprovante, ou
  automático em 3 dias), se o pedido INTEIRO voltou ele fecha em
  `reembolsado` como antes; se voltou parte, o pedido continua `entregue`,
  só as unidades escolhidas viram `devolvido`, `compra.devolvido_valor`
  soma o que voltou e a divisão do dinheiro (`pagamento_pix.splits`)
  encolhe na parte de quem produziu cada item, com a comissão do grupo
  recalculada (a divisão original fica em `antes_da_devolucao`). Com isso
  o repasse do grupo, o card dos dois lados e o resumo do ano passam a
  contar só o que ficou vendido. **Decisões da operadora:** o frete fica
  com quem vendeu (grupo ou pessoa) na devolução de parte; a quantidade
  parcial de um mesmo item entrou já. **Escolhas do agente, a
  confirmar:** o frete volta quando o pedido inteiro acaba devolvido,
  mesmo que em duas rodadas; dá para pedir mais de uma devolução no mesmo
  pedido enquanto a janela de 7 dias estiver aberta, uma por vez; antes da
  entrega a desistência continua sendo do pedido inteiro; cada rodada
  nova zera a confirmação de recebimento do reembolso anterior; "recebi o
  produto de volta" continua sendo um registro só por pedido. **Não
  resolvido:** repasse já pago à produtora antes da devolução (não deve
  acontecer, porque o repasse só libera depois dos 7 dias, mas não há
  trava); item devolvido ainda pode ser avaliado; a regra do frete é
  pergunta para o advogado. Texto: Termos 8.1, versão de 24/11/2026, não
  publicada. Entrou durante o congelamento, a pedido da operadora.

- **D100 — Teste fechado a partir de 11 de abril de 2027: só vende quem a
  moderação convidou (2026-11-25).** Muda a D98 num ponto: em vez de
  ninguém de fora usar o sistema até o scan, em 11/04/2027 começa um
  teste pequeno, com pessoas e grupos convidados. A abertura ao público
  continua esperando o curso de cibersegurança e o scan feito pela
  operadora. **Como funciona:** a variável `MODO_TESTE_FECHADO=true` na
  API liga o modo. Com ele ligado, só pede autorização para vender quem
  está na lista de convidados (`convite_teste`): a pessoa pelo e-mail da
  conta, o grupo pelo endereço dele. A lista é mantida na aba Convites
  do `/moderacao` (grant `moderacao / gerenciar`). A recusa é do
  servidor, nos serviços de solicitação da pessoa e do grupo e no envio
  do documento da solicitação, então quem não foi convidado não chega a
  mandar documento. As telas leem o estado do servidor
  (`teste_fechado` em `/auth/vendedor/tier` e no status do grupo) e
  trocam o formulário por um aviso: no "Quero vender", no interruptor de
  vendedor das Configurações do perfil e na autorização de venda das
  Configurações do grupo. Com a variável desligada nada muda.
  **Decisões da operadora:** fazer agora; criar grupo continua aberto no
  modo de teste (o grupo existe, só não vende sem convite); o teste
  começa em 11/04/2027. **Escolhas do agente, a confirmar:** o convite
  só abre a porta do pedido, e a moderação continua aprovando cada
  inscrição; quem já está aprovado ou com pedido em análise não é
  afetado ao ligar o modo; tirar um convite não revoga uma aprovação
  (para isso existe "revogar"); quem anuncia por um grupo convidado
  precisa também do próprio convite de pessoa; não há número máximo no
  código, a lista é o teto; comprar continua aberto a qualquer conta.
  **Em aberto:** se o código abre no mesmo dia 11/04/2027 (como diz a
  D98) ou só depois do scan, já que agora haverá dados de gente real no
  ar; um aviso de "fase de teste" no cadastro de quem compra; o que do
  roteiro de deploy precisa estar pronto para o teste. Entrou durante o
  congelamento, a pedido da operadora.

- **D101 — A suspensão de uma conta passa a valer também para quem vende
  (2026-11-25).** Nasceu da pergunta "o que fazer quando alguém diz que
  uma conta foi criada por um criminoso" (jornada F9). A suspensão já
  bloqueava o login, derrubava as sessões, tirava os anúncios da vitrine
  e cancelava os pedidos que a conta tinha feito como compradora.
  Faltavam quatro coisas, e as quatro entraram: **(1)** a moderação
  suspende uma conta direto, na aba Usuários, buscando pelo endereço do
  perfil; antes só dava por uma denúncia julgada, e a denúncia contra
  pessoa só nasce de um pedido. A busca devolve nome, endereço, anúncios
  no ar e vendas em aberto, sem e-mail nem contato. **(2)** o perfil da
  conta suspensa deixa de abrir, como o de conta apagada. **(3)** o
  anúncio de quem está suspenso deixa de abrir pelo link direto, e a
  compra (avulsa ou pelo carrinho) é recusada com "não está recebendo
  pedidos no momento". **(4)** as vendas pessoais da conta são
  encerradas: pedido sem pagamento confirmado é cancelado, o estoque
  volta e quem comprou é avisado só do fato (a conta foi suspensa, a
  moderação está verificando, guarde o comprovante do Pix). O aviso automático não
  promete devolução (o banco só devolve Pix em caso de fraude, não por
  desacordo comercial) e não fala em golpe nem em boletim de ocorrência:
  a suspensão pode ter outro motivo, e a orientação a cada pessoa é da
  operadora, caso a caso. Também não diz que a plataforma "não se
  responsabiliza": nessa hora, soa como lavar as mãos; pedido com pagamento confirmado não é
  cancelado (a regra do dinheiro continua), mas quem comprou recebe o
  aviso novo `vendedor_suspenso`, com sino e push. **Escolhas minhas, a
  confirmar:** venda feita pelo grupo não é tocada, porque quem vende é
  o grupo; reativar a conta devolve perfil e anúncios, mas não desfaz os
  cancelamentos; o motivo da suspensão continua sendo mostrado à dona da
  conta, então deve ser neutro. Sem mudança de banco. Entrou durante o
  congelamento, a pedido da operadora.

- *(Mudada pela D132 em 2026-12-13: para a pessoa, a conversa passou a ser exigida.)*
- **D102 — Conhecer quem vende antes de aprovar: a moderação registra a
  conversa e a visita (2026-11-25).** Ideia da operadora, vinda da
  mesma conversa da D101: o pior caso é a conta de vendedora criada com
  dados de outra pessoa, e documento se falsifica, mas uma horta, uma
  cozinha ou um ateliê, não. Como gerente de banco faz com alguns
  clientes, a operadora conversa por WhatsApp e, quando dá, visita quem
  pede para vender. **No sistema:** os cartões das abas Vendedores e
  Grupos da moderação ganharam o bloco "Conhecer quem vende", com duas
  marcas (conversa feita ou não, visita feita ou não), a lista do que
  já foi registrado e um formulário: tipo (conversa por WhatsApp,
  chamada de vídeo ou visita), o dia em que aconteceu e uma anotação
  opcional, com botão Salvar. Chamada de vídeo conta como conversa. O
  registro é da pessoa ou do grupo, não do pedido: continua valendo se
  ela pedir de novo. Tabela nova `vendedor_contato`; tirar um registro
  não apaga a linha. **Escolhas minhas, a confirmar:** não trava a
  aprovação, só mostra o que falta; só a moderação lê (a dona do pedido
  não vê os registros nem a anotação); data no futuro é recusada.
  **Em aberto:** a Política de Privacidade deve dizer que a moderação
  guarda o registro desses contatos e por quanto tempo; como dizer
  "conversei e visitei" sem que isso vire promessa de garantia a quem
  compra (pergunta para o advogado). Entrou durante o congelamento, a
  pedido da operadora.
- **D103 — A moderação pode suspender um grupo (2026-11-26).** Pergunta
  da operadora: o sistema deveria ter a opção de suspender um grupo?
  **O buraco:** contra um grupo só existia "revogar a autorização de
  venda", que impede anúncio novo e mais nada: os anúncios já publicados
  continuavam na vitrine e os pedidos continuavam entrando. E a
  suspensão de pessoa (D101) não alcança os pedidos do grupo. Quem
  aplicasse golpe vendendo pelo grupo seguia recebendo Pix na chave do
  grupo. **No sistema:** na aba Grupos da moderação, em "Ver histórico",
  cada cartão ganhou "Suspender grupo" e, depois, "Reverter suspensão",
  os dois com motivo obrigatório. Suspenso, o grupo sai do ar: a página
  pública, os anúncios (vitrine, link direto e prévia de link) e a
  compra; ninguém publica anúncio por ele. As vendas em aberto seguem a
  regra da D101: sem pagamento confirmado, canceladas com aviso; com
  pagamento confirmado, ficam e quem comprou é avisado para guardar o
  comprovante. Quem criou o grupo e quem pediu a autorização recebem o
  motivo. Fica na trilha da moderação (`admin_action_log`,
  `suspender_grupo` / `reativar_grupo`). Três colunas novas em `grupo`
  (`suspenso_em`, `suspenso_por`, `suspenso_motivo`). **A tabela "o que
  acontece":** pedido da operadora no mesmo dia. Antes de confirmar
  qualquer suspensão, de grupo ou de conta individual, a tela mostra uma
  tabela com o que a ação alcança e o que não alcança; são duas tabelas,
  uma para cada caso. O cartão "Bloqueio de conta", na tela de
  Segurança, explica que bloqueio não é suspensão e leva à moderação.
  **Escolhas minhas, a confirmar:** a página do grupo some para todo
  mundo, inclusive para as integrantes (as telas internas do grupo
  continuam); o caixa e a prestação de contas continuam visíveis às
  integrantes; as contas das integrantes não são tocadas; reverter não
  desfaz os cancelamentos; o botão fica só nos cartões da fila de
  autorização, então um grupo que nunca pediu para vender não tem como
  ser suspenso pela tela. **Em aberto:** as integrantes não veem, dentro
  do grupo, um aviso de que ele está suspenso (só as duas responsáveis
  são avisadas); os Termos não citam a suspensão de grupo (advogado).
  Entrou durante o congelamento, a pedido da operadora.
- **D104 — Na fase de teste ninguém paga mensalidade (2026-11-27).**
  Pergunta da operadora: na fase de teste as mensalidades não são
  cobradas; como o sistema cuida disso? **O buraco:** não cuidava. A
  mensalidade (D93) corria igual com o teste fechado (D100) ligado ou
  desligado: a convidada publicava, o mês de teste começava, vencia e,
  sete dias depois, os anúncios saíam da vitrine. O contorno era dar
  cortesia a cada uma, à mão; preço em R$ 0,00 não servia, porque o
  período vencia do mesmo jeito e não havia o que pagar. **No sistema:**
  uma regra só, `MensalidadeService.semCobranca()`, verdadeira enquanto
  `MODO_TESTE_FECHADO=true`. Com ela ligada: publicar não começa o mês de
  teste; ninguém vence nem é suspenso (vitrine, compra e publicação
  liberadas, inclusive para quem tinha período vencido); os avisos de
  vencimento não saem; o site recusa comprovante; a caixa das
  Configurações mostra a situação "sem cobrança na fase de teste", sem
  valor nem Pix; o texto "Quanto custa vender" diz o mesmo; a aba
  Mensalidades avisa a operadora que a cobrança está desligada. Sem
  coluna nova no banco. **Ao desligar o teste fechado:** a varredura das
  8h começa o mês de teste de quem já vende e avisa cada uma ("Seu mês
  de teste começou"), então ninguém é cobrado antes de um mês inteiro de
  aviso. **Escolhas minhas, a confirmar:** a cobrança anda junto com o
  teste fechado, sem interruptor separado; os períodos gravados antes de
  ligar o modo não são apagados nem esticados, então quem tinha um
  período vencido volta a ficar vencida no dia em que o modo for
  desligado (no ar isso não acontece, porque o teste começa com o modo
  ligado); cortesia e conferência continuam possíveis pela aba, mas não
  fazem falta. **Em aberto:** Termos 10.7, rascunho novo, para o
  advogado. Entrou durante o congelamento, a pedido da operadora.

- **D105 — O cadastro fiscal busca a razão social na Receita (2026-11-27).**
  Ao digitar um CNPJ completo e válido (MEI ou empresa), o formulário
  consulta a base pública da Receita pela BrasilAPI, a mesma consulta que
  a moderação já usava (2026-10-26), e preenche a razão social. Três
  cuidados combinados com a operadora: (1) o CPF que vem embutido no nome
  do MEI ("NOME + CPF") é tirado no servidor antes de responder, porque a
  razão social aparece em telas públicas; (2) quem preenche recebe só nome,
  MEI e situação, nunca o quadro de sócios; (3) limite de 10 consultas por
  conta a cada 10 minutos. O campo continua editável e o que a pessoa
  digitou não é trocado; com o serviço fora do ar, ela digita como antes.
  Avisos que não bloqueiam: CNPJ não encontrado, marcado MEI sem ser (e o
  contrário), situação diferente de ATIVA. **Perda aceita:** a conferência
  "razão social digitada x oficial" da moderação passa a bater quase
  sempre; valem as outras (CPF embutido do MEI, quadro de sócios).
  **Em aberto:** linha nova no item 4.2 da Política de Privacidade de
  25/11, ainda não publicada. Entrou durante o congelamento, a pedido da
  operadora.

- **D106 — Quem vende não troca o CPF sozinha; a correção passa pela
  moderação (2026-11-27).** Até aqui qualquer conta trocava ou apagava o
  CPF nas Configurações a qualquer momento. A moderação aprova quem vende
  conferindo aquele CPF, e é ele que vai no pedido para a nota e a
  declaração; trocado depois, a aprovação valia para um número que ninguém
  conferiu. **Regra:** com pedido de venda em análise (pendente ou
  aguardando documento) ou aprovado, da pessoa ou de um grupo que ela
  pediu, o CPF não muda nem sai direto. A pessoa pede a correção no próprio
  campo (CPF certo e uma explicação opcional), a moderação vê o CPF que
  estava e o pedido, e aprova (troca na hora, com aviso) ou recusa (com
  motivo, que a pessoa lê). Um pedido em aberto por conta; a pessoa pode
  desistir. Quem só compra, ou teve o pedido de venda recusado ou
  revogado, continua editando livremente. **Histórico:** tabela
  `usuario_cpf_correcao` (pedido e decisão) e, na aprovação, uma linha no
  histórico fiscal com o CPF que saiu. Ao apagar a conta os pedidos de
  correção saem; o histórico fiscal segue a retenção de 6 anos.
  **Escolhas do agente, a confirmar:** aprovar não devolve a conta para
  "em análise" nem tira anúncios do ar; a troca livre de CPF por quem só
  compra continua sem histórico; limite de 5 pedidos por hora.
  **Em aberto:** linha nova no item 3 da Política de Privacidade de 25/11,
  ainda não publicada. Entrou durante o congelamento, a pedido da
  operadora.

- **D107 — A prestação de contas pública da plataforma volta, agora com o
  serviço pago (2026-11-27).** Pedido da operadora, ao pensar numa rede de
  instalações: quem cobra mensalidade de produtoras e se alinha à economia
  solidária mostra para onde o dinheiro vai. Revoga a parte da D94 que
  tirou a consulta; restaura a D79 como a D89 a deixou (só dinheiro, sem
  horas). **Voltou:** o nível implícito `financeiro / consultar` no grupo
  da plataforma, a lente de consulta ("Prestação de contas" no seletor,
  só a aba de Finanças), `GET /auth/grupos/consulta`, o resolver de
  consulta e a máscara do resumo. **Não voltou:** a D82 (link de doação e
  botão do Apoia.se); no lugar, quem consulta lê um aviso dizendo que são
  as contas da Feirinha e que o site se mantém pela mensalidade.
  **Novo:** cada mensalidade paga é lançada no livro como "Mensalidade de
  <quem pagou>" (D93); em consulta o lançamento aparece só como
  "Mensalidade", com valor e data. **Limites conhecidos, aceitos pela
  operadora ao pedir:** (1) com poucas pagantes, valor e data permitem
  deduzir de quem é o lançamento; (2) a operadora é pessoa física, então a
  receita publicada é parte da renda dela; (3) as entradas nascem no
  sistema, mas os gastos são lançados à mão, então é declaração e não
  auditoria. **Em aberto:** Termos 10.8 e Política 3.8/4.3 (rascunhos
  novos na versão de 25/11, não publicada, para o advogado);
  `docs/TERMO_DE_PARTICIPACAO_GRUPO_FEIRINHA_TOP.md` volta a combinar com
  as contas abertas, mas ainda fala em doação e precisa de revisão. Na
  fase de teste não há mensalidade (D104), então a consulta mostra só os
  gastos. Entrou durante o congelamento, a pedido da operadora.
- **D108 — O identificador do aparelho deixa de mudar a cada atualização
  do navegador (2026-11-28).** Pergunta da operadora, ao ver que uma
  conta usada em poucos aparelhos aparecia com 20 em três meses: dá para
  o identificador encontrar de fato o celular ou o computador? **A
  causa:** o identificador era calculado com o texto inteiro de
  identificação do navegador, que traz o número da versão; cada
  atualização criava um aparelho novo, e virar o celular também. Quem
  era proibida num aparelho escapava atualizando o navegador. **A
  regra nova:** entram o tipo do navegador e o sistema (por exemplo
  "Chrome/Android"), o tipo de aparelho, o tamanho da tela sem
  orientação e a profundidade de cor; ficam de fora as versões, a
  orientação, o zoom e o IP. É a mesma regra que a sessão já usava para
  não deslogar a cada atualização. A operadora pediu que o tipo do
  navegador continuasse no cálculo, porque separa melhor um celular de
  outro. **O limite, aceito:** o identificador descreve o tipo de
  aparelho, não o exemplar; dois celulares iguais com o mesmo navegador
  têm o mesmo, e tudo é informado pelo navegador, podendo ser forjado.
  **Por causa desse limite:** o sistema não proíbe mais sozinho, para
  todo mundo, um identificador que outra conta usou nos últimos 90 dias
  (encerra só as sessões da conta envolvida); e a proibição geral pelo
  painel mostra quantas contas seriam barradas e pede confirmação.
  **Histórico:** as linhas antigas podem ser unificadas pelo script
  `API/scripts/unificar-aparelhos.js` (simulação por padrão); na dev, 86
  linhas viram 31. Sem coluna nova no banco e sem dado novo coletado,
  então a Política de Privacidade (3.3) não muda. A explicação para
  estudo está em `docs/COMO_OS_APARELHOS_SAO_GUARDADOS.md`. **Escolhas
  minhas, a confirmar:** a janela de 90 dias; a linha do aparelho passa
  a guardar o navegador visto por último; publicar o documento de estudo
  em `docs/`. **Em aberto:** um identificador gravado
  no navegador, mais preciso, ficou para depois (exige item novo na
  Política). **Corrigido no mesmo dia, a pedido da operadora:** o limite
  de tentativas por aparelho nunca era aplicado, por um erro anterior na
  busca do aparelho; agora funciona. Ele e os detectores de ataque por
  aparelho contam só pelo aparelho quando o identificador é de no máximo
  uma conta, e por aparelho mais faixa de rede quando é de várias. Para
  isso a tentativa de login passou a guardar o IP e a faixa de rede
  (`login_attempt.ip_address` e `ip_faixa`), e a Política 3.3 diz isso
  (rascunho, para o advogado). **Unificação aplicada na dev** em
  2026-11-28, depois de backup: 86 aparelhos viraram 31. Detalhe das
  correções em `privado/`. Entrou durante o congelamento, a pedido da
  operadora.
- **D108, complemento (2026-11-28, à noite).** Três ajustes pedidos pela
  operadora depois de ler a regra. (1) Senha errada numa conta só não
  segura mais o aparelho: o bloqueio da própria conta já cobre o caso, e
  a espera do aparelho só fazia uma pessoa atrapalhar outra com um
  aparelho igual. (2) A "faixa de rede" da contagem por aparelho e rede
  ficou estreita: /24 do IPv4 e /48 do IPv6, perto de "a mesma conexão",
  em vez do bloco inteiro da operadora. (3) A porta de origem do IPv4
  passa a ser guardada no registro de atividade e nas tentativas de
  login (`porta_origem`): em CGNAT vários clientes saem pelo mesmo IP, e
  a porta é o que os distingue. A porta só é conhecida em conexão direta
  ou quando o proxy a repassa no cabeçalho `x-client-port`
  (`CLIENT_PORT_HEADER`); é dado de registro, nenhuma regra a usa.
  **Pendência de deploy:** configurar o proxy para repassar a porta,
  sobrescrevendo o cabeçalho; sem isso a coluna fica vazia.
- **D109 — O bloqueio por senhas erradas não tranca mais a dona da conta:
  o aparelho conhecido (2026-11-28).** Proposta da operadora: em vez de
  bloquear o aparelho, bloquear a combinação conta e aparelho, deixando
  entrar o aparelho que a dona já usa. **O buraco:** o bloqueio (5 erros
  em 15 minutos) é da conta; quem sabe o e-mail de alguém a mantinha sem
  conseguir entrar errando a senha de propósito. **Por que não o
  identificador do aparelho, nem com a versão do navegador:** ele é
  feito de dados comuns e forjáveis, e aqui o erro de identificação abre
  a porta. **No sistema:** depois de um login certo, o navegador recebe
  um código sorteado num cookie httpOnly (`aparelho`, 180 dias). No
  banco fica só o resumo dele, por conta (`usuario_aparelho_conhecido`).
  Passam a existir dois contadores de erros: o dos navegadores
  desconhecidos, que bloqueia a conta só para desconhecidos, e o de cada
  código, que trava só aquele código. Um não enche o outro. O código não
  dispensa senha nem 2FA e não vale contra bloqueio de administradora ou
  da detecção de ameaças. Trocar ou redefinir a senha revoga os códigos;
  cada conta guarda no máximo 20; apagar a conta apaga todos; a
  exportação de dados da conta lista as datas. **Corrigido junto:** as
  senhas erradas de uma conta eram somadas contra qualquer pedido de
  quem estivesse logada nela, e a dona podia ter o próprio IP bloqueado
  durante o ataque; agora só são julgadas no pedido de login, e as
  recusas por conta já bloqueada não somam. **Política 3.10** ganhou o
  item do aparelho conhecido (rascunho; advogado). **Escolhas minhas, a
  confirmar:** 180 dias; 20 por conta; o mesmo código serve a duas contas
  no mesmo navegador; o cookie não é apagado ao sair; o caminho de
  redefinição de senha com 2FA continua valendo o bloqueio para todos;
  nenhuma tela mostra ou revoga os aparelhos conhecidos (só a troca de
  senha). **Em aberto:** uma tela para a pessoa ver e revogar os
  aparelhos conhecidos; avisar por e-mail quando a conta é bloqueada por
  tentativas. Entrou durante o congelamento, a pedido da operadora.
- **D110 — Todo bloqueio guarda exatamente por que aconteceu
  (2026-11-28).** Pergunta da operadora: não é certo registrar o porquê
  de um IP, um aparelho ou uma conta ter sido bloqueado? **O que havia:**
  o IP bloqueado e as ações automáticas já guardavam bem o motivo; a
  conta bloqueada guardava só um código curto; o aparelho proibido (numa
  conta ou para todos) guardava apenas quem e quando; e o navegador
  conhecido travado (D109, do mesmo dia) guardava só a hora do fim.
  **No sistema:** um formato único (`motivoBloqueio.ts`) com a regra, a
  frase com os números do momento, quem decidiu (sistema ou pessoa) e os
  registros que serviram de base. Gravado nos dez pontos do código que
  criam bloqueio: `usuario_lockout.detalhes`, `reason` e `detalhes` em
  `usuario_forbidden_device` e `forbidden_device`, e `bloqueado_em`,
  `bloqueado_motivo` e `bloqueado_detalhes` no aparelho conhecido. Decisão
  de pessoa sem texto fica registrada como "sem motivo escrito", nunca em
  branco. O painel de Segurança ganhou a coluna "Motivo" nas tabelas de
  contas bloqueadas e de aparelhos proibidos, com janela de detalhe. A
  mensagem mostrada a quem foi bloqueado continua genérica. A exportação
  de dados da conta traz os bloqueios e os aparelhos proibidos com a frase
  do motivo, sem os endereços de quem tentou entrar. **Escolhas minhas, a
  confirmar:** os ids das provas vão dentro do JSON, sem chave estrangeira;
  o código curto `too_many_failed_attempts` foi mantido em `reason`, porque
  o resto do sistema reconhece o bloqueio por ele. **Motivo obrigatório
  nos bloqueios manuais** (pedido da operadora, no mesmo dia): bloquear
  uma conta, proibir um aparelho numa conta e proibir um aparelho para
  todos exigem o motivo escrito, com pelo menos 3 letras; o painel abre
  uma janela pedindo o texto e o servidor recusa sem ele
  (`MOTIVO_OBRIGATORIO`). **Em aberto:** bloqueios antigos ficam sem
  detalhe; desbloquear e liberar um aparelho ainda não pedem motivo.
  Entrou durante o congelamento, a pedido da operadora.

- **D108 — O código não abre no começo do projeto (2026-11-28).** Decisão
  da operadora. Revoga a parte da D98 que marcava a abertura do
  repositório para 11/04/2027; o teste fechado (D100) e o deploy depois do
  curso e do scan (D98) continuam. **Motivo, nas palavras dela:** publicar
  o código expõe como o sistema avalia e filtra tentativas de invasão;
  abrir com responsabilidade pediria um pentest de caixa branca, que é
  tanto trabalho quanto conferir automaticamente o Pix — fora do alcance
  de uma pessoa só agora. **Fica:** o repositório privado; o alinhamento
  com a economia solidária pela gestão (prestação de contas pública, D107;
  regras e preço publicados). **Sem data para abrir:** a operadora gostaria
  de abrir um dia, depois de um pentest de caixa branca; não é promessa.
  **Textos reescritos no mesmo dia:** Termos 2.1 e 11.1 ("o código
  pertence à responsável e não é público"), `README.md`, `docs/README.md`,
  `CONTRIBUTING.md`, Termo de Participação 2.1 e 6.1, e `license` do
  `API/package.json` (`UNLICENSED`). **Em aberto:** publicar os Termos
  novos em `/admin/termos`; os três arquivos `LICENSE` (AGPL) continuam no
  repositório até a operadora decidir a licença; a cláusula de
  contribuição é provisória, a conferir com advogada.

- **D111 — Etiqueta e cotação pelo Melhor Envio, com a conta de quem vende
  (2026-11-29).** Pedido da operadora, que perguntou se o site podia se
  ligar a um serviço que busca o pacote em casa. Revê a decisão "sem
  Melhor Envio/agregadores" do `FRETE_E_POSTAGEM.md` §6. **O que entrou:**
  quem vende (pessoa ou grupo) conecta a própria conta do Melhor Envio em
  Configurações; o frete do despacho passa a ser cotado nessa conta e a
  etiqueta é comprada pelo pedido, na fila de Entregas, com o saldo da
  carteira dela. **O que não mudou:** quem não conecta segue na estimativa
  e no balcão; o dinheiro do frete não passa pela plataforma (D73
  continua); o servidor sem as variáveis `MELHOR_ENVIO_*` não mostra nada.
  **Escolhas do agente, para a operadora confirmar:** o método continua
  `correios` (sem quarto método de entrega); entre os serviços cotados o
  site oferece o mais barato com coleta e, sem nenhum, o mais barato;
  seguro, aviso de recebimento e mão própria desligados; o PDF da etiqueta
  não é guardado (abre no Melhor Envio); tokens cifrados no banco com
  chave que só existe no ambiente da API. **Em aberto:** (1) a coleta não
  é pedida pelo site, porque a documentação pública deles não tem essa
  chamada; o site escolhe serviço com coleta e avisa; (2) nada foi
  testado contra o Melhor Envio real, só com respostas simuladas; falta
  cadastrar o aplicativo no sandbox; (3) a Política de Privacidade precisa
  declarar o envio de nome, CPF, telefone e endereço ao Melhor Envio antes
  de ligar em servidor de verdade (redigido no mesmo dia, versão de 29/11;
  falta publicar); (4) o despacho continua exigindo que
  quem vende emita nota, então vendedora informal não chega a ver a
  integração (resolvido no mesmo dia pela D112); (5) sem avisos
  automáticos (webhook) e sem etiqueta para compra em nome de grupo.
  Entrou durante o congelamento, a pedido da operadora. Detalhes em
  `FRETE_E_POSTAGEM.md` §7.

- **D112 — Quem vende só com CPF pode despachar (2026-11-29).** Decisão da
  operadora, para a amiga artesã poder vender com envio. Revê a regra
  "Correios só para quem emite nota" (D30, `NOTA_FISCAL.md`). **O que
  mudou:** ligar o despacho pede só o cadastro fiscal respondido; o perfil
  `nao_contribuinte` não é mais recusado, na pessoa e no grupo. A tela
  mostra um aviso a quem está nesse perfil. **O que o agente respondeu à
  pergunta "é contra as regras do Melhor Envio ou contra a lei?":** o
  Melhor Envio aceita envio sem nota, com declaração de conteúdo, e avisa
  que a transportadora pode recusar pacote com cara de venda comercial; a
  declaração é para quem não é contribuinte do ICMS, e quem vende com
  frequência em geral é contribuinte, então o uso por uma vendedora
  habitual é uma zona cinzenta cuja responsabilidade é de quem assina a
  declaração; o caminho sem risco é o MEI, que o sistema já aceitava.
  Isso não é parecer jurídico. **Risco assumido:** o que motivou a trava
  em agosto continua de pé (pacote retido; exposição da plataforma se a
  regra de responsabilidade solidária da reforma tributária alcançar este
  caso). **Textos:** Termos 5.6, 7.1 a 7.3 e 7.3-A; versão de 29/11, não
  publicada. **Em aberto:** conferir com contadora ou advogada; a etiqueta
  pelo Melhor Envio numa venda de GRUPO continua exigindo o CNPJ do grupo;
  desde abril de 2026 a declaração de conteúdo é eletrônica (DC-e) e não
  foi verificado se a API do Melhor Envio a emite sozinha.

- **D113 — Uber Direct: entregador chamado pelo pedido de Delivery
  (2026-11-29).** **RETIRADA em 2026-11-30 pela D114**, antes de ser usada:
  código, tabela e textos saíram. O registro abaixo fica como história.
  Pedido da operadora. **O que é:** quem vende (pessoa ou
  grupo) cadastra as credenciais da própria conta do Uber Direct; num
  pedido de Delivery, quem pode dar a baixa vê quanto a Uber cobra e chama
  o entregador pelo card da fila de Entregas. **O que não mudou:** a taxa
  de Delivery que o comprador paga é a que a vendedora definiu; o dinheiro
  da corrida não passa pela plataforma (D73 continua); a baixa do pedido é
  manual; servidor sem `UBER_DIRECT_TOKEN_KEY` não mostra nada. **Por que
  a conta entra por três campos colados, e não por um botão "conectar":**
  a documentação da Uber só descreve acesso por credenciais da própria
  conta; não há tela de autorização para um site agir em nome de outra
  empresa. **Escolhas do agente, para a operadora confirmar:** o método
  continua `local` (sem quarto método); o frete do checkout NÃO é cotado
  na Uber, então a diferença entre a taxa cobrada e a corrida fica com
  quem vende (a tela mostra a diferença antes de confirmar); o entregador
  só é chamado depois de a pessoa ver o preço; se ninguém atende, a Uber
  devolve o pedido a quem vende (`undeliverable_action: return`); numa
  venda de grupo, pedido levado pela Uber não gera repasse de entrega a
  quem deu a baixa; credenciais cifradas com chave que só existe no
  ambiente da API. **Em aberto:** (1) nada foi testado contra a Uber
  real, só com respostas simuladas, e a página de referência dos campos
  não abriu na leitura (os nomes vêm dos exemplos dos guias); (2) a
  documentação lida não diz se o Uber Direct atende o Brasil por cadastro
  direto ("disponível em regiões selecionadas"): confirmar ao criar a
  conta; (3) o cadastro de endereço do site não tem campo de número, e a
  Uber localiza pelo endereço: rua e complemento vão em duas linhas, e
  pode haver recusa de endereço; (4) sem avisos automáticos (webhook): o
  estado é consultado quando alguém toca em "Atualizar"; (5) taxa de
  cancelamento cobrada pela Uber não é registrada no pedido; (6) o pedido
  cancelado ou devolvido pelo comprador não cancela a corrida sozinho; (7)
  a Política (4.2) fala em possível tratamento de dados fora do Brasil:
  conferir com advogada; (8) no card de Frete dos Gastos, o valor da
  corrida aparece na mesma linha do que foi "pago nos Correios". Entrou
  durante o congelamento, a pedido da operadora. Detalhes em
  `FRETE_E_POSTAGEM.md` §8.

- **D114 — Sai o Uber Direct; entra o Delivery por km com motoboy chamado
  pelo WhatsApp (2026-11-30).** Pedido da operadora, um dia depois da D113:
  em vez de uma empresa de entregas, a entrega é de motoboys locais,
  avisados num grupo de WhatsApp. **Decidido pela operadora:** (1) a
  mensagem não é enviada por robô: um botão abre o WhatsApp de quem vende
  com o texto pronto, e ela escolhe o grupo; (2) o motoboy aceita por um
  link, e o primeiro que aceitar leva; (3) o valor por distância é cobrado
  de quem compra, no checkout. **Escolhas do agente, para a operadora
  confirmar:** o valor é `taxa do Delivery + R$ por km × km de rota`, e o
  valor por km é opcional (sem ele, tudo como antes); a distância vem do
  LocationIQ (grátis, chave que o servidor já tinha) ou do Google Routes,
  se houver `GOOGLE_MAPS_API_KEY`; com o mapa fora do ar o checkout cobra
  só a taxa fixa, em vez de recusar o Delivery; o serviço de mapas recebe
  rua, bairro, cidade e CEP, sem complemento, nome nem telefone; a
  mensagem ao grupo leva só bairros, distância e valor; o motoboy não tem
  conta e informa nome e WhatsApp, que ficam no pedido; quem vende pode
  oferecer ao motoboy um valor diferente da taxa cobrada; o link é
  assinado com o `EMAIL_VERIFY_SECRET` e não fica no banco; o método
  continua `local` e a baixa continua manual; numa venda de grupo o
  repasse de entrega a quem deu a baixa não mudou. **Em aberto:** (1) o
  link vale para quem o tiver, e o nome e o WhatsApp do aceite não são
  conferidos: quem vende precisa olhar quem aceitou; (2) o motoboy é uma
  pessoa sem conta cujos dados ficam no pedido, e o serviço de mapas pode
  tratar endereços fora do Brasil: conferir Política 3.6 e 4.2 e Termos
  7.3-B com advogada; (3) o Google Routes não foi testado (sem chave no
  servidor de desenvolvimento); o LocationIQ foi; (4) sem número no
  endereço, a rota é medida até a rua; (5) grupo que paga o motoboy pelo
  caixa precisa acertar o repasse de entrega à mão; (6) a página
  `/corrida/…` é a primeira porta pública (sem login) que mostra dado de
  pedido: entra na lista do pentest. Entrou durante o
  congelamento, a pedido da operadora. Detalhes em `FRETE_E_POSTAGEM.md`
  §8.

- **D115 — O repositório abre; o código volta a ser software livre
  (2026-12-05).** Decisão da operadora. Desfaz a D108. **Motivo, nas
  palavras dela:** encontrou uma parceria que quer aprender a programar
  com o sistema. **Licença:** AGPL-3.0, a dos três arquivos `LICENSE`,
  que nunca saíram do repositório. **Textos devolvidos à redação anterior
  à D108:** Termos 2.1 e 11.1 ("software livre, licença AGPL"),
  `README.md`, `docs/README.md`, `CONTRIBUTING.md`, Termo de Participação
  2.1 e 6.1 (sem a palavra "gratuito", por causa da mensalidade da D93) e
  `license` do `API/package.json`. **Histórico do git, conferido antes de
  abrir:** nenhuma chave de serviço real; `privado/` nunca foi versionada;
  o primeiro commit traz, num arquivo de carga apagado em seguida, uma
  senha antiga em texto puro, o e-mail e o WhatsApp da operadora. Foi
  oferecida a reescrita do histórico trocando só esses valores; a
  operadora escolheu abrir o repositório como está, para manter o
  histórico original como registro de autoria. **O risco que a D108
  apontava continua:** o código mostra como o sistema avalia tentativas
  de invasão; não há instância em produção até o deploy (D98), e o
  pentest de caixa branca passa a ser feito com o código já aberto.
  **Federação:** a operadora quer o sistema federado; fica como desenho
  para depois do deploy (catálogo público somente leitura, puxado de
  instâncias numa lista de confiança; a venda fica na instância de quem
  vende). **Em aberto:** publicar os Termos em `/admin/termos`; trocar a
  senha antiga onde ainda for usada; conferir se o CEP usado em
  `API/tests/services/freteService.test.ts` é pessoal; registro do
  programa no INPI, sugerido como prova de autoria.

- **D116 — Federação entre feirinhas: a vitrine federa, a venda não
  (2026-12-05).** Decisão da operadora, depois de abrir o código (D115):
  várias instalações da Feirinha mostram os anúncios umas das outras.
  **O desenho, combinado ponto a ponto com ela:** (1) cada feirinha
  publica um catálogo público, somente leitura, com o que um visitante
  deslogado já vê; (2) cada feirinha tem uma lista de confiança, cadastrada
  à mão pela operadora, e BUSCA os catálogos dessa lista de tempos em
  tempos, ninguém de fora empurra nada para dentro (por isso não é
  ActivityPub, que exige caixa de entrada aberta); (3) os anúncios de fora
  entram na MESMA lista do Mercado, com os mesmos filtros e a mesma
  ordenação dos de casa, só com a marca da feirinha de origem; (4) o toque
  no anúncio, e no nome de quem vende, abre a página na feirinha de origem;
  pedido, Pix, comprovante, endereço e conversa ficam lá; (5) a operadora
  esconde um anúncio de fora ou corta uma feirinha inteira. **Regras para
  o tratamento igual não virar brecha:** destaque não viaja; a data vale a
  da origem, travada na primeira vez que a feirinha viu o anúncio; teto de
  anúncios por feirinha; quem recebe monta os links sozinho (endereço
  cadastrado + identificador), nunca usa link vindo do catálogo; as fotos
  são copiadas por quem recebe; avaliações e estoque não viajam.
  **Escolhas dela:** a vendedora decide se o anúncio viaja (chave "Outras
  feirinhas", ligada por padrão); mostrar anúncio de quem não paga
  mensalidade aqui é aceito; só anúncios viajam, vitrines e grupos são
  links; basta a operadora cadastrar o endereço, sem autorização da outra
  parte; sem página de aviso ao sair; anúncios de fora também na vitrine
  deslogada. **Etiquetas:** continuam livres, sem lista única; a junção
  para quem compra passa a ignorar acento e singular/plural, e as de fora
  entram nas sugestões. **A aba Usuários da parte deslogada saiu** e, com
  ela, o endereço que listava os perfis públicos: não há mais lista
  pública de pessoas. **Feito neste dia (parte 1):** a remoção da aba; o
  catálogo (`GET /federacao/catalogo`, atrás de `FEDERACAO=true`); a chave
  da pessoa e do grupo (`anuncios_viajam`); a junção de etiquetas.
  **Feito no mesmo dia (parte 2):** saiu também `GET /usuarios` (listava
  até 50 perfis públicos sem login; a operadora confirmou). A lista de
  confiança (`feirinha_confiada`, aba "Feirinhas" da moderação, grant
  `moderacao / gerenciar`): adicionar pelo endereço do site, teto por
  feirinha, buscar agora, cortar com motivo, religar, tirar da lista. A
  busca (a cada 30 minutos): só https, sem usuário/senha nem porta; o
  nome é resolvido aqui e todo endereço que ele devolver precisa ser de
  internet pública, e a conexão vai no endereço conferido;
  redirecionamento não é seguido; tamanho e tempo têm teto. O catálogo
  recebido é conferido campo a campo (o que não está no contrato é
  ignorado, anúncio fora do formato é descartado, texto é limpo) e
  copiado para `anuncio_federado`; as fotos são reencodadas e guardadas
  no acervo daqui. **Validade:** um anúncio de fora só vale se veio na
  última busca boa da feirinha dele e se essa busca tem menos de 6 horas;
  o que não é confirmado há 30 dias é apagado com as fotos. **Escolhas
  minhas, a confirmar:** os 30 minutos, as 6 horas, os 30 dias, o teto
  padrão de 200 anúncios e o máximo de 120 fotos novas por busca; o
  endereço padrão do catálogo é o do site seguido de
  `/federacao/catalogo` (regra nova no Caddy); `FEDERACAO_DEV_INSEGURO`
  para testar duas feirinhas na mesma máquina, ignorado em produção.
  **Feito no mesmo dia (parte 3):** os anúncios de fora entram na busca
  do Mercado (logado e vitrine deslogada) com os mesmos filtros e a mesma
  ordenação dos de casa; não entram na prateleira de uma vendedora ou de
  um grupo, nem no catálogo que esta feirinha publica (ela não repassa
  adiante os anúncios das outras). O cartão de fora (`CartaoFederado`)
  mostra "De outra feirinha: nome", não tem carrinho, estoque nem
  avaliação, e o toque abre a origem em outra aba; os links são montados
  no servidor daqui. Quem modera esconde um anúncio pelo próprio cartão,
  com motivo, e o mostra de novo na aba Feirinhas. Termos 5.8 e 12.5 e
  Política 4.5 redigidos, sem publicar. **Escolhas minhas, a confirmar:**
  abrir a origem em outra aba (a pessoa não perde a feirinha daqui); a
  etiqueta do cartão de fora filtra direto, sem a pergunta que o cartão
  de casa faz; a frase fixa "A compra é feita lá, com conta de lá".
  **Falta:** ver tudo no celular com uma segunda feirinha no ar; a
  advogada ler 5.8, 12.5 e 4.5; publicar os textos. **Para o pentest:** a busca de endereço externo
  é a primeira do sistema com destino escolhido por pessoa (SSRF), e o
  catálogo é entrada de outro servidor. Entrou durante o congelamento, a
  pedido da operadora.
  - **Parte 4 (2026-12-06): o cartão de fora ganha o carrossel e o slide da produção.** A pedido. O catálogo passa a levar, por anúncio, até 3 produções vinculadas: o identificador da atividade e a foto de capa dela (campo opcional `producoes`, sem mudar a versão do contrato; feirinha mais antiga ignora). Quem recebe confere o identificador e a foto como confere as fotos do anúncio, copia a foto para o próprio acervo e monta o link aqui, com o endereço cadastrado: `<site>/atividades/<id>`, que é página pública na origem. Link pronto que venha no catálogo continua ignorado. No cartão, mais de uma foto ou alguma produção vira carrossel; a foto abre o anúncio lá e o slide "Clique para ver a produção" abre a produção lá, em outra aba. Escolhas minhas: teto de 3 produções; a foto da produção mora na mesma coluna `imagens` do anúncio copiado, com a marca `producao`, para que toda limpeza de fotos a alcance sem mudança de tabela; as fotos do anúncio continuam no teto de 4.
  - **Parte 5 (2026-12-06): quem chega de outra feirinha tem para onde voltar; a vitrine deslogada ganha páginas.** A pedido. (a) O cartão de fora abre a página da origem numa aba nova, sem histórico. Os links do anúncio e da produção passam a levar a marca `?de=feirinha`; a página de destino (`ProdutoDetalhe`, `AtividadeDetail`) lê a marca, tira-a do endereço, mostra no topo esquerdo o botão "← Voltar · <nome da feirinha>" e faz o Voltar do navegador levar ao feed dela (`utils/chegadaDeOutraFeirinha.ts`, pelos dois caminhos de `voltarAoTopoDoFeed.ts`: marcador no histórico e CloseWatcher). A chegada fica lembrada na aba até a pessoa ir ao feed. Limite conhecido: no Chrome, sem nenhum toque na página, o Voltar do navegador pode pular a entrada criada pela página; o botão não depende disso. (b) A vitrine deslogada pedia só a primeira página (24 anúncios) e não tinha paginador; com os de fora na mesma lista, o resto ficava inalcançável. Ganhou o mesmo "Anterior / Próxima" do Mercado logado, e a volta de um anúncio reabre a página em que ele estava. Escolha minha: paginador igual ao do Mercado, em vez de rolagem sem fim.

- **D117 — Despacho só pelo Melhor Envio; sai o caminho dos Correios
  (2026-12-05).** Decisão da operadora. Vender NÃO exige Melhor Envio:
  Delivery e retirada seguem como estão. O que muda é o despacho por
  transportadora. **A regra:** (1) a opção de despacho só aparece no
  carrinho quando quem vende ligou o despacho, a conta do Melhor Envio
  dele (ou do grupo) está conectada e o Melhor Envio devolveu um serviço
  para o trecho; sem conta, sem serviço ou com a API deles fora do ar, a
  opção não aparece, os outros métodos seguem e o checkout não cai; (2) a
  chave de despacho nas Configurações só liga com a conta conectada, e
  desconectar a conta desliga a chave; (3) o selo de despacho na vitrine
  e no catálogo federado só aparece com chave ligada e conta conectada;
  (4) a baixa do despacho exige a etiqueta gerada pelo pedido. **O que
  saiu:** a estimativa por tabela dos Correios, a cotação pelo contrato
  dos Correios, o script de calibração da tabela e as variáveis
  `CORREIOS_*` e `FRETE_CORREIOS_MARGEM_PCT`. **O que ficou, de
  propósito:** a postagem digitada (rastreio, valor e recibo do balcão)
  continua valendo para pedido feito antes desta data, cotado pela
  estimativa, e para compra em nome de grupo, que a etiqueta ainda não
  suporta; desligar um caminho não pode prender pedido que já estava
  nele. O acerto de postagem dentro do grupo (quem pagou no balcão) fica
  só para esses pedidos. **Antes de decidir, o que foi dito a ela:** o
  Melhor Envio entrou em 29/11 (D111) e ainda não foi percorrido no
  celular com uma etiqueta de verdade; quem instalar a feirinha sem
  cadastrar um aplicativo no Melhor Envio fica sem despacho; a conta de
  lá pede carteira com saldo e impressão da etiqueta. Ela decidiu cortar
  mesmo assim. **Escolhas minhas, a confirmar:** a exceção dos pedidos
  antigos e da compra por grupo; desconectar a conta desligar a chave;
  marcar um anúncio como enviável só ligar o despacho sozinho com a conta
  conectada; os rótulos "Despacho" e "Envio por transportadora" no lugar
  de "Correios". **Textos:** Termos 7.1, 7.2, 7.3, 7.3-A e 12.1 e
  Política 4.2, redigidos e não publicados. **Em aberto:** percorrer a
  jornada com etiqueta no ambiente de teste do Melhor Envio; o link
  "Site dos Correios" ao lado do rastreio continua, embora a
  transportadora possa ser outra. Entrou durante o congelamento, a pedido
  da operadora.

- **D118 — Federação: o que uma feirinha confiada NÃO pode fazer com esta
  (varredura de segurança, 2026-12-07).** A pedido da operadora, depois da
  D116. A pergunta da varredura: "o que consegue uma feirinha da lista de
  confiança que virou inimiga, ou foi invadida?". O catálogo dela é
  escrito pelo servidor dela, inclusive o identificador e a data de cada
  anúncio. **Decisões e o que mudou no código:**
  (1) **Foto de fora passa pela mesma moderação de imagens das fotos
  enviadas aqui**, antes de entrar no acervo. Recusada: não é guardada, e
  o endereço fica lembrado para não ser conferido de novo a cada busca
  (cada conferência gasta cota do serviço). Serviço de moderação fora do
  ar: a foto não entra e é tentada na busca seguinte. Sem as chaves do
  serviço configuradas, vale o mesmo que para as fotos de casa (aprova).
  (2) **Teto de anúncios guardados.** Anúncio que saiu do catálogo ficava
  guardado por 30 dias; trocando os identificadores a cada busca, uma
  feirinha acumularia milhões de linhas. Agora, por feirinha, ficam
  guardados no máximo `teto_anuncios` anúncios fora do ar (os mais
  recentes); o resto é apagado na hora, com as fotos. Os escondidos pela
  moderação não contam nem são apagados por esta regra.
  (3) **Cota de novidades.** Anúncio novo que se declara criado nas
  últimas 24 h vai para o topo do Mercado; com identificador novo a cada
  busca, o mesmo anúncio "nasceria de novo" de 30 em 30 minutos. Agora só
  uma cota por feirinha a cada 24 h (10% do teto, no mínimo 5) entra com
  a data declarada; o que passar entra como se tivesse 7 dias. A conta
  fica na memória do servidor.
  (4) **O Mercado lembra a lista dos anúncios de fora por 60 segundos**,
  em vez de reler todos do banco a cada visita (a rota é pública). A
  busca dos catálogos e toda ação da moderação (esconder, mostrar,
  cortar, religar, remover, mudar o teto) limpam a memória na hora.
  (5) **Endereços IPv6 que o servidor aceita buscar:** passou de "lista
  do que é proibido" para "só a faixa pública (2000::/3), menos as faixas
  que embrulham um IPv4" (6to4, Teredo, documentação). As faixas de
  tradução fora de 2000::/3 caem sozinhas.
  (6) **Script das duas feirinhas (`scripts/federacao-dev.sh`):** com
  `--tuneis` as contas de exemplo (`*@example.com`) das duas ganham uma
  senha sorteada a cada `subir`, e as sessões delas são encerradas; sem
  túnel, volta a senha fixa do seed. Motivo: com túnel as feirinhas de
  desenvolvimento ficam na internet, a senha fixa está escrita no
  repositório, e a segunda feirinha roda com os mesmos segredos da
  primeira.
  **Mantido como estava, de propósito:** a chave "Outras feirinhas" nasce
  ligada (está dito na Política 4.5 e nos Termos 5.8); um anúncio tirado
  do ar aqui pode continuar nas outras feirinhas até a busca seguinte
  delas (até cerca de 6 h) e a cópia das fotos fica lá pela regra de cada
  uma (neste código, até 30 dias) — também já dito na Política 4.5.
  **Limites conhecidos, aceitos:** uma feirinha confiada ainda consegue
  pôr a cota do dia no topo; o TEXTO dos anúncios de fora não tem
  conferência automática (o remédio é esconder o anúncio ou cortar a
  feirinha); a cota de novidades zera quando o servidor reinicia.
  **Escolhas minhas, a confirmar:** os números (cota de 10%/mínimo 5,
  atraso de 7 dias, memória de 60 s, guardados = teto); moderar as fotos
  de fora mesmo custando cota do serviço; a foto ficar de fora quando o
  serviço de moderação falha. **Testes:** `federacaoBusca`,
  `federacaoEntrada` e `federacaoFeed` ganharam um caso para cada item.
  **Falta:** conferir no celular, com as duas feirinhas, que o Mercado e
  o "Esconder este anúncio" seguem iguais. O que cuidar no servidor para
  estas travas valerem fica no guia de cuidados do deploy, fora do
  repositório público por tratar da instalação da operadora.

- **D119 — O feed cresce com o botão "Ver mais"; sai o "Anterior /
  Próxima" (2026-12-07).** A pedido da operadora, que perguntou sobre o
  feed carregar aos poucos conforme a tela rola. **Decisão:** nas duas
  telas (Mercado logado e vitrine deslogada) o fim da lista tem o botão
  "Ver mais" e a conta "24 de N anúncios"; tocar junta os próximos 24
  embaixo, sem a tela voltar ao topo; no último lote o botão some. **Por
  que botão e não carregamento automático ao rolar** (o que foi dito a
  ela, e ela escolheu o botão): a volta de um anúncio "no mesmo cartão"
  continua simples (basta lembrar quantos lotes estavam abertos); o
  celular fraco e o servidor não trabalham sem a pessoa pedir (cada lote
  custa ao servidor montar a lista inteira); o fim da página continua
  alcançável. Trocar o botão por carregamento automático depois é um
  passo pequeno; o inverso não. **Como:** a API não mudou (`page` é o
  número do lote). A tela lembra quantos lotes abriu (na vitrine, junto
  com o cartão de origem; no Mercado, junto com a rolagem lembrada) e os
  recarrega na volta, um pedido por lote. Anúncio que se repete entre um
  lote e outro (entrou um novo no topo) não aparece duas vezes. Buscar,
  filtrar, ordenar, trocar etiqueta ou cidade volta ao primeiro lote.
  **Escolhas minhas, a confirmar:** o texto "24 de N anúncios" sob o
  botão; o botão azul vazado de largura inteira; recarregar todos os
  lotes abertos quando a aba é tocada de novo. **Limite conhecido:**
  quem abriu muitos lotes e volta faz um pedido por lote (no máximo 21,
  o teto de 500 anúncios da vitrine). **Falta:** conferir no celular; A1,
  A2 e B1, já aprovadas, voltam para a lista de conferência. Entrou
  durante o congelamento, a pedido da operadora.

- **D120 — Feed leve no celular: fotos tardias, miniaturas e cartões fora
  da tela sem desenhar (2026-12-07).** A operadora perguntou se o feed com
  "Ver mais" (D119) pesaria no celular de quem compra. O que foi dito a
  ela: o peso vem das fotos (o cartão de casa baixava todas as fotos de
  todos os slides, com até 1600 px de lado, para mostrar em uns 180 px), e
  o "Ver mais" soma os lotes na tela. Ela pediu as três medidas.
  **(1) Fotos tardias:** as fotos do cartão de casa passam a ser pedidas
  só quando o cartão chega perto da tela (`loading="lazy"`), como o cartão
  "De outra feirinha" já fazia. A moldura quadrada do cartão (28/11)
  guarda o espaço, então a lista não pula quando a foto chega.
  **(2) Cartões fora da tela sem desenhar:** nas duas grades do feed, o
  navegador pula o desenho dos cartões que não estão à vista
  (`content-visibility: auto`). Duas travas: só entra depois de a lista
  carregar e a volta "no mesmo lugar" terminar (com cartões sem desenhar o
  navegador só estima a altura, e a rolagem lembrada cairia errado); e só
  em navegador que segura a rolagem quando uma altura acima muda
  (`overflow-anchor`) — o Safari, hoje, fica como antes.
  **(3) Miniaturas:** cada foto pública (pastas `imagens` e `federacao` do
  acervo) ganha uma versão de até 640 px, JPEG qualidade 72, guardada ao
  lado dela com o mesmo nome e o sufixo `_p`. **Sem coluna nova no
  banco:** o endereço da miniatura é derivado do endereço da foto. O
  cartão do feed pede a miniatura; se ela não existir, troca sozinho pela
  foto inteira e não tenta de novo naquela visita. A página do anúncio e a
  tela cheia seguem com a foto inteira. Gerar e apagar a miniatura é
  "melhor esforço": falha nunca derruba o envio nem a remoção da foto. As
  cópias de fotos de outras feirinhas ganham miniatura do mesmo jeito.
  **Fotos antigas:** `API/scripts/gerar-miniaturas.ts` (regra em
  `miniaturasAntigas.ts`) gera as que faltam; só acrescenta arquivos, pode
  rodar de novo. **Medido no acervo de desenvolvimento:** foto de 283 kB →
  miniatura de 52 kB; foto que já era pequena (62 kB) → 42 kB. O ganho é
  grande nas fotos de câmera e pequeno nas que já eram leves.
  **Escolhas minhas, a confirmar:** 640 px e qualidade 72; derivar o
  endereço em vez de gravar no banco (menos mudança, ao preço de um pedido
  perdido por foto sem miniatura); miniatura só nos cartões do feed e das
  vitrines (`ProdutoCard`, `CartaoFederado`), não nas outras telas; as
  fotos do seed (`seed-enfeite`) ficam sem miniatura. **Limites
  conhecidos:** o Safari não ganha a medida 2; foto sem miniatura custa um
  pedido 404 antes de cair na inteira. **Falta:** conferir no celular;
  rodar o script das fotos antigas em cada instalação que já tenha fotos.
  Entrou durante o congelamento, a pedido da operadora.

- **D121 — O cartão "De outra feirinha" ganha cor própria: roxo-berinjela
  (2026-12-07).** Ideia da operadora (diferenciar pela cor), que pediu uma
  sugestão de cor escura e aprovou a proposta. **Decisão:** fundo do
  cartão `#241f2e`, faixa "De outra feirinha" `#3a2f4d`, filete de 3 px na
  borda esquerda `#9d86c9`. **Por que roxo:** era o único tom sem
  significado no app (azul = tocável, âmbar = marca e botão principal,
  verde/amarelo/vermelho = sucesso/aviso/erro; verde-azulado ficaria perto
  do azul dos links). **Regras que vieram junto:** a cor reforça a faixa
  escrita, não a substitui (quem não distingue tons, ou está no sol,
  continua lendo "De outra feirinha"); sutil de propósito, para o cartão
  de fora não chamar mais atenção que o de casa; uma cor só para todas as
  feirinhas de fora, não uma por feirinha (o nome na faixa já diz qual é).
  O azul dos links e do botão "Ver em …" não muda. **Falta:** ver no
  celular, ao lado de um cartão de casa, de dia e à noite.

- **D122 — Seguro do despacho: obrigatório para quem emite nota, opcional
  para quem vende só com CPF (2026-12-07).** Nasceu de um erro achado pela
  operadora no sandbox: com nota fiscal, o Melhor Envio recusava a etiqueta
  ("O valor segurado deve ser o mesmo da nota fiscal (se houver) e superior
  ou igual a R$ 1,00"), porque o seguro ia sempre zerado. **Decisão:** o
  despacho leva seguro no valor dos produtos (sem o frete, mínimo R$ 1,00),
  o mesmo número na cotação do checkout e na etiqueta, para o frete cobrado
  de quem compra já cobrir o seguro. Quem emite nota não escolhe (no
  despacho a nota é obrigatória para esses perfis). Quem vende só com CPF
  tem a chave "Despachar com seguro" nas Configurações, ligada por padrão.
  **Por que a escolha é de quem vende e não de quem compra:** o risco do
  pacote perdido é de quem vende até a entrega. **Por que opcional:** sem
  seguro o frete é mais barato e voltam os serviços com teto de valor
  segurado (o Mini Envios dos Correios, perto de R$ 112). **Aviso (ideia da
  operadora):** pedido cotado sem seguro que ganha a chave de uma nota leva
  o seguro na etiqueta de qualquer jeito e custa mais que o frete; o card da
  venda e a fila de entregas avisam, explicam a regra e levam às
  Configurações, roladas até o Melhor Envio. **Colunas:**
  `usuario.despacho_com_seguro`, `grupo.despacho_com_seguro`,
  `compra.frete_seguro` (`migracao_2026-12-07_despacho_seguro.sql`).
  **Escolhas minhas, a confirmar:** padrão ligado; mínimo de R$ 1,00; valor
  segurado = soma dos produtos despachados; pedido anterior (sem a marca)
  tratado como cotado sem seguro. **Falta:** conferir no sandbox e em tela.

- **D123 — Pix conferido pelo banco, para um grupo, como serviço técnico de
  quem faz o deploy (2026-12-09).** Ideia da operadora: "adicionar a
  conferência do valor recebido automaticamente poderia ser uma forma de
  serviço oferecido por quem faz o deploy, gerando a chave de API para a
  empresa e depois adicionando à variável de ambiente que só funciona para
  determinado grupo com determinada conta no banco". **Por que agora cabe e
  em outubro não cabia (D73):** os dois motivos da retirada eram (1) criar a
  credencial é tarefa de computador, impossível para quem vende pelo celular,
  e (2) a plataforma guardaria um token que move o dinheiro de cada
  vendedora. O (1) some porque quem cria é a pessoa técnica do deploy. O (2)
  não some com a variável de ambiente, então a regra nova é: **só entra
  credencial da API Pix do Banco Central com permissão de criar e ler
  cobrança**; o sistema lê as permissões que o banco concedeu e recusa a
  ligação se houver qualquer outra. **Atualização de 26/12/2026** — cada
  token precisa declarar as duas permissões. Só se admite também
  `webhook.write` com aviso configurado (D164). Removidas as exceções por
  variável de ambiente. Carteira com token único (Mercado
  Pago) fica de fora por isso. **Desenho:** um grupo e uma conta por
  instalação (`PIX_BANCO_GRUPO_ID`, `PIX_BANCO_CHAVE`); sem tela, sem rota de
  configuração, sem tabela de credencial; nenhuma lista de bancos no código
  (endereços e jeito de pedir o token vêm por variável); **sem webhook**, o
  servidor pergunta ao banco a cada minuto e no "Já paguei"; banco fora do ar
  = o pedido sai no Pix estático na chave do grupo; pedido cancelado = a
  cobrança é removida no banco; Pix que entra depois do cancelamento não
  ressuscita o pedido, avisa os dois lados; comprovante e baixa manual
  continuam valendo. O dinheiro segue direto para a conta do grupo (D40
  continua: a plataforma não intermedeia). **O núcleo de outubro tinha sido
  apagado em 01/11 (D78):** o cliente da API Pix e o Banco de Mentira foram
  recuperados do histórico e enxugados (sem webhook, sem cofre, sem Mercado
  Pago). **Colunas:** `pagamento_pix.cobranca_banco`,
  `pagamento_pix.cobranca_banco_encerrada_em`
  (`migracao_2026-12-09_pix_conferido_pelo_banco.sql`). **Escolhas minhas, a
  confirmar:** um grupo só por instalação; cobrança vale 24 h (igual ao Pix
  comum); varredura a cada minuto, cobranças com mais de uma hora a cada dez;
  "Já paguei" consulta o banco no máximo a cada 10 s por pedido; a tela
  pergunta a cada 8 s enquanto o modal do Pix está aberto; recusar quando o
  banco não informa as permissões. **Falta:** ligar uma conta de verdade
  (nunca foi testado com banco real); ver no celular com o Banco de Mentira;
  frase nos Termos e na Política (o servidor consulta o banco do grupo
  ligado; guarda situação, valor, horário e identificador do Pix);
  modelo de combinado escrito entre quem instala e o grupo.
  → `docs/COMO_LIGAR_O_PIX_PELO_BANCO.md`.

- **D124 — Pix conferido pelo banco para quantas contas quiser, grupo ou
  pessoa, todas pelo arquivo de ambiente (2026-12-09).** Pedido da operadora,
  no mesmo dia da D123: "faça com que seja possível ligar quantos grupos
  quiser, todos pelo arquivo env, para não guardar chave de API em banco de
  dados", com guia "para um grupo ou usuário". **Muda da D123:** deixa de
  ser um grupo por instalação. Cada conta é um bloco numerado
  (`PIX_BANCO_1_*`, `PIX_BANCO_2_*`, …) com um dono: `…_GRUPO_ID` ou
  `…_USUARIO_ID` (pessoa que vende em nome próprio). O bloco sem número da
  D123 segue valendo como mais uma conta. **Muda da D73:** conta de pessoa
  volta a existir, mas só ligada por quem instala; nada de cadastro pelo
  site. **Não muda:** credencial só de cobrança, conferida conta por conta;
  sem tela, sem rota, **sem tabela nem coluna de credencial**; sem webhook;
  queda no Pix estático quando o banco falha. **Regras novas:** cada conta é
  provada sozinha (uma recusada ou mal escrita não desliga as outras); dois
  blocos para o mesmo dono, vale o de número menor; a conta de uma pessoa
  não vale para o que ela vende pelo grupo; a conta de um pedido é achada
  pelo vendedor do pedido (nada novo gravado), então bloco retirado do
  ambiente deixa a cobrança aberta quieta, à espera de comprovante.
  `…_ESCOPOS=nenhum` para banco cujo pedido de token não leva escopo. Os
  `compose` de produção montam `secrets/pix-banco/` só para leitura.
  **Guia reescrito** com passo a passo de um banco (Efí Bank, escolhido por
  permitir marcar permissão por permissão, devolver as permissões no token e
  anunciar conta para CNPJ e CPF), os cuidados de cada passo, LGPD e
  responsabilidade. **Escolhas minhas, a confirmar:** o banco do guia;
  numeração dos blocos em vez de nomes; menor número vence em dono repetido.
  **Falta:** tudo o que faltava na D123, mais: o passo a passo do Efí saiu da
  documentação pública, sem abrir conta. Conferido depois, no mesmo dia, em
  fonte oficial: menus da chave Pix, tarifa de 1,19% e que o contrato da API
  Pix aceita pessoa física. Seguem sem confirmação: qual modalidade de conta
  um CPF precisa ter, a tarifa na conta de CPF e se chave aleatória funciona
  na API. O contrato do Efí põe a responsabilidade pela credencial no dono
  da conta (3.6, 3.7), proíbe "redistribuir o acesso à API" (3.2, a ler por
  quem é da área se o serviço for cobrado) e fixa 24 h/48 h para avisar o
  banco e a ANPD em incidente (3.19);
  modelo do combinado escrito; revisão jurídica da seção de LGPD.
  → `docs/COMO_LIGAR_O_PIX_PELO_BANCO.md`.

- **D125 — Entregador identificado e confirmado por quem vende
  (2026-12-11).**
  - **O que havia (D114):** o primeiro que abrisse o link da corrida e
    digitasse um nome e um WhatsApp via na hora o endereço e o contato de
    quem comprou. O nome não era conferido. Se a mensagem do grupo fosse
    repassada, um estranho chegava ao endereço de uma compradora.
  - **Decisão da operadora:** entregador se identifica, como em qualquer
    plataforma de entrega. Três peças:
    1. **Só pede a corrida quem tem conta com nome, CPF e documento de
       identidade aprovado** pela moderação (o mesmo documento e a mesma
       fila que já existiam para agir pelo grupo). O CPF, pedido por ela
       no mesmo dia, é visto só pela moderação, que o confere com o
       documento.
    2. **Quem vende confirma ou recusa** o entregador que pediu. Só o
       confirmado vê endereços e contatos.
    3. **Link de cadastro de entregador** (`/entregador`), que quem vende
       envia aos motoboys dela antes da primeira corrida.
    No mesmo dia entrou o **aviso de entrega**: o entregador confirmado
    avisa que entregou; a baixa continua de quem vende.
  - **O que a plataforma continua NÃO fazendo, de propósito:** não distribui
    corridas, não mantém lista de entregadores, não paga, não define preço,
    não avalia. Quem escolhe o entregador de cada corrida, combina e paga é
    quem vende. A conferência de identidade existe para proteger o dado de
    quem compra. A razão: a operadora responde como pessoa física e não tem
    como sustentar uma discussão de vínculo com entregadores.
  - **Escolhas do agente, a confirmar:** o nome mostrado é o da conta (não
    se digita mais); quem comprou e quem vende o pedido não pedem a corrida
    dele; recusar reabre o mesmo link, sem limite de tentativas além do
    limite por IP; o entregador é avisado no sino quando é confirmado,
    recusado ou quando a chamada é cancelada.
  - **Falta:** ver no celular; publicar Termos 7.3-B e Política; revisão
    jurídica (a conferência de identidade muda o risco de vínculo ou de
    responsabilidade pela entrega?); a conferência do documento é visual,
    sem validação automática.
    → `docs/FRETE_E_POSTAGEM.md` §8.

- **D126 — Motoboy e risco ZARC com chave no arquivo de ambiente; produção
  e finanças pessoais entram no primeiro teste** (2026-12-12)
  - **De onde veio:** a operadora propôs uma branch de deploy sem os
    endpoints que o primeiro teste não usa, para diminuir a superfície de
    ataque, mantendo outra branch com tudo para quem quer conhecer o
    sistema.
  - **Decisão:** o objetivo fica, o meio muda. Em vez de duas branches com
    código diferente (que se afastam, e fariam testar um código e publicar
    outro), o código é um só e cada instalação liga o que usa, como já era
    com a federação e a compra pelo grupo. Duas chaves novas, desligadas
    por padrão:
    - `MOTOBOY=true`: as 8 rotas do motoboy (chamar, cancelar, confirmar,
      recusar, a corrida e o cadastro de entregador).
    - `ZARC_E_CLIMA=true`: as 8 consultas do risco ZARC, do clima e da
      previsão do tempo. A busca de municípios fica sempre ligada, porque
      o Mercado usa essa lista.
    Desligada, a rota **não é registrada** no servidor e responde 404, como
    qualquer endereço que não existe; o app pergunta em `GET /recursos` e
    esconde o botão, as páginas e a aba. O `compose.yaml` de
    desenvolvimento liga as duas.
  - **O que a operadora decidiu sobre o resto:** produção e finanças
    pessoais ficam ligadas no primeiro teste e entram na lista de jornadas
    a percorrer antes dele (E1 e E2). Por isso não ganharam chave.
  - **O que ficou de fora, por escolha do agente:** uma chave para a venda
    por grupo. As rotas de grupo não se cortam limpo (o grupo da plataforma
    depende delas), e o convite do teste fechado já impede um grupo não
    convidado de vender.
  - **Limite:** as chaves diminuem o que há para testar e proteger, mas as
    áreas que mais interessam a um atacante (login, compras, perfil,
    documentos, moderação) continuam ligadas. Não substituem o teste entre
    contas.
  - **Falta:** ver desligado no celular.
    → `API/src/services/marketplace/recursos.ts`,
    `docs/ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md` §3.

- **D127 — O Pix conferido pelo banco entra no primeiro teste** (2026-12-12)
  - **Decisão da operadora:** o pagamento online, confirmado sozinho, tem
    de funcionar desde a primeira pessoa que vende. A razão dela: enviar e
    conferir comprovante é o passo em que quem tem pouca prática mais se
    perde.
  - **O que o agente propôs e ela recusou:** testar a integração em
    paralelo, com uma conta da própria operadora, e deixar a primeira
    vendedora entrar pelo Pix com comprovante. Ela quer como condição da
    entrada.
  - **Como entra:** primeiro uma conta da operadora, no servidor ainda
    vazio, com pedidos pagos de verdade; só depois a conta de quem vende.
    A credencial continua só no arquivo de ambiente e na pasta de segredos
    (D123), com as duas permissões de cobrança. O Pix com comprovante
    continua existindo como reserva.
  - **O que isto muda:** a integração nunca falou com um banco de verdade
    (D123, D124); a primeira ligação real confere e corrige o guia. A
    entrada da primeira vendedora passa a depender do prazo de um banco e
    de ela aceitar abrir a conta e a tarifa.
  - **Falta:** tudo. Nenhuma conta real foi aberta.
    → `docs/COMO_LIGAR_O_PIX_PELO_BANCO.md`.
- **D128 — A prestação de contas da plataforma é só para quem vende, e
  entra no primeiro teste** (2026-12-12)
  - **Decisão da operadora:** a prestação de contas (D107) faz parte do
    primeiro teste, mas deixa de ser aberta a qualquer conta. Vê quem
    vende.
  - **Por quê:** presta-se contas a quem paga a mensalidade; a operadora é
    pessoa física e a receita mostrada é parte da renda dela, então a
    consulta fica com quem passou pela aprovação; e abrir depois é mais
    simples do que fechar depois de publicado.
  - **Quem conta como "quem vende"** (definição proposta pelo agente e
    aceita): a pessoa cuja última solicitação de vendedora está aprovada,
    e a criadora ou integrante (acesso aceito) de um grupo cuja última
    solicitação de venda está aprovada. Pedido em análise, recusado ou
    revogado não conta. Quem é do próprio grupo da plataforma continua
    consultando.
  - **O que muda no código:** `GrupoAuthService.podeConsultar` no lugar de
    `ehConsultaPublica`, nas três portas: o resumo de Finanças, as
    permissões e o card do seletor. Para quem só compra a entrada
    "Prestação de contas" não aparece, e o servidor recusa mesmo com o id
    do grupo mandado à mão. O que a consulta mostra não mudou.
  - **Comprovantes fora da consulta** (pedido dela, no mesmo dia): a foto
    de um lançamento (nota, recibo, comprovante) só aparece para quem é do
    grupo com acesso a finanças. Em consulta o servidor manda a lista de
    fotos do lançamento vazia e a tela não mostra a linha do comprovante
    nem a contagem "gastos sem comprovante". As fotos dos cards (anúncio e
    produção) continuam. Desfaz, na consulta, o que entrou em 2026-12-04.
  - **O que se perde:** quem compra não vê para onde vai o dinheiro; quem
    vende vê valores e datas, sem a prova de cada gasto.
  - **Limites que continuam** (D107): com poucas pagantes dá para deduzir
    de quem é um lançamento; os gastos são lançados à mão; no teste não há
    mensalidade (D104), então aparecem só os gastos que a operadora lançar.
  - **Falta:** ver no celular (vendedora vê, compradora não vê); os
    textos (Termos 10.8, Política 3.8 e 4.3) ajustados no rascunho, ainda
    não publicados. Entrou durante o congelamento, a pedido da operadora.
    → `docs/PERMISSOES_DE_GRUPO.md`.
- **D129 — A foto de um lançamento (gasto ou ganho) mora no cofre** (2026-12-12)
  - **Pedido da operadora,** depois de ver que a consulta escondia o
    comprovante mas o arquivo continuava num endereço público: quem tivesse
    o endereço abria a imagem sem login.
  - **Como ficou:** a foto de um lançamento sobe para o bucket privado, pela
    mesma esteira do comprovante de Pix (`ImageService.createComprovante`):
    `POST /auth/gastos/comprovante/arquivo`. Ela não tem endereço: o resumo
    de Finanças devolve o caminho de um proxy autenticado,
    `GET /auth/gastos/comprovantes/:imagemId/arquivo`.
  - **Quem abre** (`GastoService.comprovanteArquivo`): no livro pessoal, a
    dona do lançamento; no livro de um grupo, quem tem `financeiro /
    visualizar` ou a integrante no gasto que ela mesma fez em seu nome; e,
    antes de salvar, quem enviou o arquivo (a prévia). Quem só consulta a
    prestação de contas, quem só compra e quem é do grupo sem acesso a
    finanças recebem "não encontrado", a mesma resposta de um arquivo que
    não existe. Comprovante retirado ou gasto apagado deixa de abrir.
  - **Vale para gasto e para ganho.** A primeira versão, do mesmo dia,
    guardava só a foto do gasto no cofre e deixava a do ganho pública (ela
    ia para o carrossel do card), com uma regra de tirar as fotos antes de
    trocar um lançamento de lado. A operadora perguntou por que o ganho não
    ia para o cofre também; passou a ir. Ficou uma regra só: lançamento só
    aceita arquivo do cofre. A foto do ganho deixa de aparecer no carrossel
    do card e aparece no próprio lançamento, como o comprovante do gasto. A
    regra da troca de lado saiu. O arquivo preso a um lançamento conta como
    prova e não é apagado pela rota de imagens.
  - **O que já existia:** `moverComprovantesAntigosParaCofre` copia para o
    bucket privado, confere e só então apaga o arquivo público e a
    miniatura. No computador de desenvolvimento havia dois (um de gasto,
    um de ganho); foram movidos e o endereço antigo do primeiro, conferido,
    passou a responder 404. O servidor ainda não tem dados.
  - **Limite:** quem guardou um arquivo enquanto ele era público continua
    com a cópia; o que se fecha é o endereço.
  - **Falta:** ver no celular (anexar, ver e tirar um comprovante). Entrou
    durante o congelamento, a pedido da operadora.
    → `docs/DEPLOY_VPS.md` (seção 10), `docs/PERMISSOES_DE_GRUPO.md`.
- **D130 — O primeiro teste é um grupo de duas, sem repasse** (2026-12-12)
  - **Decisão da operadora:** a primeira pessoa de fora não vende como
    pessoa. Entra num grupo com a operadora; a operadora cadastra os
    produtos e a outra integrante produz, aprova e despacha.
  - **Sem repasse:** todo anúncio é "Do grupo" (`do_grupo`), então a venda
    não gera parte de ninguém. A chave Pix do grupo e a conta do Pix pelo
    banco são da integrante que produz: o dinheiro cai direto na conta
    dela (escolha da operadora, entre as duas contas possíveis).
  - **O que o código já exige e passa a pesar:** quem anuncia pelo grupo
    precisa da aprovação pessoal de vendedora além da do grupo; quem
    cadastra não aprova o próprio anúncio; o grupo só anuncia com dia de
    repasse escolhido.
  - **O que isto muda no plano:** as jornadas de grupo (D1 a D6, F2, F10)
    e a decisão ALT-5 passam para antes da primeira venda; as finanças do
    grupo (E3) entram e as pessoais (E2) continuam; a revisão de código e o teste
    ativo de grupo entram na rodada de segurança de antes da entrada. O
    repasse (D8 a D10) continua na etapa do segundo grupo. A lista de
    antes da entrada ficou maior.
  - **Nada mudou no código.**
- **D131 — A baixa do Pix de uma venda de grupo é de quem cuida do
  financeiro (ALT-5 decidida)** (2026-12-12)
  - **Pendência antiga da revisão de segurança de outubro.** Numa venda de
    grupo com Pix e comprovante, bastava `produtos / gerenciar` (quem
    cadastra anúncio) para confirmar que o dinheiro chegou. A operadora
    pediu ao agente que decidisse; a decisão abaixo é do agente.
  - **A regra:** numa venda de grupo, confirmar o Pix, marcar "comprovante
    não confere" e desfazer uma baixa exigem `financeiro / gerenciar` no
    grupo. Ser a produtora de um item ou ter `financeiro / visualizar` não
    basta. A criadora do grupo e `perfil / gerenciar` passam, como em todo
    grant. Em venda pessoal nada muda: quem vende dá a baixa.
  - **Por quê:** quem confirma o dinheiro tem de ser quem vê o extrato da
    conta do grupo, e não quem cadastra produto: duas funções, que podem
    ser de duas pessoas.
  - **Autocompra:** integrante pode comprar do próprio grupo (num grupo
    pequeno é uma compra de verdade), mas quem comprou nunca confirma o
    próprio pagamento, com ou sem o grant. Isso já existia e foi mantido.
    Não se proibiu a compra em si.
  - **O que veio junto:** quem tem `financeiro / gerenciar` passa a poder
    abrir o pedido de venda do grupo, senão daria a baixa sem conseguir
    vê-lo. Para enxergar a lista de vendas ainda é preciso `produtos /
    visualizar`. Na tela, quem não tem o financeiro vê um aviso no lugar
    dos botões.
  - **O que não se resolve:** uma segunda conta da mesma pessoa; e a
    criadora do grupo, que passa em tudo, pode dar baixa sem ver o extrato
    quando a conta bancária é de outra integrante.
  - **Não se aplica ao Pix conferido pelo banco,** em que ninguém dá baixa.
  - **Falta:** ver no celular. → `docs/PERMISSOES_DE_GRUPO.md`.

- **D132 — Ninguém é aprovado para vender sem uma conversa registrada
  (2026-12-13).** Pedido da operadora. Muda a D102, que dizia "registro, não
  portão".
  - **Regra:** a aprovação de uma PESSOA como vendedora exige ao menos um
    registro valendo em "Conhecer quem vende" (conversa por WhatsApp, chamada
    de vídeo ou visita). Registro tirado não conta. O servidor recusa
    (`VendedorAutorizacaoService.approve`); na tela o botão "Aprovar" fica
    desligado, com o aviso do que falta.
  - **Fica igual:** rejeitar e pedir documento não dependem de conversa;
    reativar uma autorização revogada também não. A aprovação de GRUPO
    continua sem a trava (não foi pedida).
  - **Escolha de quem implementou:** vale qualquer um dos três tipos, não só
    "conversa".
  - **Anotação obrigatória (mesmo dia, pedido da operadora):** o registro
    só é aceito com a anotação preenchida. Registros anteriores sem
    anotação continuam valendo.
  - **Junto, no mesmo dia:** o pedido de venda passou a exigir o nome; a
    moderação vê nome, CPF, WhatsApp e cidade de quem pede, com o botão
    "Conversar no WhatsApp"; o documento enviado aparece aberto no card; e há
    o histórico completo de conversas, com os registros tirados
    (`GET /auth/moderacao/vendedor-contatos`).
  - **Falta:** ver no celular; conferir se a Política de Privacidade cobre a
    moderação ver CPF e WhatsApp nesta tela.

- **D133 — Sem forma de entrega não se anuncia; despacho só vale com o Melhor
  Envio conectado (2026-12-13).** Pedido da operadora.
  - **Regra:** a publicação de um anúncio é recusada quando o dono da venda
    (a pessoa, ou o grupo num anúncio do grupo) não tem nenhuma forma de
    entrega valendo: retirada, entrega na cidade ou despacho por
    transportadora. O despacho só conta com a conta do Melhor Envio conectada
    naquele momento; chave ligada sem conta não vale, e a mensagem diz isso.
  - **Onde:** `exigirFormaDeEntrega` (em `marketplaceUtils.ts`), chamada em
    `ProdutoVendaService.create`. No "Quero vender", `anunciar.liberado`
    passou a incluir a forma de entrega, e `despacho_sem_conta` avisa do
    despacho ligado sem conta.
  - **Quem vende só pelo grupo:** `anunciar.liberado_pelo_grupo` pede só a
    aprovação da pessoa. O endereço e a entrega conferidos são os do grupo.
    Antes a tela exigia o endereço pessoal até para anunciar pelo grupo.
  - **Chave:** `MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA`, ligada por padrão;
    `false` só em desenvolvimento e nos testes antigos, como as outras travas.
  - **Não muda:** anúncios já publicados continuam no ar. Quem ficar sem
    forma de entrega depois de publicar não é despublicado; só não publica
    anúncio novo.
  - **Falta:** ver no celular.

- **D134 — O site diz de quem é a conta do Melhor Envio conectada e avisa
  quando a mesma conta está em outro lugar (2026-12-13).** Decisão da
  operadora entre três caminhos (só mostrar, mostrar e avisar, proibir).
  - **Por quê:** o site guardava só a autorização, sem saber de qual conta do
    Melhor Envio. Num navegador já logado lá, outra conta da Feirinha que
    clicasse em "Conectar" ficava ligada à carteira errada sem ninguém ver.
  - **O que faz:** na conexão, lê `GET /api/v2/me` (escopo `users-read`) e
    guarda o identificador, o nome e o e-mail da conta. Configurações mostra
    "Conta do Melhor Envio: nome (e-mail)" e, se a mesma conta estiver
    conectada em outra pessoa ou grupo, um aviso com os nomes.
  - **Não proíbe.** A mesma conta em mais de um lugar é o caso do grupo de
    duas (D130), em que a operadora gera as etiquetas.
  - **Conexões antigas** ficam "não identificadas" até reconectar. Se o Melhor
    Envio não informar a conta, a conexão vale do mesmo jeito.
  - **Quem vê o quê:** só quem está conectado àquela conta vê o e-mail dela e
    os nomes dos outros; no grupo, só quem gerencia.
  - **Banco:** `migracao_2026-12-13_melhor_envio_identidade.sql` (três colunas
    em `melhor_envio_conta`). Rascunho da Política de Privacidade (3.x)
    atualizado; publicar junto com os outros textos.
  - **Falta:** conectar de verdade no sandbox e ver a linha na tela (a
    resposta do Melhor Envio foi lida da documentação, não de uma chamada
    real).

- **D135 — O documento do pedido de venda aprovado vale como identidade
  (2026-12-13).** Achado da operadora no teste: a cliente enviou o documento
  para vender e o site pediu de novo quando ela criou um grupo.
  - **Por que acontecia:** eram dois cadastros separados. O pedido de venda
    guarda os documentos dele; a lente de grupo exige a "identidade"
    (`usuario_identidade`), que ninguém preenchia a partir do primeiro.
  - **Regra:** quando a autorização de venda mais recente da pessoa está
    aprovada e tem documento, a identidade consta como aprovada, apontando
    para o mesmo arquivo e para quem aprovou a venda. Acontece na aprovação
    da venda e, para quem foi aprovada antes, na primeira consulta à
    identidade (`IdentidadeService.aproveitarDocumentoDeVendedor`).
  - **Não vale ao contrário,** e não desfaz decisão: identidade REJEITADA pela
    moderação continua rejeitada (a pessoa reenvia); identidade em análise
    passa a aprovada se a venda foi aprovada com documento.
  - **Quem ainda envia a identidade:** quem entra num grupo sem ter passado
    pelo pedido de venda (entregadora, conferente) e o entregador (D125).
  - **Ponto de atenção:** o pedido de venda aceita "documento com foto e CPF";
    se a moderação aprovar uma venda só com o cartão do CPF, é esse arquivo
    que fica como identidade. A conferência é de quem aprova.
  - **Junto, no mesmo dia:** formulário "Vender pelo grupo"
    (`GrupoVendedorOnboarding.vue`), aberto no lugar do aviso quando o grupo
    não tem a venda aprovada ou não completou os dados; e busca por nome ou
    @ na aba Identidades da moderação.

- **D136 — A moderação pode pedir um documento ao grupo antes de aprovar a
  venda (2026-12-13).** Pedido da operadora. É a D95 (pedir documento à
  pessoa) estendida ao grupo.
  - **Antes:** o pedido de venda do grupo não levava documento, e a fila só
    tinha aprovar ou rejeitar.
  - **Agora:** no card do grupo, "Pedir documento": a moderação diz qual
    documento falta e escreve a mensagem. O pedido passa a
    `aguardando_documento`, continua na fila (depois dos pendentes) e quem
    pediu é avisado. Quem ADMINISTRA o grupo abre "Vender pelo grupo", lê a
    mensagem e envia a foto ou o PDF; o pedido volta a `pendente` e a
    moderação é avisada. O documento aparece no card, aberto.
  - **Não é obrigatório:** a moderação pede quando achar que falta. Aprovar
    sem pedir continua possível; pedido esperando documento também pode ser
    aprovado (dispensando) ou rejeitado.
  - **Quem vê o arquivo:** só a moderação. Fica no bucket privado, servido
    pela rota que exige `moderacao / gerenciar` e confere o vínculo do
    documento com aquele pedido.
  - **Banco:** `migracao_2026-12-13_grupo_documento_pedido.sql` (quatro
    colunas, dois CHECK e a tabela `grupo_vendedor_documento_imagem`).
  - **Falta:** ver no celular; incluir nos textos de privacidade que o grupo
    pode ter documentos guardados no pedido de venda.

- **D137 — Identidade só para grupo que vende (2026-12-14).** Pedido da
  operadora. Muda a regra da lente de grupo (2026-10) e a nota da D135.
  - **Antes:** qualquer ação pela lente de qualquer grupo exigia o documento
    de identidade aprovado. Quem criava um grupo era barrada na hora, mesmo
    sem intenção de vender.
  - **Agora:** criar um grupo e usar o que não é venda (produção, finanças,
    perfil, membros) não pede documento. A lente passa a exigir a identidade
    aprovada de CADA membro quando a moderação aprova a venda do grupo
    (`IdentidadeService.grupoVende`: a última solicitação de venda do grupo
    está `aprovada`). Pedido na fila ou só o interruptor "Vendedor" ligado
    não fecham a lente.
  - **Quem pede a venda** continua precisando de CPF e identidade aprovada
    (regra de 2026-10-26), e agora envia o documento no próprio formulário
    "Vender pelo grupo".
  - **Consequência a saber:** no dia em que a venda do grupo é aprovada, os
    membros sem identidade aprovada perdem a lente até enviarem o documento
    e a moderação aprovar. O aviso da lente explica e recolhe o arquivo.
  - **No servidor:** `exigirAprovada(usuarioId, grupoId)` em todos os pontos
    de entrada por grupo (lente, repasses, horas, migração para o grupo);
    `GET /auth/identidade?grupo_id=` devolve `exigida`.
  - **Textos:** saiu das telas a frase de que o documento fica em área
    privada e só a moderação vê (é o esperado). A Política de Privacidade
    continua dizendo, porque ali é obrigação.
  - **Falta:** ver no celular; revisão dos textos legais (rascunho do item
    9.2 dos Termos e do item 3.5 da Política já ajustado).

- **D138 — A moderação só abre documento identificada, e cada abertura fica
  registrada (2026-12-14).** Pedido da operadora.
  - **Antes:** quem tinha `moderacao / gerenciar` abria qualquer documento;
    não ficava registro de quem abriu, e o navegador guardava cópia por
    cinco minutos.
  - **Agora:** para abrir documento de OUTRA pessoa (identidade, documentos
    do pedido de venda da pessoa, documentos do grupo), quem modera precisa
    ter a própria identidade aprovada. Cada abertura grava uma linha na
    trilha da moderação (`moderacao_evento`, ação `documento_consultado`,
    com quem abriu, de quem era e quando) ANTES de o arquivo sair; sem o
    registro, o arquivo não é entregue. O navegador não guarda cópia
    (`no-store`), então reabrir registra de novo. A própria pessoa vê o que
    é dela sem registro.
  - **Escolha minha, a confirmar:** "identificar-se" foi lido como "ter a
    própria identidade aprovada", e não como digitar a senha de novo a cada
    consulta.
  - **Limite conhecido:** nada impede que uma moderadora aprove a própria
    identidade. Com uma moderadora só, alguém tem de ser a primeira; a
    aprovação fica registrada com o nome dela. O processo de autorizar
    moderadoras (convite, dados pessoais, identidade conferida por outra
    pessoa) NÃO foi construído: fica como pergunta aberta.
  - **Sem mudança no banco.**
  - **Falta:** tela para LER o registro de consultas por pessoa que moderou
    (hoje aparece na linha do tempo da conta consultada); ver no celular.

- **D139 — Registro de consultas a dados pessoais pela moderação, com tela
  para ler (2026-12-14).** Pedido da operadora, como complemento da D138:
  o registro tem de existir mesmo que o acesso de moderação seja concedido à
  mão, sem processo.
  - **O que fica registrado:** além de cada documento aberto (D138), cada
    carregamento das filas que trazem dados pessoais escritos: pedidos de
    venda (nome, CPF, WhatsApp, cidade), identidades (nome, CPF), pedidos de
    venda de grupos e o histórico de conversas e visitas. Ação
    `dados_consultados` em `moderacao_evento`, com quem consultou, a fila, o
    filtro ou a busca usados, o dia e a hora.
  - **Escolha minha, a confirmar:** a tela recarrega as filas sozinha, então
    a mesma pessoa na mesma fila conta uma vez a cada 5 minutos. Documento
    aberto conta sempre.
  - **Onde ler:** Segurança → "Consultas a dados"
    (`GET /admin/security/consultas-de-dados`, mesmo acesso de leitura da
    aba Segurança). Lista quem consultou, o quê, de quem e quando, com
    filtro por pessoa e por período. Só leitura.
  - **O que o registro NÃO cobre:** o que a pessoa faz depois de ver (foto
    da tela); a fila diz que os dados foram mostrados, não quais linhas a
    pessoa leu; quem tem acesso direto ao banco ou ao servidor não passa por
    aqui. As linhas não têm prazo de apagamento definido.
  - **Sem mudança no banco.**
  - **Falta:** ver no celular; dizer na Política de Privacidade por quanto
    tempo este registro é guardado.

- **D140 — A moderação só recebe os dados de quem ela abre (2026-12-14).**
  Pedido da operadora, no mesmo dia da D139, que ela corrige: registrar "a
  fila foi carregada" não dizia o que a pessoa viu.
  - **Antes:** as filas de Vendedores, Identidades e Grupos chegavam ao
    navegador com os dados de todo mundo (CPF, WhatsApp, cidade, documentos,
    anotações de conversa), e o registro era por fila.
  - **Agora:** as três filas trazem só o nome e o @ de cada pessoa (e o nome
    do grupo), a data e a situação do pedido. Cada cartão tem o botão "Ver
    dados", que busca o resto no servidor:
    `GET /auth/vendedor/autorizacao/:id/dados`,
    `GET /auth/moderacao/identidades/:id/dados` e
    `GET /auth/grupo-vendedor/autorizacao/:id/dados`. É essa rota que grava
    a consulta (`dados_consultados`), com quem abriu e DE QUEM eram os
    dados. Os botões de aprovar, rejeitar e pedir documento ficam dentro do
    cartão aberto: ninguém decide sem ter visto.
  - **O registro por fila da D139 saiu.** O histórico de conversas passou a
    registrar a pessoa consultada.
  - **Fotos:** abrir o cartão carrega as miniaturas dos documentos, e cada
    uma conta como "Documento aberto" (D138).
  - **Mantido da D139:** a mesma consulta (mesma moderadora, mesma pessoa,
    mesmos dados) conta uma vez a cada 5 minutos, porque a tela atualiza o
    cartão aberto depois de cada ação. Escolha minha, a confirmar.
  - **Efeito a saber:** a consulta passa a aparecer também na linha do tempo
    da conta consultada ("Dados pessoais consultados pela moderação").
  - **Sem mudança no banco.**
  - **Falta:** ver no celular.

- **D141 — No registro de consultas, os nomes abrem os dados da conta
  (2026-12-14).** Pedido da operadora.
  - Em Segurança → "Consultas a dados", o nome de quem consultou e o de quem
    foi consultada são links. O toque busca no servidor
    (`GET /admin/security/consultas-de-dados/pessoa/:id`, acesso de leitura
    da aba Segurança) e abre uma janela com nome, @ (com link para o perfil
    público), e-mail, CPF, WhatsApp, cidade, data de criação da conta,
    situação da identidade e os acessos de administração que a conta tem.
  - **Essa leitura também é uma consulta** e fica registrada no nome de quem
    abriu, com a mesma regra de uma vez a cada 5 minutos.
  - **Escolha minha, a confirmar:** quais dados aparecem na janela. O e-mail
    e os acessos de administração entraram porque é o que permite saber
    quem é a conta que consultou e o que ela pode fazer.
  - **Sem mudança no banco. Falta:** ver no celular.

- **D142 — Vendas sem a nota exigida: a moderação vê a contagem, pode
  suspender, e a pessoa suspensa lê o motivo (2026-12-14).** Pedido da
  operadora. Não desfaz a D51: a nota continua AVISANDO, sem travar a
  entrega.
  - **Contagem.** Moderação → Usuários mostra, por vendedor (pessoa ou
    grupo), quantas vendas foram entregues sem a nota exigida: pedido
    entregue, com o evento `entregue_sem_nota` gravado na baixa e ainda sem
    chave nem arquivo de nota (`VendasSemNotaService`,
    `GET /auth/moderacao/vendas-sem-nota`). Só nome, @ e número.
  - **Suspender por isso** é decisão de quem modera, pela função de
    suspensão que já existia. O motivo deve ser o FATO que a plataforma
    prova (quantas vendas, de quando, avisos dados), nunca "sonegação": se
    o imposto foi pago ou não, só o Fisco sabe.
  - **O motivo chega à pessoa.** Antes, quem era suspensa só lia "fale com o
    suporte"; o motivo ficava num aviso dentro da conta, onde ela não entra.
    Agora, ao tentar entrar com a senha certa (ou pelo Google), ela vê a
    data, o motivo e como responder. Com a senha errada nada muda, para a
    suspensão não revelar que a conta existe. A tela de suspender avisa a
    moderação de que o motivo será lido pela pessoa.
  - **Termos (rascunho):** item 5.6 passa a dizer que entregar vendas
    repetidamente sem a nota exigida, depois dos avisos, pode levar à
    suspensão; item 4.4, que a pessoa suspensa vê a data e o motivo.
  - **Para a advogada:** suspender por falta de nota é seguro para a
    operadora, ou aproxima a plataforma de "controlar a operação" (LC
    214/2025)? Basta avisar e registrar?
  - **Sem mudança no banco. Falta:** ver no celular; o contato do item 17
    dos Termos ainda é um espaço em branco, e é para lá que a mensagem de
    suspensão manda a pessoa.

- **D143 — "Vender pelo grupo" pede tudo no próprio formulário; a moderação
  é avisada do que chega e a tela dela se atualiza sozinha (2026-12-15).**
  Pedido da operadora, em três partes.
  - **Nome, CPF e documento de quem pede, no formulário.** Antes, sem CPF o
    formulário mandava a pessoa às Configurações do perfil, e o nome nem era
    conferido. Agora o bloco "Quem pede (você)" tem o campo do nome, o do
    CPF e o envio do documento de identidade. Nome e CPF são gravados no
    botão do fim, junto com os dados do grupo; a foto do documento sobe na
    hora em que é confirmada.
  - **O pedido sai com o documento ainda em análise (escolha minha, a
    confirmar).** Antes era preciso esperar a moderação aprovar a identidade
    para só então mandar o pedido do grupo, o que obrigava a voltar ao
    formulário outro dia. Agora, para PEDIR, basta o documento enviado; para
    a moderação APROVAR a venda do grupo, a identidade de quem pediu continua
    tendo de estar aprovada (nada mudou ali). O nome passou a ser exigido de
    quem pede pelo grupo, como já era de quem pede como pessoa. Se o
    documento for recusado com o pedido na fila, o formulário mostra o
    motivo e o envio de outro.
  - **Aviso à moderação.** Só o documento pedido (D95/D136) e a correção de
    CPF (D106) avisavam quem modera. Passam a avisar também: pedido de venda
    da pessoa, pedido de venda do grupo, documento de identidade enviado,
    pedido de sementes e denúncia (de anúncio, publicação ou conta). O aviso
    vai ao sino e ao celular (push) de toda conta com `moderacao/gerenciar`
    e abre a aba da fila certa (`avisoModeracaoService.ts`). O texto do
    aviso de denúncia não diz quem denunciou, quem foi denunciado nem o
    motivo, porque o push aparece na tela bloqueada. Incluir sementes e
    denúncias, e mandar push, foram escolhas minhas.
  - **Tela da Moderação aberta.** O aviso chega pelo mesmo canal em tempo
    real do sino, e a tela recarrega só a fila daquele tipo, sem trocar a
    lista pelo indicador de carregamento, sem fechar cartão aberto e sem
    apagar o que está sendo digitado. Ao voltar para a tela (o celular corta
    o canal quando o navegador vai para segundo plano), as filas são
    recarregadas. Tocar num aviso com a Moderação já aberta troca de aba.
  - **Correção junto:** aviso da moderação cuja referência era um grupo
    abria na lente daquele grupo, onde a aba Moderação não existe; agora
    abre sempre na lente pessoal.
  - **Sem mudança no banco. Falta:** ver no celular; confirmar as escolhas
    marcadas acima.
- **D144 — O pedido de venda do grupo exige o WhatsApp do grupo (2026-12-16,
  pedido da operadora).** O campo entra no "Vender pelo grupo" e o servidor
  recusa o pedido sem ele. É por esse número que a moderação conversa com o
  grupo antes de aprovar, e ele aparece no cartão da Moderação. Escolhas
  minhas, a confirmar: é o número do grupo (não o de quem pede), fica público
  na página dele, como já é o da pessoa no "Quero vender", e grupo já
  autorizado não é cobrado. Sem mudança no banco. Falta ver no celular.
- **D145 — "Vender pelo grupo" mostra só o que falta e conecta o Melhor Envio
  sem perder o preenchido (2026-12-16, pedido da operadora).** A autorização
  só acontece na página do Melhor Envio, então a pessoa sai e volta. Antes de
  sair, o formulário guarda os campos no `sessionStorage` (só aquela aba,
  apagado ao sair da conta, vale uma hora e é apagado ao ser lido, porque
  leva CPF e chave Pix); na volta, autorizando ou não, ele reabre preenchido.
  Guardar no aparelho, e não no servidor, foi escolha minha. Falta fazer a
  ida e volta real e ver no celular.
- **D146 — O documento pedido pela moderação aceita até 5 fotos (2026-12-16,
  pedido da operadora).** Vale para o grupo e para a pessoa. Vão num envio só:
  entram todas ou nenhuma, e cada uma vira um documento do pedido, com o mesmo
  nome e na ordem em que foi escolhida. O limite de 5 foi escolha minha. O
  documento de identidade continua com um arquivo. Sem mudança no banco.
- **D147 — "Sem repasse" vale para qualquer cadastro fiscal (2026-12-16,
  pedido da operadora).** Antes, só grupo MEI. Serve ao primeiro teste (D130):
  tudo é "Do grupo" e ninguém tem parte a receber. Continua no máximo uma
  pessoa marcada como produtora. **Trava (escolha minha):** fora do MEI, o
  grupo não muda para "sem repasse" com parte de alguém em aberto em venda já
  paga, porque a pendência e o bloqueio por atraso deixariam de existir.
  **Limite conhecido:** depois de escolhida a opção, anúncio vinculado à
  produtora marcada não gera cobrança de repasse; o acerto fica entre as
  pessoas. Sem mudança na estrutura do banco.
- **D148 — Arquivo da DIMP gerado na aba Mensalidades; sai o botão "CSV
  fiscal" da Moderação (2026-12-18, pedido da operadora).** Gera o arquivo de
  texto da DIMP (Convênio ICMS 134/16), leiaute versão 10, um por estado e por
  mês, no papel de intermediador (registro 1120). Fica com a permissão
  `mensalidades / gerenciar`; cada download é registrado (`dimp_export`). Os
  dados de quem declara ficam no `.env` (`DIMP_*`), não no banco.
  **Não provado:** o arquivo nunca passou pelo validador oficial (TED-TEF), e
  não está confirmado se a plataforma é obrigada a entregar. O leiaute exige
  CNPJ de quem declara. **Escolhas de preenchimento, tiradas do manual (minhas,
  a conferir):** o dinheiro não passa pela plataforma, então meio de captura
  tipo 7 e natureza 5, sem CNPJ do liquidante; pessoa física só entra com
  R$ 3.375,00 ou mais e 30 vendas ou mais no mês; a venda vai ao estado de quem
  vende e ao de destino; sem endereço de quem comprou, o destino é presumido
  como o de quem vendeu; cancelamentos de meses anteriores não são gerados.
  **Fora do congelamento de 12/12**, por decisão dela. A rota do CSV
  (`/auth/admin/fiscal/operacoes.csv`) continua no servidor, sem botão.
  Código: `API/src/services/fiscal/dimpLeiaute.ts`, `dimpService.ts`;
  `frontend/src/components/DimpPlataforma.vue`. Sem mudança no banco.
- **D149 — A sessão no computador não cai mais por troca de monitor
  (2026-12-18, pedido da operadora).** A conferência que mantém a sessão viva
  (`generateBindingFingerprint`) deixou de olhar o tamanho da tela quando o
  aparelho é computador. Motivo: ligar ou desligar um monitor externo num
  notebook (1920x1080 ↔ 2560x1080) derrubava a sessão e gerava alerta
  `fingerprint_mismatch`; quatro alertas de novembro eram só isso. Continuam
  amarrados navegador, sistema, tipo de aparelho e cor; em celular e tablet a
  tela continua valendo. **Escolha minha:** o identificador do aparelho
  (`device_detail.fingerprint_hash`) NÃO mudou e continua usando a tela no
  computador; sem ela todos os computadores com o mesmo navegador e sistema
  virariam um aparelho só, e a proibição de aparelho perderia o sentido. Por
  isso o mesmo notebook segue aparecendo como dois aparelhos na lista.
  **O que se perde:** pouco; a tela é informada pelo navegador e quem copia uma
  sessão copia o valor junto. Ninguém é deslogado pela mudança. Sem mudança no
  banco. Explicação em `docs/COMO_OS_APARELHOS_SAO_GUARDADOS.md` (5.3).
- **D150 — Alerta de segurança novo avisa quem cuida da segurança; cores em
  Alertas, Trocas e Reembolsos (2026-12-18, pedido da operadora; fora do
  congelamento por decisão dela).** Antes o alerta só era visto ao abrir a aba.
  Agora, quando nasce um alerta `critical` ou `warning` (episódio novo em
  `security_alert_historico`), toda conta com `seguranca / gerenciar` recebe
  uma notificação (sino, tempo real e push) que abre `/seguranca`.
  **Regras (escolhas minhas, a confirmar):** só alerta novo, nunca o mesmo
  alerta que continua aberto; informativos não avisam; vários no mesmo cálculo
  viram um aviso com a contagem; no máximo um aviso a cada 30 minutos por
  pessoa enquanto o anterior não foi lido; o texto traz só a contagem, sem
  nome, e-mail, IP nem o que houve, porque aparece na tela bloqueada.
  **Atraso conhecido:** os alertas são recalculados a cada 15 minutos
  (`SECURITY_ALERT_HISTORY_INTERVAL_MIN`), então o aviso pode levar até isso.
  **Cores:** "Alertas" em âmbar com alerta crítico ou aviso aberto; "Trocas" e
  "Reembolsos" em âmbar quando há item novo desde a última vez que a pessoa
  abriu aquela aba (marca guardada no aparelho, não no servidor). Sem mudança
  no banco. Código: `API/src/services/security/avisoSegurancaService.ts`,
  `frontend/src/utils/vistoNaSeguranca.ts`, `views/SecurityDashboard.vue`.
- **D151 — O toque num aviso de aprovação abre o app com um modal
  (2026-12-19, pedido da operadora).** Identidade aprovada: "Sua identificação
  foi reconhecida pela moderação". Venda aprovada, de pessoa ou de grupo:
  modal dizendo que foi autorizada a vender na feirinha (o do grupo traz o
  nome e abre na lente dele). Vale para o sino e para o push.
  **Como:** o destino do aviso ganha `aviso=<id da notificação>`; o
  componente `AvisoDeAprovacao.vue` (montado uma vez no `App.vue`) busca esse
  aviso na conta logada e escolhe o texto pelo tipo. O texto nunca vem do
  endereço, então um link forjado não mostra modal nenhum.
  **Escolhas minhas, a confirmar:** (1) não há "aprovação de grupo" separada
  da venda, então o grupo recebe só o modal de venda; (2) a aprovação de
  venda entrou no push (`vendedor_autorizado`, `grupo_vendedor_autorizado`),
  mas só ela: é o emissor que carimba `dados.evento = 'aprovada'`, e recusa,
  revogação e reativação seguem sem destino e sem push; (3) a venda aprovada
  abre `/mercado?aba=inicio`; a identidade continua em `/entregador`; (4) o
  parâmetro fica no endereço e a aba do navegador lembra os avisos já
  mostrados (`sessionStorage`), para um F5 não repetir. Sem mudança no banco.
  Código: `notificacaoService.ts` (`comAviso`, `urlDe`), os dois services de
  autorização de venda, `frontend/src/components/AvisoDeAprovacao.vue`.
- **D152 — Anunciar pelo grupo não pede o cadastro de vendedora da pessoa
  (2026-12-20, pedido da operadora).** No teste dela: pediu a venda do grupo,
  foi aprovada, tocou em "Anunciar" e o sistema abriu o "Quero vender",
  pedindo endereço, WhatsApp, Pix, cadastro fiscal e forma de entrega de
  novo, agora os da pessoa, e mais uma aprovação da moderação.
  **Causa:** a regra somava duas filas para o anúncio de grupo (pessoa
  aprovada como vendedora + grupo aprovado), embora o anúncio de grupo use só
  o endereço, o Pix, o cadastro fiscal e a entrega do grupo.
  **Agora:** pelo grupo valem a venda do grupo aprovada e a identidade
  aprovada de quem anuncia (a trava da lente, D137). O cadastro de vendedora
  da pessoa só é pedido para anunciar em nome próprio. Muda a frase "as duas
  filas se compõem" da regra anterior.
  **Consequência, escolha minha a confirmar:** qualquer integrante com
  permissão de anunciar no grupo e identidade aprovada anuncia pelo grupo sem
  passar pela conversa da D132; a conversa continua exigida só para vender
  como pessoa. O anúncio de grupo segue dependendo da aprovação interna do
  grupo para ir à vitrine.
  Sem mudança no banco. Código: `produtoVendaService.ts` (`create`),
  `vendedorAutorizacaoService.ts` (`liberado_pelo_grupo` sempre `true`),
  `frontend/src/views/Mercado.vue` (`abrirNovoProduto`). Teste novo em
  `vendedorAutorizacaoService.test.ts`.
- **D153 — Chaves estrangeiras que faltavam no banco (2026-12-20, pedido da
  operadora).** Ao apagar uma conta de teste direto no banco, a linha da
  identidade ficou para trás: o `schema.prisma` declarava a relação, o
  `criacao_das_tabelas.sql` não. Revisão do banco inteiro: 38 colunas de
  identificador sem chave estrangeira.
  **Criadas (16):** `usuario_identidade` (dona, imagem, quem revisou),
  `atividade_financeira.grupo_id`, `carrinho_item.usuario_id`,
  `entrega_local_cidade` (pessoa e grupo), `feirinha_confiada` (quem criou,
  quem cortou), `anuncio_federado.oculto_por`,
  `compra_bloqueio_comprador.revogado_por`, `documento_pedido_por` nos dois
  pedidos de venda, `produto_venda.aprovado_por` e `.reprovado_por`,
  `usuario.compra_bloqueada_por`. `CASCADE` onde a linha só existe por causa
  do dono (identidade, carrinho, cidades de entrega); `SET NULL` onde a
  coluna diz quem fez algo.
  **Ficam sem chave, por decisão dela (registro financeiro sobrevive a
  qualquer apagamento de conta), 13 colunas:** `mensalidade`,
  `mensalidade_comprovante`, `mensalidade_preco`,
  `grupo_repasse_lote.pago_por`, `grupo_repasse_comprovante.imagem_id` e
  `.rejeitado_por`. Que o repasse entra nessa lista é leitura minha do
  pedido.
  **Ficam sem chave por já serem assim de propósito (9):**
  `vitrine_visita.produto_id` e as colunas que apontam para qualquer tabela
  ou para fora do sistema (`notificacao.ref_id`, `moderacao_evento.alvo_id`,
  `card_historico.entidade_id`, `tabela_modificada.id_na_tabela_modificada`,
  `anuncio_federado.id_origem`, `compra.frete_me_ordem_id`, as duas
  `chave_envio`).
  **Contexto:** o "apagar conta" do app anonimiza a linha de `usuario` e
  grupo nunca é apagado, então nenhuma chave dispara no uso normal.
  **Achado e não mexido:** em 10 chaves que já existiam, a regra de
  apagamento do banco difere da declarada no Prisma. A que mais importa:
  `compra.endereco_id` está `CASCADE` no banco (apagar o endereço apagaria o
  pedido) e `SetNull` no Prisma.
  Migração `migracao_2026-12-20_chaves_estrangeiras_que_faltavam.sql`
  (acerta as linhas órfãs antes de criar cada chave);
  `criacao_das_tabelas.sql` conferido com `check-schema-sql.sh`; diagrama
  regenerado.

- **D154 — Os dois arquivos grandes divididos por assunto (2026-12-20, pedido
  dela, depois de uma avaliação externa apontar o tamanho deles).** Nenhuma
  regra mudou; só mudou onde o código mora.
  **API:** `compraService.ts` (5.334 linhas) virou 11 arquivos em
  `API/src/services/marketplace/`, um por assunto: `compraBase` (quem pode o
  quê, avisos, história do pedido), `compraConsulta`, `compraCheckout`,
  `compraRateio`, `compraPagamento`, `compraCancelamento`, `compraEntrega`,
  `compraEtiqueta`, `compraMotoboy`, `compraNotaFiscal` e `compraReembolso`.
  `compraService.ts` ficou como porta de entrada (123 linhas): o resto do
  sistema e os testes continuam chamando `CompraService.x`. As partes só
  dependem das que vêm antes (sem ciclo entre elas) e não devem ser
  importadas direto de fora.
  **Frontend:** `Mercado.vue` (12.300 linhas) virou a pasta
  `frontend/src/views/mercado/`: `tipos.ts`; 8 arquivos de lógica
  `useMercado*.ts` (base, vitrine, carrinho, compras, vendas, entregas,
  anúncios, navegação), juntados por `useMercado.ts`; e 18 seções de tela
  (`Comprar*.vue`, `Vender*.vue`, `Modal*.vue`, `Modais*.vue`), cada uma com o
  seu pedaço do template e dos estilos. `Mercado.vue` só monta a tela. As
  seções leem a lógica por `useMercadoCtx()` e não guardam estado próprio, de
  propósito: assim trocar de aba não zera nada que antes não zerava.
  **Como foi conferido:** suíte inteira da API (157 suítes, 2.266 testes) e
  do frontend (110 arquivos, 794 testes) passando sem alterar nenhum teste;
  checagem de tipos com os mesmos erros de antes (nenhum novo); build de
  produção; e uma comparação lado a lado da tela original com a dividida em
  45 passos (abas, cartões abertos e todos os modais), com HTML idêntico e os
  mesmos estilos aplicados em cada elemento.
  **Custo conhecido:** os estilos compartilhados entre seções ficam repetidos
  em cada uma (o CSS do Mercado foi de 41 kB para 82 kB; comprimido, de 7,7
  para 11 kB) e o JavaScript da tela cresceu de 316 kB para 344 kB
  (comprimido, de 88 para 102 kB).
  **Fica para depois:** uns 60 blocos de estilo que nenhum template usa
  continuam em `Mercado.vue` (já estavam sem uso antes da divisão; não foram
  apagados); os arquivos maiores que restaram são `VenderVendas.vue` (1.461
  linhas, 660 delas de estilo) e `useMercadoCompras.ts` (1.198).

- **D155 — Apagar um endereço não apaga mais o pedido (2026-12-20, pedido
  dela, saído do achado da D153).** A chave `compra.endereco_id` estava
  `ON DELETE CASCADE` no banco: apagar a linha do endereço levaria o pedido
  junto, e com ele o registro da venda. Passou a `SET NULL`, que é o que o
  `schema.prisma` já declarava: o pedido fica, só sem o endereço. Nenhuma
  linha foi alterada. Migração
  `migracao_2026-12-20_compra_endereco_set_null.sql`;
  `criacao_das_tabelas.sql` conferido com `check-schema-sql.sh`.
  **Continuam como estavam** as outras 9 chaves em que a regra do banco
  difere da declarada no Prisma (lista na D153).


- **D156 — Despacho só com a etiqueta gerada, sem exceção; o rastreio é
  sempre o código do Melhor Envio; e-mail a quem comprou quando há código
  (2026-12-20, pedido dela).** Três decisões do mesmo dia, sobre o despacho
  por transportadora.
  **(1) Sem etiqueta não há despacho.** A D117 deixava a postagem digitada
  (rastreio, valor e recibo à mão) para dois casos: pedido anterior à D117 e
  compra em nome de grupo. As duas exceções saíram. O servidor recusa a baixa
  com "Gere a etiqueta pelo Melhor Envio antes de registrar o despacho deste
  pedido", `CompraBase.postagemDeBalcaoPermitida` devolve sempre falso e o
  campo `balcao` vai sempre falso para a tela, que por isso não oferece mais
  o formulário da postagem digitada.
  **(2) O código gravado é o do Melhor Envio** (`melhorenvio_tracking`); o
  da transportadora só entra se o Melhor Envio não mandar o dele. Código
  digitado na baixa é ignorado. Código com hífen é aceito. Em pedido com
  etiqueta, o link de rastreio é sempre o Melhor Rastreio (aviso do sino,
  e-mail, card da etiqueta, Compras feitas, Vendas feitas, Histórico de
  entregas); pedido antigo sem etiqueta e com código dos Correios continua
  indo ao site dos Correios.
  **(3) E-mail "Seu pedido foi postado"** a quem comprou (e, na compra em
  nome de grupo, a quem gerencia as compras do grupo), com os dados do
  pedido, o código e o link de rastreio. Só sai quando o pedido já tem
  código: na baixa, se ele existe; senão, quando for gravado. Uma tarefa de
  hora em hora (`rastreioPendenteService`,
  `CompraEtiqueta.buscarRastreiosPendentes`) consulta o Melhor Envio pelos
  pedidos postados e ainda sem código, por até 15 dias depois da postagem,
  50 por rodada; quem grava o código é quem manda o e-mail, para não sair em
  dobro. Categoria de descadastro nova, `postagem`, com o link "parar de
  receber" no rodapé.
  **Escolhas minhas, a confirmar:** os 15 dias, os 50 por rodada e o
  intervalo de uma hora; a categoria de descadastro (ela não pediu); o
  código da transportadora como reserva quando o do Melhor Envio não vem.
  **Consequências conhecidas:** compra em nome de grupo com despacho só sai
  por reembolso, porque a etiqueta não a suporta (a compra por grupo está
  desligada, então hoje não acontece); pedido de despacho pago por quem não
  tem a conta do Melhor Envio conectada fica parado até conectar; a pergunta
  "quem pagou a postagem" e o reembolso da postagem do bolso (2026-10-12)
  não têm mais caminho novo de entrada, e o código e as telas deles ficaram
  para o histórico; pedido cujo código nunca chegar em 15 dias fica sem
  e-mail (o aviso do sino sai na baixa, como antes).
  **Não confirmado:** nada disto rodou contra uma conta real do Melhor
  Envio. Que a API devolve `melhorenvio_tracking`, e em que momento, vem de
  leitura do blog deles, não de teste. Nenhum e-mail de verdade foi enviado.
  A política de privacidade não foi revista para citar o e-mail.
  **Como foi conferido:** 8 testes antigos da postagem digitada adaptados;
  237 testes passando nas 7 suítes do servidor tocadas; frontend com 796.

- **D157 — Pedido sem pagamento e sem comprovante cai em 24 horas
  (2026-12-20, decisão dela; a sugestão do prazo foi minha).** Antes o
  pedido não pago ficava de pé por 4 dias: 24 horas da cobrança Pix e mais
  72 de tolerância, com o estoque reservado o tempo todo. A tolerância caiu
  para 1 hora. Na prática: 24 horas para pagar, e o cancelamento automático
  sai entre 1 hora e 1 hora e 15 minutos depois (a varredura roda a cada 15
  minutos), com o estoque de volta à vitrine. A hora de folga é a mesma que a
  confirmação pelo banco já dá a um Pix feito no último minuto; sem ela, um
  pagamento feito às 23h59 poderia encontrar o pedido já cancelado.
  **Não muda:** pedido com comprovante anexado não entra nesta regra (espera
  a vendedora conferir; o recusado tem prazo próprio de 48 horas); a cobrança
  continua valendo 24 horas; `MARKETPLACE_PEDIDO_NAO_PAGO_HORAS` continua
  sendo a tolerância depois do vencimento, com zero ou menos desligando,
  agora com padrão 1.
  **Fica para depois:** nenhuma tela diz a quem compra que o pedido cai em
  24 horas; o aviso de cancelamento chega pelo sino, como antes.
  **Como foi conferido:** teste da expiração ajustado (com 24 h e meia não
  cai, com 25 h e meia cai); a suíte `marketplaceService` passa (125). No
  banco de desenvolvimento nenhum pedido pendente entrou na faixa nova.

- **D158 — Etiqueta de despacho só com a nota fiscal anexada (2026-12-20,
  decisão dela, escolhida entre três opções).** Qualquer vendedor continua
  podendo ligar o despacho (a D112 fica), mas em cada pedido despachado a
  etiqueta do Melhor Envio só é gerada depois que a chave da nota (44
  dígitos) estiver anexada. Como sem etiqueta não há despacho (D156), todo
  pacote sai com nota; o envio com declaração de conteúdo deixou de existir.
  **O que mudou junto:** no despacho a nota passa a aparecer como exigida
  para qualquer perfil fiscal, inclusive só CPF (`motivoNota`); a tela de
  Entregas apaga o botão "Gerar etiqueta" e diz o que falta; todo despacho é
  cotado com seguro, porque com nota o Melhor Envio exige (a chave "Incluir
  seguro" fica marcada e travada, e a D122 deixa de dar escolha a quem vende
  só com CPF: consequência minha, não pedida por ela); o lembrete diário de
  nota pendente passa a alcançar também quem vende só com CPF.
  **Consequência que ela escolheu sabendo:** quem não emite nota anuncia com
  despacho, vende, e depois não consegue despachar; a saída é reembolsar. O
  comprador não é avisado antes. A chave anexada precisa ter como emitente o
  documento cadastrado na venda, então vendedor só com CPF na prática não
  despacha. Grupo já precisava de CNPJ para a etiqueta.
  **Não muda:** entrega em mãos e retirada (aviso sem trava, D51).
  **Ainda não conferido:** no celular; com o Melhor Envio real (se aceita a
  chave e o seguro como o site manda). Termos 5.6 e 7.1 reescritos no
  rascunho, sem publicar e sem advogada.
  **Como foi conferido:** suítes `melhorEnvio`, `freteService`,
  `notaFiscalPedido`, `fiscalService`, `vendasSemNota`, `marketplaceService`
  e `grupoRepassePostagem` passam; na tela, `MelhorEnvio.test.ts` com um
  teste novo.

- **D159 — Conectar o Melhor Envio dentro do "Quero vender" da pessoa
  (2026-12-20, pedido dela).** O formulário de quem pede para vender em nome
  próprio ganhou o botão "Conectar conta do Melhor Envio" na forma de
  entrega, igual ao do formulário do grupo (D145). Antes ele mandava a
  pessoa a Configurações → Entregas depois de confirmar. O que já foi
  digitado fica guardado na aba do navegador por até uma hora
  (`rascunhoVendaPessoa.ts`), a autorização acontece no site do Melhor Envio
  e a volta reabre o formulário preenchido, na tela de onde ela saiu (Perfil
  ou Mercado), com o envio por transportadora marcado.
  **Não muda:** o servidor (a mesma rota de conexão); quem começa a conexão
  pelas Configurações volta para as Configurações.
  **Ainda não conferido:** no celular, com o Melhor Envio real (ida e volta).
  **Como foi conferido:** dois testes novos em
  `VendedorOnboardingFormulario.test.ts`; a suíte da tela passa.

- **D160 — Aviso da moderação abre o cartão do pedido (2026-12-20, pedido
  dela).** Os avisos "Novo pedido para vender", "Novo pedido de venda por
  grupo" e "Documento de identidade para conferir" passam a levar o id do
  pedido no endereço (`/moderacao?aba=…&pedido=<id>`). A tela da Moderação
  abre na fila certa, abre os dados daquele cartão e rola até ele; o
  `pedido` sai do endereço em seguida, para o Voltar não reabrir.
  **Consequência:** abrir o cartão é uma consulta aos dados da pessoa, e
  fica registrada em Segurança como qualquer "Ver dados" (D138/D140); agora
  ela acontece ao tocar no aviso, sem o toque em "Ver dados". Moderadora
  sem identidade aprovada continua barrada pelo servidor.
  **Não muda:** avisos de sementes, denúncias e documento pedido continuam
  abrindo só a fila. Aviso antigo, já na lista, passa a abrir o cartão
  também (o endereço é calculado na hora do toque).
  **Ainda não conferido:** no celular.
  **Como foi conferido:** `avisoModeracao`, `notificacaoDestino` e
  `vendedorDocumentoPedido` passam (22); na tela, só checagem de tipos, sem
  teste automático do cartão abrindo.

- **D161 — Não se vende mais só com CPF (2026-12-20, decisão dela).** A
  opção "Nenhum — só CPF" saiu do cadastro fiscal, na pessoa e no grupo.
  Ficam MEI, Inscrição Estadual de produtor rural e CNPJ. O servidor recusa
  gravar um cadastro sem nenhum desses documentos.
  **Quem já tinha respondido "só CPF":** passa a contar como quem ainda não
  respondeu (`FiscalService.respondido`). Com o cadastro exigido ligado, não
  pede a venda, não publica anúncio novo, não cadastra chave Pix e não liga
  o despacho até escolher uma das três opções. Isso foi escolha minha de
  como tratar os antigos; a alternativa seria deixá-los como estavam. Os
  anúncios que já estão no ar não são retirados, e os pedidos antigos
  guardam o perfil da época.
  **Não muda:** comprar não pede cadastro fiscal; o CPF continua sendo
  pedido para identificar quem vende; `FISCAL_EXIGIR_CADASTRO=false`
  continua desligando a exigência em desenvolvimento.
  **Consequência para o plano:** a artesã do primeiro teste precisa de MEI
  para vender, e não só para despachar. As agricultoras precisam de
  Inscrição Estadual de produtor ou MEI.
  **Fica por fazer:** Termos 7.1 ajustado só no rascunho; a Política e os
  outros itens dos Termos que falam em vendedor informal não foram
  revistos; advogada.
  **Como foi conferido:** `fiscalCadastro`, `notaFiscalPedido`,
  `semRepasseProdutora` e mais cinco suítes do servidor passam; na tela,
  `CadastroFiscalForm.test.ts` (18) e a suíte inteira.
- **D162 — Correções da revisão de segurança de 2026-12-21 (OWASP Top 10): o
  que muda no comportamento.** Pedido dela: resolver o que a revisão achou e
  atualizar as dependências. O relatório, item a item, fica fora do
  repositório público. Aqui só o que muda para quem usa ou instala.
  **Moderação.** Anúncio retirado pela moderação não é mais religado pela
  dona (nem anúncio na lixeira: só "restaurar"); a moderação devolve com
  `POST /auth/moderacao/produtos/:id/devolver` — **sem botão na tela ainda**.
  Revogar a autorização de venda (da pessoa ou do grupo) pausa os anúncios,
  e religar exige a autorização valendo. Ninguém decide sobre si mesma:
  identidade, pedido de venda, correção de CPF, pedido de venda do próprio
  grupo, a própria mensalidade — exceto a conta raiz
  (`seguranca / gerenciar`), que é a âncora de uma instalação com uma só
  operadora (**escolha minha, a confirmar**). Quem tem só a moderação não
  suspende nem põe em quarentena uma conta de operação; uma conta raiz não
  bloqueia nem mexe no 2FA de outra raiz.
  **Login.** Em produção a sessão viaja só no cookie: o servidor deixa de
  devolver o código da sessão no corpo do login (`SESSAO_TOKEN_NO_CORPO=true`
  volta ao antigo); a segunda etapa do 2FA passou a gravar o cookie; "Sair"
  encerra a sessão de verdade. Conta com 2FA de aplicativo obrigatório e
  ainda não configurado só alcança as rotas de configurar. O link de
  recuperação do 2FA mudou de formato, queima na terceira senha errada e tem
  teto de três pedidos por conta em 24 h. O código do aplicativo aceita um
  passo de folga (±30 s), não dois. Os limites por IP contam o IPv6 pelo
  bloco /64.
  **Dinheiro.** Na baixa de um pedido com etiqueta, o custo do frete e
  "quem pagou" vêm só da compra da etiqueta. O pedido não devolve mais a
  divisão crua (que trazia a chave Pix de cada produtora). Trocar a chave
  Pix de recebimento avisa a dona da conta; no grupo, todas as gestoras e o
  financeiro. Estoque por variante tem teto de 10.000 unidades.
  **Dados de outras pessoas.** A lista de bloqueados e a resposta de um
  convite de grupo não trazem mais e-mail; convite pendente não mostra e-mail
  nem bio; quem saiu de um grupo não mexe mais no que criou lá dentro.
  **Instalação.** A API não sobe com `NODE_ENV` vazio ou desconhecido; em
  produção exige `PASSWORD_PEPPER` e um pepper de sessão, recusa segredo de
  exemplo ou com menos de 32 caracteres e recusa chaves de desenvolvimento
  ligadas. O `compose.yaml` do servidor fixa `NODE_ENV=production`. O backup
  não envia dump em claro para fora da máquina. O banco novo nasce com
  `scram-sha-256`. O banco de mentira do Pix só existe em development e test.
  A exportação `operacoes.csv` passou a exigir a permissão da operadora
  (`mensalidades / gerenciar`).
  **Dependências.** `pnpm audit` sem avisos (produção e desenvolvimento);
  saíram da API cinco pacotes sem uso (`dompurify`, `jsdom`, `helmet`,
  `express-session`, `node-fetch`); o job de auditoria do CI passou a
  reprovar.
  **Como foi conferido:** suíte do servidor e da tela inteiras; regressões em
  `revisaoSeguranca2026-12-21.test.ts`. **Não conferido:** nada disto no
  celular; o modo cookie (produção) só por leitura e testes, nunca num
  servidor de verdade.
- **D163 — O aviso "a moderação pediu um documento" abre a janela que pede o
  documento, também para o grupo (2026-12-24, pedido dela).** Quando a
  moderação pede um documento num pedido de venda, quem pediu recebe o aviso
  (sino e celular) e o toque abre a janela onde se envia a foto. Para a
  **pessoa** isso já existia desde a D95 (`/mercado?vender=1` abre o "Quero
  vender"); o que mudou é que a janela agora rola sozinha até o pedido da
  moderação, que fica no fim do formulário. Para o **grupo** o aviso só
  aparecia no sino e o toque não levava a lugar nenhum: agora ele leva
  `dados.evento = 'documento_pedido'`, ganha destino (o mesmo endereço, na
  lente do grupo, onde o Mercado abre o "Vender pelo grupo") e, por ter
  destino, também chega ao celular. **Escolha minha, a confirmar:** o aviso
  do grupo continua indo só para quem fez o pedido de venda, embora qualquer
  pessoa que administra o grupo possa enviar o documento.
  **Como foi conferido:** testes do servidor (destino e lente do aviso do
  grupo) e das telas. **Não conferido:** no celular; aviso de celular de
  verdade.
- **D164 — Aviso do banco (webhook) no Pix conferido pelo banco (2026-12-25,
  decisão dela, fora do congelamento).** Motivo, nas palavras dela: quando a
  pessoa paga, o sistema dizer sozinho que ela pagou "traz satisfação para
  quem pagou". Até aqui (D123) nada de fora chamava o servidor: ele
  perguntava ao banco de minuto em minuto. Agora a conta que tiver
  `PIX_BANCO_<n>_WEBHOOK_SEGREDO` também recebe o aviso do banco em
  `POST /pix-banco/aviso/<segredo>`, e o pedido fecha em um ou dois segundos.
  **A regra que não mudou:** o aviso não prova nada. Dele só se aproveitam os
  `txid`; para cada um, o servidor faz ao banco a pergunta de sempre, e é a
  resposta do banco que dá a baixa (raciocínio dela, que eu confirmei: aviso
  falso não marca pedido como pago, e limite de requisições segura a
  enxurrada). A pergunta de minuto em minuto continua ligada.
  **Escolhas minhas, a confirmar:** segredo no caminho do endereço (32 a 128
  caracteres, um por conta) e tirado da URL antes de qualquer log; 404 para
  segredo errado e bloqueio do IP depois de 20 erros em um minuto; só
  cobrança aberta e da própria conta é conferida; uma consulta ao banco a
  cada 3 s por pedido, com o aviso que chega dentro da janela agendado para o
  fim dela; até 20 `txid` por aviso; o servidor cadastra o endereço no banco
  sozinho a cada partida (`PUT /webhook/{chave}`), o que pede a permissão
  `webhook.write` na credencial; sem a permissão ou sem o endereço público a
  conta segue ligada, só sem aviso; a conferência do certificado do banco
  (mTLS) fica por conta do proxy de quem instala, fora do código; a tela do
  Pix confere na hora quando chega o aviso "Pagamento confirmado" pelo canal
  do sino. **O que muda de risco:** uma rota pública a mais e uma permissão a
  mais na credencial (`webhook.write` não move dinheiro, mas permite desviar
  os avisos da conta para outro endereço).
  **Como foi conferido:** 10 testes novos do servidor (29 no arquivo) e a rota
  chamada no servidor de desenvolvimento com segredo errado (404, sem o
  segredo no log). **Não conferido:** com banco de verdade (nem o Efí); com o
  banco de mentira pela tela; no celular; os pontos do Efí marcados como não
  confirmados na seção 14 do guia.
- **D165 — Alterar o que já está preenchido nas configurações exige 2FA; a
  chave Pix do grupo é de quem gerencia as finanças (2026-12-25, pedido
  dela).** Duas regras.
  **(1) Segundo fator.** Nas configurações do perfil e do grupo, mudar ou
  apagar uma informação que já está preenchida só passa se a conta de quem
  altera tem a verificação em duas etapas cadastrada (por aplicativo ou por
  e-mail). Preencher pela primeira vez é livre, e salvar o mesmo valor não
  conta como alteração. "Já preenchido" é conferido no banco de dados, não no
  que a tela manda. Vale para: nome, descrição, @, horários, CPF e chave Pix,
  formas de entrega, foto, cadastro fiscal, endereços, WhatsApp e redes
  sociais, da pessoa e do grupo, mais CNPJ, vitrine pública, dia do repasse e
  comissão do grupo.
  **(2) Quem pode, no grupo.** A chave Pix e o dia do repasse passam a pedir
  `financeiro / gerenciar` (antes pediam `perfil / gerenciar`); a comissão já
  pedia. O resto das configurações do grupo segue com `perfil / gerenciar`,
  acesso que já existia no banco e no catálogo de permissões, por isso o SQL
  canônico não mudou.
  **Escolhas minhas, a confirmar:** "2FA cadastrado" é ter o 2FA ligado na
  conta, sem pedir um código novo a cada alteração; quem criou o grupo e quem
  tem `perfil / gerenciar` continuam passando também no que é do financeiro
  (regra do sistema inteiro); opção de ligar e desligar conta como vazia
  quando está desligada (ligar é livre, desligar pede 2FA); em listas
  (endereços, WhatsApp, redes), o primeiro item é livre e daí em diante
  acrescentar, apagar, tornar público ou privado e escolher o principal pedem
  2FA; cadastro fiscal já respondido conta sempre como alteração; a exigência
  fica nas rotas (`middleware/doisFatoresParaAlterar.ts`), antes da senha
  pedida na troca da chave Pix (A04-1), que continua; chave
  `DOIS_FATORES_EXIGIR=false` só para desenvolvimento e teste, recusada em
  produção.
  **Ficou de fora:** convidar e tirar pessoas do grupo e mudar acessos;
  conectar e desconectar o Melhor Envio; pedido de correção de CPF; troca de
  senha e de e-mail (têm caminho próprio). A tela de configurações do grupo
  não mudou: quem tem só `financeiro / gerenciar` passa no servidor, mas pode
  não ver o campo da chave Pix.
  **Como foi conferido:** 8 testes novos do servidor (regra do vazio, pessoa,
  grupo, chave de desenvolvimento, autorização da chave Pix) e as suítes de
  grupo, segurança e autenticação. **Não conferido:** na tela nem no celular.
- **D166 — Confirmação por código antes das ações sensíveis, senha para quem
  entrou pelo Google e 2FA ligado sozinho para quem vende (2026-12-25, pedido
  dela, no mesmo dia da D165).**
  **(1) Cadastrar senha.** Quem entrou pelo Google e não tem senha ganha, em
  Configurações do perfil → Senha, o formulário "Cadastrar senha". O servidor
  pede o código mandado ao e-mail da conta.
  **(2) Senha para vender ou ter grupo.** Pedir para vender (pessoa ou grupo)
  e criar grupo só passam com senha cadastrada. Sem senha, uma janela explica
  e leva à seção Senha.
  **(3) 2FA automático.** Quando o pedido para vender ou a criação do grupo dá
  certo e a conta não tinha 2FA, o sistema liga o 2FA por e-mail e uma janela
  avisa, dizendo o motivo.
  **(4) Confirmação por código.** Ter o 2FA ligado deixou de bastar: antes da
  ação, a pessoa digita um código do segundo fator. A confirmação vale 10
  minutos e só para a sessão que confirmou. Pedem o código: toda alteração
  de algo já preenchido nas configurações do perfil e do grupo (a regra da
  D165, agora com código); trocar a senha; pedir a exclusão da conta; ligar o
  2FA de aplicativo (só o código do e-mail serve, além da senha); cadastrar a
  primeira senha (só o código do e-mail); e, para quem vende, desligar os
  avisos do aparelho.
  **(5) Senha junto.** Exclusão da conta, troca da chave Pix e cadastro
  fiscal já respondido pedem senha e código. Conta sem senha recebe o aviso
  do item 2.
  **Escolhas minhas, a confirmar:** a janela de 10 minutos (em vez de um
  código a cada campo salvo); cinco códigos errados travam por 15 minutos; o
  2FA ligado sozinho é o por e-mail; a primeira vez preenchendo continua
  livre, inclusive Pix e cadastro fiscal (regra da D165); conta sem nenhum
  2FA troca a senha e pede a exclusão confirmando pelo e-mail (o e-mail da
  conta já é verificado); "quem vende" = pediu para vender (em análise ou
  aprovado) ou criou grupo; em "Avisos", só desligar pede confirmação; a
  confirmação fica em memória (reiniciar a API pede o código de novo).
  **Ficou de fora, e importa:** o login pelo Google não passa pelo 2FA (já
  era assim): para quem entra pelo Google, o 2FA ligado sozinho só vale
  quando a pessoa entra com e-mail e senha; o que protege essa conta no dia a
  dia é a confirmação por código do item 4. Também não impedi quem vende de
  desligar o 2FA depois.
  **Como foi conferido:** 15 testes do servidor nos portões (7 novos), 4
  testes da tela (repetição do pedido e avisos) e as suítes de autenticação,
  grupo, segurança, pedido de venda e telas de perfil e grupo. **Não
  conferido:** nenhuma janela foi vista na tela; e-mail do código de verdade;
  celular.
- **D167 — O código fica só onde há dinheiro, contato ou identidade; quem só
  compra confirma por e-mail; chave Pix numa janela só (2026-12-25, decisão
  dela sobre uma proposta minha, depois de conversarmos sobre o atrito para
  quem tem pouca prática).** Três ajustes na D165/D166.
  **(1) Menos lugares.** Deixam de pedir código e salvam direto: descrição,
  foto (do perfil e do grupo), horários, formas de entrega (retirada, taxa,
  cidades, despacho), vitrine pública, "anúncios viajam" e desligar os avisos
  do aparelho. Continuam pedindo: chave Pix, CPF, cadastro fiscal, CNPJ, dia
  do repasse, comissão, WhatsApp, redes sociais, endereços (inclusive tornar
  público), nome e @, além de senha, exclusão da conta e 2FA de aplicativo.
  **(2) Quem só compra.** Conta que não vende, não criou grupo e não tem 2FA
  deixa de ser barrada nas configurações do próprio perfil: confirma com um
  código mandado ao e-mail, sem ser obrigada a ligar o 2FA. Quem vende ou
  criou grupo continua precisando do 2FA ligado. Nas configurações do GRUPO a
  regra não afrouxou: sem 2FA ligado, não altera.
  **(3) Chave Pix.** Código e senha são pedidos na mesma janela; com a senha
  conferida ali, o serviço não pede de novo. A janela antiga só da senha
  (A04-1) continua existindo para quando a exigência do 2FA está desligada
  em desenvolvimento.
  **Escolha minha, a confirmar:** a opção "é vendedor" do grupo (`is_vendedor`)
  não estava em nenhuma das duas listas e ficou pedindo código.
  **Decidido na mesma conversa, sem código:** o login pelo Google não pede
  segundo fator (seria atrito para quem tem pouca prática), o 2FA não é
  obrigatório para quem só compra, e quem vende pode desligar o 2FA (com ele
  desligado, as configurações ficam travadas até religar).
  **Como foi conferido:** 17 testes do servidor nos portões e as suítes de
  autenticação, grupo e segurança; testes das telas de perfil e grupo. **Não
  conferido:** na tela nem no celular.

- **D168 — Banco do Pix só da lista do código, "copia e cola" conferido,
  aviso quando a ligação da conta muda, e vigia das telas (2026-12-26).**
  Pedido da operadora, fora da lista do congelamento, para diminuir o dano de
  um servidor invadido ou de um arquivo de ambiente alterado.
  - **Lista fixa de bancos.** `PIX_BANCO_<n>_URL_API` e `_URL_TOKEN` só valem
    se o domínio estiver em `API/src/services/marketplace/pixBanco/bancosAceitos.ts`
    (hoje, o Efí). Nenhuma variável amplia a lista. Outro banco entra no
    código, com o domínio da API e o domínio das cobranças dele.
  - **"Copia e cola" conferido antes de gravar.** Tem de ser um código Pix
    bem formado, de cobrança (não de chave solta), apontando para um domínio
    do mesmo banco. Recusado, o pedido cai no Pix com comprovante e o log diz
    o motivo.
  - **Aviso de mudança da ligação.** A cada partida, o servidor compara banco,
    chave (só um resumo) e dono de cada conta com o último registro na trilha
    da moderação; mudou, avisa a moderação no sino. A primeira vez só registra.
  - **Vigia das telas.** `scripts/vigia-das-telas.sh` baixa os arquivos das
    telas pelo endereço público, de fora do servidor, e compara com a lista
    feita na construção.
  **Limites:** quem troca o programa no servidor passa por cima das três
  primeiras; o vigia só vê o que um visitante vê.
  **Escolhas minhas, a confirmar:** os domínios aceitos para a cobrança do Efí
  (`sejaefi.com.br`, `efipay.com.br`, `gerencianet.com.br`); o de Produção não
  foi visto, só o de Homologação. O banco dos testes automáticos só é aceito
  com `NODE_ENV=test`. O aviso vai só ao sino, sem push.
  **Como foi conferido:** 36 testes do Pix pelo banco, incluindo um código
  real de Homologação e códigos adulterados; o vigia ensaiado no próprio
  computador com um arquivo alterado e um apagado. **Não conferido:** com o
  banco de verdade (a conta de desenvolvimento não estava ligada), em tela,
  nem num servidor.

- **D169 — A entrega marcada por engano se desfaz, por 30 minutos e com
  travas (2026-12-26).** Pedido da operadora, fora da lista do congelamento.
  Até aqui "entregue" era a única etapa que não se desfazia, porque dispara o
  prazo de arrependimento, a liberação do repasse e o aviso a quem comprou.
  Mas marcar é um toque numa lista de pedidos parecidos, e o engano deixava o
  pedido entregue sem ter sido.
  - **Quem e quando:** quem pode marcar a entrega do pedido, até 30 minutos
    depois da marcação. Dois lugares: em Vendas, desmarcando "Entregue", e
    no Histórico de entregas, pelo botão "Desfazer entrega" na gaveta de
    cada entrega (acrescentado no mesmo dia, a pedido dela).
  - **Travas no servidor** (`CompraEntrega.desfazerEntrega`): nenhum repasse
    do pedido pago; quem comprou não pediu devolução, não marcou "não recebi"
    e não avaliou depois da marcação; não é despacho por transportadora.
  - **Efeitos:** o pedido volta à etapa em que estava antes da entrega, a
    data de liberação do repasse é apagada (regravada na nova entrega), quem
    comprou recebe "A entrega foi marcada por engano", e o histórico guarda a
    entrega e o desfazer, com quem fez cada um.
  - **Na tela de confirmar a entrega:** aparecem a quantidade de itens e o
    total do pedido, e o aviso de que o engano se desfaz por 30 minutos.
  Fora da janela continua como antes: devolução ou "não recebi".
  **Escolhas minhas, a confirmar:** os 30 minutos; o despacho (postagem com
  etiqueta) fica de fora; o aviso de "entrega sem nota" já enviado à
  moderação não é retirado quando a entrega é desfeita. Vendas e o Histórico
  de entregas pedem acesso de quem vende ou de quem gerencia as entregas:
  quem só tem a permissão de entregar não alcança o desfazer sozinho.
  **Como foi conferido:** 130 testes do servidor (janela, repasse pago, "não
  recebi", permissão, regravação da liberação) e 833 das telas. **Não
  conferido:** na tela nem no celular.
- **D170 — Gerenciar membros do grupo pede senha e código do 2FA
  (2026-12-26).** Pedido da operadora, fora da lista do congelamento. Fecha o
  "ficou de fora" da D165. Quem pegasse uma sessão aberta de uma gestora podia
  dar a outra conta acesso às finanças do grupo, ou trocar a chave Pix de uma
  pessoa do grupo.
  - **O que pede:** convidar ou dar acesso; tirar acesso ou cancelar convite;
    adicionar, alterar (nome, chave Pix, "produtora") e remover pessoa do
    grupo; vincular e desvincular conta. São sete rotas em `API/src/index.ts`:
    seis com `G2.membros` e a de tirar acesso com `G2.tirarAcesso`.
  - **Como:** a conta precisa ter o 2FA ligado, e senha e código são pedidos
    na mesma janela. Depois de confirmar, vale 10 minutos naquela sessão.
  - **Tirar acesso ou cancelar convite pede toda vez** (pedido dela no mesmo
    dia, ao testar): não aproveita a confirmação de outra ação, e cada
    confirmação vale para uma retirada só, por até 1 minuto.
    **Consequência:** quem confirma por e-mail esbarra no limite de envio de
    códigos (1 por minuto, 3 a cada 10 minutos).
  - **Remover uma pessoa do grupo fica nos 10 minutos** (decisão dela, no
    mesmo dia): não pede a confirmação toda vez.
  - **O que não pede:** ver membros, aceitar ou recusar convite, sair do
    grupo e pedir acesso.
  **Escolhas minhas, a confirmar:** aqui a primeira vez não é livre (o
  primeiro convite já pede); a caixa "produtora" e o nome da pessoa também
  pedem; os 10 minutos são os mesmos do resto do sistema.
  **Não conferido:** na tela nem no celular.
- **D171 — Comissão sem dia de repasse trava a aba Vendas do grupo
  (2026-12-27).** Pedido da operadora, fora da lista do congelamento. Comissão
  quer dizer que o restante da venda é de quem produziu; sem dia de repasse,
  ninguém sabe quando essa parte é paga.
  - **Regra** (`faltaRepasseParaComissao`, `API/src/utils/repasseCiclo.ts`):
    comissão maior que 0% e menor que 100%, com o repasse não definido ou em
    "Sem repasse".
  - **No servidor:** a lista de vendas do grupo é recusada
    (`REPASSE_NAO_CADASTRADO`); anunciar e aprovar anúncio também; "Sem
    repasse" é recusado enquanto houver comissão. A comissão grava, e quem
    administra ou cuida das finanças recebe um aviso no sino.
  - **Nas telas:** janela ao salvar a comissão, aviso nas seções Repasse e
    Comissão, e, no lugar da aba Vendas, a explicação com o caminho.
  **Escolhas minhas, a confirmar:** "Sem repasse" conta como não cadastrado;
  0% e 100% não travam; Entregas, baixa de pagamento, pedidos novos e os
  arquivos de vendas (CSV, resumo do ano) não são travados no servidor; quem
  tem só `financeiro / gerenciar` passa a poder mexer no dia do repasse na
  tela, como o servidor já permitia (D165).
  **Não conferido:** na tela nem no celular.
- **D172 — Comissão e repasse são cadastrados juntos (2026-12-27).** Pedido da
  operadora; muda parte da D171.
  - **Tela:** um cartão "Comissão e repasse", com um botão Salvar. O repasse
    deixa de gravar ao escolher o dia. Faltando um dos dois, nada grava e a
    janela diz "Marque o dia do repasse" ou "Defina a comissão". O "Vender pelo
    grupo" pede os dois juntos.
  - **Servidor** (`oQueFaltaNoPar`): `PUT /auth/grupos/:id/comissao` recebe o
    par e grava na mesma transação; um sem o outro é recusado
    (`FALTA_COMISSAO`, `FALTA_REPASSE`), também em `PUT /auth/grupos/:id`.
  - A trava da aba Vendas (D171) fica para grupos que já estavam com comissão
    e sem dia. O aviso no sino saiu: a situação não nasce mais.
  **Escolhas minhas, a confirmar:** 0% escrito conta como comissão definida e
  combina com um dia de repasse; "Sem repasse" só com 0% ou 100%, e também
  pede a comissão; grupos antigos com dia e sem comissão não são travados.
  **Não conferido:** na tela nem no celular.
- **D173 — Senha e 2FA em "Pix e vendas"; o interruptor do grupo passa a valer
  (2026-12-27).** Pedido da operadora: senha e código para virar e deixar de
  ser vendedor, e em todas as rotas da seção.
  - **Pedem senha e código** (janela de 10 minutos): chave Pix da pessoa e do
    grupo, agora também a primeira; trocar o CPF; pedir ou desistir da correção
    do CPF; pedir para vender (pessoa e grupo). A comissão e o repasse, que já
    pediam o código para trocar, passam a pedir também a senha.
  - **"Vender pelo grupo" pede toda vez.** Antes o interruptor não gravava
    nada. Desligar agora pausa os anúncios e trava anúncio novo; pedidos feitos
    continuam. Ligar de novo não pede outra aprovação nem religa os anúncios.
  - **Ficou de fora, com motivo:** o primeiro CPF (quem compra usa a mesma rota
    ao fechar a compra) e o envio do documento de identidade (rota usada em
    outras telas; a decisão é da moderação).
  - **Em aberto:** a pessoa já aprovada não tem como deixar de vender sozinha;
    o interruptor dela fica travado e só a moderação revoga.
  **Não conferido:** na tela nem no celular.
- **D174 — O repasse é do grupo: a plataforma avisa, não trava nem julga
  (2026-12-27).** Pedido da operadora, pela autonomia dos grupos. Substitui a
  suspensão da D48 e parte da D53.
  - **Sem bloqueio por atraso.** Anunciar, aprovar, aparecer na vitrine e
    receber pedido deixam de olhar o repasse. Sai o aviso "em 3 dias o grupo
    para de vender". Ficam os lembretes (2 dias antes, no dia, 7 dias depois) e
    o aviso de atraso aos 15 dias, a quem paga e a quem espera.
  - **Sem arbitragem.** Sai a fila "Repasses" da Moderação, a rota dela e o
    aviso à moderação. Ficam "Não recebi" e a recusa do comprovante: são
    registro entre a pessoa e o grupo, sem decisão da plataforma.
  - **Quanto cada pessoa ganha.** O cartão do pedido de grupo mostrava nome e
    valor de cada produtor a quem comprava e a quem só via as vendas. Agora
    mostra a soma. O valor de cada pessoa fica com ela e com quem o grupo
    autorizou no financeiro.
  - **Continua:** dia do repasse para anunciar (D53) e comissão junto com
    repasse (D172). São cadastro, não punição por atraso.
  - **A conferir com advogada:** a D53 apontava como risco da plataforma "saber
    e não agir". Agora ela não é avisada, mas também não suspende. Termos 9.7 e
    9.9 reescritos na versão ainda não publicada.
  **Não conferido:** na tela nem no celular.
- **D175 — Vender como pessoa e vender pelo grupo são separados na tela
  (2026-12-27).** Pedido da operadora. No perfil pessoal, a área Vender só abre
  com a autorização da pessoa, ou com anúncio ou venda própria em aberto.
  Participar de grupo não abre mais. Vender, entregar e aprovar pelo grupo
  ficam no perfil do grupo. O lembrete de nota fiscal passa a ser um por lado
  (pessoa e cada grupo), e cada um abre no perfil certo.
- **D176 — Pessoa e grupo pedem para vender em janelas iguais; documento pode
  ser PDF (2026-12-27).** Pedido da operadora. O "Quero vender" passa a ter as
  partes que abrem e fecham do "Vender pelo grupo", e o aviso de teste fechado
  é o mesmo nos dois. Identidade, documentos do pedido e documento pedido pela
  moderação aceitam foto ou PDF, sempre no armazenamento privado
  (`documentos/`), servidos só pelo caminho autenticado. Do PDF se confere a
  assinatura; diferente da foto, ele não é refeito, então os metadados dele
  continuam no arquivo.
- **D177 — Sementes crioulas sem moderação própria (2026-12-27).** Decisão da
  operadora. A triagem passa para a autorização de venda (pessoa ou grupo): na
  conversa pergunta-se se haverá sementes ou mudas e, se preciso, pede-se o
  documento. Saem a fila, o formulário, as rotas `/auth/sementes/*` e a regra
  na publicação. As tabelas `usuario_sementes_autorizacao*` e os registros
  ficam, sem uso novo. **Limite aceito:** quem foi aprovado para outra coisa
  pode anunciar sementes depois; resta a denúncia.
- **D178 — Moderação sem suspensão nem quarentena; aba Notas fiscais
  (2026-12-27).** Desenho da operadora. Substitui a quarentena de compra (D56),
  a suspensão de conta (D101) e de grupo (D103) e o alerta fiscal imediato
  (2026-12-22). As medidas passam a ser três: retirar o anúncio; **revogar a
  autorização de venda** (pessoa ou grupo); **bloquear a conta para sempre**
  (Segurança), para golpe.
  - **Revogar** tira os anúncios do ar e cancela os pedidos sem pagamento e sem
    comprovante, avisando quem comprou. Pedido pago ou com comprovante segue:
    quem vende ainda entra, confere e entrega.
    A área Vender continua abrindo para quem foi revogado (entregar, aceitar
    devolução, reembolsar); só anúncio novo é recusado.
  - **Bloquear para sempre** também revoga a venda da pessoa, cancela as vendas
    e as compras dela que não foram pagas e avisa quem já pagou. Bloqueio por
    minutos só impede de entrar. Desbloquear não devolve a venda. A conta
    bloqueada não é apagada pela rotina de exclusão (Política 5.8).
  - **Notas fiscais:** entrega sem a nota exigida, há 7 dias ou mais e ainda sem
    nota, de pessoa ou grupo. A moderação recebe um aviso só por entrega, no
    sino, no celular e por e-mail, juntando as do dia. Os 7 dias são tolerância
    da Feirinha, não prazo da lei, e nenhum texto da tela diz o contrário.
  - **Denúncias** reúne anúncios e pessoas. A aba "Usuários" saiu.
  - **Banco:** nada mudou. As colunas `banned*`, `compra_bloqueada_*` e
    `grupo.suspenso_*` ficam, sem uso novo; o histórico antigo continua legível.
  - **A conferir com advogada:** os Termos (4.4 e 5.6) ainda falam em suspensão
    reversível, com data e motivo mostrados a quem tenta entrar.
- **D179 — Teto de vendas pagas e ainda não entregues (2026-12-27).** A
  operadora assume o reembolso de quem pagar e não receber; o teto limita esse
  risco sem a plataforma segurar dinheiro. Vale para pessoa e grupo.
  - **Degraus:** R$ 600; R$ 2.000 quando 5 pessoas diferentes receberam sem
    reclamação; sem teto com 10 pessoas diferentes e 3 meses desde a primeira
    entrega. Pessoa repetida conta uma vez; compra de quem é do próprio grupo
    não conta. Ajuste: `MARKETPLACE_TETO_INICIAL` e
    `MARKETPLACE_TETO_SEGUNDO` (inicial em zero desliga).
  - **O que conta:** Pix aberto, pago e ainda não entregue, e o entregue há menos
    de 7 dias (15 no despacho, em que "entregue" é postado), porque quem marca a
    entrega é quem vende. Com "não recebi" aberto, conta até a moderação resolver.
  - **Acima do teto:** o pedido espera a moderação liberar. A liberação vale 7
    dias, só para aquele comprador e valor, e não ocupa o teto comum. Quem compra
    não vê menção a teto.
  - **Denúncia procedente contra a pessoa ou o grupo** recomeça a contagem. Denúncia só
    recebida não muda nada. Denúncia de anúncio não mexe no teto.
  - **"Não recebi"** avisa a moderação e vale também para pedido pago há 7 dias
    (mais o prazo do despacho). **"Ver a compra"** só abre pedido com reclamação
    ou denúncia, sem endereço, telefone ou CPF, e fica registrado.
  - **Conta bloqueada para sempre:** a devolução sem resposta não vira
    "reembolsado" sozinha; vai para a moderação.
  - **Banco:** tabela `venda_teto_liberacao`, só com as liberações.
  - **Limites aceitos:** quem combinar vendas com várias contas diferentes ainda faz
    o teto subir; não há valor mínimo por entrega. Sem códigos de entrega, reserva
    financeira nem suspensão automática.
  - **A conferir com advogada:** a responsabilidade da operadora como pessoa
    física, e os Termos 12.1 e 14.3, que não citam o teto nem o reembolso.
- **D180 — Denunciar pessoa ou grupo (2026-12-27).** Pedido da operadora. Até
  aqui só quem vende denunciava quem comprou; quem comprou só denunciava o
  anúncio. Agora há "Denunciar" no pedido de quem comprou (contra a pessoa ou o
  grupo que vendeu, com a compra ligada), no perfil público e na página do
  grupo, só para quem entrou na conta.
  - **Fila:** Denúncias, bloco "Contra pessoas e grupos". No grupo, a moderação
    pode revogar a venda, avisar (todas as gestoras) ou arquivar.
  - **Em venda de grupo** denuncia-se o grupo, não uma pessoa dele, a partir do
    pedido.
  - **Trava:** uma denúncia por vez contra a mesma conta ou grupo, enquanto a
    anterior espera decisão; depois de julgada, um problema novo pode ser
    denunciado. Antes, era uma só para sempre. Anúncio não mudou.
  - **Banco:** `denuncia.grupo_id` (`migracao_2026-12-27_denuncia_de_grupo.sql`).
  - **A conferir com advogada:** os Termos 4.3 falam em denunciar "uma conta" e
    não citam grupo.
- **D181 — Esteira de deploy: o GitHub constrói, o servidor busca
  (2026-12-29).** Pedido da operadora, ao começar o primeiro deploy: em vez de
  construir e enviar as imagens à mão, uma esteira desde o início.
  - **Decisões dela:** (1) quem busca a versão nova é o servidor; (2) o arquivo
    da esteira fica neste repositório, público. Isto desfaz a parte de
    02/11/2026 que deixava a construção das imagens fora do repositório.
  - **Como ficou:** `.github/workflows/deploy.yml` roda a cada push na branch
    `producao`, constrói as duas imagens e publica no registro do GitHub com o
    nome do commit e o nome `producao`. No servidor, `deploy/vps/atualizar.sh`,
    chamado por um timer a cada 5 minutos, vê a versão nova, faz o backup,
    troca e confere a saúde; se a versão não ficar saudável, volta à anterior.
  - **Por que o servidor busca:** o firewall só deixa o SSH entrar do
    endereço de quem administra. Assim nenhuma porta se abre para o GitHub e
    nenhuma chave do servidor fica guardada lá.
  - **Migração de banco não entra sozinha:** a versão que traz migração fica
    esperando `atualizar.sh migrar`, rodado por uma pessoa. As migrações e o
    arquivo de criação do banco passam a viajar dentro da imagem da API
    (`/repo/banco`); as recebidas ficam anotadas num arquivo do servidor.
  - **Nada específico de uma instalação no arquivo:** endereço, chave pública
    do captcha e nome vêm de variáveis do ambiente `producao` do GitHub.
    Nenhuma é segredo. Outra feirinha usa o mesmo arquivo no próprio fork.
  - **Escolhas do agente, a confirmar:** conferência a cada 5 minutos; 240
    segundos de espera pela saúde; revisora obrigatória no ambiente
    (recomendada no guia, não imposta); a esteira não copia os arquivos de
    `deploy/vps/` nem roda os testes.
  - **Risco aceito:** quem conseguir empurrar para a `producao`, ou publicar
    no registro de imagens da conta, põe código no servidor em minutos. As
    duas etapas do GitHub e a revisão do ambiente passam a ser parte da
    segurança do servidor.
  - **Testado:** numa bancada local, com imagens de mentira (instalação nova,
    atualização, migração pendente, migração com erro, versão não saudável,
    volta atrás, pausa, versão fixada). Nunca num servidor de verdade nem no
    GitHub.
