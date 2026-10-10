# Pagamento manual (piloto sem CNPJ)

> Revisado em 2026-09-11: o modo manual deixou de ser ponte pré-CNPJ e virou a arquitetura permanente (D40); a comissão da plataforma não existe mais por decisão (a env é só de dev); a baixa ganhou a recusa "não confere" com cancelamento automático em 48h; venda do grupo não exige Pix do produtor; o rateio interno do grupo agora é feito no sistema (quinhão por pessoa + repasses em lote).

`PAGAMENTO_MANUAL=true` liga o marketplace **sem PSP**: nenhum contrato Efí,
nenhum CNPJ, nenhum dinheiro passando pela plataforma. Nasceu para o piloto
com vendedores reais antes da formalização e virou a **arquitetura permanente**
(D40, `MONETIZACAO.md`): a receita é a assinatura de quem vende, não comissão;
o split Efí fica como opção atrás de env, não como dependência.

## Como funciona

1. **Checkout** — em vez de uma cobrança Efí, o sistema gera um **BR Code Pix
   estático** (QR + copia e cola, padrão Bacen) apontando direto para a chave
   Pix de quem vende: a do **grupo** numa venda grupo-branded, senão a do
   **produtor**. A chave também aparece em texto no modal, com botão de copiar.
   **O pedido ainda é carrinho (D55):** as linhas ficam no carrinho e o
   pedido não aparece em Compras feitas enquanto não houver comprovante.
   Fechar o modal e tocar de novo em "Finalizar com PIX" devolve o MESMO Pix
   (mesma reserva); se as linhas mudaram (quantidade, item a mais/a menos,
   endereço ou frete), a reserva antiga é cancelada sem aviso e nasce outra.
   O estoque fica reservado desde o primeiro Pix — e o "disponível" que o
   próprio comprador vê no carrinho inclui o que está reservado para ele.
2. **Pagamento** — o comprador paga pelo app do banco dele. O valor cai
   direto na conta do vendedor; a plataforma nunca toca no dinheiro.
3. **Comprovante** — o comprador anexa o comprovante (imagem ou PDF) ao
   próprio pedido, direto no app — inclusive pela share sheet do Android, a
   partir do app do banco. O arquivo é PRIVADO: sem URL pública, servido só
   por proxy autenticado a comprador/vendedor (ver
   `COMPROVANTES_PRIVADOS.md`). O WhatsApp segue como canal paralelo: com um
   número **público** cadastrado, o botão abre a conversa com o texto pronto.
   Com o comprovante anexado as linhas saem do carrinho e o pedido passa a
   aparecer em Compras feitas; a baixa do vendedor também tira do carrinho
   (comprovante que veio só pelo WhatsApp). Para o vendedor nada muda: em
   Vendas feitas o pedido aparece desde o primeiro Pix, "aguardando
   pagamento", e ele pode dar a baixa pelo extrato.
4. **Baixa** — em **Vendas feitas**, pedidos "aguardando pagamento" mostram o
   botão **Confirmar pagamento recebido**. O vendedor confere comprovante ×
   extrato e confirma (com modal de confirmação). A baixa percorre o MESMO
   caminho do webhook Efí — status `pago`, estoque `vendido`, comprador
   notificado — mas registra o **ator** na auditoria (`pagar` por fulano).
   O vendedor é avisado no celular quando o comprovante chega (e lembrado de
   manhã se a baixa ficar pendente) — ver `AVISOS_PUSH.md`.
5. **Recusa** — se o comprovante não bate com o extrato, o vendedor marca
   **"Não confere"** com motivo (valor diferente, favorecido errado, não está
   no extrato, ilegível, outro); o pedido segue `pending`, o comprador é
   avisado e reenvia (histórico append-only em `pagamento_pix_comprovante`).
   Sem comprovante novo em 48h (`MARKETPLACE_COMPROVANTE_RECUSADO_HORAS`) o
   pedido é cancelado pelo sistema e o estoque volta. A baixa feita por engano
   se desfaz (`reverter`). Detalhes em `COMPROVANTE_PIX_RECUSA.md`.
6. **Freios contra comprovante falso (D56)** — o reenvio não zera mais o
   relógio para sempre: a **terceira recusa** no mesmo pedido cancela e libera
   o estoque (`MARKETPLACE_MAX_RECUSAS_COMPROVANTE`, 3). O teto de pedidos
   pendentes (`MARKETPLACE_MAX_PEDIDOS_PENDENTES`, 10) conta também os COM
   comprovante. Recusa por **2+ vendedores distintos em 30 dias**
   (`MARKETPLACE_QUARENTENA_VENDEDORES_DISTINTOS`, `_JANELA_DIAS`) põe a conta
   em **quarentena de compra**: não fecha pedido novo, pedidos presos cancelados,
   alerta no painel de segurança; a moderação libera ou suspende (e a suspensão
   agora cancela os pedidos pendentes). Na recusa, o vendedor pode **denunciar**
   (a denúncia leva o pedido; a moderação abre os comprovantes, com registro) e
   **bloquear o comprador** (cancela só os pedidos pendentes do par, devolve o
   estoque, esconde os anúncios e barra carrinho/checkout; reversível em
   Perfil/Grupo → Compradores bloqueados).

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
# MARKETPLACE_COMMISSION_PCT: deixe ausente/0 — a plataforma NÃO retém comissão
# por decisão (D40); a env só existe para exercitar a matemática do split em dev.
```

Depois `docker restart api` (dev) ou redeploy.

Requisitos do vendedor: **chave Pix** cadastrada no perfil (o checkout já
exige na venda pessoal) e, idealmente, um **WhatsApp público** para receber
comprovantes. Numa venda grupo-branded a chave exigida é a do **grupo** — mesmo
com comissão e frete zerados (é para ela que o comprador transfere); a chave do
produtor **não** bloqueia a venda do grupo (o repasse a ele é interno, D42).

## Limitações conscientes

- Sem split: a divisão produtor × grupo continua **congelada** em
  `pagamento_pix.splits` (split_mode `manual`); a parte da plataforma é 0. O
  rateio interno de uma venda de grupo é feito **no sistema**: o quinhão vai
  para a pessoa responsável pelo anúncio (`responsavel_pessoa_id`, com ou sem
  conta), a gestora paga em lote pela tela Repasses do grupo
  (`grupo_repasse_lote`, com comprovante e confirmação do favorecido), e
  quinhão liberado há mais de 30 dias sem repasse trava anúncio novo do grupo.
- Cobrança expira em 24h (não 1h): a confirmação depende de gente, não de
  webhook.
- Reembolso continua sendo transferência manual do vendedor (como no modo
  ledger).
