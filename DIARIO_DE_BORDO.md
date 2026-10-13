# Diário de bordo

O que foi entregue, dia a dia. Mais recente primeiro.

Este arquivo existe porque o trabalho de um dia raramente *parece* muito quando
o dia acaba — boa parte dele é invisível de fora (uma regra de permissão, uma
tabela de auditoria, um bug de ordenação no seed). O histórico do git guarda os
commits; este arquivo guarda o que eles significam.

**Como manter:** ao final de um dia de trabalho, acrescente uma seção no topo.
Nas sessões com o agente, o agente atualiza este arquivo antes de encerrar o
dia (regra guardada na memória dele desde 2026-10-10).
Registre o que passou a funcionar, não os arquivos que mudaram — o git já sabe
os arquivos. Se um dia foi de diagnóstico e não de código, registre isso também:
descobrir *por que* algo quebra é entrega.

Números de arquivos/linhas vêm de `git log --shortstat` e servem só de escala,
nunca de mérito. Um dia de 40 linhas pode valer mais que um de 2.000.

---

## 2026-10-12 — Sem PSP: a Efí sai; reembolso da postagem; cards de entrega; Dicas de cultivo sai
`sem commit ainda` · API (compraService, grupoRepasseService, controllers, 3 migrações), front (Mercado, MinhasPlantas, RiscoZarcEspecie, OQuePlantar, AdminFinanceiro, RepassesGrupo), docs (D61–D63)

Dia de **tirar e arrumar**, andando o sistema como usuária: três decisões de
produto (D61 a D63), duas funcionalidades inteiras removidas, uma nova com
teste, três migrações de banco e uma dúzia de ajustes de tela. A API ficou
no ar o dia todo. Agrupado por tema, não pela ordem em que aconteceu.

### Decisões e remoções

- **Efí removida: a plataforma não intermedeia dinheiro (D61).** A pedido da
  operadora, saiu do código toda a integração com a Efí — cobrança Pix
  dinâmica, split nativo, envio de Pix, reembolso pelo PSP, webhook, sandbox
  `EFI_FAKE` com o botão "Simular pagamento" — e, com ela, a fila de
  **repasses da plataforma** no `/financeiro` (não há o que repassar quando o
  dinheiro cai direto na conta de quem vende). O Pix manual deixou de ser um
  modo atrás de `PAGAMENTO_MANUAL` e virou o único: BR Code estático para a
  chave do vendedor/grupo, comprovante do comprador, baixa pelo vendedor. A
  única confirmação de Pix recebido pela plataforma é a da mensalidade de
  quem vende. Banco: caem `usuario.efi_conta`, `grupo.efi_conta` e
  `pagamento_pix.split_config_id` (`migracao_2026-10-12_remocao_efi.sql`,
  aplicada na dev; `criacao_das_tabelas.sql` conferido). Env: as 11 `EFI_*`
  e a `PAGAMENTO_MANUAL` saíram dos arquivos de exemplo. Docs:
  `EFI_SANDBOX.md` virou `API/REGRAS_DO_MARKETPLACE.md` (só as regras que
  não dependem de provedor); `PAGAMENTO_MANUAL.md`, `MONETIZACAO.md`,
  `ARCHITECTURE.md`, `RESPONSABILIDADE_LEGAL_PLATAFORMA.md` e os termos
  atualizados. Testes: as suítes que mockavam a Efí passaram a dar a baixa
  direto; `repasseService.test.ts` virou `liberacaoPrevista.test.ts` (só o
  relógio do CDC); os testes de webhook e de simulação saíram.
- **Quem pagou a postagem nos Correios, e o reembolso pelo grupo (D62).**
  Na baixa da postagem de uma venda de grupo (fila de Entregas e workflow de
  Vendas feitas) entrou a pergunta "Quem pagou a postagem?": do meu bolso ou
  dinheiro do grupo. "Do bolso" vira pendência de reembolso em Repasses do
  grupo (papel entrega, valor = o que foi pago no balcão, favorecido = quem
  deu a baixa; a linha aparece como "Reembolso da postagem"); "dinheiro do
  grupo" não gera nada. O Histórico de entregas mostra a resposta numa tag
  no card, soma o reembolso em "a repassar" e ganhou chips para filtrar por
  quem pagou. Venda pessoal não pergunta. Banco: `compra.frete_custo_pago_por`
  (`migracao_2026-10-12_postagem_pago_por.sql`, aplicada na dev). Teste
  novo: `grupoRepassePostagem.test.ts`.
- **Dicas de cultivo removidas (D63).** Saíram a tela do perfil da espécie
  e sua sub-aba em Plantas, as dicas por espécie, a discussão botânica, o
  revisor botânico (grant de plataforma, flag no login, script de concessão)
  e o link "ver perfil da espécie" no card da planta. Banco: caem
  `especie_dicas_cultivo`, `botanical_discussao` e a funcionalidade
  `revisor_botanico` (`migracao_2026-10-12_remocao_dicas_cultivo.sql`,
  aplicada na dev; `criacao_das_tabelas.sql` conferido). A unificação de
  espécies deixou de mover essas tabelas. Docs: Explicador, Arquitetura,
  Permissões, Jornadas (E6 riscada) e a política de conhecimento tradicional
  (arquivo removido; a posição fica no D63). Testes das duas suítes
  removidas; a suíte de unificação e a da matriz de grants ajustadas.

### Vendas feitas

- **Título de Vendas feitas segue a lente.** Sob a lente do grupo a faixa
  diz "Nossas Vendas"; sem lente, "Minhas Vendas" — mesmo idioma de
  "Compras do grupo / Minhas Compras" e "Anúncios do grupo / Meus anúncios".
- **Um status por linha.** Os chips de status abaixo do título (Todos, Pago,
  Separado…) deixaram de embaralhar em nuvem e passam a descer um por linha,
  lidos como lista. Só nessa tela; as outras linhas de chips (Mercado,
  Compras, Entregas) continuam como estavam.
- **Chip "Sem nota fiscal".** Logo abaixo de "Com nota fiscal": lista as
  vendas em que a nota é exigida pela regra do servidor e ainda não foi
  anexada — só pedidos vivos (pago em diante); cancelado e reembolsado não
  entram. Mesma regra do aviso 🧾 da fileira do workflow. Chip em amarelo,
  como "Aguardando comprovante": é trabalho pendente.
- Os cinco chips do caminho da venda ganharam número: 1. Comprovante
  recebido, 2. Pagamento confirmado, 3. Separado, 4. Conferido,
  5. Entregue. O número diz em que passo a venda está sem a pessoa ter que
  decorar a sequência.
- **Foto da conferência no card de venda, no desenho do comprovante.** Antes
  era uma miniatura de 96px com um link que abria em outra aba. Agora segue
  o comprovante aberto logo acima: título "Conferência" centrado, linhas
  "Foto do pedido", "Data da conferência" e "Conferido por", imagem centrada
  com teto de 320px e toque para ampliar no lightbox do app. O card do
  comprador continua com a miniatura de antes.
- **Reembolsar por último, no desenho do WhatsApp.** O botão "Reembolsar"
  saiu da linha pequena ao lado de "Aceitar devolução" e foi para o fim do
  card de venda, sozinho e centrado, no mesmo tamanho e estilo do botão de
  conversar, só que em vermelho. "Conversar com o comprador" virou
  "Conversar com o cliente".
- **Modal de reembolso (Vendas feitas) sem o campo de E2E.** O campo
  "Identificador Pix (E2E) — opcional" e sua explicação saíram do modal de
  reembolsar / aceitar devolução. Fica só o comprovante da transferência. O
  servidor continua aceitando o reembolso sem E2E; o card do comprador só
  mostra a linha "Identificador Pix" quando há um (vindo do comprovante).
- **Modal "Confirmar etapa?" da conferência.** O botão "Tirar foto do
  pedido" ficou no desenho do "Pagar com PIX" (fundo preto, borda e letras
  azuis), centrado e com 20px de ar em cima. Os botões Cancelar / Sim,
  confirmar ganharam 20px de ar e ficaram espalhados na linha
  (space-around). O aviso da foto diz "protege você caso o cliente aja de
  má fé" em vez de "em caso de disputa".
- **Nota fiscal saiu do modal de baixa da entrega.** Ao registrar a entrega
  (Delivery, Correios ou retirada) o modal "Confirmar entrega?" não mostra
  mais o bloco de anexar nota nem o aviso de nota exigida. A nota continua
  em Vendas feitas (bloco 🧾 de cada venda) e o aviso de pendência no topo
  de Entregas pendentes passou a apontar só para lá. O servidor continua
  registrando `entregue_sem_nota` quando for o caso.
- **Período de Vendas feitas pela última alteração.** O filtro de período
  (7 dias, 30 dias, Tudo, intervalo) passou a olhar a data do evento mais
  recente da linha do tempo do pedido (pagamento, separação, conferência,
  entrega, reembolso, cancelamento…), e não mais a data do pagamento ou da
  criação. Uma venda antiga que foi entregue ontem aparece nos "7 dias".
  Compras feitas continua pela data da compra.

### Entregas e Correios

- **Valor pago nos Correios com máscara de centavos.** O campo "Quanto
  você pagou nos Correios?" dos dois modais de baixa da postagem (fila de
  Entregas pendentes e workflow do card de venda) trocou o campo numérico
  cru pelo mesmo campo com máscara dos preços do anúncio: sempre vírgula e
  duas casas, preenchido pela direita ("1250" → 12,50), prefixo "R$" e
  teclado numérico no celular. O `InputDecimalMascara` ganhou a prop `size`
  para caber no modal pequeno da fila.
- **Valor pago nos Correios: teclado numérico, sem +/-.** Nos dois modais
  de baixa (Entregas pendentes e Vendas feitas) o campo abre o teclado de
  números no celular e perdeu os botões de mais/menos.
- **Recibo dos Correios nos cards de compra e de venda.** O comprovante da
  postagem aparece abaixo do bloco "Pagamento", no mesmo visor dos
  comprovantes (título "Correios", data do envio, imagem centrada com toque
  para ampliar; PDF vira botão de baixar). Sem linha de estado: recibo não
  passa por conferência. O pedido passou a trazer o recibo no campo
  `frete.comprovante`, e o comprador ganhou permissão de abrir o arquivo
  (antes só quem entrega). Ao anexar o recibo no modal de Vendas feitas o
  card já mostra a imagem sem recarregar.
- Verificado que `criacao_das_tabelas.sql` está fiel à dev (script
  `check-schema-sql.sh`: schema idêntico, seeds conferem).
- **Código de rastreio dos Correios, copiável.** Nos cards de Compras
  feitas, Vendas feitas e Histórico de entregas, o bloco ganhou o título
  "Código de rastreio dos Correios" (mesmo desenho de "Endereço de entrega")
  e, abaixo, o código em azul, monoespaçado, com o ícone padrão de copiar ao
  lado: o código inteiro é o botão, tocar copia e avisa. Antes o histórico
  mostrava "Rastreio: AA…" em texto corrido, sem como copiar no celular. À
  direita, na mesma linha (flex, space-between), o link "Site dos Correios"
  em duas linhas abre a página de rastreamento com o código preenchido.
- **Card do Histórico de entregas em blocos com título centrado.** O card
  passou a ter títulos centrados, no desenho dos outros títulos de bloco:
  "Tipo de entrega", "Valor pago pela entrega" (Correios: frete cobrado do
  comprador e o pago no balcão, com a tag de quem pagou; Delivery: o frete a
  repassar a quem entregou; retirada não tem o bloco), "Endereço da
  entrega", "Código de rastreio dos Correios", "Itens da entrega", "Histórico da entrega"
  (separado, conferido, postado/entregue, com quem e quando) e "Comprovante
  dos Correios" (o visor, o botão de anexar ou "Sem comprovante anexado").
  A data da baixa saiu da linha do tipo e ficou só no histórico. Títulos e
  conteúdo centrados; só a lista de itens mantém nome à esquerda e
  quantidade à direita. Cada título com 30px de ar acima.
- **Cards do Histórico de entregas colapsáveis.** Cada card abre fechado,
  mostrando só quem comprou, o tipo de entrega, a data da baixa e o chevron;
  tocar no cabeçalho abre os blocos (tipo, valor, endereço, rastreio, itens,
  histórico, comprovante), tocar de novo fecha. O Back do celular fecha os
  cards abertos antes de sair da aba, como em Compras e Vendas feitas.
- **Histórico de entregas: chips um por linha.** As três fileiras de chips
  da tela (método, quem pagou a postagem, entregador) passaram a descer um
  chip por linha, como lista — o mesmo desenho dos status de Vendas feitas.
  A fila de Entregas pendentes continua como estava. O chip que abre cada
  fileira diz o que abrange ("Todos os tipos de entrega", "Todos os tipos de
  pagamento", "Todos os entregadores") e tem 30px de ar acima.
- **"Conversar com o cliente" no card de registrar a entrega.** O card da
  fila de Entregas pendentes ganhou o botão de WhatsApp do card de Vendas
  feitas (azul, com o ícone), abaixo do endereço: abre a conversa com quem
  comprou com o pedido já no texto ("Sobre a entrega do seu pedido de R$ X
  (data)"). A API passou a devolver na fila o número de quem comprou e o
  total do pedido; sem número o botão não aparece.

### Geral

- **"Delivery" no app inteiro.** A entrega feita pelo próprio vendedor
  deixou de se chamar "Entrega local" / "Entrega na cidade" / "Entrega pelo
  vendedor" nas telas e passa a ser "Delivery": opção do checkout, linha
  "Entrega" dos cards de compra e venda, chips de Entregas pendentes e do
  histórico, card de Frete e extrato em Finanças, seção de perfil e de
  grupo ("Faço Delivery", "Taxa do Delivery"), textos de permissão
  (entregar/gerenciar) e mensagens do servidor. Nomes de campo e
  identificadores (`entrega_local`, `frete_metodo = 'local'`) não mudaram.
- **Toda aba do Mercado abre com dados de agora.** Ao selecionar qualquer
  sub-aba (Produtos, Compras, Anúncios, Vendas, Aprovar, Entregas,
  Histórico) a lista é buscada de novo no servidor. Fechava três buracos:
  voltar para Produtos não recarregava; os botões Comprar / Vender de baixo
  só recarregavam quando a sub-aba lembrada era a padrão (cair em Vendas ou
  Entregas mostrava a lista da visita anterior); e tocar na aba já aberta
  não fazia nada — agora recarrega (puxar para atualizar, sem gesto).

### ZARC

- **Risco ZARC X tempo: dropdowns fecham no Back; O que plantar com o
  mesmo layout de solo e manejo.** Na tela Risco ZARC X tempo, os dropdowns
  de espécie e de safra entraram na pilha do botão voltar: com um aberto, o
  Back do celular fecha o dropdown em vez de sair da tela. Em O que plantar,
  "Tipo de solo" e "Manejo" deixaram de ser dois dropdowns e passaram a usar
  o layout das combinações do Risco ZARC X tempo: uma opção por linha (duas
  colunas no desktop), escolha única, com a cor do solo ao lado (âmbar,
  verde, azul — as mesmas das linhas do gráfico). "Qualquer" continua
  disponível nos dois. As combinações do Risco ZARC X tempo e as opções de O
  que plantar ganharam bullet points: círculo que fica azul (a cor de ação)
  quando marcado — no ZARC continua multi-seleção, só a caixa quadrada virou
  ponto.
- **Back do celular nas ferramentas do ZARC volta ao hub.** Em Risco ZARC X
  tempo e em Risco ZARC das espécies, o botão voltar do celular (e o "←
  Voltar" da tela) leva sempre à tela que escolhe entre as duas ferramentas
  (/zarc), em vez de ao que estiver antes no histórico. Dropdown ou modal
  aberto fecha primeiro, um por Back, como no resto do app. Composable novo
  `utils/voltarPara.ts` (marcador no histórico + replace para o destino).
- **Risco ZARC X tempo: solo depois manejo, como em Risco ZARC das
  espécies.** As seis combinações marcáveis saíram; no lugar, duas listas de
  escolha única com bullets azuis — "Tipo de solo" (Qualquer, Arenoso,
  Médio, Argiloso, com a cor da linha ao lado) e, abaixo, "Manejo"
  (Qualquer, Sequeiro, Irrigado). O gráfico desenha o produto das duas
  escolhas: "Qualquer" nos dois mostra as seis linhas; solo + manejo
  definidos, uma só. O aviso "Sem dados ZARC para esta seleção" continua.

## 2026-10-11 — produção com tipo único (D60); chat interno removido, conversa do pedido pelo WhatsApp (D59); link antigo do grupo volta a abrir; cards de pedido alinhados
`1530ed7` · migração `remocao_do_chat` · `compraService.ts`, `EnderecoObrigatorioModal.vue`, `Mercado.vue`, `grupoService.ts`, `previaLinkService.ts`, `GrupoPublico.vue`, `Login.vue`

- **Produção com tipo único (D60).** Saiu o seletor plantio / colheita /
  fabricação do "+ atividade" — a usuária viu que as pessoas se atrapalhariam
  com os três. Tudo é "Produção": no banco (`tipo` só aceita `producao`,
  migração aplicada na dev com 63 linhas), na API (validação e rótulos), na
  tela de criação (data, quantidade, tempo, lote, origem, descrição, fotos),
  no detalhe, na aba da planta ("Produções") e na proveniência dos cards
  ("Ver produção", ícone de folha). Taxa de germinação e tipo de fabricação
  saíram do cadastro (ficam editáveis só onde já existiam). ZARC saiu do
  detalhe da atividade (continua em "O que plantar"). Testes da API e do
  front ajustados (177 + 73 passam).
- Em Minhas plantas (e na lista/detalhe que ela usa), a palavra "atividade"
  virou "produção" em todos os textos da tela: título da seção, "+ produção",
  vazios, avisos, confirmações e "+ produção derivada".
- **Chat interno removido (D59).** Decisão da usuária ao ler o diagnóstico:
  o mensageiro era engenharia demais para quem não vai usar (10 conversas e
  9 mensagens em 33 contas na dev; a pré-venda já ia pelo WhatsApp). Saíram
  `ChatModal`/`ChatIcon`/`ChatStore`, as 8 rotas `/auth/conversas*`,
  `chatService`, o evento `mensagem` do SSE, as tabelas `conversa`/`mensagem`
  e as colunas da denúncia que citavam mensagem (migração aplicada na dev;
  SQL canônico conferido pelo `check-schema-sql.sh`, que também ganhou o
  índice `idx_usuario_exclusao_pendente` de ontem, esquecido no arquivo).
- **WhatsApp obrigatório para comprar.** A porta do carrinho agora pede o
  WhatsApp junto do endereço quando a pessoa não tem número (modal com as
  duas partes, título conforme o que falta); o botão "Pagar com PIX" fica
  desativado sem número; o servidor recusa a compra
  (`assertCompradorTemWhatsapp`, também em compra pelo grupo). O número é
  privado e só circula dentro do pedido.
- **Conversa do pedido pelo WhatsApp.** O pedido carrega o número de cada
  lado (`contato_whatsapp_vendedor`: número público do grupo ou o de quem
  vende; `contato_whatsapp_comprador`); "Conversar com o vendedor/comprador"
  abre o wa.me com o texto do pedido. Vendedor sem número: sem botão
  (pendência: exigir número de quem vende ao anunciar). O card de produto só
  mostra "Falar no WhatsApp" quando há número público.
- Porta do carrinho refeita com UM botão só ("Cadastrar WhatsApp e
  endereço"; a usuária: "as pessoas não vão clicar nos 2 botões"): grava na
  ordem WhatsApp → endereço, com a confirmação por extenso listando os dois.
  Campos em bloco compacto logo abaixo do título. Teclado do celular: o
  cartão fica ancorado no TOPO (no navegador do Instagram a página não
  encolhe com o teclado aberto e o campo ficava atrás do teclado — foto das
  16:55) e, pelo `visualViewport`, sobe o que for preciso para o campo em
  foco aparecer acima do teclado. 7 testes.
- Modal "Pagamento PIX": cada pagamento virou o mesmo cartão de Minhas
  Compras (vendedor + status, resumo, endereço de entrega, lista com a
  entrega e os itens, total a pagar, divisão) com o QR, o copia e cola e o
  comprovante logo abaixo — o que se vê ao pagar é o que se reencontra na aba.
- Comprovante enviado → o app fecha o Pix e o carrinho e vai para Minhas
  Compras com o card daquele pedido aberto e rolado para a vista. Com mais de
  um Pix na tela (um por vendedor) só sai quando todos têm comprovante.
- Usuários de teste (`createUserWithPassword`) e do seed nascem com WhatsApp;
  4 testes novos do modal, 1 da regra no checkout. Suítes de compra, denúncia
  e notificação passam; ficam 4 falhas ANTERIORES a hoje em `auth.test.ts`
  (exclusão imediata × carência de 30 dias do D57) e `notificacaoDestino`
  (URL de repasse com `?face=&lote=`) — não são deste trabalho.

- **"Grupo não encontrado" ao abrir o link da bio do Instagram.** Causa: a bio
  aponta para `/g/associacao-feirinha-da-esquina`, mas o @ do grupo foi
  trocado na véspera (passou por `feirinha-muito-top` e ficou
  `feirinha-da-esquina`); o link espalhado ficou órfão. Não era o navegador do
  Instagram: o mesmo link falhava em qualquer lugar.
- **Conserto:** um @ antigo passa a resolver pelo histórico
  (`grupo_username_slug`, que já existia para auditoria). A API devolve o
  grupo com o @ atual, a página `/g/` troca o endereço da barra pelo atual
  (mantendo utm/produto) e a prévia do WhatsApp/Instagram já sai com o link
  certo. Quem tem o @ hoje sempre ganha de quem já o teve. 3 testes novos.
- Pendência da usuária: trocar o link da bio para `/g/feirinha-da-esquina`
  (o antigo continua funcionando, mas o atual é o que vale).
- **Carrinho:** o botão por vendedor passou de "Finalizar com PIX" para
  "Pagar com PIX" (mesmo nome do botão que reabre o Pix em Compras). Saíram
  o "Total geral" e o aviso do CDC do rodapé do carrinho; o aviso de
  arrependimento/perecíveis continua na confirmação de frete, antes de gerar
  o Pix.
- Menu de baixo do Mercado: "Compra" e "Venda" viraram "Comprar" e "Vender"
  (verbo no infinitivo, como os outros CTAs).
- Título da aba de compras: "Compras feitas" virou "Minhas Compras" (sob a
  lente do grupo continua "Compras do grupo").
- Card do pedido em Minhas Compras, aberto: saiu a linha "Vendedor: …" (o
  nome já é o título); a quantidade dos itens perdeu a unidade; a entrega
  virou a primeira linha da própria lista ("Entrega · tipo · valor", sem emoji, antes dos itens); o
  endereço ganhou o título em negrito "Endereço de entrega" (é o do
  comprador, escolhido no checkout — a usuária pediu "do vendedor", mas o
  dado é o de entrega; o endereço do vendedor não vem no pedido).
- Vendas feitas: a tag do Pix manual com comprovante anexado passou de
  "comprovante enviado" para "comprovante recebido" (o verbo do lado de quem
  vende); o filtro de status acompanha. Minhas Compras continua "enviado".
- Card de Vendas feitas alinhado ao de Minhas Compras: "Endereço de
  entrega" em negrito, linha "Entrega" antes dos itens, quantidade sem
  unidade, divisão do pagamento ("Para onde vai o dinheiro"), comprovantes
  do Pix abertos e centrados antes do reembolso, foto da conferência, e no
  rodapé os dois botões grandes (Conversar com o comprador · Linha do tempo
  do pedido — o modal de auditoria) com o Cancelar sozinho no fim. O link
  "🕓 Ver histórico do pedido" virou esse botão.
- Botões do card de Vendas no padrão dos demais: "Confirmar pagamento
  recebido" (verde) e "Comprovante não confere" (vermelho, 25px acima) no
  esquema do "Pagar com PIX"; "Cancelar pedido" e "Conversar com o
  comprador" no estilo do "Linha do tempo do pedido", cada um na sua cor.
  "Denunciar comprador" virou um botão só, por último no card, no estilo do
  "Cancelar pedido" e com o símbolo de denúncia do card de produto no
  lugar do emoji.

- Na aba Entrar, o botão **Criar Nova Conta** deixou de ser o botão cinza de
  largura total e passou a ter o mesmo esquema do **Entrar**: borda e letras
  azuis (info ghost), fundo preto, largura do texto, centrado. Os dois CTAs da
  tela agora seguem a mesma convenção dos CTAs do Mercado (`.cta-pix`).
- "Esqueceu sua senha?" e os links do rodapé (Política de privacidade,
  Termos de uso) passaram para o mesmo azul `info` do botão Entrar: na tela
  de login, azul agora quer dizer "dá para clicar", sem exceção.

## 2026-10-10 — termos e política redigidos; apagar a conta ganha 30 dias, retenção e trilha (D57)
`sem commit ainda` · migrações `exclusao_de_conta_30_dias`, `conta_anterior`,
`conta_exclusao_historico` · novos `contaExclusaoService`,
`contaAnteriorService`, `contaExclusaoHistoricoService`, `ContaEmExclusao.vue`

- Começou como "o que falta para o botão do Google funcionar" (resposta:
  só configuração — ID do cliente nos dois `.env.docker`, usuários de teste;
  a política de privacidade só é exigida ao publicar o app) e virou o dia dos
  **textos legais**: Termos de Uso e Política de Privacidade reescritos a
  partir do código como está (Pix manual com recusa e quarentena, nota que
  avisa e não trava, repasse com dia do grupo, PostHog mínimo, Turnstile),
  morando em `frontend/src/legal/*.txt`. A página pública mostra o texto
  "em revisão" enquanto nada está publicado; `/admin/termos` ganhou "Carregar
  texto redigido" e trava o Publicar enquanto houver campo entre colchetes.
- **D57 — apagar a conta tem 30 dias de arrependimento.** O pedido
  desconecta, tira os anúncios da vitrine e avisa por e-mail; entrar de novo
  leva à tela "Manter minha conta"; a varredura diária apaga ao fim da
  carência. **Dados fiscais ficam 6 anos** (retrato final em
  `cadastro_fiscal_historico`; a coluna viva do CPF é zerada para a pessoa
  poder se cadastrar de novo), **logs de acesso e auditoria, 2 anos**.
- **Mesmo CPF, conta nova, sem herança automática**: a moderação vê o aviso
  na fila de identidades e só vincula o histórico depois de aprovar o
  documento. **Trilha própria** de pedido/cancelamento/execução/retenção/
  vínculo/purga, com ator e IP, fora da poda de logs, com botão "Histórico de
  exclusão e recuperação" na moderação.
- **Conta suspensa não entra**: o login por senha não conferia `banned` (só
  a chamada seguinte derrubava a sessão); agora recusa, e suspender encerra
  as sessões na hora.
- **Botão do Google visível sem rolar, no celular.** Na tela de login ele
  vinha depois do captcha e do "Entrar" e caía abaixo da dobra. Agora é o
  primeiro item do card, seguido de "ou" e depois e-mail/senha — o caminho de
  menor atrito primeiro (um toque, sem captcha, cria a conta se não existir).
  E a aba Entrar passa a abrir sempre no topo: "Entrar para comprar" no fundo
  da Feirinha (ou de uma vitrine pública) chegava ao formulário já rolado,
  porque o `#app-scroll` não zera ao trocar de aba nem de rota.
- **Carrinho pede endereço na frente.** Sem endereço cadastrado (fora da
  lente do grupo), abrir o carrinho abre por cima dele o modal "Adicione seu
  endereço para poder receber delivery" com CEP → prévia → "Adicionar
  endereço" (mesmo desenho do "Pagar com PIX"); salvo, o modal sai da frente
  e o carrinho já está com o endereço marcado. Novo
  `EnderecoObrigatorioModal.vue`, com teste. "Adicionar endereço" abre antes
  um "Confirmar endereço?" com o endereço por extenso, complemento e CEP; só
  o "Cadastrar" (mesmo desenho do "Pagar com PIX") grava. Sair da porta sem
  cadastrar (Voltar do celular, X, toque fora) fecha o carrinho junto — a
  porta é estado derivado do carrinho e não tem marcador próprio no
  histórico, então o Voltar cai no marcador do carrinho; o Voltar no
  "Confirmar endereço?" fecha só o diálogo. **Congelamento depois do Voltar**
  (reproduzido com Chromium headless dirigido por CDP, login pelo formulário
  real): trocar `trap-focus` do carrinho no instante do fechamento remontava
  a Transition do naive, o afterLeave não disparava e sobrava um invólucro
  vazio de tela inteira engolindo toques, com o html em overflow:hidden.
  Corrigido deixando a prop fixa — a ordem no template já dá o foco à porta.
- **Remover contato do perfil pede confirmação.** O X de WhatsApp, rede
  social e endereço (no perfil da pessoa e nos do grupo, que usam o mesmo
  cabeçalho) abre um diálogo com o dado por extenso e "Remover"/"Cancelar";
  antes apagava no toque. Teste novo em `PerfilHeader.test.ts`.
- **Botão de aceite dos termos vazava da tela no celular.** O rótulo "Li e
  aceito os dois: …" é longo e o n-button não quebra linha; agora ocupa a
  largura do cartão e o texto quebra em duas linhas (conferido no Chromium
  em 412px de largura). A tela de termos "sem botão" relatada antes não era
  defeito: era uma aba antiga presa a duas cópias do Vue depois do reinício
  do servidor de desenvolvimento — recarregar resolveu.
- **Cidades de entrega do perfil gravam na hora.** Marcar ou tirar uma
  cidade em "Cidades onde eu entrego" já faz o PUT (só `entrega_cidades`;
  taxa, Correios e retirada seguem no botão). Em falha a lista volta; resposta
  antiga que chegue depois de uma nova é descartada. Conferido no Chromium:
  escolher Londrina/PR gravou em `entrega_local_cidade` sem apertar Salvar.
  O mesmo vale nas configurações do grupo (`AtualizarGrupo.vue`, PUT parcial
  em /auth/grupos/:id): era lá que o teste real estava sendo feito, com a
  lente da Associação Feirinha da Esquina. Conferido no Chromium: toque real
  em Guarujá/SP gravou em `entrega_local_cidade` do grupo e sobreviveu ao
  refresh com a caixa marcada.
  E o Voltar do celular com a lista de cidades aberta fecha a lista, não a
  tela (`show` controlado no `EntregaCidadesPicker` + a pilha do Voltar dos
  modais) — vale no perfil e no grupo, que usam o mesmo seletor.
  Digitar "Londrina" e apertar Ir/Enter no teclado do celular agora adiciona
  a cidade que apareceu na lista (Londrina/PR), em vez de criar a tag crua
  sem UF e só avisar o formato; com nome repetido em UFs diferentes, ou sem
  sugestão, continua pedindo para escolher na lista.
  Ao gravar uma cidade vai junto a taxa de entrega na cidade: sem isso, com
  "Faço entrega na cidade" marcado mas nunca salvo, o refresh escondia o
  seletor (taxa NULL → caixa desmarcada) e a cidade gravada parecia perdida.
- **Caixas, seletores e taxa de entrega gravam na hora, no perfil e no
  grupo.** Entrega na cidade, taxa (700 ms depois de parar de digitar),
  Correios, retirada, cidades, tipo de chave PIX, perfil público do grupo e
  dia do repasse (ciclo + dia juntos; trocar o ciclo só zera o dia) vão para
  o PUT parcial sem botão; em falha o campo volta. Saíram os botões "Salvar
  entregas e retiradas" (perfil e grupo) e "Salvar dia do repasse". Ficam
  com botão só os campos digitados (CPF, chave PIX, comissão) e os
  formulários de modal. Conferido no Chromium, nas duas telas, com refresh e
  leitura do banco a cada campo. **Cadastro fiscal também sem botão:** grava
  sozinho assim que fica válido — "Nenhum" e a UF na hora, CNPJ/IE/razão
  social 700 ms depois da última tecla; opção incompleta (MEI sem CNPJ) não
  grava e mostra o que falta; trocar para "Nenhum" não apaga o que foi
  digitado na tela.
  **Dados financeiros idem:** CPF grava quando fica válido (ou no Enter),
  chave PIX só no Enter, tipo ao escolher, comissão do grupo 700 ms após a
  última mudança; saíram "Salvar dados financeiros", "Salvar dados básicos"
  e "Salvar comissão". A razão social grava só no Enter (texto livre; a
  cada pausa mandava o nome pela metade). O campo de CNPJ (e o de IE) deixou de reescrever o valor a cada tecla —
  máscara só ao sair do campo: no Android o IME recompunha o texto por cima
  do valor trocado e sobrava um CNPJ embaralhado, "inválido" sem a pessoa
  ter errado (00.000.001/0001-95 na tela com 12.345.678/0001-95 no banco).
- **Tarja "Atuando como" acompanha o nome e a logo do grupo.** O contexto
  da lente guardava o nome de quando a lente foi ligada; renomear o grupo
  (configurações ou "Nosso perfil") não mudava a tarja nem o avatar do topo
  até trocar de lente. Agora as duas telas sincronizam o contexto ao mudar
  nome/logo (`sincronizarContextoDoGrupo`, com teste).
- **Voltar do celular fecha o convite "Instalar a Feirinha?"** (modal do
  PWA no navegador): entrou na pilha do Voltar dos modais; fechar por
  qualquer caminho zera a cadência de reconvite, como o "Agora não".
- **Sair da tela de termos logo no aceite.** A saída dependia de um
  observador do consentStatus (só numa mudança pendente → ok) com 600 ms de
  atraso; agora acontece direto no clique de aceitar, com uma segunda
  checagem 500 ms depois se o servidor ainda disser "pendente" (cache do
  consentimento) e aviso para recarregar se persistir.
- **Stepper do carrinho virou componente (`StepperCarrinho.vue`)** com dois
  n-buttons iguais ao "Ir para o carrinho" (ghost, fundo preto): "Remover − 1"
  em vermelho e "Comprar + 1" em azul, e o ícone do carrinho à esquerda da
  quantidade (ainda digitável). Substitui os cinco steppers (card simples,
  card com opções, picker de opções, página do produto, linhas do carrinho);
  o CSS global do stepper rotulado saiu. Teste do componente.
- **Stepper do card com rótulos (versão anterior, substituída acima):** "Remover − 1" e "Comprar + 1" no lugar
  dos sinais − e +, no card, no card de várias opções e no picker de
  opções; o controle ocupa a linha (até 360px). Precisou liberar a casca do
  ícone do botão de texto do Naive (largura fixa de 18px e posicionada em
  absoluto, com translateY(-50%) que sobrava e subia a pílula 11px), senão o
  rótulo saía cortado e desalinhado do número; campo com 36px (o inline do
  Naive só cede com !important). O desenho virou GLOBAL em `style.css`
  (`.stepper-rotulado`/`.stepper-sinal`) e vale também nas linhas do
  carrinho e na página do produto — os perfis de pessoa e grupo já herdavam
  pelo ProdutoCard. Em CSS global o Naive (injetado depois) vencia o empate
  de especificidade; seletores com `.n-input-number.stepper-rotulado` e
  `width: auto !important` na moldura do ícone. Conferido no Chromium nos
  três lugares: ~100px por botão, pílulas e número no mesmo centro, nada
  cortado (carrinho a 285px de largura inclusive).
- **Complemento do endereço aparecia em lugar nenhum.** A API já o devolvia,
  mas o carrinho, o cabeçalho do perfil e os resumos de endereço dos pedidos
  (comprador, vendedor e entregador) montavam o texto sem ele. Agora entra
  logo depois do logradouro em todos.
- Aceite dos termos em um clique (D54), sem "revogar", conferido com cache
  no `sessionAuth`; `consentCheck.ts` (nunca montado) apagado.
- `docs/JORNADAS_A_PERCORRER.md`: a lista de referência das 40 jornadas do
  QA, por persona, com caminho, o que conferir e estado. Jornadas ainda não
  percorridas, para os próximos dias: (1) vendedor
  do zero; (2) checkout e pós-pedido no celular; (3) **conta apagada há mais
  de 30 dias que quer os dados de volta antes de refazer a conta com o mesmo
  CPF** — apagar, esperar/forçar a carência, criar a conta nova, cadastrar o
  mesmo CPF, enviar a identidade, a moderação aprovar e vincular, conferir
  "Conta anterior" no perfil e o bloco em "Baixar meus dados". Ramo curto da
  mesma jornada: voltar dentro dos 30 dias e "Manter minha conta".

## 2026-10-08 — o operador ganha memória: histórico dos alertas e guia embutido
`sem commit ainda` · migração `migracao_2026-10-08_security_alert_historico.sql`
· novo `securityAlertHistoricoService.ts` · `check-schema-sql.sh`

- Os cards de "Alertas de segurança" eram calculados na hora e sumiam quando
  a condição passava; não dava para responder "o que foi alertado semana
  passada e o que se fez". Agora cada alerta vira um **episódio** numa tabela
  própria (primeira vez, última vez, quantas vezes visto, encerrado quando e
  por quê), sem FK de propósito: auditoria sobrevive ao apagamento da origem.
  Aba "Histórico de alertas" no painel, com seed para desenvolvimento.
- **Guia dos alertas** embutido no app (botão 📖 no painel), escrito em
  Markdown dentro de `frontend/src/docs/` e renderizado por um conversor
  próprio de 1 arquivo, sem dependência nova. Explicações por alerta em
  `explicacoesSeguranca.ts`.
- `API/scripts/check-schema-sql.sh`: confere que `criacao_das_tabelas.sql`
  acompanha o Prisma. Nasceu da regra "toda migração edita o SQL canônico".
- QA do lado do operador percorrido (painel de segurança, moderação).

## 2026-10-07 — comprovante falso não trava mais o estoque (D55, D56)
`sem commit ainda` · migrações `d56_antifraude_comprovante` e
`reembolso_comprovantes` · novos `compraQuarentenaService`,
`compraBloqueioService`, `CompradoresBloqueados.vue`

- **D55 — no Pix manual o carrinho segura o pedido até o comprovante.** No
  QA do comprador, "gerar Pix" esvaziava o carrinho e criava um pedido
  pendente mesmo que a pessoa só tivesse olhado o QR. Agora: sem comprovante o
  pedido ainda é carrinho; gerar de novo com as mesmas linhas devolve a mesma
  reserva e o mesmo txid; linhas diferentes cancelam a antiga sem avisar o
  vendedor. Compras feitas esconde reservas abertas.
- **D56 — cinco camadas contra o golpe do comprovante falso.** Uma conta de
  má fé podia prender estoque para sempre: anexar qualquer imagem tirava o
  pedido do teto de pendentes, e reenviar zerava o relógio das 48h. Agora o
  teto conta todo `pending`; terceira recusa cancela; recusa por 2+
  vendedores distintos em 30 dias põe a conta em **quarentena de compra**
  (entra, vende, não fecha pedido — reversível só pela moderação); suspensão
  cancela os pendentes; a moderação enxerga o comprovante e chega ao pedido
  pela denúncia; o vendedor/grupo pode bloquear um comprador. Automático só o
  que é reversível; banir fica com gente.
- Histórico append-only dos comprovantes de **reembolso** (reenviar não apaga).
- Termos de uso ganharam a seção de proteção contra golpes.

## 2026-10-06 — revisão de segurança: 42 de 57 fechados, e cada um explicado
`210 arquivos · +6.870 / −779.928` · commit `7ab54fb` ("corrigindo
vulnerabilidades e explicando elas") · o número negativo é lixo saindo do
índice: 17 logs de teste e `API/.env` que nunca deviam ter entrado

- `REVISAO_SEGURANCA_2026-10-06.md` lista 57 achados (URG/ALT/MED/BAI/SUS);
  `CORRECOES_SEGURANCA_2026-10-06.md` diz, para cada um, o que era, o que
  mudou e onde. **15 ficaram abertos porque dependem de ação fora do
  repositório** (recriar o container da API e trocar senhas que caíram no
  log, trocar segredos de staging, bucket privado no R2, firewall do VPS só
  pela Cloudflare, chave `age` do backup, `VPS_KNOWN_HOSTS`, webhook da Efí).
- `configGuard.ts`: em `NODE_ENV=production` a API se recusa a subir sem
  Turnstile e bucket privado. Pedidos pendentes com cobrança vencida há 72h
  passam a ser cancelados pela varredura (12 pedidos antigos caíram no banco
  de dev no ato, estoque voltou).
- **D54 — aceite dos termos: um clique, sem "revogar", conferido com cache.**
  Dois aceites viraram um (`POST /terms/sign`), revogar foi substituído por
  apagar a conta, e a conferência de consentimento que rodava quatro consultas
  em toda requisição autenticada passou a guardar só o resultado positivo por
  5 min. Middleware `consentCheck.ts`, importado e nunca montado, apagado.
- `GUIA_RACIOCINIO_SEGURANCA.md`: o raciocínio por trás dos achados, para
  quem quer aprender e não só corrigir.

## 2026-10-05 — o caminho do consumidor, percorrido
`68 arquivos · +3.233 / −392` · commit `475701d` · migração
`migracao_2026-10-05_vitrine_visita.sql`

- QA andando como quem compra: visitante deslogado chega pela vitrine
  pública, acha o produto, entra, compra. Cada tela virou lista de "rascunho
  a lápis" para passar a limpo.
- **Visitas à vitrine** registradas (`vitrineVisitaService`, controller e
  testes): o vendedor passa a ver quem olhou a vitrine dele, sem identificar
  quem não quer ser identificado.
- **Localização do comprador** (`LocalizacaoCompradorStore`,
  `LocalizacaoComprador.vue`) com apoio do serviço ZARC em `geo/`: o mercado
  pode ordenar pelo que está perto.
- `AcessoTag`, `DivisaoPagamento`, `rolarAteProduto`, `UserChip`: a vitrine
  pública e o detalhe do produto passaram a limpo. `TermosEPolitica.vue`
  reescrita.
- `POSICIONAMENTO_NO_MERCADO.md` ganhou corpo com as conferências desse dia.

## 2026-10-04 — o caminho do usuário, e onde a Feirinha fica no mercado
`103 arquivos · +4.996 / −575` · commit `5e5ebe2` · migrações
`d53_dia_do_repasse` e `lote_substituido`

- **D53 — o grupo escolhe o dia do repasse; o atraso conta dele.** Nasceu da
  pergunta "posso ser responsabilizada se um produtor deixar de receber?".
  Ciclo semanal/mensal + dia obrigatórios por grupo (sem isso o grupo não
  anuncia nem aprova); cada venda liberada vence no primeiro dia de repasse;
  15 dias de tolerância; escada de cobrança V-2, V, V+7, V+12, bloqueio em
  V+15; o produtor é avisado no vencimento, no bloqueio e lembrado de
  confirmar o lote. E-mail em todo aviso de repasse, ligado por padrão, com
  página de descadastro (`DescadastrarAvisos.vue`, `emailAvisoService`).
  Lote de repasse substituído deixa rastro em vez de sumir.
- **Menu recolhível** (`useMenuRecolhivel`, com teste) e `NavVisitante` para
  quem não tem conta; `TituloSticky`, `FotoLightbox`, `IconeAba`.
- `POSICIONAMENTO_NO_MERCADO.md`: escrito a partir da entrevista de Rosana
  Pinheiro-Machado à BBC e da vitrine pública vista como visitante. Cada
  afirmação sobre o sistema conferida no código; sobre concorrentes, linkada.
- `TERMOS_E_PRIVACIDADE.md` e `docs/README.md` como índice.

## 2026-10-03 — guia para dominar o próprio sistema
`47 arquivos · +1.693 / −487` · commit `a8d7126`

- `docs/estudos/dominar_o_sistema/`: guia geral + 8 capítulos (login e
  sessão, cadastro de produto, compra, lente de grupo, repasses, segurança da
  sessão, Minhas Finanças, Nossas Finanças). `SEIS_FLUXOS_ESPINHA.md` nomeia
  os seis fluxos que sustentam tudo. É o começo do QA por jornadas: aprender o
  sistema andando por ele.
- `SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md` e correções no fiscal e na compra
  por grupo que o smoke revelou (`notaFiscalPedido.test.ts`,
  `compraPorGrupo.test.ts`).
- `deploy/vps/capacidade.sh`, `ATUALIZAR_TUNEL_CLOUDFLARE.md`, workflow de
  deploy do VPS ajustado.

## 2026-09-24 — o Instagram antes do produto, e alertas mais precisos
`29 arquivos · +522 / −38` · commit `a453316`

- `PERFIL_INSTAGRAM_FEIRINHA_TOP.md`: decidido que @feirinha.top publica só
  filosofia e natureza até o lançamento, nada sobre o produto. Motivo:
  segurança e posicionamento comercial.
- Detector de ameaças de sessão e `AutoActionStrategy` revisados, com testes;
  `ipLocalidadeService` e catálogo de atividade suspeita atualizados.

## 2026-09-20 — pentest, endurecimento do front e limpeza do índice
`102 arquivos · +1.058 / −4.874` · commits `3971056`, `6767d32`

- **Limpeza:** 35 migrações antigas que já estavam dentro de
  `criacao_das_tabelas.sql` saíram do repositório, junto com os `counts-*.txt`
  e `restore.log` dos rebuilds de banco de agosto. Por isso o saldo negativo.
- **XSS, sessão e cabeçalhos:** `sanitizeBody` no middleware de validação com
  teste próprio; CSP e cabeçalhos no `Caddyfile` e no `index.html`;
  `AuthStore`, `api.ts` e `realtime.ts` revisados para não vazar token.
  Achados registrados em `ACHADOS_DE_SEGURANCA.md`.

## 2026-09-16 e 17 — boca a boca com prévia; estoque de grupo e repasses testados à mão
`52 arquivos · +3.215 / −138` · commits `26497a4`, `193af07`

- **Link com prévia** (D-15/09): compartilhar produto, grupo ou perfil gera
  uma prévia com imagem e logo (`previaLinkService`, `previaImagemService`,
  `previaLogo.ts`, `BotaoCompartilhar.vue`, `compartilhar.ts`). Testado em
  `previaLink.test.ts`.
- **Estoque de grupo** com rastro e trava do atraso (`estoqueGrupo.test.ts`,
  `TESTE_MANUAL_ESTOQUE_DE_GRUPO.md`); **repasses** com teste de atraso
  (`grupoRepasseAtraso.test.ts`) e roteiro manual
  (`TESTE_MANUAL_REPASSES_DE_GRUPO.md`). `COMPROVANTE_PIX_RECUSA.md` define
  o que acontece quando o vendedor recusa um comprovante.
- Decisão de cobrança: mês de teste para o vendedor avulso (17/09).

## 2026-09-15 — como o projeto se paga
`5 arquivos · +422 / −1` · commit `0af3cfd`

- `MONETIZACAO.md` e a seção "Renda além da assinatura" no DECISION_LOG.
  `ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE.md`: o que dizer a um grupo que já
  vende pelo WhatsApp. Estudo de redes continuou (camada MAC, broadcast).

## 2026-09-12 e 13 — primeiro pentest: IDOR nos arquivos privados; estudo de redes
`39 arquivos · +4.526 / −832` · commits `13fdc05`, `78f5184`, `bcd06db`,
`f27326f`, `05b9462`, `d4ffa87`

- **Planejamento:** `PENDENCIAS_SEGURANCA_E_INTEGRIDADE_2026-09-12.md`,
  `RENDA_SOFTWARE_LIVRE_E_CARREIRA_2026-09-12.md`, LICENSE nos três
  pacotes, `EXPLICADOR_GERAL_DO_SISTEMA.md` ampliado.
- **Primeiro achado de pentest:** IDOR nos arquivos privados (comprovante e
  documento fiscal por id adivinhável). Teste que reproduz
  (`idorArquivosPrivados.test.ts`), relatório em `docs/ACHADOS_DE_SEGURANCA/`
  e um texto sobre *onde* no código mora cada peça do achado. Script
  `migrar-objetos-privados.ts` e `rebuild-db-from-schema.sh`.
- **Aparelho suspeito vs. aparelho correto:** `deviceVerification` revisto,
  `deviceSwaps.test.ts`, painel de segurança mostra a comparação. Um
  middleware residual que não servia para nada foi apagado.
- `docs/estudos/REDES_INTERFACE_IP_PORTA.md`: dúvidas sobre rede (interface,
  IP, porta) viraram material de estudo. Dia de aprender, registrado como
  trabalho.

## 2026-09-10 e 11 — criptografias; o sistema explicado
`138 arquivos · +3.683 / −758` · commits `2429e0b`, `5e069b9`

- **Senhas e segredos:** `passwordService` revisto com `passwordHash.test.ts`
  e `oneTimePassword.test.ts`; `username_slug` para usuário e grupo (link
  público estável); `ipLocalidadeService` com teste; matriz de grants da
  plataforma testada; `SECURITY_DASHBOARD_AUDIT.md`.
- **Documentação consolidada:** os `.md` espalhados em `API/`, `API/docs/` e
  `banco_de_dados/` (catálogo de atividade suspeita, detecção de IP spoofing,
  crowdsourcing botânico, badges, marketplace) foram revisados e amarrados
  ao `EXPLICADOR_GERAL_DO_SISTEMA.md`.

## 2026-09-07 — mais correções depois da sprint
`106 arquivos · +5.262 / −804` · commit `2c20637`

- Migração `produto_venda_atividades`; `criar-conta-teste.ts`; permissões de
  grupo e atividade unificada documentadas (`PERMISSOES_DE_GRUPO.md`,
  `ATIVIDADE_UNIFICADA.md`); `AjudaNotaFiscal.vue`; ajustes em nove telas.

## 2026-09-05 — entrar com Google (o código)
`29 arquivos · +1.170 / −217` · commit `66f897d`

- Botão oficial do Google na tela de login (`GoogleLoginButton.vue`),
  `POST /auth/google` (`googleAuthService` + `loginComProvedor`), páginas
  públicas `/privacidade` e `/termos-de-uso` que o Google exige. E-mail
  verificado obrigatório; conta existente entra; cadastro sem e-mail
  confirmado é provado pelo Google; conta nova nasce validada e sem senha.
  Sessão, aparelho, limitador, 2FA e aceite dos termos iguais ao login por
  senha. Testes em `googleAuth.test.ts`, `GoogleLoginButton.test.ts`,
  `Privacidade.test.ts`. `LOGIN_COM_GOOGLE.md` com o passo a passo do console
  do Google, que ficou para depois (ver 10/10).

## 2026-09-03 — sprint D42: pessoas do grupo e quinhão por pessoa
`140 arquivos · +8.252 / −749` · commit `13d709c`

- **Pessoas do grupo** (`grupoPessoa`): quem está no grupo sem conta no
  sistema. **Responsável por item** no anúncio, **quinhão** e **repasses por
  pessoa**: o grupo vende, mas o dinheiro tem nome. **Horas fora da lente**
  de grupo. Backup do banco por script (`backup-db.sh`).

## 2026-09-01 — prospects e lente afinada
`68 arquivos · +1.517 / −366` · commit `37e51e3`

- Deploy do VPS por workflow (`deploy-vps.yml`, `Caddyfile`). Visibilidade de
  planta por proposta (`plantaVisibilityProposalService`), perfil de espécie,
  grafo social. Testes da lente, do marketplace e de planta atualizados.

## 2026-08-30 — Minhas Finanças e Minha Produção refinados
`368 arquivos · +22.040 / −19.860` · commits `079fd9e`, `5e0c4a9` · o volume é
em boa parte rebuild de banco (counts, restore.log) e migrações documentadas

- `GastosResumo` quase usável de verdade, com teste; `MinhasPlantas` ajustado.
  Documentos de migração: ledger unificado, espécie/mês/evento, dado botânico
  por crowdsourcing. `EFI_SANDBOX.md`. Workflows de CI e staging.

## 2026-08-24 — foto do avatar sem achatar
`2 arquivos · +130 / −3` · commit `a04a4c6`

- `object-fit: cover` nos quatro avatares (o default do Naive estica foto
  paisagem no círculo). Teste de compra pelo grupo ampliado.

---

## 2026-08-22 — a sprint fiscal inteira num dia, e o smoke que a fechou
`72 arquivos de código · +7.917 / −221` · 17 commits em `sprint/fiscal-e-compra-por-grupo`,
mesclados em `main` (`30acb00`) · duas sessões de agente em paralelo no mesmo
working tree, um guia de 12 etapas escrito antes

**Cadastro fiscal: "qual destes você tem?", nunca "você emite nota?"**
- Pessoa e grupo declaram o documento — nenhum / MEI / CNPJ / inscrição
  estadual de produtor — e o perfil fiscal é **derivado** (`nao_contribuinte`,
  `mei_dispensado_pf`, `produtor_ie`, `obrigado_sempre`), nunca escolhido.
  Cada mudança vai para um histórico append-only com quem, quando e IP; o
  público vê só o documento mascarado. Anunciar, pedir autorização de vendedor
  e ligar Correios exigem o cadastro; um grace por data segura quem já vendia.
- Validadores de verdade: DV de CNPJ, DV da IE do Paraná (outras UFs só pelo
  comprimento, anotado), parser da chave de acesso de 44 dígitos.

**A nota no pedido, sem emitir nota**
- O checkout grava um **snapshot do emitente** (perfil, documento, UF do
  grupo em venda grupo-branded, senão do produtor) — o que vale é o perfil da
  venda; mudar o cadastro depois não muda o pedido.
- O vendedor anexa a chave (conferida offline: DV, UF igual à do emitente,
  documento igual ao da venda, modelo 55/65, competência não no futuro) e/ou o
  PDF/foto no bucket privado, servido por proxy autenticado. Reenviar
  substitui. O comprador pode **pedir** nota ao MEI / produtor dispensado.
- A trava é na baixa — entregue ou postado — e segue a **obrigação**, não o
  canal: perfil do vendedor × comprador CNPJ × Correios × pedido do
  comprador. Quem é informal nunca trava. Lembrete matinal de notas pendentes;
  CSV por período para o operador, com registro de quem baixou.

**Perecível é pergunta, não inferência**
- O anúncio ganhou "este produto é perecível?" obrigatório. Antes era deduzido
  de "vai pelos Correios", e o artesanato vendido só na cidade perdia o direito
  de arrependimento. Agora desistir antes de receber vale em pago/separado/
  conferido com item não perecível; o checkout nomeia os perecíveis do pedido.

**Comprar em nome do grupo**
- Funcionalidade `compras` (visualizar / gerenciar) na matriz de grants. No
  checkout a pessoa escolhe *Eu* ou um grupo; o grupo exige `compras /
  gerenciar` conferido pelo id do body (nunca pela lente), CNPJ no cadastro
  fiscal, endereço do grupo, nenhum item do próprio grupo nem de membro dele
  ("um grupo não pode comprar de si mesmo"), nenhum item de vendedor informal
  (a recusa lista os itens). Quem clicou continua sendo a pessoa; o comprador
  de registro é o grupo, com CNPJ e razão social congelados.
- As compras do grupo só existem **sob a lente** — nunca união com Minhas
  compras. Comprador CNPJ exige NF-e modelo 55; compra empresarial não tem
  arrependimento. O vendedor vê "Comprador: Rede de Sementes (CNPJ …) — por
  Carla" com botão de copiar: é o destinatário da nota.
- Sem o grant, o checkout mostra a porta trancada com "Pedir acesso", como
  as outras telas do grupo.

**O smoke que achou o que os testes não acham**
- Etapa 12 "verde" — 1.504 testes na API, `vue-tsc`, 150 no Vitest — e o app
  **não abria**: um bloco de estilo com chaves dentro de `<style lang="sass">`.
  Só o Vite pega. Ficou como regra: pronto inclui o app aberto (D39).
- Três camadas: um script de API (59 checagens, roda em um minuto, cobre a
  matriz inteira de vendedor × comprador × frete × pedido de nota), o navegador
  dirigido por agente (a dona faz os cinco logins, o agente clica e lê) e o
  roteiro de celular (≈ 2 h, ainda por fazer). Um seed próprio: um vendedor por
  perfil fiscal, um grupo comprador com CNPJ, três pessoas com acessos
  diferentes nele, e um padeiro MEI fora de qualquer grupo — sem ele a compra
  em nome do grupo nunca fechava, porque todo vendedor do seed era membro.
- Dezenove achados, dezoito corrigidos no dia. O maior não era da sprint:
  cada requisição autenticada rodava `argon2.verify` contra **todas** as
  sessões ativas — 97 sessões, 1,5 s fixos em qualquer endpoint. Na roça, pelo
  túnel, isso era "o app é lento". Agora a sessão tem uma chave de busca
  (SHA-256 do token; o Argon2 continua sendo o segredo) e só a candidata é
  verificada: 1,5 s → 0,27 s. De quebra: o `/auth/me` deixou de deslogar
  quando a API reinicia ou o sinal falha; logout limpa o estado de tela da
  pessoa que saiu (o próximo login no mesmo celular abria na aba dela);
  página 404; tema escuro legível nos blocos novos; a lista "Compras do grupo"
  ganhou uma porta (só existia por URL).
- Achados que ficam de lição: horários de pedido escondem anúncios da feirinha
  (Maria 06–12h, Associação só seg–sex) — não é bug, mas derruba quem testa
  no sábado à noite; o vendedor do seed só atende o próprio município.

**O que ficou devendo**
- O smoke no celular (Firefox + PWA), o único que ninguém rodou.
- Aplicar o schema no banco vivo: um rebuild cobre as três migrações antigas
  e a sprint toda; depois a seed `('compras')` e o `UPDATE perecivel` de uma
  vez. Nada foi para o GitHub: a chave SSH está recusada e o `gh` sem login —
  o merge foi local.
- Três regras para o contador (dispensa do produtor com IE para PF; layout do
  emitente na NFP-e; MEI vendendo a CNPJ) e duas para o advogado (cláusula de
  compra empresarial; CNPJ destinatário final) viraram flags e TODOs, não
  bloqueios.
- Lição do dia: um plano escrito com "pronto quando" por etapa deixa duas
  sessões trabalharem no mesmo repositório sem se pisar — desde que ninguém
  use `git stash` e que o `npm test` (que recria o banco de teste) rode uma
  por vez. E o smoke vale mais que a suíte: a suíte prova a lógica, o smoke
  prova que existe um app.

## 2026-08-21 — o comprovante que não confere
`commit b1c288f` · `D37`

- O vendedor no modo manual só podia confirmar ou cancelar; agora marca o
  comprovante específico como "não confere" com motivo (valor diferente,
  favorecido errado, não está no extrato, ilegível). O pedido fica pendente,
  o comprador é avisado e reenvia; o recusado fica no registro.
- O lembrete da manhã silencia até chegar comprovante mais novo que a recusa;
  pedido com comprovante recusado e sem outro em 48 h é cancelado sozinho com
  motivo, liberando o estoque refém. E2E opcional no comprovante, conferido
  só no formato e no reaproveitamento.
- Painel de segurança conta recusas por comprador e por vendedor — o padrão é
  o sinal, não o caso. Regra de texto: o comprovante é alegação, o extrato é
  prova. Detalhe em `COMPROVANTE_PIX_RECUSA.md`; as cláusulas de Termos
  contra golpes ficaram inventariadas para 2027.

## 2026-08-16 e 17 — o controle de acesso do grupo, fechado, e o mapa redesenhado
`commits 9ba4c04, 203a326, ea8d829, fe6ca24…c0d2129` · `D32, D33, D34, D35`

- Um login por permissão (13 pessoas de teste) percorreu cada tela da lente;
  o que estava errado foi corrigido no mesmo passe e virou
  `RELATORIO_ACESSOS_GRUPO.md` + `PERMISSOES_DE_GRUPO.md`: `perfil /
  gerenciar` só o criador concede e se chama pelo que é ("gestão do grupo,
  acesso total"); convites visíveis e avisados; ledger do grupo editado por
  quem tem `financeiro`; Pix e CNPJ só para quem tem financeiro; fila de
  aprovação avisa nos dois sentidos; lista de membros sem e-mail para quem não
  gerencia. No dia seguinte, a decisão que fica: **portas visíveis** — a tela
  trancada explica, diz quem gerencia e deixa "Pedir acesso", em vez de sumir.
- Dois sustos de roça antes de acontecerem (D33): a sessão não cai mais quando
  o Chrome atualiza ou o celular vira, e o limite de login por IP só conta
  falhas (um roteador de salão não tranca a 11ª pessoa).
- Roadmap redesenhado pelo ritmo medido (~12 dias ativos/mês): o caminho
  crítico até o piloto deixou de ser código. Um cliente-alvo de construção
  (D32); hospedagem do piloto em VPS + compose (D34); o preço anunciado por
  tamanho de grupo, sem plano grátis (D35).

## 2026-08-12 e 13 — minhas finanças × nossas finanças; a reunião do IDR
`commits 09dea33, 5d044e1, 96dc97c, e0fb1dc, aa502ef`

- A partição das finanças: o ganho do grupo só existe sob a lente do grupo;
  o quinhão de cada produtor nunca se mistura em "Minhas finanças" de uma
  pessoa. Mesma regra para a produção (escopo pessoal × grupo) e janela de
  tempo em Vendas feitas.
- Notas da reunião com o IDR sobre cooperativas e laticínio: ir como ouvinte
  até 2028; "grupo como único vendedor" espera a reunião do laticínio.

## 2026-08-04 — dá para vender sem CNPJ, e o grupo entra na fila
`pagamento manual · comprovantes · autorização de grupo · instalar` ·
`sem commit — as datas vêm dos arquivos, não do git`

**Pix manual: o piloto que não espera o CNPJ**
- Com `PAGAMENTO_MANUAL=true` o checkout gera um BR Code Pix estático apontando
  para a chave **do vendedor ou do grupo**. O dinheiro cai direto na conta de
  quem vendeu; a plataforma não toca nele. A cobrança tem a mesma forma da da
  Efí (txid, copia-e-cola, QR), então o resto do fluxo não percebeu a troca.
- Não tem trava de ambiente como o `EFI_FAKE`, e não precisa: não existe "pagar
  de graça" aqui, porque quem confirma é o vendedor — a pessoa que vê (ou não
  vê) o dinheiro cair na própria conta.
- Limites assumidos, não escondidos: sem split (a divisão fica congelada e
  informativa, o rateio do grupo se combina fora), cobrança válida por 24h,
  reembolso é transferência na mão.
- Destravou um reembolso que ficava presos para sempre: pedido em devolução sem
  PSP quebrava a cada rodada do auto-aceite ("Sem identificador PIX") porque o
  refund exigia o `endToEndId` do webhook e chamava a Efí de qualquer jeito.
  Sem PSP, agora fecha como `MANUAL` — o dinheiro do comprador deixa de ficar
  refém de uma integração que nem está ligada.

**O comprovante saiu do WhatsApp**
- O comprador anexa o comprovante ao próprio pedido (imagem ou PDF); o vendedor
  vê no card de Vendas feitas e dá baixa em "Confirmar pagamento recebido".
- Histórico append-only: trocar o comprovante não apaga o anterior. E a baixa
  **sela** o conjunto — cada comprovante fica marcado como conferido ou não
  conforme tenha chegado antes ou depois da confirmação. É o que vale numa
  discussão: mostra o que o vendedor tinha diante dos olhos na hora de dizer
  "recebi".
- Compartilhar direto do app do banco: a Feirinha entrou na share sheet do
  Android. O service worker intercepta o POST, guarda o arquivo e redireciona;
  a tela pergunta de qual pedido é. O arquivo só é apagado **depois** do anexo
  dar certo, então recarregar, logar ou travar no meio não perde o comprovante.
- PDF pula a moderação de imagem (o SightEngine olha pixels, não documentos);
  imagem continua passando. Preview de PDF em canvas, não em iframe, porque o
  Chrome do Android — justamente o público do compartilhamento — não renderiza
  PDF embutido.
- A chave Pix viaja no payload mas **não** aparece solta na tela: chave à mão
  convida a digitar transferência com valor ou campo errado.

**O frete pago vira número**
- Na baixa de postagem o vendedor informa quanto pagou nos Correios. Isso vira
  o card "📦 Frete" em Gastos — recebido (Correios / cidade) e pago (Correios) —
  deliberadamente **fora** dos totais: total é de produção e produto, frete é
  repasse de custo, não receita nem gasto de plantar.
- No histórico de entregas o "em Correios" ficou separado do "a repassar", que
  só conta entrega na cidade.

**Grupo também pede licença**
- Grupo que quer vender solicita autorização na própria página; a plataforma
  aprova, rejeita ou revoga numa aba nova da Moderação. Sem autorização, anúncio
  publicado sob o grupo é recusado na criação, com a mensagem dizendo quem
  precisa pedir.
- As duas filas se **compõem**: grupo aprovado não dispensa a aprovação pessoal
  de quem anuncia. Só quem criou o grupo solicita — é com essa pessoa que a
  plataforma fala. Sem documentos nesta fila: o dono já passa pela fila pessoal
  com documento; aqui o que se avalia é o grupo.
- O front avisa antes de abrir o formulário em vez de deixar preencher tudo para
  falhar no envio, mas quem decide é o backend.

**Instalar, e voltar**
- Convite de instalação próprio: no Android segura o evento do navegador e abre
  o modal; no iPhone, instruções manuais; no desktop, silêncio — lá o ícone da
  barra de endereço já faz o trabalho e roubá-lo seria pior. Dá para dispensar,
  mas ele volta a cada dez toques enquanto o app não estiver instalado.
- Bug do voltar, versão nova: abrir um modal, fechar no X e dar Back noutra tela
  consumia o marcador invisível do histórico; na reabertura o marcador não era
  reposto, e o Back seguinte saía da tela com o modal ainda aberto. Agora a
  verdade é o estado do histórico, não uma variável nossa.
- Link de grupo colado no WhatsApp, aberto por quem não é de grupo nenhum, volta
  para o perfil em vez de quebrar.

**O que ficou devendo** (para não descobrir por susto)
- Seis migrações novas esperando o banco vivo, e nada commitado.
- O comprovante sobe como objeto público no bucket — a proteção é o nome não
  ser adivinhável — e não tem purga como a dos documentos de vendedor.
- O status da autorização do grupo responde a qualquer pessoa logada, inclusive
  a observação e o motivo da rejeição.
- Revogar a autorização não derruba anúncio já publicado; só impede novos.
- `docs/PAGAMENTO_MANUAL.md` ficou atrás do código (ainda descreve comprovante
  só por WhatsApp e chave Pix em texto).
- Autorização de grupo sem teste automatizado — a validação foi E2E na mão.
- Lição do dia: o modo manual não é atalho de teste, é o único jeito honesto de
  rodar antes do CNPJ — e só é seguro porque quem confirma o pagamento é quem
  tem o dinheiro na conta. Segurança que vem de quem tem o interesse, não de
  código.

## 2026-08-02 — frete dos Correios sem contrato
`tabela local · script de calibração · rastreio · 3 migrações` · `sem commit`

**A cotação virou tabela, e a tabela tem dono**
- O webservice público dos Correios foi desligado e a API nova exige contrato.
  Em vez de depender de terceiro, a estimativa passou a sair de uma **tabela
  local** do PAC: degraus de 300 g a 10 kg em quatro faixas de distância, com
  adicional por quilo acima disso. É aritmética pura — nenhum dado do comprador
  sai do servidor, o que é tanto economia quanto privacidade (não há operador
  LGPD no caminho do frete).
- A tabela aproxima o **PAC de balcão**, não o de contrato, porque no MVP quem
  posta é o vendedor pagando na agência com o dinheiro do Pix. Regra que fica:
  a cotação tem que vir do mesmo balcão que recebe o pagamento — misturar as
  duas colunas vaza dinheiro de quem posta.
- Erra sempre **para cima** (arredonda em reais inteiros, degraus grossos):
  errar para baixo sai do bolso de quem posta, errar para cima custa centavos ao
  comprador. Uma margem por variável de ambiente ajusta isso sem deploy, e entra
  **antes** do valor exibido no checkout — cobrar depois mais do que se mostrou
  seria dark pattern.
- `npm run calibrar:frete` imprime quais pares CEP/peso cotar na calculadora
  pública e reescreve a tabela com os valores lidos. Automatizar a consulta foi
  recusado de propósito: consulta manual é uso normal do site, robô em massa é
  exposição jurídica por nada — a tabela muda uma vez por ano.
- Agregadores (Melhor Envio, SuperFrete) também recusados: cotam preço de
  contrato que o vendedor não paga, o que dá prejuízo sistemático a quem posta,
  e o fluxo de etiqueta exige impressora, carteira pré-paga e mais uma conta.

**Rastreio**
- Código de rastreio informado na postagem e visível para o comprador em Minhas
  compras — antes não havia canal nenhum de "cadê meu pedido".
- Validado **antes** de mudar o status: código torto não pode deixar o pedido
  marcado como postado e o erro voltando para o cliente.

**Dois buracos que só apareceram olhando o dinheiro**
- Todo cadastro novo prometia **entrega local grátis** sem nunca ter dito que
  entrega, nem em que cidades: o selo da vitrine lê "tem valor de entrega
  definido", e a coluna nascia com `DEFAULT 0`. Agora nasce vazia — entrega
  local virou opt-in, igual a Correios e retirada. As linhas que já herdaram o
  zero ficaram **fora** da migração de propósito: desligar a entrega de um
  vendedor de verdade é decisão de produto, não de script; as consultas de
  auditoria ficaram escritas no comentário.
- Anúncio enviável **sem peso** caía num padrão de 500 g — um pacote de 3 kg
  cotado como meio quilo sai do bolso de quem posta. Peso virou obrigatório para
  quem liga envio pelos Correios, no formulário e no servidor; na edição a
  checagem olha o estado final, então pega tanto ligar o envio sem peso quanto
  apagar o peso de um anúncio que já era enviável.

**Vitrine exige saber para onde**
- O convite de localização perdeu o "agora não": sem cidade definida a vitrine
  não lista nada. Selo de entrega só é honesto quando se sabe o destino — antes
  dava para navegar inteiro vendo "a combinar" que o checkout depois recusaria.

**Pendências**
- As três migrações ainda não foram aplicadas no banco vivo.
- A tabela é semente conservadora, ainda não conferida contra um preço real de
  balcão — é exatamente para isso que o script de calibração existe.
- A margem por ambiente não está documentada em nenhum arquivo de exemplo nem
  no configmap; hoje só existe no código.
- Os testes de frete seguem relacionais (regional > local, 5 kg > 800 g) e não
  fixam nenhum valor em reais — de propósito, mas isso quer dizer que trocar a
  tabela inteira não acende luz nenhuma.

## 2026-08-01 — o histórico de entregas vira relatório
`4 arquivos de código · +573 / −37` · `ainda sem commit`

Continuação da madrugada: a aba de ontem já listava as entregas feitas, mas
listar não é prestar contas. O dia foi transformar essa lista em algo que
responde perguntas — quem, quando, quanto, e quanto ainda devo a quem.

**Três recortes na mesma tela**
- Período (7 dias · 30 dias · Tudo, mais intervalo livre), no mesmo idioma de
  Minhas finanças. Dois seletores de data simples em vez de um daterange: a
  máquina de estados do intervalo único é frágil e quebra no meio da escolha.
- Método (retirada · Correios · cidade) e **entregador**, em chips. Cada chip
  carrega a contagem do recorte anterior, então nunca oferece um filtro que
  daria lista vazia.
- Os cards do resumo por entregador viraram o próprio filtro: tocar separa a
  lista nas entregas daquela pessoa, tocar de novo desfaz. O gesto que já
  parecia clicável passou a ser.
- O contador do topo responde ao recorte inteiro: quantas entregas e quanto de
  frete vira repasse ali. O resumo por entregador é recalculado no cliente
  sobre o que está na tela, com a mesma regra do servidor (só entrega na cidade
  repassa) — número de resumo que não bate com a lista embaixo é bug esperando
  a hora.
- Entrega sem carimbo de data só aparece em "Tudo": não dá para situar num
  intervalo o que não tem quando. Some do recorte em vez de mentir a data.

**O card conta a história inteira**
- Os itens da compra (nome e quantidade, sem preço — dinheiro mora em Vendas
  feitas). Feira raramente é um item só.
- A trilha do workflow: quem separou, quem conferiu, quem entregou, cada passo
  com sua data. Antes existia só o "entregue por" — o resto do caminho tinha
  acontecido e não estava em lugar nenhum.
- Vale o **último** evento de cada ação, igual a Vendas feitas: pedido que
  voltou e avançou de novo mostra quem fez agora, não quem tentou primeiro.

**Seed com entregadores de verdade**
- Três entregadores novos com misturas diferentes: Carlos só cidade, Duda
  retirada e Correios, Rafa cidade com `gerenciar` (para logar e já ver o
  histórico). Mais baixas da própria Maria e uma sem ator, que aparece como
  "Sistema".
- Entregas espalhadas de hoje até ~40 dias atrás, com os eventos de separar,
  conferir e entregar recuados em bloco — data de entrega coerente com o resto
  do pedido, inclusive a janela de repasse.
- Frete local do grupo passou de R$ 0 para R$ 8: com frete zero a coluna "a
  repassar" era sempre R$ 0,00 e o resumo parecia funcionar sem provar nada.
- Idempotente, e num banco sem a migração de permissões de entrega ele avisa e
  pula em vez de derrubar o seed inteiro.

**Diagrama menos mudo**
- `funcionalidade` e `acesso` agora listam os valores semeados no arquivo de
  diagrama, incluindo os `entrega_*` e o acesso `entregar`. Eram dois
  `varchar` únicos: quem lesse o diagrama não tinha como saber que catálogo
  existe do outro lado.
- Lição do dia: filtro sem dado variado é filtro não testado. O histórico só
  ficou confiável quando o seed passou a ter três entregadores, três métodos e
  quarenta dias de datas — até então tudo passava, porque não havia o que
  separar.

## 2026-07-31 — a aba Entregas, e o perfil que escolhe ser visto
`38 arquivos de código · +2.884 / −558` · commit `cf60293`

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
