# Pagamento manual (o único modo)

> Revisado em 2026-10-12: a integração com a Efí (PSP) foi removida do código — o Pix manual deixou de ser um modo atrás de `PAGAMENTO_MANUAL` e passou a ser **o único** (D61). Antes, 2026-09-11: o modo manual deixou de ser ponte pré-CNPJ e virou a arquitetura permanente (D40); a comissão da plataforma não existe mais por decisão (a env é só de dev); a baixa ganhou a recusa "não confere" com cancelamento automático em 48h; venda do grupo não exige Pix do produtor; o rateio interno do grupo agora é feito no sistema (quinhão por pessoa + repasses em lote).

O marketplace roda **sem PSP**: nenhum contrato com provedor de pagamento,
nenhum dinheiro passando pela plataforma. Nasceu para o piloto com vendedores
reais antes da formalização e virou a **arquitetura permanente** (D40,
`MONETIZACAO.md`): a receita é a assinatura de quem vende, não comissão. A
plataforma **não é intermediadora financeira**; a única confirmação de Pix
recebido por ela é a da mensalidade (comprovante conferido à mão por quem
opera as mensalidades).

Visão geral dos dois jeitos de pagar e de cada variável de ambiente:
[`COMO_FUNCIONA_O_PAGAMENTO.md`](COMO_FUNCIONA_O_PAGAMENTO.md).

## Como funciona

1. **Checkout** — o sistema gera um **BR Code Pix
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
   (comprovante que veio só pelo WhatsApp). **Para quem vende, a venda só
   existe a partir do comprovante (2026-10-26):** a reserva aberta nunca
   aparece em Vendas feitas — era confuso ver "aguardando comprovante" de um
   pedido que o comprador podia simplesmente tirar do carrinho. Tirar a linha
   do carrinho (ou esvaziá-lo) antes do comprovante cancela a reserva e
   devolve o estoque na hora (`cancelarReservasAbertasDoCarrinho`). O pedido
   pago pelo WhatsApp, sem comprovante no app, o vendedor ainda alcança pelo
   link do pedido e dá a baixa pelo extrato.
4. **Baixa** — em **Vendas feitas**, pedidos "aguardando pagamento" mostram o
   botão **Confirmar pagamento recebido**. O vendedor confere comprovante ×
   extrato e confirma (com modal de confirmação). A baixa muda o status para
   `pago`, marca o estoque `vendido`, avisa o comprador e registra o **ator**
   na auditoria (`pagar` por fulano).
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
   comprovante. A quarentena
   de compra automática saiu na D178 (2026-12-27).
   Na recusa, o vendedor pode **denunciar**
   (a denúncia leva o pedido; a moderação abre os comprovantes, com registro) e
   **bloquear o comprador** (cancela só os pedidos pendentes do par, devolve o
   estoque, esconde os anúncios e barra carrinho/checkout; reversível em
   Perfil/Grupo → Compradores bloqueados).

## Segurança do fluxo

- Só um **seller party** confirma (o produtor da venda; num grupo, produtores
  de itens do pedido ou quem tem `produtos / gerenciar`). Comprador e
  terceiros tomam 403 — não existe "confirmar de graça": quem confirma é quem
  veria o dinheiro na própria conta.
- Não há "pagar de graça" nem simulação: a única porta para `pago` é a baixa
  de quem vê o dinheiro na própria conta.

## Configuração

Não há variável para ligar ou desligar: o Pix manual é o modo de todo mundo.
(As `PIX_BANCO_<n>_*` ligam a conferência pelo banco, uma conta por grupo ou pessoa, D123/D124.)
A plataforma NÃO retém comissão das vendas (D40); a mensalidade de quem vende
(D93) é paga à parte, por Pix com comprovante, e não entra no pedido. Não há
variável para comissão — o split de cada compra só separa grupo, frete e produtores.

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
  aviso do banco. (O aviso do banco, D164, só existe na exceção abaixo.)
- **Exceção única, ligada por quem instala (D123/D124, 2026-12-09):** um
  grupo, ou uma pessoa que vende em nome próprio, pode ter os pedidos
  conferidos pelo próprio banco, com a cobrança criada na conta dele. Quantas
  contas quem instala quiser, uma por dono. Não há tela: é um bloco de
  variáveis de ambiente no servidor (a credencial nunca vai para o banco de
  dados), e ela só pode criar e ler cobranças. O comprovante e a baixa manual continuam
  valendo nesses pedidos, como reserva. Ver `COMO_LIGAR_O_PIX_PELO_BANCO.md`.
- Quem vende não liga isso sozinha, pelo site: de 2026-10-21 a 2026-10-26
  (D68 → D73) existiu a conta com API Pix cadastrada pela própria vendedora;
  saiu porque exigia credencial criada no computador e deixava a plataforma
  guardando, no banco de dados, um token que move dinheiro. O que voltou
  (D124) é diferente nos dois pontos: quem configura é quem instala, e a
  credencial fica fora do banco de dados e não move dinheiro. A mensalidade
  não usa API: é Pix com comprovante, conferido à mão.
- Reembolso é transferência manual do vendedor, com o comprovante anexado ao
  pedido.
