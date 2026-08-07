# Pagamento manual (piloto sem CNPJ)

`PAGAMENTO_MANUAL=true` liga o marketplace **sem PSP**: nenhum contrato Efí,
nenhum CNPJ, nenhum dinheiro passando pela plataforma. É o modo pensado para o
piloto com vendedores reais antes da formalização.

## Como funciona

1. **Checkout** — em vez de uma cobrança Efí, o sistema gera um **BR Code Pix
   estático** (QR + copia e cola, padrão Bacen) apontando direto para a chave
   Pix de quem vende: a do **grupo** numa venda grupo-branded, senão a do
   **produtor**. A chave também aparece em texto no modal, com botão de copiar.
2. **Pagamento** — o comprador paga pelo app do banco dele. O valor cai
   direto na conta do vendedor; a plataforma nunca toca no dinheiro.
3. **Comprovante** — o comprador anexa o comprovante (imagem ou PDF) ao
   próprio pedido, direto no app — inclusive pela share sheet do Android, a
   partir do app do banco. O arquivo é PRIVADO: sem URL pública, servido só
   por proxy autenticado a comprador/vendedor (ver
   `COMPROVANTES_PRIVADOS.md`). O WhatsApp segue como canal paralelo: com um
   número **público** cadastrado, o botão abre a conversa com o texto pronto.
4. **Baixa** — em **Vendas feitas**, pedidos "aguardando pagamento" mostram o
   botão **Confirmar pagamento recebido**. O vendedor confere comprovante ×
   extrato e confirma (com modal de confirmação). A baixa percorre o MESMO
   caminho do webhook Efí — status `pago`, estoque `vendido`, comprador
   notificado — mas registra o **ator** na auditoria (`pagar` por fulano).
   O vendedor é avisado no celular quando o comprovante chega (e lembrado de
   manhã se a baixa ficar pendente) — ver `AVISOS_PUSH.md`.

## Segurança do fluxo

- Só um **seller party** confirma (o produtor da venda; num grupo, produtores
  de itens do pedido ou quem tem `produtos / gerenciar`). Comprador e
  terceiros tomam 403 — não existe "confirmar de graça": quem confirma é quem
  veria o dinheiro na própria conta.
- Fora do modo manual o endpoint de baixa responde 403 sempre.
- Diferente do `EFI_FAKE` (sandbox de dev, bloqueado em produção), este modo
  pode rodar em produção — é um fluxo real, só que humano.

## Ligando (piloto)

```bash
# API/.env.docker (ou o env do deploy)
PAGAMENTO_MANUAL=true     # e REMOVA/comente o EFI_FAKE
MARKETPLACE_COMMISSION_PCT=0   # "de graça": sem comissão da plataforma
```

Depois `docker restart api` (dev) ou redeploy.

Requisitos do vendedor: **chave Pix** cadastrada no perfil (o checkout já
exige) e, idealmente, um **WhatsApp público** para receber comprovantes. Numa
venda grupo-branded a chave exigida é a do **grupo** — mesmo com comissão e
frete zerados (é para ela que o comprador transfere).

## Limitações conscientes

- Sem split: a divisão produtor × grupo × plataforma continua **congelada** em
  `pagamento_pix.splits` (split_mode `manual`), mas é informativa — o rateio
  interno de uma venda de grupo é combinado fora do sistema.
- Cobrança expira em 24h (não 1h): a confirmação depende de gente, não de
  webhook.
- Reembolso continua sendo transferência manual do vendedor (como no modo
  ledger).
