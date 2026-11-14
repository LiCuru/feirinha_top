# Smoke test — sprint fiscal + compra em nome do grupo

> HISTÓRICO (revisado 2026-09-11): este documento descreve o roteiro de smoke test da sprint fiscal, rodado em 2026-08-22 (achados no fim do arquivo); o estado atual está em `docs/NOTA_FISCAL.md`.

Escrito 2026-08-22, depois da etapa 12 de `SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md`.
Três camadas, da mais automática à mais manual:

| Camada | O que cobre | Quem roda | Tempo |
|---|---|---|---|
| **A. API (automática)** | toda a lógica: matriz da nota (vendedor × comprador × frete × pedido do comprador), chave válida/inválida, gates de entregue/postagem, compra em nome do grupo (grant, CNPJ, endereço, auto-compra, informal), lente, arrependimento, CSV | `python3 API/scripts/smoke-fiscal-api.py` | 1 min |
| **B. Navegador no computador (Claude in Chrome)** | as telas do fluxo, em janela de celular — você faz o login, o Claude clica | você + Claude | 15–20 min |
| **C. Celular (manual)** | o que só o olho pega: Firefox × PWA, toque, modais, textos, botões desabilitados, sino | você | 70–90 min |

Achados até agora estão no fim do arquivo.

---

## 0. Preparação (uma vez)

```bash
cd API
npx ts-node --transpile-only scripts/seed-marketplace.ts --env docker   # se o banco dev estiver vazio
npx ts-node scripts/seed-acessos-teste.ts --env docker    # elenco do RELATORIO_ACESSOS_GRUPO.md
npx ts-node scripts/seed-fiscal-smoke.ts --env docker     # perfis fiscais + grupo comprador (idempotente)
python3 scripts/smoke-fiscal-api.py                       # camada A — deve terminar "59/59 OK"
```

URLs (túneis do dev, conferir em `docker exec frontend printenv VITE_API_URL` e
`docker exec api printenv FRONTEND_BASE_URL`):

- App: `https://competing-firefox-perfume-lambda.trycloudflare.com`
- API: `https://arrives-alternatives-clusters-brilliant.trycloudflare.com`

Senha de **todo mundo**: `Senha123!`. Modo de pagamento do dev: **Pix manual**
(`PAGAMENTO_MANUAL=true`) — o comprador paga "por fora" e o vendedor clica
*Confirmar pagamento* em Vendas feitas (anexar comprovante é opcional no dev).

### Elenco

**Vendedores — um por perfil fiscal** (o que decide se a nota trava a baixa):

| Pessoa / grupo | E-mail | Cadastro fiscal | Perfil | Quando a nota é exigida |
|---|---|---|---|---|
| Maria Vendedora | `maria.seller@example.com` | "nenhum" (só CPF) | `nao_contribuinte` | **nunca** (e Correios fica desabilitado para ela) |
| José Vendedor | `jose.seller@example.com` | MEI (CNPJ 11.222.333/0001-81) | `mei_dispensado_pf` | Correios, comprador CNPJ, ou se o comprador **pedir** |
| Ana Vendedora | `ana.seller@example.com` | produtor rural com IE (PR) | `produtor_ie` | **sempre** (enquanto `FISCAL_PRODUTOR_IE_DISPENSA_PF` ≠ true) |
| Otávio Padeiro | `otavio.mei@acessos.example.com` | MEI (CNPJ 11.444.777/0001-61), **fora de qualquer grupo** | `mei_dispensado_pf` | idem José — é de quem a Rede consegue comprar |
| **Associação Feirinha da Esquina** (grupo; criadora Maria) | — | CNPJ 12.345.678/0001-95 | `obrigado_sempre` | **sempre**, nos anúncios com a marca do grupo (Feijão do Mutirão, Farinha de Mandioca, QA cesta) |

**Compradores:**

| Pessoa | E-mail | Papel |
|---|---|---|
| Pedro Comprador | `pedro.buyer@example.com` | pessoa física (Londrina) |
| Lia Compradora | `lia.buyer@example.com` | pessoa física (Rolândia) — "terceiro" nos testes de 403 |
| **Rede de Sementes Crioulas** (grupo; criadora Ana; CNPJ 98.765.432/0001-98) | — | o **grupo comprador** |
| Carla Compras | `teste.compras.ger@acessos.example.com` | `compras / gerenciar` na Rede **e** na Associação |
| Vilma Compras | `teste.compras.ver@acessos.example.com` | `compras / visualizar` na Rede |
| Nilo Membro | `teste.compras.nenhum@acessos.example.com` | membro da Rede **sem** `compras` (producao / visualizar) → porta trancada |
| Estevão Estranho | `teste.estranho@acessos.example.com` | sem grupo |

**Elenco de acessos da Associação** (já existia — `RELATORIO_ACESSOS_GRUPO.md`):
Vera/Geraldo (producao), Vitória/Gustavo/Aparecida (produtos), Valdir/Glória
(financeiro), Paulo (perfil = acesso total), Elias/Gilda (entrega_local),
Cida (convite pendente). Operador da plataforma (CSV fiscal): **José** e a sua
própria conta (`moderacao / gerenciar`).

### Chaves de nota fiscal válidas para digitar (44 dígitos; valem este mês e os seguintes)

| Emitente | NF-e (modelo 55) | NFC-e (modelo 65) |
|---|---|---|
| José MEI | `41260811222333000181550010000000011123456784` | `41260811222333000181650010000000011123456787` |
| Otávio MEI | `41260811444777000161550010000000011123456784` | `41260811444777000161650010000000011123456787` |
| Associação | `41260812345678000195550010000000011123456785` | `41260812345678000195650010000000011123456788` |
| Ana (CPF, NFP-e) | `41260800012345678909550010000000011123456788` | `41260800012345678909650010000000011123456780` |
| **Inválidas** | DV errado: `41260811222333000181650010000000011123456788` | UF errada (SP): `35260811222333000181650010000000011123456780` |

(Ao digitar no celular, cole a chave — o campo tem máscara e confere o DV antes de enviar.)

### ⚠ Horário de pedidos dos vendedores (some da feirinha fora da janela)

| Vendedor | Janela |
|---|---|
| Maria | 06:00–12:00, seg–sáb |
| Associação | 00:00–23:59, **seg–sex** |
| Ana | 07:00–19:00, todos os dias |
| José, Otávio, Rede | sem janela (sempre) |

Se o anúncio "não existe" na feirinha, é isso. Ajuste em *Perfil → Horários*
(Maria) ou *Grupo → Horários* (Associação) antes de testar fora do horário.

---

## A. Camada automática (API)

`python3 API/scripts/smoke-fiscal-api.py` cria pedidos de verdade no dev
(ficam visíveis no app — servem de material para a camada C) e confere:

- **A** Maria (informal) vende a Pedro: nota não exigida; Pedro não pode pedir
  nota; entregue sem nota → 200; tomate (perecível) → arrependimento inelegível.
- **B** José (MEI) vende a Pedro, retirada: não exigida; depois de pago Pedro
  pode pedir; pedido de terceiro → 403; pediu → motivo `solicitada`, idempotente;
  entregue travado; chave com DV errado / outro emitente / UF SP → recusada;
  comprador anexando → 403; NFC-e válida → anexada; entregue OK; comprador vê a chave.
- **C** José pelos Correios: exigida (`correios`); postagem travada sem nota.
- **D** Ana (produtor IE): exigida (`perfil`); NFP-e com CPF nos 11 últimos
  dígitos do emitente → aceita.
- **E** Associação (CNPJ): exigida, emitente = grupo; chave do CNPJ de José
  recusada; NFC-e do CNPJ do grupo aceita; entregue OK.
- **F** Compra em nome da Rede (Carla compra Geleia de Otávio): Nilo/Vilma/
  Estevão → 403; endereço pessoal → recusado; comprar de José ou de Ana
  (membros da Rede) → "um grupo não pode comprar de si mesmo"; item de Maria
  (informal) → recusado **com o nome do item**; sucesso grava CNPJ + razão
  social; nota exigida (`comprador_cnpj`, modelo 55); sem arrependimento;
  Minhas compras sem lente **não** lista; sob a lente lista (Carla e Vilma);
  Nilo sob a lente → 403; Vilma lê o pedido mas não age; NFC-e (65) recusada
  para comprador CNPJ; NF-e (55) aceita; entregue OK.
- **G** Carla comprando pela Associação de José (membro) → auto-compra.
- **H** Arrependimento: muda (não perecível) — inelegível em `pending`,
  elegível em `pago`, desistir → `devolucao_solicitada`.
- **I** CSV fiscal: comprador → 403; operador → 200 com `pedido_id`.

Resultado de 2026-08-22: **59/59 OK**.

---

## B. Camada navegador (Claude in Chrome) — roteiro

O Claude não digita senhas nem passa no Turnstile. Então:

1. Peça ao Claude: *"abre o app no Chrome em janela de celular"* — ele abre
   `http://localhost:5173` numa aba própria e avisa.
2. **Você** faz o login nessa aba com o usuário pedido (começa por Pedro) e diz
   *"logado"*.
3. O Claude percorre, tirando screenshots e lendo a tela:
   - feirinha → card de produto mostra **"Vendido por José · MEI"** / "Maria ·
     sem nota fiscal" (DTO mascarado) → adiciona Ovos (José) ao carrinho → no
     checkout: seletor **Comprar como** (*Eu*, sem grupos para Pedro), linha do
     CDC art. 49 abaixo do total com os perecíveis nomeados → gera Pix;
   - Minhas compras → card do pedido: bloco "Nota fiscal" com **Quero nota
     fiscal** (José é MEI) → clica → texto "pedido enviado ao vendedor";
   - troca de usuário (você loga como **José**) → Vendas feitas → pedido de
     Pedro: **Confirmar pagamento** → Separar → Conferir → bloco da nota em
     estado *pendente (comprador pediu)* com campo da chave → botão **Marcar
     entregue desabilitado com a explicação inline** → cola chave inválida (DV)
     → erro inline → cola a NFC-e de José → "anexada" com chave copiável →
     Marcar entregue habilita → entregue;
   - filtro **Nota pendente** em Vendas feitas;
   - (você loga como **Carla**) → carrinho com Geleia (Otávio) → *Comprar como*
     lista **Rede de Sementes** com `AcessoTag` "gerenciar" e **Associação** →
     escolhe Rede → modal com CNPJ ✓, endereço do grupo pré-selecionado,
     *Continuar como grupo* habilitado → adiciona Alface (Maria) → modal lista
     "itens de vendedor informal" com *Remover e continuar* / *Comprar como
     pessoa* e o botão trava → remove → fecha pedido → lente da Rede → aba
     **Compras do grupo** mostra o pedido; Minhas compras (fora da lente) não;
   - (você loga como **Nilo**) → mesmo carrinho → escolhe Rede → no lugar do
     botão de fechar aparece `AcessoTag` vermelha + painel **"Comprar pelo
     grupo"** com *Pedir acesso* → clica → "Pedido enviado";
   - (você loga como **Otávio**) → Vendas feitas → pedido da Rede: bloco
     **"Comprador: Rede de Sementes Crioulas (CNPJ …) — por Carla"** com
     botão copiar; nota exigida "NF-e modelo 55"; cola a NFC-e (65) → erro
     "exige NF-e (55)"; cola a 55 → ok.
4. O Claude fecha com uma lista de ✓/✗ e screenshots do que estiver estranho.

Tempo: 15–20 min (a maior parte é você trocando de login — 5 logins).

---

## C. Camada celular (manual) — roteiro

Faça **uma vez no Firefox** e **uma vez no PWA (Chrome instalado na tela
inicial)**. O que muda entre os dois é só o navegador; para não dobrar o tempo,
rode C1 completo nos dois e C2/C3 só em um deles (anote qual).

Marque ✓/✗ e, no ✗, tire print. Anote o tempo real ao lado do estimado.

### C1 — Compra e venda, dois tipos de usuário (≈ 30 min por navegador)

**Lado comprador: Pedro** (`pedro.buyer@example.com`)

| # | Passo | Esperado |
|---|---|---|
| 1 | Entrar → Feirinha | cards mostram a linha fiscal do vendedor: "José · MEI", "Ana · produtor rural (IE)", "Maria · sem nota fiscal", "Associação · CNPJ" (documento mascarado, nunca inteiro) |
| 2 | Abrir "Ovos Caipira" (José) → detalhe | mesma linha fiscal no detalhe |
| 3 | Adicionar ao carrinho: Ovos (José) + Tomate (Maria, se estiver no horário) + Muda de Manjericão (Ana) | carrinho com 3 itens |
| 4 | Fechar pedido → endereço | seletor **Comprar como** mostra só *Eu (Pedro)* (Pedro não tem grupo) |
| 5 | Confirmar | linha fixa "Você pode desistir em até 7 dias após receber (CDC art. 49). Itens perecíveis não têm essa janela: **Ovos Caipira, Tomate Orgânico**" (a muda não aparece na lista) |
| 6 | Gerar Pix | um pedido por vendedor (3 Pix); Pix copia-e-cola e QR visíveis |
| 7 | Minhas compras → pedido de José | status *aguardando pagamento*; bloco da nota **não** aparece ainda (só depois de pago); botão *Desistir* **não** aparece (não pago) |
| 8 | Minhas compras → pedido de Maria | sem bloco da nota em nenhum momento (informal) |

**Lado vendedor: José** (`jose.seller@example.com`) — sair e entrar

| # | Passo | Esperado |
|---|---|---|
| 9 | Mercado → Venda → Vendas feitas → pedido de Pedro | **Confirmar pagamento** disponível (modo manual) |
| 10 | Confirmar pagamento → Separar → Conferir | bloco **Nota fiscal** aparece em estado *não exigida* com texto "MEI: nota só se o comprador pedir" (ou equivalente) e campo da chave já disponível |
| 11 | Tentar **Marcar entregue** | habilitado (nada trava) — **não** marque ainda |

**Volta ao Pedro**

| # | Passo | Esperado |
|---|---|---|
| 12 | Minhas compras → pedido de José (pago) | botão **Quero nota fiscal** + ajuda curta; botão **Desistir da compra** presente? → **não** (ovos são perecíveis; texto "Itens perecíveis não têm a janela…") |
| 13 | Tocar *Quero nota fiscal* | confirma → estado "você pediu a nota em …"; sino de José recebe "Comprador pediu nota fiscal" |
| 14 | Minhas compras → pedido de Ana (muda, pago? se não, pule) | botão **Desistir da compra** **presente** antes da entrega (item não perecível) |

**Volta ao José**

| # | Passo | Esperado |
|---|---|---|
| 15 | Sino | "Comprador pediu nota fiscal" leva ao pedido |
| 16 | Pedido de Pedro | bloco da nota *pendente — o comprador pediu* com a frase "O comprador pediu nota fiscal — anexe a chave ou o arquivo"; **Marcar entregue continua habilitado** (D51, 2026-09-26: aviso sem trava; antes ficava desabilitado) — se baixar sem a nota, o histórico do pedido ganha `entregue_sem_nota` |
| 17 | Colar a chave **DV errado** (tabela acima) | erro inline antes de enviar ("dígito verificador") |
| 18 | Colar a chave **SP** | erro do servidor inline: "nota emitida em SP, mas o vendedor é de PR" |
| 19 | Colar a **NFC-e de José** | "Nota anexada" — chave copiável, data; o aviso some |
| 20 | Anexar também um PDF/foto (qualquer imagem) | "arquivo anexado"; link abre o arquivo (proxy privado — abre logado) |
| 21 | Marcar entregue | ok; pedido em *entregue* |
| 22 | Filtro **Nota pendente** em Vendas feitas | lista só pedidos pagos com nota exigida e ausente (neste ponto: nenhum, ou os do script A que ficaram) |
| 23 | Perfil → Cadastro fiscal | radio em "MEI", CNPJ formatado; toggle **Correios** habilitado |

**Maria** (`maria.seller@example.com`) — rápido

| # | Passo | Esperado |
|---|---|---|
| 24 | Perfil → Cadastro fiscal | "Nenhum" marcado; toggle **Correios desabilitado** com explicação ("quem não emite nota não envia pelos Correios") |
| 25 | Vendas feitas → pedido de Pedro (se houve) → Confirmar pagamento → Separar → Conferir → Marcar entregue | **sem** bloco de nota, **sem** trava |

**Ana** (`ana.seller@example.com`) — rápido

| # | Passo | Esperado |
|---|---|---|
| 26 | Vendas feitas → pedido da muda → confirmar/separar/conferir | bloco da nota *pendente — obrigatória pelo perfil (produtor com IE)*; entregue travado |
| 27 | Colar a chave **Ana (CPF) 55** | aceita; entregue habilita |
| 28 | Pedro → pedido da muda entregue | **Desistir da compra** presente com "até {data}" (7 dias); tocar → confirma → *devolução solicitada* |

### C2 — Acessos no grupo: compras pelo grupo (≈ 25 min)

Grupo comprador = **Rede de Sementes Crioulas**; vendedor = **Otávio** (Geleia de Goiaba).

| # | Usuário | Passo | Esperado |
|---|---|---|---|
| 1 | **Nilo** (sem `compras`) | carrinho com Geleia → fechar pedido → *Comprar como* | lista *Eu (Nilo)* e *Rede de Sementes* com `AcessoTag` **vermelha "Você não tem acesso"** |
| 2 | Nilo | escolher Rede | no lugar do botão de fechar: painel **"Comprar pelo grupo"** (o que é, sua situação, quem gerencia: Ana, *Pedir acesso*); link "comprar como pessoa" volta ao seletor; carrinho intacto |
| 3 | Nilo | *Pedir acesso* | "Pedido enviado"; Ana recebe no sino "Nilo pediu acesso a Compras do grupo" |
| 4 | **Ana** (criadora da Rede) | Grupo → Membros → Conceder acesso a Nilo | funcionalidade **"Compras do grupo"** aparece no seletor com os dois níveis e a explicação de cada um; conceder *gerenciar* |
| 5 | Nilo | sino → aceitar / já membro → voltar ao carrinho → Rede | agora abre o **modal** "Comprar como Rede…": CNPJ ✓ 98.765.432/0001-98, endereço da Rede pré-selecionado, *Continuar como grupo* habilitado |
| 6 | Nilo | adicionar Alface (Maria) ao carrinho e voltar ao modal | lista "itens de vendedor que não emite nota: Alface Crespa" com **Remover e continuar** / **Comprar como pessoa**; *Continuar* desabilitado |
| 7 | Nilo | Remover e continuar → gerar Pix | pedido criado; no card: "Compra em nome de Rede de Sementes Crioulas"; **sem** botão *Desistir*; texto "Compra em nome de empresa não tem direito de arrependimento" |
| 8 | Nilo | Minhas compras (sem lente) | o pedido **não** aparece |
| 9 | Nilo | Atuando como Rede → Mercado → **Compras do grupo** | aparece |
| 10 | **Vilma** (`compras / visualizar`) | lente da Rede → Compras do grupo | lê o pedido; **sem** botões de ação (anexar comprovante, contestar, pedir nota) |
| 11 | Vilma | carrinho → *Comprar como* → Rede | `AcessoTag` "visualizar" + painel (não pode comprar) |
| 12 | **Carla** (`compras / gerenciar` na Rede e na Associação) | carrinho com Ovos (José) → *Comprar como* → **Associação** | modal → *Continuar* → erro inline do servidor: "Um grupo não pode comprar de si mesmo — um dos produtos é de um membro do grupo" (José é da Associação) |
| 13 | Carla | mesmo carrinho → **Rede** | mesmo erro (José também é membro da Rede) — troque por Geleia (Otávio) → fecha |
| 14 | **Ana** | Grupo da Rede → Cadastro fiscal → apagar o CNPJ → salvar | (depois) Carla → modal mostra **⚠ sem CNPJ** + link "Ir ao perfil do grupo" (só quem tem `perfil / gerenciar`); *Continuar* desabilitado. **Recoloque o CNPJ** no fim |
| 15 | **Otávio** | Vendas feitas → pedido da Rede | bloco **"Comprador: Rede de Sementes Crioulas (CNPJ) — por Nilo"** com copiar; nota *exigida — compra em nome de empresa (NF-e 55)*; Confirmar pagamento → separar → conferir → colar **NFC-e 65 de Otávio** → erro "exige NF-e (55)" → colar **55** → ok → entregue |
| 16 | **Estevão** | carrinho → *Comprar como* | só *Eu* (sem grupos) |

### C3 — Acessos no grupo: a matriz antiga continua de pé (≈ 20 min)

Com a lente da **Associação**, um login por linha, só conferir que o que o
`RELATORIO_ACESSOS_GRUPO.md` diz ainda vale **e** a aba nova:

| Usuário | Conferir | Esperado |
|---|---|---|
| Vitória (`produtos / visualizar`) | Vendas feitas da Associação → pedido do Feijão (script A) | vê o bloco da nota (anexada) e o comprador; **não** dá baixa nem anexa nota |
| Gustavo (`produtos / gerenciar`) | mesmo pedido → criar anúncio novo | no formulário: radio obrigatório **"Este produto é perecível?"** com a ajuda de uma linha; sem responder, não publica; pode anexar nota num pedido do grupo |
| Elias (`entrega_local / entregar`) | Fila de entregas → pedido local da Associação | botão *Registrar entrega* **desabilitado** com a explicação da nota enquanto não houver chave; pode anexar a chave ali mesmo (mesmo guard) |
| Paulo (`perfil / gerenciar`) | Grupo → Cadastro fiscal | edita CNPJ/MEI/razão social; histórico aparece |
| Valdir (`financeiro / visualizar`) | Grupo → Cadastro fiscal | vê mascarado, não edita |
| Vera (`producao / visualizar`) | Mercado na lente → *Comprar como eu* | sai da lente; no checkout, *Comprar como* lista a Associação com tag vermelha (sem `compras`) |
| Cida (convite pendente) / Estevão | lente | não conseguem agir como o grupo (inalterado) |
| **Você** (operador) | `https://<API>/auth/admin/fiscal/operacoes.csv?de=2026-08-22&ate=2026-08-22` logada (ou via Painel de segurança se houver botão) | baixa o CSV com `;`; `admin_action_log` ganha `fiscal_csv_export` |

### Tempo total estimado

| Bloco | Estimado |
|---|---|
| Preparação + camada A | 5 min |
| Camada B (com o Claude) | 15–20 min |
| C1 no Firefox | 30 min |
| C1 no PWA | 25 min (já sabe o caminho) |
| C2 | 25 min |
| C3 | 20 min |
| **Total** | **≈ 2 h** (1 h 15 se pular o PWA e o C3) |

---

## Achados (2026-08-22)

1. **O app não abria**: erro de compilação Sass em `ProdutoCard.vue` (linha com
   chaves `{ … }` dentro de `<style lang="sass">`, vinda da etapa 4/7) — e a
   mesma coisa em `Mercado.vue` (`.cdc-linha`). `vue-tsc` e Vitest **não** pegam
   isso; só o Vite. Corrigido nesta rodada. Lição: o smoke precisa de pelo menos
   um `vite build` ou um carregamento real antes de fechar a etapa 12.
2. **Horários de pedido** escondem anúncios da feirinha (Maria 06–12h, Associação
   seg–sex) — não é bug, mas o script A passou a resolver os anúncios pelo lado
   do vendedor, e o roteiro avisa.
3. **Quem a Rede consegue comprar**: José e Ana são membros da Rede, Maria é
   informal — sem um vendedor fora dos grupos a compra em nome do grupo nunca
   fecharia no dev. O seed criou **Otávio** (MEI, sem grupo) para isso.
4. `ValidationError` responde **400**, não 422 como o guia da sprint escreve —
   o front trata os dois do mesmo jeito; o script aceita ambos.

### Camada B — rodada de 2026-08-22 (Pedro → José → Carla → Nilo → Otávio)

Tudo do roteiro B passou de ponta a ponta (seletor *Comprar como*, modal
CNPJ/endereço, porta trancada + *Pedir acesso*, nota solicitada, chave
inválida/válida, trava e liberação do entregue, NFC-e recusada / NF-e aceita
para comprador CNPJ, destinatário da nota no card da venda, Compras do grupo
só sob a lente). **Corrigidos na hora:**

5. Bloco da nota (comprador) repetia a frase do vendedor ("Anexe…") — agora
   tem texto próprio por motivo; `pode_solicitar` ficava `true` com nota já
   exigida por Correios (DTO); botão "Quero nota fiscal" sem contraste.
6. Bloco da nota ilegível no tema escuro (herdava `color: black` do card;
   input/botões claros sobre o fundo âmbar claro) — fundo âmbar escuro e
   cores explícitas.
7. Chip "· perecível" do card inferia de `enviavel_correios` (Geleia não
   perecível aparecia como perecível) — agora lê `produto.perecivel`.
8. Modal "Como você quer receber?" mostrava a linha do CDC (7 dias) em compra
   de grupo — agora mostra a frase de compra empresarial.
9. Título do card em Vendas feitas era a pessoa ("Carla Compras") — agora é
   "🏢 Razão social" quando a compra é em nome de grupo.

**Anotados, não corrigidos:**

10. ~~`GET /auth/compras/minhas` com 71 pedidos leva 5,4 s~~ **Corrigido**: a
    listagem em si era 0,16 s — o custo era o `sessionAuth`, que rodava
    `argon2.verify` contra **todas** as sessões ativas a cada requisição (97
    sessões ≈ 1,5 s fixos em qualquer endpoint autenticado). Agora `sessao`
    tem `token_lookup` (SHA-256 do token apimentado; o Argon2 continua sendo o
    segredo) e só a candidata é verificada; sessões antigas (lookup NULL)
    seguem pelo caminho lento até expirar. De quebra, `toCompra` ganhou um
    contexto em lote para as listas. Resultado: `/auth/grupos` 1,5 s → 0,27 s;
    `compras/minhas` 5,4 s → 0,7–1,0 s (490 KB, 71 pedidos).
11. ~~Card sem rótulo do perfil~~ **Corrigido**: linha fiscal = "MEI ·
    CNPJ … · cidade" / "produtor rural (IE) · CPF ***… · cidade" / "sem nota
    fiscal · …" / "emite nota fiscal · …".
12. ~~"Compras do grupo" sob a lente sem porta visível~~ **Corrigido**: aba
    "Compras do grupo" (ícone de loja) na barra do lado Venda, só sob a lente.
13. ~~Corrida ao abrir "Compras do grupo"~~ **Corrigido**: só a última chamada
    a `/auth/compras/minhas` escreve na lista.
14. ~~Reiniciar a API desloga o navegador~~ **Corrigido**: era o front — na
    falha de rede do `/auth/me` ele mantinha o token mas zerava o usuário, o
    guard mandava para `/login` e nunca rechecava. Agora tenta em 0/0,4/2/5 s
    e, se ainda sem resposta, a próxima navegação recheca.
15. ~~Form fiscal mostra "Nenhum" enquanto carrega~~ **Corrigido**: spinner
    até o cadastro salvo chegar.
16. ~~Rota inexistente em branco~~ **Corrigido**: página "Página não
    encontrada" (catch-all do router).
17. ~~Aba do Mercado persiste entre logins~~ **Corrigido**: logout limpa o
    `sessionStorage` (estado de telas da pessoa que saiu).
18. ~~"pediu acesso a compras"~~ **Corrigido**: o pedido de acesso usa o nome
    humano ("Compras do grupo", "Mercado do grupo", …); as etiquetas de
    permissão continuam "funcionalidade / acesso".
19. Otávio (Tamarana) só atende o próprio município — para o smoke no
    celular, defina a cidade como **Tamarana/PR** antes de procurar a Geleia.
