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
- **CPF de quem vende (D106, 2026-11-27)**: com pedido de venda em análise ou
  aprovado (da pessoa, ou de um grupo que ela pediu), o CPF não muda nem sai
  direto: `PUT /auth/profile/recebimento` responde 409 `CPF_TRAVADO`. A pessoa
  pede a correção (`/auth/profile/cpf-correcao`) e a moderação aprova ou
  recusa (`/auth/moderacao/cpf-correcoes`). Pedido recusado ou revogado solta
  a trava (`services/user/cpfCorrecaoService.ts`).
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

## 2. Comissão da plataforma — não existe (D40); mensalidade de quem vende (D93)

A feirinha **não retém comissão por venda**. Desde D93 (2026-11-18) quem vende
paga uma **mensalidade** fixa, por fora do pedido: Pix para o grupo da
plataforma com comprovante, conferido pela operadora (`MensalidadeService`).
Dono de venda com a mensalidade suspensa sai da vitrine e não recebe pedido
novo; pedido já feito não é tocado. No split
de cada compra a parte da plataforma é 0; só o quinhão do grupo (definido
pelos gestores do grupo) e o frete são separados — não existe "parte da
plataforma" no split, nem variável para ligar uma. A tela `/financeiro` do
admin, a tabela `plataforma_comissao`, a coluna `pagamento_pix.platform_amount`,
a env `MARKETPLACE_COMMISSION_PCT`, as rotas GET/PUT `/auth/financeiro/comissao`
e o grant `financeiro / gerenciar` de plataforma foram removidos (D78, D86). `financeiro` continua existindo só como
funcionalidade **de grupo** (caixa, Pix e repasses do grupo).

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
- **Correios/despacho** exige o cadastro fiscal respondido
  (`FiscalService.exigirPerfilParaCorreios`); desde a D112 (2026-11-29) quem
  vende só com CPF também liga, com aviso na tela (declaração de conteúdo por
  conta dela). A baixa ("postado") só fecha com
  código de rastreio + valor pago no balcão + recibo anexado. Detalhes em
  `docs/FRETE_E_POSTAGEM.md`.
- **Cotação Correios**: com `CORREIOS_USUARIO`/`CORREIOS_CODIGO_ACESSO`/
  `CORREIOS_CONTRATO` cota PAC real (a API atual dos Correios exige contrato);
  sem credenciais o app usa uma estimativa por faixa de CEP × peso, exibida
  como "estimado".
- **Melhor Envio (D111, 2026-11-29, opcional)**: com as variáveis
  `MELHOR_ENVIO_*` no servidor, o vendedor/grupo pode conectar a própria
  conta. O despacho passa a ser cotado lá (preço da conta dele, com
  transportadora e coleta) e a etiqueta é comprada pelo pedido, com o saldo
  dele; a baixa deixa de pedir rastreio, valor e recibo. O método continua
  `correios`. Ver `docs/FRETE_E_POSTAGEM.md` §7.
- **Delivery por km e motoboy (D114, 2026-11-30, opcional)**: com serviço
  de mapas no servidor (`GOOGLE_MAPS_API_KEY` ou `LOCATIONIQ_API_KEY`), o
  vendedor/grupo pode somar à taxa do Delivery um valor por km de rota
  (`entrega_local_km_valor`). O checkout mede o caminho e grava os km no
  pedido; mapa fora do ar cobra só a taxa. Num pedido de Delivery pago,
  quem pode dar a baixa "chama o motoboy": o site devolve um link assinado
  e a pessoa o envia ao grupo de motoboys pelo WhatsApp dela. O primeiro
  que aceitar pelo link (página pública `/corrida/…`) vê os endereços. O
  motoboy é pago por fora, por quem vende; a baixa continua manual. Ver
  `docs/FRETE_E_POSTAGEM.md` §8.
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
comprovante — com ele o repasse conta como pago (D90, 2026-11-10), sem
confirmação do favorecido, que só age para contestar (comprovante inválido /
não recebi); "Repasses por pessoa" separa pago de sem comprovante, e quinhão liberado há mais de 30 dias sem repasse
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

## 6. Como o comprador paga — chave Pix + comprovante (D40/D61; D74)

A plataforma não recebe o dinheiro de ninguém (D61) e não há confirmação
automática do pedido: o comprador paga o **BR Code estático na chave de quem
vende** (ou do grupo), anexa o comprovante (ou manda no WhatsApp), e quem
vende confere o extrato e dá a baixa — `docs/PAGAMENTO_MANUAL.md`.

Duas automações existiram e saíram em 2026-10-26:

- ~~Pix pelo Open Finance (2026-10-13, D64)~~ — "Pagar pelo meu banco": um
  iniciador de pagamento (nunca contratado; só o banco de mentira em dev)
  disparava o Pix do comprador e avisava o resultado. Removido em **D74**
  ("deixe como era antigamente"): saíram rotas, tabela `pagamento_iniciacao`,
  envs `PAGAMENTO_OPEN_FINANCE_*`/`OPEN_FINANCE_*` e o bloco no checkout.
- ~~Conta bancária com API de quem vende (2026-10-21, D68)~~ — a cobrança do
  pedido nascia no banco da favorecida e o banco confirmava sozinho. Removida
  em **D73**: a credencial se cria no computador e a plataforma ficava
  guardando um token que move dinheiro de cada vendedora.

Só a **mensalidade** segue por API, na conta da plataforma
(`docs/CONFIRMACAO_AUTOMATICA_PIX.md`):

- `PIX_BANCO_ATIVO=true` liga a conta da PLATAFORMA com API (exige
  `COFRE_CHAVE` para cifrar as credenciais e `API_BASE_URL` https para o
  webhook). Fora de produção existe o "Banco de Mentira" (perfil em
  `perfisBanco.ts`): a cobrança da mensalidade nasce nele, o QR abre
  `/pix-simulador/pagar/:txid` e "pagar" ali dispara o mesmo
  webhook/reconsulta de um provedor de verdade.
- A chave Pix salva vai crua para o BR Code: telefone é gravado como
  `+55DDDNÚMERO`, CPF/CNPJ só dígitos, e-mail minúsculo (`utils/chavePix.ts`,
  2026-10-26 — antes um telefone sem +55 fazia o banco do comprador responder
  "chave não encontrada").

## Produção vinculada precisa de foto (acrescentado 2026-11-29)

A produção vinculada a um anúncio vira um slide no card da vitrine ("Clique
para ver a produção"), com a foto dela. Por isso:

- Só se vincula produção que tenha ao menos uma foto (vídeo do YouTube
  conta: tem miniatura). A trava é do servidor
  (`ProdutoVendaService.linkProvenance`) e vale para cada vínculo **novo**;
  as que o anúncio já tinha não travam a edição.
- Remover a última foto de uma produção desfaz o vínculo com todos os
  anúncios (`ProdutoVendaService.desvincularProducaoSemFoto`), grava
  `producao_desvinculada` no histórico de cada um e devolve os anúncios em
  `anuncios_desvinculados` (`DELETE /auth/atividades/:id/imagens/:imagemId`
  passou a responder 200 com esse corpo). A tela avisa com um modal. O
  anúncio de grupo não volta à fila de aprovação por isso.
- "+ produção" pelo card do anúncio (`produto_venda_id`) exige foto; sem
  foto, nada é criado. O mesmo caminho usado por Finanças (produção nova
  digitada num ganho do card do anúncio) é recusado pela mesma regra.
- "Criar a produção de uma etiqueta" cria o card, mas só vincula o registro
  mais recente **com foto**; sem nenhum, responde `vinculada: false` e não
  cria mais o registro em branco.
- O card da vitrine ignora produção sem foto (cobre vínculos antigos).
