# Regras do marketplace (onboarding, frete, CDC, split do grupo)

> Era `EFI_SANDBOX.md`. Revisado em 2026-10-12: a integração com a Efí (Pix
> dinâmico, split nativo, webhook, envio de Pix, sandbox simulado) foi
> removida do código. O marketplace tem **um** modo de pagamento: Pix manual
> direto para a chave do vendedor ou do grupo, comprovante anexado pelo
> comprador, baixa pelo vendedor — ver `docs/PAGAMENTO_MANUAL.md`. A
> plataforma não é intermediadora financeira; a única confirmação de Pix
> recebido pela plataforma é a da mensalidade de quem vende
> (`docs/MONETIZACAO.md`). O que segue são as regras que não dependem do
> provedor: onboarding do vendedor, comissão (inexistente), frete, janela do
> CDC e split do grupo.

A **divisão é sempre calculada e congelada** em `pagamento_pix.splits` no
momento da compra (`split_mode = 'manual'`): informativa, para o card do
pedido e para o rateio interno do grupo — nunca executada pela plataforma.

## 1. Onboarding de vendedor (tiers)

- **Tier 0 — anunciar**: CPF válido + termos assinados + **aprovação manual**
  (fila `usuario_vendedor_autorizacao`; moderador com grant
  `moderacao/gerenciar` aprova na aba **Vendedores** de `/moderacao`).
  Após decidir, o moderador pode **apagar os documentos** (LGPD) — o veredito
  fica.
- **Tier 1 — receber**: chave Pix no perfil; sem ela o comprador não fecha
  pedido (`MARKETPLACE_EXIGIR_PIX_VENDEDOR`). Numa venda **do grupo** a chave
  exigida é a do grupo — a do produtor não bloqueia (o repasse a ele é interno).
- **Gates que vieram depois** (na criação do anúncio, nesta ordem):
  **cadastro fiscal** respondido (`FiscalService.exigirCadastro`,
  `FISCAL_EXIGIR_CADASTRO`/`FISCAL_GRACE_ATE`, ver `docs/NOTA_FISCAL.md`),
  **assinatura** ativa/cortesia (`AssinaturaService.exigirAtiva`, só com
  `COBRANCA_ATIVA=true`, ver `docs/MONETIZACAO.md`) e, para grupo, **sem
  repasse atrasado** (`GrupoRepasseService.exigirSemAtraso`, > 30 dias).
  Anúncio de grupo ainda passa pela fila de aprovação do próprio grupo
  (`aprovado_em`) antes de ir à prateleira.
- **Tier 2 — categorias restritas**: fila específica de sementes crioulas
  (inalterada).

Checklist do usuário: `GET /auth/vendedor/tier` (a tela "Quero vender" no
Mercado consome isso).

## 2. Comissão da plataforma — não existe (D40)

A feirinha **não retém comissão por venda**: a receita é a mensalidade de quem
vende. Desde 2026-10-22 ela é paga por **cobrança Pix dinâmica criada no banco
da plataforma e confirmada pelo banco** (`assinatura_cobranca`; a conta da
plataforma é ligada em **/financeiro**, grant `financeiro/gerenciar`) — o mesmo
mecanismo da confirmação automática dos pedidos. O card "Assinaturas" de
/financeiro registra só cortesias e acertos à mão. No split de cada compra a parte da plataforma é 0; só o
quinhão do grupo (definido pelos gestores do grupo) e o frete são separados.
A env `MARKETPLACE_COMMISSION_PCT` sobrevive apenas como botão de dev/teste
para exercitar a matemática do split — em produção fica ausente/0. A tabela
`plataforma_comissao` ficou como histórico; as rotas GET/PUT
`/auth/financeiro/comissao` foram removidas.

## 3. Frete (entrega × retirada × Correios)

- Cada **vendedor/grupo** configura no perfil: taxa fixa de **entrega**
  (`entrega_local_valor`; null = não oferece; 0 = grátis; na UI o método
  `local` aparece como "Entrega"/"Entrega na cidade"), opt-in de **retirada no
  local** (`retirada_local`, frete 0) e opt-in de **Correios** (`envio_correios`).
- Cada **produto** marca `enviavel_correios` (default FALSE) e, separadamente,
  `perecivel` (default TRUE — decide a janela do CDC) + peso/dimensões para a cotação.
- **Entrega e retirada** só aparecem quando o comprador está no município do
  vendedor (ibge_code do endereço; fallback localidade+UF) **ou** numa das
  cidades que ele declarou atender (`entrega_local_cidade`).
- **Correios** exige que o vendedor emita nota (perfil fiscal ≠ informal —
  `FiscalService.exigirPerfilParaCorreios`) e a baixa ("postado") só fecha com
  código de rastreio + valor pago no balcão + recibo anexado. Detalhes em
  `docs/FRETE_E_POSTAGEM.md`.
- **Cotação Correios**: com `CORREIOS_USUARIO`/`CORREIOS_CODIGO_ACESSO`/
  `CORREIOS_CONTRATO` cota PAC real (a API atual dos Correios exige contrato);
  sem credenciais o app usa uma estimativa por faixa de CEP × peso, exibida
  como "estimado".
- No checkout, `POST /auth/compras/frete` avalia o carrinho; itens perecíveis
  sem entrega local viram `itens_sem_entrega` → o front avisa num modal e os
  remove. A escolha (local × retirada × correios) vai no checkout e o servidor recalcula
  o valor.
- **Destino do frete**: venda com marca de GRUPO → o frete vai para o grupo
  (é ele quem organiza a entrega); venda pessoal → produtor. Nos dois casos o
  frete fica fora da base de comissão.
- **Transparência**: cada compra devolve `divisao` (subtotal, plataforma,
  grupo, frete + método/destino, impostos e produtor), renderizada no modal
  do Pix e no "Compras feitas". `MARKETPLACE_IMPOSTOS_PCT` controla a linha
  de impostos — **estimativa informativa, nada é retido** (default 0 =
  "isento").

**Correios = Brasil inteiro** (2026-10-23): um anúncio marcado como enviável
pelos Correios aparece na vitrine para comprador de qualquer cidade (a área
atendida só recorta entrega local e retirada). Marcar o anúncio como enviável
**liga** o envio pelos Correios do vendedor ou do grupo ("Forma de entrega"),
para que a declaração no anúncio baste; a Forma de entrega continua sendo onde
se desliga.

## 4. Liberação, repasse do grupo e arrependimento (CDC art. 49)

O dinheiro da venda cai direto na conta do vendedor ou do grupo — a
plataforma não repassa nada (não há fila de repasses da plataforma desde
2026-10-12). O que a entrega estampa é o **relógio** que o repasse interno do
grupo e o arrependimento do comprador usam:

- **entrega confirmada** estampa `compra.liberacao_prevista`:
  pedido só de perecíveis → libera imediato (o art. 49 não alcança
  perecíveis); qualquer item não perecível → entrega + 7 dias corridos;
- antes de vencer, o quinhão de uma venda de grupo não entra no lote de
  repasse (`GrupoRepasseService`), e o comprador ainda pode desistir.

O repasse que existe é o **grupo → produtor/entregador**. Entregador = quem
fez o Delivery (recebe o frete) ou quem **postou nos Correios pagando do
próprio bolso** (recebe o reembolso do que pagou no balcão — a baixa da
postagem numa venda de grupo pergunta se foi do bolso ou do caixa do grupo,
`compra.frete_custo_pago_por`). A gestora paga em lote
(`grupo_repasse_lote`, `POST /auth/grupos/:grupoId/repasses`), anexa o
comprovante e o favorecido confirma ou rejeita; "Repasses por pessoa" separa
confirmado de aguardando, e quinhão liberado há mais de 30 dias sem repasse
avisa moderação e gestoras e trava anúncio novo do grupo até pagar.

**Arrependimento do comprador** (mesma janela): em *Compras feitas*, um pedido
entregue com item não perecível mostra **"↩️ Quero devolver"** até o fim dos 7
dias. A solicitação (`entregue → devolucao_solicitada`) trava o workflow do
vendedor e tira o pedido da fila de repasses; o vendedor **aceita** (reembolso
integral — produtos + frete; unidades viram `devolvido`). **Não há recusa** —
o art. 49 é direito potestativo do consumidor; em caso de abuso claro o
vendedor usa **"🚩 Denunciar comprador"** (fila da moderação) mas o reembolso
sai mesmo assim. **Silêncio também não tranca o dinheiro**: sem resposta do
vendedor em N dias (`MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS`, default 3; ≤ 0
desliga), uma varredura horária aceita e reembolsa como SISTEMA (evento com
ator nulo + nota de automático; comprador e vendedor notificados). Auditado em
`compra_status_evento` (`solicitar_devolucao` / `aceitar_devolucao`).

## 5. Split do grupo

No perfil do grupo (**Atualizar grupo → Split de pagamento**) quem gerencia
define o percentual que fica com o grupo em vendas com a marca do grupo; o
restante vai ao produtor que anunciou. API: `GET/PUT
/auth/grupos/:grupoId/comissao` (`grupo_commission`, histórico append-only —
mudar o percentual nunca reescreve vendas passadas).

**Quem é o produtor** (D42, 2026-10-20): a pessoa do grupo apontada em "De
quem é" do anúncio; sem escolha, a dona da produção vinculada; sem produção,
quem publicou. O quinhão e o repasse seguem essa pessoa.

**Trocar a dona depois da venda** não mexe no que já foi vendido: o split
congelado guarda a pessoa, o nome na época, a chave e, desde 2026-10-20, os
anúncios de cada favorecido (`produtores[].post_ids`) — o comprovante do lote
marca "meu" por aí. Só as vendas seguintes seguem a dona nova.

**Anúncio do grupo** (`produto_venda.do_grupo`, 2026-10-20): o seletor "De
quem é" tem a opção "Do grupo" — o anúncio não tem produtor. No split, o
subtotal dele vai inteiro para o grupo (`splits.grupo.proprio` /
`proprios[]`), fora da porcentagem e do rateio; nenhum favorecido, nada entra
em Repasses. A porcentagem do grupo incide só sobre o subtotal dos anúncios
com produtor. Vender um anúncio do grupo exige a chave Pix do grupo.

**Migrar anúncio pessoal para o grupo** (2026-10-23): um anúncio pessoal
pode ser movido para um grupo pela tela de Produção (sozinho, ou todos de uma
vez pelo "Trazer minha produção e meus anúncios para o grupo"). Ele chega
como **anúncio do grupo** (`do_grupo`, sem produtor, sem repasse), volta à
fila de aprovação do grupo e leva junto a produção que aponta como
proveniência. Depois, quem gere os anúncios atribui a um membro pelo "De quem
é" do card (`PUT /auth/produtos/:id/responsavel`), sem voltar à fila — a
partir daí o quinhão e o repasse seguem essa pessoa. Ver
docs/PERMISSOES_DE_GRUPO.md.

**Venda interna da assinatura — afiliação** (D69, 2026-10-23): a Feirinha
vende a própria assinatura pelo seu grupo no app (`GRUPO_PLATAFORMA_ID`).
Cada assinatura PAGA vira uma compra já paga e entregue de um **anúncio
interno** desse grupo (`produto_venda.interno`: fora do Mercado, da vitrine
e da página; não se compra pelo app), com o split normal congelado: a parte
do grupo é a da Feirinha e o resto é o quinhão de quem indicou a conta/grupo
pelo link (`usuario.indicado_por_usuario_id` / `grupo.indicado_por_usuario_id`,
com aceite vigente do contrato em `afiliacao_aceite` e pertencimento ao
grupo). Sem indicação válida, a venda é "do grupo". A compra nasce sem frete e
com liberação imediata (dinheiro da própria empresa); entra em Repasses,
Finanças do grupo, Comissão e em Compras feitas de quem pagou (recibo).
`assinatura.compra_id` liga as duas. Ver `AssinaturaVendaService`.

## 6. Como o comprador paga — Open Finance por padrão, chave Pix como 2ª opção (D64)

A plataforma não recebe o dinheiro de ninguém (D61). O que muda em 2026-10-13
é só **quem confirma**:

1. **Pagar pelo meu banco (padrão).** No checkout, "Pagar pelo meu banco" cria
   uma iniciação de pagamento (`POST /auth/compras/:id/pagamento/open-finance`)
   e leva o comprador à URL do iniciador, onde ele autoriza no app do próprio
   banco. O Pix vai da conta dele direto para a chave de quem vende. De volta
   (`/mercado?compra=<id>&of=retorno`), a tela consulta a situação
   (`GET …/pagamento/open-finance`) até o Pix liquidar. O resultado chega por
   webhook assinado (`POST /webhooks/open-finance`, HMAC-SHA256 do corpo cru em
   `X-Assinatura`), por consulta ao iniciador, ou — em dev — pelo banco de
   mentira (`/open-finance/simulador/:id`). Liquidado = baixa pelo mesmo
   caminho da baixa manual (`markPaidByTxid`), ator sistema, E2E gravado.
2. **Chave Pix + comprovante (segunda opção).** Atrás de "Prefiro pagar com a
   chave Pix": o QR estático, o copia-e-cola e o comprovante, conferido por
   quem vende. Também é o caminho quando o banco recusa ou a pessoa desiste —
   o pedido continua `pending` com a cobrança aberta.
3. **Conta bancária com API de quem vende (2026-10-21, D68).** Se a
   favorecida do pedido (o grupo numa venda do grupo, senão o produtor) ligou
   a própria conta com API Pix (hoje: Efí) e a ativação passou, a cobrança
   nasce **no banco dela** com o mesmo txid (QR dinâmico) e o pagamento é
   confirmado pelo banco — webhook `POST /webhooks/pix/:token`, varredura a
   cada 2 min e consulta sob demanda, todos reconsultando a cobrança no banco
   antes da baixa (`confirmarPagamentoPeloBanco` → o mesmo `markPaidByTxid`).
   Comprovante vira opcional; a baixa manual fica como saída de emergência.
   Banco fora do ar = cai no estático. Ver `docs/CONFIRMACAO_AUTOMATICA_PIX.md`.

Regras:

- Uma iniciação ainda em curso (`criada`/`autorizada`) do mesmo pedido é
  reaproveitada; recusada ou cancelada, uma nova tentativa abre outra linha.
- Iniciação em curso nos últimos 30 min segura a expiração do pedido não pago.
- `PAGAMENTO_OPEN_FINANCE_ATIVO=false` desliga tudo: a tela volta a ser só a
  chave. `OPEN_FINANCE_PROVEDOR=http` exige `OPEN_FINANCE_BASE_URL`, `_TOKEN` e
  `_WEBHOOK_SEGREDO`; o contrato REST genérico e o mapa de status ficam em
  `openFinanceService.ts`, único lugar a adaptar ao iniciador contratado.
- O banco de mentira (`fake`) só existe fora de produção.
- `PIX_BANCO_ATIVO=true` liga a conta bancária com API (exige `COFRE_CHAVE`
  para cifrar as credenciais e `API_BASE_URL` https para o webhook); as
  credenciais são da vendedora/do grupo, nunca da plataforma, e a ativação
  recusa aplicação com permissão de enviar Pix. Fora de produção existe o
  "Banco de Mentira" (segundo perfil em `perfisBanco.ts`): a cobrança nasce
  nele, o QR do pedido abre `/pix-simulador/pagar/:txid` e "pagar" ali dispara
  o mesmo webhook/reconsulta de um banco de verdade.
