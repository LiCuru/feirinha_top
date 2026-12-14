# Permissões de grupo — o modelo, fechado

> Revisado em 2026-09-11: registrada a matriz própria de grants de plataforma (2026-09-09), o vocabulário de `atividade` (D41) no lugar de plantio/colheita/processamento, o fim da tabela `gasto` e o fato de não existir staging/produção (a seção de aplicação vira liturgia para o primeiro ambiente remoto, com as três migrações de dados que antecedem o rebuild).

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

> **2026-11-28 — compra em nome do grupo DESLIGADA para o lançamento.** A linha `compras` abaixo descreve a função como ela é quando ligada (`COMPRA_POR_GRUPO=true` no servidor). Desligada (o padrão): o checkout recusa pedido novo em nome de grupo, o grant `compras` não é oferecido no seletor e o app esconde "Comprar pelo grupo" e "Compras do grupo". Ver `API/src/services/marketplace/recursos.ts`.

| funcionalidade | acessos válidos | superfície |
|---|---|---|
| `producao` | visualizar, gerenciar | Nossa produção (plantas, **produtos artesanais** e as **atividades** — plantio, colheita, fabricação — numa tabela só, `atividade`, desde D41 2026-08-30). `gerenciar` edita e registra em QUALQUER planta/produto do grupo, inclusive os compartilhados por outro membro (ver “Compartilhar com o grupo”, 2026-09-01). Desde 2026-10-16 vale também na **tela de detalhe da produção**: `GET /auth/atividades/:id` devolve `pode_gerenciar` (= `canManage`) e o front liga os controles por ele, não mais por `is_owner`. Desde 2026-10-31 (D76) `visualizar` também decide **quem assina** no detalhe: membro com `producao / visualizar` (e dona, e raiz) vê o `@` de quem postou cada foto/anotação e quem definiu a visibilidade; quem é de fora vê o **grupo** (nome e logo) como autor de tudo, sem `@` nem id de membro. *Chamava-se `plantas` até 2026-08-16; renomeada porque o nome da superfície é Produção e “plantas” lia como “só a tabela planta”.* |
| `produtos` | visualizar, gerenciar, **aprovar** | Mercado lado vendedor; `aprovar` = fila de anúncios do grupo. Desde 2026-11-23 quem tem `gerenciar` recebe o aviso (sino + push) de cada venda do grupo quando o comprador anexa o comprovante, e o de entrega não realizada — junto com quem criou o grupo, quem tem `perfil / gerenciar` e a produtora do item. `visualizar` e `aprovar` não recebem. |
| `financeiro` | visualizar, gerenciar (+ `consultar`, implícito, só no grupo da plataforma — D79/D107) | Nossas finanças (lançamentos, repasses, comissão, Pix/CNPJ). Desde 2026-12-12 (D131, a ALT-5 da revisão de segurança) `gerenciar` é também quem dá a **baixa do Pix com comprovante** numa venda do grupo: confirmar, "não confere" e desfazer (`CompraService.assertPodeMexerNaBaixa`); `produtos / gerenciar` deixou de bastar. Quem tem `gerenciar` aqui abre o pedido de venda do grupo; para ver a lista de vendas ainda precisa de `produtos / visualizar` |
| `perfil` | gerenciar | o grupo em si — perfil, membros, permissões (super-grant) |
| `entrega_local` / `entrega_correios` / `entrega_retirada` | entregar, gerenciar | dar baixa nas entregas daquele método; `gerenciar` abre histórico + totais |
| `compras` | visualizar, gerenciar | **Compras do grupo** (sprint fiscal, 2026-08-22): `visualizar` lê as compras feitas em nome do grupo (só sob a lente); `gerenciar` fecha pedido **em nome do grupo** (CNPJ do grupo, endereço do grupo, nota fiscal em nome do grupo), anexa comprovante, contesta reembolso, confirma reembolso, reporta não-entregue, cancela e pede nota. `compras / aprovar` não existe. Exige `cnpj` no cadastro fiscal do grupo. Ver `SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md` etapas 8–10 e D38. |

`pessoas` existe no catálogo de funcionalidades mas **não é concedível em
grupo** (nada lê; membros vivem em `perfil`). `seguranca`, `compliance`,
`moderacao` são de plataforma e, desde
2026-09-09, têm matriz própria — `PLATAFORMA_GRANT_MATRIX` em
`services/security/accessGrantService.ts` (`seguranca` visualizar/gerenciar;
as demais só `gerenciar`). O painel de segurança (aba "Gerenciar Acessos")
só concede pares dessa matriz e recusa qualquer funcionalidade de grupo; as
tabelas `funcionalidade`/`acesso` continuam sendo um catálogo único, quem
decide o que se concede ONDE é a matriz de cada lado.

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

- **`perfil / gerenciar` é poder delegado (revisto em 2026-10-22).** Até
  então só o criador (ou root admin) concedia ou removia o acesso total, e o
  criador não saía do grupo. Isso deixava o grupo preso a uma pessoa: se ela
  morresse ou apagasse a conta, ninguém mais trazia um administrador novo
  nem pedia a autorização de venda. Agora **quem administra concede e remove**
  o acesso total (inclusive o próprio) e pede a autorização de venda; a única
  trava é que **a última gestora viva não pode ser removida**
  (`GrupoAuthService.gestores`: criador com conta viva + `perfil / gerenciar`
  aceitos com conta viva). **Sucessão** (`GrupoMemberService.sucederCriador`):
  quando o criador sai do grupo ou apaga a conta, `grupo.created_by` passa
  para a gestora mais antiga; sem gestora, para o membro aceito mais antigo,
  que ganha `perfil / gerenciar` no ato; todos são avisados
  (`grupo_coordenacao_assumida`). O criador sozinho continua sem poder sair.
  A tela de Configurações avisa em vermelho quando só uma pessoa administra
  (`gestores === 1` no payload do grupo).
- **Convites viram visíveis e avisados.** `listMembers` inclui convidados
  pendentes (`pending: true`), fechar a tag cancela; quem convida ouve o
  aceite/recusa; grant e revogação notificam a pessoa (`grupo_convite`,
  `grupo_permissao_concedida`, `grupo_permissao_revogada`,
  `grupo_convite_aceito|recusado`, `grupo_membro_saiu`).
- **Ledger do grupo é coletivo.** Lançamentos com `grupo_id` são editados /
  removidos / restaurados por quem tem `financeiro / gerenciar`, não só pelo
  autor — a mesma regra que os anúncios do grupo já tinham
  (`ProdutoVendaService.assertCanManage`). Quem saiu do grupo não toca mais.
- **Dinheiro atrás de `financeiro`.** Pix e CNPJ do grupo só vão ao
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
  atividade e o detalhe da atividade) renderizam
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
- **Em nome de quem se compra é a LENTE (2026-08-23).** Sem lente, a
  pessoa compra em seu nome; sob a lente do grupo, a pessoa compra **em nome
  do grupo** — o Mercado não pergunta "comprar como quem" (o
  `ComprarComoSeletor` e o `ComprarComoGrupoModal` de 2026-08-22 foram
  removidos). O carrinho continua sendo um só, da pessoa (servidor,
  `/auth/carrinho`); o que muda no fechar é o comprador de registro. Fechar
  em nome do grupo exige `compras / gerenciar` **naquele grupo** (o id do
  grupo vai no BODY do checkout, conferido por
  `CompraService.resolverGrupoComprador` → `hasGrupoGrant`; o header da
  lente não basta), CNPJ no cadastro fiscal do grupo, endereço do grupo
  (`FreteService.destinoDoComprador` aceita `GrupoEndereco`), nenhum item do
  próprio grupo nem de produtor que seja **membro** do grupo ("um grupo não
  pode comprar de si mesmo"), e nenhum item de vendedor informal
  (`nao_contribuinte` não emite nota — a recusa lista os itens pelo nome).
  `usuario_comprador_id` continua sendo quem clicou; `grupo_comprador_id` +
  `comprador_documento` + `comprador_razao_social` são o comprador de
  registro (snapshot — mudar o CNPJ do grupo depois não muda o pedido). Com
  o grant, o carrinho mostra inline o `CompraPeloGrupoBloco` (texto do
  mandato, "nota fiscal obrigatória", CNPJ ✓ ou ⚠ com link ao perfil do
  grupo só para `perfil / gerenciar`, endereço do grupo com o principal
  pré-selecionado, itens informais com *Remover do carrinho*; "Finalizar com
  PIX" só habilita com CNPJ + endereço + sem informais; erros 400/422 do
  servidor aparecem inline). Sem o grant, o carrinho mostra a porta trancada
  (`GrupoAcessoPainel funcionalidade="compras"`) no lugar do endereço e dos
  botões. Para comprar como pessoa, sai-se da lente.
  **Nota fiscal obrigatória em compra de CNPJ, sempre**:
  `FiscalService.motivoNota` devolve `comprador_cnpj` antes de qualquer
  outra regra — inclusive antes do atalho do vendedor informal — e a baixa
  (entregue/postado) trava até a NF-e (modelo 55) estar anexada.
  **As abas são as mesmas com ou sem lente** (Feirinha / Compras; Anúncios
  / Vendas / Entregas / Histórico, mais Aprovar na lente). Sob a lente a aba
  **Compras** é a lista das compras em nome do grupo (`compras /
  visualizar`, painel trancado sem ele; as ações do lado comprador — pagar,
  cancelar, não recebi, reembolso, nota — só com `gerenciar`); a aba
  "Compras do grupo" da barra Venda (2026-08-22) foi removida. Fora da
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
- **Identidade aprovada é pré-requisito da LENTE (2026-08-23).** Qualquer
  pessoa com qualquer grant (criador incluso) só age em nome do grupo com o
  documento de identidade (RG/CNH — foto ou PDF) **aprovado pela moderação**
  (grant plataforma `moderacao / gerenciar`, a mesma fila que modera a
  entrada de vendedores — aba *Identidades* em /moderacao). Trava de verdade
  no servidor (`resolveGrupoContexto*` → `IdentidadeService.exigirAprovada`,
  403 antes até da checagem de grant; kill-switch dev `IDENTIDADE_EXIGIR=
  false`); no app, o modal-portão `IdentidadeGate` abre sozinho sob a lente
  (não fechável; saídas: enviar o documento ou sair da lente), mostra o
  motivo de rejeição e reenvia, e fecha em tempo real quando a aprovação
  chega (`identidade_aprovada` via SSE). O arquivo vive no **bucket privado**
  (`documentos/`, tabela `usuario_identidade`, uma linha por usuário —
  reenvio substitui) e só sai pelo proxy autenticado (dono ou moderador);
  ele **fica** após a aprovação — identificar quem vendeu é o propósito
  (CDC art. 13 III por analogia; Decreto 7.962; Marco Civil art. 15) —
  mesma regra dos documentos da *solicitação* de vendedor, que desde
  2026-08-23 também são RETIDOS após a decisão (a purga pós-revisão foi
  removida — identificar quem vende é o propósito da coleta) e sobem para o
  bucket privado, nunca mais o POST /imagens público. A base LGPD passa a
  ser minimização + finalidade declarada, não descarte — item para o
  mapeamento de 2027.
- **Uma linha ativa por par** — índice único parcial `uq_grupo_grant_ativo`.
- **`GET /grupos/:id/vendedor-autorizacao/status`** exige ser membro.
- **Pedido de acesso fala a língua da tela.** A notificação ao gestor diz
  "pediu acesso a Compras do grupo" / "Mercado do grupo" / "Nossa Produção"
  (`GrupoMemberService.rotuloFuncionalidade`); as etiquetas de permissão
  continuam `funcionalidade / acesso`, porque é o par que se concede.
- **`GET /auth/grupos` traz `compras_acesso` e `perfil_gerenciar` por grupo**
  — o carrinho sob a lente precisa saber, sem uma chamada por grupo, se a
  pessoa pode fechar pedido em nome dele, só ver, ou nada.

- **Compartilhar planta/produto com o grupo (2026-09-01).** Uma planta ou
  produto artesanal está SEMPRE em uma partição só: pessoal (`grupo_id NULL`)
  ou de um grupo. “Compartilhar” **move** o registro para a partição do grupo
  mantendo `created_by`; “devolver” faz o inverso. Não é união de listas: a
  lente pessoal nunca mostra o que é do grupo e vice-versa (regra de
  2026-08-31 mantida). Motivo: quem cadastra nem sempre é quem mantém o app em
  dia — sob a lente, qualquer membro com `producao / gerenciar` edita e
  registra atividade no que foi compartilhado (`ResourceAuthService` já
  co-gere por `grupo_id`). Regras: (1) **o histórico acompanha** — atividades
  (e a cadeia derivada por `origem_id`), lançamentos financeiros e horas
  presos ao registro trocam de ledger junto, porque a atividade herda a lente
  do pai; (2) **só quem cadastrou move**, nos dois sentidos (gestor edita, mas
  não decide onde a produção alheia mora); excluir continua pela regra
  genérica (dono ou `producao / gerenciar`); (3) **anúncio apontando
  proveniência bloqueia** mover — a proveniência mostrada a compradores não
  troca de dono; desvincular primeiro. Entrada no app: ícone de grupo no card
  (lente pessoal → “Compartilhar com grupo”, escolhe entre grupos onde tem
  `producao / gerenciar`; lente do grupo, só para quem cadastrou → “Devolver
  para minha conta”). Sob a lente cada card mostra “Cadastrada por” e há
  filtro “Quem cadastrou”. Produto artesanal ganhou `grupo_id` e particiona
  igual a planta (nasce do grupo sob a lente; fabricação exige a lente).
- **Migrar produção e anúncios pessoais para o grupo (2026-10-23).** O
  compartilhar em escala, com uma regra a mais: o que migra passa a ser **do
  grupo** — produção com `responsavel_pessoa_id NULL`, anúncio com
  `do_grupo = TRUE` (sem produtor, sem repasse) e de volta à fila de aprovação
  do grupo. `MigracaoGrupoService` (`POST /auth/grupo/migracao/plano` mostra o
  conjunto; `POST /auth/grupo/migracao` executa; grupo alvo no header
  `x-grupo-contexto`). Três entradas na tela de Produção: "Trazer minha
  produção e meus anúncios para o grupo" (lente do grupo, abaixo do filtro de
  datas — tudo o que é pessoal de quem pede), "Migrar para o grupo" no card do
  anúncio e no card do produto (lente pessoal). O **conjunto ligado vai
  junto** (anúncio ↔ proveniência ↔ outros anúncios da mesma produção) — a
  regra (3) acima vira "leva junto e mostra antes" em vez de recusar; algo
  ligado que seja de outra pessoa ou de outro grupo é bloqueio. Permissões
  pelo que vai: `producao / gerenciar` se há produção, `produtos / gerenciar`
  se há anúncio (e o grupo precisa estar autorizado a vender). Só a autoria
  move (`created_by` / `usuario_vendedor_id` = quem pede); a autoria fica.
  Lançamentos de venda do anúncio não trocam de ledger (dinheiro já recebido
  na conta pessoal). Vendas passadas não mudam (split congelado).
- **Horas trabalhadas na lente (2026-10-23) — são da pessoa.** Até aqui a
  lente do grupo não registrava horas (D42: o grupo não mantém diário). Agora
  `POST /auth/gastos/horas` sob a lente grava as horas DO MEMBRO
  (`created_by`, `grupo_id` = lente) — porta: **ser membro** com identidade
  aprovada, sem grant de financeiro (`resolveGrupoContextoHoras`). O resumo
  da lente devolve só as horas de quem pede; a face **Minhas finanças** mostra
  "N h minhas trabalhadas · R$ X/h" com X = (meu quinhão − meus gastos nos
  anúncios da linha) ÷ minhas horas, calculado no front a partir de
  `resumo-minha-parte`; a face do grupo (ledger) continua sem horas. Quem
  registrou edita e apaga as suas; `financeiro / gerenciar` apaga as de
  qualquer um. O **anúncio** virou alvo de horas (`trabalho_registro.
  produto_venda_id`, migração `migracao_2026-10-23_horas_no_anuncio.sql`):
  é o card de Finanças (D67), nas duas lentes.
- **Descrição e fotos no card de Finanças (2026-10-23).** O resumo traz
  `descricao` e `fotos_editaveis` (com id) da entidade da linha — anúncio ou
  produto artesanal; a linha de espécie não tem. O card edita no lugar pelas
  rotas da entidade (`PUT /auth/produtos/:id` com `descricao`, `PUT/DELETE
  /auth/produtos/:id/imagens`; `PUT /auth/produtos-artesanais/:id/descricao`,
  `/imagens`). Anúncio do grupo: editar descrição ou fotos manda à fila de
  aprovação, como no Mercado.
- **Afiliação — "Vender a Feirinha" (D69, 2026-10-23) — SAIU em D78
  (2026-11-01)** junto com a mensalidade: contrato, aceite, link `?v=@slug`,
  indicação, cupom e anúncio interno não existem mais. `GRUPO_PLATAFORMA_ID`
  continua, só como marca de qual grupo é o da plataforma.
- **Prestação de contas — nível implícito `consultar` (D79, 2026-11-01; saiu
  em 2026-11-18 com a D94; voltou em 2026-11-27 com a D107, sem o link de
  doação; desde 2026-12-12, com a D128, só para quem vende).** Só no grupo
  da plataforma (`GRUPO_PLATAFORMA_ID`; `plataforma: true` no payload).
  **Quem vende** (pessoa com a última solicitação de vendedora `aprovada`,
  ou criadora/integrante com acesso aceito de um grupo cuja última
  solicitação está `aprovada`) e quem é do próprio grupo da plataforma, se
  NÃO tem `financeiro / visualizar` nele, entra em consulta: sem linha de
  acesso, sem convite, sem identidade aprovada
  (`GrupoAuthService.podeConsultar` e `ehQuemVende`, resolver
  `resolveGrupoContextoConsulta`). Quem só compra recebe Forbidden no
  resumo, erro em `minhas-permissoes` e `grupo: null` em
  `GET /auth/grupos/consulta` (a entrada some do seletor). Libera **só** `GET /auth/gastos/resumo`,
  mascarado (`GastoService.mascararParaConsulta`: sem "de quem é", quem
  comprou, quem lançou, pedidos do frete e **horas** (D89); o lançamento
  "Mensalidade de <quem pagou>" sai só como "Mensalidade" (D107); fotos dos
  cards ficam; as fotos dos lançamentos, que são comprovantes, saem vazias
  desde 2026-12-12, e o arquivo da foto de qualquer lançamento (gasto ou ganho) mora no bucket
  privado, servido só por `GET /auth/gastos/comprovantes/:imagemId/arquivo`
  a quem tem `financeiro / visualizar` ou é a dona do lançamento (D129); o filtro `dono` é ignorado). Todas as outras rotas de
  `financeiro / visualizar` seguem em `resolveGrupoContexto` e recusam quem
  consulta. `minhas-permissoes` devolve `consulta: true` + `financeiro /
  consultar`; `GET /auth/grupos/consulta` dá o card do grupo para o seletor
  de lente (com `membro`, para não repetir quem já está em `/auth/grupos`).
  No front, `GrupoPermissoes.acessoDe('financeiro') === 'consultar'` e
  `emConsulta`: a lente mostra só a aba de Finanças, com o aviso
  "Prestação de contas". `GET /auth/gastos/horas/periodo` continua
  devolvendo só as horas de quem pede (D89).
- **"De quem é" do anúncio pelo card de Produção (2026-10-23).** `PUT
  /auth/produtos/:id/responsavel` (`ProdutoVendaService.setResponsavel`,
  `produtos / gerenciar`) aponta uma pessoa do grupo — o quinhão e o repasse
  das próximas vendas seguem ela — ou devolve ao grupo (`do_grupo`). Diferente
  do `PUT /auth/produtos/:id`, **não** manda o anúncio de volta à fila: o que o
  grupo aprovou (o conteúdo público) não mudou. É o "atribuir a um membro" do
  card do anúncio na lente do grupo; para planta/produto o botão já existia
  (`producao / gerenciar`).
  Rotas: `PUT/DELETE /auth/produtos-artesanais/:id/grupo` (o grupo alvo vai no header
  `x-grupo-contexto`); `GET /auth/grupos` devolve `producao_acesso`.
  Serviço: `ProducaoGrupoService`. Testes: `grupoLens.test.ts`, suíte
  “compartilhar planta/produto com o grupo”. Grupos coletivos (a planta nasce
  do grupo sob a lente) seguem como antes.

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

## Pessoas do grupo e responsável (D42, 2026-09-03)

**Premissa:** grupos de baixa maturidade digital funcionam com UMA gestora
operando o sistema em nome de todas. A lente de grupo é a ferramenta dela.

- **Pessoa do grupo** (`grupo_pessoa`): quem produz ou vende pelo grupo.
  A gestora cadastra pelo nome (+ chave Pix opcional, para o repasse);
  a conta é opcional (`usuario_id`) e vinculável depois
  (`POST /grupos/:id/pessoas/:pessoaId/vincular` — abre convite
  `producao / visualizar` se a conta ainda não é membro). **Não confere
  permissão nenhuma**: grants continuam sendo de `usuario`. Todo membro com
  conta (criador + grant aceito) ganha uma linha vinculada ao ser listado
  (`GET /grupos/:id/pessoas`, idempotente); uma conta é no máximo uma pessoa
  por grupo (`uq_grupo_pessoa_usuario`). Gerir pessoas = `canManage` (é
  quadro de membros). Remover só pessoa sem conta; a linha de quem tem conta
  segue a filiação. Pessoas sem conta aparecem no quadro de membros
  (`sem_conta: true`, sem e-mail nem perfil) para todo membro, **não** na
  página pública do grupo.
- **Responsável** (`responsavel_pessoa_id`, "de quem é"): em
  `produto_artesanal`, `produto_venda`,
  `atividade_financeira` e, desde 2026-10-14, `atividade_avulsa` (a
  categoria do ledger) e `atividade` (a produção: nasce herdando a dona do
  produto em que pendura, aceita valor no body e troca por
  `PUT /atividades/:id/responsavel`, `producao / gerenciar`, lente do grupo
  dono). `NULL` = do grupo.
 **Distinto de `created_by`**,
  que continua sendo o humano que digitou (a tag "Cadastrado por" mostra a
  autoria; a tag "De:" mostra a responsável). Só existe com lente ativa e só
  aceita pessoa do grupo do header (`GrupoPessoaService.resolverResponsavel`);
  fora da lente, valor no body é `ValidationError`. Troca em planta/produto:
  `PUT …/responsavel`, pela lente do grupo dono, `producao / gerenciar`; na
  atividade avulsa, `PUT /gastos/atividades-avulsas/:id/responsavel`,
  `financeiro / gerenciar`. Em Finanças do grupo o "trocar dono" do card de
  espécie troca em TODAS as plantas daquela espécie na lente.
  Anúncio sem valor no body herda o responsável da produção vinculada
  (D44: com várias atividades vinculadas, vale a primeira, na ordem
  escolhida, que tenha dona).
- **Filtro "de quem é" e a porta do próprio** (2026-10-14).
  `GET /gastos/resumo?dono=<pessoa|grupo|eu>` recorta o ledger do grupo por
  ITEM (o dono de um gasto, venda ou lançamento é o responsável dele ou, sem
  ele, o da planta / do produto / da atividade avulsa em que pendura) e
  recalcula os totais; o frete fica fora. `dono=eu` é a face "Minhas
  finanças" da lente e abre a **porta do próprio**
  (`resolveGrupoContextoFinanceiro`): o membro **sem** grant `financeiro` lê
  a própria fatia (sem exigir identidade, como `resumo-minha-parte`) e, com
  identidade aprovada, lança (`POST /gastos/atividades`,
  `POST /gastos/atividades-avulsas`) **só** no que é dele — plantação da
  espécie, produto ou atividade cuja responsável é a pessoa vinculada à
  conta dele — e **sempre em nome próprio** (responsável forçado; devolver ao
  grupo ou passar a outra pessoa é `Forbidden`). Edita/apaga o que lançou em
  seu nome (`assertPodeGerirAtividade` → `recorteProprioDe`: autor = ele,
  responsável = pessoa dele, ainda membro); renomeia/fotografa/apaga a
  atividade avulsa que criou em seu nome; **não** troca dono de nada. Sem
  pessoa vinculada à conta, nada é dele. `GET /gastos/alvos` sob a porta do
  próprio lista só os processos de planta/produto dele. A regra "pessoa não
  confere permissão" continua: a pessoa só abre a fatia DELA.

- **Histórico do responsável do anúncio** (2026-09-06,
  `produto_venda_responsavel_historico`): todo anúncio criado sob a lente
  abre a trilha (origem `criacao` se veio do formulário, `herdado` se veio
  da produção vinculada ou ficou "do grupo"); cada troca na edição grava
  `edicao` (inclusive voltar a `NULL` = do grupo). A linha guarda a pessoa,
  o **nome na época**, quem registrou e quando — o quinhão de uma venda
  antiga precisa de prova de quem era a dona do anúncio. Eventos
  `responsavel_definido` / `responsavel_herdado` / `responsavel_alterado`
  também entram no histórico geral do anúncio. Leitura:
  `GET /auth/produtos/:id/responsavel-historico`, mesma porta do histórico
  (quem publicou, ou lente com `produtos / visualizar` no grupo do anúncio);
  aparece no modal de edição do anúncio, sob o seletor "De quem é". O
  seletor existe também nos modais "Anunciar produto" e "Vincular produção".
- **Quinhão por pessoa:** `computeSplit` congela em `splits.produtores[]`
  `pessoa_id` + `nome` + chave da pessoa (a própria, senão a da conta
  vinculada); o `id` (conta) é o da conta VINCULADA à pessoa — nunca quem
  publicou. Sem responsável vale a regra antiga (quem publicou). Venda do
  grupo **não exige Pix do produtor** (o dinheiro entra na conta do grupo; o
  repasse é interno); venda pessoal continua exigindo. Pessoa sem conta →
  split `ledger`/`manual`, nunca PSP.
- **Repasses:** pendências e "Repasses por pessoa"
  (`GET /grupos/:id/repasses/por-pessoa`) agrupam por favorecido
  (`pessoa:<id>` | `usuario:<id>`); `pagar` aceita `{ pessoa_id }` ou
  `{ produtor_id }`; lote e linhas gravam `pessoa_id` (+ a conta vinculada
  quando houver). Pessoa sem conta: sem aviso e sem confirmação no app — o
  comprovante anexado pela gestora é o registro. `meus`, `confirmar`,
  `rejeitar` e os arquivos valem para a conta do lote OU a conta vinculada à
  pessoa. Entrega continua por conta (quem entregou fez login).
- **Pago = comprovante anexado (D90, 2026-11-10; antes, desde 2026-09-07,
  era "pago = confirmado por quem recebeu"):** o lote conta como pago assim
  que tem um comprovante não recusado (`lotePago`, `serializarLote().pago`);
  ninguém cobra confirmação do favorecido — ele só age para contestar. Em
  "Repasses por pessoa" o ledger (`repassado`) se abre em `pago` (lote com
  comprovante, ou confirmado) e `aguardando_comprovante` (Pix registrado
  pela gestora sem comprovante). Vale igual para pessoa com ou sem conta.
  Cada linha traz `atraso_dias` / `atrasado`.
- **Prazo para contestar (D91, 2026-11-10):** `PRAZO_CONTESTACAO_DIAS` (15)
  dias do comprovante válido mais recente; vencido, o lote sela
  (`rejeitarComprovante` e `anexarComprovante` recusam;
  `serializarLote().contestar_ate` / `prazo_contestacao_encerrado`). Aviso
  único `repasse_contestar_prazo` 5 dias antes (`avisarPrazoContestacao`).
  Lote sem comprovante não tem prazo.
- **Dia do repasse (D53, 2026-10-03):** `grupo.repasse_ciclo`
  ('semanal' | 'mensal') + `repasse_dia` (0-6 dom→sáb | 1-28), CHECK no banco,
  `PUT /auth/grupos/:id` (perfil/gerenciar; cartão "Dia do repasse" em
  Configurações do grupo). Cada venda liberada VENCE no primeiro dia de
  repasse a partir da liberação (`utils/repasseCiclo.ts`, São Paulo;
  `PendenciaCompra.vence_em`). **Obrigatório para anunciar e aprovar**
  (`exigirCicloDefinido`); sem ciclo = legado: vence na liberação e segue no
  lembrete de sexta. `porPessoa` traz `mais_antiga_vence_em`; `atrasoDoGrupo`
  traz `vencida_em` por favorecido e `dias` é desde o vencimento.
  **Escada de cobrança** (`cobrarVencimentos`, diária 9h, `ESCADA_COBRANCA`):
  V-2 `repasse_vence_em_breve`, V `repasse_vencido` (+ `quinhao_vencido` ao
  favorecido com conta), V+7 `repasse_vencido_7d`, V+12
  `repasse_bloqueio_proximo` — a quem tem financeiro/gerenciar + criador, uma
  vez por vencimento (dedupe tipo+grupo desde V-3d). **Lembrete de
  confirmação:** removido na D90 (os tipos `repasse_confirmar_2d` / `_7d`
  seguem conhecidos só para os avisos antigos abrirem a tela certa).
  **Lote contestado:** sem confirmação e com todo
  comprovante recusado (`loteContestado`) — a linha de `repasse` não conta
  como paga (`jaRepassadoA`), o quinhão volta às pendências com o mesmo
  vencimento, `serializarLote().contestado = true`; `pagar` de novo MOVE a
  linha para o lote novo. **E-mail:** `EMAIL_CATEGORIA_POR_TIPO` (tudo de
  repasse → 'repasses'), `EmailAvisoService` (opt-out em
  `usuario_email_opt_out`, token HMAC com `EMAIL_VERIFY_SECRET`; sem segredo
  não envia), `POST /avisos/email/descadastrar` (público), `GET/PUT
  /auth/avisos/email[/:categoria]`; a página `/avisos/descadastrar` do front.
  **Link do aviso:** `/repasses?face=meus|grupo&lote=<id>` — a tela abre a
  face, destaca o lote e, para o produtor com lote aberto, o diálogo de
  confirmação. **O "i":** `GET /grupos/:id/repasses/politica`
  (financeiro/visualizar) — ciclo, próximo vencimento, `tolerancia_dias`,
  responsáveis (criador + financeiro/gerenciar com quem concedeu), avisos
  por papel gerados das constantes; `GET /grupos/:id/grants/historico?
  funcionalidade=financeiro` (`historicoGrants`: concessões ativas e
  revogadas, quem concedeu/revogou). Abre sozinho na primeira visita por
  grupo (localStorage). Convite com financeiro/gerenciar mostra o que a
  pessoa assume (`listMyInvites.grupo_is_vendedor` + permissões).
- **Atraso de repasse (> 15 dias do VENCIMENTO, `ATRASO_DIAS`; até
  2026-10-03 eram 30 dias da liberação):** quinhão LIBERADO (janela do CDC
  vencida), vencido no dia do repasse do grupo e sem repasse válido. `GET
  /grupos/:id/repasses/atraso` (financeiro/visualizar) → faixa vermelha na
  tela, com `total_atrasado` (a parcela vencida, o mínimo que destrava) e
  `total` (tudo o que se deve a quem está em atraso). Relógio diário às 9h
  (`RepasseLembreteService`) → `alertarRepassesAtrasados`: notificação
  `repasse_atrasado` (push) a quem gerencia o financeiro + criador do grupo,
  `repasse_atraso_moderacao` a todo grant de plataforma `moderacao/gerenciar`
  (aba **Repasses** do /moderacao, `GET /auth/moderacao/repasses-atrasados`)
  e, desde 2026-10-03, `quinhao_atrasado` a cada favorecido COM conta (o
  próprio valor, há quantos dias, "quem deve é o grupo", abre Meus repasses;
  pessoa sem conta não tem sino — vale o comprovante). O convite para grupo
  vendedor (`listMyInvites.grupo_is_vendedor`) mostra o aviso de que o
  repasse é obrigação do grupo (Termos 7.4–7.8).
  Dedupe por grupo a cada 6 dias. **A obrigação (D48, 2026-09-16):** enquanto
  houver atraso o grupo **não vende**: anunciar (`ProdutoVendaService.create`)
  e aprovar na fila (`aprovar`) são recusados com a mensagem que diz quanto e
  a quem (`exigirSemAtraso`); a vitrine esconde os anúncios do grupo
  (`gruposEmAtraso`, pré-filtro barato em `compra`) e o checkout — avulso e
  do carrinho — recusa com uma mensagem ao comprador **sem valores**
  (`emAtraso`). Pedido já feito não é tocado (confirmar pagamento, entregar,
  cancelar, reembolsar seguem); editar o anúncio também segue, porque a edição
  já derruba o endosso e a re-aprovação é que está travada. Pagar a parcela
  vencida destrava na hora. Até 2026-09-16 a trava era só do anunciar. O
  lembrete de sexta continua sendo só ritmo; a trava só existe depois do mês.
- **Minhas finanças (lente):** "meus" anúncios = os de que sou responsável
  (pessoa vinculada à minha conta) OU, sem responsável, os que eu publiquei.
- **Horas trabalhadas ficam na lente pessoal:** sob a lente do grupo a API
  recusa `addHoras` e ignora `horas` na criação de atividade; o resumo do
  grupo sai sem horas e o front esconde toda superfície de horas.
- **Quadro de membros é a casa da pessoa sem conta (2026-09-06):** o
  cartão dela em Configurações do grupo mostra a chave Pix (editável em
  linha, só para `canManage` ou `financeiro / visualizar`), o botão
  "vincular conta" e a lixeira; o painel "Pessoas sem conta" ficou só com o
  formulário de cadastro. Toda troca de chave (inclusive a primeira e a
  remoção) vira linha em `grupo_pessoa_pix_historico` com quem registrou e
  quando — `GET /grupos/:id/pessoas/:pessoaId/pix-historico` (mesma regra
  de quem vê a chave; consultável mesmo depois de a pessoa ser removida).
- **Excluir a pessoa exclui os anúncios em nome dela (2026-09-06):**
  `DELETE …/pessoas/:pessoaId` marca `produto_venda.excluido_em/_por/
  _motivo = pessoa_removida` (+ `ativo = false` + evento `excluido`) em todo
  anúncio do grupo de que ela é responsável. Excluído ≠ pausado: some da
  prateleira (`listMine`), da fila de aprovação e de tudo que já filtrava
  `ativo`; a linha fica, com a responsável gravada, e
  `GET /grupos/:id/anuncios-excluidos` (`canManage`) lista para auditoria —
  botão "Anúncios excluídos" no quadro de membros. Não há "restaurar" por
  aqui, de propósito: o anúncio era da pessoa que saiu. Plantas e produtos
  artesanais dela ficam "do grupo", como antes.
- **Excluir pelo Mercado é o mesmo carimbo (2026-09-07):** `DELETE
  /produtos/:id` (`produtos / gerenciar`) grava `excluido_em/_por/_motivo =
  removido` + `ativo = false` + evento `excluido` — antes só pausava. A
  lixeira de Meus/Nossos anúncios é `GET /produtos/excluidos` (mesma lente e
  grant de leitura de `/meus`; na lente do grupo lista os do grupo, aprovados
  ou não) — botão "🗑 Anúncios excluídos" abaixo da grade, como em Minhas
  plantas. `POST /produtos/:id/restaurar` (`gerenciar`) limpa o carimbo e o
  anúncio volta PAUSADO (quem recupera decide quando reativa); se a
  responsável tinha sido removida do grupo, volta para quem publicou (linha no
  histórico do responsável). Evento `restaurado` no histórico do anúncio.
  **2026-10-20:** a lixeira junta três saídas da prateleira — excluído,
  **reprovado** pelo grupo e **estoque esgotado** (`motivo_lixeira`); cada
  item tem "Editar" (o mesmo modal de Meus anúncios) antes de voltar.
  Recuperar um anúncio de grupo (excluído ou reprovado) zera o carimbo de
  aprovação e ele volta pela **fila de aprovação** (evento
  `enviado_para_aprovacao`); esgotado não se recupera — repõe-se o estoque
  editando, e ele volta sozinho. `listMine` não lista mais anúncio sem
  estoque; o pendente de aprovação sem estoque continua na fila.
- **Fora, de propósito:** pessoas sem conta não contam no plano (D40) e não
  vão para a página pública; nome/Pix de pessoa sem conta entram no
  mapeamento LGPD de 2027 (dado mínimo; a gestora responde por ele — e o
  histórico de chaves Pix é dado a mais nesse mapeamento).

## Aplicar no banco vivo (quando nascer o primeiro ambiente remoto)

> Em 2026-09-11 não existe staging nem produção: o único banco é o de dev
> (e o acesso das primeiras usuárias reais é por túnel sobre ele). O que
> segue é a liturgia para o primeiro ambiente remoto. Três transformações de
> dados são exceção ao "só rebuild" e precisam rodar ANTES dele, nesta ordem:
> `migracao_atividade_unificada.sql` (D41), `migracao_ledger_unificado.sql`
> (ledger) e `migracao_produto_venda_atividades.sql` (D44) — o rebuild
> restaura dados por nome de tabela, e essas três renomeiam/fundem tabelas.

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
- **O gasto de produção (lançamento preso a uma atividade/planta)** — saiu em
  2026-10-31 (D75): o gasto é sempre lançamento de um card (espécie, produto,
  anúncio) ou de uma categoria, e segue a regra do lançamento (autora, ou
  `financeiro / gerenciar` na lente do grupo). As rotas
  `/auth/atividades|plantas/:id/gastos` e as linhas já gravadas foram
  removidas; `atividade_id` no ledger ficou só para o GANHO (venda de um lote).
- Duas álgebras de grant sobre o mesmo catálogo de tabelas (`hasGrupoGrant`
  implica, `requireGrant` de plataforma não), agora com matrizes separadas
  (`GRUPO_GRANT_MATRIX` × `PLATAFORMA_GRANT_MATRIX`, 2026-09-09). Nada as
  liga; anotado para não ligar por engano.
