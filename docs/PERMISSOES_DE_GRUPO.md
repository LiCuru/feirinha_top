# Permissões de grupo — o modelo, fechado

> Estado em 2026-08-22. Consolida o que estava espalhado no diário
> (2026-07-17, 07-19, 07-31) e nos comentários do código, registra o passe
> de "fechar o controle de acesso do grupo" (2026-08-16; D32: é o que o
> grupo-alvo precisa antes de qualquer outra coisa) e, em 2026-08-22, a
> funcionalidade `compras` da sprint fiscal (D38) com o que o smoke test da
> mesma data corrigiu.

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
| `compras` | visualizar, gerenciar | **Compras do grupo** (sprint fiscal, 2026-08-22): `visualizar` lê as compras feitas em nome do grupo (só sob a lente); `gerenciar` fecha pedido **em nome do grupo** (CNPJ do grupo, endereço do grupo, nota fiscal em nome do grupo), anexa comprovante, contesta reembolso, confirma reembolso, reporta não-entregue, cancela e pede nota. `compras / aprovar` não existe. Exige `cnpj` no cadastro fiscal do grupo. Ver `SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md` etapas 8–10 e D38. |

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
não confere nada. Desde 2026-08-22 existe um helper com esse nome
(`GrupoAuthService.isMembro`) — sem root admin, porque é pertencimento, não
poder — usado pela regra de auto-compra: um grupo não compra de quem é membro
dele.

### Quem age como comprador de um pedido (`CompraService.podeAtuarComoComprador`)

Em compra pessoal, só a pessoa que comprou. Em compra em nome do grupo, quem
tem `compras / <nível>` no grupo comprador — `visualizar` lê (pedido, comprovantes,
QR, nota), `gerenciar` age (comprovante, contestar/confirmar reembolso,
não-entregue, cancelar, pedir nota). Quem clicou sempre pode **ler** a
própria compra. Substituiu todos os `usuario_comprador_id === userId` do
serviço de compras.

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
- **Comprar em nome do grupo é um ato explícito, nunca a lente.** O
  carrinho, o Pix e a feirinha continuam da pessoa; no checkout ela escolhe
  *Eu* ou *um grupo* (`ComprarComoSeletor` — um item por grupo em que é
  membro, cada um com a `AcessoTag` do nível em `compras`, vermelha quando
  não tem). Escolher o grupo exige `compras / gerenciar` **naquele grupo**
  (conferido com o id do BODY, não do header —
  `CompraService.resolverGrupoComprador` → `hasGrupoGrant`), CNPJ no
  cadastro fiscal do grupo, endereço do grupo (`FreteService.destinoDoComprador`
  passa a aceitar `GrupoEndereco`), nenhum item do próprio grupo nem de
  produtor que seja **membro** do grupo ("um grupo não pode comprar de si
  mesmo"), e nenhum item de vendedor informal (`nao_contribuinte` não emite
  nota — a recusa lista os itens pelo nome). `usuario_comprador_id` continua
  sendo quem clicou; `grupo_comprador_id` + `comprador_documento` +
  `comprador_razao_social` são o comprador de registro (snapshot — mudar o
  CNPJ do grupo depois não muda o pedido). Com o grant, abre o
  `ComprarComoGrupoModal` (texto do mandato, CNPJ ✓ ou ⚠ com link ao perfil
  do grupo só para `perfil / gerenciar`, endereço do grupo com o principal
  pré-selecionado, itens informais com *Remover e continuar* / *Comprar como
  pessoa*; "Continuar como grupo" só habilita com CNPJ + endereço + sem
  informais; erros 400/422 do servidor aparecem inline). Sem o grant, o
  checkout mostra a porta trancada (`GrupoAcessoPainel funcionalidade=
  "compras"`: o que é, sua situação, quem gerencia, *Pedir acesso*) no lugar
  do botão; *Comprar como pessoa* volta ao seletor com o carrinho intacto.
  **As compras do grupo só aparecem sob a lente** — aba **Compras do grupo**
  na barra do lado Venda (ícone de loja, só na lente; adicionada no smoke de
  2026-08-22 porque o rodapé "Comprar como eu" sai da lente e a lista não
  tinha porta), `compras / visualizar`, painel trancado sem ele; fora da
  lente, Minhas compras não as lista — nunca união. O servidor faz a mesma
  partição: `GET /auth/compras/minhas` sem header → `grupo_comprador_id IS
  NULL`; com `x-grupo-contexto` → `resolveGrupoContexto(…,'compras',
  'visualizar')` e só as daquele grupo. Compra em nome de grupo **não tem
  arrependimento** (CDC art. 49 é do consumidor PF — endpoint 400/422, DTO
  `pode_arrepender=false`, botão ausente, rodapé do carrinho e do modal de
  frete dizem isso); a devolução por vício continua. Comprador CNPJ exige
  **NF-e modelo 55** (NFC-e 65 é recusada ao anexar). Eventos do lado
  comprador levam `ator_grupo_id` ("por Fulano, pelo grupo X"); avisos do
  lado comprador (`notifyBuyers`) alcançam a pessoa que comprou e os membros
  com `compras / gerenciar` (inclui criador e `perfil / gerenciar`). O
  vendedor vê no card "🏢 Comprador: {razão social} (CNPJ …) — por {pessoa}"
  com *Copiar destinatário da nota*; o título do card é a razão social.
- **Uma linha ativa por par** — índice único parcial `uq_grupo_grant_ativo`.
- **`GET /grupos/:id/vendedor-autorizacao/status`** exige ser membro.
- **Pedido de acesso fala a língua da tela.** A notificação ao gestor diz
  "pediu acesso a Compras do grupo" / "Mercado do grupo" / "Nossa Produção"
  (`GrupoMemberService.rotuloFuncionalidade`); as etiquetas de permissão
  continuam `funcionalidade / acesso`, porque é o par que se concede.
- **`GET /auth/grupos` traz `compras_acesso` e `perfil_gerenciar` por grupo**
  — o seletor "Comprar como" precisa saber, sem uma chamada por grupo, se a
  pessoa pode fechar pedido em nome dele, só ver, ou nada.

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

## Aplicar no banco vivo (pendente em staging/produção)

Desde 2026-08-22 não se escrevem mais arquivos `migracao_*.sql`: o fluxo é
editar o DDL canônico (`criacao_das_tabelas.sql` + `schema.prisma`) e rodar o
rebuild, que reaplica o schema **mantendo os dados** e confere a contagem de
linhas de cada tabela:

```
cd API && bash scripts/rebuild-db-from-schema.sh
```

Um rebuild só cobre o que antes eram três migrações (permissões de grupo —
acesso `aprovar`, `accepted_at`, índice único, rename `plantas` → `producao`;
permissões de entrega; comprovante de frete) **mais** a sprint fiscal
(cadastro fiscal de usuário e grupo, `cadastro_fiscal_historico`,
`compra.vendedor_*` / `nota_fiscal_*` / `comprador_*`,
`compra_status_evento.ator_grupo_id`, `produto_venda.perecivel`,
`sessao.token_lookup`). Depois do rebuild, à mão (o script decide o schema, o
banco decide o conteúdo das tabelas seed):

```sql
INSERT INTO funcionalidade (funcionalidade) VALUES ('compras') ON CONFLICT DO NOTHING;
UPDATE produto_venda SET perecivel = NOT enviavel_correios;  -- uma vez: a regra antiga, agora explícita
```

Os arquivos `migracao_*.sql` antigos ficam como registro; não rodá-los por
cima do rebuild.

## Elenco de teste (um login por acesso)

`scripts/seed-acessos-teste.ts` (13 pessoas na Associação, uma por grant —
`RELATORIO_ACESSOS_GRUPO.md`) e, desde 2026-08-22,
`scripts/seed-fiscal-smoke.ts`: na **Rede de Sementes Crioulas** (grupo
comprador, CNPJ) Carla (`compras / gerenciar`, também na Associação — para o
422 de auto-compra), Vilma (`compras / visualizar`) e Nilo (membro sem
`compras` — a porta trancada); e Otávio, vendedor MEI **fora de qualquer
grupo**, porque José e Ana são membros da Rede e Maria é informal — sem ele a
compra em nome do grupo nunca fecharia no dev. O roteiro de acessos de compra
está em `SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md` (C2).

## O que ficou de fora, de propósito

- ~~Comprar em nome do grupo~~ — **entrou** na sprint fiscal (2026-08-22)
  como funcionalidade `compras` (ver o catálogo acima), como exceção
  consciente ao D32: custou pouco por estar em cima do grant de grupo que já
  existia e responde à mesma pergunta fiscal (comprador CNPJ → NF-e 55). A
  reunião de agosto com o grupo-parceiro decide se fica visível ("vocês
  compram junto?"). O que ainda ficou de fora: a compra do grupo virar
  *gasto* em Nossas finanças automaticamente (o grupo lança à mão, se
  quiser) e "pago da conta do grupo" (o Pix é de quem clica — o reembolso
  entre pessoa e grupo é assunto do grupo).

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
