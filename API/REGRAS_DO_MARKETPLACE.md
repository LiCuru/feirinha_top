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
vende, registrada na tela **/financeiro** (grant `financeiro/gerenciar`), card
"Assinaturas". No split de cada compra a parte da plataforma é 0; só o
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
