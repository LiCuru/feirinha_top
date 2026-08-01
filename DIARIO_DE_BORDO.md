# Diário de bordo

O que foi entregue, dia a dia. Mais recente primeiro.

Este arquivo existe porque o trabalho de um dia raramente *parece* muito quando
o dia acaba — boa parte dele é invisível de fora (uma regra de permissão, uma
tabela de auditoria, um bug de ordenação no seed). O histórico do git guarda os
commits; este arquivo guarda o que eles significam.

**Como manter:** ao final de um dia de trabalho, acrescente uma seção no topo.
Registre o que passou a funcionar, não os arquivos que mudaram — o git já sabe
os arquivos. Se um dia foi de diagnóstico e não de código, registre isso também:
descobrir *por que* algo quebra é entrega.

Números de arquivos/linhas vêm de `git log --shortstat` e servem só de escala,
nunca de mérito. Um dia de 40 linhas pode valer mais que um de 2.000.

---

## 2026-07-31 — a aba Entregas, e o perfil que escolhe ser visto
`~35 arquivos de código · +2.716 / −558` · `ainda sem commit`

**Aba Entregas no Mercado**
- Nova aba na barra do Vender: a fila de hand-off — compras pagas esperando
  sair, por retirada, Correios ou entrega na cidade. De propósito enxuta: nome
  do comprador, endereço e o botão "Entregue ✓"; o resto (itens, pagamento,
  workflow) continua morando em Vendas feitas. Contador no topo de quantas
  faltam; chips de filtro por método, cada um com sua contagem.
- Novo eixo de permissão: `entrega_local` / `entrega_correios` /
  `entrega_retirada` com o acesso **entregar** — quem pode dar baixa é
  decidido método a método. Quem entrega na cidade não dá baixa em Correios
  sem o grant. `gerenciar` implica `entregar`; no contexto pessoal o vendedor
  cuida das próprias entregas sem burocracia nenhuma.
- **Histórico de entregas** (para quem tem `gerenciar` em algum método): quem
  entregou o quê e o "a receber" por entregador — soma só o frete das
  entregas na cidade, porque retirada não tem frete e o dos Correios paga a
  postagem.
- O histórico nasceu como segunda barra inferior e no mesmo dia virou **aba
  própria** na barra de navegação: são dois destinos, então dois lugares na
  navegação. Botão voltar e swipe lateral acompanham, com fallback para quem
  perder o grant no meio.
- Migração idempotente para o banco vivo
  (`migracao_entrega_permissoes.sql`) — ainda pendente de aplicar em produção.

**Perfil público é escolha**
- Interruptor Público/Privado no topo do próprio cabeçalho do perfil — é um
  estado da vitrine, então fica junto da identidade, não numa seção perdida.
- Grupo ganhou `perfil_publico` também, mas com default **true**: a página do
  grupo sempre foi pública, e nascer fechado tiraria do ar todo grupo
  existente. A pessoa é quem começa fechada.
- Página pública do grupo ganhou aba de Membros (mesmos cartões do "Nosso
  perfil") e a barra inferior no padrão das outras telas, âmbar sob a lente.

**Configurar entrega saiu do modal**
- Os campos de entrega/retirada/Correios (e as cidades atendidas) só
  existiam dentro do "Quero vender" — configurar depois exigia fingir que ia
  se cadastrar de novo. Agora têm seção própria em AtualizarPerfil e
  AtualizarGrupo, gravando no mesmo endpoint de sempre.

**Honestidade nos cards**
- "Retirada / entrega a combinar" só é honesto enquanto NÃO se sabe a cidade
  do comprador. Sabendo, e nada cobrindo, o card passa a dizer "Vendedor não
  atende sua cidade" — prometer "combinar" levava a um carrinho que o
  checkout recusa.
- O "trocar" do pin de localização não fazia nada: o ramo com pin sempre
  vencia o `v-if` e o painel de troca nunca aparecia. Agora abre — e o botão
  virou chip visível em vez de link de texto que passava despercebido.

**Testes**
- ~600 linhas novas de teste no backend cobrindo o eixo de entrega, o
  checkout por grupo e as autorizações de vendedor. Bateria inteira verde:
  63 suítes, 1.375 testes.

## 2026-07-30 — o dinheiro passa a circular
`commit a55f9ba` · `~67 arquivos de código · +9.148 (o −22 mil é dump de banco removido)`

O dia em que a feirinha deixou de ser um catálogo: cobrança, divisão do
dinheiro, frete e devolução — tudo atrás de env-gates, pronto para ligar
quando houver contrato.

**Pix de verdade (sandbox Efí)**
- Checkout gera cobrança Pix no sandbox da Efí e o webhook confirma o
  pagamento. `EFI_FAKE=true` no dev simula o pagamento **pelo mesmo caminho
  do webhook real** — o botão "Simular pagamento" exercita o fluxo inteiro.

**Escalada de vendedor (tiers)**
- Tier 0 para anunciar: CPF + termos + fila de aprovação manual, espelhando a
  fila de sementes, com upload de documentos e purga LGPD após a decisão (o
  veredito fica, a imagem some). Tier 1 para receber: chave Pix no checkout.
  Tier 2: filas por categoria (sementes continua igual).

**A divisão do dinheiro**
- Comissão da plataforma em tabela append-only com painel `/financeiro`
  (novo grant `financeiro/gerenciar`); comissão do grupo definida no perfil
  do grupo; o produtor fica com o resíduo. A divisão é **congelada na
  compra** e mostrada ao comprador: subtotal, plataforma, grupo, frete e
  impostos (linha informativa; nada é retido).
- Split via PSP só funciona entre contas Efí — sem conta, cai em silêncio
  para o ledger manual. Nunca bloqueia a venda.

**Frete em três formas**
- **Entrega na cidade**: valor do vendedor/grupo, válida no próprio município
  e nas cidades declaradas (nova tabela `entrega_local_cidade`, com picker).
  **Correios**: cotação real exige contrato; sem ele, estimativa
  determinística marcada como "estimado". **Retirada no local**: frete zero e
  sem restrição de cidade — é o que cobre perecível de quem mora longe.
- Frete fora da base de comissão; em venda de grupo o frete vai ao **grupo**,
  que é quem organiza a entrega.
- Perecível sem entrega viável sai do carrinho com aviso **antes** do Pix,
  não como erro depois.
- O selo de entrega do card anunciava Correios olhando só o flag do produto;
  agora é a disponibilidade real do anúncio (produto enviável ∧ opt-in de
  quem vende).

**Checkout por grupo**
- Itens de produtores diferentes do mesmo grupo viraram UMA compra, um Pix,
  um frete — o grupo entrega. O split reparte proporcionalmente entre os
  produtores, resíduo no último.

**Devolução e repasses (CDC art. 49)**
- Liberação do dinheiro: pedido só de perecível libera na entrega; qualquer
  item não-perecível segura por 7 dias (a janela de arrependimento conta do
  recebimento).
- `repasse` é um ledger append-only do que foi **pago**; a fila de pendências
  é derivada, então reembolso sai da fila sozinho. Pagamento manual sempre;
  Envio Pix da Efí quando ligado.
- Comprador pede devolução dentro da janela e **não existe recusa** — o
  art. 49 é potestativo. Silêncio do vendedor por 3 dias aceita sozinho, como
  SISTEMA, com reembolso integral incluindo frete. Abuso vira denúncia, mas o
  reembolso segue.

**UX e correções que o fluxo revelou**
- Comprar direto do anúncio ganhou endereço + escolha de frete — esse caminho
  gerava Pix **sem frete nenhum**, em silêncio. Anúncio pausado, fora de
  janela ou sem estoque agora trava o carrinho dizendo o motivo.
- O seletor de endereço nascia em "sem endereço", e sem endereço o frete era
  pulado calado. Agora default no primeiro endereço do comprador; "sem
  endereço" continua como escolha explícita.
- O bug do back-close que DESFAZIA navegação: o cleanup de um modal aberto
  chamava `history.back()` e engolia o `router.push` — era por isso que o
  link do produto em Compras feitas não abria. Regra que fica: modal
  registrado no back-close fecha **antes** de navegar.
- Lição do dia: gate por env com fallback silencioso (split sem conta Efí →
  ledger; Correios sem contrato → estimativa) é o que deixa construir o
  caminho inteiro antes de ter os contratos — o código não espera o cartório.

## 2026-07-29 (até a madrugada de 30) — a feirinha que abre e fecha
`commits f2f0792 e a55f9ba, misturados com o trabalho de pagamento/localização` ·
`o seed ainda sem commit`

**Horário de funcionamento no perfil**
- Pessoa e grupo agora definem **horário dos pedidos** e **horário das entregas**
  no próprio header do perfil, pelo mesmo lápis que já editava nome e bio. Vale
  nas três telas que mostram esse header (perfil, configurações do grupo e
  "Nosso perfil"), porque as três são o mesmo componente desde 24/07.
- O horário dos pedidos tem dentes: fora da janela os produtos daquele vendedor
  **somem da feirinha**, e dentro dela voltam. Sem horário definido aparecem
  sempre — quem não quiser pensar nisso não precisa.
- Modal de aviso antes de gravar o horário dos pedidos, porque a consequência
  (esconder os próprios produtos) não é óbvia olhando o formulário. Fecha com o
  botão voltar do celular, como todo o resto.
- O horário das entregas é informativo: aparece no perfil, não filtra nada.

**Dias da semana**
- As duas janelas passaram a aceitar dias: "seg a sex, 08:00 às 18:00",
  "qua e sáb", ou só os dias sem hora nenhuma (aí é o dia inteiro).
- Janela que atravessa a meia-noite pertence ao dia em que começou — sexta
  18:00–02:00 cobre a madrugada de sábado sem precisar marcar sábado. Detalhe
  pequeno que, errado, viraria um bug estranho de fim de semana.
- Anúncio de grupo segue a janela do grupo; anúncio pessoal, a da pessoa.

**Banco e seed**
- Colunas direto em `criacao_das_tabelas.sql` e no arquivo de diagrama, sem
  arquivo de migração; banco atualizado com SQL cirúrgico.
- Horários plausíveis no seed: Maria seg–sáb de manhã, Ana todo dia, a
  Associação em horário comercial — e José e a Rede **sem** horário, de
  propósito, para o caminho "não definido = sempre visível" seguir exercitado.

**O seed passou a achar o `.env.docker`**
- Ele só sabia carregar `.env.test` e `.env`. Agora `--env <nome>` carrega
  `.env.<nome>`, então `--env docker` usa o mesmo arquivo que o compose entrega
  ao container. Rodando fora do Docker ele reescreve `database:5432` →
  `localhost:5432` sozinho, porque esse host só existe dentro da rede do compose.
- Arquivo de env inexistente agora falha na hora, dizendo o caminho que
  procurou, em vez de virar um timeout de conexão oito segundos depois.

**O usuário meio-criado** (diagnóstico)
- Ana não logava: "Credenciais inválidas", mesmo com anúncios no ar e perfil
  normal na listagem. Ela existia em `usuario` e **não tinha linha em
  `usuario_password`** — e sem senha gravada não há login que preste.
- Como chegou nesse estado: um `seed | head` matou o processo no meio (o `head`
  fecha o pipe, o processo morre) entre o insert do usuário e o da senha. Como
  a idempotência do seed era só o email, toda re-execução dizia "já existe" e
  pulava o conserto: o estado quebrado era permanente por construção.
- O seed agora confere senha/nome/bio uma a uma e recria o que faltar.
- Lição do dia: idempotência por chave de existência não basta quando "criar" são
  quatro escritas sem transação. O que garante é conferir o resultado, não a chave.

## 2026-07-28 — instalar de verdade: o diagnóstico com evidência
`trabalho ainda sem commit`

- O "Instalar app" que só oferecia atalho: em vez de adivinhar, Chrome headless
  + DevTools Protocol (`getInstallabilityErrors`) rodado contra o túnel —
  **zero erros**, manifest limpo, service worker ativo. O app É instalável;
  o bloqueio é do lado do telefone (estado antigo da origem, ou navegador
  errado). Túnel novo criado para teste com origem limpa; `id` adicionado ao
  manifest. Galaxy A56 tem Play Services, então WebAPK funciona.
- Lição do dia: uma ferramenta de diagnóstico que responde "por quê" vale mais
  que três tentativas de correção às cegas.

## 2026-07-27 (até a madrugada de 28) — túnel, fabricação, e a onda das Finanças
`~40 arquivos sem commit ainda` · sessão longa, virou a noite

**App na internet (túnel) + PWA**
- `cloudflared` em túnel duplo (frontend + API), CORS e `allowedHosts`
  ajustados; instruções de QR e de celular na mesma rede.
- Crash pós-recreate do container ("Unknown argument accepted_at"): o client
  Prisma era regenerado *dentro do container* — mina que eu mesma plantei.
  Correção durável no Dockerfile dev: `prisma generate` a cada boot contra o
  schema montado. Recriar container ficou seguro para sempre.
- `sw.js` pass-through + registro só em https — pré-requisito de instalação
  sem risco de cache velho no dev.
- Remetente dos emails e issuer do 2FA renomeados para **Feirinha Top**
  (código + `SMTP_FROM` + template de env).

**Fabricação (o processamento do produto artesanal ganhou nome próprio)**
- Modal de criar: "+ fabricação", sem taxa de germinação/lote (dados de
  semente), fotos primeiro com carrossel estilo anúncio. F5 no meio não perde
  mais o modo (produtoId agora persiste).
- Modal e página de detalhe: campos de semente ocultos, todas as palavras
  "processamento" viram "fabricação" quando é de produto artesanal.
- Upload de fotos paralelizado (3 em voo): criar produto artesanal com N fotos
  caiu de ~soma para ~a mais lenta.

**Lightbox global**
- Clicar em foto de QUALQUER carrossel abre a imagem inteira; voltar fecha.
  Um componente só, por delegação de clique — cobre carrosséis futuros de graça.

**Voltar (o bug dos dois fechamentos)**
- Modais de "+ foto", "+ anotação", "+ gasto" e YouTube fechavam JUNTO com o
  card de detalhe: dois sistemas de popstate brigando pelo mesmo evento.
  Regra de cessão: a cadeia manual agora cede a vez quando o topo da pilha é
  de outro dono. Fechar virou uma camada por toque, sempre.
- Fechar o último modal devolve a lista à mesma planta/produto de onde saiu.
- YouTube virou modal de verdade (era formulário inline).

**Minhas Finanças — a tela inteira repensada**
- Fotos: nova tabela `atividade_financeira_imagem`; "+ Atividade" aceita fotos
  primeiro (upload imediato, anexo adiado ao 1º lançamento); modais de editar
  lançamento e de renomear atividade adicionam/removem fotos; validador Joi
  engolia `imagem_ids` em silêncio — descoberto por smoke test, não por sorte.
- Cards no padrão dos de planta (fundo, raio, padding) com o MESMO carrossel;
  fotos por linha vêm do produto artesanal ou das plantas da espécie (backend
  agrega até 8).
- Lista única ordenada: espécies, produtos artesanais e atividades intercalados
  por Gastos | Saldo | Ganhos (asc/desc), com desempate determinístico.
  Barra de saldo no meio, espelhando a linha de totais.
- "+ gasto" e valores de gasto em vermelho semântico (eram verdes — errado);
  "+ Ganho" fixado no verde mesmo sob a lente âmbar do grupo.
- Botões dos cards de detalhe em negrito.

## 2026-07-24 — PerfilHeader: identidade num componente só
`41 arquivos · +1.506 / −755` · commit `366e538`

- `PerfilHeader`: avatar + nome + @slug + bio com lápis de edição inline, usado
  por AtualizarGrupo, AtualizarPerfil e GrupoPublico — as três telas passaram a
  ser a mesma coisa. De quebra, corrigiu o header invisível do GrupoPublico
  (ficou preso num slot que já não existia).
- Contatos no header: WhatsApp (link wa.me), redes sociais e UM endereço de
  exibição, cada um com toggle público/privado + modal de confirmação ao tornar
  público. Colunas `publico`/`principal` no banco; o perfil público só serve o
  que foi explicitamente marcado.
- `horario` no endereço ("Sáb, 6h às 12h") — provavelmente o campo que os
  agricultores mais vão usar: onde e quando encontrar.
- AtualizarGrupo reordenado: Membros no topo, "Outros dados" no fim; seções de
  contato removidas (moraram pro header).

## 2026-07-23 — sobre olhar
`docs`

- `ON_LOOKING.md`: olhar o app imaginando quem vai usar não é tempo perdido —
  é a metade do trabalho que não aparece no diff. A pergunta certa é se o olhar
  *descarrega ou gira em falso*; o que converte um no outro é captura.
- Restyle do AtualizarGrupo: título no padrão das outras abas, cards sem borda,
  divisores ── Título ──, margens alinhadas ao conteúdo dos cards.

## 2026-07-21 — títulos fixos em todo lugar
`docs + frontend`

- O título de cada tela virou a faixa fixa sob o menu (sempre visível, sem
  versão grande rolável) — todas as telas, incluindo /perfil e /grupos.
- `ON_THE_LIST.md`: o "dois anos" de curso + CNPJ + contabilidade + parcerias
  não é uma corrente — são relógios diferentes correndo em paralelo. Lista é
  mapa, não dívida.

## 2026-07-19 — grupos como identidade pública, aprovação com dentes
`57 arquivos · +2.337 / −206` · commits `0d0db49`, `fcf7ffa`, `f348470`

**Permissões de grupo — o bug que travava o trabalho coletivo**
- Adicionar foto a um anúncio do grupo devolvia `403` para qualquer membro que
  não fosse quem criou o anúncio. A checagem comparava só `usuario_vendedor_id`.
  Agora anúncios do grupo são geridos coletivamente por quem tem
  `produtos / gerenciar` — espelhando a regra que já valia para plantas.
  Atinge as seis rotas de mutação (editar, fotos, capa).
- Quem tem `produtos / visualizar` passa a **ver** a fila de aprovação. Aprovar
  continua exigindo `aprovar`: a separação de responsabilidades ficou na ação,
  não na visão dela.

**Identidade pública dos grupos**
- Página pública do grupo em `/g/:slug` — o equivalente do `/u/:slug` de pessoa.
  Endpoint sem autenticação, servindo só o subconjunto público (nome, bio, logo,
  vitrine). CNPJ, PIX, endereços e lista de membros seguem atrás de `/auth`.
- Card de produto credita o grupo abaixo do vendedor, no âmbar do contexto de
  grupo, com link para a página pública.
- Perfil de pessoa mostra os grupos sob os quais ela vende — derivado dos
  anúncios publicados, **não** da tabela de membros: um anúncio no ar já
  credita o grupo publicamente, então isso não expõe nada novo. Quem só é
  membro (sem anúncios) não aparece.

**Fluxo de aprovação**
- Qualquer edição em anúncio de grupo devolve o anúncio para a fila. O que o
  grupo aprovou deixou de ser o que iria ao ar. Vale inclusive para quem aprovou.
- Modal de confirmação antes de aprovar; botão "voltar" fecha o modal.

**Auditoria (`produto_evento`)**
- Nova tabela append-only: schema Prisma, `criacao_das_tabelas.sql` e banco em
  produção (SQL cirúrgico idempotente, sem `db push`).
- O histórico era *reconstruído* do estado atual, então edições feitas no lugar
  não deixavam rastro — ativar/desativar, destaque, campos de variante,
  desvincular produção, trocar a capa. E limpar `aprovado_em` apagava o registro
  de que o anúncio já tinha sido aprovado. Agora isso é gravado como evento.
- O histórico derivado continua ativo, então anúncios antigos mantêm o passado.

**Variantes e UX de compra**
- Preço no card passa a nomear o **pacote**, não só a unidade: `R$ 7,00 / 500 g`
  em vez de `R$ 7,00 / g` — que lia como preço por grama. No card multi-variante
  o pacote mostrado é o da variante mais barata, que é a que `preco_min` indica.
- Card com variantes ganhou o mesmo seletor dos demais; tocar abre um modal que
  lista cada pacote com seu próprio contador. O número no card soma as variantes.
- Aviso no topo agora aparece também ao diminuir e ao remover, não só ao somar.

**Navegação e leitura**
- Títulos fixos abaixo do menu em nove telas (componente `TituloSticky`).
- Voltar de um plantio/colheita/processamento devolve a pessoa ao card de onde
  saiu; a Feirinha guarda a posição de rolagem ao trocar de aba e ao sair da rota.
- Etiquetas de acesso por tela ("Você pode gerenciar" / "Você pode visualizar"),
  fixadas no canto superior direito.
- Swipe lateral em Mercado passou a incluir "Aprovar Anúncios", que ficava
  inalcançável; o gesto lembra em que sub-aba você estava.
- Logout volta para a tela de login — a navegação existia mas era desfeita por
  uma limpeza de histórico do modal de confirmação.

**Correções de dados / seed**
- Nomes populares faltando em Finanças (`Brassica oleracea` aparecia como
  binômio latino). Causa: `seedNomesPopulares` rodava **antes** de
  `seedGrupoLens`, então as espécies do grupo ainda não existiam. Corrigido o
  ordenamento e completado o mapa.
- Grupo semeado sem `username_slug`, o que deixaria o link do grupo inerte.

---

## 2026-07-17 — o contexto de grupo passa a funcionar de ponta a ponta
`54 arquivos · +1.977 / −168` · commits `d928fe2`, `325752d`

- "Lente" de grupo: alternar entre agir como você e agir como o grupo, com
  persistência, header `x-grupo-contexto` e tingimento âmbar em todo o app.
- `GrupoContexto` store, seletor de identidade no topo, faixa "Atuando como".
- Mercado, Minhas Plantas e Finanças passam a ler e escrever pela lente.
- Suíte `grupoLens.test.ts` (245 linhas) cobrindo o comportamento.
- Bateria de testes voltou ao verde (`tests/setup.ts` reescrito).

## 2026-07-16 — documentação sobre sustentar o projeto
`6 arquivos · +336` · commit `905faa4`

- `ON_MAINTAINING_IT`, `ON_SAYING_NEXT_YEAR`, `ON_THE_GRIND`, `ON_THE_PACE`.
- Dia de escrita, não de código. Fica registrado como trabalho.

## 2026-07-15 — sobre culpa e descanso
`3 arquivos · +142` · commit `448256f`

- `ON_THE_RIGHT_TO_REST`, `ON_WASTED_TIME`.

## 2026-07-14 — Minhas Finanças reorganizado
`55 arquivos · +2.989 / −4.078` · commits `24327ae`, `c271176`

- Entradas de gastos e ganhos, saldo por espécie, edição inline.
- `GastosResumo.test.ts` (306 linhas) e limpeza grande de testes antigos —
  o saldo negativo de linhas é remoção de código morto.

## 2026-07-13 — decisões registradas
`5 arquivos · +245` · commit `205e91c`

- `DECISION_LOG.md`, `CONCLUSIONS.md`, `ON_THE_HURRY.md`.

## 2026-07-12 — estratégia de entrega e refatoração do shell
`14 arquivos · +1.443 / −742` · commits `e922bfb`, `9e107ff`, `bcbb1ba`

- `DELIVERY_ROADMAP` reescrito; caminho mais leve definido.
- `App.vue` e `MinhasPlantas.vue` reestruturados (525 linhas mexidas) — é daqui
  que vem o shell flex que segura menu no topo e barra embaixo.

## 2026-07-09 — validação de MVP com quem planta
`6 arquivos · +858 / −18` · commits `5bee212`, `b7e7c18`, `0f24fad`

- `MVP_VALIDATION_STRATEGY`, cronograma de entrega, notas de aproximação
  com agricultores.

## 2026-07-08 — PWA e dúvidas de MVP
`37 arquivos · +1.612 / −40` · commits `7a1a879`, `8c64056`

- `manifest.webmanifest`, ícones, app instalável.
- `AtualizarGrupo` e `MeusGrupos` ganham corpo (224 e 80 linhas).

## 2026-07-06 — área deslogada
`26 arquivos · +1.068 / −102` · commits `1a22e3a`, `cdf909f`

- Vitrine pública para quem não tem conta: `PublicUsuarios`, `PublicProdutos`,
  perfil público de vendedor, abas na tela de login.
- Ícones dos menus e ajustes em Minhas Finanças.

## 2026-07-01 — madrugada
`15 arquivos · +635 / −101` · commit `2daf88e`

---

## Antes disso

`git log --since="2026-06-01" --date=short --pretty=format:"%ad %s"` cobre o
resto. Junho terminou com produto artesanal e o fluxo de adicionar anúncio
(`601566b`, `f74f7cf`, 29/06).
