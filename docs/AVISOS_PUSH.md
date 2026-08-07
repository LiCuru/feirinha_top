# Avisos push (web push)

Notificações no celular para o fluxo do Pix manual — construído em
2026-08-05. O caso que motivou tudo: o comprador anexa o comprovante e o
pedido ficava parado até o vendedor, que está na roça, abrir o site. A
latência da baixa é O gargalo do pagamento manual — cada hora parada é o
comprador olhando um pedido pendente e pensando "meu dinheiro sumiu?". Com
push, vira minutos.

## O que chega no bolso (e o que não chega)

O sino do app recebe todas as notificações; o push é uma **whitelist** de
propósito — só o que pede ação com o app fechado:

| Tipo | Quem recebe | Toque abre |
|---|---|---|
| `comprovante_recebido` | vendedor | o pedido em Vendas feitas, lote já expandido (`/mercado?venda=<id>`) |
| `pedido_pago` | comprador | o pedido em Compras feitas (`/mercado?compra=<id>`) |
| `baixa_lembrete` | vendedor | Vendas feitas (`/mercado?aba=vendas`) |

Adicionar um tipo ao push = uma linha no mapa `PUSH_URLS` do
`notificacaoService.ts`. O critério para entrar lá: *a notificação muda o
que a pessoa faz agora?* Engajamento não entra — dia parado soa parado, e é
isso que mantém o som confiável.

## As regras de desenho (as que não são código)

- **O texto cobra conferência, nunca anuncia pagamento.** "R$ 25,00 de
  Pedro — comprovante anexado. **Confira o extrato** e confirme." O valor e
  o nome estão ali para o vendedor achar a linha no app do banco num bater
  de olhos — mas comprovante pode ser forjado ou de transferência agendada,
  e a segurança do modo manual É o humano olhando a própria conta. Um aviso
  que dissesse "você recebeu!" treinaria baixa de carimbo.
- **Permissão só por gesto.** O convite mora no topo de Vendas feitas
  (aparece para quem tem ao menos uma venda e ainda não decidiu) e o
  diálogo do navegador só abre no toque do botão "Ativar avisos". Pedir
  permissão no boot do app é o caminho mais curto para o bloqueio
  permanente do navegador — e o convite ali é autoevidente: quem olha
  vendas quer saber de comprovante.
- **Horas de silêncio: 21h–7h de Brasília.** A notificação chega, mas sem
  som — quem dorme cedo e acorda às 5 encontra o aviso, não é acordado por
  ele. Implementado no payload (`silencioso`) e honrado pelo service
  worker (`silent`).
- **Lembrete matinal às 8h** — junto com o fim do silêncio: pedidos com
  comprovante esperando 2h+ ganham UM lembrete por dia (dedupe pela
  própria tabela de notificação: tipo + ref_id nas últimas 20h), em tom
  neutro ("aguardando sua confirmação"), porque o dinheiro pode não ter
  chegado de verdade.
- **Toque → baixa com zero paradas.** O deep-link abre Vendas feitas com o
  lote do pedido já expandido: comprovante e botão de confirmação na tela.
  Cada toque intermediário é latência reintroduzida.

## Como funciona, camada por camada

1. **Assinatura** — o navegador gera uma assinatura push (endpoint + chaves)
   autenticada pela chave VAPID do servidor; o app registra em
   `POST /auth/push/subscribe` → tabela `push_subscription` (uma linha por
   navegador/aparelho, upsert pelo endpoint — relogin troca o dono, mesmo
   aparelho). No boot, se a permissão já está dada, o app re-registra em
   silêncio (endpoints rotacionam).
2. **Emissão** — TODA notificação já passa por `NotificacaoService.create`
   (sino + SSE). O push é a terceira perna do mesmo funil: se o tipo está
   no `PUSH_URLS`, o `PushService` envia para todos os aparelhos do
   destinatário. Melhor esforço por construção: falha de push é logada e
   NUNCA quebra o fluxo que a disparou (o upload do comprovante não pode
   falhar porque o FCM espirrou).
3. **Entrega** — `web-push` cifra o payload
   (`{titulo, corpo, url, tipo, silencioso}`) e entrega ao push service do
   navegador (FCM/Mozilla). Resposta 404/410 = assinatura morta → a linha é
   removida na hora.
4. **Exibição** — o `sw.js` mostra a notificação (ícone da feirinha,
   `silent` conforme as horas de silêncio) e, no toque, foca uma aba já
   aberta navegando para o deep-link — ou abre uma nova.

## Operação

- **Env**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
  (`mailto:`). Gerar par: `npx web-push generate-vapid-keys`. Sem as
  chaves, o push fica desligado com warning no boot — sino e SSE seguem
  normais. **Cada ambiente tem seu par** (o dev está no `.env.docker`;
  staging: secrets `vapid-*` já referenciados como `optional` no
  deployment).
- **Banco**: tabela `push_subscription`
  (`migracao_push_subscription.sql` — aplicada no dev; pendente no
  staging/produção, junto com as demais).
- **Imagem dev**: o compose monta só `src`/`dist`/`prisma` — dependência
  nova (`web-push`) exige `docker compose build server`, não basta
  `pnpm add` no host.
- **Limites conhecidos**: som customizado só com o app aberto (push em
  segundo plano usa o som padrão do Android); iPhone exige o PWA instalado
  (16.4+); push exige HTTPS (túnel) — em `localhost` o convite funciona mas
  a entrega de verdade só no túnel/produção.

## Verificação (2026-08-05, por sondas de estado)

- `GET /auth/push/vapid-key` → 200 com a chave; subscribe → linha no banco;
- comprovante anexado (Pedro) → notificação para Maria com o corpo
  enriquecido ("R$ 25,00 de Pedro Comprador — … Confira o extrato") → 
  `PushService` tentou entregar na assinatura dela (falhou só na
  cifragem, porque a chave da sonda era falsa — prova de que a ponte
  dispara) → upload seguiu 200 (melhor esforço confirmado);
- lembrete manual: 4 pedidos lembrados (Maria e José); segunda rodada: 0
  (dedupe);
- `tsc` da API e do front limpos.

Pendente de teste em aparelho real: abrir o túnel como vendedor, "Ativar
avisos" em Vendas feitas, e anexar um comprovante como comprador — o
celular deve tocar.
