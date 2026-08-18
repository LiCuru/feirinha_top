# Permissões de grupo — o modelo, fechado

> Estado em 2026-08-16. Consolida o que estava espalhado no diário
> (2026-07-17, 07-19, 07-31) e nos comentários do código, e registra o passe
> de "fechar o controle de acesso do grupo" (D32: é o que o grupo-alvo
> precisa antes de qualquer outra coisa).

## A ideia em uma frase

Uma pessoa nunca deixa de ser ela mesma: o app declara uma **lente** de grupo
(header `x-grupo-contexto`) e cada request é autorizado contra os **grants de
grupo** daquela pessoa. O que é escrito na lente fica `created_by = humano,
grupo_id = grupo` — a auditoria sempre tem um rosto.

## O catálogo (o que pode ser concedido)

Fonte única: `GRUPO_GRANT_MATRIX` em
`API/src/services/grupo/grupoMemberService.ts`, servido em
`GET /auth/grupos/permissoes-catalogo` (é o que o formulário "Conceder acesso"
oferece — só pares que significam algo).

| funcionalidade | acessos válidos | superfície |
|---|---|---|
| `producao` | visualizar, gerenciar | Nossa produção (plantas, plantios, colheitas, processamentos). *Chamava-se `plantas` até 2026-08-16; renomeada porque o nome da superfície é Produção e “plantas” lia como “só a tabela planta”.* |
| `produtos` | visualizar, gerenciar, **aprovar** | Mercado lado vendedor; `aprovar` = fila de anúncios do grupo |
| `financeiro` | visualizar, gerenciar | Nossas finanças (lançamentos, repasses, comissão, Pix/CNPJ) |
| `perfil` | gerenciar | o grupo em si — perfil, membros, permissões (super-grant) |
| `entrega_local` / `entrega_correios` / `entrega_retirada` | entregar, gerenciar | dar baixa nas entregas daquele método; `gerenciar` abre histórico + totais |

`pessoas` existe no catálogo de funcionalidades mas **não é concedível em
grupo** (nada lê; membros vivem em `perfil`). `seguranca`, `compliance`,
`moderacao`, `planta_admin`, `revisor_botanico` são de plataforma.

### Implicações (`GrupoAuthService.hasGrupoGrant`)

- `visualizar` é satisfeito por visualizar, gerenciar, aprovar, entregar
- `entregar` é satisfeito por entregar, gerenciar
- `gerenciar` só por gerenciar; **`aprovar` só por aprovar** (separação de
  responsabilidades — quem gerencia não aprova por tabela)
- `canManage` (criador, root admin, `perfil / gerenciar`) passa em tudo

### Membro

Derivado, não armazenado: criador **ou** ≥1 grant ativo (`deleted_at IS NULL`)
e aceito (`accepted_at IS NOT NULL`). Convite pendente (`accepted_at NULL`)
não confere nada.

## Regras fechadas neste passe

- **`perfil / gerenciar` é controlado pelo criador.** Só o criador (ou root
  admin) concede ou remove; um gestor não cria pares, não rebaixa pares, não
  se tranca para fora. O criador não sai do grupo (`POST /grupos/:id/sair`
  recusa) — o poder dele não é uma linha, e um grupo sem criador não tem gestor.
- **Convites viram visíveis e avisados.** `listMembers` inclui convidados
  pendentes (`pending: true`), fechar a tag cancela; quem convida ouve o
  aceite/recusa; grant e revogação notificam a pessoa (`grupo_convite`,
  `grupo_permissao_concedida`, `grupo_permissao_revogada`,
  `grupo_convite_aceito|recusado`, `grupo_membro_saiu`).
- **Ledger do grupo é coletivo.** Lançamentos com `grupo_id` são editados /
  removidos / restaurados por quem tem `financeiro / gerenciar`, não só pelo
  autor — a mesma regra que os anúncios do grupo já tinham
  (`ProdutoVendaService.assertCanManage`). Quem saiu do grupo não toca mais.
- **Dinheiro atrás de `financeiro`.** Pix, conta Efí e CNPJ do grupo só vão ao
  cliente para `canManage` ou `financeiro / visualizar` (`pode_ver_financeiro`
  no payload); a comissão do grupo é definida por `financeiro / gerenciar`.
  O percentual em si continua visível a todo membro (é o acordo de cada
  produtor).
- **Fila de aprovação avisa nos dois sentidos.** Anúncio novo do grupo notifica
  quem pode aprovar (criador, `perfil`, `produtos / aprovar`) — só na criação,
  não a cada edição; aprovação notifica quem anunciou (a reprovação já
  notificava).
- **Portas visíveis; a porta trancada se explica e deixa bater** (revisto em
  2026-08-17 — a versão anterior escondia as portas, o que num grupo que
  está aprendendo a ferramenta impede a pessoa de saber o que existe e de
  pedir). Na lente, Venda, Nossa Produção e Nossas finanças ficam visíveis
  para todo membro; sem grant, a tela abre e, no lugar do conteúdo, mostra
  o `GrupoAcessoPainel` (painel, não modal — a tela trancada É a explicação,
  igual em Nossos Anúncios, Vendas, Nossa Produção, Nossas Finanças,
  Repasses do grupo, Nossas entregas e Histórico de entregas — a aba do
  histórico também fica sempre visível na lente; sem `gerenciar` em algum
  tipo de entrega, abre no painel, não some): (1) o estado
  do grupo naquela superfície (para vender: autorizado / em análise / não
  pediu), (2) a sua situação (sem acesso / só visualizar), (3) quem gerencia,
  por nome, e o botão **Pedir acesso** → `POST /auth/grupos/:id/pedir-acesso
  {funcionalidade}` notifica os gestores. Vale também para Repasses do grupo
  (`financeiro`; sem grant a tela abre em Meus repasses, que é de todo membro) (`grupo_pedido_acesso`, uma vez por
  janela de 7 dias; `GET …/pedidos-acesso` diz o que já foi pedido). Estados vazios continuam explicando; o 403 nunca vira botão vermelho — o
  painel é a resposta.
- **Roster com privacidade proporcional.** Todo membro vê quem tem qual
  papel (governança é de todos); só quem gerencia vê e-mails e convidados
  pendentes.
- **`perfil / gerenciar` se apresenta como o que é**: “gestão do grupo
  (acesso total)” nas etiquetas, no seletor e nas notificações — dê a quem
  coordena junto, não a quem só cuida da página. (Alternativa de menor
  privilégio — perfil = página + membros, e “só concede o que tem” — fica
  registrada, não construída; ver RELATORIO_ACESSOS_GRUPO.)
- **Nenhum botão que dá 403.** Mercado (anunciar/editar/remover/pausar/
  vincular), Nossas finanças (+ Atividade, lápis, lixeira, face "Nossas")
  e Nossa produção inteira (inclusive o lápis do nome, as lixeiras de
  plantio/colheita/processamento e o detalhe do processamento) renderizam
  contra `podeGerenciar(f)` / `podeVer(f)`
  (`frontend/src/stores/GrupoPermissoes.ts`): no contexto pessoal sempre; na
  lente, o grant. Estados vazios explicam qual permissão pedir.
- **Etiqueta em três estados.** `AcessoTag`: "Você pode gerenciar" /
  "Você pode visualizar" (ou "aprovar") e, numa tela alcançável sem grant
  nenhum na lente, **"Você não tem acesso"** (vermelha) — sem toast de erro
  por cima (403 na lente não é bug, é a regra). A etiqueta descreve a tela
  que a pessoa está vendo: nas faces pessoais dentro da lente (Minhas
  finanças, Meus repasses — de todo membro) não há etiqueta; nas faces do
  grupo (Nossas finanças, Repasses do grupo) ela diz o nível ou "sem
  acesso", junto do painel.
- **Um grupo não compra.** Na lente, o Mercado é o lado Venda (Nossos
  Anúncios); o botão de compra vira **“Comprar como eu”** e sai da lente —
  a feirinha, o carrinho, o Pix e o endereço são sempre da pessoa. Não existe
  "comprar em nome do grupo" (ver "fora de propósito"; `grupo_comprador_id`
  reservado, nunca escrito).
- **Uma linha ativa por par** — índice único parcial `uq_grupo_grant_ativo`.
- **`GET /grupos/:id/vendedor-autorizacao/status`** exige ser membro.

## Fora das permissões, mas do mesmo teste: sessão e login (D33)

Duas fontes de "não consigo entrar / me deslogou" que apareceriam no piloto,
verificadas e fechadas em 2026-08-16:

- **Sessão presa ao aparelho, não à versão.** A comparação da sessão usa
  família do navegador + família do sistema + tipo de aparelho + tela física
  (sem orientação) + profundidade de cor (`generateBindingFingerprint`).
  Atualização mensal do Chrome/Samsung Internet e virar o celular deixaram de
  derrubar a sessão; token replicado de outra máquina/navegador continua
  caindo. A impressão exata (`generateDeviceFingerprint`) segue identificando o
  aparelho para bloqueios e limites.
- **Limite de login por IP só conta falhas.** Muitos celulares saem com um IP
  só (CGNAT, roteador do salão): 10 logins bem-sucedidos numa noite de cadastro
  não trancam mais a 11ª pessoa. Força bruta: bloqueio por conta (5) + captcha.
- **Atrás do Cloudflare (nuvem laranja → LB → ingress → pod)** o detector de
  spoofing fica quieto e é só de log; o IP real vem de `CF-Connecting-IP`.
  Regra: a origem nunca fica exposta sem o Cloudflare.

Detalhes: `CLOUDFLARE_IP_DETECTION.md`, `DEBUG_FINGERPRINT_ISSUE.md`,
`DECISION_LOG.md` (D33).

## Migração para o banco vivo (pendente de aplicar em staging/produção)

`API/banco_de_dados/migracao_permissoes_grupo.sql` — idempotente:
acesso `aprovar` (sem ele, aprovar é só do criador), coluna `accepted_at`
(sem ela, toda consulta de membros quebra), dedupe + índice único, o rename
`plantas` → `producao` na tabela `funcionalidade` (grants apontam para o id,
nada se perde), e reafirma os `entrega_*` (mesmo conteúdo da
`migracao_entrega_permissoes.sql`).

```
npx prisma db execute --file banco_de_dados/migracao_permissoes_grupo.sql
```

## O que ficou de fora, de propósito

- **Comprar em nome do grupo** (`compras` como funcionalidade de grupo:
  pedido atribuído ao grupo, endereço do grupo, pago da conta do grupo,
  vira gasto em Nossas finanças; a cooperativa como *compradora* dos grupos
  é o caso interessante). Ninguém pediu; toca partição das finanças e
  comprador de registro (CDC). Barato quando houver caso — perguntar ao
  grupo-parceiro ("vocês compram junto?") e à cooperativa ("compraria dos
  grupos pela feirinha?").

- **Sub-delegação de membros** (`pessoas / gerenciar` = convidar sem ser
  gestor total). Não há caso hoje; `perfil` cobre. Se o coordenador do grupo
  real pedir, é um `if` no `grantAccess`.
- **Transferir a criação / excluir grupo.** Não pedido; root admin resolve
  enquanto isso.
- **`gasto` (o lançamento preso a plantio/colheita)** segue por
  `ResourceAuthService` linha a linha; só a lixeira (`listExcluidos`) é
  por autor. Fora do caminho do dia a dia do grupo.
- Duas álgebras de grant sobre o mesmo catálogo (`hasGrupoGrant` implica,
  `requireGrant` de plataforma não). Nada as liga; anotado para não ligar por
  engano.
