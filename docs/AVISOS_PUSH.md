# Avisos push (web push)

> Revisado em 2026-09-11: whitelist `PUSH_TIPOS` atualizada (21 tipos, não 3), assinatura segue a conta (boot + login), tabela já no canônico e não há staging.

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

Esses três foram os originais (2026-08-05). A whitelist `PUSH_TIPOS` de hoje
(2026-09-11) cobre o ciclo inteiro do pedido e dos repasses, sempre com o
mesmo critério "pede ação agora": `comprovante_recebido`,
`comprovante_recusado`, `pagamento_recebido`, `pedido_pago`,
`pedido_separado`, `pedido_conferido`, `pedido_entregue`, `pedido_revertido`,
`pedido_cancelado`, `pedido_reembolsado`, `reembolso_comprovante`,
`reembolso_confirmado`, `reembolso_contestado`, `baixa_lembrete`,
`repasse_pago`, `repasse_comprovante`, `repasse_confirmado`,
`repasse_comprovante_rejeitado`, `repasse_atrasado`,
`repasse_atraso_moderacao` e `nova_mensagem`. Convites, permissões de grupo,
pedidos de acesso e aprovação de anúncio ficam só no sino.

Adicionar um tipo ao push = uma linha na whitelist `PUSH_TIPOS` do
`notificacaoService.ts` (o destino do toque vem de `urlDe`, o mesmo do sino
— ver "Lente e destino" abaixo). O critério para entrar lá: *a notificação
muda o que a pessoa faz agora?* Engajamento não entra — dia parado soa
parado, e é isso que mantém o som confiável.

## Avisos de aprovação abrem com um modal (D151, 2026-12-19)

`identidade_aprovada` e a aprovação de venda (`vendedor_autorizado` e
`grupo_vendedor_autorizado` com `dados.evento = 'aprovada'`) saem com
`aviso=<id da notificação>` no destino. O `AvisoDeAprovacao.vue`, montado no
`App.vue`, busca esse aviso na conta logada e mostra a boa notícia. O texto
vem do tipo do aviso, nunca do endereço. Recusa e revogação usam os mesmos
tipos, mas não têm destino, então não saem por push.

## Lente e destino (sino e push abrem a mesma tela, no mesmo contexto)

A lente (você mesmo × um grupo) decide o header `x-grupo-contexto` de TODA
requisição — um pedido do grupo "não existe" na lente pessoal, e vice-versa.
Por isso o toque não pode abrir o link na lente em que o aparelho estava.
Desde 2026-09-02, a API resolve para **cada** notificação (`destinosDe` em
`notificacaoService.ts`):

- `lente`: `eu` ou o id do grupo em cuja lente o destino existe. Vem de
  `dados.grupo` quando o emissor passou `grupoId`; quando não passou (avisos
  anteriores ao carimbo), é deduzida pela referência — pedido → grupo do
  LADO de quem recebe (comprador ou vendedor), conversa → pelo pedido dela,
  anúncio → grupo vendedor, lote de repasse/autorização → grupo da linha.
  Exceção: convite de grupo é para a pessoa (ainda não está no grupo) e fica
  na lente pessoal.
- `url`: a rota que o clique abre, sem a lente. Para pedidos, o LADO decide
  a aba — o mesmo `pedido_cancelado` abre Compras feitas para o comprador e
  Vendas feitas para o vendedor.

O sino (`NotificacoesIcon.vue`) só faz `abrirNaLente(url, lente)`: mesma
lente → `router.push`; outra → navega com `?lente=` e recarrega. O push
recebe `url` já com `?lente=` carimbado. Nos dois casos é o `router.ts` que
aplica a lente ANTES de montar a tela (`aplicarLente`) e remove o parâmetro
da URL, para um F5 ou link copiado não forçarem a lente para sempre.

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
   aparelho). **A assinatura segue a conta**: no boot do app e a cada login
   (`renovarPushSeAtivo`, chamado em `App.vue` e no `AuthStore`), se a
   permissão já está dada, o app re-registra em silêncio o endpoint para
   quem está logado agora — nunca pede permissão, só renova (endpoints
   rotacionam; quem sai e outra pessoa entra no mesmo aparelho leva o push
   consigo).
2. **Emissão** — TODA notificação já passa por `NotificacaoService.create`
   (sino + SSE). O push é a terceira perna do mesmo funil: se o tipo está
   em `PUSH_TIPOS`, o `PushService` envia para todos os aparelhos do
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
  normais. **Cada ambiente tem seu par** (o dev está no `.env.docker`; o
  ambiente remoto, quando existir, recebe o dele pelo `.env` do compose —
  ver `docs/DEPLOY_VPS.md`). Atenção: em 2026-09 a API ainda imprime o env
  (chave privada inclusa) no log do container — limpar antes do deploy
  remoto.
- **Banco**: tabela `push_subscription`, já no DDL canônico
  (`criacao_das_tabelas.sql`); o `migracao_push_subscription.sql` é registro
  histórico — não existe staging/produção hoje, e o primeiro ambiente remoto
  nasce do rebuild.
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
