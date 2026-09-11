# Rodando o marketplace com Pix Efí em sandbox

> Revisado em 2026-09-11: acrescentado o modo Pix MANUAL (o modo real do piloto) à tabela de modos; frete ganhou a retirada no local, a área de cidades declaradas e as exigências da baixa nos Correios; onboarding ganhou cadastro fiscal e assinatura; repasses grupo→produtor agora são lotes com comprovante (`grupo_repasse_lote`).

O MVP de pagamentos funciona em três modos, do mais simples ao mais completo:

| Modo | O que acontece | Precisa de |
|---|---|---|
| **Simulado** (`EFI_FAKE=true`) | Cobrança Pix **falsa** (QR sintético) + botão "Simular pagamento" que confirma pelo mesmo caminho do webhook | nada |
| **Sem Efí** (default) | Anúncios, carrinho e fila de aprovação funcionam; o checkout devolve `503 EFI_NOT_CONFIGURED` | nada |
| **Sandbox Efí** | Cobrança Pix real de homologação (QR code + copia-e-cola + webhook), sem dinheiro de verdade | conta Efí gratuita |
| **Sandbox + split nativo** | A cobrança já nasce dividida entre plataforma/grupo/produtor dentro da Efí | contas Efí para os favorecidos |
| **Manual** (`PAGAMENTO_MANUAL=true`) — **o modo do piloto e a arquitetura permanente (D40)** | BR Code Pix estático direto para a chave do vendedor/grupo; comprador anexa comprovante; vendedor confirma ou recusa ("não confere"); a plataforma nunca toca no dinheiro — ver `docs/PAGAMENTO_MANUAL.md` | chave Pix do vendedor/grupo |

Em qualquer modo, a **divisão é sempre calculada e congelada** em
`pagamento_pix.splits` no momento da compra (`split_mode = 'ledger'` quando o
repasse é manual, `'psp'` quando o split nativo foi vinculado à cobrança,
`'manual'` no modo Pix manual).

## 0. Pagamento simulado (sem conta na Efí)

Para clicar o fluxo de compra inteiro em dev, sem credencial nenhuma:

```env
EFI_FAKE=true
```

O que muda:

- `createCharge` devolve um **copia-e-cola sintético** (`00020126FAKE-SANDBOX-…`)
  — nenhum banco reconhece, é só para a tela;
- o modal do Pix ganha o botão **"✅ Simular pagamento"**;
- esse botão chama `POST /auth/pagamento/:txid/simular`, que executa o **mesmo**
  `markPaidByTxid` do webhook real: pedido vai a `pago`, as unidades viram
  `vendido`, o vendedor recebe notificação e a divisão fica congelada;
- só o **comprador do pedido** pode simular o próprio pagamento;
- `NODE_ENV=production` **ignora** o flag — o modo simulado não existe em produção.

O split nativo da Efí fica desligado no modo simulado (não há contas reais para
dividir); a divisão continua registrada no ledger, como no fallback normal.

## 1. Criar a aplicação de homologação na Efí

1. Conta gratuita em <https://sejaefi.com.br> → painel <https://app.sejaefi.com.br>.
2. **API** → **Criar aplicação** → habilite a **API Pix** em **Homologação**
   (se for usar split nativo, habilite também os escopos de **Split de pagamento**).
3. Anote `Client_Id` e `Client_Secret` de **homologação**.
4. **Certificados** → gere e baixe o certificado de homologação (`.p12`).
5. Cadastre uma **chave Pix** de teste na conta.

## 2. Configurar o ambiente

No `.env.docker` (modelo em `exemplo.env.docker`):

```env
EFI_CLIENT_ID=Client_Id_...
EFI_CLIENT_SECRET=Client_Secret_...
EFI_CERT_PATH=/app/certs/efi-homolog.p12
EFI_PIX_KEY=sua_chave_pix_de_teste
EFI_SANDBOX=true            # aponta para pix-h.api.efipay.com.br
MARKETPLACE_COMMISSION_PCT=0
MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=true
MARKETPLACE_EXIGIR_PIX_VENDEDOR=true
```

Monte o certificado no container do `api` (docker-compose):

```yaml
    volumes:
      - ./certs/efi-homolog.p12:/app/certs/efi-homolog.p12:ro
```

Suba tudo e o checkout já cria cobranças de homologação — o QR code aparece no
pedido, e no painel Efí de homologação você pode simular o pagamento.

## 3. Webhook de confirmação

O endpoint público é `POST /webhooks/efi/pix` (sem auth de sessão; a segurança
real é o read-back por txid + o secret opcional).

Em dev, exponha a API com um túnel e registre o webhook na Efí:

```bash
ngrok http 3000
# registre via node/ts:
#   EfiPixService.registerWebhook('https://<seu-tunel>/webhooks/efi/pix?secret=<EFI_WEBHOOK_SECRET>')
```

Com `EFI_WEBHOOK_SECRET` definido, só chamadas com o secret passam;
`EFI_WEBHOOK_SKIP_MTLS=true` permite registrar URL atrás de proxy TLS.
Sem webhook, o pedido fica `pending` até o webhook chegar — para teste manual
dá para simular o POST com o body `{"pix":[{"txid":"..."}]}` (a API confirma
com read-back na Efí antes de marcar pago).

## 4. Split nativo (opcional)

O split de pagamento da Efí **só divide entre contas Efí** (máx. 20
favorecidos, nunca a própria conta — a parte da plataforma é a `minhaParte`
implícita). Para experimentar em sandbox:

1. `EFI_SPLIT_ENABLED=true`.
2. O **produtor** preenche `efi_conta` (nº da conta Efí) + CPF válido no
   perfil (tela "Quero vender" → Dados de recebimento).
3. O **grupo** (se a comissão do grupo > 0) preenche `efi_conta` + CNPJ no
   perfil do grupo.

Quando algum favorecido não tem conta Efí, o sistema **não bloqueia a venda**:
cai para o split ledger e registra os valores para repasse manual.

## 5. Onboarding de vendedor (tiers)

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

## 6. Comissão da plataforma — não existe (D40)

A feirinha **não retém comissão por venda**: a receita é a mensalidade de quem
vende, registrada na tela **/financeiro** (grant `financeiro/gerenciar`), card
"Assinaturas". No split de cada compra a parte da plataforma é 0; só o
quinhão do grupo (definido pelos gestores do grupo) e o frete são separados.
A env `MARKETPLACE_COMMISSION_PCT` sobrevive apenas como botão de dev/teste
para exercitar a matemática do split — em produção fica ausente/0. A tabela
`plataforma_comissao` ficou como histórico; as rotas GET/PUT
`/auth/financeiro/comissao` foram removidas.

## 7. Frete (entrega × retirada × Correios)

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

## 8. Liberação e repasses (CDC art. 49)

O dinheiro do vendedor/grupo NÃO é repassado na venda — fica retido até a
janela de arrependimento vencer:

- **entrega confirmada** estampa `compra.liberacao_prevista`:
  pedido só de perecíveis → libera imediato (o art. 49 não alcança
  perecíveis); qualquer item não perecível → entrega + 7 dias corridos;
- **reembolso dentro da janela** sai da fila sozinho — o dinheiro nunca saiu
  da conta da plataforma;
- o painel **/financeiro → Repasses** mostra a fila (liberados × aguardando),
  com chave Pix e valor de cada favorecido, e o histórico executado
  (tabela `repasse`, append-only).

Execução: **"Marcar pago manualmente"** (você fez o Pix por fora) sempre
existe; **"Pagar via Pix"** dispara o Envio Pix da Efí quando
`EFI_ENVIO_ENABLED=true` (exige o escopo `pix.send` na aplicação e saldo na
conta) — e no modo `EFI_FAKE` o botão funciona simulado.

No modo **manual** (o do piloto) o `/financeiro` da plataforma não repassa
nada: o dinheiro já caiu na conta do vendedor ou do grupo. O que existe é o
repasse **grupo → produtor/entregador**: a gestora paga em lote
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

## 9. Split do grupo

No perfil do grupo (**Atualizar grupo → Split de pagamento**) quem gerencia
define o percentual que fica com o grupo em vendas com a marca do grupo; o
restante vai ao produtor que anunciou. API: `GET/PUT
/auth/grupos/:grupoId/comissao` (`grupo_commission`, histórico append-only —
mudar o percentual nunca reescreve vendas passadas).
