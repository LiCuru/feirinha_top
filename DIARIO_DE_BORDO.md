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

## 2026-12-29 — Esteira de testes: o cache do job de auditoria e um teste que só falha no GitHub

- **O que apareceu:** com o `parse5` corrigido, a auditoria passou, mas o job ficou vermelho no passo "Post Setup Node.js" ("Path Validation Error"). E os testes da API já vinham falhando no GitHub desde antes (pelo menos desde 24/12), sempre em `tests/services/vendasSemNota.test.ts`, com "Engine is not yet connected" na limpeza final.
- **Cache:** o job de auditoria não instala pacotes, mas o `setup-node@v5` tentava guardar o cache do pnpm no fim; quando o `pnpm-lock.yaml` muda, a pasta não existe e o job reprova. `package-manager-cache: false` nesse job (`.github/workflows/ci-cd.yml`).
- **Testes da API (a primeira hipótese estava errada):** religar o Prisma na limpeza de `vendasSemNota.test.ts` não resolveu, e a mudança foi desfeita. A causa está no fim do registro do GitHub: "JavaScript heap out of memory" aos 4 GB, depois de uns 19 minutos. O `detectOpenHandles: true` do `API/jest.config.js` obriga o Jest a rodar os 161 arquivos num processo só, e com isso o `workerIdleMemoryLimit` não vale; a memória cresce a cada arquivo. O arquivo que aparecia como culpado era só o que rodava quando a memória acabava. `detectOpenHandles` saiu da configuração (conferido no código do Jest instalado: sem ele e com o limite de memória, usa um processo auxiliar reciclado a 1 GB, um arquivo por vez).

## 2026-12-29 — Checklist em dia e guia do primeiro deploy na biblioteca

- **Checklist:** item 39 marcado (a versão do servidor está marcada no git, etiqueta `producao-2026-12-29`). Anotações de andamento nos itens 37, 38, 41, 51, 63 e 98. 26 de 76 até a primeira venda.
- **Visto de fora, no servidor:** `/recursos` com motoboy, ZARC e federação desligados; rota do ZARC respondendo 404; cabeçalhos de segurança presentes na página inicial.
- **Biblioteca privada:** guia 33, "O primeiro deploy" (as fases, a configuração do servidor e do provedor de DNS, a esteira em resumo, o que o caminho ensinou e o que falta). Índice, pacote e servidor da biblioteca atualizados.

## 2026-12-29 — Termos de Uso e Política de Privacidade postos em dia com o sistema

- **Pedido:** atualizar os dois textos para publicar no servidor.
- **Termos (`frontend/src/legal/termos-de-uso.txt`):** senha para quem vende ou cria grupo e código de confirmação (3.1, 3.4; D165 a D167, D170, D173); denúncia de pessoa e de grupo, sem o motivo "sementes ilegais" (4.3; D180); as três medidas da moderação no lugar da suspensão (4.4, 4.5, 6.6, 15.4; D178); limite de vendas pagas e não entregues no lugar da quarentena (4.6; D179); não se vende só com CPF, conversa antes de aprovar, WhatsApp do grupo (5.1; D132, D144, D161); sementes na conversa de autorização (5.3; D177); nota atrasada avisa a moderação aos 7 dias (5.6); Pix conferido pelo banco, item novo 6.1-A, e a baixa do grupo só com o financeiro (6.3; D123, D131, D164); etiqueta sem exceção, com seguro, e rastreio por e-mail (7.3; D156, D158); "Não recebi" avisa a moderação (8.5); membros do grupo e "sem repasse" (9.1, 9.6; D170 a D172).
- **Política (`politica-de-privacidade.txt`):** os mesmos pontos do lado dos dados (segunda etapa, registro de consultas da moderação, entregas sem nota, Pix pelo banco, reclamação de entrega, limite de vendas, denúncia de grupo, conta bloqueada no lugar de suspensa), mais o provedor de hospedagem e a cópia de segurança fora do servidor em "com quem compartilhamos".
- **Não incluído de propósito:** nenhuma promessa de reembolso pela operadora (D179 diz que ela assume a perda, mas isso está entre as perguntas à advogada); os valores e degraus do teto.
- **Sem advogada.** São rascunhos escritos a partir do código e do registro de decisões. Data de redação: 29/12/2026.
- **Conferido:** campos a preencher intactos, nenhuma referência cruzada quebrada entre os dois textos, teste da página de privacidade passando.

## 2026-12-29 — O primeiro deploy: a Feirinha Top no ar, no servidor vazio (item 35)

- **O que aconteceu:** a esteira de deploy rodou pela primeira vez no GitHub (verde, commit `c14568f`), e o servidor subiu com `atualizar.sh primeira-vez`. O site e a API respondem no domínio; a operadora criou a conta dela, recebeu as permissões de plataforma e ligou o relógio de 5 minutos.
- **O que o caminho revelou, além dos consertos já anotados hoje:** os pacotes de imagem já existiam de deploys antigos (o da API público, o das telas privado e ligado a outro repositório); o endereço com `www` dava erro 525, porque o servidor só atende o domínio e o `api`, e foi resolvido com redirecionamento no provedor de DNS.
- **Decisão da operadora:** pacote das telas público.
- **Checklist:** item 35 marcado. O 98 continua aberto: falta provar um deploy de mudança pequena e a volta atrás.
- **Ainda não conferido:** nenhuma tela foi vista por mim; o relógio ainda não fez nenhuma troca de versão de verdade.

## 2026-12-29 — Testes das telas vermelhos no GitHub com todos os testes passando

- **O que apareceu:** 933 testes passam, mas o Vitest reprova a execução por 7 erros soltos, "document is not defined", em `rolarAteCompra` (`frontend/src/views/mercado/useMercadoCarrinho.ts`). A função procura o card da compra por até 2 segundos; no GitHub, o arquivo de teste terminava e desmontava a página antes de a procura acabar. Depende de tempo: passou em execuções anteriores.
- **Conserto:** a função para sem erro quando a página já não existe. Não muda nada para quem usa o site.
- **Conferido:** `Mercado.ativarNotificacoes.test.ts` passa (5 testes); `vue-tsc` com os mesmos 87 erros de antes da mudança, nenhum novo. A falha em si não foi reproduzida no computador.

## 2026-12-29 — Auditoria de dependências vermelha (parse5) e a construção das telas que parava

- **O que apareceu:** depois do push da esteira, o job de auditoria da esteira de testes falhou: `parse5` 7.3.0 (GHSA-wp8c-jm64-5g84, alta), vindo por `vite-ssg` > `unhead` 2.1.19. O aviso é novo; não veio das mudanças do dia.
- **Conserto:** regra em `pnpm.overrides` do `package.json` da raiz (`parse5@>=7.0.0 <8.1.1` → `>=8.1.1 <9`) e `pnpm-lock.yaml` refeito. `pnpm audit --prod` voltou a "No known vulnerabilities found". O `osv-scanner` não foi rodado no computador.
- **Achado ao provar o conserto:** a imagem de produção das telas não construía. O `.dockerignore` tira todo `.md` do contexto, e a tela de Segurança importa `frontend/src/docs/GUIA_ALERTAS_SEGURANCA.md`. Exceção aberta no `.dockerignore` para `frontend/src/**/*.md`. Sem isso, a primeira execução da esteira de deploy pararia na construção das telas.
- **Conferido:** imagem de produção das telas construída com o arquivo de versões novo e respondendo 200 na página inicial; 933 testes das telas passando (com os módulos já instalados no computador, não reinstalados).

## 2026-12-29 — D181: esteira de deploy, o servidor busca a versão

- **Pedido:** a operadora preferiu começar o primeiro deploy já pela esteira, em vez de construir e enviar as imagens à mão.
- **Decisões dela:** o servidor busca a versão nova (o GitHub não entra nele); o arquivo da esteira fica no repositório público.
- **Arquivos novos:** `.github/workflows/deploy.yml` (constrói e publica as imagens a cada push na branch `producao`); `deploy/vps/atualizar.sh` (primeira-vez, conferir, migrar, estado, voltar, pausar, retomar); `deploy/vps/feirinha-atualizar.service` e `.timer` (a cada 5 minutos).
- **Arquivos mudados:** `API/Dockerfile` (a imagem de produção leva o arquivo de criação do banco e as migrações em `/repo/banco`); `deploy/vps/compose.yaml` (endereço das imagens vem de `IMAGE_REPO` no `.env`); `scripts/marcar-producao.sh` (avisa que o envio dispara o deploy); `docs/DEPLOY_VPS.md` (seção 10.1 nova; seções 4, 5, 6 e 15 ajustadas); `.github/workflows/ci-cd.yml` (comentário).
- **Conferido:** a imagem de produção da API foi construída no computador e traz as 29 migrações; o script do servidor passou por 11 casos numa bancada local com registro de imagens e servidor de mentira. O arquivo do GitHub só foi conferido como YAML: nunca rodou.
- **Não feito ainda:** ambiente `producao` no GitHub, primeira execução, instalação no servidor. Checklist: item 98 reescrito e posto junto do 35.

## 2026-12-29 — Checklist: saiu o item 32

- **Pedido:** a operadora achou a conferência das chaves `MOTOBOY` e `ZARC_E_CLIMA` no computador um excesso e pediu para cortar.
- **O que ficou decidido:** sai só o item da lista. As duas chaves continuam no código e desligadas no servidor (D126); o item 38 e o teste automático cobrem.
- **Conferido antes de cortar:** com as duas linhas comentadas no `compose.yaml`, a API respondeu `/recursos` com `motoboy` e `zarc_e_clima` em `false`. O arquivo voltou ao que era.
- **Achado e consertado no mesmo dia:** `scripts/subir.sh` parava na Feirinha B, ao reaplicar `migracao_2026-12-27_denuncia_de_grupo.sql` num banco que já tinha a coluna. Em `scripts/federacao-dev.sh`: (1) as linhas `BEGIN;` e `COMMIT;` do arquivo de migração são tiradas antes de aplicar, para a migração e a anotação dela entrarem na mesma transação; (2) migração recusada porque o que ela cria já existe (códigos 42701, 42P07, 42710) é só anotada, com aviso, e o `subir` segue. Rodado duas vezes: a primeira anotou as duas migrações de 27/12, a segunda não teve nada a fazer. Não se sabe como as duas foram parar no banco da B sem anotação.

## 2026-12-29 — O servidor contratado e fechado (itens 33 e 34)

- **Feito pela operadora, com acompanhamento:** servidor contratado, domínio apontado pela Cloudflare (dois registros `A`, com proxy), firewall no painel do provedor (22 só do IP de administração; 80 e 443 só das faixas da Cloudflare; o resto descartado), usuário próprio com `sudo`, entrada só por chave, root e senha desligados, `fail2ban` e atualizações automáticas.
- **Checklist:** itens 33 e 34 marcados. 24 de 77 até a primeira venda.
- **Registro:** o que foi configurado nessa instalação fica anotado num arquivo da pasta privada, sem segredos.
- **Ainda não feito:** nada roda no servidor; o Docker e o sistema entram no item 35. Próximo item: 32.

## 2026-12-29 — Checklist: item 98, a esteira de deploy

- **Pedido:** a operadora quer que, depois do primeiro deploy à mão, a maior parte das atualizações saia de um push.
- **O que entrou:** item 98 em `privado/CHECKLIST_DO_TESTE.md`, na fase 3, depois do 39. Deploy a partir da branch `producao` (não da `main`), migração de banco aplicada à mão antes do código, chave do GitHub só para o deploy. Nada foi construído ainda: é só o item da lista.
- **Lista:** 98 itens, 77 até a primeira venda.

## 2026-12-28 — Checklist: o servidor primeiro

- **Pedido:** depois de um ano sem deploy, a operadora quis ver o sistema no ar antes das conferências que faltavam.
- **O que mudou:** em `privado/CHECKLIST_DO_TESTE.md`, a fase 3 ficou só com o servidor no ar, vazio (itens 33 a 44), e passou a ser a próxima. Os itens 21 e 23 (cancelamentos e reembolsos) e os de produção do Melhor Envio e do Pix (45 a 51 e 89) foram para a fase 4, feita já no servidor. Nenhum item entrou ou saiu; os números continuam os mesmos.
- **Também atualizado:** o plano privado (prioridade, conferência de 1º de março e marcos: servidor em janeiro), a página da checklist vista no celular e as barras de andamento do `README.md` (falta o commit).
- **Próximo item:** 33, contratar o servidor e apontar o domínio.

## 2026-12-28 — Confirmações da Feirinha

- As confirmações seguem o visual das configurações do perfil, com botões maiores e espaço para os textos quebrarem de linha no celular. Nas compras e vendas, o grupo aparece separado da pergunta.
- As janelas explicam as consequências antes da decisão. No cancelamento, por exemplo, as escolhas são “Manter pedido” e “Cancelar pedido”. “Usar meu perfil” permite comprar em nome próprio sem perder o vínculo com o grupo.
- O reembolso parcial mostra o valor dos itens devolvidos. No Pix manual, o botão indica o envio do comprovante e continua bloqueado até a pessoa anexar o arquivo.
- A compilação passou. Foram 929 testes na rodada completa e 32 na complementar, que incluiu dois novos testes de reembolso. Conferi seis prévias no Chromium de 320 a 1.024 px com dados fictícios, sem movimentar dinheiro. O TypeScript ainda aponta 86 erros anteriores. A mudança corrigiu um erro no botão de cadastro de endereço e não introduziu novos erros.

## 2026-12-28 — Desfazer uma entrega pelo histórico

- A janela distingue retirada de entrega e mostra o grupo, quem comprou e a data e hora da confirmação. O resumo segue o mesmo padrão da janela de confirmar.
- A janela explica que o pedido volta para as entregas pendentes e que quem comprou recebe um aviso. “E o prazo para devolução?” mostra quando a Feirinha volta a contar o prazo.
- Passaram 43 testes em quatro arquivos, incluindo cancelar e desfazer. Conferi a prévia no Chromium com dados fictícios, perfis pessoal e de grupo e nomes longos em tela de 320 px. A lista de erros de tipos do frontend permaneceu igual à anterior.

## 2026-12-28 — Confirmação de retirada, entrega e postagem

- A janela identifica a ação no título e mostra grupo, comprador, quantidade e total disponível no resumo. O aviso e os botões seguem o padrão das configurações do perfil.
- Na retirada e na entrega local, o prazo de 30 minutos fica à vista. “Como desfazer?” mostra as orientações conforme o acesso ao histórico. A postagem continua sem a opção de desfazer.
- Passaram 32 testes em três arquivos. Prévia conferida no Chromium com pedidos fictícios, inclusive em tela estreita com nomes longos. Falta conferir no aparelho. A verificação de tipos do frontend apontou erros em outros arquivos.

## 2026-12-28 — Entregas na ordem do último estado, com o filtro das vendas

- Pedido dela. Entregas pendentes e Histórico seguem a data em que o pedido chegou ao estado atual (pago, separado, conferido, entregue), e não mais a data da compra. O cartão pendente mostra esse estado, com dia e hora.
- As duas telas ganharam o filtro de etapa e nota fiscal de "Vendas"; as pendentes ganharam também o de período. O histórico só tem as opções de nota, porque ali tudo já foi entregue.
- Escolhas do agente, a confirmar: o mais recente em cima, nas duas telas; no histórico, quem entregou por último aparece primeiro; o período das pendentes abre em "Tudo", para um pedido parado não sumir.
- **Falta:** ver na tela e no celular.

## 2026-12-28 — Denunciar nos cartões da vitrine do grupo

- Ela notou a falta: os cartões na página pública do grupo não tinham o botão de denunciar o anúncio, que já existia na feirinha e no perfil da pessoa. Agora têm.
- Escolha do agente, a confirmar: em "Perfil do grupo", a tela de quem é do grupo, os cartões continuam sem o botão.
- **Falta:** ver na tela e no celular.

## 2026-12-28 — Preparação para receber novos vendedores por convite

- A checklist antecipa os testes de permissões, venda individual e repasses para antes da entrada da primeira pessoa de fora. A revisão dos repasses fica na fase 5 e o ensaio em produção fecha a fase 6.
- A venda individual ganhou um item próprio. As 22 marcações e datas foram preservadas. São 91 itens até a fase 7 e 97 até a abertura ao público.
- O guia 26 foi conferido pelo endereço da biblioteca e também na coleção para baixar.

## 2026-12-27 — Checklist e guia da moderação em dia

- Pedido dela. Cinco itens novos na fase 2: a moderação de oito abas, denunciar pessoa e grupo, o teto, "Não recebi" e a aba "Notas fiscais".
- Acrescentados pelo agente: tirar o teto do grupo da primeira pessoa de fora, na fase 7, e perguntas para a advogada sobre responsabilidade, empresa e Termos.
- Até entrar a primeira pessoa de fora: 22 de 82 itens. O total subiu porque a lista cresceu; nenhum item foi desmarcado.
- O guia 24 da biblioteca de estudos ganhou as partes "Denunciar pessoa ou grupo" e "O teto de vendas em aberto", com três desenhos e duas perguntas. O servidor da biblioteca foi reiniciado.

## 2026-12-27 — D180: denunciar pessoa ou grupo

- Uma pergunta dela ("onde aparece a denúncia contra pessoa?") achou a falha: só quem vende conseguia denunciar uma pessoa, e só quem comprou dela. Quem compra só podia denunciar o anúncio.
- Agora quem compra denuncia quem vendeu, pelo pedido, e a compra vai junto para a moderação. Também dá para denunciar pelo perfil da pessoa e pela página do grupo.
- Grupos podem ser denunciados, a pedido dela (antes não): a moderação avisa as gestoras, revoga a venda ou arquiva. O bloco da fila se chama "Contra pessoas e grupos".
- Denúncia confirmada contra o grupo também recomeça a contagem do teto.
- Escolhas do agente, a confirmar: o relato é obrigatório; no pedido de um grupo, a denúncia é contra o grupo, não contra uma integrante; uma denúncia por vez contra a mesma conta ou grupo, e outra só depois da decisão (antes era uma para sempre).
- **Falta:** ver na tela e no celular; esconder ou não o botão para a gestora na página do próprio grupo; os Termos (4.3) não citam grupo.

## 2026-12-27 — D179: teto de vendas pagas e ainda não entregues

- Decisão dela: se alguém receber e sumir, a operadora assume o reembolso. O teto limita esse valor: R$ 600 no começo, R$ 2.000 com entregas sem reclamação a 5 pessoas diferentes, sem teto com 10 pessoas e 3 meses. As pessoas diferentes foram pedido dela, contra vendas combinadas.
- Quem marca "entregue" é quem vende; por isso o valor conta por mais 7 dias (15 no despacho).
- Pedido acima do teto não é recusado: espera "Liberar este pedido" na nova aba "Vendas em aberto" da Moderação, e quem compra recebe um aviso para pagar.
- "Não recebi" agora avisa também a moderação e aparece em pedido pago e atrasado. "Ver a compra" abre itens, histórico e comprovantes, sem endereço, telefone ou CPF, com registro.
- Devolução sem resposta de conta bloqueada para sempre não vira mais "reembolsado" sozinha.
- Escolhas do agente, a confirmar: o segundo degrau de R$ 2.000; os 7 e 15 dias; a liberação vale 7 dias, só para aquele pedido; compra de quem é do próprio grupo não conta.
- Limite conhecido: quem combinar vendas com várias contas ainda faz o teto subir. Ideia em aberto, à espera da decisão dela: contar como uma pessoa só as contas que usam o mesmo navegador. Isso exige mudar antes a Política de Privacidade.
- **Falta:** ver na tela e no celular; conferir com a advogada a responsabilidade da operadora e os Termos (12.1 e 14.3).

## 2026-12-27 — D178: moderação mais simples, com aba de Notas fiscais

- Desenho dela. Saíram a quarentena de compra, "Suspender uma conta", "Suspender grupo" e a aba "Usuários". Ficam três medidas: retirar o anúncio, revogar a autorização de venda, e bloquear a conta para sempre (na Segurança) em caso de golpe.
- Revogar agora também cancela os pedidos sem pagamento e avisa quem comprou. O bloqueio para sempre revoga a venda junto; antes, os anúncios de quem era bloqueado continuavam no ar recebendo Pix.
- Aba nova "Notas fiscais": pessoas e grupos com entrega há 7 dias ou mais sem a nota exigida. A moderação é avisada no celular e por e-mail. O alerta no momento da entrega saiu.
- "Denúncias" junta as contra anúncios e as contra pessoas.
- Pergunta dela sobre reembolso achou uma falha: com a venda revogada, a área Vender fechava para o grupo, e para a pessoa sem venda em aberto. O servidor aceitava o reembolso, mas não havia por onde fazer. Agora quem foi revogado entra em Vender para entregar, aceitar devolução e reembolsar; anúncio novo continua recusado.
- Pedido dela: depois do bloqueio para sempre, uma janela explica a quem bloqueou que a venda também foi revogada, o que isso significa, com os números, e como devolver.
- Achado no caminho: a tela dizia que revogar um grupo deixava os anúncios no ar. Era falso desde 21/12; o texto saiu.
- Escolhas do agente: um aviso por dia juntando as entregas; pedido com comprovante enviado não cai na revogação; quem já foi revogado continua na lista, mas não conta no número da aba; a página do perfil de quem foi bloqueado continua visível.
- **Falta:** ver na tela e no celular; rever os Termos (4.4 e 5.6), que ainda falam em suspensão.

## 2026-12-27 — Moderação: "Usuários vendedores" e "Grupos vendedores"

- Pedido dela. As subabas "Vendedores" e "Grupos" mudaram de nome; os avisos e textos que apontam para elas também. No plural, como as outras (escolha minha). Os endereços (`?aba=vendedores`, `?aba=grupos`) são os mesmos.

## 2026-12-27 — D177: a moderação de sementes crioulas saiu

- Ideia dela: a triagem de sementes passa para a autorização de venda. Saíram a aba da Moderação, o formulário de pedido, as rotas `/auth/sementes/*` e a regra no servidor. Desde 26/12 já não havia por onde pedir.
- O servidor ignora a marca "semente crioula" em anúncio novo. Tabelas, registros e anúncios antigos ficam no banco; o histórico da pessoa continua mostrando as decisões passadas.
- Na conversa antes de aprovar, perguntar se a pessoa vai vender sementes ou mudas; se sim, usar "Pedir documento". A denúncia "Venda ilegal de sementes" continua.
- A conferir com a advogada, antes das agricultoras: se a dispensa de registro da Lei 10.711/2003 vale para venda ao público pela internet (texto da lei não conferido).

## 2026-12-27 — "Gratidão pelo interesse!": negrito na restrição

- Decisão dela: o negrito saiu de "ainda não há cobrança" e foi para "restrita a pessoas e grupos convidados". Vale para pessoa e grupo.

## 2026-12-27 — "Comissão e repasse" por último nas configurações do grupo

- Pedido dela. A seção foi para o fim da página, depois de "Pix e vendas", e o índice do topo segue a mesma ordem. Os avisos de repasse continuam abrindo direto nela.

## 2026-12-27 — D176: "Quero vender" com o desenho do grupo; documento em PDF

- Pedido dela. "Gratidão pelo interesse!" é igual para pessoa e grupo.
- O formulário "Quero vender" ganhou as partes que abrem e fecham do "Vender pelo grupo" (Seus dados, Endereço e WhatsApp, Forma de entrega, Chave Pix, Cadastro fiscal). Mostra só o que falta e, com erro, abre a parte certa e diz que o pedido não foi enviado. O botão agora é "Enviar pedido".
- A pessoa pode mandar PDF no "Quero vender" e no documento pedido pela moderação. O envio de identidade já aceitava. Tudo segue no armazenamento privado, e um arquivo que só diz ser PDF é recusado (teste novo).
- Defeito achado: na Moderação, documento em PDF aparecia como imagem quebrada (já acontecia com os de grupo). Agora há o botão "Abrir documento (PDF)".
- Outro: um erro de gravação do endereço podia travar a tentativa seguinte no "Quero vender".

## 2026-12-27 — Avisos de aprovação e de documento pedido levam ao lugar certo

- Pedido dela. Autorização aprovada abre Vendas, no perfil da pessoa ou do grupo, com a janela "Venda autorizada" por cima. Antes a pessoa caía na vitrine, e o grupo, no "Anunciar produto" (pedido de 20/12, substituído). Autorização devolvida depois de revogada também avisa no celular e abre Vendas.
- Documento pedido abre a janela onde se envia a foto, no perfil certo.
- Os avisos do grupo (aprovado, devolvido, documento pedido) vão a todas as gestoras; antes, só a quem fez o pedido (escolha minha).

## 2026-12-27 — D175: vender como pessoa e vender pelo grupo, separados de vez

- Pedido dela. No perfil pessoal, Vender só abre para quem tem a autorização da pessoa, ou ainda tem anúncio ou venda própria em aberto. Participar de um grupo que vende não abre mais: o trabalho do grupo, inclusive entregar e aprovar, fica no perfil do grupo.
- Conferido antes: o perfil pessoal nunca listou venda nem entrega de grupo. Dois caminhos levavam ao perfil errado e foram corrigidos: o lembrete de nota fiscal de venda do grupo e o link "Ver esta venda" em Repasses agora abrem o perfil do grupo.

## 2026-12-27 — Convite da conta de teste retirado; aviso da fase de teste de volta

- A conta de teste via o formulário de venda porque o convite de pessoa dela continuava ativo. Retirado a pedido dela: agora aparece "Gratidão pelo interesse!", com "ainda não há cobrança" em negrito de novo. Para testar a venda com essa conta, convidar outra vez em Moderação → Convites.
- O aviso ainda não aparecia porque participar de qualquer grupo abria Vender, até um grupo recém-criado sem autorização. Passou a contar só grupo que já vende e, logo depois, nenhum (D175). Chegar em Vender por link ou pela aba guardada também passa pela regra. Quem ainda tem anúncio ou venda em aberto continua entrando (escolha minha).

## 2026-12-27 — "Cadastrar senha" leva até a senha

- Pedido dela. A página rolava antes de os blocos de cima carregarem, e a seção Senha descia. Agora ela é recolocada no alto por até 6 segundos, até o primeiro toque da pessoa. Vale também para os links que abrem Melhor Envio e Comissão e repasse.

## 2026-12-27 — Criar grupo espera o aviso do 2FA; pedido de venda que não saiu avisa

- Pedido dela. Ao criar o primeiro grupo, a página recarregava para entrar na lente dele e levava junto a janela que explica o 2FA. Agora só entra no grupo depois de ela fechar a janela, que também não fecha mais com um toque fora.
- O aviso à moderação do pedido de venda do grupo já existia (D143). No teste de hoje ele não veio porque o pedido parou antes, na chave Pix recusada; só o documento de identidade tinha ido. O formulário agora diz "O pedido ainda não foi enviado à moderação" quando um campo é recusado (escolha minha).
- Conta de teste apagada mais duas vezes, cada uma com o grupo Área Gourmet recriado hoje (sem compras nem anúncios), com ensaio antes. O convite de pessoa continua valendo.

## 2026-12-27 — Conta de teste e grupo Área Gourmet apagados

- A pedido dela, no banco de desenvolvimento, com ensaio antes. Saíram a conta, o grupo (que também tinha a @licuru como gestora), 1 anúncio, 1 compra de R$ 5,00 e os avisos ligados a eles. O Brinco voltou ao estoque. O convite de pessoa para o teste fechado continua valendo; o do grupo saiu.

## 2026-12-27 — Ordem das jornadas: D3 depois da primeira pessoa de fora

- A D3 (membros e permissões) passou para a etapa do segundo grupo, antes do convite, com três contas. A D2 ganhou uma conferência curta dos acessos no fim.
- D2 percorrida por ela em 27/12: com isso a Fase 1 da checklist está completa.

## 2026-12-27 — D171: comissão sem dia de repasse trava a aba Vendas do grupo

- Pedido dela. Grupo que cadastra comissão sem ter dia de repasse (ou em "Sem repasse") recebe a janela "Agora cadastre o dia do repasse"; enquanto não cadastra, a aba Vendas do grupo dá lugar à explicação do que falta e por quê. A regra está no servidor: recusa a lista de vendas, o anúncio novo, a aprovação de anúncio e a escolha de "Sem repasse" com comissão. Os outros responsáveis pelo dinheiro do grupo são avisados no sino.
- O grupo de teste Área Gourmet (15% de comissão, "Sem repasse") já fica travado com a regra, até ter um dia.
- **Escolhas minhas, a confirmar:** ver D171. A principal: entregas, baixa de pagamento e pedidos novos não são travados, para não prejudicar quem já comprou.
- Conferido: testes do servidor (repasse, comissão, grupo, avisos) e das telas do Mercado e do grupo; tipos sem erro novo. Não vi a tela. Linha nas jornadas. Nada commitado.

## 2026-12-27 — A comissão do grupo só grava no botão "Salvar"

- Relato dela: a comissão gravava sozinha enquanto digitava (0,7 s depois da última tecla), e chegou a gravar 1% no caminho para outro número. Agora só o botão "Salvar" grava, e só então aparece a janela do repasse. Teste da tela cobre isso. Nada commitado.

## 2026-12-27 — D174: o grupo cuida dos próprios repasses

- Pedido dela, depois de pensar na autonomia dos grupos. Saíram: o bloqueio das vendas por repasse atrasado, a fila de repasses na Moderação e o nome com o valor de cada produtor no cartão do pedido.
- Ficaram: cada pessoa vendo os próprios ganhos, comprovantes, "Não recebi" e os lembretes. Quem tem o financeiro do grupo ainda vê o valor de cada pessoa.
- O aviso do cartão "Comissão e repasse" ainda falava em parar de vender; ela viu e foi corrigido.
- A segunda gestora (acesso total) não recebia os avisos de repasse a pagar; agora recebe. O texto do cartão diz quem é avisado e quando.
- Termos 9.7 e 9.9 reescritos na versão não publicada. **Levar à advogada:** se não suspender muda a responsabilidade da plataforma.
- Conferido: testes do servidor e das telas ligadas. Não vi a tela. Linha nas jornadas. Nada commitado.

## 2026-12-27 — D173: senha e 2FA em "Pix e vendas"

- Pedido dela. Chave Pix (inclusive a primeira), troca e correção de CPF, pedido para vender e comissão pedem senha e código. "Vender pelo grupo" pede toda vez.
- Achado no caminho: o interruptor "Vender pelo grupo" só mudava na tela, sem gravar. Agora desligar pausa os anúncios e impede novos; pedidos já feitos continuam.
- **Em aberto, para ela decidir:** a pessoa aprovada ainda não tem como deixar de vender sozinha. **Escolhas minhas:** ver D173.
- Conferido: testes do servidor e das telas ligadas; tipos sem erro novo. Não vi a tela. Linha nas jornadas. Nada commitado.

## 2026-12-27 — D172: comissão e repasse cadastrados juntos

- Pedido dela. Nas Configurações do grupo, comissão e repasse ficam no mesmo cartão, com um botão Salvar só. Faltando um, nada grava e a janela diz "Marque o dia do repasse" ou "Defina a comissão". O servidor recusa um sem o outro. O "Vender pelo grupo", que também cadastrava o repasse, passou a pedir os dois.
- **Escolhas minhas, a confirmar:** ver D172 (0% conta como comissão definida; "Sem repasse" só com 0% ou 100%).
- Conferido: testes do servidor e das telas ligadas ao tema; tipos sem erro novo. Não vi a tela. Linha das jornadas atualizada. Nada commitado.

## 2026-12-26 — O convite para um grupo chega ao celular e abre Meus grupos

- Pedido dela. O convite já gerava aviso, mas só no sino, dentro do site: `grupo_convite` não estava na lista dos avisos que vão para o celular. Agora vai, com o texto "Agora você pode fazer parte do grupo …", e o toque abre Meus grupos.
- Em `MeusGrupos.vue`, os convites passaram para o alto da tela (ficavam depois da lista de grupos) e aparecem sem recarregar se a tela já estiver aberta. **Escolha minha, a confirmar:** a posição no alto.
- Como antes: outro acesso dado enquanto o convite espera não gera novo aviso (entra no mesmo convite); quem já é membro recebe "Nova permissão" só no sino.
- Conferido: testes de avisos e de membros no servidor, componentes de grupo nas telas, tipos sem erro novo. Não vi a tela nem o aviso num celular de verdade. Linha nas jornadas. Nada commitado.

## 2026-12-26 — Membros do grupo: sem "Compras do grupo", rótulo com maiúscula e aviso de gestora única ao vivo

- Três pedidos dela. (1) "Compras do grupo" saiu da lista de áreas: com a compra pelo grupo desligada, o servidor não oferece mais e recusa conceder (`grupoMemberService.ts`; volta sozinho com `COMPRA_POR_GRUPO=true`). O filtro de 28/11 estava numa lista que esta tela não usa mais. Quem já tinha o acesso continua com a etiqueta, que pode ser tirada no x. (2) "Gestão do grupo (acesso total)" com maiúscula, nas telas e nos avisos. (3) O aviso "Só uma pessoa administra este grupo" muda sem recarregar: convite enviado, vira o amarelo "Convite de gestão enviado, falta a pessoa aceitar"; aceito em outro aparelho, some sozinho (canal do sino).
- **Escolhas minhas, a confirmar:** o aviso amarelo enquanto o convite espera (em vez de sumir já no envio); atualizar só essa parte, sem recarregar a página, para não perder o que está digitado.
- Conferido: 57 testes do servidor e 12 das telas (1 novo); tipos sem erro novo. Não vi a tela. Linha nas jornadas. Nada commitado.

## 2026-12-26 — D170: gerenciar membros do grupo pede senha e código do 2FA

- Pedido dela, fora do congelamento. Convidar, dar e tirar acesso, cancelar convite, adicionar, alterar e remover pessoa do grupo, vincular e desvincular conta só passam com o 2FA ligado, a senha e o código, na mesma janela da chave Pix. Vale 10 minutos na sessão. Aceitar ou recusar convite, sair e pedir acesso não pedem.
- **Servidor:** portão `G2.membros` em `API/src/middleware/doisFatoresParaAlterar.ts`, nas sete rotas de `API/src/index.ts`. O limite de 60 convites por hora agora conta só o pedido já confirmado. As telas não mudaram: a janela já abria sozinha.
- **Escolhas minhas, a confirmar:** o primeiro convite já pede (aqui a primeira vez não é livre); o nome da pessoa e a caixa "produtora" também pedem.
- **Conferido:** 259 testes do servidor (portões e grupo; 2 novos, um deles acusa rota de membros sem o portão), 10 das telas, tipos da API sem erro. Não vi a tela nem o celular. D170 no `docs/DECISION_LOG.md`, linha nova nas jornadas (D2, D3). Nada commitado.
- **Correção no mesmo dia, ela testou:** tirou um acesso 14 segundos depois de confirmar um convite, e não foi pedido nada, porque os 10 minutos ainda valiam. Agora tirar acesso ou cancelar convite pede senha e código toda vez (`G2.tirarAcesso`, confirmação de uso único), e a janela avisa isso. 20 testes do portão e 8 das telas passaram; tipos sem erro novo. Não vi a tela. Limite conhecido: por e-mail, sai 1 código por minuto e 3 a cada 10 minutos.

## 2026-12-26 — Checklist: dez itens fechados (21 de 89)

- Ela informou como feitos os itens 7, 8, 12, 15, 16, 17, 19, 20, 24 e 31. Marcados com `privado/atualizar_checklist.py`, que atualizou também a página 26 da biblioteca, o ZIP e as barras do `README.md`. Até a artesã entrar: 21 de 76. Próximo item: 9 (D2, adicionar a artesã ao grupo).
- Quatro deles são jornadas inteiras: A3, D1, F2 e F7 passaram a `[x]` em `docs/JORNADAS_A_PERCORRER.md` (21 de 43 aprovadas, 4 pela metade, 18 não começadas), e o `README.md`, que ainda dizia 12, foi acertado. A lista "Trechos novos ainda não vistos no celular" não foi mexida. Nada commitado.

## 2026-12-26 — D169: a entrega marcada por engano se desfaz, por 30 minutos e com travas

- Pedido dela, a partir de uma pergunta ("seria necessário poder reverter a entrega?"); fiz do jeito que propus. Fora do congelamento.
- **Servidor:** `API/src/services/marketplace/compraEntrega.ts`, `reverterStatus` passa a aceitar pedido entregue por `desfazerEntrega`: até 30 minutos da marcação; quem pode entregar; sem repasse pago; sem devolução, "não recebi" nem avaliação depois da marcação; não vale para despacho. O pedido volta à etapa anterior, `liberacao_prevista` é apagada, quem comprou recebe "A entrega foi marcada por engano", e o histórico guarda o evento `reverter` com a nota.
- **Telas:** em Vendas, "Entregue" fica desmarcável dentro da janela (`useMercadoVendas.ts`, `entregaDesfazivel`), com texto próprio na confirmação (`ModaisVenda.vue`); a janela "Confirmar entrega?" mostra itens, total e o aviso do desfazer (`ModaisEntrega.vue`).
- **Testes:** servidor, `liberacaoPrevista.test.ts` (3 casos novos, 1 antigo ajustado) e `marketplaceService.test.ts` (1 ajustado): 130 passaram; telas, `desfazerEntrega.test.ts` novo e os 833 passaram; tipos sem erro novo (API limpa, telas em 87 antigos). Não vi a tela.
- **Escolhas minhas, a confirmar:** os 30 minutos; despacho fica de fora; o aviso de entrega sem nota já enviado à moderação não é retirado; o desfazer fica em Vendas (quem só tem a permissão de entregar não o alcança sozinho).
- **Depois, a pedido dela:** botão "Desfazer entrega" também na gaveta de cada entrega do Histórico de entregas (`VenderEntregasHistorico.vue`, `useMercadoEntregas.ts`), com confirmação própria; aparece só dentro dos 30 minutos e fora do despacho. 834 testes das telas passaram. Não vi a tela.
- D169 no `docs/DECISION_LOG.md`, linha nas jornadas, guia 20 da biblioteca atualizado (zip refeito, link religado). Nada commitado.

## 2026-12-26 — "Para colher e separar": o produto abre com a etiqueta de quanto separar

- Pedido dela. O nome do produto na lista já abria a página do anúncio; agora a página mostra, na frente do card, a etiqueta "Para separar: …" com a quantidade paga esperando separação.
- `frontend/src/components/ListaColheita.vue`: o evento `ver-produto` leva junto a quantidade do anúncio, somando os pedidos e juntando as variantes ("1 pote (Grande) · 5 pote (Pequeno)"); o que só aguarda baixa não conta. `VenderVendas.vue` passa isso no endereço (`?separar=`). `ProdutoDetalhe.vue` mostra a etiqueta só para quem está logada, com até 80 caracteres e só letras, números e sinais de quantidade (o endereço qualquer pessoa escreve).
- **Escolha minha, a confirmar:** sob a lente do grupo, a quantidade é a da produtora escolhida no seletor da lista (ou do grupo todo), a mesma que a lista mostra.
- Testes: `ListaColheita.test.ts` (1 ajustado, 1 novo) e `ProdutoDetalhe.separar.test.ts` (novo, 2); todos os testes de componentes, telas e utilitários passaram; tipos em 87 erros antigos. Não vi a tela. Linha nova nas jornadas. Nada commitado.

## 2026-12-26 — Botão voltar do celular fecha as janelas das Configurações, inclusive código e senha

- Pedido dela. Levantei quais janelas das Configurações do perfil ainda não usavam `useBackButtonClose` e liguei: "Apagar conta" (`AtualizarPerfil.vue`); a janela do código "Confirme que é você" (`ConfirmacaoDuasEtapasModal.vue`, voltar = fechar sem confirmar); a janela "Confirme a sua senha" (`ConfirmarSenhaModal.vue`, voltar = Cancelar); "Desconectar a conta?" do Melhor Envio (`MelhorEnvioConta.vue`); "Pedido enviado / Dados salvos" do Quero vender (`VendedorOnboarding.vue` e `GrupoVendedorOnboarding.vue`, voltar = Entendi).
- Estendi ao grupo (escolha minha): histórico do Pix e anúncios excluídos em `AtualizarGrupo.vue`; "Este @ não pode ser usado" em `MeusGrupos.vue`.
- Não mexi: `IdentidadeGate.vue` (a janela que exige a identidade sob a lente do grupo); fechá-la no voltar deixaria a pessoa passar pela exigência. As outras sete janelas de `AtualizarPerfil.vue` e as do cabeçalho do perfil já fechavam.
- Teste novo `JanelasDeConfirmacao.voltar.test.ts` (2 passaram); 596 testes de componentes e telas passaram; tipos em 87 erros antigos. Não vi no celular. Linha nova nas jornadas. Nada commitado.

## 2026-12-26 — Modal de anunciar: sem "Semente crioula" e "É uma doação"; uma pergunta só para perecível e despacho

- Pedido dela. `frontend/src/views/mercado/ModalNovoAnuncio.vue`: saíram as caixas "Semente crioula" e "É uma doação (sem preço)" e os dois blocos da declaração de sementes. O formulário continua nascendo com as duas desligadas e o servidor continua aceitando os campos; só não há mais como marcá-los na tela.
- A caixa "Pode ser enviado pelos Correios (produto não perecível)" e a pergunta "Este produto é perecível?" viraram uma pergunta só. "Sim, é perecível" grava `perecivel = true` e `enviavel_correios = false`; "Não é perecível" grava `perecivel = false` e `enviavel_correios = true`. Os textos trocaram "Correios" por "despacho".
- **Consequência (escolha minha, a confirmar):** todo produto não perecível passa a pedir o peso, porque o servidor exige peso de anúncio despachável, mesmo de quem não despacha. `useMercadoAnuncios.ts`: a mensagem da pergunta do perecível vem antes da do peso.
- O modal de editar anúncio não tinha esses campos e não mudou. A fila de sementes da Moderação e as telas de sementes não foram tocadas.
- Conferido: 77 testes das telas passaram; tipos em 87 erros antigos, nenhum novo. Não há teste automático deste modal e não vi a tela. Linha nova nas jornadas. Nada commitado.

## 2026-12-26 — Teclado numérico na janela "Confirme que é você"; ajustes do ambiente de desenvolvimento

- **Teclado numérico** (pedido dela): em `frontend/src/components/ConfirmacaoDuasEtapasModal.vue` o `inputmode` estava escrito direto no `n-input` e ia para a moldura, não para o campo; o celular abria o teclado inteiro. Agora vai por `input-props`. Código por e-mail (o do cadastro de senha) abre o teclado numérico; no aplicativo autenticador fica o teclado inteiro, porque o campo aceita código de reserva com letras (escolha minha). Teste novo `ConfirmacaoDuasEtapasModal.teclado.test.ts` (2 passaram). Não vi no celular.
- **Pix pelo banco em Homologação voltou a ligar**: a credencial do Efí tinha `webhook.read` e a lista fixa de escopos recusava a conta; ela tirou a permissão no painel e a API precisou reiniciar (a recusa dura até a próxima partida).
- **Melhor Envio, erro `invalid_client`**: `MELHOR_ENVIO_REDIRECT_URI` apontava para um túnel morto. Troquei a linha no `API/.env.docker` para o túnel atual, com a autorização dela, e recriei a API com `scripts/federacao-dev.sh subir --tuneis`. O mesmo endereço precisa estar no aplicativo do Melhor Envio (sandbox); isso é com ela.
- **Conta de teste apagada duas vezes** a pedido dela (ensaio em transação desfeita, depois de verdade); unidades do NIP Artes devolvidas ao estoque.
- Nada commitado.

## 2026-12-26 — D168: três mitigações do mapa do Pix implementadas (itens 1, 5 e 6)

Pedido dela ("sim"), depois da lista de mitigações. Fora do congelamento.

- **Lista fixa de bancos e "copia e cola" conferido** (S5): novo `API/src/services/marketplace/pixBanco/bancosAceitos.ts`; `configPixBanco.ts` recusa `URL_API`/`URL_TOKEN` fora da lista (hoje só o Efí); `clienteApiPix.ts` confere o código devolvido antes de gravar (bem formado, de cobrança, apontando para domínio do mesmo banco). Recusado, o pedido cai no Pix com comprovante.
- **Aviso de mudança da ligação** (S5): novo `pixBanco/pixBancoLigacao.ts`, chamado na partida por `pixBancoVarreduraService.ts`; registra na trilha da moderação (`moderacao_evento`, alvo `pix_banco`) e avisa a moderação no sino quando banco, chave ou dono de uma conta mudam. Sem mudança de esquema.
- **Vigia das telas** (S3, F3): novo `scripts/vigia-das-telas.sh` (`gerar` e `conferir`), para rodar fora do servidor.
- Testes: `pixBanco.test.ts` com 3 casos novos (36 passaram) e `marketplaceService.test.ts` (161 no total, todos passaram); `tsc --noEmit` da API sem erros. O vigia foi ensaiado no computador com um arquivo alterado e um apagado: acusou os dois.
- **Não conferido:** com o banco de verdade. A conta de desenvolvimento não está ligada: o log da API diz "permissão não permitida (webhook.read)" desde a mudança dos escopos (não é desta entrega). O domínio da cobrança do Efí em Produção não foi visto, só o de Homologação.
- **Escolhas minhas, a confirmar:** domínios aceitos para a cobrança do Efí (`sejaefi.com.br`, `efipay.com.br`, `gerencianet.com.br`); aviso só no sino, sem push.
- Textos: D168 em `docs/DECISION_LOG.md`; `docs/COMO_FUNCIONA_O_PAGAMENTO` (md e html), `docs/COMO_LIGAR_O_PIX_PELO_BANCO.md`, `docs/DEPLOY_VPS.md` (vigia nas conferências), `API/exemplo.env.docker`; mapa do Pix (md, html e página 14 da biblioteca) e página 13. Links do celular religados. Nada commitado.

## 2026-12-26 — Mitigações para os cinco caminhos críticos do mapa do Pix

- Pedido dela: o que dá para implementar agora, ainda em desenvolvimento, e o que anotar como boa prática para o deploy, contra os caminhos críticos (S1, S2, S3, S5 e F3). Escrito em `privado/seguranca_abertos/MITIGACOES_DOS_CAMINHOS_CRITICOS_2026-12-26.md`: as defesas que continuam valendo com o servidor invadido, caminho por caminho, sete itens de código em ordem e a lista para o dia do deploy.
- É só proposta: nada foi implementado nem testado, e os sete itens estão fora do congelamento. Aguardando ela dizer quais fazer. Nada commitado.

## 2026-12-26 — Biblioteca de estudos: nove guias novos (17 a 25)

- Pedido dela ("faça todos"), a partir da lista que propus: 17 De "Quero vender" ao primeiro anúncio; 18 Devolução, reembolso e cancelamento; 19 Os avisos: sino, celular e e-mail; 20 As formas de entrega; 21 As defesas da porta de entrada; 22 Como ler os alertas da aba Segurança; 23 A rede do servidor; 24 A moderação por dentro; 25 Mensalidade e nota fiscal. Cinco frentes em paralelo, cada afirmação conferida no código; 6 ou 7 desenhos e 3 perguntas por guia; cerca de 11.500 caracteres cada.
- A biblioteca foi a 25 leituras: `index.html` (cartões "Novo" nos grupos "Da compra ao repasse" e "Operação e qualidade"), `INDICE.md`, `privado/estudos/servir_biblioteca.py` (lista de arquivos) e `biblioteca.zip` atualizados; link 8768 religado, as nove páginas respondem. Conferi nas nove: estrutura igual à do modelo, desenhos numerados, nenhum link quebrado, caminhos de "Onde conferir" existentes. Vi o índice na largura de celular; cada frente viu dois desenhos da sua página. Ninguém leu as páginas inteiras em tela.
- "Entrega em mãos" não existe como forma própria no código: são Delivery, retirada e despacho; o motoboy cumpre o Delivery. O guia 20 diz isso.
- Achados no código, NÃO corrigidos. Conferidos por mim: (1) a situação da mensalidade ignora o preço (`mensalidadeService.ts`, `derivar`): sem preço definido a tela não mostra o Pix, mas o período vence e a conta é suspensa após a tolerância; (2) a consulta de dados pessoais pela moderação entrega os dados mesmo se o registro falhar (`consultaDadosService.ts`, `registrarPessoa` nunca lança); (3) o limite geral de 300 por minuto por conta nunca vale, porque `globalRateLimiter` roda antes da autenticação (`index.ts:589`); só valem os 200 por IP.
- Achados relatados pelas frentes e não conferidos por mim: aceite automático da devolução sem prazo para o comprovante do reembolso; reembolso em venda de grupo pede `produtos / gerenciar` e a baixa pede `financeiro / gerenciar`; D160 diz que moderadora sem identidade fica barrada no cartão e o código barra só o arquivo; faixas da Cloudflare num quarto lugar (`API/src/utils/getClientIP.ts`) que o guia de deploy não lista; captcha só no login com senha; `motoboy_avisou` e `corrida_cancelada` fora do push; `revoke` do grupo não volta `is_vendedor`; suspensão por denúncia pode aparecer duas vezes na linha do tempo; vários comentários de código desatualizados. Nada commitado.

## 2026-12-26 — Biblioteca de estudos: mais diagramas nas 16 páginas

- Pedido dela: "use diagramas nos arquivos html para deixar mais fácil de entender". Entraram 59 desenhos novos (de 48 para 107 no total), só com os quatro tipos que as páginas já tinham (percurso, dois caminhos, linha do tempo, divisão proporcional) e só com fatos e números já conferidos no texto. Totais por página: 01 6, 02 6, 03 6, 04 7, 05 7, 06 7, 07 6, 08 6, 09 5, 10 6, 11 6, 12 7, 13 9, 14 7, 15 3, 16 13.
- Conferido por mim nas 16: numeração e rodapés em ordem, nenhum link de desenho quebrado, nenhuma classe sem estilo, tudo fora de `<main>` idêntico à cópia `privado/estudos/biblioteca_feirinha_antes_dos_diagramas_2026-12-26.tgz`. Vi três páginas (02, 07 e 13) renderizadas na largura de celular pelo Chromium sem tela; as outras 13 não foram vistas.
- O mapa do Pix em `privado/seguranca_abertos/` (`.html`) recebeu os mesmos desenhos da página 14. O guia do pagamento em `docs/` ficou sem desenhos novos: aquele arquivo não tem o estilo desses blocos.
- Depois, a pedido dela, a seção 01 da página 01 ganhou a explicação de quando o pote (`produto_unidade`) fica reservado e quando deixa de estar, com um desenho novo (a página foi a 7; total 108). Conferido no código (`compraEstoque.ts`, `claimUnits`).
- `biblioteca.zip` refeito e o link da biblioteca (8768) religado. Nada commitado.

## 2026-12-26 — Biblioteca de estudos: passe didático nas 16 páginas

- Pedido dela: "deixe todos os htmls mais didáticos". Mesmas seis frentes da revisão: ideia em palavras comuns antes do nome técnico, um termo novo por vez, um exemplo seguido do começo ao fim com valores, o porquê de cada regra, passos em lista numerada, respostas das perguntas com o raciocínio. Fatos e números da revisão anterior não mudaram; parte dos nomes de código saiu do corpo do texto e ficou só em "Onde conferir".
- Tamanho do texto: páginas 01 a 12 cresceram de 19% a 26%; 13 e 14, 12% e 16%; 15, 3% (só explicação de termos, opiniões intactas); 16, 14%. Conferi que tudo fora de `<main>`, os ids, as classes e os links ficaram idênticos à cópia `privado/estudos/biblioteca_feirinha_antes_do_passe_didatico_2026-12-26.tgz`.
- Levados junto, para não ficarem diferentes das páginas: `docs/COMO_FUNCIONA_O_PAGAMENTO.md` e `.html` (iguais à página 13) e o mapa do Pix em `privado/seguranca_abertos/` (`.md` e `.html`, iguais à página 14). Nenhuma gravidade do mapa mudou.
- Uma frase do guia do pagamento (seção 2.4) explica por que o padrão do Pix pede a conferência do certificado; é o motivo conhecido da regra, não vem do código.
- `biblioteca.zip` refeito e os dois links do celular religados. Ninguém leu as páginas na tela. Nada commitado.

## 2026-12-26 — Correções que a revisão da biblioteca levantou (código e textos de origem)

Pedido dela: "conserte todos esses erros que você encontrou, e também atualize o conteúdo dos links".

- **Exclusão de conta** (`API/src/services/user/userService.ts`): o arquivo do documento de identidade passa a ser apagado do bucket privado (`deletePrivateFile`); só o legado com URL completa ainda usa o bucket principal.
- **Consulta de documento pela moderação** (`identidadeService.ts`, `moderacaoEventoService.ts`): nova `registrarOuFalhar`; se a gravação do registro falhar, a consulta para e o arquivo não é lido. Agora o código faz o que a D138 diz.
- **Senha em formato antigo** (`userService.ts`): o login chama `atualizarFormatoSeNecessario` depois de conferir a senha.
- Testes novos em `passwordHash.test.ts`, `identidadeService.test.ts` e `contaExclusao.test.ts`: 3 conjuntos, 26 testes, todos passaram. `tsc --noEmit` da API sem erros. Nada foi visto em tela nem num bucket de verdade.
- **Não mexi:** cookie de sessão de 24 h com sessão de 30 dias. Não é erro, é escolha de quanto tempo a pessoa fica conectada; decisão dela.
- **Textos:** guia do pagamento (`docs/`, `.md` e `.html`) com as cinco imprecisões que faltavam; mapa do Pix em `privado/seguranca_abertos/` (`.md` e `.html`) em dia com a página 14, sem mudar gravidade. Páginas 03 e 09 da biblioteca atualizadas para descrever o código já corrigido; `biblioteca.zip` refeito.
- Os dois links do celular (8765 e 8768) religados e conferidos por pedido ao servidor. Nada commitado.

## 2026-12-26 — Biblioteca de estudos: as 16 páginas revistas com o código ao lado

- Pedido dela: "melhore os textos, deixando eles com precisão técnica", para os HTMLs de `privado/estudos/biblioteca_feirinha/`. Seis revisões em paralelo conferiram cada afirmação com o código e trocaram o vago pelo exato (nomes de função, rota, tabela, variável, números). Só o texto dentro de `<main>` mudou; conferi que o resto de cada arquivo ficou idêntico à cópia guardada em `privado/estudos/biblioteca_feirinha_antes_da_revisao_2026-12-26.tgz`. As páginas 01 a 12 cresceram de 31% a 52%; 13 a 16, de 3% a 26%. `biblioteca.zip` refeito. `index.html` e `INDICE.md` não mudaram.
- A página 15 (reflexão pessoal) recebeu só correção de fatos: 161 arquivos de teste da API (dizia 162), 17 de 43 jornadas aprovadas (dizia 12), 7.351 linhas nos serviços de compra (dizia ~9.600).
- Guia do pagamento (`docs/`, `.md` e `.html`): duas frases acertadas (baixa à mão antes do banco; os botões do comprovante voltam se a cobrança encerrar sem pagamento).
- Achados no código (corrigidos no mesmo dia, ver a entrada acima, menos o item 4): (1) a exclusão de conta apaga o documento de identidade com `deleteFile`, que aponta para o bucket público (`userService.ts:1259`); (2) a consulta de documento pela moderação entrega o arquivo mesmo se o registro falhar (`moderacaoEventoService.ts:108`), diferente do que a D138 diz; (3) a senha em bcrypt não é convertida no login, porque `atualizarFormatoSeNecessario` só é chamada por `verifyCredentials`, que o login não usa; (4) o cookie de sessão dura 24 h e a sessão 30 dias (lido pela revisão, não conferido por mim).
- Em aberto: o mapa do Pix em `privado/seguranca_abertos/` (`.md` e `.html`) ficou atrás da página 14 (troca de chave agora pede código, `PIX_BANCO_<n>_DONO` não existe, entre outros); cinco imprecisões menores no guia do pagamento. Os dois servidores do celular precisam ser religados para mostrar as páginas novas. Nada commitado.

## 2026-12-26 — Janela "Pagamento PIX": sem "Anexar comprovante" e sem "WhatsApp" no Pix conferido pelo banco

- Pedido dela. `frontend/src/views/mercado/ModalPagamentoPix.vue`: quando a cobrança é conferida pelo banco (`confirmacao_automatica`), a janela não mostra os dois botões nem o campo de arquivo. No Pix com comprovante nada mudou (escolha minha, a confirmar).
- Teste novo: `frontend/src/views/__tests__/ModalPagamentoPix.botoes.test.ts` (2 passaram). Tipos: 87 erros antigos, nenhum neste arquivo. Não vi a tela.
- Consequência: quem pagar pela chave, e não pelo QR, não tem mais onde anexar o comprovante no site; fala com quem vende, que dá a baixa à mão. O servidor continua aceitando comprovante; só os botões saíram. Documento do pagamento (`.md` e `.html`) e link do celular atualizados.
- Linha nova em "Trechos novos" das jornadas. Nada commitado.

## 2026-12-26 — Checklist: conferência do certificado do banco no aviso (mTLS)

- Pedido dela: no deploy, ligar a conferência do certificado do banco no aviso. Entrou como item 89 da Fase 3 de `privado/CHECKLIST_DO_TESTE.md` (depois do 49; a lista passou de 88 para 89) e o gráfico foi refeito (o script também atualizou as barras do `README.md`).
- `docs/DEPLOY_VPS.md`, seção 13.1: nota pedindo para decidir o certificado antes de ligar o aviso no servidor.
- Em aberto, decisão dela: com a Cloudflare na frente no modo comum a conferência não funciona. Falta escolher como o aviso chega ao servidor. Nada commitado.

## 2026-12-26 — Documento do pagamento: o servidor não pergunta ao banco sobre cobrança já paga

- Pergunta dela: a rodada de minuto em minuto fica perguntando sobre pagamento já pago? Não. Conferido em `compraPagamento.ts` (`varrerPixDoBanco` e `conferirPixNoBanco`): a varredura só pega cobrança sem a marca de "encerrada".
- A pedido dela, a explicação entrou em `docs/COMO_FUNCIONA_O_PAGAMENTO.html` e `.md`, no passo "O servidor pergunta ao banco": os quatro casos em que a cobrança é encerrada e o teto de 200 por rodada.
- Segunda dúvida dela: a frase "pagar digitando a chave" parecia falar do "copia e cola". Reescrita nos dois arquivos: QR e "copia e cola" valem igual; o caso sem ligação com a cobrança é o Pix feito pela chave, como transferência comum (regra do Pix, não testada no Efí).
- Link do celular religado com a página nova. Nenhum código mudou. Nada commitado.

## 2026-12-25 — Mapa: como o Pix pode ser desviado e como um pedido pode ficar "pago" sem ter sido

Pedido dela, a partir de uma frase do guia do pagamento. O mapa ficou em `privado/seguranca_abertos/MAPA_DESVIO_DO_PIX_E_BAIXA_FALSA_2026-12-25.md` (fora do repositório público, porque lista pontos ainda abertos).

- **O que tem:** 27 caminhos, classificados em Crítica, Alta, Média, Baixa e Fechado, em duas partes: depois de invadir o servidor, e sem invadir (conta roubada, gente de dentro do grupo, quem compra, e o que acontece fora do site). Cada um diz como, o que já protege, o que falta, e o que eu conferi no código ou não.
- **Foi leitura, não teste:** nada foi atacado.
- **Achados novos da leitura:** o "copia e cola" devolvido pelo banco é gravado sem conferência (um endereço de banco trocado no arquivo de ambiente desvia e ainda dá baixa falsa); não encontrei histórico das trocas da chave de recebimento da pessoa e do grupo; quando o banco falha, o pedido cai na chave cadastrada no site, que no NIP Artes está diferente da conta do banco.
- **Nada foi corrigido:** o arquivo termina com oito propostas em ordem, para ela decidir.

## 2026-12-25 — Guias em dia: o aviso do banco fechou um pedido em Homologação

Ela perguntou se foi o aviso do banco (webhook) que confirmou o pagamento das 22:19 ao NIP Artes. Foi: a chamada do Efí chegou às 22:19:41 e o pedido de R$ 5,00 ficou pago às 22:19:42, com o servidor em modo "só o aviso" (`PIX_BANCO_SO_WEBHOOK=true`), em que ele não pergunta ao banco por conta própria.

- **Guias corrigidos (pedido dela):** `COMO_FUNCIONA_O_PAGAMENTO` (HTML e `.md`), `COMO_LIGAR_O_PIX_PELO_BANCO.md` (cabeçalho e as duas tabelas de "o que foi feito") e `DEPLOY_VPS.md` deixaram de dizer que o aviso nunca fechou um pedido com banco de verdade. Agora dizem: testado em Homologação, com e sem o aviso; em Produção, com dinheiro de verdade, não.
- **Link do celular religado** com a versão nova do HTML.
- **Tarifa do banco explicada no documento (pedido dela, em seguida):** a seção 4.6 de `COMO_FUNCIONA_O_PAGAMENTO` (HTML e `.md`) passou a dizer quem paga a tarifa numa venda de grupo (o grupo; a divisão e os repasses são calculados sobre o valor cheio), por que, e quanto isso custa, com o exemplo de R$ 100. Ela concordou com o desenho atual; nada mudou no código. Link religado de novo.
- **Frase da "garantia" reescrita (pedido dela):** o passo "O servidor confere essa lista" dizia que a conferência "garante que ninguém tira dinheiro da conta". Agora explica que o limite fica no banco, que a conferência impede o servidor de guardar uma credencial que mova dinheiro, e traz quatro ressalvas (vendas seguintes podem ser desviadas, a credencial ainda lê, depende de o banco informar as permissões, o servidor confia na resposta do banco). Link religado.
- **Fica para ela:** tirar `PIX_BANCO_SO_WEBHOOK=true` quando terminar o teste; conferir o alerta do log (chave Pix cadastrada no site diferente de `PIX_BANCO_1_CHAVE`).

## 2026-12-25 — Teclado numérico para o código do 2FA

Pedido dela: na hora de escrever o código do 2FA, abrir o teclado de números em vez do teclado inteiro.

- **O que mudou:** os cinco campos que aceitam só os 6 dígitos passaram a pedir o teclado numérico do celular (e a sugerir o código que chega, onde o aparelho oferece isso): código por e-mail no login, configuração obrigatória do 2FA no login, confirmar a configuração e desligar por e-mail em Configurações, e código por e-mail na troca de senha.
- **O que ficou com o teclado inteiro, de propósito:** os campos que também aceitam o código de backup (login pelo aplicativo, desligar o 2FA, gerar novos códigos de backup, troca de senha pelo aplicativo). O código de backup tem letras; com o teclado numérico não daria para digitá-lo.
- **Como foi conferido:** nenhum erro de tipo nos três arquivos; teste da tela de login passa. **Não conferido** no celular (linha nova em JORNADAS).

## 2026-12-25 — Modo de teste do aviso: só o webhook fecha pedido

Ela pediu para tirar o que fazia o pedido ficar pago sozinho sem o webhook, para testar o webhook de verdade. O que fechava o pedido era a pergunta do próprio servidor ao banco (de minuto em minuto, no "Já paguei" e na conferência automática da tela).

- **O que eu fiz:** em vez de apagar essa pergunta, criei a linha `PIX_BANCO_SO_WEBHOOK=true`. Com ela, o servidor não pergunta nada por conta própria e só o aviso do banco fecha pedido. **Escolha minha, dita a ela:** não apaguei o código porque, sem a pergunta periódica, um aviso perdido deixa o pedido preso; a linha só vale em desenvolvimento e a API não sobe com ela em produção.
- **No ambiente dela:** a linha está ativa e o log mostra o modo de teste, a conta ligada e o aviso cadastrado. Tirar a linha ao terminar.
- **Como foi conferido:** teste novo (31 no arquivo) e o log depois da subida. Guias e a página do celular atualizados.

## 2026-12-25 — Guias do pagamento atualizados com o que o teste do Efí mostrou (texto, HTML e a página do celular)

Pedido dela. `COMO_LIGAR_O_PIX_PELO_BANCO.md`, `COMO_FUNCIONA_O_PAGAMENTO.md` e a versão em HTML passaram a dizer o que já foi feito com o Efí em Homologação (conta ligada, cobrança criada, pedido de R$ 5,00 pago sozinho, aviso do banco cadastrado por túnel) e o que falta (um pedido fechado pelo aviso; qualquer coisa em Produção). O guia de como funciona ganhou: quem é avisado quando o pedido fica pago, o teste e as novas tentativas do cadastro do aviso, a nota do certificado do banco, a linha `CABECALHOS` do Efí, o que os scripts de subir escrevem no env e como ler o log. A página que ela abre no celular pela rede privada foi trocada pela versão nova (o programa que a serve guarda a página na memória, então foi reiniciado). A outra cópia, servida no wi-fi de casa, não foi mexida.

## 2026-12-25 — O webhook foi cadastrado no Efí de verdade (Homologação)

Ela subiu com túneis e o log mostrava a conta ligada, mas o Efí recusava o endereço do aviso: "A autenticação de TLS mútuo não está configurada na URL informada". Faltava a linha `PIX_BANCO_1_CABECALHOS`, que estava com `#`. Com ela ativa, o log mostrou "aviso do banco (webhook) cadastrado".

- **O que este teste confirmou, com o banco de verdade:** a credencial voltou a ser aceita (ela corrigiu o segredo); o script escreveu o endereço do túnel da API no env; o aviso de teste do Efí chegou ao servidor, com o `/pix` no fim, e recebeu 200; o Efí aceita endereço de túnel; a opção de dispensar a conferência do certificado (só documentada em inglês) existe e funciona; mandar esse cabeçalho em todas as chamadas não atrapalha.
- **O que falta:** uma compra de até R$ 10,00 para ver o pedido fechar pelo aviso, em segundos.
- **Guia:** as tabelas de "confirmado / não confirmado" das seções 14 e 15 foram atualizadas, e a linha do cabeçalho passou a ser escrita entre aspas simples.

## 2026-12-25 — `scripts/subir.sh --webhook`: endereço público só para a API

Pedido dela: para testar o webhook é preciso um endereço público para a API; criar isso como opção do script de subir.

- **A opção:** `scripts/subir.sh --webhook` liga tudo como no `--sem-tuneis` e abre um túnel só, o da API da feirinha dela. O endereço sorteado é passado à API, que cadastra o aviso no banco sozinha. As telas continuam em localhost.
- **Robustez:** quando o banco recusa o endereço porque o túnel acabou de abrir, a API agora tenta de novo em 30 s, 90 s e 4 min, em vez de desistir até a próxima subida.
- **Em seguida, a pedido dela:** com túnel aberto (os quatro, ou só o da API), o script escreve o endereço da API no `API/.env.docker`, na linha `PIX_BANCO_WEBHOOK_URL_BASE`, e tira o `#`; sem túnel (ou no `parar`), põe o `#` de volta, mas só se o endereço for de túnel. Só essa linha muda.
- **Como foi conferido:** os dois scripts e o arquivo novo do compose validam, a ajuda mostra a opção, os testes do Pix pelo banco passam e a função que escreve no env foi exercitada num arquivo de mentira (sete casos). **Não rodei a subida com túnel de verdade**, porque ela abre um endereço público para o computador dela.

## 2026-12-25 — Guia: como configurar o webhook do Efí em Homologação

Pedido dela. O passo 10 da seção 15 do guia do Pix pelo banco foi reescrito por inteiro: o que é preciso ter, as duas linhas do arquivo de ambiente, ligar com túneis, o que ler no log, a compra de teste, o que muda a cada subida e como desligar. Ganhou uma tabela com as mensagens de erro que o Efí devolve no cadastro. **Ponto incerto, escrito no guia:** a opção de dispensar a conferência do certificado do Efí só aparece na documentação em inglês, mais antiga; a em português, mais nova, não a traz. Se o Efí recusar o túnel, o guia diz o que fazer. Nada disso foi testado.

## 2026-12-25 — O aviso "Pagamento confirmado" abre o card da compra, sem janela

Pedido dela: tocar no aviso de pagamento confirmado deve abrir Minhas compras parado no card aberto daquela compra. Já abria a aba, o card e rolava até ele, mas uma janela explicando a etapa aparecia por cima. Para esse aviso a janela saiu; os outros avisos de etapa (separado, conferido, entregue) continuam com ela. Teste novo da tela passa. **Não conferido** no celular.

Também hoje: ela relatou que o aviso de pagamento não apareceu para a conta dela no grupo NIP Artes. No servidor os quatro avisos foram gerados e estão no sino, e um aviso de teste enviado aos dois aparelhos da conta foi aceito pelos serviços do Google e da Mozilla. Falta ela dizer se o teste apareceu na tela do celular.

## 2026-12-25 — "Pagamento recebido" chega a quem cuida da conta do grupo, com o valor

Ideia dela: um aviso a cada pagamento serve de lembrete para quem é dono da conta. O aviso já existia, mas na venda de grupo ia só para a pessoa que consta como vendedora do pedido.

- **O que mudou:** na venda de grupo, "Pagamento recebido" vai também para quem criou o grupo, quem tem `perfil / gerenciar` e quem tem `financeiro / gerenciar`. O texto passou a dizer o valor e o nome do grupo ("O grupo Tal recebeu um Pix de R$ 12,50 de um pedido."); na venda pessoal, o valor. Cada pessoa recebe um aviso só.
- **O que não mudou:** quem dá a baixa à mão continua sem receber aviso do próprio toque; quem comprou recebe "Pagamento confirmado".
- **Como foi conferido:** teste novo e as suítes de pagamento e de mercado (202) passam. **Não conferido** no celular. Quem tem só o acesso de financeiro pode não conseguir abrir o pedido a partir do aviso (a lista de vendas pede outro acesso).
- **Também hoje, com o Efí em Homologação:** a cobrança de um pedido de R$ 97,36 foi criada no banco (segundo passo confirmado com banco de verdade). Ela não fecha sozinha porque em Homologação só valores até R$ 10,00 são dados como pagos.
- **Pagamento e confirmação testados em Homologação (ela informou):** o aviso no topo de `docs/COMO_FUNCIONA_O_PAGAMENTO.html`, do `.md` irmão e do guia `COMO_LIGAR_O_PIX_PELO_BANCO.md` deixou de dizer "nunca testado com um banco de verdade": agora diz que a cobrança, o pagamento e o pedido ficando pago sozinho foram testados com o Efí em Homologação, e que Produção (dinheiro de verdade) não foi. Sobre o aviso do banco (webhook) escrevi "sem teste com banco registrado", porque não sei se a confirmação veio por ele: a confirmar com ela.

## 2026-12-25 — Primeira conversa com um banco de verdade: o Efí aceitou a conta em Homologação

Ela preencheu o bloco do Efí no computador e o log não mostrava nada. Causa: as linhas estavam preenchidas, mas ainda com `#` na frente, e os endereços eram os de Produção. Com o `#` tirado e os endereços de Homologação (`pix-h.api`), o log mostrou `LIGADO para o grupo "NIP Artes"`.

- **O que isso prova:** o pedido de acesso do sistema funciona com o Efí de verdade (credencial, certificado e conferência das permissões). É a primeira vez que o Pix pelo banco fala com um banco real.
- **O que ainda não foi testado:** criar a cobrança, o pedido ficar pago sozinho e o aviso do banco.
- **Guia:** a tabela de erros do passo 8 ganhou a linha "nenhuma linha com 🏦", e o cabeçalho e a tabela da seção 15 dizem o que já foi feito.

## 2026-12-25 — Guia novo: como funciona o pagamento e para que serve cada variável

Pedido dela. `docs/COMO_FUNCIONA_O_PAGAMENTO.md` explica os dois jeitos de saber que o Pix caiu (comprovante e conferência pelo banco), a vida de um pedido, o aviso do banco, o que acontece quando algo sai do caminho e, variável por variável, o que o sistema faz com cada linha do arquivo de ambiente ligada a pagamento. As afirmações foram conferidas no código. De passagem, saíram do guia do pagamento manual duas frases antigas que diziam que a mensalidade é confirmada por API (não é: é comprovante conferido à mão).

## 2026-12-25 — Pix pelo banco no computador dela: seção nova no guia

Pedido dela: instruções para ligar o Pix pelo banco no ambiente de teste do próprio computador.

- **Guia:** seção 15 nova, com dois caminhos. A: Banco de Mentira, sem conta em banco. B: Efí em Homologação, com conta de verdade e dinheiro de mentira (cobrança de até R$ 10,00 é dada como paga sozinha), incluindo o aviso do banco por túnel.
- **O que precisou mudar para as instruções funcionarem:** o container da API no computador não enxergava a pasta dos segredos; agora o `compose.yaml` monta `API/secrets/pix-banco/` no mesmo caminho do servidor, e o script de subir cria a pasta. Com túneis, o script passa à API o endereço público dela para o aviso do banco, e a página de pagar do banco de mentira passa a abrir também no celular.
- **Como foi conferido:** os arquivos do compose e o script validam; o comando que busca o id roda no banco dela; os 29 testes do Pix pelo banco passam. **Não conferido:** nenhum dos dois caminhos foi percorrido pela tela, e o B depende de uma conta no Efí. As mudanças do compose só valem na próxima vez que ela ligar as feirinhas.

## 2026-12-25 — O código fica só onde importa; quem só compra confirma por e-mail

Ela perguntou se tinha ficado bom. Respondi que para quem vende sim, e que para quem só compra estava rígido demais; ela aprovou a lista de ajustes.

- **Salvam direto, sem código:** descrição, foto, horários, formas de entrega, vitrine pública e desligar avisos.
- **Continuam pedindo código:** chave Pix, CPF, cadastro fiscal, CNPJ, repasse, comissão, WhatsApp, redes sociais, endereços, nome e @, senha, exclusão da conta e 2FA de aplicativo.
- **Quem só compra e não tem 2FA:** não é mais barrada ao mudar endereço ou WhatsApp; recebe um código no e-mail.
- **Chave Pix:** código e senha na mesma janela, em vez de duas seguidas.
- **Decidido sem mexer em código:** o login pelo Google não pede segundo fator, e quem vende pode desligar o 2FA.
- **Como foi conferido:** 17 testes dos portões e as suítes ligadas (240) passam; telas de perfil e grupo também. **Não conferido** na tela nem no celular. Registrado como D167.

## 2026-12-25 — Código de confirmação, senha para quem entrou pelo Google e 2FA automático para quem vende

Pedido dela, em seguida ao anterior.

- **Cadastrar senha:** quem entrou pelo Google e não tem senha cadastra em Configurações → Senha, confirmando com um código mandado ao e-mail.
- **Para vender ou criar grupo:** só com senha cadastrada; sem ela, uma janela explica e leva à seção Senha. Quando o pedido dá certo, o sistema liga o 2FA por e-mail da conta e avisa por quê.
- **Código antes de alterar:** mudar algo já preenchido nas configurações (perfil e grupo), trocar a senha, pedir a exclusão da conta e ligar o 2FA de aplicativo abrem uma janela pedindo o código. Depois de confirmar, vale por 10 minutos naquela sessão. Exclusão, chave Pix e cadastro fiscal pedem também a senha.
- **Como a tela faz:** uma janela só, para o app inteiro. Quando o servidor pede o código, ela abre, e depois de confirmar o pedido original é repetido sozinho; as telas de configuração não precisaram mudar.
- **Ponto de atenção:** o login pelo Google não pede 2FA (já era assim). Registrado na D166 como coisa a decidir.
- **Como foi conferido:** testes do servidor (231 nas oito suítes ligadas) e da tela (235 + 4 novos) passam. **Não conferido:** nenhuma janela vista na tela, nem o e-mail do código de verdade (linha nova em JORNADAS).

## 2026-12-25 — Alterar o que já está preenchido pede 2FA; chave Pix do grupo é do financeiro

Pedido dela: só altera a chave Pix e os dados do grupo quem tem a autorização certa e 2FA cadastrado; o mesmo para as configurações do perfil; a primeira vez preenchendo não exige.

- **O que passou a valer:** nas configurações do perfil e do grupo, mudar ou apagar algo já preenchido exige que a conta tenha a verificação em duas etapas. Preencher o que está vazio continua livre. O servidor confere no banco de dados se já havia algo.
- **No grupo:** chave Pix e dia do repasse agora pedem `financeiro / gerenciar`; o resto pede `perfil / gerenciar`, que já existia (não foi preciso criar nem mexer no SQL canônico).
- **Na tela:** quando o servidor recusa, abre uma janela "Ative a verificação em duas etapas" dizendo onde ativar.
- **Para os testes dela:** as contas de exemplo não têm 2FA. Ou se ativa o 2FA nelas, ou se põe `DOIS_FATORES_EXIGIR=false` no `API/.env.docker` (só vale em desenvolvimento).
- **Escolhas minhas e o que ficou de fora:** listados na D165.
- **Como foi conferido:** 8 testes novos e as suítes de grupo, segurança e autenticação (196) passam. **Não conferido** na tela nem no celular (linha nova em JORNADAS).

## 2026-12-25 — "Recuperar" um anúncio sem estoque ou reprovado agora aparece no histórico

Ela recuperou um anúncio do grupo NIP Artes pela lista "Anúncios excluídos" e o histórico não mostrou a recuperação.

- **Causa:** a linha "Anúncio recuperado" só era gravada para o anúncio excluído de verdade (pelo ícone da lixeira). O dela estava na lista por falta de estoque; nesse caso "Recuperar" é só uma edição, e a edição não gravava a linha. O mesmo valia para o anúncio reprovado pelo grupo.
- **O que mudou:** a edição que tira o anúncio da lista grava "Anúncio recuperado: estava sem estoque" ou "estava reprovado". Edição que não tira da lista (anúncio pessoal que segue sem estoque) não grava.
- **Não corrigido para trás:** a recuperação que ela fez às 15h01 ficou sem a linha; o histórico não foi reescrito.
- **Como foi conferido:** testes de anúncios e de grupo (181) passam, com os dois casos novos. **Não conferido** na tela.

## 2026-12-25 — Aviso do banco (webhook): o pedido fecha em segundos

Decisão dela, depois de conversarmos sobre o padrão do Banco Central: quando a pessoa paga, o sistema dizer sozinho que ela pagou traz satisfação para quem pagou.

- **O que passou a existir:** a conta ligada ao banco (PIX_BANCO_*) pode receber o aviso do banco quando o Pix cai. O pedido fica "pago" em um ou dois segundos, e a tela do Pix, se estiver aberta, mostra a confirmação na hora. É opcional e por conta: liga com um segredo no arquivo de ambiente.
- **O que não mudou:** o aviso não dá baixa sozinho. O servidor usa o aviso só para saber qual cobrança olhar e pergunta ao banco, como sempre. A pergunta de minuto em minuto continua, para o caso de o aviso se perder.
- **Escolhas minhas:** os limites e o formato do endereço estão listados na D164, para ela confirmar.
- **Documentos:** seção 14 nova no guia do Pix pelo banco (o que é, por que não é porta para golpe, o que muda de risco, como ligar, o certificado do banco e o que foi ou não confirmado sobre o Efí); modelo do env; guia de deploy.
- **Como foi conferido:** 29 testes do Pix pelo banco passam (10 novos); a rota responde 404 a segredo errado no servidor de desenvolvimento e o segredo não aparece no log. **Não conferido:** com banco de verdade, com o banco de mentira pela tela, nem no celular (linha nova em JORNADAS, "Trechos novos").
- **Efí no guia e env em dia (pedido dela, em seguida):** a seção 14 do guia ganhou o passo a passo do aviso com o Efí, escrito a partir da página oficial de webhooks dele (cadastro, aviso de teste, o `/pix` no fim do endereço, IP de origem, certificado, novas tentativas, teste em Homologação), com a tabela do que falta ver. O `API/.env.docker` dela foi refeito no formato do modelo: mesmos valores de antes, mais as 38 variáveis que faltavam, todas desligadas ou vazias; a cópia anterior ficou em `API/.env.docker.antes-2026-12-25`.
- **Também hoje:** a pedido dela, o README e o guia de arquitetura voltaram à versão anterior ao commit "percorrendo os caminhos".

## 2026-12-24 — O aviso "a moderação pediu um documento" abre a janela do documento

Pedido dela: quando a moderação pede um documento num pedido de venda (de pessoa ou de grupo), quem pediu recebe um aviso e o toque já abre a janela que pede o documento.

- **Pessoa:** o aviso e o destino já existiam (desde a D95). O que faltava: o pedido da moderação fica no fim do "Quero vender", e a pessoa tinha de rolar a janela para achar. Agora a janela abre parada no quadro do documento.
- **Grupo:** o aviso só aparecia no sino e tocar nele não fazia nada (e, por não ter destino, não chegava ao celular). Agora abre o "Vender pelo grupo", na lente do grupo, com o quadro "Documento solicitado" no topo; e passou a chegar também como aviso do celular.
- **Escolha minha:** o aviso do grupo continua indo só para quem fez o pedido de venda, não para todas as pessoas que administram o grupo. Registrado como D163.
- **Como foi conferido:** testes do servidor (24) e das telas de vender (30) passam, com a conferência nova do destino do aviso do grupo. **Não conferido** no celular, nem com um aviso de celular de verdade (linha nova em JORNADAS, "Trechos novos").

## 2026-12-24 — Vitrines de quem vende: só os cards largos na tela cheia

Pedido dela: nas vitrines dos perfis de vendedores, só a parte dos cards larga como a aba Segurança, com os cards do mesmo tamanho e na mesma disposição do feed da feirinha.

- **O que mudou:** no computador (900px para cima), na vitrine da pessoa, na vitrine pública do grupo e na subaba Perfil do grupo, a grade de cards sai da coluna estreita e ocupa 80% da janela, com a mesma grade do feed. Cabeçalho, contatos e filtros continuam na coluna estreita.
- **Escolha minha:** as duas vitrines de grupo mostravam sempre um card por linha; para ficarem iguais ao feed também fora da tela cheia, passaram a dois por linha a partir do tablet. No celular continua um por linha.
- **Visitas e Compartilhar na largura do cabeçalho (pedido dela, em seguida):** nas duas vitrines de grupo a linha "visitas nos últimos 30 dias" + Compartilhar ia até as bordas da página; agora fica nos mesmos 600px do cabeçalho. Na vitrine da pessoa a linha já estava dentro da coluna do cabeçalho e não mudou.
- **Como foi conferido:** testes das vitrines (38) passam e o site compila. **Não vi a tela**; o ponto a olhar é se algum card fica cortado na borda (linha nova em JORNADAS).

## 2026-12-24 — Feed de produtos largo na tela cheia

Pedido dela: na tela cheia, a parte que mostra os produtos nos feeds ficar tão larga quanto a tela da aba Segurança.

- **O que mudou:** no computador (janela de 900px para cima) a grade de anúncios do Mercado → Produtos e a do feed de quem não entrou ocupam a largura toda da área do app (80% da janela, a mesma da Segurança). Antes ficavam numa coluna de 45rem no meio.
- **Escolhas minhas:** com a grade larga, cabem mais anúncios por linha em vez de dois cards gigantes (cada card mantém mais ou menos o tamanho que tinha); a cidade, a busca e os filtros continuam na coluna estreita; as vitrines do perfil de uma pessoa e da página de um grupo não mudaram.
- **Como foi conferido:** testes do feed (33) passam e o site compila. **Não vi a tela** (linha nova em JORNADAS).

## 2026-12-24 — Subabas da Moderação e da Segurança em botões também no computador

Pedido dela: na tela cheia, as subabas de Moderação e de Segurança ficarem parecidas com os botões das subabas.

- **O que mudou:** no computador a Moderação tinha uma faixa sublinhada e a Segurança uma faixa de abas em cartão; a grade de botões só existia no celular. Agora a grade vale nas duas larguras. No computador os botões seguem o desenho da faixa de subabas do topo (caixa escura com contorno, mesma letra, a aberta na cor de destaque com a barrinha em cima) e se distribuem em quantas linhas a largura pedir.
- **Escolhas minhas:** o âmbar de "há coisa esperando" continua no computador; na Segurança os botões trazem o nome inteiro de cada aba no computador (ela pediu para não abreviar; o celular segue com os curtos), sem os emojis da faixa antiga; a área das subabas da Moderação ficou mais larga (até 1200px) para as nove caberem numa linha.
- **No celular nada mudou.**
- **Como foi conferido:** testes da Moderação passam e o site compila. **Não vi a tela**: o desenho precisa do olho dela no computador (linha nova em JORNADAS).

## 2026-12-23 — "Quero vender": menos texto, ajuda em janela, e "pedido enviado" para quem já pediu

Pedido dela, três coisas no formulário "Quero vender na feirinha" da pessoa.

- **Textos retirados:** a introdução ("preencha o que falta abaixo…"), "Escolha pelo menos uma forma de entrega para anunciar.", "Para vender é preciso ter MEI, Inscrição Estadual de produtor rural ou CNPJ." e o parêntese "(se não constar no documento, anexe os dois)". A frase parecida do formulário do grupo ("Escolha pelo menos uma forma de entrega para o grupo anunciar.") saiu em seguida, também a pedido.
- **"O que é isso?" não apaga mais o que foi digitado:** o link levava para a página de ajuda, e o formulário era desmontado. Agora a ajuda abre numa janela por cima (o texto é o mesmo da página `/ajuda/nota-fiscal`, movido para `AjudaNotaFiscalTexto.vue`). Vale em todo lugar onde o cadastro fiscal aparece: pessoa, grupo e Configurações.
- **Quem já pediu vê outra janela:** com o pedido na fila e nenhum campo em aberto, em vez do formulário aparece "Pedido para vender na Feirinha Top enviado. Aguardando aprovação da moderação." Se ainda falta algum campo (por exemplo a forma de entrega), o formulário continua aparecendo para a pessoa completar: escolha minha.
- **"Quanto custa vender" some na fase de teste:** a pedido dela, o título e o parágrafo "Durante a fase de teste… não há mensalidade" saíram. Com a fase de teste desligada no servidor, o bloco volta com a regra da mensalidade (primeiro mês sem custo, depois valor fixo): escolha minha.
- **"Respondido em 23/12/2026" saiu do "Quero vender":** a pedido dela. Some nos formulários de vender (pessoa e grupo); em Configurações a data continua: escolha minha.
- **Frase da nota trocada no cadastro fiscal:** "Se você tem CNPJ ou Inscrição Estadual, vai precisar anexar a nota nos pedidos" virou "Você precisa anexar a nota aos pedidos", a pedido dela, e logo depois "Você precisa anexar a nota quando enviar por transportadora ou quando quem compra pedir" (sugestão minha, aceita por ela: a frase anterior prometia mais do que o site exige). A dispensa de nota do MEI em venda para pessoa física não foi conferida na fonte: pergunta para a advogada. Vale onde o cadastro fiscal aparece (pessoa, grupo e Configurações).
- **Como foi conferido:** testes das telas de vender, cadastro fiscal, perfil e grupo (79) passam, com um teste novo da janela de ajuda. **Não conferido** no celular.

## 2026-12-23 — "+ Registrar horas" aparece sempre que o gráfico de horas aparece

Ela relatou: o botão de adicionar horas não aparece sempre que as horas aparecem.

- **Causa:** o botão ao lado do gráfico "Horas da semana" só era desenhado quando a tela tinha pelo menos um card. Na face "Minhas finanças" de um grupo a tela só traz os cards de que a pessoa é dona; quem não é dona de nenhum anúncio (ou está num grupo em que tudo é "Do grupo", como o do primeiro teste) via o gráfico e ficava sem botão. O servidor sempre aceitou a hora da pessoa em qualquer anúncio do grupo; era a tela que não oferecia.
- **Medido no banco de desenvolvimento:** no grupo Feirinha da Esquina, 7 de 8 pessoas com conta estavam nessa situação. Agora cada uma tem 11 cards para escolher.
- **Conserto:** o botão acompanha o gráfico, sempre. A lista "De qual card são estas horas?" vem de uma rota nova (`GET /auth/gastos/horas/cards`): fora da lente, os meus anúncios e produtos; na lente, todos os do grupo. Devolve só nome e id. Se não houver produto nenhum, a janela explica em vez de mostrar uma lista vazia.
- **Como foi conferido:** teste novo no servidor (lista na lente e fora dela; hora aceita num anúncio de outra pessoa) e dois na tela; testes de Finanças e Produção (102) passam. O contêiner da API não recompilou sozinho (armadilha conhecida) e foi reiniciado. **Não conferido** no celular.

## 2026-12-23 — saiu o "+ adicionar produção": produção só em produto já cadastrado

Pedido dela. O botão "+ adicionar produção" do rodapé e a janela de cadastro saíram das duas telas que os tinham: Produção e Finanças (pessoal e na lente do grupo). A produção passa a nascer só pelo "+ produção" do card de um produto que já existe.

- **O que continua:** o "+ produção" / "+ novo lote" nos cards; as produções que já existiam, com seus lotes, gastos e horas; anunciar a partir de uma produção existente.
- **Textos de tela vazia** trocados: em vez de mandar apertar o botão, explicam que a produção aparece quando houver um produto anunciado.
- **O que não mudou:** o servidor ainda aceita o pedido de criar produção solta (`POST /auth/produtos-artesanais`); só a tela deixou de oferecer. Fechar isso no servidor é outra decisão, porque o "+ produção" do card usa a mesma peça por dentro.
- **Junto saiu:** escolher etiqueta no cadastro da produção (era dessa janela). A linha correspondente em "Trechos novos" foi marcada como retirada.
- **Como foi conferido:** testes das duas telas (100) e a suíte inteira do site passam; os testes que apertavam o botão agora conferem que ele não existe. **Não conferido** no celular (linha nova em "Trechos novos").

## 2026-12-23 — cidade e "trocar" acima da busca no feed do Mercado

Pedido dela. No feed do Mercado (logado) a linha "produtos em 📍 cidade · trocar" ficava abaixo do campo "Buscar produtos…"; agora fica acima. O feed de quem não tem conta não tem campo de busca e a cidade já era a primeira coisa da tela, então não mudou. Os feeds de perfil e de grupo não têm busca nem cidade. Testes do Mercado e do feed público (33) passam. Não conferido no celular.

## 2026-12-23 — revisão das finanças: devolução parcial, conferência toda noite, contas em centavos, arquivos divididos

Ela perguntou o que eu achava da parte de finanças. Listei sete melhorias e ela mandou fazer todas menos o teste da tarifa com o banco de verdade (que já está no Portão 1). Fora do congelamento, por decisão dela.

- **Conta errada corrigida (devolução parcial):** quando a compradora devolve um item de um pedido e é reembolsada, a divisão do dinheiro já encolhia, mas as telas continuavam somando o pedido inteiro. Eu tinha dito que só a tela Finanças errava; lendo mais, Comissão e "Minha parte" tinham o mesmo erro. As três agora leem o item pelo mesmo lugar (`vendasDoResumo.ts`), que desconta o que voltou. Na linha da venda aparece "1 devolvida".
- **Conferência das finanças dentro do servidor:** a prova que era um script do computador virou serviço (`conferenciaFinancasService.ts`). Roda sozinha todo dia às 4h; se algum número não fecha, quem modera recebe um aviso no sino; fechando, não avisa ninguém. Só lê. `CONFERENCIA_FINANCAS=false` desliga. O `pnpm conferir:financas` continua existindo e chama a mesma conta.
- **A conferência aprendeu a devolução parcial** (antes acusaria erro falso no primeiro pedido assim) e ganhou duas provas: o valor devolvido bate com as devoluções item a item, e as vendas da tela Finanças do grupo batem com a divisão gravada.
- **Contas em centavos inteiros:** `utils/dinheiro.ts` novo. A divisão da venda, o ajuste da devolução e os rateios das telas convertem para centavos, fazem a conta com números inteiros e voltam para reais no fim. Os arredondamentos soltos que restavam no código de pedidos e repasses (24 pontos) passam pelo mesmo ajudante. Nenhuma coluna do banco mudou.
- **Arquivos divididos, sem mudar comportamento:** `gastoService.ts` foi de 2.773 para 2.061 linhas (Comissão, Minha parte, frete e tarifa, fotos e a máscara da prestação de contas saíram para arquivos próprios). A tela `GastosResumo.vue` foi de 5.329 para 3.903 (estilos, tipos, formatos e os cartões de Comissão e de Frete/Tarifa foram para `components/financas/`).
- **Guias:** `docs/COMO_CONFERIR_AS_CONTAS.md` reescrito no que estava velho (dizia "sem mensalidade", não falava de devolução parcial nem da tarifa); `docs/DEPLOY_VPS.md` e `exemplo.env.docker` ganharam a conferência da noite.
- **Escolhas minhas, a confirmar:** a hora (4h); o aviso vai para quem modera e abre Moderação → Repasses, sem tela própria; o texto "N devolvida(s)"; valores de venda em Comissão e Minha parte fechados em centavos (antes iam com quatro casas).
- **Como foi conferido:** suíte inteira do servidor (160 arquivos, 2.305 testes) e do site (117 arquivos, 825 testes) passam; teste novo fabrica uma devolução parcial e confere divisão, Finanças, Comissão, Minha parte e a conferência; a conferência rodou no banco de desenvolvimento (166 vendas, 22 lotes) e fechou; o site monta. Um teste antigo de migração para grupo falhava desde a mudança de 22/12 na tela de Produção (esperava o comportamento anterior) e foi atualizado.
- **Não conferido:** no celular (linha nova em "Trechos novos" de `docs/JORNADAS_A_PERCORRER.md`). A devolução parcial foi testada com dados fabricados, não por um pedido de verdade. O banco de desenvolvimento não tem nenhuma devolução parcial nem pedido com tarifa.
- **O que ficou:** a tela ainda tem 3.903 linhas e a função do resumo cerca de 600; só saíram as partes que não dependem do resto. Quem vende em nome próprio (sem grupo) não tem a tela "Minhas finanças" comparada pela conferência.

## 2026-12-22 — comprovante do reembolso: tela atualizada e aviso que abre o pedido

Pedido dela: ao anexar o comprovante do reembolso a tela já mostra o comprovante novo; quem comprou recebe um aviso; tocar no aviso abre a compra reembolsada, aberta e recarregada.

- **O que já existia e o que faltava:** o aviso "Comprovante do reembolso" só saía quando o comprovante era anexado *depois*, pelo botão do card. No caminho comum (reembolsar já com o comprovante, que é obrigatório no Pix manual) saía "Pedido reembolsado", que abria primeiro uma janela com a linha do tempo.
- **Aviso:** com o comprovante junto, o aviso passa a ser o do comprovante (um só, não dois). Reembolso sem comprovante (aceite automático da devolução) continua como estava.
- **Toque no aviso:** abre Minhas compras com o pedido aberto, buscado de novo no servidor, e a tela para no bloco do reembolso. Sem janela no meio.
- **Tela ao vivo:** com Minhas compras aberta, o comprovante novo aparece sozinho quando o aviso chega; com Minhas vendas aberta, a confirmação ou a contestação de quem comprou também. A lista recarrega sem piscar e sem fechar o card.
- **Quem anexa:** além de mostrar na hora, a lista de vendas é buscada de novo no servidor em silêncio.
- **Como foi conferido:** testes do servidor (suíte do mercado, 129) e das telas (74) passam; o teste do aviso foi ajustado para o tipo novo e para o endereço que o toque abre. **Não conferido:** nos dois celulares (linha nova na lista de trechos de `docs/JORNADAS_A_PERCORRER.md`).

## 2026-12-22 — conta de teste apagada (sexta do dia), desta vez com pedidos

A pedido dela, com ensaio antes. Desta vez a conta tinha comprado: 2 pedidos do grupo (um parado em "aguardando Pix", outro já conferido, com nota anexada e etiqueta do Melhor Envio emitida). Foram apagados os 2 pedidos com seus itens, Pix e comprovantes, os avisos ligados a eles (os da conta e os de quem vendeu), endereço, WhatsApp, sessões e o registro de atividade. As 4 unidades presas nesses pedidos voltaram ao estoque como disponíveis. O convite de pessoa continua valendo.

Fica de fora do banco: a etiqueta emitida no Melhor Envio (protocolo ORD-202612324074) continua existindo na conta do Melhor Envio; apagar o pedido aqui não a cancela lá.

## 2026-12-22 — tela preta ao abrir a feirinha (diagnóstico e conserto)

Ela relatou: fica presa numa tela preta e o aplicativo não abre.

- **Causa:** no trabalho de 21/12 a API e a tela foram recriadas só com o `compose.yaml`, sem a camada dos túneis. A tela passou a procurar a API num endereço de túnel antigo, que não existe mais; a página carregava e não conseguia falar com o servidor.
- **Segunda causa, que impedia o conserto:** no mesmo dia a permissão do `API/secrets/db-password.txt` foi fechada para 600. O banco roda como outro usuário dentro do contêiner e deixou de conseguir ler a senha: o `scripts/federacao-dev.sh` parava, e **o backup da madrugada de 22/12 falhou**. A permissão voltou a 644 (a pasta pessoal dela já é fechada a outros usuários, 700).
- **Conserto:** `scripts/federacao-dev.sh subir --tuneis` reaproveitou os túneis vivos e recriou os contêineres com os endereços certos. O endereço da feirinha dela não mudou.
- **Backup refeito à mão** e conferido no registro (248M, 1329 objetos).
- **Feirinha do Vale (a de exemplo):** duas migrações de 13/12 já estavam no banco dela sem anotação (conferido peça por peça) e foram só anotadas; as três de 20–21/12 entraram pelo script.
- **Como foi conferido:** site e API respondem 200 pelos túneis, o CORS devolve o endereço certo, as duas feirinhas buscaram o catálogo uma da outra. **Não conferido:** a tela aberta no celular dela.

## 2026-12-22 — tarifa do banco nas Finanças (Pix conferido pelo banco)

- **Conversa:** ela perguntou se a tarifa do Efí é 1,19% e se as Finanças podem contar esse desconto. Resposta: 1,19% é o que a página oficial anuncia (lido em 09/12/2026, aba de conta para empresa; não confirmado para CPF; nunca visto num extrato). Ela decidiu, fora do congelamento: fazer agora, tarifa **descontada do grupo**.
- **Configuração:** variável nova e opcional por conta, `PIX_BANCO_<n>_TARIFA_PERCENTUAL` (aceita `1,19` ou `1.19`; entre 0 e 20; mal escrita, a conta não liga). Sem ela, nada muda.
- **Gravação:** coluna nova `pagamento_pix.tarifa_banco` (migração `migracao_2026-12-22_tarifa_do_banco.sql`, `criacao_das_tabelas.sql`, Prisma e o arquivo de diagramas atualizados; aplicada no banco A e no B). Quando o banco confirma o Pix, o servidor grava a tarifa estimada do pedido: valor do Pix × percentual da conta naquele dia. Mudar o percentual depois não reescreve o passado. Pix com comprovante não tem tarifa.
- **Finanças:** card novo "🏦 Tarifa do banco (estimada)" junto do card de Frete (na lente do grupo, na visão Frete): recebido pelo banco, tarifa, líquido na conta e a lista de pedidos. Fica fora dos totais de gastos e ganhos, como o frete. Na prestação de contas (consulta) aparece o total, não a lista de pedidos.
- **"Descontado do grupo":** a tarifa é custo de quem é dono da conta; o split e o quinhão de cada pessoa não mudam. Para conta de pessoa que vende em nome próprio, o card aparece nas finanças dela.
- **Escolhas minhas, a confirmar:** o card não entra nos totais de cima; pedido que cancelou depois de o Pix entrar não gera tarifa no card; a tarifa incide sobre o valor inteiro do Pix (produtos + frete).
- Testes: servidor `pixBanco` + `consultaFinancas` (48) e tela `GastosResumo.test.ts` (79) passaram; `check-schema-sql.sh` fiel. Nunca testado com banco de verdade. Não conferido no celular. No dev dela nenhuma conta tem o percentual ligado, então o card não aparece até alguém configurar.

## 2026-12-22 — alerta à moderação quando uma entrega sai sem a nota exigida

- **Conversa:** ela perguntou se o sistema ainda deixa entregar sem a nota. Resposta conferida no código: despacho trava (etiqueta só com a chave, D158); entrega em mãos e retirada só avisam e registram `entregue_sem_nota` (regra de 2026-09-26). Ela pediu, fora do congelamento ("faça agora"), alerta à moderação, destaque no menu e o toque levando à sub-aba.
- **Feito:** tipo novo de aviso `moderacao_entrega_sem_nota`, emitido em `compraEntrega.ts` quando a baixa registra `entregue_sem_nota`. Chega pelo sino, em tempo real e por push a toda conta com moderação; tocar abre `/moderacao?aba=usuarios`, onde já existia o cartão "Vendas entregues sem a nota exigida" (D142). Com a Moderação aberta, o cartão recarrega sozinho. O número da sub-aba Usuários (e o destaque de pendência) passou a somar cada vendedor ou grupo desse cartão.
- **Texto do aviso:** "Um pedido foi marcado como entregue sem a nota fiscal exigida. Veja na fila de Usuários." Sem nome, documento nem valor, porque vira push.
- **Escolhas minhas, a confirmar:** nada é suspenso sozinho; o número da sub-aba só baixa quando a nota é anexada ao pedido (não há botão de "já vi"); pela regra geral dos avisos, a moderadora que der ela mesma a baixa não recebe o próprio aviso.
- A trava na entrega em mãos/retirada continua não existindo; ela não pediu.
- Testes: servidor `notaFiscalPedido` + `vendasSemNota` (15) e tela `Moderacao.test.ts` passaram. `docker restart api`. Não conferido no celular.

## 2026-12-22 — filtro "Quem cadastrou" não recortava os cards de anúncio (conserto)

- **O que ela viu:** em Nossas produções, escolher alguém em "Quem cadastrou" não mudava nada.
- **Causa:** o filtro só era aplicado aos cards de produto sem anúncio. Desde D67 quase tudo vive em card de anúncio ("Produtos do mercado"), e esses passavam direto. Defeito antigo, não veio da mudança de desenho de hoje.
- **Conserto:** o servidor passou a devolver quem publicou cada anúncio (`publicado_por`, em `producaoDoAnuncioService.ts`); na tela (`MinhasPlantas.vue`) o card de anúncio passa no filtro se a pessoa publicou o anúncio ou cadastrou o produto que guarda a produção dele. Quem publicou anúncio também entra na lista de nomes do filtro.
- **Escolha minha, a confirmar:** "quem cadastrou" um anúncio = quem publicou (ou quem cadastrou o produto por trás). Não olha quem registrou cada produção dentro do card.
- Conferido no servidor: os 6 anúncios do grupo dos brincos vêm com quem publicou. Testes da tela (8) passaram; sem teste novo. `docker restart api` de novo. Não conferido no celular.

## 2026-12-22 — filtros de pessoa de "Nossas produções" empilhados e retrô

- **Pedido dela:** empilhar, centralizar e dar 25px entre os filtros de usuário ("Quem cadastrou" e "De quem é") de Nossas produções, no estilo retrô. Em `MinhasPlantas.vue` os dois ficaram num bloco próprio (`.filtros-de-pessoa`): um embaixo do outro, no centro, 25px entre eles e 25px abaixo da busca, largura de até 360px.
- **Visual (escolha minha, a confirmar):** fundo do painel, contorno cinza, letra mono em negrito e texto no centro; aberto ou em foco, contorno na cor de destaque.
- **Correção no mesmo dia:** a primeira versão quebrou a tela (ela mandou a foto): a busca virou uma caixa alta e dos filtros só aparecia a setinha. O `.container` em volta é uma linha flex; o bloco novo foi para o lado da busca, espremido. Minha página de teste não tinha esse contêiner, por isso não vi. Conserto: `.container.search-container` em coluna, bloco dos filtros com largura inteira.
- Testes da tela (8) passaram. Conferido de novo numa página de teste a 360px, agora com o contêiner de verdade; não conferido na tela real nem no celular.

## 2026-12-22 — botões de período maiores e com a cara das abas

- **Pedido dela:** aumentar a letra dos filtros de dias, em todos os filtros, no visual retrô do app. Os botões "Hoje / 7 dias / 30 dias / Tudo" (`.filtro-presets`: Finanças, Repasses, Compras, Vendas, Histórico de entregas, Produção, Visitas da vitrine, Segurança) passaram de 10,5px para 13,125px, a mesma letra dos filtros do feed.
- **Visual (escolha minha, a confirmar):** o botão escolhido deixou de ser um bloco verde com letra preta e ficou como a aba ativa do menu: fundo escuro tingido, contorno e filete de cima na cor de destaque (verde; âmbar na lente do grupo), letra nessa cor. Os outros: fundo do painel, contorno cinza. Bloco novo no fim de `retro.css`; os botões saíram da regra de 10,5px em `style.css`.
- Os campos de data "início / fim" ao lado e o seletor pendentes/entregues de Vendas não mudaram.
- Conferido numa página de teste a 360px de largura (os quatro botões cabem numa linha). Não conferido nas telas reais nem no celular.

## 2026-12-22 — produção adicionada a anúncio de grupo sumia da tela (conserto)

- **O que ela viu:** no grupo dos brincos, preencheu "adicionar produção" em dois anúncios e nada apareceu em Nossas produções.
- **O que aconteceu de fato:** o servidor gravou as duas produções (17:50 e 17:51), com foto, cada uma vinculada ao seu anúncio. Mas vincular produção conta como edição do anúncio, e toda edição de anúncio de grupo aprovado o devolve à fila de aprovação. A tela de produção só listava anúncios aprovados, e o produto por trás não tem card próprio quando há anúncio. Resultado: card e produção sumiam juntos.
- **Conserto** (`API/src/services/atividade/producaoDoAnuncioService.ts`, `frontend/src/views/MinhasPlantas.vue`): a lista da tela de produção passou a incluir o anúncio de grupo que já tem produção, mesmo aguardando aprovação; o card mostra "aguardando aprovação do grupo para voltar ao Mercado". Depois de cadastrar, a tela recarrega (já recarregava) e agora rola até o card do anúncio.
- **Não mexi:** a regra de devolver o anúncio à aprovação ao vincular produção. Os dois anúncios (e um terceiro mais antigo, na mesma situação) estão fora do Mercado até serem aprovados de novo na aba Aprovar. Se ela não quiser isso para o vínculo de produção, é decisão dela.
- Conferido chamando a listagem no servidor: os três anúncios voltaram, cada um com 1 produção. Teste do servidor `producaoDoAnuncio.test.ts` (6) passou; não escrevi teste novo para o caso de grupo. Foi preciso `docker restart api` (o `tsc --watch` não pegou o arquivo). Não conferido no celular.

## 2026-12-22 — "Conferido" com foto não marcava (conserto)

- **O que ela viu:** em Vendas, ao marcar "Conferido" tirando a foto do pedido, a foto ia mas a etapa não era marcada.
- **Causa:** a janela "Confirmar etapa?" tinha `@mask-click="cancelarWorkflow"`. O Naive dispara esse evento em qualquer toque fora da janela, inclusive nos botões de uma janela aberta por cima. Tocar em "É esta, usar" na prévia da foto fechava a janela de baixo; a foto subia para o servidor e se perdia. Os registros do servidor mostravam isso: dois envios de foto às 17:26 e nenhum pedido de "conferir".
- **Conserto** (`ModaisVenda.vue`): o `@mask-click` saiu dessa janela. Ela fecha pelo Cancelar, pelo X ou pelo Voltar. O mesmo defeito atingia o recibo da postagem e a foto em tela cheia dentro dela.
- Teste novo `janelaDaEtapaNaoFechaPorFora.test.ts` (2): um prova o comportamento do Naive, o outro impede o `@mask-click` de voltar. Não conferido no celular.
- Ficaram duas fotos soltas no armazenamento (os dois envios perdidos); não atrapalham.
- Outras janelas ainda têm `@mask-click` (pausar, reativar, excluir anúncio, confirmar Pix, "não recebi", remover do carrinho). Não abrem outra janela por cima, então não têm o defeito; não mexi.

## 2026-12-22 — botão "Conectar minha conta" centralizado

- **Pedido dela:** nas Configurações do perfil, centralizar o botão de conectar a conta do Melhor Envio e deixá-lo no estilo dos outros botões do perfil. Em `MelhorEnvioConta.vue` o botão passou de azul vazado, à esquerda, para o verde cheio dos botões "Ativar 2FA" e "Salvar", no centro.
- **Escolhas minhas, a confirmar:** li "os outros botões do perfil" como os verdes das Configurações; o componente é o mesmo das Configurações do grupo, então "Conectar conta do grupo" mudou junto.
- Não conferido em navegador nem no celular.

## 2026-12-22 — filtro de preço sem os botões "− +"

- **Pedido dela:** tirar o "− +" dos campos "R$ mín" e "R$ máx". Feito nos dois lugares em que o filtro existe: o feed do Mercado logado (`ComprarFeirinha.vue`) e o filtro dos perfis de pessoa e de grupo (`FiltrosDoPerfil.vue`, que também serve a quem não entrou). A vitrine deslogada da página inicial não tem filtro de preço.
- Não conferido em navegador nem no celular.

## 2026-12-22 — cabeçalho do perfil sem a borda

- **Pedido dela:** tirar a borda em volta do cabeçalho do perfil (avatar, nome e @). Feito em `frontend/src/retro.css`, numa regra só, que vale para o perfil público (`.seller-header`) e para o cabeçalho das Configurações do perfil e das telas do grupo (`.ph-header`). O fundo do painel e os cantos arredondados ficaram (escolha minha, a confirmar).
- **Correção no mesmo dia:** a primeira tentativa (um `border: none` na regra de baixo) não funcionou, ela mandou a foto com a borda ainda lá. A regra da moldura pesa mais no CSS. Conserto: o cabeçalho saiu da lista da moldura e ganhou regra própria só com fundo e cantos.
- Não conferido em navegador nem no celular.

## 2026-12-22 — etiquetas: a janela de Finanças direto no card do anúncio

- **Pedido dela:** usar em Anunciar produto, Editar anúncio e nos cards de Meus/Nossos anúncios a mesma janela de adicionar etiqueta de Finanças. A janela "Adicionar etiqueta" (`EtiquetaInput.vue`) já era a mesma nos três lugares; perguntei o que mudar e ela escolheu "abrir direto, como em Finanças".
- **Cards de Meus/Nossos anúncios e da fila "Aprovar"** (`ProdutoCard.vue`, `useMercadoAnuncios.ts`, `ModaisAnuncio.vue`): "+ adicionar etiqueta" abre direto a janela "Adicionar etiqueta" e a escolha é gravada na hora. A janela do meio ("Etiquetas — nome do anúncio", com Salvar/Cancelar) não abre mais ali. Cada etiqueta do card ganhou o ✕ para tirar (some na hora; volta se o servidor recusar). Com 4 etiquetas o "+ adicionar etiqueta" some.
- **Anunciar produto e Editar anúncio:** o "+" pequeno virou o botão "+ adicionar etiqueta", igual ao de Finanças; some quando já há 4.
- **Escolhas minhas, a confirmar:** a correção de etiquetas pela moderação, no feed, continua com a janela do meio (tem o aviso de que a troca fica registrada). O ✕ no card tira sem pedir confirmação, como em Finanças.
- Teste novo `ProdutoCard.etiquetas.test.ts` (3). Não conferido em navegador nem no celular.

## 2026-12-22 — janela do cadastro antes do carrinho: título "Cadastro para compra"; conta de teste apagada (quinta do dia)

- **Pedido dela** (`EnderecoObrigatorioModal.vue`): o título passou a ser sempre "Cadastro para compra" (antes listava o que faltava). Saíram a frase "Para comprar, informe nome, CPF, WhatsApp e endereço" e a explicação do CPF ("O CPF fica no pedido…").
- **Escolha minha, a confirmar**: o título novo vale para todas as variações da janela (só endereço, só WhatsApp, só CPF). Nas variações de um campo só a frase curta de cima continuou (ex.: "Adicione seu endereço para poder receber delivery"), porque ela não pediu para tirar essas.
- Testes do componente ajustados: 13 passaram. Não conferido em navegador nem no celular.
- Conta de teste apagada do banco de desenvolvimento, com ensaio antes: só 2 itens de carrinho e registros de entrada. Convite de pessoa mantido.

## 2026-12-22 — conta de teste apagada (quarta do dia)

A pedido dela, com ensaio antes. Só tinha 2 itens no carrinho e os registros de entrada (8 sessões); nenhum pedido, grupo ou anúncio. O convite de pessoa continua valendo.

## 2026-12-22 — tela de Termos e Política: sem etiquetas e sem o histórico

Pedido dela. Na tela de aceite (`/termos`) saíram a etiqueta ao lado de cada documento ("Aceite pendente" / "Versão atual aceita") e a lista recolhível "Meus aceites (histórico)". Ficam os dois botões de ler, o botão de aceitar e o Sair. O servidor continua gravando cada aceite (data, versão, hash) e a rota `/terms/my-docs` continua existindo: só deixou de aparecer nesta tela. Nas Configurações do perfil as etiquetas dos dois documentos continuam, porque ela pediu só a tela de Termos. A lista de aceites era o único lugar onde a pessoa via a própria trilha de consentimento; se os textos legais prometerem essa consulta, vale conferir. **Correção no mesmo dia:** ela avisou que "Aceite pendente" continuava aparecendo. Erro meu: parei de passar a informação à etiqueta, mas o Vue lê uma propriedade booleana ausente como "falso", e "falso" é justamente "pendente". Agora o componente tem o padrão "sem etiqueta", com teste próprio (`DocumentoLegalBotao.test.ts`). No mesmo pedido, o botão "Sair" foi para o centro, 30px abaixo do que vem antes, azul como os botões de ler. Depois, o botão de aceitar também ficou nesse estilo (azul vazado, fundo preto, tamanho comum, no centro; era verde cheio, grande, da largura do cartão); o texto longo continua quebrando em duas linhas quando não cabe. Por fim ela pediu para tirar o "Sair" desta tela: saiu. Quem não quer aceitar ainda sai da conta pelo ícone de sair do menu do topo, que aparece nesta tela. E os dois botões dos documentos perderam o "Ler: " da frente: dizem só "Termos de Uso" e "Política de Privacidade". Como o botão é o mesmo componente, a mudança vale também nas Configurações do perfil. Saiu também o título do cartão ("Termos de Uso e Política de Privacidade"). E a borda do cartão que envolve os botões. Testes da tela passam (811); não vista num navegador nem no celular.

## 2026-12-22 — "Confirmar cadastro?": uma informação por linha; conta de teste apagada (terceira do dia)

Pedido dela. Na janela "Confirmar cadastro?" (a que aparece depois de entrar e antes do carrinho, ao tocar em Cadastrar), nome, CPF, WhatsApp, endereço, complemento e CEP vinham numa frase só, separados por "·". Agora cada um fica na sua linha, na ordem dos campos. De passagem: quando a janela não pede endereço, a linha "CEP" vazia deixou de ser montada. Teste do modal passa (13), com a conferência nova das linhas; não vista num navegador nem no celular.

Conta de teste apagada de novo, com ensaio antes: só tinha 4 itens no carrinho, nenhum pedido. O convite de pessoa continua valendo.

## 2026-12-22 — card do Pix sem o aviso do comprovante; conta de teste apagada outra vez

Pedido dela. No card de pagamento com Pix saiu a frase "Os itens continuam no carrinho até você anexar o comprovante. Para ver este Pix de novo, abra o carrinho e toque em Pagar com PIX." A frase irmã, que só aparece no Pix conferido pelo banco ("…até o pagamento ser confirmado…"), ficou: ela não pediu essa. Ainda não visto no celular.

Conta de teste (criada hoje de manhã) apagada de novo no banco de desenvolvimento, com ensaio antes. Tinha só um pedido aguardando pagamento, de 1 unidade de outro grupo: o pedido saiu e a unidade voltou ao estoque. O convite de pessoa continua valendo.

## 2026-12-22 — carrinho de quem não entrou: texto retirado e botões novos

Pedido dela. No modal do carrinho da área deslogada saiu o parágrafo "Esta é uma prévia guardada neste aparelho…". Os dois botões do rodapé agora são azuis, ficam no centro, com 30px entre eles, e se chamam "Continuar escolhendo" e "Concluir compra" (este continua levando à tela de entrar). Medido num navegador em tamanho de celular (360px): os dois não cabem lado a lado nessa largura, então ficam um embaixo do outro, centralizados, com os 30px na vertical. Em seguida, também a pedido dela: a linha do total passou a dizer "Total sem frete" no lugar de "Produtos", e saiu o valor que aparecia embaixo de cada produto (o preço de cada um continua na linha do nome). Depois, ainda a pedido dela: o título de cada produto virou link azul; tocar fecha o carrinho e abre a página do produto (conferido num navegador em tamanho de celular). Por último: o Voltar, na página do produto aberta pelo título, reabre o carrinho; um segundo Voltar fecha o carrinho e a pessoa continua na tela onde estava (as duas coisas conferidas num navegador em tamanho de celular). Ainda não visto no celular dela (linha nova em `docs/JORNADAS_A_PERCORRER.md`).

## 2026-12-22 — a aba "Entrar" tinha sumido (e as abas da Moderação também)

Relato dela, com foto do celular: deslogada, só aparecia a aba "Feirinha Top".

- **Causa:** a atualização do naive-ui de 21/12 (2.44.1 → 2.45.3). Na versão nova, uma aba sem conteúdo com o rótulo escrito na propriedade (`<n-tab-pane name="entrar" tab="Entrar" />`) é desenhada com o rótulo vazio. A aba existia e ocupava o lugar, só não tinha texto.
- **Onde pegava:** 11 abas — "Entrar" na tela de entrada e nas vitrines públicas, e as 9 abas de dentro da Moderação (Vendedores, Identidades, Grupos, Autorizações, Denúncias, Usuários, Repasses, Convites, Feirinhas).
- **Conserto:** nessas 11 o rótulo passou para o slot `#tab`, que a versão nova desenha. A biblioteca ficou na versão nova.
- **Teste de guarda novo** (`abaSemConteudoComRotulo.test.ts`): lê todas as telas e falha se essa forma de escrever voltar.
- **Como foi conferido:** reproduzido e depois visto corrigido num navegador em tamanho de celular (tela de entrada); 8 arquivos de teste das telas mexidas, 53 testes passando. **Não conferido:** as abas da Moderação na tela (só pelo código e pelos testes), e nada no celular dela.
- **Lição:** os testes passaram ontem com a aba sumida. Depois de atualizar a biblioteca de telas, abrir as telas principais num navegador.

## 2026-12-22 — conta de teste apagada de novo

No banco de desenvolvimento, a pedido dela, com o backup da manhã já feito
(`ecde_db-20261222-092934.dump.gpg`). Saíram junto: o grupo que ela tinha
criado (só ela de membro) com os 2 anúncios dele, o anúncio em nome próprio,
o convite que o grupo tinha recebido, as duas conexões do Melhor Envio (a
dela e a do grupo) e 2 compras entregues — uma que ela fez de outro grupo
(a unidade voltou ao estoque) e uma que a conta principal fez do anúncio
dela, que por isso some também do histórico da conta principal. O convite de
pessoa de 20/12 foi mantido. As duas etiquetas do Melhor Envio não foram
canceladas lá. Ficaram, por serem registro de auditoria: 16 linhas em
`moderacao_evento` e 7 em `tabela_modificada`.

## 2026-12-21 (noite) — pendências da revisão de segurança: semente do 2FA, reserva de estoque, senha na chave Pix

Pedido dela: resolver o que tinha ficado aberto. A janela caiu no meio do trabalho; a sessão seguinte retomou de onde parou.

- **Semente do 2FA cifrada no banco** (A02-1): uma cópia do banco ou do backup, sozinha, não entrega mais o segundo fator de ninguém. As sementes antigas são cifradas quando a API sobe. Em produção a API não sobe sem a chave nova (`TWO_FACTOR_SECRET_KEY`); em desenvolvimento, sem a chave, fica como era.
- **O mesmo código do aplicativo não vale duas vezes** (A07-9).
- **Reserva de estoque sem pagar** (A04-2): uma conta não segura mais a feira inteira em pedidos que não paga — teto de 100 unidades em aberto para conta nova, que cresce a cada pedido pago, e 20 fechamentos de pedido a cada 10 minutos.
- **Trocar a chave Pix pede a senha** (A04-1): com uma chave já salva, trocar ou tirar abre a janela "Confirme a sua senha", na pessoa e no grupo. A primeira chave (cadastro de quem começa a vender) entra sem senha. Cinco senhas erradas travam por 15 minutos.
- **Mudança de banco:** `migracao_2026-12-21_semente_2fa_cifrada.sql` (coluna maior e o último passo aceito), aplicada no banco de desenvolvimento e escrita no arquivo canônico.
- **Como foi conferido:** suíte do servidor inteira (159 arquivos, 2.299 testes passando, 2 pulados) e da tela (111 arquivos, 810 testes); regressões novas em `revisaoSeguranca2026-12-21b.test.ts` e em `AtualizarGrupo.salvar.test.ts`. A janela de senha da tela da pessoa não tem teste próprio — só a do grupo.
- **Não conferido:** nada no celular (três linhas novas em `docs/JORNADAS_A_PERCORRER.md`); a cifra com a chave de verdade só rodou nos testes.
- **Escolhas minhas esperando a confirmação dela:** os números do teto (100 unidades, 10×, 20 pedidos/10 min); a primeira chave Pix sem senha; conta que entra só pelo Google troca a chave sem senha (não tem senha para confirmar).
- **Continua aberto:** as duas decisões dela (quem do grupo aparece ao público; comprovantes no SightEngine), histórico e e-mail da troca de chave Pix, limites por IP no IPv6 (A07-4), alertas que não saem da máquina (A09-1), o passo de firewall no deploy (A05-3) e os baixos.
- **Achado no caminho, não investigado:** a checagem de tipos da tela (`vue-tsc`) aponta 87 erros em arquivos que esta leva não tocou; os testes passam e o build não depende dela.

## 2026-12-21 (tarde) — correções da revisão de segurança e dependências atualizadas (D162)

Pedido dela: usar o relatório como guia e resolver, inclusive as dependências, mantendo os túneis de pé.

- **Fechado:** os 4 altos, 15 médios inteiros e 5 em parte. Um pedido sem login não congela mais a API (900 KB de `<` no login: de minutos para 131 ms, medido ao vivo). "Sair" encerra a sessão em produção e o login com 2FA grava o cookie — e, no caminho, apareceu que 20 pedidos da tela montavam o cabeçalho de sessão à mão e falhariam em produção depois de recarregar a página (envio de fotos, comprovantes, notas); todos passam agora por uma peça só. Anúncio retirado pela moderação não é mais religado pela dona. Ninguém aprova a si mesma; a moderação não suspende conta de operação. A baixa de um pedido com etiqueta não aceita mais custo de frete vindo de quem dá a baixa. A chave Pix das produtoras não sai mais no pedido. E-mail de outras contas não sai mais pela lista de bloqueados nem pelo convite de grupo.
- **Dependências:** `pnpm audit` sem nenhum aviso (eram 2 críticos e 14 altos em produção). Cinco pacotes sem uso saíram da API. As imagens de desenvolvimento da API e do frontend foram reconstruídas e os contêineres trocados; o Vite dentro do contêiner passou de 6.4.3 para 6.4.6. Os quatro túneis continuam de pé.
- **Achado no caminho:** uma sobreposição de versão sem teto (`effect`) subiu sozinha de 3 para 4 e quebrava o `prisma generate` — só apareceu ao construir a imagem. Ficou limitada, e as outras sobreposições que mexi também ganharam teto.
- **A API não sobe mais** com `NODE_ENV` vazio ou desconhecido, com segredo de exemplo ou curto, sem os peppers, ou com chave de desenvolvimento ligada em produção. Guia de deploy e modelo de env atualizados.
- **Como foi conferido:** suíte do servidor inteira (158 arquivos, 2.290 testes) e da tela (111 arquivos, 809 testes); regressões novas em `revisaoSeguranca2026-12-21.test.ts`. Uma das execuções da suíte do servidor abortou por falta de memória do Node; as duas seguintes passaram inteiras — não sei a causa.
- **Não conferido:** nada no celular (seis linhas novas em `docs/JORNADAS_A_PERCORRER.md`); o modo de produção (cookie) nunca rodou num servidor de verdade.
- **Escolhas minhas esperando a confirmação dela:** a conta raiz é a exceção do "ninguém aprova a si mesma"; revogar a autorização pausa os anúncios (não cancela pedidos abertos); teto de 10.000 unidades por variante; 3 pedidos de recuperação de 2FA por conta em 24 h; a exportação `operacoes.csv` ficou no servidor, agora com a permissão da operadora.
- **Continua aberto** (no relatório): as duas decisões dela (quem do grupo aparece ao público; comprovantes no SightEngine), reserva de estoque sem pagar, cifra da semente do 2FA, captcha no cadastro, senha para trocar a chave Pix, alertas que não saem da máquina, e quase todos os baixos. A devolução de anúncio pela moderação existe só como rota, sem botão. Os contêineres da segunda feirinha de teste não foram reconstruídos.

## 2026-12-21 — terceira revisão de segurança (OWASP Top 10): só o relatório

Dia de diagnóstico, sem código alterado. Varredura do sistema inteiro pelas dez categorias do OWASP: seis leituras independentes do código (login e sessão; administração e moderação; recursos de pessoa e de grupo; compras e pagamentos; injeção, SSRF e uploads; configuração, dependências e registros), um teste ao vivo de 241 rotas sem sessão na API local e o `pnpm audit`.

- **Resultado:** nada crítico; 4 altos, 24 médios e uma lista de baixos. As 207 rotas protegidas testadas recusaram quem não tem sessão; não se achou SQL, comando, SSRF nem troca de id entre contas.
- **Os quatro altos:** um pedido sem login que congela a API (expressão regular do sanitizador global); "Sair" que não encerra a sessão em produção; a vendedora que religa o anúncio retirado pela moderação; o servidor de desenvolvimento do Vite, vulnerável, publicado por túnel (o único que vale hoje).
- **Dois defeitos só de produção**, invisíveis nas jornadas pelo telefone: o "Sair" e o login com 2FA que não grava o cookie de sessão.
- **Onde está:** relatório com onde, como é abusado, o que fazer e como conferir, em `privado/seguranca_abertos/` (fora do repositório público por listar falhas abertas).
- **Fica com ela:** derrubar os túneis sem uso, quatro decisões (quem do grupo aparece ao público; comprovantes no SightEngine; recuperação de 2FA obrigatório; quem aprova a identidade da moderadora) e a limpeza de arquivos locais.
- **Próximo passo:** corrigir na ordem sugerida no relatório, começando pelos altos.

## 2026-12-20 — fecho do dia: o que ficou por conferir e por decidir

Dia longo, quase todo de pedidos dela durante o teste da venda com a conta nova. Nada do que entrou hoje (seções abaixo, até "ligar Público em Meu perfil") foi conferido no celular; as linhas estão em `docs/JORNADAS_A_PERCORRER.md`.

- **Escolhas minhas esperando a confirmação dela:** cadastro antigo "só CPF" conta como não respondido (D161); seguro do despacho sempre ligado e lembrete de nota para todos (D158); título e rótulos da tela de aceite dos Termos; a página só recarrega ao ligar "Público", não ao desligar.
- **Textos legais só no rascunho, sem publicar e sem advogada:** Termos 5.6 e 7.1 (despacho só com nota; não se vende só com CPF). Os outros trechos dos Termos e da Política que falam em vendedor informal não foram revistos.
- **Para o teste com o Melhor Envio real:** se a etiqueta sai com a chave de uma nota de verdade; se a etiqueta abre para imprimir (no ambiente de testes a data de geração veio vazia); ida e volta da conexão pelo "Quero vender".
- **Consequência para o plano, a conversar com a artesã em fevereiro:** ela precisa de MEI para vender (D161) e de nota para despachar (D158); em São Paulo o MEI pode emitir nota de produto pelo aplicativo Nota Fiscal Fácil, sem certificado (achado em busca, não conferido na fonte oficial).
- **Ideias que ficaram fora, sem construir:** avisar o comprador empresa, antes de pagar, de que o vendedor não emite nota; tirar as etiquetas sugeridas também da tela de Produção; tirar o botão de comprovante dos Correios do card de Vendas feitas e da janela de registrar postagem.

## 2026-12-20 — por que o pedido despachado não mostrava código de rastreio (diagnóstico)

Ela perguntou por que a compra feita no NIP Artes não tinha código. Consultei o Melhor Envio pelo próprio servidor: a etiqueta (protocolo ORD-202612323668, Jadlog .Com, R$ 17,35) está "released" (paga), sem código de rastreio nem data de geração, de postagem ou de entrega. O servidor de desenvolvimento fala com o ambiente de testes do Melhor Envio, onde nenhum pacote é postado; o site só mostra o código que o Melhor Envio devolve. Sem mudança de código. Dois achados: o ambiente de testes aceitou a chave de nota inventada (não garante o ambiente real), e a data de geração veio vazia embora o site tenha pedido a geração sem erro no log. No mesmo dia gerei três chaves de nota de teste para ela (a chave precisa trazer o CNPJ e o estado de quem vendeu; uma chave de outro vendedor é recusada, como deve).

## 2026-12-20 — a etiqueta escolhida ao anunciar não era gravada

Ela notou que a etiqueta posta no cadastro do anúncio não aparecia antes da aprovação. Diagnóstico: a rota que cria o anúncio recebia as etiquetas e não as repassava para a gravação; no banco, das 9 etiquetas de anúncio existentes nenhuma tinha nascido junto com o anúncio (todas entraram depois, pela edição ou pela janela de etiquetas do card). Defeito antigo, não das mudanças de hoje. A mesma rota deixava de repassar a origem animal com o registro sanitário (D80) e a marca "do grupo"; os três passam a ir. Pedido junto: cada etiqueta posta ou tirada vira um evento no histórico do anúncio ("Etiqueta adicionada: Brincos", "Etiqueta removida: …"), com quem mexeu, valendo para cadastro, edição, janela do card e correção pela moderação. Dois testes novos, um deles passando pela rota; dez suítes do servidor passam (263). Falta o celular.

## 2026-12-20 — anúncio de grupo avisa que vai para a aprovação

Pedido dela. Ao publicar um anúncio pelo grupo, a mensagem deixou de ser "Anúncio publicado!" e passou a "Anúncio enviado para a aprovação do grupo. Ele aparece na feirinha depois de aprovado."; a janela "Publicar anúncio?" também diz isso antes de confirmar. Na conta pessoal a mensagem continua "Anúncio publicado!". Sem teste automático novo; os das telas passam.

## 2026-12-20 — etiquetas do anúncio: escolher só dentro da janela

Pedido dela. Em "Anunciar produto", em "Editar anúncio" e na janela de etiquetas do card do anúncio, a fileira de etiquetas sugeridas embaixo do campo saiu. Tocar no "+" abre a janela "Adicionar etiqueta", agora no desenho de cartão dos outros modais, com a contagem do limite ("3 de 4 etiquetas. Cabe mais 1."), o campo para escrever uma nova e a lista das que já existem. O limite também aparece nas etiquetas da Produção e de Finanças, que usam a mesma janela. Um teste novo; a suíte da tela passa (809).

## 2026-12-20 — prévia do documento no pedido para vender

Pedido dela. No "Quero vender" da pessoa, cada documento escolhido aparece como foto inteira (centrada, até 320px, toque para ampliar), no desenho da foto do pedido no card de Minhas compras, com o botão "Remover"; antes era uma miniatura de 64px. No "Vender pelo grupo", o documento de identidade enviado ali passa a aparecer do mesmo jeito logo abaixo do aviso de enviado (PDF mostra o nome do arquivo). Peça nova `PreviaDocumento.vue`. Um teste novo; os dos formulários passam. Falta o celular.

## 2026-12-20 — não se vende mais só com CPF (D161)

Decisão dela. O cadastro fiscal perdeu a opção "Nenhum — só CPF": ficam MEI, Inscrição Estadual e CNPJ, e o servidor recusa gravar sem um deles. Quem já tinha respondido "só CPF" volta a contar como não respondido (escolha minha para os antigos) e precisa escolher uma opção para pedir a venda, anunciar, cadastrar Pix ou ligar o despacho; anúncios no ar e pedidos antigos ficam como estão. No banco de desenvolvimento isso alcança 3 pessoas e 1 grupo de teste. Textos do "Quero vender", do Perfil e da ajuda de nota fiscal trocados. Consequência para o plano: a artesã precisa de MEI para vender. 13 testes reescritos; servidor e telas passam. Falta o celular.

## 2026-12-20 — Histórico de entregas: nota fiscal no lugar do comprovante dos Correios

Pedido dela. A gaveta de cada entrega no Histórico de entregas mostra a chave da nota fiscal (toque para copiar) e, na trilha, "Nota fiscal anexada por … · data". O botão "Anexar comprovante dos Correios" saiu; recibo de pedido antigo, já anexado, continua aparecendo. O código de rastreio com o link já existia; despacho ainda sem código agora diz que ele aparece quando a transportadora registrar a postagem. Um teste novo no servidor; 154 do servidor e 71 das telas passam. Falta o celular.

## 2026-12-20 — Melhor Envio no "Quero vender", aceite dos termos enxuto, aviso que abre o cartão (D159, D160)

Quatro pedidos dela de uma vez. (1) O formulário de vendedora individual conecta a conta do Melhor Envio dali mesmo, guardando o que foi digitado e reabrindo preenchido na volta, como o do grupo já fazia (D159). (2) A tela de aceitar os Termos e a Política perdeu a caixa âmbar e a frase embaixo do botão; ficou o título "Termos de Uso e Política de Privacidade", os dois documentos para ler e o botão "Aceitar Termos de Uso e Política de Privacidade" (o mesmo rótulo no Perfil). (3) Tocar no aviso de pedido de vendedora, de grupo ou de identidade abre a Moderação na fila certa com o cartão daquele pedido aberto (D160); a consulta fica registrada como sempre. (4) Conta de teste dela apagada de novo (2 pedidos junto, estoque devolvido). Suítes da tela (71 arquivos) e três do servidor passam. Falta o celular.

## 2026-12-20 — etiqueta de despacho só com a nota fiscal (D158)

Decisão dela, entre três opções: qualquer vendedor liga o despacho, mas a etiqueta de cada pedido só é gerada com a chave da nota anexada. O servidor recusa a etiqueta sem chave antes de falar com o Melhor Envio; a aba Entregas apaga o botão e diz "Falta a nota fiscal"; no despacho a nota aparece como exigida para todo perfil, inclusive só CPF; todo despacho passa a ser cotado com seguro (com nota o Melhor Envio exige), então a caixa de seguro fica travada. Textos de Configurações e Termos 5.6/7.1 trocados (Termos só no rascunho). Não há mais envio com declaração de conteúdo, o que tira do caminho a dúvida da DC-e. Consequência aceita por ela: quem não emite nota vende com despacho e depois tem de reembolsar. Sete suítes do servidor e a da tela passam. Falta o celular e o Melhor Envio real.

## 2026-12-20 — nota fiscal da artesã: conversa, e uma regra feita e desfeita

Conversa sobre como a artesã lida com nota fiscal (a nota de produto é sempre no nome dela; MEI é dispensado para pessoa física). Cheguei a pôr no ar uma regra que tirava a Jadlog da cotação de quem vende só com CPF no Paraná; ela notou que o site não confere com o Melhor Envio se a nota é exigida de fato (era uma regra copiada da central de ajuda) e mandou desfazer. Desfeito no mesmo dia, código e testes como estavam. Ficou a descoberta para o teste real: a declaração de conteúdo virou eletrônica (DC-e) em abril de 2026 e o site não manda chave de DC-e. No mesmo dia apaguei a conta de teste dela (grupo e 3 pedidos junto, estoque devolvido).

## 2026-12-20 — ligar "Público" em Meu perfil recarrega a página

Pedido dela. Ao ligar o interruptor "Público" na aba Meu perfil, a página recarrega sozinha e abre já com o perfil público, em vez de só encaixar a vitrine na tela que estava aberta (`AtualizarPerfil.vue`). Desligar continua como era (a vitrine some na hora), e o mesmo interruptor em Configurações não recarrega: as duas escolhas são minhas. Sem teste automático novo; falta conferir no celular.

## 2026-12-20 — o @ do perfil é corrigido enquanto se digita

Pedido dela: o @ do perfil corrige sozinho, como já fazia o campo de criar grupo. A correção (minúsculas, sem acento, espaço/ponto/sublinhado viram hífen, o resto sai) entrou no editor de @ do cabeçalho (`PerfilHeader.vue`), que serve ao perfil da pessoa e às Configurações do grupo, então os dois ganharam. O hífen que sobra no fim sai ao salvar. As mensagens que diziam "Slug" passaram a dizer "@". Falta conferir no celular.

## 2026-12-20 — aviso de grupo aprovado abre o "Anunciar produto" pelo grupo

Pedido dela. Tocar no aviso "venda do grupo aprovada" (sino ou push) agora abre o Mercado na lente do grupo, em Vender, com o "Anunciar produto" aberto (`/mercado?anunciar=novo`); antes caía na abertura do app. Se ainda faltar algo ao grupo (endereço, entrega, Pix, cadastro fiscal), abre o "Vender pelo grupo" mostrando o que falta, como o botão já fazia. O modal "Venda autorizada" (D151) continua, por cima, e ganhou a frase "Você já pode anunciar pelo grupo" (escolha minha). Vale também para avisos antigos, porque o destino é calculado na leitura. A aprovação da pessoa segue como estava. Falta conferir no celular.

## 2026-12-20 — aprovar a identidade destrava o "Aprovar" do grupo na hora

Pedido dela. Na Moderação, depois de aprovar a identidade de quem pediu a venda pelo grupo, a aba Grupos continuava mostrando "identidade em análise" e o botão "Aprovar" travado até recarregar a página. A causa: a aprovação (e a rejeição) da identidade relia só a lista de identidades; o cartão do grupo guardava a situação antiga do documento. Agora as duas ações releem também a fila de grupos, em silêncio (sem spinner, sem fechar cartão aberto). O servidor já estava certo; era só a tela. Teste novo em `Moderacao.test.ts` percorre o caminho dela. Falta conferir no celular.

## 2026-12-20 — o campo de adicionar pessoa ao grupo volta vazio depois de adicionar

Pedido dela. Em Configurações do grupo → Membros, depois de "Enviar convite" ou "Adicionar permissão" o campo de busca, a pessoa escolhida, a área e o nível voltam vazios. O aviso verde passou a dizer o nome de quem foi adicionada e fica até a próxima busca; o botão "Concluir" saiu, porque não há mais o que concluir. Consequência: para dar uma segunda permissão à mesma pessoa é preciso buscá-la de novo (antes ela ficava selecionada). Teste novo em `AtualizarGrupo.salvar.test.ts`. Falta conferir no celular.

## 2026-12-20 — filtros de preço e de etiqueta na vitrine do perfil (pessoa e grupo)

Pedido dela: os filtros de preço e de etiqueta no perfil de quem vende, seja grupo ou indivíduo.

- Componente novo `FiltrosDoPerfil.vue`, usado em `UserProfile.vue` (/u/@) e `GrupoPublico.vue` (/g/@): preço mínimo e máximo numa linha, o botão "Etiquetas" (o mesmo `FiltroEtiquetas` da vitrine da feirinha) e "Limpar filtros" quando há filtro ligado.
- O servidor não mudou: `/produtos` já aceitava `preco_min`, `preco_max` e `etiqueta` junto com o @ do perfil, e já devolvia as etiquetas daqueles anúncios.
- Tocar numa etiqueta do card, dentro do perfil, filtra por ela (como na vitrine da feirinha). Filtro que esvazia a lista mostra "Nenhum anúncio com esses filtros" e os filtros continuam à vista. Trocar de perfil zera os filtros.
- Escolhas minhas: sem os botões de ordenar e sem busca por texto (ela pediu só preço e etiqueta); o preço espera 0,4 s depois da digitação.
- Visto no navegador, deslogada, em tela de computador: /u/ana-vendedora (preço máximo filtrou) e /g/nipartes (etiqueta "Brinco" filtrou). Perfil sem etiqueta nenhuma não mostra o botão "Etiquetas". Não visto: logada, e no celular.
- Testes: `FiltrosDoPerfil.test.ts` (3) e um caso novo em `UserProfile.compartilhar.test.ts`.

## 2026-12-20 — pedido sem pagamento cai em 24 horas (D157)

Ela perguntou qual prazo eu sugeria para o pedido sem comprovante e sem pagamento pelo banco; sugeri 24 horas e ela mandou mudar.

- Antes: 24 horas da cobrança mais 72 de tolerância, 4 dias com o estoque preso. Agora a tolerância é de 1 hora: 24 horas para pagar, e o cancelamento sai até 1h15 depois.
- A hora de folga é escolha minha, para um Pix feito no último minuto pelo banco não encontrar o pedido já cancelado.
- Pedido com comprovante anexado não entra. Nenhuma tela avisa o prazo a quem compra; ficou anotado na D157.
- Mudança: padrão de `MARKETPLACE_PEDIDO_NAO_PAGO_HORAS` de 72 para 1 (`compraCancelamento.ts`, `exemplo.env.docker`). Teste ajustado; suíte `marketplaceService` passa (125).

## 2026-12-20 — despacho só com etiqueta, sem exceção; rastreio sempre o do Melhor Envio (D156)

Pedido dela, em duas frases: "use sempre o código do melhor envio e não permita despachar sem ter gerado a etiqueta".

- **Sem etiqueta não há despacho, para pedido nenhum.** A D117 deixava duas exceções para a postagem digitada (rastreio, valor e recibo à mão): pedido anterior à D117 e compra em nome de grupo. As duas saíram. O servidor recusa a baixa com "Gere a etiqueta pelo Melhor Envio..." e o campo `balcao` vai sempre falso para a tela, que por isso já não oferece o formulário da postagem digitada.
- **O código gravado é o do Melhor Envio** (`melhorenvio_tracking`); o da transportadora só entra se o Melhor Envio não mandar o dele. Código digitado na baixa é ignorado. Código com hífen passou a ser aceito.
- **O link de rastreio de pedido com etiqueta é sempre o Melhor Rastreio**, no aviso do sino, no e-mail, no card da etiqueta, em Compras feitas, Vendas feitas e no Histórico de entregas. Pedido antigo sem etiqueta com código dos Correios continua indo ao site dos Correios.
- **Consequências que ela precisa saber:** (1) compra em nome de grupo com despacho não tem saída além do reembolso, porque a etiqueta não a suporta (a compra por grupo está desligada, então hoje não acontece); (2) pedido de despacho pago antes disto e sem conta do Melhor Envio conectada fica parado até conectar; (3) a pergunta "quem pagou a postagem, você ou o grupo?" e o reembolso da postagem do bolso deixaram de ter caminho novo de entrada, porque só existiam na postagem digitada; o código e as telas deles ficaram, para o histórico.
- Não confirmado numa conta de verdade: que o Melhor Envio devolve `melhorenvio_tracking` e em que momento.
- Testes: 8 testes antigos da postagem digitada adaptados; servidor 237 passam nas 7 suítes tocadas; telas 796.

## 2026-12-20 — e-mail quando o pedido é postado

Pedido dela: mandar e-mail quando a compra for postada, com os dados do pedido, o código de rastreio e o link de rastreio.

- Na baixa da postagem (despacho por transportadora), quem comprou recebe o e-mail "Seu pedido foi postado": código de rastreio, botão e link para acompanhar, itens com quantidade e valor, frete, total, endereço de entrega, quem vendeu e o link do pedido no aplicativo. Na compra em nome de grupo vai também para quem gerencia as compras do grupo (os mesmos do aviso do sino).
- Etiqueta do Melhor Envio sem código na hora da postagem: o e-mail sai dizendo que o código ainda não está disponível. Um segundo e-mail ("Código de rastreio do seu pedido") sai quando o código é gravado no pedido.
- Tarefa automática (pedido dela, em seguida): de hora em hora o servidor consulta o Melhor Envio pelos pedidos postados com etiqueta e ainda sem código, grava o código e manda o segundo e-mail. Procura por 15 dias depois da postagem, 50 pedidos por rodada (números meus). Arquivos: `rastreioPendenteService.ts` (relógio) e `CompraEtiqueta.buscarRastreiosPendentes`. Quem grava o código é quem manda o e-mail, para não sair em dobro se a vendedora abrir a etiqueta na mesma hora. Nunca rodou contra o Melhor Envio de verdade.
- **Correção dela, no mesmo dia: o e-mail só sai quando há código de rastreio.** Sem código na baixa, nada é enviado; o e-mail "Seu pedido foi postado" sai uma vez só, quando o código é gravado (pela tarefa de hora em hora ou quando a vendedora abre a etiqueta). O e-mail "ainda não disponível" e o título "Código de rastreio do seu pedido" deixaram de existir; o que os itens acima dizem sobre eles não vale mais. Pedido cujo código nunca chegar em 15 dias fica sem e-mail (o aviso do sino continua saindo na baixa).
- Categoria nova de descadastro, `postagem`, com o link "parar de receber" no rodapé, como nos e-mails de repasse e de identidade. Escolha minha; ela não pediu.
- Arquivos: `compraEmailPostagem.ts` (novo), `emailService.ts` (`sendPedidoPostadoEmail`), `emailAvisoService.ts`, chamadas em `compraEntrega.ts` e `compraEtiqueta.ts`.
- Testes: caso novo em `grupoLens.test.ts`; 57 passam nas duas suítes. Nenhum e-mail de verdade foi enviado nem visto numa caixa de entrada. Os textos legais (política de privacidade) não foram revistos para citar este e-mail.

## 2026-12-20 — Reembolsar no card da entrega pendente

Pedido dela: os botões de reembolsar e de conversar com o cliente no card de Entregas pendentes.

- **Conversar com o cliente** já estava no card desde novembro; aparece só quando quem comprou tem WhatsApp cadastrado. Não mudou.
- **Reembolsar** é novo: fica por último na gaveta, sozinho, em vermelho, e abre a mesma janela do card de Vendas feitas (no Pix manual pede o comprovante da transferência). Depois do reembolso a pessoa continua na fila, e o pedido sai dela.
- Quem vê o botão: quem o servidor já deixava reembolsar (quem vende; no grupo, quem gerencia os anúncios ou tem item seu no pedido). Quem só entrega pelo grupo não vê. A fila (`listEntregas`) passou a mandar `pode_reembolsar`, `valor_pago` e `pagamento_modo`.
- Testes: 2 casos novos na tela (9 passam no arquivo) e a checagem de permissão em `grupoLens.test.ts` (53 passam). Falta conferir no celular.

## 2026-12-20 — todos os modais com o desenho das confirmações da Moderação

Pedido dela. O desenho que já valia para as caixas de confirmação (cartão
escuro, faixa colorida no topo, título na cor da faixa em letra de máquina,
rodapé próprio) passou a valer para todas as janelas do sistema: as 95 feitas
com `<n-modal preset="card">` e as 20 que têm um `<n-card>` dentro, em
qualquer nível (janela aberta por cima de outra também). Um bloco só em
`frontend/src/style.css` ("Janelas (modais)"), sem mexer em cada tela.

A faixa é verde no perfil pessoal e âmbar sob a lente de um grupo.

Não mudou: a posição dos botões. Nas confirmações da Moderação eles ficam num
rodapé; na maioria das outras janelas eles ficam dentro do conteúdo, e
movê-los pediria mexer em cada janela.

Conferido no navegador só na janela "Recuperar senha" da tela de login (as
outras pedem conta). Falta olhar as demais, em especial as que tinham
desenho próprio: detalhe da atividade, pagamento por Pix e criar grupo.

## 2026-12-20 — apagar um endereço não leva mais o pedido junto (D155)

No banco, a ligação entre o pedido e o endereço dizia "se o endereço for
apagado, apague o pedido também". Agora diz "se o endereço for apagado, o
pedido fica, só sem o endereço". Era um dos 10 achados da revisão das chaves
(D153); os outros 9 continuam como estavam.

## 2026-12-20 — os dois arquivos gigantes divididos por assunto (D154)

Uma avaliação externa apontou `Mercado.vue` (12.300 linhas) e
`compraService.ts` (5.334) como o problema técnico mais evidente. Ela pediu a
reescrita agora.

- **API:** o serviço de pedidos virou 11 arquivos por assunto (pagamento,
  cancelamento, reembolso, entrega, etiqueta, motoboy, nota fiscal…). O nome
  `CompraService` continua sendo a porta de entrada, então nada mais mudou.
- **Tela do Mercado:** virou a pasta `frontend/src/views/mercado/`, com 8
  arquivos de lógica por assunto e 18 seções de tela (cada aba e cada grupo de
  modais no seu arquivo). `Mercado.vue` agora só monta a tela.
- **Nenhuma regra mudou e nenhum teste foi alterado.** API: 157 suítes, 2.266
  testes. Frontend: 110 arquivos, 794 testes. Mesmos erros de tipo de antes.
- **Conferência extra:** a tela original e a dividida foram renderizadas lado
  a lado em 45 passos (abas, cartões abertos, todos os modais); o HTML saiu
  idêntico e os estilos aplicados também.
- **Custo:** o arquivo de estilos do Mercado dobrou (11 kB comprimido, eram
  7,7) porque estilo compartilhado se repete em cada seção.
- **Ainda não conferido no celular.** A conferência foi por teste e por
  comparação de HTML, não por olho.

## 2026-12-19 — envio por transportadora

Em Entregas, quem vende vê separadamente como recebe o frete no Pix e como paga a etiqueta com o saldo do Melhor Envio. O cadastro de vendedor orienta como conectar a conta. As configurações explicam o seguro, a declaração de conteúdo e o CNPJ para a etiqueta do grupo. Quem só consulta o grupo vê quem pode ativar o envio.

## 2026-12-19 — índice das configurações pessoais e do grupo

O índice acima do cabeçalho segue a ordem das seções. O perfil pessoal usa verde e o grupo mantém o âmbar. Os botões e os títulos usam os mesmos nomes curtos, como “Entregas”, “Pix e vendas” e “Repasse”. A seta ao lado do título volta ao índice e devolve o foco ao botão de origem. “Conta anterior” e “Mensalidade” só entram quando a seção aparece. Conferi os atalhos nos dois sentidos no Chromium, com dados simulados, em larguras de 320 a 1024 px.

## 2026-12-20 — jornadas percorridas por ela: F8, D4, D5 e D6

Ela avisou que percorreu: convidar para o teste fechado (F8), enviar a identidade (D4), pedir a autorização de venda do grupo e a moderação autorizar (D5), e vender o primeiro produto pelo grupo (D6). Marcadas na lista de conferência (itens 5, 11, 13 e 14) e em `docs/JORNADAS_A_PERCORRER.md`. A C1 (virar vendedora), que a lista de conferência já tinha como percorrida em 13/12, estava em branco no arquivo das jornadas e foi acertada. Contagem nova: das 43 jornadas, 17 percorridas, 6 pela metade e 20 não começadas (era 12, 8 e 23). O README público acompanha.

## 2026-12-20 — etiqueta numa janela; todas as confirmações com o desenho da Moderação

Dois pedidos dela.

**Etiquetas.** Tocar no "+" do campo de etiquetas abre uma janela "Adicionar etiqueta": um campo para escrever o nome e, embaixo, as etiquetas que já existem (as de quem anuncia primeiro, depois as mais usadas na feira). Tocar numa adiciona e fecha; "Adicionar" ou Enter adiciona o que foi escrito. Escrever filtra a lista. Escrita que só difere de uma existente por maiúscula ou acento usa a existente. Saiu o campo pequeno que abria no lugar do "+". O componente é o mesmo (`frontend/src/components/EtiquetaInput.vue`), então a janela vale nos cinco lugares onde ele é usado: anunciar, editar anúncio, etiquetas do anúncio, produto em Produção e etiquetas em Finanças.

**Confirmações.** O desenho das confirmações da Moderação (cartão escuro, faixa colorida no topo, título na cor da faixa, botões largos num rodapé próprio) passou a valer para:
- as caixas abertas por código (`dialog.warning` e companhia) e as janelas `<n-modal preset="dialog">`: um bloco só em `frontend/src/style.css` ("Caixas de confirmação"), sem mexer em cada tela;
- os dez balõezinhos `<n-popconfirm>`, que viraram a mesma caixa pelo componente novo `frontend/src/components/ConfirmarAntes.vue` (tirar convite, tirar contato, trocar CPF, tirar feirinha da lista, remover imagem do perfil, sair do grupo, excluir pessoa do grupo, publicar Termos, e os dois "não recebi" do repasse). Cada um ganhou um título.
A cor acompanha o tipo da caixa: âmbar no aviso, vermelho no que apaga, azul na informação, verde no sucesso.

Ficou de fora: a faixa "MODERAÇÃO" com o escudo, que é só da Moderação; e as janelas grandes que não são `preset="dialog"` (formulários em cartão). Conferido no Chromium, no computador, com a conta de exemplo: "Sair da conta", "Remover este WhatsApp?" e a janela de etiquetas no formulário de anunciar. Falta conferir no celular.

## 2026-12-19 — o campo de convidar um grupo formata o @ como o de criar grupo

Pedido dela. Em Moderação → Convites, o campo "Convidar um grupo" passa a corrigir o texto enquanto se digita, igual ao campo do @ em "Criar grupo": minúsculas, sem acento, espaço vira hífen, e o que não é letra, número ou hífen sai. Ganhou o "@" na frente. Continua valendo colar o link da página do grupo: o campo fica só com o que vem depois de `/g/`. A regra saiu de `MeusGrupos.vue` para `frontend/src/utils/arroba.ts`, e os dois campos usam a mesma. Falta conferir no celular.

## 2026-12-19 — vitrine deslogada abria na lente de um grupo

Ela viu no celular: sem ninguém logado, o topo mostrava a aba do Mercado como "Feirinha Top", em laranja, que é o desenho da lente de grupo. A lente fica guardada no aparelho e só o "Sair" a apagava. Quando a sessão acabava por outro caminho (expirou, foi revogada, a conta foi apagada), ela sobrava e a vitrine deslogada abria "como" o último grupo usado. Agora a conferência de sessão (`checkAuth`, em `frontend/src/stores/AuthStore.ts`) derruba a lente nos dois casos em que conclui que não há sessão: não existe sessão guardada no aparelho, ou o servidor a recusou. Com o servidor fora do ar ou sem rede nada muda, porque aí não se sabe da sessão. Teste em `frontend/src/stores/__tests__/AuthStore.lenteSemSessao.test.ts`. Falta conferir no celular.

## 2026-12-19 — o Voltar do celular reabre a sub-aba anterior na Moderação e na Segurança

Pedido dela. Cada troca de sub-aba passa a ser um passo do Voltar: depois de ir de Vendedores para Identidades e para Repasses, o primeiro Voltar reabre Identidades, o segundo reabre Vendedores e o terceiro sai da tela. Vale para as nove sub-abas da Moderação, as doze abas da Segurança e as duas sub-abas de Alertas (atuais e histórico). Na Segurança a aba aberta passou a ficar escrita no endereço (`?aba=`), como já era na Moderação; a novidade nas duas é empilhar uma entrada do histórico a cada troca (`router.push` no lugar de `router.replace`). A regra ficou num lugar só, `frontend/src/utils/abaNoEndereco.ts`, com teste próprio. Ficaram de fora, por não serem sub-abas: o "Aprovar / Ver histórico" da barra de baixo da Moderação e a escolha de tabela dentro de "Dispositivo". Falta conferir no celular.

## 2026-12-19 — confirmações da Moderação

As aprovações, decisões com motivo e o corte de uma feirinha usam a mesma janela escura. Os títulos em verde e âmbar distinguem aprovações e alertas. O botão indica a ação e permanece à vista enquanto a pessoa lê as consequências. Na tela estreita, a tabela de suspensão passa a uma coluna. Conferidos no Chromium o foco, a digitação do motivo, o cancelamento e o envio simulado.

## 2026-12-19 — convites, moderação e configuração do grupo

Na moderação, a falha ao carregar convites deixou de aparecer como teste desligado. Quem confere uma solicitação de venda pode ocultar os dados e reabrir o cartão. Os formulários de conversa e visita são independentes, e a fila de correções de CPF permite tentar de novo quando a consulta falha.

O grupo recém-criado conserva o nome na troca de perfil. As configurações ganharam atalhos em âmbar, inclusive para o repasse, que antes levava aos compradores bloqueados. O CEP mostra a prévia ao completar oito dígitos. A gestora pode somar permissões sem buscar a mesma pessoa a cada vez. A tela distingue convite pendente de acesso ativo e mostra quando retirar uma permissão mantém o resto do convite. O pedido de acesso acompanha o grupo e a área em uso.

Conferência parcial de F8, F1, D1, D2 e D3 no Chromium em larguras de 320, 360 e 390 px, com respostas simuladas, e testes da API no banco de testes. Ficaram para a conferência no celular as duas contas conectadas de ponta a ponta, os avisos recebidos, a auditoria das consultas e a conexão com o sandbox do Melhor Envio. Os cinco itens continuam abertos no checklist.

## 2026-12-20 — chaves estrangeiras que faltavam no banco (D153)

Pedido dela, depois do achado da identidade: rever o banco inteiro. Comparei todas as relações do `schema.prisma` e todas as colunas de identificador com as chaves que existem no banco. Criadas 16 chaves (identidade, carrinho, cidades de entrega, quem aprovou ou recusou anúncio, quem pediu documento, quem cortou feirinha, e outras). Ficaram sem chave, pela regra dela de preservar registro financeiro, as tabelas de mensalidade e as colunas do repasse em lote; e as que já eram sem chave de propósito. No banco de desenvolvimento a migração apagou 17 linhas órfãs (3 de carrinho, 14 de cidades de entrega), todas de contas e grupos de teste que já não existiam. `criacao_das_tabelas.sql` confere com o banco; diagrama regenerado. Achado e não mexido: 10 chaves antigas com regra de apagamento diferente da do Prisma, entre elas `compra.endereco_id` em CASCADE.

## 2026-12-20 — anunciar pelo grupo sem repetir o cadastro (D152)

Relato dela: depois de pedir a venda e ser aprovada, ao anunciar o sistema pedia os dados de novo. Era o grupo aprovado caindo no "Quero vender" da pessoa, porque o anúncio de grupo exigia as duas aprovações. Agora, pelo grupo, valem a venda do grupo aprovada e a identidade de quem anuncia; o cadastro de vendedora da pessoa fica só para vender em nome próprio. Servidor e tela mudados, teste novo no servidor (41 passam nas quatro suítes ligadas), testes das telas passam (66). Ainda não visto no celular. Escolha minha a confirmar: integrante com permissão e identidade aprovada anuncia pelo grupo sem a conversa da D132.

Conta de teste apagada mais uma vez para ela refazer o caminho (grupo "Área Gourmet", só ela de membro, sem anúncio nem compra); o convite de pessoa continua valendo. Achado ao apagar: a tabela `usuario_identidade` não tem chave estrangeira no banco (o `schema.prisma` declara, o `criacao_das_tabelas.sql` não), então apagar a conta direto no banco deixava a linha da identidade para trás. Sete linhas órfãs dessas, todas de contas de teste já apagadas, foram removidas do banco de desenvolvimento. O apagar conta do próprio app não tem o problema: ele apaga a identidade explicitamente. A diferença entre os dois arquivos ficou sem corrigir, para ela decidir.

## 2026-12-20 — conta de teste apagada de novo

No banco de desenvolvimento, a pedido dela, com backup novo feito antes
(`ecde_db-20261220-085058.dump.gpg`). Saíram junto: o grupo "Área Gourmet"
(só ela de membro), o anúncio do grupo com as 8 unidades, o convite que o
grupo tinha enviado, as duas conexões do Melhor Envio (a dela e a do grupo)
e 1 compra entregue que ela tinha feito de outro grupo; a unidade comprada
voltou ao estoque do anúncio. O convite de pessoa para o e-mail dela (o de
20/12) foi mantido, para criar a conta de novo sem convite novo. A etiqueta
dessa compra, gerada no Melhor Envio, não foi cancelada lá: o banco não
alcança o Melhor Envio.

## 2026-12-19 — testes da API que falhavam no GitHub Actions

O job "API Tests" vinha vermelho havia dias. Eram defeitos nos testes, não no sistema. (1) `vitrineVisitaService.test.ts` cortava o "hoje" com `setHours()`, que usa o fuso da máquina; o serviço conta os dias em São Paulo. No computador dela (fuso de Brasília) batia; no GitHub (UTC) a janela pegava um pedaço do dia vizinho e vinham 4 dias em vez de 3. Agora o teste corta o dia em São Paulo; passa com a máquina em UTC, Tóquio e São Paulo. (2) `estoqueGrupo.test.ts`, teste 6, falhou em uma das rodadas: o grupo do teste nascia sem @, e abrir a página pública pelo @ vazio devolvia qualquer grupo sem @ do banco. O grupo do teste agora nasce com @ próprio. Nenhum arquivo de `src/` mudou.

## 2026-12-19 — decisão: backup incremental não entra

Ela perguntou se o sistema não é pequeno demais para backup incremental (issue #17). É: o banco tem cerca de 93 MB e a cópia inteira de toda noite resolve. Contra ransomware o que protege já está no guia de deploy (cópia fora do servidor, chave que só escreve, arquivo cifrado, várias datas guardadas). Se um dia perder um dia de vendas incomodar, o remédio é rodar o mesmo backup mais vezes. Ficou em aberto: conferir se as fotos e os comprovantes dos buckets têm versionamento, e fechar a issue #17.

## 2026-12-19 — andamento da lista de conferência no README

Ela pensou em virar o checklist em issues públicas para mostrar o andamento. Ficou decidido que não: a lista tem coisa privada e seriam 88 itens em dois lugares. No lugar, o README ganhou uma tabela com as barras por fase, na seção "Quando o sistema fica pronto". Quem escreve é o mesmo script que marca os itens, entre os marcadores `ANDAMENTO:INICIO` e `ANDAMENTO:FIM`; vão só as contagens e nomes de fase escritos para o público, nunca o texto dos itens. Depois de marcar um item, o README muda e precisa de commit.

## 2026-12-19 — menu do topo que sumia e não voltava

Ela mandou a foto: "Anúncios do grupo" vazio, sem o menu do topo e sem a faixa "Atuando como". O menu recolhido só voltava por um gesto de rolar; quando o conteúdo encolhia com ele recolhido (a lista carregou vazia), a tela deixava de rolar e não havia gesto que o trouxesse. Agora o app confere sempre que o conteúdo ou a área mudam de tamanho, e logo depois de recolher: recolhido + no topo ou sem o que rolar = menu de volta (`App.vue`, `utils/menuRecolhivel.ts`). Causa deduzida do código e da foto, não reproduzida no celular. Teste novo em `menuRecolhivel.test.ts` (12 passam). Não tem relação com o modal de aprovação (D151).

## 2026-12-19 — tocar no aviso de aprovação abre o app com um modal (D151)

Pedido dela. Três avisos passaram a abrir o app com uma janela dizendo a boa notícia, tanto pelo sino quanto pelo aviso do celular:

- **Identidade aprovada:** "Sua identificação foi reconhecida pela moderação." (continua abrindo a página do documento, agora com a janela por cima).
- **Pessoa autorizada a vender:** "A moderação autorizou você a vender na feirinha."
- **Grupo autorizado a vender:** "A moderação autorizou o grupo <nome> a vender na feirinha.", já na lente do grupo.

O que mudou por baixo: a aprovação de venda (pessoa e grupo) não chegava ao celular nem tinha para onde levar ao tocar; agora chega por push e abre a abertura do app. Recusa e revogação continuam só no sino, sem destino, como antes. O link leva o número do aviso, não o texto: o app procura o aviso na conta de quem está logado e só então abre a janela, então um link montado por outra pessoa não faz a tela dizer nada. Recarregar a página não repete a janela.

**Leitura minha, a confirmar:** "grupo aprovado" não existe separado no sistema; a única aprovação de grupo é a da venda, então o grupo recebe a janela de "autorizado a vender". Avisos de aprovação de venda emitidos antes de hoje seguem sem destino. Sem mudança no banco. Testes: `AvisoDeAprovacao.test.ts` (5) na tela; 2 novos em `notificacaoDestino.test.ts` e 45 das suítes vizinhas no servidor passam. Não visto no celular nem recebido um push de verdade.

## 2026-12-18 — subabas da Moderação em grade de três colunas no celular

Ideia dela (empilhar as abas); a forma de grade 3×3 foi sugestão minha, aprovada por ela. No celular (até 700px de largura) a faixa de nove subabas, que passava muito da tela, dá lugar a nove botões em três colunas, cada um com o nome da fila e o número; o selecionado fica azul. No computador a faixa continua igual. A grade fica no topo e rola com a página (`views/Moderacao.vue`). Teste novo na `Moderacao.test.ts` (28 passam). Ainda não visto no celular — conferir se "Sementes crioulas (n)" quebra bem em duas linhas.

## 2026-12-18 — o @ do grupo em Repasses abre dentro do app

Pedido dela. Na subaba Repasses da Moderação, o link do @ do grupo abria em "nova aba", que no app instalado vira uma janela de navegador por cima. Agora abre dentro do app. Para o Voltar trazer de volta à mesma fila (e não a "Vendedores"), a subaba aberta passou a ficar escrita no endereço (`?aba=`), trocando a entrada atual do histórico. Em seguida, a pedido dela, os outros sete links de @ da Moderação (Vendedores, Identidades, Grupos, quem pediu pelo grupo, Sementes, vendas sem nota) também passaram a abrir dentro do app. Preço avisado a ela: ao voltar, a fila é a mesma, mas o cartão que estava aberto fecha e o que estava sendo digitado se perde. Os botões de WhatsApp continuam saindo do app. `views/Moderacao.vue`; teste novo (29 passam). Não visto no celular.

## 2026-12-18 — alerta de segurança vira notificação; cores em Alertas, Trocas e Reembolsos (D150)

Ela perguntou se devia; respondi que sim com ajustes, e ela mandou fazer as duas agora (fora do congelamento, decisão dela).

- **Notificação:** alerta crítico ou de aviso que NASCE avisa quem tem `seguranca / gerenciar`, pelo sino e pelo celular, e o toque abre a aba Segurança. Um aviso por leva de alertas, com a contagem ("Novos alertas: 1 crítico e 2 avisos"); nada de nome, IP ou detalhe no texto. No máximo um a cada 30 minutos enquanto o anterior não foi lido. Pode atrasar até 15 minutos, que é o intervalo em que o servidor recalcula os alertas.
- **Com a aba aberta**, os alertas se atualizam sozinhos quando o aviso chega.
- **Cores:** na grade do celular, "Alertas" acende com alerta crítico/aviso aberto; "Trocas" e "Reembolsos" acendem quando há item novo desde a última vez que ela abriu aquela aba (abriu, apagou; a marca fica no aparelho). No computador, as mesmas três abas ganham uma bolinha laranja com o número.
- **Testes:** `avisoSeguranca.test.ts` (6) no servidor; `vistoNaSeguranca.test.ts` (3) na tela; 78 testes de alertas e notificações do servidor e os 752 do frontend passam. A tela de Segurança em si continua sem suíte própria. Não visto no celular nem recebido um aviso de verdade.

## 2026-12-18 — 30px abaixo das subabas da Moderação

Pedido dela: 30px de respiro abaixo do bloco das subabas (faixa no computador, grade no celular), em `views/Moderacao.vue`. Só espaçamento. Não visto no celular.

## 2026-12-18 — "Conceder permissão" na Segurança só oferece visualizar e gerenciar

Ela achou as permissões granulares demais. Na plataforma elas já eram só visualizar/gerenciar (Segurança tem os dois; Moderação, Compliance e Mensalidades só gerenciar). O que enganava: antes de escolher a funcionalidade, a caixa "Acesso" listava os quatro níveis do catálogo, inclusive "aprovar" e "entregar", que são só de grupo e o servidor recusa ali. Agora lista só os níveis que a plataforma usa (`views/SecurityDashboard.vue`). Sem teste automático (a tela não tem suíte); não visto no celular. As permissões de GRUPO continuam com "entregar" e "aprovar" — expliquei por quê e ela não pediu mudança.

## 2026-12-18 — sessão no computador não cai mais por troca de monitor (D149)

Ela desconfiou, pelas telas da Segurança, que os alertas de "outro aparelho" eram do monitor externo do notebook. Era: em quatro alertas de novembro o único campo diferente era a resolução (1920x1080 ↔ 2560x1080). Um quinto, de 23/10, é outra coisa (sessão de celular usada num computador) e ficou para ela lembrar se foi teste.

- **Mudança:** no computador, a conferência da sessão não olha mais o tamanho da tela. Em celular e tablet continua olhando.
- **Mudei de ideia no meio:** primeiro tirei a tela também do identificador do aparelho; um teste antigo mostrou que aí todos os computadores com o mesmo navegador e sistema viravam um aparelho só. Voltei atrás nessa parte. Consequência: o notebook dela continua aparecendo como dois aparelhos na lista (eu tinha dito que isso melhoraria; não melhora).
- Ninguém é deslogado pela mudança; não precisa rodar nada no banco.
- **Testes:** dois novos na `identificadorAparelho.test.ts`; na `sessionService.test.ts` o teste que afirmava "trocar a tela derruba" virou dois (computador não derruba, celular derruba). 331 testes de sessão, aparelho e login passam.

## 2026-12-18 — abas da Segurança em grade de três colunas no celular

Sugestão minha aprovada por ela, no mesmo desenho da grade da Moderação. No celular (até 700px) a faixa das doze abas da Segurança dá lugar a doze botões em três colunas, com nomes curtos: Alertas, Consultas, Acessos, Atividade, Suspeitas, Ação automática, IPs, Reembolsos, Comprovantes, Busca de @, Dispositivo, Trocas. Fundo azul na aba aberta; âmbar só em "Alertas", quando há alerta crítico ou aviso aberto (com o número). As faixas internas (ex.: "Alertas atuais" / "Histórico de alertas") continuam. No computador nada muda. `views/SecurityDashboard.vue`. **Sem teste automático** (a tela não tem suíte própria) e ainda não visto no celular.

## 2026-12-18 — arquivo da DIMP na aba Mensalidades; sai o "CSV fiscal" (D148)

Pedido dela, fora do congelamento por decisão dela. A conversa começou com "para que serve o CSV fiscal?".

- **O que é:** a DIMP é a declaração mensal das vendas intermediadas, entregue à Fazenda de cada estado. Li o manual oficial (versão 10) inteiro e o artigo 22 da LC 214/2025.
- **O que foi feito:** na aba Mensalidades, "Conferir o mês" mostra quantas vendas entram, o que ficou de fora, o que falta e os estados com venda; "Baixar arquivo" gera o arquivo de um estado. Estado sem venda sai "zerado". O botão "CSV fiscal" saiu da Moderação (a rota continua no servidor).
- **O que NÃO está provado, e está escrito na tela:** o arquivo nunca passou pelo programa da Fazenda (TED-TEF); não se sabe se ela é obrigada a entregar; o leiaute exige CNPJ de quem declara e ela é pessoa física.
- **Achados do manual que mudam a conversa com a advogada:** a definição de intermediador vale "mesmo que o pagamento tenha sido feito por outra estrutura"; pessoa física que vende só é declarada com R$ 3.375,00 ou mais E 30 vendas ou mais no mês; o manual pede arquivo para todos os estados, todo mês.
- **Escolhas minhas de preenchimento:** listadas em D148.
- **Testes:** `dimpLeiaute.test.ts` (12) e `dimpService.test.ts` (5) no servidor; `DimpPlataforma.test.ts` (3) na tela; os 747 do frontend passam. Rodei também contra o banco de desenvolvimento: novembro e dezembro geram arquivo. Ainda não visto no celular.
- **Ficou devendo:** perguntas novas para a advogada no item 68 do checklist (ofereci, ela não respondeu).
- **Pequeno manual no "?" (pedido dela, mesmo dia):** ao lado do título da DIMP, um "?" abre o manual com: o que é, quem entra e quem não entra (piso do CPF), para qual estado vai cada venda, o passo a passo da entrega (variáveis `DIMP_*`, TED-TEF, prazo) e a dúvida "E-commerce ou outra estrutura", que derruba o piso. Fecha no Voltar do celular. O texto repete as regras do gerador: mudou uma, muda a outra. Teste novo (4 na `DimpPlataforma.test.ts`).

## 2026-12-18 — código de cores na grade de subabas da Moderação

Pedido dela. Na grade do celular, o botão da fila que tem coisa esperando a moderação fica **âmbar**; fila sem pendência fica cinza; a fila aberta ganha fundo azul (e mantém a letra âmbar se tiver pendência). Escolhas minhas: as cores; a pendência é contada igual nos dois modos ("Aprovar" e "Ver histórico"), então o âmbar não some ao olhar o histórico; "Convites" e "Feirinhas" nunca acendem; só a grade do celular ganhou cor, a faixa do computador não. `views/Moderacao.vue`; teste da grade ampliado (28 passam). Ainda não visto no celular.

## 2026-12-18 — Voltar do celular fecha tudo o que abre na Segurança

Pedido dela. Na aba Segurança as gavetas e a maioria das janelas já fechavam no Voltar. Faltavam:

- as janelas "Ocorrências" e o guia dos alertas (ligadas agora ao `useBackButtonClose`);
- as cerca de 20 caixas de confirmação e de detalhe abertas por `dialog.warning/info/create` (revisar alerta, bloquear IP, revogar sessão…). Elas não têm um "aberto/fechado" para vigiar; peça nova `frontend/src/utils/dialogoComVoltar.ts` embrulha o diálogo e o Voltar fecha a caixa de cima, uma por vez, sem executar a ação (igual a fechar no X).
- Testes: `utils/__tests__/dialogoComVoltar.test.ts` (3 novos, com diálogo simulado). Ainda não visto no celular com as caixas de verdade.

## 2026-12-18 — abas de administração abrem já com os dados, e título na faixa de cima

Pedido dela. Moderação, Segurança, Textos legais e Mensalidades demoravam no "carregando" a cada abertura.

- **Pré-carga dos dados**: depois de o app abrir, além do código de cada aba (já era assim desde 13/12), o app busca em segundo plano as listas que a aba mostra ao abrir. Só para a conta que tem a aba no menu, e fora da lente de grupo.
- **Abre com o que está guardado**: a tela é preenchida na hora com a última leitura e confere com o servidor em silêncio; o que mudou aparece sozinho. Peça nova: `frontend/src/utils/leituraGuardada.ts` (memória do app aberto, nada em disco; apagada ao sair da conta). Na Segurança os dados já ficavam na store; agora ela recarrega sem o "carregando" por cima.
- Na Moderação a pré-carga pega só as filas resumidas (nome e @). O CPF e o documento continuam vindo de "Ver dados", cartão por cartão, com a consulta registrada (D140) — a pré-carga não gera registro de consulta.
- **Título**: Segurança, Textos legais e Mensalidades mostram o nome da aba na faixa de cima, no mesmo lugar e letra do "Moderação" (`components/TituloDaAba.vue`). O "Mensalidades" que ficava dentro da tela saiu, para não repetir.
- Escolhas minhas: a pré-carga não roda com economia de dados/2G (regra que já existia) nem sob a lente; se a aba for aberta antes de a pré-carga terminar, carrega do jeito antigo.
- Testes: `utils/__tests__/leituraGuardada.test.ts` (4 novos); os 740 do frontend passam. Ainda não visto no celular.

## 2026-12-18 — Voltar do celular fecha todos os modais da Moderação

- Três janelas da Moderação ainda não fechavam com o Voltar do celular (o Voltar saía da tela): "Linha do tempo", "Exclusão e recuperação" e "Cortar esta feirinha" (aba Feirinhas confiadas). Agora fecham, como as outras quatro (ajuda, documento, motivo, confirmação).
- Arquivos: `frontend/src/views/Moderacao.vue`, `frontend/src/components/FeirinhasConfiadas.vue`.
- Falta conferir no celular.

## 2026-12-18 — cores trocadas no modal de rejeitar documento

Pedido dela. Ao rejeitar um documento de identidade na Moderação, "Confirmar" fica azul e "Cancelar" vermelho (antes era o contrário). Vale só para essa rejeição: nas outras ações do mesmo modal (suspender, revogar, rejeitar venda, denúncia) as cores continuam como estavam (`views/Moderacao.vue`). Ainda não visto no celular.

## 2026-12-18 — botões da aba Identidades como os do cartão de grupo

Pedido dela. Na subaba Identidades da Moderação, "Rejeitar" fica à esquerda
e "Aprovar" à direita, na mesma linha e com o mesmo respiro do cartão de
grupo (`views/Moderacao.vue`). Escolha minha: os outros botões do cartão
("Vincular histórico da conta anterior", "Histórico de exclusão e
recuperação", "Linha do tempo da conta") ficam centralizados embaixo, como o
"Pedir documento". Só posição; nenhum botão mudou de função. Os 35 testes da
Moderação passam. Ainda não visto no celular.

Também a pedido dela: a foto do documento de identidade aparece aberta, no
meio do cartão, com data e hora do envio, como no cartão de grupo (antes era
uma miniatura). PDF e foto que não carregou continuam na miniatura. Sem
teste novo para isso.

## 2026-12-18 — o cabeçalho não volta sozinho ao descer o feed

Relatado por ela, no Firefox: descendo o feed pela lente do grupo, o menu do
topo e a tarja "Atuando como" voltavam a ocupar a tela a toda hora. Causa
provável (não reproduzida aqui, deduzida do código): quando um cartão acima
da tela muda de altura, o navegador recua o scrollTop sozinho para a tela não
pular, e a regra lia esse recuo como "rolou para cima". Agora um recuo que
vem junto com mudança de altura do conteúdo não mostra o menu
(`utils/menuRecolhivel.ts`, `App.vue`, `utils/useMenuRecolhivel.ts`). Rolar
para cima de verdade continua trazendo o menu. Dois testes novos; os 10 do
arquivo passam. Ainda não visto por ela no Firefox nem no celular.

## 2026-12-16 — a foto nova aparece no "Quem está usando?" na hora

Pedido dela. Trocar a foto do perfil atualiza o avatar do topo e o da
gaveta "Quem está usando?" sem recarregar a página (`atualizarFoto` em
`stores/AuthStore.ts`, chamado em `views/AtualizarPerfil.vue`). A foto do
grupo também passa a acompanhar na linha dele dentro da gaveta
(`components/TopMenu.vue`). Teste novo: `AuthStore.foto.test.ts` (só a foto
da pessoa; a linha do grupo não tem teste). Ainda não visto no celular.

## 2026-12-16 — cartão do grupo na Moderação e WhatsApp do grupo exigido (D144)

Pedidos dela. No cartão de aprovar grupo, a foto do documento de identidade
de quem pediu aparece aberta, no meio, como o comprovante no card da venda;
"Rejeitar" e "Aprovar" ficam na mesma linha, com "Aprovar" à direita; "Pedir
documento" fica centralizado embaixo (`views/Moderacao.vue`). O "Vender pelo
grupo" exige o WhatsApp do grupo, e o servidor também recusa o pedido sem
ele (`GrupoVendedorOnboarding.vue`, `grupoVendedorAutorizacaoService.ts`).
Escolhas minhas: o número é o do grupo (não o de quem pede) e fica público
na página do grupo; o cartão da moderação mostra o número, com "Conversar no
WhatsApp"; grupo já aprovado não é cobrado. Testes: servidor, 4 arquivos e
31 testes; telas, 2 arquivos e 46 testes; passando. Sem mudança no banco.
Ainda não visto no celular.

## 2026-12-16 — botões da Moderação num estilo só

Pedido dela. Todas as subabas da Moderação usam o botão de contorno do
"Registrar conversa ou visita": azul nos comuns, vermelho nos negativos
(rejeitar, recusar, revogar, suspender, remover, quarentena, cortar, tirar).
Vale também para as janelas de motivo e de confirmação. Escolhas minhas:
"Improcedente" e "Avisar" ficam azuis, e "Salvar"/"Cancelar" do registro de
conversa continuam grandes. Ainda não visto no celular.

## 2026-12-16 — "Vender pelo grupo": só o que falta, e Melhor Envio conectado dali (D145)

Pedidos dela. O formulário mostra só o que falta (o que já foi enviado não
volta à tela) e a frase de abertura mudou. Quem marca "Despacho por
transportadora" conecta a conta do Melhor Envio ali mesmo: o que foi
digitado fica guardado nesta aba, a pessoa autoriza na página do Melhor
Envio e o formulário reabre preenchido (`utils/rascunhoVendaGrupo.ts`,
`GrupoVendedorOnboarding.vue`, `CadastroFiscalForm.vue`,
`views/MelhorEnvioRetorno.vue`). Testes novos para guardar, reabrir e
voltar. A ida e volta real pelo Melhor Envio ainda não foi feita, nem vista
no celular. Sem mudança no banco nem no servidor. O "Quero vender" da
pessoa continua como era. Também: 35px de respiro em volta do "Conhecer
quem vende" e acima dos botões do cartão na Moderação.

## 2026-12-16 — documento pedido pela moderação com mais de uma foto (D146)

Pedido dela. Quem responde ao documento pedido (grupo ou pessoa) junta até 5
fotos no mesmo envio: dá para escolher várias de uma vez ou tocar em
"Adicionar outra foto", e tirar uma antes de mandar. Entram todas ou nenhuma,
e a moderação vê cada uma no cartão (`components/ConfirmarArquivo.vue`,
`PreviaArquivo.vue`, `utils/enviarDocumentoPedido.ts`; no servidor,
`guardarEVincular` em `identidade.controllers.ts`). Botões da janela de
enviar centralizados. O limite de 5 foi escolha minha. O documento de
identidade continua com uma foto só. Sem mudança no banco. Ainda não visto
no celular.

Conserto, relatado por ela: depois de enviar o documento solicitado, o
"Vender pelo grupo" fechava mesmo com dados do grupo por preencher. Agora
continua aberto enquanto faltar dado ou documento, com o que já foi digitado.
O WhatsApp do grupo passa a ser pedido também com o pedido já em análise.

No banco de desenvolvimento, a pedido dela: conta de teste apagada de novo,
com o grupo "Área Gourmet" (só ela de membro, sem anúncio nem venda). O
convite de pessoa foi mantido; o do grupo saiu junto com ele.

## 2026-12-16 — "sem repasse" para qualquer cadastro fiscal (D147)

Pedido dela. A opção deixa de ser só do MEI, no "Vender pelo grupo" e nas
Configurações do grupo; textos refeitos. Trava nova, escolha minha: grupo que
não é MEI não passa a "sem repasse" enquanto deve a parte de alguém por venda
já paga, porque a dívida sumiria da tela. Continua no máximo uma pessoa
marcada como produtora. Sem mudança na estrutura do banco. Ainda não visto no
celular.

## 2026-12-16 — máscara no WhatsApp do "Vender pelo grupo"

Pedido dela. O número vai se montando como (43) 99999-9999 enquanto se
digita (`components/InputTelefone.vue`, com a mesma técnica do campo de CPF,
agora em `utils/useInputMascara.ts`). Ainda não visto no celular.

## 2026-12-16 — "Criar grupo" sem o interruptor de vendedor

Pedido dela. O modal pede só o nome e o @ (`views/MeusGrupos.vue`). Quem
quer vender pede depois, em "Vender" pela lente do grupo ou no interruptor
"Vendedor" das Configurações do grupo. Ainda não visto no celular.

## 2026-12-15 — conta de teste apagada para recomeçar

**Onde ela parou (para retomar):** estava percorrendo, com usuário novo e
grupo novo, o formulário "Vender pelo grupo" (jornadas D1, D4 e D5; itens
8, 11 e 13 da lista do teste) e, do outro lado, a Moderação. A conta de
teste foi apagada hoje e ainda não foi recriada; a D143 (abaixo) ainda não
foi vista no celular. Ela vai descansar dois dias (16 e 17/12).

No banco de desenvolvimento, a pedido dela: apagada a conta de teste criada
em 14/12 à noite, junto com o grupo "Área Gourmet" que ela tinha criado
(só ela de membro, sem anúncio nem venda). O convite de teste de 13/12
para esse e-mail foi mantido, para a conta poder ser criada de novo sem
novo convite.

"Vender pelo grupo" pede tudo no próprio formulário, a moderação é avisada
do que chega e a tela dela se atualiza sozinha (D143, pedido dela): ver o
`docs/DECISION_LOG.md`. Servidor: `services/security/avisoModeracaoService.ts`
(novo), chamado no pedido de venda da pessoa e do grupo, no envio da
identidade, no pedido de sementes e na denúncia; tipos e destinos novos em
`notificacaoService.ts`; `grupoVendedorAutorizacaoService.ts` aceita o pedido
com o documento enviado e exige o nome. Telas:
`components/GrupoVendedorOnboarding.vue` (nome, CPF e documento no bloco
"Quem pede"), `views/Moderacao.vue` e `components/CpfCorrecoesModeracao.vue`
(escutam o canal do sino e recarregam a fila em silêncio). Testes novos:
`avisoModeracao.test.ts` (servidor), e casos novos em
`grupoVendedorAutorizacaoService.test.ts`, `vendedorAutorizacaoService.test.ts`,
`GrupoVendedorOnboarding.test.ts` e `Moderacao.test.ts`; rodados e passando
(servidor: 9 arquivos, 71 testes; telas: 4 arquivos, 51 testes). Sem mudança
no banco. Deixar o pedido sair com o documento em análise, incluir sementes
e denúncias e mandar push foram escolhas minhas. Ainda não visto no celular.

## 2026-12-14 — "Meu perfil" vazio diz só "Seu perfil está vazio"

Pedido dela. Com o perfil sem foto, nome nem descrição, a aba "Meu perfil"
mostra apenas a frase "Seu perfil está vazio" e o botão "Atualizar meu
perfil"; a explicação longa, a caixa do @ e o interruptor Público/Privado
só aparecem quando já existe algo preenchido (`views/AtualizarPerfil.vue`).
Manter o botão e esconder o interruptor foram escolhas minhas. Ainda não
visto no celular.

Depois, a pedido: a caixa marrom saiu (ficam só a frase e o botão); e em
"Meus grupos" saíram "Você ainda não faz parte de nenhum grupo" e "Criar
novo grupo", ficando só o botão "Criar grupo" no mesmo estilo do botão
"Atualizar meu perfil" (`views/MeusGrupos.vue`). Ainda não visto no celular.

Janela de confirmação ("Documento enviado" + "Entendi") depois de enviar
o documento de identidade pedido ao entrar no grupo
(`components/IdentidadeGate.vue`) e depois de enviar o documento que a
moderação pediu ao grupo (`components/GrupoVendedorOnboarding.vue`), no
lugar do aviso que sumia sozinho. Sem teste automático novo; ainda não
visto no celular.

Grupo recém-criado pedia os dados da pessoa: nas Configurações do grupo o
interruptor "Vendedor" abria o "Quero vender na feirinha" (da pessoa) e uma
marca guardada na aba reabria esse formulário a cada visita. Agora abre o
"Vender pelo grupo" (`views/AtualizarGrupo.vue`), a marca antiga é limpa, e
criar o grupo já com "Vendedor" ligado abre esse formulário na chegada
(`views/MeusGrupos.vue`). Causa deduzida pelo código, não reproduzida; sem
teste novo; ainda não visto no celular.

Modal "Criar grupo": saiu a explicação do @; o campo corrige enquanto a
pessoa digita (minúsculas, sem acento, espaço vira hífen) e um erro que
ainda sobrar (curto demais, já em uso, reservado) abre uma janela com a
explicação (`views/MeusGrupos.vue`). Sem teste novo; não visto no celular.

Identidade só para grupo que vende (D137) e consulta de documento pela
moderação só identificada e sempre registrada (D138): ver o
`docs/DECISION_LOG.md`. Servidor: `identidadeService.ts`,
`grupoContexto.ts`, os dois serviços de autorização de venda e o
controlador dos arquivos. Telas: `IdentidadeGate.vue` (só abre em grupo que
vende), aviso na Moderação para quem modera sem identidade, envio da
identidade dentro do "Vender pelo grupo", textos de "área privada"
retirados. Sem mudança no banco. Testes novos em
`identidadeService.test.ts`. Ainda não visto no celular.

Registro de consultas a dados pessoais pela moderação e tela para ler
(D139): `services/security/consultaDadosService.ts`, rota
`/admin/security/consultas-de-dados`, `components/ConsultasDeDados.vue` na
aba Segurança. Testes novos: `consultaDados.test.ts` (servidor) e
`ConsultasDeDados.test.ts` (tela). Ainda não visto no celular. O processo
de autorizar moderadoras ficou para quando ela for delegar (decisão dela).

"Ver dados" na moderação (D140): as filas de Vendedores, Identidades e
Grupos trazem só nome e @; o resto vem de rotas `/dados` por pessoa, que
registram a consulta com o nome de quem foi aberto. O registro por fila da
D139 saiu. `Moderacao.vue` (`abrirDados`, `podeVer`), controladores de
marketplace e identidade, `consultaDadosService.ts`. Testes ajustados e um
novo em `Moderacao.test.ts`. Ainda não visto no celular.

No registro de consultas, os nomes abrem os dados da conta (D141):
`ConsultaDadosService.pessoa`, rota
`/admin/security/consultas-de-dados/pessoa/:id`, janela em
`ConsultasDeDados.vue`. A leitura também é registrada. Testes novos nos
dois lados. Ainda não visto no celular.

Vendas sem a nota exigida e motivo da suspensão (D142):
`services/fiscal/vendasSemNotaService.ts` e cartão em Moderação → Usuários;
`UsuarioSuspensaoService.mensagemParaQuemTentaEntrar` usada no login por
senha e pelo Google, com a tela de entrada mostrando título e corpo;
`OQueASuspensaoFaz.vue` avisa que o motivo é lido pela pessoa; rascunho dos
itens 4.4 e 5.6 dos Termos. Testes novos: `vendasSemNota.test.ts` e um em
`Moderacao.test.ts`. Ainda não visto no celular. Conversa do dia sobre o
CSV fiscal (botão na Moderação) ficou sem decisão: ela perguntou a
utilidade, eu sugeri desligar até a advogada responder.

Card de anúncio na cor do fundo do feed (ideia dela): saiu o cinza claro
e o canto arredondado do card; quem separa um anúncio do outro agora é um
espaço de 20px, uma linha fina e mais 20px (no celular, 45px de cada
lado, aumentado duas vezes a pedido dela) (`components/ProdutoCard.vue`;
grades em `views/Mercado.vue`, `views/UserProfile.vue`,
`views/GrupoPublico.vue` e `components/GrupoPerfil.vue`). A linha, as
medidas e o canto reto foram escolhas minhas. O cartão roxo de outra
feirinha e o card de planta em "Minhas plantas" ficaram como estavam. Só
compilado (`vite build`); sem teste novo; ainda não visto no celular.
Fora da lista do congelamento: entrou por pedido dela.

No banco de desenvolvimento: conta de teste apagada de novo, desta vez com
o grupo que ela tinha criado e 3 compras (confirmado por ela antes); 3
unidades devolvidas ao estoque do anúncio comprado.

## 2026-12-13 — o acesso à conta do Efí volta

- Item 2 do checklist do teste fechado: a operadora recuperou o acesso à
  conta dela no Efí (4 de 75 até a entrada da primeira vendedora).
- A lista das contas com duas etapas, no plano, ganhou o Efí, o
  gerenciador de senhas, a conta Google do "Entrar com Google" e o
  celular que recebe os códigos. Sem mudança de código.
- A operadora lembrou de mais serviços de fora (moderação de fotos,
  estatísticas de uso; o de endereços entrou junto) e conferiu todas as
  contas da lista. Fica para o dia da contratação a conta do provedor
  do servidor.

## 2026-12-13 — fim do dia: checklist do teste em 7 de 75

- A operadora percorreu no celular: virar vendedora e ser aprovada (item 6),
  comprar do grupo (item 18) e vender e entregar com etiqueta (item 22).
  Marcados com a data de hoje.
- Ficaram abertos, com nota no checklist: criar o grupo (item 8, ela quer
  refazer), o grupo virar vendedor (13), anunciar pelo grupo (14) e a C2,
  cadastrar produto no perfil de pessoa (dentro do item 85).
- **Atenção para a próxima sessão:** quase tudo o que foi mudado hoje entrou
  DEPOIS de ela percorrer essas jornadas ou no meio delas. A lista do que
  ainda não foi visto no celular está em `docs/JORNADAS_A_PERCORRER.md`
  ("Trechos novos ainda não vistos no celular"), com 20 linhas de 13/12.

## 2026-12-13 — pedir documento ao grupo antes de aprovar (D136)

- **Servidor (`grupoVendedorAutorizacaoService.ts`):** `pedirDocumento`,
  `enviarDocumentoPedido` (quem administra o grupo) e `documentoArquivo`;
  estado `aguardando_documento`, que continua "em análise" para aprovar e
  rejeitar; a fila devolve o pedido pendente e os documentos enviados. Rotas
  `POST …/grupo-vendedor/autorizacao/:id/pedir-documento`,
  `POST …/:id/documento-pedido` e `GET …/:id/documentos/:docId/arquivo`.
- **Banco:** migração aplicada nos dois bancos do ambiente de desenvolvimento;
  `criacao_das_tabelas.sql` e `schema.prisma` atualizados
  (`check-schema-sql.sh` confere). **No servidor de verdade há agora duas
  migrações de 13/12 a aplicar antes de subir o código:**
  `melhor_envio_identidade` e `grupo_documento_pedido`.
- **App:** botão "Pedir documento" no card do grupo
  (`PedirDocumentoVendedor.vue` ganhou `alvo="grupo"`), o pedido e os
  documentos no card; no "Vender pelo grupo", a caixa com a mensagem e o
  envio do arquivo; aviso nas Configurações do grupo e no painel de acesso.
- **Dúvida sem resposta:** a operadora relatou um seletor que não escolhia
  opção ao adicionar membro ao grupo. Não reproduzido (todos os seletores da
  tela testados com toque real, num navegador de 390 px); aguardando ela dizer
  qual seletor e se persiste depois de recarregar.
- Testes: servidor, 25 nas três suítes de grupo (2 novos); app, 707 na
  bateria inteira (5 novos). Não visto no celular.

## 2026-12-13 — grupo sem a venda aprovada não entra na área de vender

- **Achado da operadora:** pela lente de um grupo não convidado dava para
  abrir a área de vender. Era de propósito ("sob a lente Venda sempre abre; a
  superfície trancada se explica"), mas ficava diferente da pessoa sem
  aprovação, que vê o "Quero vender" no lugar.
- **Agora (`Mercado.vue`):** tocar em "Vender" pela lente pergunta ao servidor
  se o grupo tem a venda aprovada. Sem aprovação, fica em Comprar e abre o
  "Vender pelo grupo" (que, para grupo não convidado, mostra "Inscrições
  fechadas durante o teste"). Um vigia cobre os outros caminhos que levam a
  Vender (link de aviso, abertura do app, Voltar). Só barra com "não" explícito
  do servidor; sem resposta, deixa entrar e o servidor barra as ações. A lente
  de consulta não é afetada.
- **Efeito a conhecer:** grupo com pedido em análise também fica de fora de
  Vender até ser aprovado.
- Testes: `Mercado.grupoSemVenda.test.ts` (4); bateria do app, 702.

## 2026-12-13 — "Vender pelo grupo", identidade aproveitada do pedido de venda (D135) e busca na aba Identidades

- **Formulário do grupo (`GrupoVendedorOnboarding.vue`, novo):** no desenho do
  "Quero vender": uma coluna, ✓ no que já está feito, um botão. Mostra o que
  falta a quem pede (CPF, identidade) e ao grupo (endereço pelo CEP, chave
  Pix, forma de entrega com Melhor Envio, dia do repasse, cadastro fiscal),
  grava pelos endpoints das Configurações do grupo e manda o pedido. Abre no
  Mercado, sob a lente, ao tentar anunciar com o grupo sem autorização OU
  autorizado e com dado faltando (antes era só um aviso). O servidor passou a
  devolver `requisitos_grupo` no status da autorização do grupo.
- **D135:** a pessoa aprovada como vendedora, com documento, não é mais
  chamada a enviar a identidade de novo para agir pelo grupo. →
  `docs/DECISION_LOG.md`.
- **Moderação → Identidades:** campo "Buscar pelo nome ou pelo @" com botão
  (o servidor procura em todas, não só nas 50 mais recentes); o cartão já
  trazia o @ como link para o perfil quando a pessoa tem @, nos pendentes e
  no histórico; quem ainda não escolheu um @ agora aparece como "ainda sem @".
- Testes: servidor, 289 nas 24 suítes que tocam em identidade (1 teste novo,
  com os três casos da D135 e a busca); app, 698 na bateria inteira (10 novos
  do formulário do grupo, 2 da busca). Não visto no celular.

## 2026-12-13 — código de rastreio com o link, no aviso e no card de quem vende

- **Aviso "Pedido postado":** além do código, leva o endereço para acompanhar
  (`CompraService.linkDeRastreio`: Correios para o código deles, Melhor
  Rastreio para os outros).
- **Card de entregas pendentes (`EtiquetaFrete.vue`):** com a etiqueta
  comprada, mostra "Código de rastreio: … · acompanhar a entrega" assim que o
  código existe no pedido (a fila passou a mandar `frete_rastreio`), sem
  precisar abrir a etiqueta antes.
- Testes: servidor, `melhorEnvio.test.ts` 26; app, 15 + 7. No sino o endereço
  aparece como texto; virar link clicável ali seria outra mudança.

## 2026-12-13 — link de rastreio para as outras transportadoras

- Ao lado do código de rastreio (card da compra, card da venda e histórico de
  entregas) só havia link quando o código era dos Correios. Para os outros
  códigos entra "Acompanhar a entrega", que abre o Melhor Rastreio
  (`https://www.melhorrastreio.com.br/rastreio/<código>`), o site de rastreio
  do Melhor Envio, que aceita o código sem login.
- No mesmo dia: "ponto de postagem" virou link para o mapa de pontos parceiros
  do Melhor Envio; os botões da fila de entregas ficam na mesma linha, com o
  texto quebrado; o título do item ficou centralizado de verdade.
- **Não verificado com código real:** o site existe e o endereço abre, mas a
  página é montada no navegador e não deu para conferir o resultado de um
  rastreio de verdade (as etiquetas de teste são do sandbox).
- Testes: os 685 do app passam; o link novo não tem teste próprio.

## 2026-12-13 — despacho por transportadora: "postado" no lugar de "entregue"

- **Pedido da operadora.** No envio por transportadora a baixa de quem vende
  é a postagem: o pacote foi para a transportadora, não para quem comprou.
- **Servidor:** o aviso a quem comprou passa a ser "Pedido postado", dizendo
  que o pacote está a caminho, com o código de rastreio quando existe.
  Entrega na cidade e retirada continuam "Pedido entregue".
- **App (`Mercado.vue`):** botão "Registrar postagem ✓" e janela "Confirmar
  postagem?" na fila de entregas; etapa "Postado" no card da venda; status
  "postado" nos cards de compra e de venda; "Postado" no histórico do pedido;
  explicação própria ao abrir o aviso; filtro "5. Entregue ou postado".
- **O que NÃO mudou (escolha de quem implementou):** o status gravado no banco
  continua `entregue` e o tipo do aviso continua `pedido_entregue`. Muda o
  nome mostrado, não a máquina de estados: repasse, devolução, prazo de
  arrependimento e "Não recebi" seguem contando a partir da baixa, como
  antes. Um status novo de verdade ("postado", depois "entregue" quando o
  rastreio confirmar) seria outra obra.
- Testes: servidor, `melhorEnvio.test.ts` confere o aviso (38 nas duas suítes
  rodadas); app, 18 nas duas suítes tocadas. Não visto no celular.

## 2026-12-13 — link de dentro de uma gaveta aberta voltava para a tela anterior (corrigido)

- **Sintoma (achado pela operadora no celular):** no card de entregas
  pendentes, tocar no título do item não abria o produto.
- **Causa:** `useBackButtonClose` (o que faz o Voltar do celular fechar
  gavetas e janelas) empurra uma entrada no histórico quando algo abre e, ao
  desmontar com a coisa ainda aberta, chama `history.back()` para tirá-la. Com
  a gaveta da entrega aberta, o toque no link navegava para `/produto/<id>` e,
  na desmontagem do Mercado, esse `back()` desfazia a navegação.
- **Correção:** só volta se a entrada do topo do histórico ainda é a do
  próprio helper (`history.state.popoverOpen`). Com uma rota nova por cima,
  não mexe. Vale para todo link dentro de gaveta ou janela aberta, não só este.
- **Como foi achado:** reproduzido num navegador de 390 px pela lente do
  grupo, com uma conta temporária (apagada): a sequência era
  `/mercado → /produto/… → /mercado`; depois da correção, para em `/produto/…`.
  O teste automático da tela não pegava, porque o `back()` do histórico de
  mentira não desfaz rota.
- Testes: `backButtonCloseAoSair.test.ts` (3) e o do toque no título (em
  `Mercado.entregaNaoRealizada.test.ts`). Type-check: 111, os de antes.

## 2026-12-13 — card de entregas pendentes: etiqueta e itens no meio, título do item abre o anúncio

- `EtiquetaFrete.vue`: área da etiqueta centralizada e botões com respiro.
- `Mercado.vue`: "Itens da entrega" centralizados; o título de cada item em
  azul e clicável, abrindo o anúncio do produto (mesmo padrão do card da
  venda). O servidor passou a mandar o `post_id` de cada item na fila de
  entregas (`compraService.ts`); item sem anúncio ligado fica em texto simples.
- Testes: os 5 do card de entrega e os 14 do Melhor Envio continuam passando;
  o toque no título não tem teste próprio. Não visto no celular.

## 2026-12-13 — anúncios de um grupo não apareciam para uma compradora de outra cidade (ambiente de desenvolvimento)

- **Causa:** o grupo não tinha nenhuma forma de entrega valendo (retirada e
  entrega na cidade desligadas, e a chave de despacho desligada, embora a
  conta do Melhor Envio do grupo tivesse sido conectada no mesmo dia). O
  Mercado só mostra o anúncio a quem ele consegue chegar; sem despacho, um
  grupo de outra cidade não aparece.
- **Conserto:** dado, não código. A chave de despacho do grupo foi ligada
  pela rotina do próprio app (`GrupoService.update`, que confere cadastro
  fiscal e conta conectada). Conferido como a compradora: 5 anúncios do grupo
  no Mercado e na página do grupo, com o selo de despacho. Os outros 2 do
  grupo continuam fora por não estarem aprovados (um reprovado, um pendente).
- **Fica a observação:** conectar a conta do Melhor Envio não liga o despacho
  sozinho; são dois passos em Configurações.

## 2026-12-13 — a cotação do despacho diz se tem coleta ou não

- O servidor já levava `coleta` na cotação e no pedido; a tela só dizia
  "com coleta" quando tinha. Agora diz dos dois jeitos: no card de Entregas de
  quem vende, antes de gerar a etiqueta (`EtiquetaFrete.vue`), e na opção de
  despacho do carrinho (`Mercado.vue`). Pedido antigo, sem a informação, não
  diz nada. Sem mudança no servidor.
- Testes: `MelhorEnvio.test.ts` 14. A linha do carrinho não tem teste próprio.
  Não visto no celular.

## 2026-12-13 — de quem é a conta do Melhor Envio conectada (D134)

- A operadora percebeu que duas contas da Feirinha conectavam a mesma conta
  do Melhor Envio sem aviso, e escolheu "mostrar e avisar". →
  `docs/DECISION_LOG.md`, D134.
- **Servidor:** `concluirConexao` lê `/api/v2/me` e guarda `me_conta_id`,
  `me_email`, `me_nome`; `conectadaComIdentidade` devolve a conta e a lista
  `tambem_em`; o estado de Configurações (`GET /auth/melhor-envio`) leva os
  dois. Escopo `users-read` acrescentado ao pedido de autorização.
- **Banco:** migração aplicada nos dois bancos do ambiente de desenvolvimento;
  `criacao_das_tabelas.sql` e `schema.prisma` atualizados
  (`check-schema-sql.sh` confere). Cliente do Prisma regenerado e as duas APIs
  reiniciadas. **No servidor de verdade, aplicar a migração antes de subir
  este código.**
- **App:** `MelhorEnvioConta.vue` mostra a conta e o aviso.
- **Mais cedo, no mesmo assunto:** o container da API foi recriado com o
  endereço de retorno no túnel atual; depois disso o Melhor Envio passou a
  responder `invalid_client`, que indica endereço de retorno diferente do
  cadastrado no aplicativo do sandbox (a acertar no painel de lá).
- Testes: servidor, `melhorEnvio.test.ts` 26 (4 novos); app,
  `MelhorEnvio.test.ts` 13 (3 novos). A chamada real ao Melhor Envio não foi
  exercida.

## 2026-12-13 — sem forma de entrega não anuncia (D133); o retorno do Melhor Envio apontava para um túnel morto

- **D133:** publicar anúncio exige uma forma de entrega valendo, da pessoa ou
  do grupo; o despacho só conta com a conta do Melhor Envio conectada.
  Servidor (`exigirFormaDeEntrega`), `tierStatus` (`liberado`,
  `despacho_sem_conta`, `liberado_pelo_grupo`) e os textos do "Quero vender".
  Chave `MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA` (padrão ligada; desligada no
  ambiente de testes, com dois testes próprios que a ligam). →
  `docs/DECISION_LOG.md`.
- **Correção junto:** sob a lente de um grupo, o botão de anunciar olhava o
  `liberado` pessoal, que inclui o endereço pessoal (e passaria a incluir a
  entrega pessoal). Agora olha `liberado_pelo_grupo`.
- **"Address not found" ao conectar o Melhor Envio (ambiente de
  desenvolvimento):** `MELHOR_ENVIO_REDIRECT_URI` apontava para um túnel
  `trycloudflare` que não existe mais; o Melhor Envio devolvia a pessoa para
  um endereço morto. O arquivo de ambiente foi apontado para o túnel atual do
  app, mas só vale depois de recriar o container da API, e o mesmo endereço
  precisa estar cadastrado no aplicativo do sandbox do Melhor Envio. Com túnel
  de endereço sorteado isso se repete a cada reinício dos túneis.
- Testes: servidor, 106 nas nove suítes que tinham sido afetadas; app, 19 no
  formulário. Bateria completa do servidor rodada no fim (ver resultado na
  resposta do dia).

## 2026-12-13 — histórico de conversas sempre à vista no card da moderação

- A pedido da operadora, o botão "Ver todo o histórico de conversas" saiu: o
  card busca o histórico completo ao abrir e mostra sempre, com a anotação
  inteira de cada registro, quem registrou e quando; o que foi tirado aparece
  riscado, com quem tirou. Uma lista só (antes havia a lista dos registros
  valendo e, atrás do botão, o histórico). Se a busca falhar, ficam os
  registros que vieram com o card. O botão "Registrar conversa ou visita"
  ficou com a largura do texto. Vale para vendedores e grupos
  (`ContatosVendedor.vue`).
- Custo: uma chamada a mais por card ao abrir a aba.
- Testes: 9 em `ContatosVendedor.test.ts`. Não visto no celular.

## 2026-12-13 — abas de administração na pré-carga; anotação obrigatória no registro de conversa

- **Por que as abas de administração abriam devagar.** As quatro abas
  principais já tinham o código baixado em segundo plano logo depois da
  primeira tela (`preCarregarAbas`, 27/11). Termos, Segurança, Moderação e
  Mensalidades ficavam de fora: o código só era baixado no toque. A Segurança
  é o maior arquivo de tela do app.
- **O que mudou.** `carregadoresDeAdministracao` (em `utils/preCarregarAbas.ts`)
  põe na mesma fila, depois das principais, só as abas de administração que a
  conta tem no menu. Quem não administra nada não baixa nada a mais. Continua
  valendo: não pré-carrega com economia de dados nem em rede 2G.
- **O que não mudou.** Os dados de cada aba continuam sendo buscados ao abrir,
  como nas outras. O ganho não foi medido com cronômetro; a conferir no
  celular.
- **Anotação obrigatória (pedido da operadora).** Registrar conversa, vídeo ou
  visita sem anotação é recusado pelo servidor ("Escreva na anotação o que foi
  conversado") e o "Salvar" fica desligado na tela. Registros antigos sem
  anotação continuam valendo. Complementa a D132.
- Testes: servidor 23 nas duas suítes tocadas; app 30 nas três suítes tocadas
  (2 novos da pré-carga).

## 2026-12-13 — aba Vendedores da moderação: conversa exigida para aprovar (D132) e ajustes de tela

- **D132:** a pessoa só é aprovada com uma conversa, vídeo ou visita
  registrada. Servidor (`approve`) e tela ("Aprovar" desligado, com aviso).
  Grupo continua sem a trava. → `docs/DECISION_LOG.md`.
- **Histórico de conversas:** `VendedorContatoService.historico` e
  `GET /auth/moderacao/vendedor-contatos?usuario_id=…|grupo_id=…` devolvem
  todos os registros, inclusive os tirados (com quem tirou e quando). No card,
  "Ver todo o histórico de conversas".
- **Tela (`Moderacao.vue`, `ContatosVendedor.vue`):** "Conversar no WhatsApp"
  centralizado; documento enviado mostrado pelo `ComprovantesPix` (aberto,
  centralizado, com data e hora; prop nova `rotulo-item`, para "Documento 1");
  "Rejeitar" vermelho à esquerda e "Aprovar" à direita, espaçados; "Pedir
  documento" na linha de baixo, no meio; data da conversa digitada em
  dia/mês/ano, centralizada, no lugar do campo de data do navegador;
  "Cancelar" e "Salvar" grandes e espaçados.
- **Leitura minha de um pedido ambíguo:** "dd=mm=aaaa" foi entendido como
  dd/mm/aaaa (com barras). Trocar por hífen é uma linha.
- Testes: servidor, 47 nas cinco suítes tocadas (trava e histórico novos; três
  suítes antigas passaram a registrar a conversa antes de aprovar); app, 51
  nas seis suítes tocadas. Visto num navegador de 390 px com conta temporária
  de moderação (apagada). Não visto no celular.

## 2026-12-13 — janela de confirmação depois do "Quero vender"

- A pedido da operadora, o aviso que sumia sozinho no canto deu lugar a uma
  janela com um botão ("Entendi"): "Pedido enviado" quando o pedido foi para a
  moderação, "Dados salvos" quando só gravou dados. Lembra de conectar o
  Melhor Envio se o despacho foi marcado sem conta conectada. "Entendi" fecha
  a janela e o formulário. Com erro, a janela não aparece.
- Testes: 4 novos em `VendedorOnboardingFormulario.test.ts` (30 nas suítes do
  modal). O caminho "Pedido enviado" não tem teste automático (depende de
  anexar um arquivo); o de "Dados salvos" tem. Não visto no celular.

## 2026-12-13 — nome obrigatório para pedir a venda; a moderação vê nome, CPF, WhatsApp e cidade

- **Pedido da operadora.** Exigir o nome no "Quero vender"; mostrar na aba
  Vendedores da moderação o nome, o CPF, o WhatsApp e a cidade de quem pede;
  e um botão para conversar com a pessoa no WhatsApp.
- **Servidor (`vendedorAutorizacaoService.ts`):** `request` recusa o pedido de
  quem não tem nome ("Informe o seu nome…"); `tierStatus` devolve
  `nome_preenchido`; a lista da moderação devolve `cadastro` (nome atual, CPF
  inteiro, WhatsApp ativo mais recente, cidade e UF do endereço). A rota da
  lista já era só de `moderacao / gerenciar`. Quem já vende não é afetado: o
  nome só é exigido na hora de pedir.
- **App:** campo Nome no topo do formulário (grava em `/auth/profile/nome`);
  no card da moderação, o bloco com os quatro dados e o botão "Conversar no
  WhatsApp" (`wa.me`, com o 55 na frente de número sem código do país).
- **Para os textos legais:** a moderação passa a ver o CPF inteiro e o
  WhatsApp de quem pede para vender também nesta tela (na aba Identidades o
  CPF já aparecia inteiro). Conferir se a Política de Privacidade cobre.
- Testes: servidor, `vendedorAutorizacaoService.test.ts` 16 (2 novos) e as
  outras três suítes que enviam pedido, 39 ao todo; app, 42 nas suítes
  tocadas (3 do nome, 3 do card). Não visto no celular.
- A conta de teste da operadora foi apagada de novo, a pedido dela (mesmo
  e-mail; o convite continua).

## 2026-12-13 — "Quero vender na feirinha" vira um formulário só

- **Pedido da operadora:** campos centralizados, um botão para confirmar tudo,
  o CEP preenchendo o resto do endereço e a parte de entrega atualizada para
  o Melhor Envio.
- **`VendedorOnboarding.vue`:** a lista com um "Salvar" por requisito saiu. No
  lugar, uma coluna centralizada (CPF, endereço, WhatsApp, chave Pix, forma de
  entrega, cadastro fiscal, documentos, observação) e um botão no fim
  (`confirmarTudo`): confere tudo aqui, mostra o erro embaixo de cada campo,
  grava só o que falta, na ordem, pelos mesmos endpoints do perfil, e manda o
  pedido de aprovação. Para no primeiro erro do servidor. O que já está
  cumprido aparece com ✓ e sem campo.
- **CEP:** ao completar 8 dígitos consulta `/auth/profile/enderecos/preview` e
  mostra rua, bairro e cidade em campos só de leitura (o servidor guarda o CEP
  e o complemento; o resto vem do CEP). Sobra "Número e complemento".
- **Melhor Envio (D117):** terceira opção de entrega, "Vou despachar por
  transportadora (Melhor Envio)", só quando o servidor tem a integração. Conta
  já conectada: o despacho liga junto (`envio_correios`). Conta não conectada:
  aviso de que se conecta depois em Configurações; nada é gravado para o
  despacho. O texto antigo sobre Correios saiu.
- **`CadastroFiscalForm.vue`:** prop `sem-botao` e método `salvarAgora()`, para
  a tela que tem um botão só. Nas outras telas nada muda.
- **Mudança de regra na tela (escolha minha):** antes dava para enviar o pedido
  só com documento e cadastro fiscal; agora o botão exige também CPF, CEP,
  WhatsApp, chave Pix e uma forma de entrega. O servidor não mudou.
- Saiu o aviso "Confira seus dados de contato… Revisar meus dados" (os dados
  agora estão no próprio formulário); o nome continua só no perfil.
- Testes: `VendedorOnboardingFormulario.test.ts` (11), mais os de documento
  pedido e teste fechado ajustados; 41 passando nas suítes tocadas. Visto num
  navegador de 390 px com uma conta temporária convidada (apagada); não visto
  no celular.
- A pedido da operadora, uma conta de teste dela foi apagada de vez do banco
  de desenvolvimento, com os registros de acesso que impediam a remoção. O
  convite de teste fechado desse e-mail continua.

## 2026-12-13 — as telas de administração passam a ser lidas no celular

- **O que incomodava.** Medido num navegador com 390 px de largura: Moderação,
  Mensalidades e Termos já cabiam. Na Segurança, as tabelas têm de 8 a 15
  colunas (até 2100 px) vistas por uma janela de 340 px, com a coluna de
  ações fixa cobrindo um terço; as gavetas de histórico têm de 900 a 1100 px
  de largura; filtros e textos colavam na borda.
- **O que mudou, só em tela de até 700 px e só nessas quatro telas.**
  `frontend/src/utils/adminNoCelular.ts` põe a classe `admin-celular` no
  `<body>` enquanto a tela está aberta e copia o título de cada coluna para
  as células; `frontend/src/admin-celular.css` transforma cada linha de
  `n-data-table` num cartão ("título: valor"), mantém como faixa de filtros
  as colunas que trazem campo de filtro no cabeçalho, limita gavetas e
  janelas à largura da tela e deixa a paginação quebrar de linha. As tabelas
  simples rolam de lado dentro de si; a de "Trocas de dispositivo" quebra o
  texto. No computador nada muda (larguras das colunas conferidas iguais
  antes e depois, a 1280 px).
- **Como foi conferido.** Chromium sem janela, 390 px, com uma conta
  temporária de administração criada no banco de desenvolvimento e apagada
  no fim: todas as abas das quatro telas, três gavetas, o guia dos alertas e
  o histórico da Moderação. Nada transborda. Não foi visto num celular de
  verdade; está na lista de trechos novos das jornadas.
- **Fica sabendo.** No celular, a ordem dos campos do cartão é a ordem das
  colunas. A conta temporária deixou linhas nos registros da Segurança do
  ambiente de desenvolvimento (acessos e duas sessões revogadas por troca de
  aparelho, de quando o tamanho da tela do navegador de teste mudou).
- Testes: `adminNoCelular.test.ts` (5). Type-check do app: 111 erros, os
  mesmos de antes.

## 2026-12-12 — o plano vira três passos, decididos por lista de conferência
`sem código`

- **A pergunta dela:** o plano de não testar o sistema por fora antes do teste fechado era por segurança ou para não mexer na data? Resposta honesta: as duas coisas. Refeita a conta sem olhar para a data, faltavam três itens: um teste ativo no servidor de verdade, aviso de queda e de limite, e um plano de incidente escrito.
- **O ritmo, medido aqui no diário:** 23 dias de trabalho em outubro, 23 em novembro; 12 jornadas aprovadas de 43, nenhuma dos portões desde 24/11. O que define a data é quantas sessões vão para as jornadas.
- **Plano reescrito** (fica fora do repositório), para ler no celular, com cada item explicado para iniciante: o que é, por que existe e como saber que está pronto. Três passos: servidor no ar vazio (fevereiro de 2027), a primeira pessoa que vende (a partir de 11/04/2027, quando a lista fechar), o grupo (depois da primeira venda inteira da pessoa). A abertura de 25/03/2028 não muda.
- **O que entrou na lista de antes da primeira cliente:** a jornada de apagar a conta (A5), o servidor montado cedo, o teste ativo entre contas feito por ela, vigia, lista do que o sistema guarda, plano de incidente e duas etapas nas contas dela.
- **README:** a seção "Quando o sistema fica pronto" passou a mostrar os passos e o que é conferido antes de entrar gente de fora.
- **Lista pública de conferência:** `docs/ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md`, a versão genérica do plano, para quem for instalar a própria feirinha: as duas listas (antes da primeira pessoa, antes do primeiro grupo), o plano de incidente e a rotina de depois. Sem clientes, datas ou pendências daqui. Ligada no README, no índice de `docs/` e no guia de deploy.
- **Aviso de inscrições fechadas sem promessa de data:** a frase "As inscrições abrem para todo mundo ao fim do teste" virou "ainda estão sem data marcada", nos cinco lugares em que aparecia (pessoa e grupo, na tela e na resposta do servidor). O botão "Vender" continua aparecendo no teste: a porta fica visível e explica por que está fechada. Não visto no celular.
- **Duas chaves no servidor (D126):** `MOTOBOY` e `ZARC_E_CLIMA`. A ideia dela era uma branch de deploy sem os endpoints que o primeiro teste não usa; ficou um código só, com chave no arquivo de ambiente, como a federação já era. Desligadas (o padrão num servidor), as 8 rotas do motoboy e as 8 consultas do ZARC, do clima e da previsão **nem são registradas** e respondem 404; o app esconde o botão "Chamar motoboy", fecha as páginas `/corrida` e `/entregador` e tira a aba "Risco ZARC" da faixa e do arrasto. A lista de cidades do Mercado fica sempre ligada. O `compose.yaml` de desenvolvimento liga as duas.
- **Conferido no servidor de pé:** com as chaves desligadas, os dez endereços testados deram 404 e a busca de cidades continuou respondendo; com elas ligadas, voltaram a existir. Testes: 9 novos no servidor (um deles lê o `index.ts` e garante que nenhuma rota dessas áreas fica fora da chave) e 9 novos no app; as suítes vizinhas passam. **Não visto no celular.**
- **O mapa que levou a isso:** o servidor tem 510 rotas. Venda por grupo não ganhou chave: as rotas de grupo não se cortam limpo, e o convite do teste fechado já fecha essa porta.
- **Finanças no primeiro teste:** decisão dela. As jornadas E1 (registrar produção) e E2 (finanças pessoais) entraram no portão da primeira pessoa, que passou a ter 12 jornadas.
- **Um tropeço do script de subida, consertado:** ao recriar os contêineres, o `scripts/subir.sh` parava numa migração de 09/12 que já estava no banco da feirinha de exemplo, mas não no registro dela. Registrei a migração e o script voltou a ir até o fim.
- **A versão do servidor anotada no git, sem depender da memória:** `scripts/marcar-producao.sh`. O `ver` mostra o que está no ar, os commits novos e as migrações de banco que ainda faltam aplicar lá; o `marcar`, rodado depois de cada deploy conferido, cria a branch `producao` e uma etiqueta com a data. Não envia nada sem perguntar. Ensaiado numa cópia do repositório (primeiro deploy, atualização com 92 commits e 4 migrações, dois deploys no mesmo dia, volta atrás, pasta com mudança não commitada). O passo entrou no guia de deploy, seções 6 e 10. A etiqueta em si só nasce no primeiro deploy.
- **Guia das etiquetas:** `docs/ETIQUETAS_E_VERSAO_DO_SERVIDOR.md`, para ela ter ao lado nos primeiros deploys: o que é uma etiqueta (não faz parte do commit), os quatro nomes do projeto (`main`, `producao`, `producao-DATA`, `IMAGE_TAG`), a rotina do primeiro deploy e de cada atualização, voltar atrás, e como consertar os enganos comuns.
- **Discutido e não feito, anotado em "Depois do teste" do plano:** o GitHub rodar os testes e publicar as imagens a partir de uma etiqueta `candidata-DATA` (ela ainda não disse se quer), e um script de deploy com um comando só, rodado por ela e sem chave do servidor no GitHub, para depois de três deploys à mão.
- **Pix conferido pelo banco no primeiro teste (D127):** decisão dela, contra a minha sugestão de testar em paralelo. Entrou no plano como um bloco próprio da lista da primeira vendedora: primeiro uma conta dela mesma, com pedidos pagos de verdade no servidor vazio; depois a conta de quem vende. A estimativa da lista passou para 28 a 40 sessões. Nenhuma conta real foi aberta ainda.
- **Checklist na ordem de percorrer** (fora do repositório): o plano virado em 86 itens numerados, em dez fases, com um gráfico de texto no topo que abre em qualquer leitor de markdown no celular (barra geral, barra por fase, próximo item e ritmo mês a mês). Ela avisa o item que terminou; o agente marca a data e refaz o gráfico com um script.
- **Jornadas de quem compra, mais uma vez:** ela reparou que chegar, entrar, comprar e acompanhar o pedido (A1, A2, B1, B2) não estavam entre as doze do portão, por já estarem aprovadas desde 24/11. Pedido dela: percorrer de novo, inteiras. Os itens 12 e 13 do checklist deixaram de ser "só os trechos novos" e viraram a jornada completa; a numeração não mudou.
- **Congelamento adiado por ela:** o item 1 do checklist ganhou a marca `adiado`; continua aberto, mas o gráfico passa a apontar o item 2 como o próximo. Sugestão minha, ainda sem resposta: trocar o sim ou não por uma pergunta-filtro ("sem isso, a artesã fica travada numa das doze jornadas?") e deixar o congelamento rígido só no item 44.
- **Prestação de contas só para quem vende (D128):** ideia dela. A consulta às contas do grupo da plataforma, que era aberta a qualquer conta, passou a valer só para a vendedora aprovada e para quem é de um grupo autorizado a vender; entra no primeiro teste. Para quem só compra a entrada some do seletor e o servidor recusa. Rascunhos dos Termos (10.8) e da Política (3.8, 4.3) ajustados, não publicados. Pedido seguinte dela, no mesmo dia: comprovante só para quem é do grupo com acesso a finanças; em consulta a foto do lançamento não sai do servidor e a tela não mostra a linha do comprovante. Testes: 10 novos no servidor. **Testado por fora, a pedido dela:** com duas contas temporárias (uma vendedora aprovada, uma compradora) e sem login, 16 endereços de leitura de finanças, fotos e histórico, com e sem a lente do grupo; nenhuma resposta trouxe o endereço, o id da foto ou o id do vínculo do comprovante que já existe no grupo. As tentativas de anexar, tirar, editar e apagar ficaram nos testes automáticos, no banco de teste, para não arriscar o dado real. Contas temporárias apagadas. **Não visto no celular.**
- **Comprovante de gasto no cofre (D129):** pedido dela. A foto de um gasto deixou de ser foto comum com endereço público: sobe para o bucket privado e só sai por uma rota com login, para quem tem acesso às finanças daquele livro (ou é a dona do lançamento). Primeiro só o gasto; ela perguntou por que o ganho não ia junto, e passou a ir: toda foto de lançamento vai para o cofre, e a foto do ganho sai do carrossel do card e aparece no próprio lançamento. Uma rotina move os comprovantes antigos (copia, confere, só então apaga o público); os dois que existiam no computador de desenvolvimento (um gasto, um ganho) foram movidos. Testes: 17 novos no servidor. Testado por fora com contas temporárias: vendedora em consulta, compradora e sem login não abrem o arquivo. O envio pela tela **não foi visto no celular**.
- **O primeiro teste vira um grupo de duas (D130):** decisão dela. A artesã não vende como pessoa: entra num grupo com ela, tudo anunciado como "Do grupo", sem repasse, com o Pix caindo na conta da artesã. Ela cadastra os produtos; a artesã aprova, recebe o aviso e despacha. O checklist foi refeito (88 itens, 75 até a artesã entrar): as jornadas de grupo e a ALT-5 vieram para antes da entrada, as finanças do grupo (E3) entraram e as pessoais (E2) ficaram, a pedido dela, e o repasse ficou na etapa das agricultoras. O plano ganhou um quadro com a mudança; os blocos antigos apontam para o checklist. Sem código.
- **Congelamento confirmado por ela:** a lista do que fica ligado desde a artesã (15 itens, já com o grupo de duas) foi anotada no fim do checklist e ela fechou o item 1. Daqui até a artesã entrar, código novo é só conserto do que as jornadas revelarem dentro da lista; ideia nova vai para "Depois do teste" no plano.
- **A conversa com a artesã foi para a fase 6 do checklist:** ela está na temporada de praia; as jornadas não dependem dela.
- **Ela mesma gera as etiquetas do Melhor Envio para a artesã:** pela conta dela ligada ao grupo, adiantando o frete, com remetente e CEP de origem da artesã. Não precisa de código. Cobrar por esse serviço ficou anotado em "Depois do teste", no plano.
- **Aplicativo de produção do Melhor Envio adiado por ela:** já tem a conta de verdade, mas por enquanto usa só o sandbox. O item foi para a fase 3 do checklist, logo antes de ligar o Melhor Envio no servidor.
- **Checklist:** ela fechou o item das duas etapas nas contas. A conta dela no Efí já existe, mas a senha foi esquecida e a recuperação não funcionou hoje; tenta de novo.
- **ALT-5 decidida e feita (D131):** ela pediu que o agente decidisse. Numa venda de grupo, confirmar o Pix, marcar "comprovante não confere" e desfazer a baixa passaram a exigir `financeiro / gerenciar`; quem comprou continua sem confirmar o próprio pagamento; integrante pode comprar do próprio grupo. Quem cuida do financeiro passou a conseguir abrir o pedido. Testes: 1 novo e 1 ajustado; as 7 suítes que tocam na baixa passam (204 testes). **Não visto no celular.**
- **Ficou por confirmar:** o prazo de aviso à ANPD, com a advogada.

## 2026-12-11 — entregador identificado, confirmado por quem vende, e o aviso de entrega (D125)
`sem commit ainda`

- **O que ela viu:** uma entrega aceita por motoboy não aparecia no Histórico de entregas. O histórico estava certo: ele só lista pedido com a entrega registrada. A falha era outra: o motoboy não tinha como avisar que entregou. Daí veio a pergunta dela: "não é uma brecha qualquer deslogado aceitar corrida?". Era: o primeiro que digitasse um nome via o endereço de quem comprou.
- **Só pede a corrida quem tem conta com documento de identidade aprovado** pela moderação. O nome é o da conta; o WhatsApp vem preenchido e dá para corrigir. Quem comprou e quem vende o pedido não pedem a corrida dele.
- **Quem vende confirma ou recusa.** Pedir não mostra endereço nenhum. O card do pedido mostra quem pediu, com "Confirmar" e "Recusar". Só o confirmado vê endereços e contatos, em qualquer aparelho em que estiver na conta dele. Recusar reabre o mesmo link.
- **Link de cadastro de entregador** (`/entregador`): quem vende envia aos motoboys dela, pelo atalho do card, antes da primeira corrida. A página explica, leva a criar conta e recebe o documento.
- **Do e-mail direto para o cadastro:** quem cria a conta a partir de `/entregador` (ou de um link de corrida) volta para lá depois de confirmar o e-mail, entrar e aceitar os termos. O destino viaja no link do e-mail de verificação; o servidor só aceita esses dois caminhos do próprio site.
- **Nome na mesma tela:** a tela do entregador tem o campo do nome, com botão Salvar, junto do envio do documento. O texto de abertura da página saiu, a pedido dela.
- **Aviso de entrega:** o entregador confirmado toca em "Avisar que entreguei". Não dá a baixa; manda o aviso a quem vende, que registra a entrega. Depois da baixa o pedido aparece no Histórico de entregas com "levado pelo motoboy …".
- **Avisos no sino:** quem vende recebe "Entregador quer a corrida" e "Motoboy avisou que entregou"; o entregador recebe "Corrida confirmada", "Corrida não confirmada" e "Corrida cancelada".
- **O que a plataforma continua não fazendo, de propósito:** distribuir corridas, pagar, avaliar ou manter lista de entregadores. Quem escolhe e paga é quem vende.
- **Banco:** três colunas novas em `compra` (`frete_motoboy_avisou_em`, `frete_motoboy_usuario_id`, `frete_motoboy_pedido_em`), três migrações do dia, arquivo de criação das tabelas conferido, aplicadas nas duas feirinhas de desenvolvimento.
- **Textos:** Termos 7.3-B e Política de Privacidade reescritos no rascunho; falta publicar e falta a revisão jurídica.
- **Testes:** as suítes tocadas passam (40 no servidor, contando motoboy, e-mail de aviso, destino dos avisos e identidade; 47 no site). Conferido no servidor de pé: sem login não se pede corrida, e a rota antiga de aceitar não existe mais. **Não visto no celular.**
- **CPF do entregador:** a tela do entregador pede também o CPF, com Salvar; sem ele não se pede corrida. Só a moderação o vê, no cartão da identidade, para conferir com o documento.
- **"Dados enviados":** quando a pessoa completa nome, CPF e documento, abre um modal que confirma o envio, convida a ligar as notificações do aparelho e, ao fechar, leva à tela inicial.
- **Aprovação por e-mail:** o resultado da conferência do documento (aprovado ou recusado) passou a ir também por push e por e-mail, numa categoria de aviso própria, com descadastro. O toque abre a página do entregador.
- **Documento de identidade com confirmação:** ao escolher a foto ou o PDF do documento, a pessoa vê o arquivo e confirma antes de enviar, na mesma janela que o aplicativo usa para comprovantes ("Escolher outro" não envia nada). Vale na tela do entregador e no portão da lente de grupo.
- **Confirmação do e-mail:** depois de confirmar (com ou sem senha), a pessoa vai direto para a tela de entrar, com o aviso de que deu certo.
- **Convite de instalar o app no Firefox:** removido, a pedido dela. O Firefox não tem instalação por botão, e o convite só ensinava o caminho pelo menu e voltava a cada dez toques. No Chrome do celular e no iPhone nada mudou.
- **Senha das contas de exemplo:** o banco ainda guardava a senha sorteada na subida de 09/12 (com túnel), de antes da decisão de 10/12 de usar sempre a fixa. Regravada nas duas feirinhas.

## 2026-12-11 — o plano das duas datas é reescrito
`sem código`

- **Datas conferidas com calma:** teste fechado, só com convidadas, em 11/04/2027 (D100), e abertura ao público em 25/03/2028 (D98, confirmada hoje).
- **Plano reescrito** (fica fora do repositório): a lista das jornadas que precisam estar percorridas antes do teste fechado, separadas em dois portões (pessoa que vende; grupo com repasse), a rodada leve de segurança de março de 2027 e os marcos até 2028. São 20 jornadas abertas para abril; as outras ficam para depois, até a abertura.
- **Ficou por confirmar:** se código novo até abril é só correção, e se os cursos são condição para 2028.

## 2026-12-11 — o telefone sai do README

- **README:** o aviso que trazia um número de WhatsApp agora manda abrir uma issue no GitHub.
- **Histórico do git:** o número também aparecia em commits antigos (no README e em dois arquivos SQL do começo do projeto). O histórico das quatro branches foi reescrito com o `git filter-repo`, trocando o número por `[telefone removido]`. Todos os commits ganharam identificador novo. O push forçado para o GitHub e o GitLab fica por conta da dona do repositório; até ele ser feito, o histórico antigo continua nos dois sites. Quem já clonou precisa clonar de novo.

## 2026-12-10 — os dois scripts de subida ficam separados, com uma trava e um quadro; `primeira-vez.sh` vira `subir.sh`
`sem commit ainda`

- **`scripts/primeira-vez.sh` passou a se chamar `scripts/subir.sh`.** O nome
  antigo sugeria que só servia uma vez, e ele é o comando de subir sempre. Os
  guias, os modelos de ambiente e as mensagens dos scripts foram acertados; as
  entradas antigas deste diário guardam o nome da época.
- **A feirinha A passa a nascer com o mesmo seed da B**, a pedido dela: o
  `federacao-dev.sh subir` roda o `seed-marketplace.ts` na A quando ela não
  tem NENHUMA conta (função `semear_a_se_vazia`), tira a janela de horário,
  abre o perfil de quem vende e põe a Maria na moderação, como já fazia na B.
  Uma A com qualquer conta não é tocada; `FEIRINHA_SEM_EXEMPLOS=1` pula. O
  seed roda num contêiner descartável da API com `API/scripts` montada. O
  README foi acertado. **Não rodado:** a semeadura da A em si (o banco de dev
  tem 41 contas, então a trava não dispara); conferi a sintaxe, a trava e
  que o contêiner enxerga os scripts. A conferir numa instalação limpa: as
  duas feirinhas com o mesmo catálogo mostram, pela federação, cada anúncio
  duas vezes (o local e o "De outra feirinha").
- **A senha das contas de exemplo voltou a ser sempre `Senha123!`**, com ou
  sem túnel, por decisão dela (o `federacao-dev.sh subir` deixou de sortear
  uma senha quando abre túneis; isso desfaz essa parte da D118). O README
  mostra a senha em destaque. Consequência conhecida: com túnel aberto, quem
  tiver o endereço entra nas contas `*@example.com` das duas feirinhas.
- **Contas de exemplo listadas no `README.md`**, no passo 5: as oito contas
  do `seed-marketplace.ts` (três vendedoras, dois compradores, três
  entregadores), quem é cada uma, e a senha (a sorteada com túneis;
  `Senha123!` sem túneis). Conferido no seed e no script; não entrei com
  cada conta para olhar as telas.
- **`CONTRIBUTING.md` e `SECURITY.md` saíram da raiz para `docs/rascunhos/`**,
  a pedido dela, para o GitHub deixar de mostrá-los como abas do repositório
  até ela revisar. Saíram também da árvore dos dois READMEs; o link do
  `docs/DEPLOY_VPS.md` foi acertado. Para voltarem a aparecer, basta movê-los
  de volta para a raiz. Na revisão: o `CONTRIBUTING.md` ainda diz que o
  serviço é gratuito (D78), o que deixou de valer com a mensalidade (D93), e
  manda rodar pelo `docs/README.md`.
- **Seção "Quando o sistema fica pronto" no `README.md`**, depois dos avisos:
  43 jornadas, 12 aprovadas, 31 por fechar; a tabela dos dois cenários (fim
  de março de 2027 com quase todo o tempo nas jornadas; maio a julho de 2027
  no ritmo atual); e sistema pronto por volta de setembro de 2027, depois do
  "passar a limpo" e do scan. A conta das sessões é estimativa minha; setembro
  é a expectativa dela.
- **No `README.md`, "como desligar" saiu do passo 5 e foi para o passo 8**
  (agora "Desligar, e ligar das próximas vezes"), porque os passos 6 e 7
  precisam do sistema no ar e desligar troca os endereços. Mais quatro acertos
  de texto em "O que o sistema faz" e no passo 3.
- **Aviso de autoria no `README.md`**, em "Licença e usos": `Copyright (C)
  2025-2026 licuru`, com o nome de usuário do GitHub, por escolha dela. Os
  arquivos `LICENSE` só tinham o modelo da licença, sem autoria preenchida.
- **Revisão do `README.md` da raiz pensando em quem é iniciante:** sumário
  "Por onde começar" no topo; "caminho curto" em "Como rodar" (passos 1, 2 e
  4, entrando com a conta de exemplo da Feirinha do Vale, sem preencher o
  passo 3); "correios" saiu da lista de entregas (o despacho é por
  transportadora, D117); `docs/` deixou de ser "esta pasta" na árvore; o
  caminho do Dockerfile do app e o nome `tabelas_para_diagramas.sql`
  acertados; "contêiner" numa grafia só e erros de digitação corrigidos.
- **Passo 6 novo no `README.md` da raiz: cadastrar o endereço do túnel no
  Google e no Melhor Envio.** Diz qual endereço usar (o da feirinha A, não os
  da API), onde colar em cada painel ("Origens JavaScript autorizadas" no
  Google; "URL de redirecionamento" no Melhor Envio, mais a
  `MELHOR_ENVIO_REDIRECT_URI` e um `subir.sh` sem `parar` antes) e que o passo
  se refaz a cada endereço novo. O ZARC virou passo 7 e "Das próximas vezes",
  passo 8. A mensagem final do `federacao-dev.sh subir` passou a apontar para
  esse passo. **Não percorrido:** nenhum dos dois logins foi testado por túnel.
- **Três acréscimos pequenos no `README.md` da raiz:** no passo 3, a explicação
  do que é um arquivo de ambiente (guarda credenciais, que agem em nome de quem
  as gerou; por que não vêm no código; cada uma abre um serviço só; cuidados);
  a linha "Onde isto já foi testado" (scripts só rodados no Linux); e, no
  começo de "O que o sistema faz", um link que pula para as telas.
- **Seção "Como o sistema roda" no `README.md` da raiz**, antes de "Como o
  repositório é organizado", para quem nunca viu Docker: o que é contêiner,
  imagem, Dockerfile e build, os três contêineres da Feirinha e de onde vem a
  imagem de cada um, o que o `compose.yaml` orquestra e as redes entre eles.
- **O `README.md` da raiz deixou de misturar os dois scripts.** O passo 4
  ganhou um quadro com o papel de cada um (`subir.sh` liga; `federacao-dev.sh`
  para, mostra, busca e apaga) e a lista de comandos foi separada por script.
  "Teste você mesmo" mandava rodar `docker compose up` logo depois do clone, o
  que para com erro (faltam a senha e os arquivos de ambiente): agora pede os
  passos 1 e 2 antes. Corrigido também o que o texto dizia da senha das contas
  de exemplo e dos endereços dos túneis. Nenhum comando foi rodado num clone
  novo para conferir.
- **Passo 3 do `README.md` da raiz: tabelas das chaves de serviços de fora.**
  Uma tabela por arquivo de ambiente, na ordem das seções, com o tipo de
  serviço, o nome de cada variável, o endereço onde buscar a chave e o que ela
  faz no sistema. Os endereços foram copiados dos dois modelos de ambiente, não
  abertos de novo.
- **`scripts/carregar-zarc.sh`: o risco ZARC num comando.** Preenche
  `zarc_recomendacao` e `municipio` rodando o importador que já existia
  (`API/scripts/import-zarc.ts` e `import-municipios.ts`) num contêiner
  temporário da imagem da API, com a pasta de scripts montada; não precisa de
  Node.js no computador. Sem argumento carrega as safras do ano passado em
  diante mais as perenes; `listar` só consulta. Apresentado no passo 7 do
  `README.md` da raiz. Testado de verdade: `listar` (11 safras no portal) e o
  passo das cidades (0 inseridas, 5.573 na tabela). **Não testado: a carga de
  uma safra por este caminho**, para não apagar e regravar os quase 8 milhões
  de linhas que já estão no banco de desenvolvimento.
- **Decisão: `subir.sh` e `federacao-dev.sh` continuam separados.** O
  primeiro já é a porta de entrada única (prepara o computador e chama o
  segundo), e o segundo nunca recriou o banco da feirinha da casa.
- **Trava no `federacao-dev.sh subir`.** Num clone novo, quem rodasse o `subir`
  direto subia a API sobre um banco sem tabelas e via telas quebradas sem
  explicação. Agora ele confere o banco antes de tudo e, se está vazio, para e
  manda rodar o `subir.sh`. Testado contra o banco de desenvolvimento
  (passa) e contra um banco vazio simulado (para com a mensagem); o `subir`
  inteiro não foi rodado de novo.
- **Quadro no `docs/README.md` (passo 4).** O que cada script faz, quando usar
  e se apaga dados.

## 2026-12-09 — Pix conferido pelo banco, por conta ligada no arquivo de ambiente (D123, D124); a Feirinha do Vale volta com o banco que já tinha
`sem commit ainda`

- **Pix conferido pelo banco, como serviço de quem faz o deploy (D123).**
  Ideia da operadora: quem instala a feirinha liga, por variável de ambiente,
  a conta bancária de **um** grupo, e os pedidos desse grupo passam a ser
  confirmados pelo próprio banco. Construído no mesmo dia:
  - O pedido do grupo ligado nasce como cobrança no banco dele (QR próprio
    daquele pedido). O servidor pergunta ao banco a cada minuto, e na hora
    quando a pessoa toca em "Já paguei". Pago no valor certo, o pedido vira
    "pago" sozinho e os dois lados são avisados.
  - **A trava que tornou a volta possível:** o sistema lê as permissões que o
    banco deu à credencial e recusa a ligação se ela puder qualquer coisa além
    de criar e ler cobrança. Um servidor invadido não esvazia a conta do grupo.
  - Sem tela e sem webhook: ninguém liga pelo site e nada de fora consegue
    dizer "este pedido foi pago".
  - Banco fora do ar não para a venda (o pedido sai no Pix comum). Pedido
    cancelado tem a cobrança removida no banco. Pix que entra depois do
    cancelamento não ressuscita o pedido: avisa quem vende e quem comprou.
    Comprovante e baixa manual continuam valendo.
  - Banco de Mentira de volta para o dev, com a página "Pagar".
  - **Correção de algo que eu disse errado:** afirmei que o motor da API Pix
    "já existia no código". Não existia: tinha sido apagado em 01/11 com o fim
    da mensalidade (D78). Foi recuperado do histórico do git e enxugado.
  - 13 testes novos (`pixBanco.test.ts`), com checkout de verdade contra o
    banco de mentira. Guia para quem instala:
    `docs/COMO_LIGAR_O_PIX_PELO_BANCO.md`.
  - **Não testado com banco de verdade.** Falta também ver no celular, a
    frase nos Termos/Política e o modelo de combinado com o grupo.
- **Várias contas, de grupo ou de pessoa, todas pelo arquivo de ambiente
  (D124).** Pedido da operadora no mesmo dia: não limitar a um grupo e nunca
  guardar chave de API no banco de dados.
  - Cada conta virou um bloco numerado (`PIX_BANCO_1_*`, `PIX_BANCO_2_*`…),
    com um dono: um grupo ou uma pessoa que vende em nome próprio. Cada conta
    é conferida sozinha; uma recusada não desliga as outras.
  - Nenhuma tabela ou coluna nova: a conta de um pedido é achada por quem
    vendeu. A credencial continua só no arquivo de ambiente e na pasta de
    segredos, que os `compose` de produção agora montam.
  - Guia reescrito (`docs/COMO_LIGAR_O_PIX_PELO_BANCO.md`): por que arquivo de
    ambiente e não banco de dados, passo a passo com o Efí Bank (abrir conta,
    chave aleatória, aplicação só com `cob.write` e `cob.read`, certificado,
    levar ao servidor), o cuidado e o porquê de cada passo, LGPD e
    responsabilidade.
  - **Corrigi um erro meu do guia da manhã:** dizia que o id do grupo aparece
    no endereço da página. Não aparece (o endereço usa o apelido); o guia
    agora traz o comando que busca o id.
  - 4 testes novos (17 no arquivo). **O passo a passo do Efí veio da
    documentação pública, sem abrir conta**: nomes de menu, acesso de CPF à
    API e a tarifa de 1,19% precisam ser confirmados na primeira ligação.
  - **Conferência pedida pela operadora, feita em seguida:** confirmados em
    fonte oficial os menus da chave Pix, a tarifa de 1,19% e que o contrato
    da API Pix aceita pessoa física. Li o contrato do Efí e levei ao guia o
    que ele diz de responsabilidade e de prazos em incidente (24 h ao banco,
    48 h à ANPD). Continuam sem confirmação: a modalidade de conta para CPF,
    a tarifa para CPF e a chave aleatória na API (o guia tem a tabela).


- **O que estava quebrado.** O banco da Feirinha do Vale (a segunda feirinha do
  teste da federação) fica guardado entre um teste e outro, e nasce do arquivo
  de criação do dia em que foi criado: o dela era de 06/12. No dia 07 o sistema
  ganhou as colunas do seguro do despacho (D122). A API da B roda o código de
  hoje, pedia `compra.frete_seguro` a um banco que não tinha a coluna, e o
  `subir` parava no meio.
- **Agora o `scripts/federacao-dev.sh subir` atualiza o banco antigo.** Se já
  existe um banco da B, é ele que volta, e o script aplica nele as
  `migracao_*.sql` que ainda não recebeu, cada uma numa transação. O banco da B
  anota numa tabela só dele (`federacao_dev_migracao`) quais já recebeu, porque
  as migrações não podem rodar duas vezes. Banco novo nasce com todas anotadas;
  banco antigo, de antes da tabela, é resolvido pela data em que o volume foi
  criado. Depois de aplicar, a API da B é reiniciada.
- **Defeito antigo achado no caminho.** O aviso final do `subir --tuneis`
  trazia `scripts/federacao-dev.sh parar` entre crases, dentro de um texto em
  que o bash executa o que está entre crases. Resultado: toda vez que o `subir
  --tuneis` chegava ao fim, ele mesmo rodava o `parar`, fechando os túneis e
  tirando a B do ar. Tirei as crases.
- **"Buscando os catálogos" mostra só a resposta.** Antes despejava uma linha
  da moderação por foto.
- **Testado dos dois jeitos.** Com o banco antigo: a migração do seguro entrou
  e o erro sumiu. Depois `apagar` e `subir --tuneis` do zero: banco novo,
  semeado, 26 anúncios da B chegando na A e 34 da A chegando na B, as duas no
  ar ao fim.
- **Visto no teste, sem mexer:** a moderação de fotos (SightEngine, plano
  gratuito) bateu no limite diário durante a busca.

## 2026-12-08 — Federação percorrida e aprovada

- Ela percorreu as jornadas da federação com as duas feirinhas no ar e
  aprovou. Em `docs/JORNADAS_A_PERCORRER.md` ficaram `[x]` nove linhas:
  a chave "Outras feirinhas", o catálogo público, a aba Feirinhas, o
  cartão "De outra feirinha" (com carrossel, chegada e cor), esconder um
  anúncio de fora e as travas da D118.
- Continuam abertas, porque não são a federação em si: a tela deslogada
  sem a aba Usuários, as etiquetas que juntam acento e plural, e a
  publicação dos Termos 5.8 e 12.5 e da Política 4.5.
- Nenhum código mudou.

## 2026-12-08 — O guia para iniciantes perde a cedilha no nome

- `docs/ARQUITETURA_E_EXPLICAÇÕES.md` passou a se chamar
  `docs/ARQUITETURA_E_EXPLICACOES.md`. Com cedilha e til, o git mostrava
  o nome em códigos e o link podia falhar em alguns programas.
- O link no `README.md` da raiz e a menção neste diário (06/12, noite)
  apontam para o nome novo. Nenhum outro arquivo citava o antigo.
- O texto do guia não mudou. Não conferido: o link aberto no GitHub.

## 2026-12-08 — A Feirinha do Vale ganha anúncios que viajam

- A feirinha de teste só tinha entrega na região de Londrina e retirada,
  então quem navegava de outra cidade (nela ou, pela federação, na
  Feirinha Top) não via nada dela que pudesse receber. Motivo: desde a
  D117 o "Envio por transportadora" exige a conta do Melhor Envio
  conectada, e o seed desliga a chave de quem não tem conta.
- O `scripts/federacao-dev.sh subir` agora dá a cada vendedora e grupo de
  exemplo com anúncio enviável uma conta do Melhor Envio de mentira, só
  no banco da B, e liga a chave de despacho. Aplicado hoje na B que está
  no ar, sem refazer o `subir` (os túneis e a senha sorteada ficaram como
  estavam).
- Conferido pelo servidor: o catálogo da Feirinha do Vale sai com 16 de
  26 anúncios com transportadora (sementes e mudas da Ana, café e mel do
  José, farinha da Associação, milho da Rede de Sementes); a Feirinha Top
  buscou de novo e, com o endereço em Manaus, os 16 chegam marcados com
  envio por transportadora. Não conferido em tela nem no celular.
- Limite: a conta é de mentira. Na B, fechar um pedido com despacho não
  cota frete; para isso é preciso conectar uma conta de verdade (sandbox).
- O selo de entrega do cartão de outra feirinha ficou igual ao do cartão
  de casa: a mesma pílula verde encostada à direita e a mesma frase
  ("Envio por transportadora ou entrega", em vez de "Delivery · Envio por
  transportadora" em letra cinza). A frase agora sai de uma função só
  para os dois cartões. Sem nenhum método e com a cidade conhecida, o de
  fora também passa a dizer "Vendedor não atende sua cidade". Testes dos
  dois cartões passando; não conferido em tela.

## 2026-12-07 — Vitrine do grupo sem barra de baixo e sem "Membros"

- A barra de baixo Produtos | Membros saiu do Perfil do grupo (sob a
  lente) e da página pública do grupo. Com ela saiu a lista de membros
  das duas vitrines: ficam o cabeçalho e os anúncios. Os membros
  continuam em Configurações do grupo. O link `?aba=membros` deixou de
  ter efeito. Não conferido em tela.
- Decisão confirmada como definitiva: o servidor também deixou de mandar
  os membros na resposta da página pública do grupo
  (`GrupoService.membrosPublicos` removido). A página pública não expõe
  mais quem participa do grupo.

## 2026-12-07 — Carrinho: nome do produto e do vendedor em azul

- No modal do carrinho, o título de cada item e o nome do vendedor (ou
  do grupo) ficam no azul do botão "Compartilhar" do card de produto,
  porque os dois são clicáveis. Vendedor sem vitrine continua em branco,
  já que o nome não leva a lugar nenhum. Não conferido em tela.

## 2026-12-07 — Botão "cancelados ou reembolsados" em Minhas/Nossas vendas

- Terceiro botão abaixo de "pendentes" e "entregues", na largura dos
  dois, no mesmo estilo, com contagem e total do recorte. Lista as
  vendas canceladas e as reembolsadas. Antes só se chegava a elas
  apagando os dois botões. Não conferido em tela.

## 2026-12-07 — O aplicativo abre nas vendas para quem vende

- Abrir o aplicativo (ícone, endereço raiz, logo depois do login) cai em
  Minhas/Nossas vendas quando a pessoa, ou o grupo da lente, tem anúncio
  na prateleira ou venda esperando ação. Quem só compra abre na vitrine,
  como antes. A aba Feirinha e os links diretos não mudaram.
- **Como:** endereço de abertura `aba=inicio` (`INICIO`, em
  `router.ts`); o Mercado pergunta ao servidor
  (`GET /auth/vendedor/inicio`) e decide. Sem resposta, vitrine.
- **O que conta (escolhas minhas, a confirmar):** "anúncio sendo
  exibido" = o que aparece em Meus anúncios (não excluído, com estoque;
  no grupo, aprovado), sem olhar suspensão nem mensalidade; "venda
  pendente" = comprovante a conferir, pedido pago ainda não entregue ou
  devolução pedida. Reserva sem comprovante não conta.
- Conferido no banco de desenvolvimento: o grupo com a venda dos brincos
  responde sim; uma conta sem anúncio nem venda responde não. Não
  conferido em tela.

## 2026-12-07 — "Vender" abre em Minhas/Nossas vendas

- Tocar em "Vender" na barra de baixo abre sempre a sub-aba das vendas
  (antes: a última visitada, com Meus anúncios de padrão). Voltar de
  outra página e o Voltar do celular continuam devolvendo a sub-aba em
  que a pessoa estava. Os links diretos (anunciar, ver um anúncio)
  seguem abrindo a sub-aba deles. Não conferido em tela.

## 2026-12-07 — Etiqueta do Melhor Envio com nota fiscal: valor segurado

- **O que estava errado:** com nota fiscal anexada, o Melhor Envio
  recusava a etiqueta ("O valor segurado deve ser o mesmo da nota
  fiscal (se houver) e superior ou igual a R$ 1,00"). O seguro ia
  sempre zerado. Achado pela operadora testando no sandbox com uma chave
  de nota de teste.
- **Conserto (D122):** o despacho leva seguro no valor dos produtos (sem
  o frete), com mínimo de R$ 1,00, igual na cotação do checkout e na
  etiqueta. Quem emite nota: sempre. Quem vende só com CPF: chave
  "Despachar com seguro" nas Configurações (pessoa e grupo), ligada por
  padrão. O pedido grava se foi cotado com seguro e a etiqueta sai
  igual.
- **Achado ao construir:** no despacho, a nota é obrigatória para todo
  perfil fiscal menos o de quem vende só com CPF. Então a escolha só
  existe de fato para esse perfil; nos outros a chave aparece travada,
  com a explicação.
- **Aviso (ideia da operadora):** nota anexada a um pedido cotado sem
  seguro → o card da venda e a fila de entregas avisam que a etiqueta
  vai custar mais que o frete cobrado, explicam a regra do Melhor Envio
  e levam às Configurações, roladas até o Melhor Envio
  (`#melhor-envio`). Pedido anterior ao seguro recebe o texto próprio.
- **Banco:** `migracao_2026-12-07_despacho_seguro.sql` (três colunas,
  aditiva), aplicada no desenvolvimento; arquivo canônico conferido com
  `check-schema-sql.sh`.
- **Efeitos:** frete do despacho um pouco mais caro para quem compra de
  quem tem o seguro ligado; com seguro, o Mini Envios dos Correios some
  acima de cerca de R$ 112 em produtos.
- **Descoberta à parte:** `npx vue-tsc --noEmit` não confere nada neste
  projeto (o `tsconfig.json` só aponta para outros). O comando certo é
  `npx vue-tsc --noEmit -p tsconfig.app.json`, que hoje acusa 111 erros
  antigos; nenhum nos arquivos mexidos hoje.
- Não conferido no sandbox nem em tela.

## 2026-12-07 — Nota fiscal logo abaixo das etapas, no card da venda

- O bloco da nota fiscal subiu para logo abaixo da fileira de caixas
  das etapas. Antes ficava depois do Pix usado, dos comprovantes e do
  reembolso, longe da caixa "Nota fiscal" que o abre. Só mudou de
  lugar. Não conferido em tela: linha em
  `docs/JORNADAS_A_PERCORRER.md`.

## 2026-12-07 — "Para colher e separar": dois produtos com o mesmo nome

- **O que estava errado:** a lista somava por nome + unidade. Dois
  brincos diferentes, os dois com o título "Brinco", viravam "Brinco — 2
  unidade", e o toque abria só o primeiro. Quem separa pegaria dois do
  mesmo. O card do pedido sempre mostrou certo (1 de cada).
- **Conserto:** a soma passou a ser por anúncio + variante
  (`frontend/src/utils/listaColheita.ts`). Cada anúncio tem a sua linha
  e abre o seu card; o mesmo anúncio em vários pedidos continua somando.
  Mudança de comportamento: em "Todo o grupo", duas produtoras com
  anúncios de mesmo nome deixam de somar numa linha só.
- Testes da lista atualizados com o caso real. Não conferido em tela:
  linha em `docs/JORNADAS_A_PERCORRER.md`.

## 2026-12-07 — Itens clicáveis do card da venda em azul

- No card da venda, o nome de cada produto (que abre o anúncio) passou
  da cor da lente para o azul do botão "Compartilhar" do card de
  produto: azul é o que dá para tocar. A quantidade × preço voltou ao
  branco de sempre. As compras e as listas de entrega não mudaram.
  Não conferido em tela: linha "Itens do card da venda" em
  `docs/JORNADAS_A_PERCORRER.md`.

## 2026-12-07 — Guia público de deploy num servidor próprio

- **`docs/DEPLOY_VPS.md`:** o caminho de quem quiser instalar a própria
  feirinha num servidor: firewall (o Docker passa por cima do `ufw`),
  imagens, segredos novos, primeira conta, backup cifrado, atualização,
  o que nunca pode estar ligado, listas mantidas à mão, federação e as
  conferências. Sem nada da infraestrutura desta instância. O topo avisa
  que o caminho **ainda não foi percorrido**: o deploy não foi feito
  porque o sistema ainda não está pronto.
- **Dois buracos achados ao escrever:** (1) a imagem de produção não leva
  os scripts de permissão; o guia dá a primeira concessão em SQL,
  ensaiado no banco de desenvolvimento dentro de uma transação desfeita;
  (2) a imagem de produção das telas não aceitava nome da feirinha nem
  "Entrar com Google": `frontend/dockerfile_production/Dockerfile` ganhou
  os quatro argumentos opcionais. A imagem não foi construída nesta
  sessão.
- **`feirinhatop.com` saiu da lista de sites aceitos pela API**
  (`PROD_ORIGINS`, `API/src/index.ts`): antes, a API de qualquer
  instalação aceitava chamadas vindas desse endereço. Agora valem só
  `FRONTEND_BASE_URL` e `CORS_EXTRA_ORIGINS` de cada servidor. Para esta
  instância, no dia do deploy: `www.` e homologação entram por
  `CORS_EXTRA_ORIGINS`.
- **Nenhum domínio escrito no código:** os outros pontos que citavam
  `feirinhatop.com` passaram a usar o endereço da própria instalação.
  Nas telas (endereço público do perfil e do grupo), o que o navegador
  mostra; a dica do perfil também dizia `/<slug>` e o caminho de verdade
  é `/u/<slug>`. Na API, a partir de `FRONTEND_BASE_URL`: remetente
  padrão de e-mail (agora o nome da feirinha + a conta de `SMTP_USER`),
  contato padrão dos avisos push, identificação na consulta de CNPJ e o
  `connect-src` das respostas da API. Esta instância já define
  `SMTP_FROM` e `VAPID_SUBJECT`, então nada muda para ela. Não conferido
  em tela.
- Antes disso, na mesma conversa: a criptografia que o código usa
  (Argon2id, HMAC-SHA256, AES-256) resiste a computador quântico; o que
  não resiste (certificado, WireGuard sem `PresharedKey`) é do deploy.

## 2026-12-07 — Cartão "De outra feirinha" em roxo-berinjela (D121)

- **O que mudou:** o cartão de fora ganhou cor própria: fundo `#241f2e`,
  faixa do topo `#3a2f4d` e filete lilás `#9d86c9` na borda esquerda. A
  faixa escrita continua; a cor só ajuda a perceber antes de ler.
- **Só o estilo** de `CartaoFederado.vue`; os testes do cartão passam.
  Não conferido em tela: linha "Cor do cartão de fora" em
  `docs/JORNADAS_A_PERCORRER.md`.

## 2026-12-07 — Feed leve no celular: fotos tardias, miniaturas, cartões fora da tela (D120)

- **Fotos tardias:** o cartão de casa pede cada foto só quando chega
  perto da tela (o cartão de fora já fazia).
- **Miniaturas:** cada foto pública ganha uma versão de até 640 px ao
  lado dela no acervo (sufixo `_p`); o cartão usa a miniatura e cai na
  foto inteira se ela não existir. A página do anúncio segue com a foto
  inteira. Foto nova ganha a miniatura no envio; cópia de foto de outra
  feirinha também. Apagar a foto apaga a miniatura.
- **Fotos antigas:** `API/scripts/gerar-miniaturas.ts` (no contêiner, o
  comando com `node -e` do cabeçalho dele). No acervo de desenvolvimento
  havia 646 fotos sem miniatura; foram geradas nesta sessão.
- **Cartões fora da tela:** nas duas grades do feed o navegador deixa de
  desenhar os cartões que não estão à vista, depois de a lista carregar e
  a volta ao cartão terminar; só em navegador que segura a rolagem (o
  Safari fica como antes).
- **Testes:** `miniatura.test.ts` na API (7) e no app (4); suíte inteira
  do app passando (602). Não conferido em tela: linha "Feed leve" em
  `docs/JORNADAS_A_PERCORRER.md`.

## 2026-12-07 — "Ver mais" no lugar de "Anterior / Próxima" (D119)

- **O que mudou:** no Mercado logado e na vitrine deslogada, o fim da
  lista tem o botão "Ver mais" e a conta "24 de N anúncios". Tocar junta
  os próximos 24 embaixo, sem a tela subir; no último lote o botão some.
- **Voltar no mesmo lugar:** a tela lembra quantos lotes estavam abertos
  e os recarrega na volta de um anúncio (vitrine) ou de outra aba/rota
  (Mercado), antes de rolar até o cartão ou a altura lembrada.
- **O que não mudou:** a API. Buscar, filtrar, ordenar, trocar etiqueta
  ou cidade recomeça do primeiro lote.
- **Testes:** a suíte da vitrine foi reescrita para o botão (6 casos);
  as do Mercado seguem passando. Não foi conferido em tela nesta sessão:
  as linhas "Ver mais" estão em `docs/JORNADAS_A_PERCORRER.md`.

## 2026-12-07 — Varredura de segurança da federação e as travas novas (D118)

- **A varredura:** leitura de todo o código da federação (busca segura,
  entrada do catálogo, lista de confiança, feed, cartão "De outra
  feirinha", catálogo publicado) e testes ao vivo nas duas feirinhas de
  dev. A pergunta: o que consegue uma feirinha da lista de confiança que
  virou inimiga, ou foi invadida?
- **O que mudou no servidor** (decisões na D118 do `docs/DECISION_LOG.md`):
  - foto de fora passa pela mesma moderação de imagens das fotos de casa
    antes de entrar no acervo; a recusada fica lembrada e não é conferida
    de novo;
  - anúncios de fora que saíram do catálogo passam a ter teto de
    guardados (o teto da feirinha); antes ficavam todos por 30 dias;
  - cota de novidades: por feirinha, a cada 24 h, só 10% do teto (mínimo
    5) entra no topo como recém-criado; o resto entra com 7 dias;
  - o Mercado lembra a lista dos de fora por 60 segundos em vez de reler
    do banco a cada visita; a moderação e a busca limpam na hora;
  - a conferência de endereço IPv6 passou a aceitar só a faixa pública;
  - o modo `FEDERACAO_DEV_INSEGURO` passou a ser ignorado também com
    `NODE_ENV=staging`.
- **Script das duas feirinhas:** com `--tuneis`, as contas de exemplo
  ganham senha sorteada a cada `subir` (o script mostra qual) e as
  sessões delas são encerradas; sem túnel, volta a senha fixa do seed.
- **Testes:** 6 casos novos; as quatro suítes da federação passam (43
  testes). A suíte da busca passou a fingir o serviço de moderação de
  imagens, que é externo.
- **Guia novo:** cuidados de segurança para o deploy no VPS (listas
  mantidas à mão, o que nunca ligar no servidor, conferência depois de
  cada deploy). Fica fora do repositório público, com os outros
  documentos da instalação da operadora.
- **Falta, com a operadora:** rodar `scripts/federacao-dev.sh parar` (ou
  `subir --tuneis` de novo, para a senha sorteada valer); conferir no
  celular a linha "Travas da federação" de `docs/JORNADAS_A_PERCORRER.md`;
  confirmar os números da D118.

## 2026-12-05 — O repositório abre e o código volta a ser software livre (D115)

- **A decisão:** a operadora abre o repositório, por causa de uma parceria
  que quer aprender a programar com o sistema. Desfaz a D108.
- **Conferência do histórico antes de abrir:** os 489 commits foram
  varridos atrás de segredo e dado pessoal. Nenhuma chave real de
  serviço; `privado/` nunca entrou no git. O primeiro commit tem um
  arquivo de carga com uma senha antiga, o e-mail e o WhatsApp da
  operadora. Uma cópia do histórico com só esses valores trocados chegou
  a ser preparada e conferida; a operadora preferiu abrir como está.
  Nada foi reescrito nem enviado.
- **Cópia do histórico original:** guardada em
  `privado/arquivo_historico/` (fora do git).
- **Textos:** README, guia de contribuição, Termo de Participação,
  Termos 2.1 e 11.1 e a licença do `package.json` voltaram a dizer
  software livre, AGPL-3.0. Os Termos continuam sem publicar.
- **Federação, parte 1 (D116), depois de fechar o desenho na conversa:**
  - A aba **Usuários** saiu da parte deslogada (tela de entrada e barra
    das páginas públicas), junto com o endereço que listava os perfis.
  - **Catálogo público** (`GET /federacao/catalogo`): os anúncios que a
    vitrine deslogada mostra, com quem vende, cidades atendidas, fotos e
    etiquetas. Sem estoque, destaque, avaliação, contato nem id de
    pessoa. Desligado por padrão (`FEDERACAO=true` liga).
  - **Chave "Outras feirinhas"** nas Configurações da pessoa e do grupo
    (coluna `anuncios_viajam`, migração de 05/12).
  - **Etiquetas:** "doce" e "doces", "hortaliça" e "hortalicas" passam a
    ser um botão só no filtro do Mercado e nas sugestões.
  - **Conferido:** tipos da API e do app, 573 testes do app, as suítes de
    etiquetas, catálogo, usuárias e marketplace da API, e o arquivo SQL
    canônico igual ao banco. Não foi visto no celular.
- **Federação, parte 2 (D116): a lista de confiança e a busca.**
  - Saiu `GET /usuarios`, a outra lista pública de pessoas.
  - Aba **Feirinhas** na moderação: adicionar uma feirinha pelo endereço
    do site, teto de anúncios, "Buscar agora", cortar (com motivo),
    religar, tirar da lista. Cada linha diz em palavras o estado: quantos
    anúncios no ar, quando foi buscada, o erro da última tentativa.
  - O servidor busca o catálogo de cada feirinha a cada 30 minutos,
    confere, copia os anúncios e as fotos. Endereço de rede interna,
    http, redirecionamento, resposta grande ou fora do formato são
    recusados e o motivo fica na linha.
  - **Conferido:** 21 testes novos na API (endereços, catálogo recebido,
    busca de ponta a ponta contra uma "outra feirinha" de mentira), 6 na
    tela; 579 testes do app; SQL canônico igual ao banco; endereços novos
    e removidos respondendo certo na API da dev. Não foi visto no celular.
  - **Ainda não aparece para quem compra:** os anúncios buscados ficam
    guardados; os cartões no Mercado são o próximo passo.
- **Federação, parte 3 (D116): os cartões no Mercado.**
  - Os anúncios das outras feirinhas aparecem na mesma lista do Mercado
    e da vitrine deslogada, na mesma ordem (data ou preço) e com os
    mesmos filtros (busca, preço, etiqueta, cidade) dos de casa.
  - O cartão de fora diz de qual feirinha é e leva para lá: sem
    carrinho, sem estoque, sem avaliação. Nome de quem vende é link só
    quando a vitrine de lá é pública.
  - Quem modera esconde um anúncio de fora pelo cartão (com motivo) e
    mostra de novo na aba Feirinhas.
  - Termos 5.8 e 12.5 e Política 4.5, redigidos e não publicados.
  - **Conferido:** 9 testes do feed na API e 249 nas suítes que tocam a
    busca do Mercado; 585 testes do app. Não foi visto no celular: precisa
    de `FEDERACAO=true` e de uma segunda feirinha no ar.
- **Despacho só pelo Melhor Envio (D117).** A operadora decidiu tirar o
  caminho dos Correios. Vender continua sem exigir Melhor Envio; o que
  muda é o despacho.
  - O carrinho só oferece despacho de quem tem a conta do Melhor Envio
    conectada, com o preço cotado lá. Sem conta, ou com o Melhor Envio
    fora do ar, a opção some e o resto do checkout segue.
  - Nas Configurações da pessoa e do grupo, a conta do Melhor Envio vem
    primeiro e a chave "Despacho por transportadora" só liga com ela
    conectada. Desconectar desliga a chave.
  - Na fila de Entregas, o despacho só fecha com a etiqueta gerada.
    Pedido antigo, cotado pela estimativa, ainda aceita rastreio, valor e
    recibo digitados.
  - Saíram a tabela de estimativa, a cotação pelo contrato dos Correios,
    o script de calibração e quatro variáveis de ambiente.
  - Rótulos: "Despacho" e "Envio por transportadora" no lugar de
    "Correios". Termos 7.1 a 7.3-A e 12.1 e Política 4.2 reescritos, sem
    publicar.
  - **Conferido:** as 116 suítes de serviço da API (1604 testes) depois
    da mudança no servidor e, depois dos últimos ajustes, as 9 suítes de
    frete e vizinhas (215); 587 testes do app. O Melhor Envio de verdade
    não foi chamado: a API deles é simulada nos testes. Não foi visto no
    celular.
- **Limpeza dos registros de segurança, corrigida (achado ao olhar o log
  da API):** tentativas de login antigas nunca eram apagadas. O histórico
  de sessão cita a tentativa que deu início a ela, o banco proíbe apagar
  tentativa citada, e a limpeza mandava apagar todas num comando só:
  bastava uma citada para nenhuma sair. O histórico de sessão, por sua
  vez, não tinha limpeza nenhuma. Agora, no prazo de 2 anos da Política
  (item 5.2, mantido pela operadora): primeiro sai o histórico de sessão
  vencido, de sessão já encerrada e sem atividade ainda no prazo; depois
  as tentativas de login e os códigos de 2FA vencidos que ninguém mais
  cita. A ligação sessão → tentativa continua existindo. Quinze testes.
  - **Na dev:** o `API/.env.docker` está com 90 dias em vez de 2 anos, e
    a API, ao reiniciar com o código novo, rodou a limpeza com esse
    prazo: saíram 603 registros com mais de 90 dias (tentativas de login
    e histórico de sessão de agosto e setembro). É o que a configuração
    pedia e não volta. Fica com a operadora tirar a linha
    `SECURITY_LOG_RETENTION_DAYS=90` (o padrão do código é 730) e conferir
    o valor na produção.
- **Falta, com a operadora:** enviar estes textos (o README que está no
  GitHub ainda diz que não há licença para terceiros); trocar a senha
  antiga; publicar os Termos; pôr `FEDERACAO=true` no `API/.env.docker` e
  recriar o container da API para ver a chave e o catálogo.

**Duas feirinhas na mesma máquina, num comando.** `scripts/federacao-dev.sh subir` soma o `compose.federacao.yaml` ao compose de sempre: liga a federação na feirinha de casa (sem mexer no `.env.docker`), sobe a "Feirinha B" (`database-b`, `api-b`, `frontend-b`, banco próprio criado do SQL canônico, imagens reaproveitadas), semeia contas e anúncios, cadastra uma na lista de confiança da outra e busca os catálogos. Rodado de ponta a ponta do zero: a A recebeu os 16 anúncios da B e a B os 21 da A (16 com foto copiada), com os links de anúncio e de perfil apontando para a origem. A B fica em `127.0.0.1` e a A em `localhost` para as sessões não se atropelarem. `parar` devolve tudo ao normal. A semeadura ganhou `--so-vitrine` (para depois dos anúncios), porque a fase de grupos do `seed-marketplace.ts` quebra na regra de 29/11 da produção sem foto; esse defeito da semeadura completa continua aberto. Não visto no navegador nem no celular.

**Túneis e nome de cada feirinha.** `subir --tuneis` abre quatro túneis rápidos do Cloudflare, configura as duas para os endereços sorteados (camada `compose.federacao.tuneis.yaml`) e desliga a exceção insegura: a busca entre elas passa pelo caminho de produção. `--nome-a`/`--nome-b` dão nome a cada uma. Para isso o app ganhou `VITE_NOME_DA_FEIRINHA` (`utils/nomeDaFeirinha.ts`): aba do navegador e marca do topo (Login, navegação deslogada e Mercado); os demais textos seguem "Feirinha Top". A linha que o script põe na lista de confiança é atualizada, não duplicada, quando o endereço muda. Rodado com túneis e nomes de teste: 16 e 21 anúncios trocados pelos túneis, nomes certos nos dois lados.

**O nome da instalação em todos os textos.** A pedido, o nome deixou de estar escrito à mão: os 21 textos das telas que diziam "Feirinha Top" usam `NOME_DA_FEIRINHA` (`VITE_NOME_DA_FEIRINHA`); o título do `index.html` e o manifesto do aplicativo instalado são trocados por um plugin no `vite.config.ts`; e na API a variável nova `NOME_DA_FEIRINHA` (`utils/nomeDaFeirinha.ts`) entra nos e-mails, na prévia de link, no 2FA, nas mensagens de mensalidade e de teste fechado e como reserva do `FEDERACAO_NOME`. Sem as variáveis, tudo continua "Feirinha Top". Ficaram de fora, de propósito: Termos e Política, logotipo e ícones, e o remetente padrão do e-mail. Modelo de ambiente com 87 variáveis. Conferido com as duas feirinhas no ar e nomes de teste (título, manifesto, prévia, mensagem do servidor); 587 testes do app e 10 suítes da API (97) passam. Não visto no navegador.

**O seed completo voltou a rodar.** O `seed-marketplace.ts` parava na fase de grupos porque foi escrito antes de três regras: produção sem foto não se vincula a anúncio (29/11), comprar exige CPF (22/11) e despacho só pelo Melhor Envio (D117). Consertos, todos dentro do script: atividade sem foto ganha uma foto de enfeite; as duas compradoras ganham CPF; e um "despacho de mentira" que só vale dentro do processo do seed (toda conta conta como conectada, cotação fixa, e os pedidos de despacho são gravados como os de antes da D117, que aceitam postagem de balcão). No fim o seed desliga a chave de despacho de quem não tem conta de verdade. Rodado na Feirinha do Vale em banco novo, com `--reset` e uma segunda vez seguida (idempotente): 73 pedidos, 27 de despacho. O `federacao-dev.sh` passou a usar o seed completo e apaga os horários de pedido da segunda feirinha, senão fora da janela ela publicava só 5 anúncios; agora publica 26. A opção `--so-vitrine` ficou no seed, sem uso pelo script.

**As fotos do seed viajam no catálogo.** As fotos de enfeite eram imagens embutidas no endereço (`data:`), e o catálogo só leva foto com endereço `https`. O seed ganhou `--fotos-no-acervo`: as fotos dos anúncios viram JPEG no bucket público, pasta `seed-enfeite/`, com nome fixo (sobrescreve, não acumula). O `federacao-dev.sh` usa a opção. Conferido: 23 dos 26 anúncios da Feirinha do Vale saem no catálogo com foto e chegam com foto à vitrine da feirinha de casa, copiados para `federacao/`.

**2026-12-06, madrugada: o cartão de fora ganha o carrossel e a produção (D116, parte 4).** O catálogo leva até 3 produções vinculadas por anúncio (identificador + foto de capa); quem recebe copia a foto e monta o link `<site>/atividades/<id>`. O `CartaoFederado` vira carrossel quando há mais de uma foto ou alguma produção; o slide "Clique para ver a produção" abre a página dela na feirinha de origem. Conferido com as duas no ar: 11 dos 26 anúncios da Feirinha do Vale chegam com o slide, e a página da produção responde deslogada nas duas. Termos 5.8 e Política 4.5 redigidos, sem publicar. Testes: 37 nas 4 suítes da federação, 588 no app. Não visto no navegador nem no celular.

**2026-12-06, noite: o README vira a porta de entrada e nasce o guia para iniciantes.** O `README.md` da raiz ganhou as 24 telas do sistema (copiadas para `docs/telas/`, uma por linha, com legenda) e a seção "Como rodar na sua máquina": instalação do git, do Docker e do cloudflared em Linux, Mac e Windows, o caminho do clone até o `scripts/primeira-vez.sh`, o que são os endereços dos túneis e como religar depois com `scripts/federacao-dev.sh subir --tuneis`. Novo `docs/ARQUITETURA_E_EXPLICACOES.md`, para quem nunca programou: as três partes do sistema, Docker (imagem, contêiner, redes do `compose.yaml`), JavaScript/Node.js/TypeScript, Vue/Naive UI/Vite, as camadas da API, validação e sanitização, os três arquivos do banco, variáveis de ambiente e a lista dos scripts. Para o registro no INPI, o arquivo do commit `412803b` e os hashes ficaram em `privado/inpi/`. Não conferido: os comandos de instalação no Mac e no Windows, e a aparência do README no GitHub.

**Os outros seeds também voltaram a rodar.** Rodados na Feirinha do Vale, em ordem: `seed-acessos-teste` (o CPF de teste dele colidia com o que dei à compradora do `seed-marketplace`; troquei o da compradora), `seed-migracao-grupo` (produção sem foto), `seed-security-data` (lia os Termos de `banco_de_dados/*.md`, que não existem mais; agora lê de `frontend/src/legal` e, onde a pasta não existe, publica um texto de teste), `seed-historico-alertas` (só dependia do anterior) e `seed-fiscal-smoke` (já passava). Com `--fotos-no-acervo` o seed manda ao bucket também as fotos das produções (uns 150 arquivos de nome fixo); o documento de identidade de mentira nunca vai. O `federacao-dev.sh` reinicia a API da segunda feirinha depois de semear: sem isso, um catálogo pedido no meio do seed ficava guardado pela metade por 5 minutos.

**Voltar para o feed de quem chega de outra feirinha, e páginas na vitrine deslogada (D116, parte 5).** Os links do cartão de fora levam `?de=feirinha`; a página de destino mostra "← Voltar · <nome>" no topo esquerdo e o Voltar do navegador leva ao feed dela. A vitrine deslogada, que só mostrava os 24 primeiros anúncios, ganhou o paginador do Mercado. Também: sem `--tuneis`, o app da feirinha de casa passa a falar com a API local (o `frontend/.env.docker` apontava para um túnel manual que não estava mais no ar, e o app abria vazio). Visto no Chrome, pelos túneis: botão no topo esquerdo, Voltar do histórico e clique levando ao feed, paginador "1 / 2" e o cartão de fora com carrossel na página 2. Testes: 595 no app; suítes da federação na API. Não visto no celular.

**O seed espalha as datas dos anúncios.** Criados no mesmo minuto, os anúncios de exemplo tomavam a primeira página inteira da vitrine por data, na própria feirinha e nas outras. Agora cada um ganha uma data entre 45 e 150 dias atrás (`espalharDatasDosAnuncios`), pela ordem dos identificadores; só é tocado quem ainda tem data recente, então rodar de novo não empurra nada. Conferido na Feirinha do Vale (27 anúncios em 27 dias diferentes, de 08/07 a 22/10, iguais depois de rodar duas vezes) e na vitrine da feirinha de casa, onde os de casa e os de fora passaram a aparecer intercalados nas duas páginas. Como a data de um anúncio de fora é congelada na primeira vez em que ele é visto, acertei à mão, no banco de dev, as 26 linhas que já estavam gravadas.

**Do clone ao sistema no ar, num script.** `scripts/primeira-vez.sh` confere Docker e `cloudflared`, a senha do banco e os arquivos de ambiente (copia do modelo o que faltar), põe a senha no `DATABASE_URL`, sobe o banco e, numa instalação nova, sorteia os segredos em branco e cria as tabelas; depois chama o `federacao-dev.sh subir --tuneis`. Num banco que já tem tabelas não toca em segredo nenhum. Os dois modelos de ambiente foram reescritos: cada variável com o que faz, de onde vem o valor e o endereço do site onde ele é gerado (os 26 endereços responderam), uma linha em branco depois de cada uma, e um roteiro do que preencher primeiro; o do app ganhou `VITE_TURNSTILE_SITE_KEY` e `VITE_COOKIE_AUTH`, que o código lia e o modelo não listava, e o `VITE_API_URL` de exemplo passou a ser `http://localhost:3000`. O guia (`docs/README.md`) ganhou os comandos em sequência, comentados, com a instalação do Docker. Testado: instalação nova numa pasta de mentira com um Docker simulado (senha com símbolos, segredos, segunda execução sem mudar nada, falta da senha) e o caminho de quem já tem tudo, na máquina de casa. Um clone novo de verdade, do zero, não foi rodado.

**Mac.** Revisão dos scripts para o macOS: o `federacao-dev.sh` usava `setsid` (não existe lá; os túneis não abririam), `xargs -r` e uma substituição com aspas que o bash 3.2 lê diferente; os três trocados. O `API/Dockerfile` pedia só o motor do Prisma de Intel; agora pede também o de ARM (`linux-musl-arm64-openssl-3.0.x`), nos dois estágios, para a imagem construída num Mac com processador Apple. Conferido num contêiner descartável, em máquina Intel: a construção baixa os dois motores e a geração do cliente a cada subida, como usuário comum, continua funcionando. Nada foi testado num Mac; a imagem daqui não foi reconstruída (3 GB livres em disco).

## 2026-12-04 — Comprovante do gasto igual ao dos cards de compra e venda

- **O que mudou:** na prestação de contas (Finanças), o comprovante de um
  gasto era uma miniatura de 34 px com a palavra "comprovante". Agora usa
  o mesmo visor dos cards de Minhas compras / Vendas feitas: linha
  "Comprovante N" com a data do envio, a imagem inteira centrada e toque
  para ampliar em tela cheia (fecha no botão voltar do celular).
- **Como:** o visor (`ComprovantesPix`) ganhou o modo `publico` — a foto
  do gasto é foto comum do app, não passa pelo proxy autenticado dos
  comprovantes de Pix. O servidor passou a mandar a data em que cada foto
  foi anexada ao gasto.
- **Comprovante fora do carrossel:** a foto anexada a um gasto deixou de
  entrar sozinha no carrossel de fotos do card de Finanças (atividade,
  produto ou anúncio). Ela aparece só no próprio lançamento. Foto de
  venda/ganho e as fotos do card continuam no carrossel.
- **Não mudou:** o aviso "⚠ sem comprovante", o resumo de gastos sem
  comprovante e o botão "+ comprovante".
- **Falta:** conferir no celular. Foto anexada agora mostra a data só
  depois de recarregar a tela.

## 2026-12-03 — "Clique para ver a produção" não abria

- **Causa:** uma produção excluída (na lixeira) continuava vinculada ao
  anúncio. O card mostrava o slide, mas a página da produção recusava
  quem não é a dona (403). Na base de desenvolvimento era um caso só: o
  anúncio "Farinha de teste".
- **Correção:** o servidor deixa de mandar produção excluída para o card
  (`produtoVendaService.ts`). O vínculo fica guardado: se a produção for
  recuperada, o slide volta sozinho.
- **Teste novo** em `producaoDoAnuncio.test.ts`. Ainda não conferido no
  celular.

## 2026-11-30 — Sai a Uber, entra o motoboy pelo WhatsApp e o Delivery por km (D114)

- **Uber Direct desfeito.** Código, telas, testes, tabela e textos legais
  saíram. A tabela estava vazia e nenhum pedido tinha corrida. A entrada
  de 29/11 abaixo fica como história.
- **Valor por km no Delivery.** Em Configurações, abaixo da Taxa do
  Delivery, um campo "Valor por km" com Salvar (pessoa e grupo). No
  checkout o site mede o caminho até o endereço de quem compra e cobra
  taxa + km. Se o mapa não responder, cobra só a taxa.
- **Mapa:** LocationIQ, grátis, com a chave que o servidor já tinha.
  Testado de verdade com dois endereços públicos de São Paulo (3,01 km).
  Com `GOOGLE_MAPS_API_KEY` usa o Google no lugar; esse caminho não foi
  testado.
- **"Chamar motoboy" no card do pedido de Delivery.** Mostra o valor
  oferecido, monta a mensagem (bairros, distância, valor e link) e abre o
  WhatsApp para a pessoa escolher o grupo. O site não envia nada sozinho.
- **Página da corrida, sem login.** O motoboy vê bairros e valor, informa
  nome e WhatsApp e aceita. O primeiro leva e só ele vê endereços e
  contatos. O card mostra quem aceitou; "Trocar de motoboy" mata o link.
- **Quem comprou** vê "Entrega por motoboy" com o nome.
- **Textos:** Política 3.6, 4.2 e 4.3 e Termos 7.1, 7.2 e 7.3-B, na versão
  de 29/11, ainda não publicada.
- **Testes:** 16 novos no servidor e 8 nas telas, passando; frete, Melhor
  Envio e mercado (153) continuam passando. Nada conferido no celular
  ainda: cinco linhas novas em JORNADAS.

## 2026-11-29 — Uber Direct: entregador chamado pelo pedido (D113)

- **Conta do Uber Direct em Configurações.** Com o Delivery ligado, a
  pessoa (ou quem gerencia o grupo) cola três valores do painel da Uber e
  toca em Salvar. O site confere na Uber antes de gravar e guarda tudo
  cifrado. A Uber não tem botão de "autorizar" como o Melhor Envio.
- **"Chamar entregador da Uber" no card do pedido de Delivery.** Primeiro
  mostra quanto a Uber cobra e quanto isso passa da taxa que o comprador
  pagou; só chama depois da confirmação. Depois mostra o estado, o link
  de acompanhamento, "Atualizar" e "Cancelar entregador".
- **Quem comprou** vê "Entrega pela Uber" com o link de acompanhamento em
  Minhas Compras.
- **Grupo:** pedido levado pela Uber não vira repasse de entrega para quem
  deu a baixa.
- **Textos:** Política 3.6, 4.2, 4.3 e 5.6 e Termos 7.3-B, na mesma versão
  de 29/11, ainda não publicada.
- **Não testado contra a Uber real.** Só com respostas simuladas. A
  documentação lida não confirma atendimento no Brasil por cadastro
  direto. Pendências na D113.
- **Outros do dia:** guia `docs/COMO_LIGAR_O_MELHOR_ENVIO.md`; título e
  botão da tela de volta do Melhor Envio; a suíte completa do servidor
  rodou (demora uns 13 minutos) e cinco testes antigos de redes sociais
  do grupo foram corrigidos.

## 2026-11-29 — Despacho sem nota e Política de Privacidade com o Melhor Envio (D112)

- **Quem vende só com CPF pode ligar o despacho.** Antes o site recusava
  ("exige emitir nota fiscal"). Agora basta ter respondido o cadastro
  fiscal. Quem está nesse caso vê um aviso em Configurações: o pacote vai
  com declaração de conteúdo, a responsabilidade por ela é de quem vende,
  e o MEI é o caminho sem risco. Vale para pessoa e para grupo.
- **Política de Privacidade (versão de 29/11, não publicada).** Diz o que
  o Melhor Envio recebe (CEPs e pacote na cotação; nome, CPF, telefone,
  endereço e itens na etiqueta), só nas vendas de quem conectou a conta;
  que a autorização da conta fica cifrada; e que ela é apagada ao
  desconectar ou apagar a conta.
- **Termos de Uso (mesma versão).** 5.6 e 7.1 acompanham o despacho sem
  nota; 7.3-A, novo, diz que o contrato de transporte é entre quem vende,
  o Melhor Envio e a transportadora, e que a plataforma não toca no
  dinheiro do frete.
- **Apagar a conta** agora apaga também a autorização do Melhor Envio
  (o texto prometia; o código não fazia).

A operadora perguntou se podia. Resposta registrada na D112: o Melhor
Envio aceita envio sem nota; pela lei, a declaração de conteúdo é para
quem não é contribuinte, e venda frequente em geral torna a pessoa
contribuinte, então a responsabilidade é de quem assina. Não é parecer
jurídico; fica para conferir com contadora ou advogada.

Pendências da operadora: publicar os dois textos em `/admin/termos`;
conferir a D112 com contadora ou advogada. Um trecho novo na lista de
`docs/JORNADAS_A_PERCORRER.md`.

---

## 2026-11-29 — Melhor Envio: frete de verdade e etiqueta pelo pedido (D111)

A operadora perguntou se o site podia se ligar a um serviço que busca o
pacote em casa e pediu a integração completa. Entrou, **opcional e por
vendedora**: quem não conectar conta nenhuma continua exatamente como
estava (frete estimado, endereço à mão, balcão).

- **Conectar a conta.** Em Configurações (da pessoa e do grupo), com o
  despacho ligado, aparece "Etiqueta pelo Melhor Envio". O botão leva ao
  site do Melhor Envio, a pessoa autoriza e volta. A conta do grupo só é
  conectada por quem gerencia o grupo. Dá para desconectar.
- **Frete no checkout.** Com a conta conectada, o preço do despacho vem
  do Melhor Envio (o preço que a vendedora paga de fato), com o nome da
  transportadora, o prazo e a marca "com coleta" quando o serviço busca
  no endereço dela. Se o Melhor Envio estiver fora do ar, o site usa a
  estimativa de sempre.
- **Etiqueta na fila de Entregas.** Botão "Gerar etiqueta" no card do
  pedido: pede confirmação, paga com o saldo da carteira do Melhor Envio
  e devolve o link para imprimir. Dá para cancelar enquanto o pedido não
  saiu. Dois toques não compram duas etiquetas.
- **Baixa mais curta.** Pedido com etiqueta não pede rastreio, valor nem
  recibo: o rastreio e o valor vêm da etiqueta e o valor entra em Gastos.
- **Dinheiro e segredo.** O dinheiro do frete continua sem passar pela
  plataforma. A autorização de cada conta fica cifrada no banco com uma
  chave que só existe no servidor.

O que **não** foi feito, e por quê:

- **O site não pede a coleta.** A documentação pública do Melhor Envio
  não tem chamada para agendar coleta. O site escolhe o serviço que tem
  coleta e avisa; o agendamento a vendedora acompanha no painel de lá.
- **Não foi testado contra o Melhor Envio de verdade.** Os testes
  automáticos novos (do servidor e das telas) passam, mas usam respostas
  simuladas a partir da documentação. Para testar de fato falta
  cadastrar um aplicativo no ambiente de teste deles e preencher cinco
  variáveis (`API/exemplo.env.docker`, seção 13). Sem elas, nenhuma tela
  nova aparece.
- **Sem avisos automáticos** do Melhor Envio para o site, e sem etiqueta
  para compra feita em nome de grupo.

Pendências da operadora: confirmar as escolhas listadas na D111. A
Política de Privacidade e a regra da nota foram resolvidas no mesmo dia
(entrada acima, D112). Regras completas em
`docs/FRETE_E_POSTAGEM.md` §7; três trechos novos na lista de
`docs/JORNADAS_A_PERCORRER.md`.

---

## 2026-11-29 — Produção sem foto não aparece na vitrine

Um anúncio com produção vinculada ganha, depois das fotos, o slide "Clique
para ver a produção". Quando a produção não tinha foto, esse slide ficava
vazio. Agora a regra é uma só, conferida no servidor: **produção sem foto
não se vincula a anúncio**.

- **Tirar a última foto** de uma produção que está num anúncio desfaz o
  vínculo na hora (em todos os anúncios em que ela estava), grava "Produção
  desvinculada" no histórico de cada anúncio e abre um aviso dizendo de
  quais produtos da vitrine ela saiu e como voltar (pôr foto e vincular de
  novo). A produção em si continua na aba Produção.
- **"Vincular produção"** (no cadastro do anúncio e no card de Meus
  anúncios): a produção sem foto aparece apagada, com "Sem foto — adicione
  uma foto na aba Produção para vincular". Se alguém tentar por fora da
  tela, o servidor recusa dizendo qual produção está sem foto.
- **"+ produção" no card de um anúncio** (aba Produção) passou a exigir ao
  menos uma foto, porque essa produção nasce na vitrine.
- **"Criar a produção de uma etiqueta"**: o card continua sendo criado com
  o nome da etiqueta, mas o anúncio só nasce vinculado se o card já tiver um
  registro com foto. Antes era criado um registro em branco só para ter o
  que vincular; isso acabou. Sem foto, a tela avisa em amarelo.
- **Finanças**: digitar uma produção nova num ganho lançado no card de um
  anúncio agora é recusado com a explicação (essa produção nasceria na
  vitrine sem foto); escolher uma produção que já existe continua igual.
- Vínculos antigos sem foto (há 1 no banco de desenvolvimento) não foram
  apagados, mas a vitrine deixou de mostrar o slide vazio.

Escolhas minhas, para a operadora confirmar: o anúncio de grupo **não**
volta para a fila de aprovação quando perde a produção por falta de foto
(só saiu conteúdo, nada novo entrou); e vídeo do YouTube conta como foto
(ele tem miniatura). Passa nos testes automáticos (servidor e telas); não
foi visto no celular — os quatro trechos estão na lista de
`docs/JORNADAS_A_PERCORRER.md`.

---

## 2026-11-29 — Finanças: ✕ para tirar a etiqueta direto no card

A operadora ficou com uma etiqueta "d" no card "Desenvolvimento do
aplicativo" (Finanças do grupo) sem botão para apagar. No banco estava
tudo certo: a etiqueta é do próprio card. O que faltava era da tela: o ✕
só aparecia depois de tocar em "+ adicionar etiqueta", que desde hoje leva
direto ao campo de escrever — nada indicava que era ali que se apagava.
Não consegui ver a tela dela (o navegador daqui não está logado), então
esta causa é a leitura mais provável, não uma reprodução.

Agora cada etiqueta do card tem o seu ✕ à vista, para quem pode editar.
Tocar nele grava sem a etiqueta e avisa "Etiqueta removida"; tocar no nome
continua filtrando por ela. A etiqueta que aparece no card mas vem de um
anúncio atrás dele não tem ✕ (ela se tira pelo anúncio). A etiqueta "d"
não foi apagada por mim: fica para a operadora tirar e, assim, conferir o
conserto. Coberto por teste automático; não foi visto no celular.

A operadora testou: o ✕ apareceu, mas no primeiro toque o ✕ e a letra
sumiram, a etiqueta ficou fora do lugar, e só o segundo toque pareceu
apagar. O primeiro toque já tinha apagado no servidor; a tela é que
continuava mostrando a etiqueta, apagada e sem ✕, até a lista de Finanças
recarregar (alguns segundos pelo celular). Agora a etiqueta some do card
no instante do toque, sem esperar o servidor, e volta só se o servidor
recusar. A tela também deixou de esperar a recarga para aceitar o próximo
toque. Coberto por teste com servidor lento; falta confirmar no celular.

Segundo teste dela, com foto da tela: a etiqueta "Curso" ficou preenchida
de azul e sem ✕, e não foi apagada. A foto mostrou a causa de verdade: o
dedo não acertava o ✕ (o desenho tem uns 14px), o toque caía no nome da
etiqueta e ligava o **filtro por etiqueta** — por isso a lista "saía do
lugar". E o ✕ continuava lá, só que azul sobre o fundo azul. Agora a área
de toque do ✕ cobre a ponta direita inteira da etiqueta, e o ✕ fica preto
quando a etiqueta está filtrando. É ajuste de estilo, sem teste automático
possível; falta confirmar no celular.

Terceiro pedido dela: tirar a etiqueta recarregava a tela inteira e
rolava de volta até o card. Era a lista de Finanças sendo trocada pelo
"carregando" a cada etiqueta gravada. Agora, ao pôr ou tirar etiqueta, os
dados são atualizados por trás com a lista no lugar: a tela não pisca e
continua no mesmo card. Coberto por teste; falta confirmar no celular.

## 2026-11-29 — Ícone da Produção e botão "+ adicionar produção"

O ícone da Produção no menu de cima, nos dois níveis (a aba principal e a
sub-aba Produção), deixou de ser a planta no solo e passou a ser o mesmo
desenho do botão de adicionar produção do rodapé. O mesmo ícone acompanha
o título fixo da tela e o slide "Clique para ver a produção" do card do
produto, que usam o glifo da aba.

O botão do rodapé (em Produção e em Finanças) passou de "+ produção" para
"+ adicionar produção", e os avisos de tela vazia que citam o botão
acompanham. Os botões "+ produção" de dentro dos cards (que registram um
lote) continuam com o nome antigo. Não foi visto no celular.

## 2026-11-29 — Faixa "Atuando como X" e etiqueta de acesso somem com o menu

Ao rolar a tela, o menu de cima já se recolhia para dar espaço ao
conteúdo. A pedido da operadora, a faixa "Atuando como X" e a etiqueta de
acesso ("Você pode gerenciar" etc.) agora recolhem junto, com a mesma
animação, e voltam junto com o menu: ao rolar de volta e a cada troca de
tela. O título da tela continua fixo.

Até aqui a faixa ficava sempre à vista de propósito, como aviso de que a
pessoa está agindo pelo grupo; com esta mudança, no meio de uma tela
comprida o aviso some até a pessoa rolar de volta. Não foi visto no
celular.

## 2026-11-29 — Etiqueta: sugestão das que já existem, e "Etiqueta removida"

Ao começar a escrever uma etiqueta, abre embaixo do campo a lista das que
já existem e combinam com o que foi digitado: primeiro as de quem está
vendendo (pessoa ou grupo), depois as mais usadas na feira. Tocar numa
adiciona; Enter ou tocar fora continua adicionando o que foi digitado. A
busca ignora acento e maiúscula ("hort" acha "Hortaliças"), não repete a
mesma etiqueta escrita de dois jeitos e não sugere a que já está posta.
Serve para "horta", "Hortaliça" e "hortaliças" não virarem três etiquetas.
Vale em todos os campos de etiqueta: Finanças, Produção e os três do
Mercado (na correção pela moderação, só as da feira). As pílulas "+ nome"
que o Mercado e a Produção já mostravam embaixo do campo continuam.

No card de Finanças, tirar uma etiqueta agora avisa "Etiqueta removida" em
vez de "Etiquetas salvas" (adicionar continua "Etiquetas salvas").

Passa nos testes automáticos; não foi visto no celular. Conferir lá: a
lista de sugestões abrindo por cima do teclado, e o toque numa sugestão.

A operadora testou e a sugestão demorava a aparecer. Duas causas, as duas
consertadas: (1) no teclado do celular a palavra fica sublinhada enquanto é
escrita, e o componente só entregava o texto quando a palavra terminava —
a sugestão só vinha depois da palavra inteira; agora o texto é lido a cada
tecla; (2) cada abertura do campo buscava as etiquetas no servidor antes de
poder sugerir; agora elas ficam guardadas e são renovadas por trás, então
só a primeira abertura depois de carregar a página espera o servidor.
Coberto por teste que imita o teclado do celular; falta confirmar no
aparelho.

Esse conserto trouxe um defeito, que a operadora pegou em seguida: no
celular, o campo de etiqueta não preenchia nada ao digitar. O texto lido a
cada tecla ficava num valor à parte, e o campo, ainda "vazio" para o
componente, era redesenhado a cada tecla e apagava a letra. Agora o texto
lido vai para o mesmo valor que o campo mostra. O teste que imita o teclado
do celular passou a conferir também que o digitado continua no campo (ele
falhava antes do conserto). Falta confirmar no aparelho.

## 2026-11-29 — "+ adicionar etiqueta" já abre o campo de escrever

Tocar em "+ adicionar etiqueta" agora leva direto ao campo de digitar, com
o cursor nele, sem o segundo toque no "+". Vale no card de Finanças e no
modal de etiquetas do Mercado (Nossos anúncios e a correção pela
moderação). Com o limite de etiquetas atingido não há campo para abrir, e
aparecem só as etiquetas com o ✕. Não foi visto no celular: conferir se o
teclado sobe sozinho, principalmente no modal do Mercado.

## 2026-11-29 — Etiquetas em Finanças: sem "Salvar" e "Cancelar"

A pedido da operadora, a edição de etiquetas no card de Finanças perdeu os
botões "Salvar" e "Cancelar". Cada etiqueta posta (Enter, ou tocar fora do
campo) ou tirada (o ✕) já é gravada na hora, com o aviso "Etiquetas
salvas"; se o servidor recusar, a lista volta ao que era. A edição
continua aberta para a próxima etiqueta e fecha ao tocar fora dela.

Isto é uma exceção combinada à regra de 25/10 ("campo digitado tem botão
Salvar"): aqui o Enter e o aviso fazem esse papel. O modal de etiquetas do
Mercado (Nossos anúncios) continua com "Cancelar" e "Salvar". Sem teste
automático próprio (os 84 testes de Finanças passam); não foi visto no
celular.

## 2026-11-29 — Enter no teclado do celular já adiciona a etiqueta

No campo de digitar etiqueta, a tecla Enter ("Ir") do teclado do celular
não fazia nada: a pessoa tinha de tocar fora do campo para a etiqueta
entrar. Causa provável: enquanto a palavra está sublinhada no teclado
virtual, o Android manda a tecla sem dizer que é Enter, e o componente só
olhava esse primeiro aviso. Agora qualquer sinal de Enter que o teclado dê
confirma a etiqueta. Vale em todos os campos de etiqueta (Finanças, Mercado
e Produção). No teclado físico já funcionava e não mudou. Passa no teste
automático que imita o teclado do celular; falta a operadora confirmar no
aparelho, que é onde o defeito aparecia.

## 2026-11-29 — Botões de adicionar etiqueta com a cara da etiqueta

Os dois botões de adicionar etiqueta ficaram iguais à etiqueta: pílula de
contorno azul contínuo, letra azul, fundo transparente, mesma altura e mesma
letra. O "+ adicionar etiqueta" dos cards (Nossos anúncios e Finanças)
perdeu o contorno tracejado; o "+" do campo de digitar etiqueta (cadastro e
edição do anúncio, produto em Produção, edição em Finanças) deixou de ser
o botão cinza tracejado do Naive.

Depois de a operadora ver no celular: "Cancelar" e "Salvar" da edição de
etiquetas (no card de Finanças e no modal de etiquetas do Mercado) também
viraram pílulas azuis. "Cancelar" é igual ao "+"; "Salvar" é a pílula
preenchida de azul, para a ação principal continuar se distinguindo. Essa
segunda parte não foi vista no celular.

Por último, o campo de digitar a etiqueta nova (o que abre no "+"): o
contorno e o brilho do foco eram laranja, a cor do tema; passaram para o
mesmo azul dos botões, e o campo virou pílula como eles. Não foi visto no
celular.

## 2026-11-29 — Card do produto: forma de envio e etiquetas separadas e com a mesma letra

No card do produto, a pílula verde da forma de envio ficava colada nas
etiquetas azuis logo abaixo. Agora há 15px entre uma e outras, e a forma de
envio usa a mesma letra das etiquetas (15,75px; antes era menor). Não foi
visto no celular: com a letra maior, um texto de envio comprido ("entrega
local · retirada no local · a confirmar pela sua cidade · perecível") pode
quebrar em duas linhas.

## 2026-11-29 — Etiquetas e filtros do feed com letra mais 25% maior

A operadora olhou e as letras ainda estavam pequenas. Subiram mais 25%:

- **Etiquetas** (as pílulas azuis de categoria), em todo o sistema: de
  12,6px para 15,75px — card do produto, cadastro e edição do anúncio, cards
  de Finanças e de Produção, e o campo de digitar etiqueta com o botão "+".
- **Filtros do topo do feed da Feirinha Top** (preço mín/máx, ordem e o
  filtro "Etiquetas"): de 10,5px para 13,125px.

A altura das pílulas e dos botões não mudou (28px). Os filtros de período
(7 dias / 30 dias / Tudo) e os de Finanças continuam em 10,5px: o pedido
foi sobre o feed e as etiquetas. Não foi visto no celular; olhar se a linha
de filtros do feed ainda cabe sem apertar.

## 2026-11-29 — Etiquetas com letra 20% maior

As etiquetas (as pílulas azuis de categoria) passaram de 10,5px para 12,6px
em todo lugar onde aparecem: card do produto, cadastro e edição do anúncio,
cards de Finanças e de Produção, e o campo de digitar etiqueta com o seu
botão "+". A altura da pílula não mudou. Os botões de filtro do topo do
feed (incluindo o filtro "Etiquetas") continuam em 10,5px, porque são
filtros e ficam na mesma linha de preço e ordem. Falta olhar no celular.

## 2026-11-29 — Fonte mista adotada e letra 15% maior

A operadora perguntou como a fonte mono (experimento de 28/11) muda a
percepção de quem usa. Resposta curta: dá cara de "caderno de contas
honesto", mas lê mais devagar em texto corrido, ocupa mais largura no
celular e pode soar "coisa de programador". Foi montada uma versão mista
para comparar (ligada por `?fonte=mista` no endereço), a operadora comparou
e ficou com ela.

Agora o app inteiro usa texto em IBM Plex Sans, e só preços, totais,
saldos, quantidades e códigos continuam em IBM Plex Mono, com os algarismos
alinhados em coluna. O liga-desliga da comparação foi removido: não existe
mais `?fonte=`. Como o app não tem uma classe única para "número", a mono
entra pelos nomes que as telas já usam (preco, total, valor, saldo, qtd,
codigo, chave); pode sobrar um número em letra de texto ou um rótulo em
letra de número, a conferir nas jornadas.

No mesmo pedido, a letra cresceu 15% sobre o tamanho de 28/11: de 90% para
103,5% do padrão, no texto do app e nos componentes. Os filtros, pequenos
de propósito, ficaram como estavam. Conferido no navegador (letra, fonte do
texto, fonte de um preço); falta olhar no celular — as duas linhas estão em
`docs/JORNADAS_A_PERCORRER.md`.

## 2026-11-29 — Prestação de contas: quem consulta de fora não vê botão de lançar

Na prestação de contas do grupo da plataforma, quem só consulta (não é do
grupo) via os botões "+ gasto" e "+ venda" em cada card. O servidor já
recusava o lançamento; agora os botões nem aparecem, e a frase do card
vazio deixa de mandar usar "+ Gasto ou + Venda". O botão "i" do histórico
de cada card também sumiu para quem consulta (o servidor já negava o
histórico a quem não é do grupo).

## 2026-11-29 — Página da produção: foto de perfil gigante por cima da foto

Na página de uma produção, quando a foto tinha sido enviada por um grupo
com foto de perfil, a miniatura do grupo (ao lado da data) esticava até a
largura da tela, redonda, por cima da foto da produção, e a etiqueta escura
da data crescia junto. Causa: a regra de tamanho da foto do slide valia
para qualquer imagem dentro dele. Agora vale só para a foto; a miniatura
volta aos 16px.

## 2026-11-29 — Prestação de contas sem pedir documento

A operadora estranhou o app pedir identidade só para alguém ler a
prestação de contas. Era erro da tela: a regra (D79) e o servidor nunca
exigiram documento de quem só consulta, mas o portão de identidade do app
aparecia em qualquer grupo, inclusive na consulta. Agora ele não aparece
para quem só consulta; continua valendo para quem age em nome de um grupo.

## 2026-11-29 — Card do Pix: endereço depois de "Produtos e frete"

No card de pagamento que aparece ao fechar o carrinho, o endereço de
entrega desceu para depois do bloco "Produtos e frete" (e do total a
pagar); antes abria o card.

## 2026-11-29 — Finanças: divisória no topo de cada item dos detalhes

Na lista de detalhes de um card (vendas, gastos, horas), a linha divisória
fica agora no topo de cada item, inclusive do primeiro; a linha que fechava
a lista embaixo do último item saiu. O mesmo nas gavetas de pedidos das
telas de Entregas (pendentes e histórico): saiu a linha embaixo da última.

## 2026-11-28 — Decisão: o código não abre no começo do projeto (D108)

A operadora decidiu manter o repositório privado. Abrir exporia como o
sistema avalia e filtra tentativas de invasão, e abrir com responsabilidade
pediria um pentest de caixa branca. A abertura de 11/04/2027 (D98) sai do
plano, sem data nova; o teste fechado e o deploy depois do scan continuam.
Registrado na `docs/DECISION_LOG.md`. Os textos que diziam "software livre / código aberto / AGPL" foram
reescritos: Termos de Uso 2.1 e 11.1 (texto redigido, agora com data de
28/11/2026), os dois READMEs, o CONTRIBUTING e o Termo de Participação.
Falta a operadora publicar os Termos novos em `/admin/termos` e decidir o
que fazer com os arquivos `LICENSE`.

## 2026-11-28 — Etiqueta de acesso logo abaixo do título e "Só você pode acessar"

- **Posição:** a etiqueta que diz o nível de acesso ("Você pode gerenciar",
  "Você pode visualizar", "Você não tem acesso") fica agora imediatamente
  abaixo do título da tela, centralizada (antes ficava à direita). Em
  Finanças ela vinha depois do filtro de período; passou para antes dele.
- **"Só você pode acessar":** dentro de um grupo, as telas que são só de quem
  olha — "Minhas finanças" e "Meus repasses" — não tinham etiqueta nenhuma.
  Agora levam esta, em azul.

## 2026-11-28 — Finanças: o filtro de período some ao rolar para baixo

O filtro de tempo de Finanças (7 dias / 30 dias / Tudo e as datas) ficava
fixo no topo. Agora recolhe junto com o menu quando a pessoa rola o conteúdo
para baixo e volta ao rolar para cima, com a mesma animação. O título da
tela continua fixo.

## 2026-11-28 — Compra em nome do grupo desligada para o lançamento

Decisão da operadora: a compra pelo grupo (pedido no CNPJ do grupo, de
agosto) fica no código, mas fora do ar. A primeira onda é pessoa comprando e
vendendo; ninguém pediu compra por grupo, e ela dobra cada caminho de compra a
conferir nas jornadas e no scan.

- **Uma chave só:** `COMPRA_POR_GRUPO=true` liga; sem valor, desligada (é o
  padrão, inclusive no ambiente de desenvolvimento a partir de hoje).
- **Servidor:** pedido novo em nome de grupo e cotação de frete para grupo
  são recusados (403), mesmo para quem tem a permissão. A permissão "Compras
  do grupo" some do seletor de permissões.
- **App:** atuando como grupo, nada entra no carrinho — o toque no "+"
  abre o modal "Só a pessoa física pode comprar", com o botão "Sair do
  grupo" (tirar item continua valendo). O carrinho e a aba de compras
  mostram o mesmo aviso e um botão para sair do grupo; o que já estava no
  carrinho fica intacto.
- **O que não muda:** pedidos de grupo que já existem seguem até o fim
  (comprovante, entrega, devolução); a compra pessoal é a mesma de sempre.
- **Para religar:** pôr `COMPRA_POR_GRUPO=true` no `.env.docker` e recriar o
  container da API. Os testes automáticos rodam com a função ligada, para ela
  não apodrecer.

## 2026-11-28 — Aba que abria vazia no celular (página velha)

A operadora mandou a foto: menu no lugar, faixa de sub-abas sumida, tela
vazia e o convite de instalar "cru" no rodapé (sem título, sem botões).
O convite cru é a pista: os componentes da tela não foram reconhecidos, o
que acontece quando metade do app é de uma versão do código e metade de
outra. O servidor de desenvolvimento tinha refeito as dependências em
27/11 e mandado recarregar; a página aberta no celular, com a tela apagada,
não recebe esse aviso — e, desde o ajuste de "não recarregar ao voltar do
segundo plano" (feito para não perder a foto do comprovante), também não
recarrega na volta. Ao abrir uma aba ainda não baixada, vinha o pedaço novo.
**É diagnóstico por evidência, não reprodução**: não consegui provocar a
tela no computador.

- **Servidor de desenvolvimento:** conta cada mudança que manda às páginas e
  publica o número (`/__feirinha/versao`).
- **Página:** compara o número ao voltar do segundo plano, ao reconectar e a
  cada 20 s. Ficou para trás: a próxima troca de tela carrega a página
  inteira de novo, já no destino. Não recarrega na hora, para não derrubar
  quem está voltando da câmera com a foto na mão.
- **Produção:** se o pedaço de uma aba não baixar (depois de uma atualização
  do site, o pedaço antigo deixa de existir), o app recarrega no destino em
  vez de ficar em branco — no máximo uma vez a cada 15 s.

## 2026-11-28 — Etiquetas do card: até 4, duas por linha à direita, e o toque filtra

- **Card do anúncio:** as etiquetas ficam duas por linha, em até duas
  linhas, encostadas à direita (antes ficavam soltas, à esquerda). Nome
  comprido encolhe com reticências.
- **Limite:** cada anúncio leva no máximo 4 etiquetas — a API recusa a
  quinta e os três lugares de edição (cadastro, edição e o lápis do card)
  param em 4. O produto da aba Produção segue com até 10. Nenhum anúncio do
  banco de desenvolvimento tinha mais de 4.
- **Toque na etiqueta:** nos dois feeds da Feirinha Top (deslogado e logado)
  a etiqueta do card é azul e, ao tocar, pergunta se a pessoa quer ver só os
  anúncios daquela etiqueta; "Filtrar" liga o mesmo filtro dos botões do topo
  e sobe a tela. Nas outras telas (perfil, página do grupo, Nossos anúncios)
  a etiqueta continua só informativa, porque ali não há filtro.
- **Tipo de envio:** o selo verde ("Envio pelos Correios", "Entrega",
  "Retirada no local") e as etiquetas ficam agora abaixo da
  descrição do card (depois do preço), o selo primeiro, tudo encostado à
  direita; antes o selo ficava acima do título e as etiquetas logo abaixo
  dele.
- **Um visual só:** toda etiqueta do sistema tem agora a cara dos filtros
  do feed (pílula de contorno azul, letra azul pequena): card do produto,
  cadastro e edição do anúncio (as digitadas e as sugeridas), cards de
  Finanças e de Produção. Em Finanças, a etiqueta que está filtrando fica
  preenchida de azul, como o botão marcado do filtro. A regra mora num lugar
  só (`.etiqueta` / `.etiquetas-campo` em `style.css`).
- **"+ adicionar etiqueta":** o lápis que abria a edição das etiquetas (card
  de Nossos anúncios, feed para a moderação e cards de Finanças) virou um
  botão com a cara da etiqueta, de contorno tracejado.
- **Filtro recolhido:** no topo do feed a lista de etiquetas fica escondida
  atrás do botão "Etiquetas"; tocar mostra, tocar de novo esconde. Com a
  lista fechada, a etiqueta que está filtrando aparece ao lado do botão, com
  um ✕ para tirar.
- **Furo fechado:** o feed só devolvia os botões das 20 etiquetas mais
  usadas, e a tela desfazia o filtro de qualquer outra; agora a etiqueta
  escolhida sempre vem na lista.

## 2026-11-28 — A coluna "Sessão" do User Activity Log volta a mostrar a sessão

A operadora avisou que o User Activity Log, no painel de Segurança, não
mostrava a sessão. O servidor gravava (cerca de 98% das linhas dos últimos
dias tinham `sessao_id`) e devolvia o campo; quem perdia era a tela: ao
juntar as linhas de uma mesma requisição, o agrupamento não copiava a
sessão, e a coluna mostrava "—" em toda linha.

- **Tela:** o agrupamento saiu de `SecurityDashboard.vue` para
  `frontend/src/utils/activityLogGrupos.ts`, agora levando a sessão. A
  sessão também entra na chave do grupo: a mesma pessoa em dois aparelhos,
  no mesmo minuto, são duas linhas.
- **Servidor:** as linhas que ficavam de fato sem sessão passam a gravá-la:
  login por senha e por Google (o login cria a sessão e não passava o id
  dela ao registro), aceite dos termos, publicação de termos e política,
  CSV de vendas e as ações de 2FA feitas com a conta aberta. O id da
  sessão não é enviado ao navegador.
- **O que não muda:** linhas antigas sem sessão continuam com "—"; login
  que falha não tem sessão.
- **Testes:** `activityLogGrupos.test.ts` (4, novo); `activityLog.test.ts`
  (1 novo) e `revisaoSeguranca.test.ts` passam, 67 no total; `tsc` e
  `vue-tsc` limpos. As suítes inteiras não foram rodadas. Não foi visto
  no painel.

### O identificador do aparelho para de mudar a cada atualização (D108)

A operadora perguntou com que frequência o IP da própria conta muda (quase
todo dia de uso; estável dentro de um uso contínuo) e notou que a conta
aparecia com 20 aparelhos. A causa era a versão do navegador dentro do
cálculo do identificador. Construído a pedido dela:

- **Regra nova:** tipo do navegador e sistema, tipo de aparelho, tela sem
  orientação e cor. Fora: versões, orientação, zoom, IP
  (`generateDeviceFingerprint`, agora igual à amarra da sessão). A linha do
  aparelho guarda o navegador visto por último.
- **Proibição para todo mundo:** como o identificador é do tipo de aparelho,
  o sistema não proíbe sozinho um identificador que outra conta usa, e o
  painel mostra quantas contas seriam barradas antes de confirmar.
- **Histórico:** `DeviceUnificacaoService` e
  `API/scripts/unificar-aparelhos.js`. **Aplicada na dev** a pedido da
  operadora, depois do backup cifrado (`backup-db.sh`): 86 aparelhos viraram
  31; a conta da operadora passou de 20 para 10. Rodar de novo não muda
  nada.
- **Documento de estudo:** `docs/COMO_OS_APARELHOS_SAO_GUARDADOS.md`.
- **Achado no caminho e corrigido a pedido da operadora:** o limite de
  tentativas por aparelho nunca era aplicado. Dois motivos: os middlewares
  liam os dados do aparelho com nomes de campo que o cálculo não lê
  (resultado sempre nulo) e aplicavam um segundo resumo antes da busca.
  Agora `fingerprintDoPedido` chega ao mesmo identificador do login. O
  limite de 15 minutos e os três detectores por aparelho só valem para
  identificador usado por no máximo uma conta
  (`DeviceSecurityService.identificadorCompartilhado`). Registro completo
  em `privado/seguranca_abertos/ACHADOS_DE_SEGURANCA.md`.
- **Contar por aparelho e por rede (pedido seguinte da operadora):**
  `login_attempt` ganhou `ip_address` e `ip_faixa`
  (`migracao_2026-11-28_login_attempt_ip.sql`, `criacao_das_tabelas.sql`,
  schema Prisma; `check-schema-sql.sh` passa; API reiniciada). Identificador
  de uma conta só: conta e espera por aparelho. De várias contas: só o que
  veio da mesma faixa de rede. `faixaDeRede` foi para
  `utils/faixaDeRede.ts`. Política 3.3 ajustada (rascunho). A exportação
  dos dados da conta passou a trazer o IP das tentativas de login.
- **Ajuste pedido em seguida:** senha errada numa conta só não segura mais
  o aparelho (o bloqueio da conta cobre); a faixa da contagem por rede
  ficou estreita (`faixaEstreita`: /24 do IPv4, /48 do IPv6), escolhida
  olhando o quanto o endereço da própria operadora muda de um dia para o
  outro.

### O aparelho conhecido (D109)

A operadora propôs bloquear a combinação conta e aparelho em vez do
aparelho, e perguntou se a versão do navegador deveria entrar na conta. A
resposta foi um segredo no navegador, e não mais dados do aparelho.

- **Regra:** depois de um login certo o navegador recebe um código sorteado
  (cookie httpOnly `aparelho`, 180 dias). O bloqueio por 5 senhas erradas
  passa a valer só para navegadores desconhecidos; os erros vindos de um
  código contam à parte e travam só ele. Trocar a senha revoga os códigos.
- **Banco:** tabela `usuario_aparelho_conhecido` e coluna
  `login_attempt.aparelho_conhecido_id`
  (`migracao_2026-11-28_aparelho_conhecido.sql`).
- **Servidor:** `aparelhoConhecidoService.ts`; `LoginAttemptService` com os
  dois contadores; login por senha, por Google e a etapa de 2FA repassam o
  código; a exclusão de conta apaga os códigos e a exportação lista as
  datas.
- **Navegador:** em produção nada muda no frontend (cookie). No
  desenvolvimento por túnel o código vai e volta pelo cabeçalho
  `x-aparelho` (`utils/api.ts`).
- **Corrigido junto:** a dona de uma conta sob ataque podia ter o próprio
  IP bloqueado, porque as senhas erradas da conta eram somadas contra
  qualquer pedido de quem estivesse logada. Agora só são julgadas no pedido
  de login. Registro em `privado/seguranca_abertos/ACHADOS_DE_SEGURANCA.md`.
- **Erro meu que o teste de ponta a ponta pegou:** o login não repassava o
  código do navegador (a função que monta os dados do aparelho no login é
  outra). Corrigido antes de entregar.

### Todo bloqueio guarda o porquê (D110)

A operadora perguntou se não era certo registrar exatamente por que um IP,
um aparelho ou uma conta foi bloqueado. O levantamento mostrou o sistema
desigual: IP e ação automática guardavam bem; conta, aparelho proibido e o
navegador conhecido travado (feito no mesmo dia, sem registro: falha do
agente), não.

- **Formato único:** `API/src/services/security/motivoBloqueio.ts` (regra,
  frase com os números, quem decidiu, provas).
- **Banco:** `migracao_2026-11-28_motivo_dos_bloqueios.sql` (quarta
  migração do dia): `detalhes` em `usuario_lockout`; `reason` e `detalhes`
  em `usuario_forbidden_device` e `forbidden_device`; três colunas no
  aparelho conhecido. `check-schema-sql.sh` passa.
- **Código:** os dez pontos que criam bloqueio gravam o motivo, automáticos
  e manuais.
- **Painel:** coluna "Motivo" nas tabelas de contas bloqueadas e de
  aparelhos proibidos, com janela de detalhe
  (`frontend/src/utils/motivoBloqueio.ts`).
- **Exportação de dados da conta:** bloqueios e aparelhos proibidos, só
  com a frase do motivo.
- **Motivo obrigatório no bloqueio à mão** (pedido seguinte da operadora):
  os três bloqueios manuais do painel (conta, aparelho na conta, aparelho
  para todos) abrem uma janela pedindo o motivo, e o servidor recusa sem
  ele (`exigirMotivo`, em `accessGrant.controllers.ts`). 16 chamadas
  antigas em `accessGrant.test.ts` ganharam motivo e entraram 3 testes da
  exigência; o arquivo passa (86). Desbloquear e liberar não pedem motivo.
- **Testes:** `motivoDosBloqueios.test.ts` (6, novo) e, no frontend,
  `motivoBloqueio.test.ts` (3, novo). 34 arquivos de segurança e de login
  passam (777 testes).

### Porta de origem do IPv4 nos registros

Pedido da operadora no meio do trabalho. `user_activity_log` e
`login_attempt` ganharam `porta_origem`
(`migracao_2026-11-28_porta_origem.sql`); `getClientPort` em
`utils/getClientIP.ts`. Conexão direta: porta do socket. Atrás de proxy: só
o cabeçalho `x-client-port` (ou `CLIENT_PORT_HEADER`), nunca a porta do
socket. O painel mostra `endereço:porta`. **Pelo túnel de desenvolvimento a
porta fica vazia**; a configuração do proxy para o deploy está anotada em
`privado/seguranca_abertos/PENDENCIAS_DEPLOY_VPS_2026-09-18.md`. A regra da
Cloudflare não foi testada numa zona real.
- **Testes:** `identificadorAparelho.test.ts` (10, novo);
  `AutoActionIntegration.test.ts`, `ipSpoofingDetection.test.ts`,
  `AttackPatternDetector.test.ts`, `AutoActionStrategy.test.ts`,
  `ThreatDetectionService.test.ts` e `auth.test.ts` ajustados;
  `aparelhoConhecido.test.ts` (7, novo). No fim do dia, 36 arquivos de
  segurança e de login passam (cerca de 850 testes); no frontend,
  `activityLogGrupos.test.ts` (5). `check-schema-sql.sh` passa depois das
  três migrações do dia.
  `tsc` e `vue-tsc` limpos. As suítes inteiras não foram rodadas. Nada foi
  visto no painel.

### Experimento: o app inteiro em fonte mono (IBM Plex Mono)

Ideia da operadora: uma fonte mono de cara retrô, igual em qualquer aparelho,
para combinar com o esquema de cores. Ao olhar a fonte atual apareceu um
achado: a pilha antiga (`Gill Sans`, `Calibri`, `Trebuchet MS`) não existe em
Android nem em Linux, então o celular já mostrava a fonte padrão do aparelho,
diferente do desktop.

- **O que mudou:** a IBM Plex Mono (licença OFL, três pesos, cerca de 45 KB)
  passou a ser servida pelo próprio app, de `frontend/src/assets/fonts`, sem
  CDN externa; a CSP de produção (`font-src 'self'`) já permite. A troca está
  toda em `frontend/src/style.css`: a fonte do `body` e o registro da mesma
  fonte com os nomes `v-sans`/`v-mono`, que é o que os componentes do Naive UI
  pedem primeiro, e por isso alcança os dez `n-config-provider` sem mexer em
  nenhum.
- **É experimento:** o comentário no `style.css` diz como desfazer. Plano B se
  o texto corrido cansar: mono só em títulos, menu, botões e preços.
- **Verificação:** só uma captura da tela inicial deslogada a 390 px, onde a
  fonte carregou. Nenhuma outra tela foi olhada; falta a operadora ver no
  celular (linha nova em JORNADAS, "Trechos novos ainda não vistos").

### Filtros com letra 25% menor

Pedido da operadora, depois de ver a fonte mono: a letra dos filtros caiu de
14px para 10,5px em três lugares — os filtros do feed da Feirinha Top (preço,
ordem, etiquetas), os botões do cabeçalho de período (7 dias / 30 dias / Tudo)
em todas as telas que o usam, e os filtros de Finanças (Produção / Comissão /
Frete, ordenação e modo de lista). Um bloco só em `frontend/src/style.css`.
Ficaram de fora, por não terem sido pedidos: os campos de data do cabeçalho de
período, o seletor pendentes/entregues de Vendas feitas e o "De quem é".
Nada foi visto em tela.

### Letra 10% menor no app inteiro e 20px entre parágrafos

Mesmo pedido da operadora, ainda por conta da fonte mono. A letra encolheu
10% em tudo: o texto do próprio app (em rem) pela raiz, em
`frontend/src/style.css`, e os componentes do Naive (botões, campos, abas,
avisos) pelo tema, em `App.vue` (`FONTE_TEMA`); os dois mudam juntos. Os
filtros que já tinham ido a 10,5px ficaram como estavam. Parágrafos vizinhos
passaram a ter 20px entre si em qualquer tela (regra global `p + p`).
Verificação: `vue-tsc` limpo e uma captura da tela inicial deslogada a
390 px, onde a aba "Usuários" voltou a caber. O espaçamento de 20px não foi
visto em nenhuma tela; pode ter aberto demais onde parágrafos serviam de
linhas compactas.

### Experimento: toda foto de card numa moldura quadrada

A operadora reparou nos espaços vazios desiguais nas fotos dos cards de
produto, Finanças e Produção. Vinham da regra anterior, em que cada foto
aparecia na própria proporção: carrossel com fotos de formatos diferentes
ficava com sobras, foto em pé ganhava barras dos lados e cards vizinhos
tinham alturas diferentes.

- **O que mudou:** toda foto de carrossel de card (produto, Produção,
  Finanças e a prévia nos formulários de envio) aparece numa moldura 1:1,
  preenchida, com o excesso cortado pelas bordas, centralizado. O card de
  produto sem foto e o slide de procedência sem foto ganharam a mesma moldura.
  Um bloco só em `frontend/src/style.css`.
- **O que não mudou:** o arquivo da foto; a tela cheia e as telas de detalhe
  mostram a foto inteira. Comprovantes, notas fiscais e avatares ficaram como
  estavam.
- **Em aberto:** o corte é automático, pelo centro, e pode pegar mal em foto
  em pé. Se incomodar, o passo seguinte é a pessoa escolher o enquadramento
  ao enviar. Em tela larga a moldura para em 480px de altura e deixa de ser
  quadrada (continua preenchida).
- **Verificação:** só uma página de teste com a regra e duas fotos, uma em pé
  e uma deitada, a 390 px: as duas saíram quadradas. Nenhuma tela real do app
  foi olhada.

## 2026-11-27 — A caixa da mensalidade diz primeiro que vender é pago

A operadora pediu que a caixa "Sua mensalidade", nas Configurações da
pessoa, começasse por "Caso você queira vender pela Feirinha Top, tem que
pagar uma mensalidade.", antes da frase do mês de teste. A frase entra só
para quem ainda não publicou anúncio (situação "teste ainda não começou")
e só na caixa da pessoa; a do grupo ficou como estava
(`frontend/src/components/MensalidadeCaixa.vue`). Os 17 testes de
`Mensalidade.test.ts` passam. Não foi visto no celular.

### Rede social só aceita endereço, e ganha a logo da rede

A operadora pediu que o "+ rede social" do cabeçalho das Configurações
aceitasse só URL e mostrasse a logo da rede. Agora:

- **Só endereço.** `@usuario` solto não habilita "Adicionar" e a tela diz
  por quê; "instagram.com/maria" ganha o `https://` sozinho. A API confere
  de novo (pessoa e grupo): só http/https, sem usuário/senha embutidos,
  host com cara de domínio — é o que impede um `javascript:` de virar link
  no perfil público (`API/src/utils/urlSocial.ts`, espelhado em
  `frontend/src/utils/redeSocial.ts`).
- **Logo.** Facebook, Instagram, YouTube, TikTok, X, LinkedIn, Pinterest e
  WhatsApp são reconhecidos pelo domínio (o domínio inteiro, nunca "contém":
  `facebook.com.golpe.net` não ganha a logo). Qualquer outro site fica com
  o elo de link. Vale no cabeçalho das Configurações (pessoa e grupo), no
  perfil público do grupo e no da pessoa (`RedeSocialIcone.vue`).
- O texto mostrado perdeu o `https://` e o `www.`.

Os cadastros antigos não foram mexidos: no banco de desenvolvimento há 2
redes de grupo sem `https://`, que continuam aparecendo como antes.
Testes: 11 da API e 44 do frontend passam; `vue-tsc` limpo. Não foi visto
no celular.

### A etiqueta vira categoria de produção, dos dois lados

A operadora pediu que, assim como o anúncio vincula produção no cadastro
dele, fosse possível criar uma categoria de produção que seja a categoria
da etiqueta. No código não existia "categoria de produção": a etiqueta já
é a categoria (a mesma tabela serve anúncio e produção) e a produção é um
card da aba Produção. Perguntei qual leitura valia e ela escolheu as duas:

- **A produção escolhe etiqueta no cadastro.** O "cadastrar produção" da
  aba Produção ganhou o campo "Etiquetas (categorias)", com as que já
  existem para tocar. As etiquetas aparecem no card. Antes só dava para
  pôr etiqueta numa produção pelo lápis de Finanças.
- **O anúncio cria a produção da etiqueta.** Em "+ Anunciar produto", na
  seção "Vincular produção", "Ou criar a produção de uma etiqueta": a
  pessoa escolhe uma das etiquetas do anúncio e, ao publicar, a produção
  com esse nome passa a existir, carregando a etiqueta, com o anúncio
  vinculado. Se já existe uma produção com esse nome e essa etiqueta na
  mesma lente, é ela que é usada — dois anúncios "hortaliças" caem no
  mesmo card (`ProducaoDoAnuncioService.criarDaEtiqueta`).
- **Escolha minha, a conferir com ela:** o vínculo do anúncio é com um
  *registro* de produção, não com o card. Quando o card é novo, nasce
  junto um registro de produção em branco (sem data nem quantidade), que
  fica público como todo registro vinculado.
- No grupo, criar a produção pela etiqueta pede `producao / gerenciar`;
  sem ele o campo não aparece e a API recusa antes de criar o anúncio.

**Defeito achado no caminho e corrigido:** o seletor "Vincular produção"
tinha voltado ao cadastro do anúncio em 26/10, mas a escolha só era
enviada quando o modal vinha do card da produção. Num "+ Anunciar
produto" em branco, a produção escolhida era descartada em silêncio.

Testes: 3 novos da API (`producaoDaEtiqueta.test.ts`) e os 11 de produção
do anúncio e etiquetas passam; 30 das telas passam; `tsc` e `vue-tsc`
limpos. Não há teste de tela para os dois campos novos. Não foi visto no
celular.

### Quantas pessoas instalaram o app (PWA)

A operadora perguntou se dava para saber quantas pessoas instalaram o app
e pediu que o registro ficasse nos logs de atividade do usuário. Dá, como
estimativa:

- **Sem tabela nova.** O app chama `POST /auth/pwa/aberto` quando é aberto
  pelo ícone (no máximo uma vez por dia por conta no aparelho) e
  `POST /auth/pwa/instalado` quando o navegador avisa que a instalação
  terminou. As rotas não gravam nada: a linha que toda requisição
  autenticada já ganha em `user_activity_log` é o registro
  (`frontend/src/utils/pwaUso.ts`, `PwaUsoService`).
- **Onde ver.** Painel de segurança → "Logs de Atividade": caixa "App
  instalado" com pessoas nos últimos 30 dias, pessoas em todo o registro
  guardado e instalações avisadas pelo navegador. As linhas aparecem
  filtrando o endpoint por `/auth/pwa`.
- **Limites, escritos na própria caixa.** Conta pessoas logadas que abriram
  pelo ícone; não enxerga quem desinstalou nem quem instalou e nunca
  abriu; iPhone e Firefox não avisam a instalação (mas a abertura pelo
  ícone conta neles também). O log é podado em 2 anos, então "total" é o
  total do que ainda está guardado.
- **Política de Privacidade, item 3.3:** nova linha "Uso do aplicativo
  instalado" no texto redigido. Falta a operadora publicar.

Testes: 1 da API (pessoas distintas, período × total, recusada não conta)
e 4 do frontend passam. Não foi visto no celular — e só dá para ver de
verdade com o app instalado.

### Na fase de teste ninguém paga mensalidade (D104)

A operadora perguntou como o sistema cuidava de não cobrar mensalidade na
fase de teste. Não cuidava: a mensalidade corria igual com o teste fechado
ligado, e uma convidada seria suspensa cerca de cinco semanas depois do
primeiro anúncio. Construído a pedido dela:

- **Regra:** `MensalidadeService.semCobranca()` vale enquanto
  `MODO_TESTE_FECHADO=true`. Nenhum mês de teste começa, ninguém vence nem
  é suspenso, os avisos de vencimento não saem e comprovante é recusado.
  Sem mudança no banco.
- **Telas:** a caixa das Configurações mostra "sem cobrança na fase de
  teste", sem valor nem Pix; "Quanto custa vender" diz o mesmo; a aba
  Mensalidades avisa "Cobrança desligada: fase de teste".
- **Ao desligar o modo:** a varredura das 8h começa o mês de teste de quem
  já vende e avisa cada uma.
- **Termos:** item 10.7 novo (rascunho, para o advogado), na versão de
  25/11 ainda não publicada.
- **Consequência no desenvolvimento:** o servidor local está com o modo
  ligado, então C7 e F4 (pagar e conferir a mensalidade) não têm como ser
  percorridas até o modo ser desligado. Anotado nas duas jornadas.
- **Testes:** `mensalidadeFaseTeste.test.ts` (5, novo) e
  `mensalidade.test.ts` (17) passam; no frontend, `Mensalidade.test.ts`
  (20, 3 novos), `TesteFechado.test.ts` e `VendedorDocumentoPedido.test.ts`
  passam; `tsc` e `vue-tsc` limpos. As suítes inteiras não foram rodadas.
  Nada foi visto no celular.
- **Escolhas do agente, a confirmar:** cobrança presa ao teste fechado, sem
  interruptor próprio; períodos antigos não são apagados nem esticados.

### Taxa do Delivery com vírgula e teclado numérico

A operadora pediu que a taxa do Delivery, nas Configurações do perfil,
aceitasse vírgula, abrisse o teclado numérico no celular e perdesse os
botões + e −. O campo passou a ser o mesmo de preço usado nos gastos e na
mensalidade (`InputDecimalMascara`): os dígitos entram pela direita e a
vírgula já vem no lugar ("500" vira 5,00).

- **Escolha do agente, a confirmar:** a taxa deixou de gravar sozinha 0,7 s
  depois da última tecla. Com a máscara, "5,00" passa por 0,05 e 0,50, e uma
  pausa gravaria o valor pela metade. Agora grava ao sair do campo, no Enter
  ou no "Salvar".
- **Não mexido:** a taxa de entrega do grupo (Configurações do grupo)
  continua com o campo antigo, com + e −.
- **Testes:** os de `AtualizarPerfil` e `mascaraDecimal` passam (6);
  `vue-tsc` sem erro neste arquivo. Não há teste automático do campo da
  taxa. Não foi visto no celular.

### CNPJ com a máscara enquanto se digita

A operadora pediu que o CNPJ do cadastro fiscal mostrasse a máscara
conforme a pessoa digita. Antes, os pontos, a barra e o traço só apareciam
ao sair do campo. Agora `00.000.000/0000-00` vai se montando a cada dígito;
letra e 15º dígito não entram, e corrigir um dígito no meio não joga o
cursor para o fim.

- **Por que estava no "sair do campo":** em 10/10 a máscara a cada tecla
  embaralhava dígitos no teclado do Android. Desta vez ela é aplicada direto
  no campo nativo, do mesmo jeito que o campo de preço já faz desde então.
  É o ponto a conferir no aparelho: digitar um CNPJ inteiro no celular
  Android e ver se os dígitos ficam na ordem.
- **Onde vale:** o formulário é o mesmo nas Configurações do perfil, nas do
  grupo e no passo a passo de quem vai vender; os três ganharam a máscara.
- **Testes:** `CadastroFiscalForm.test.ts` ganhou um teste da máscara e do
  cursor; com `documentosFiscais`, `AtualizarPerfil` e `AtualizarGrupo`, 22
  passam. `vue-tsc` e `eslint` sem erro nestes arquivos. Não foi visto no
  celular.

### O cadastro fiscal busca a razão social na Receita (D105)

A operadora perguntou se, ao preencher o MEI, o sistema não deveria
preencher a razão social sozinho. Passou a fazer isso, para MEI e para
CNPJ de empresa ou cooperativa:

- **Como funciona:** ao terminar de digitar um CNPJ válido, aparece
  "Buscando o nome na Receita…", a razão social é preenchida e o cadastro
  grava. Embaixo fica "Preenchido com o nome que está na Receita. Confira e
  corrija se precisar." O que a pessoa digitou nunca é trocado; abrir um
  cadastro já salvo não consulta nada.
- **CPF do MEI:** o nome oficial de muitos MEI é "NOME + CPF". O servidor
  tira o CPF antes de responder; só o nome chega à tela.
- **Avisos que não bloqueiam:** "Não encontramos este CNPJ na Receita",
  "não aparece como MEI" (e o contrário) e a situação quando não é ATIVA.
- **Limite:** 10 consultas por conta a cada 10 minutos. A consulta devolve
  só nome, MEI e situação; o quadro de sócios continua só com a moderação.
- **Serviço fora do ar:** nada aparece e a pessoa digita como antes.
- **Política de Privacidade:** linha nova no item 4.2 (o CNPJ digitado vai
  para a BrasilAPI), na versão de 25/11 ainda não publicada.
- **Testes:** `cnpjConsultaService.test.ts` (10, 3 novos) passa e `tsc`
  está limpo; no frontend, `CadastroFiscalForm.test.ts` ganhou 2 testes e,
  com `AtualizarPerfil`, `AtualizarGrupo`, `VendedorOnboarding` e
  `VendedorDocumentoPedido`, 25 passam. Uma consulta de verdade foi feita
  no servidor local com o CNPJ público de um banco e voltou certa; com
  CNPJ de MEI de verdade (o caso do CPF no nome) só há teste simulado.
  Nada foi visto no celular.

### Quem vende não troca o CPF sozinha (D106)

A operadora perguntou se o sistema deveria deixar a pessoa corrigir o
próprio CPF. Já deixava, e demais: qualquer conta trocava ou apagava o CPF
a qualquer momento, inclusive depois de aprovada para vender. Construído a
pedido dela:

- **A trava:** com pedido de venda em análise ou aprovado (da pessoa, ou
  de um grupo que ela pediu), o campo do CPF nas Configurações fica
  desabilitado, sem "Salvar", e o servidor recusa a troca mesmo que alguém
  tente por fora da tela. Quem só compra, ou teve o pedido recusado ou
  revogado, continua editando como antes.
- **O pedido de correção:** embaixo do campo aparece "Pedir correção do
  CPF": a pessoa digita o CPF certo, explica se quiser e envia. Enquanto
  espera, vê o que pediu e pode desistir. Se a moderação recusar, o motivo
  aparece ali.
- **Na moderação:** no topo da aba Vendedores aparece "Correções de CPF
  pedidas", com quem pediu, o CPF que estava, o CPF pedido e a explicação.
  Aprovar troca o CPF na hora; recusar exige motivo. As decididas ficam no
  histórico da mesma aba. A pessoa recebe aviso nos dois casos, e a
  moderação recebe aviso quando chega um pedido.
- **Histórico:** tabela nova `usuario_cpf_correcao`
  (`migracao_2026-11-27_cpf_correcao.sql`, aplicada no banco de
  desenvolvimento; `criacao_das_tabelas.sql` atualizado e conferido pelo
  `check-schema-sql.sh`). A troca aprovada também entra no histórico
  fiscal. Os pedidos entram na cópia dos dados pessoais e saem ao apagar a
  conta.
- **Política de Privacidade:** linha nova no item 3 (cadastro fiscal), na
  versão de 25/11 ainda não publicada.
- **Testes:** `cpfCorrecao.test.ts` (13, novo) passa, com
  `vendedorContato` e `fiscalCadastro`; `tsc` limpo. No frontend,
  `CpfCorrecao.test.ts` (6, novo) passa com `Moderacao`, `AtualizarPerfil`
  e `VendedorOnboarding`. As suítes inteiras não foram rodadas. Nada foi
  visto no celular nem clicado no navegador.
- **Escolhas do agente, a confirmar:** aprovar a correção não devolve a
  conta para "em análise"; quem só compra troca o CPF sem deixar
  histórico; limite de 5 pedidos de correção por hora.

### CPF com a máscara enquanto se digita

A operadora pediu a máscara também no CPF. Campo novo `InputCpf`
(`000.000.000-00` se montando a cada dígito, teclado numérico, cursor no
lugar ao corrigir no meio), com a mesma técnica do CNPJ. Passou a ser usado
em quatro lugares: Configurações do perfil, pedido de correção do CPF,
passo a passo de quem vai vender e Configurações do grupo (CPF de quem
pede a venda). O CPF do modal da compra já tinha máscara e não foi mexido.

- **Testes:** `InputCpf.test.ts` (2, novo) passa com `CpfCorrecao`,
  `AtualizarPerfil`, `AtualizarGrupo`, `VendedorOnboarding`,
  `VendedorDocumentoPedido` e `TesteFechado` (23). Não foi visto no
  celular; o ponto a conferir é o mesmo do CNPJ, os dígitos ficarem na
  ordem no teclado do Android.

### Chave Pix com teclado e máscara conforme o tipo

A operadora pediu que, sendo a chave Pix um CPF, CNPJ ou telefone, o campo
abrisse o teclado numérico e já viesse com a máscara. Campo novo
`InputChavePix`, que acompanha o "Tipo de chave PIX" escolhido:

- **CPF, CNPJ e telefone:** teclado numérico, exemplo do formato no campo
  vazio e máscara enquanto se digita (`000.000.000-00`,
  `00.000.000/0000-00`, `(00) 00000-0000`).
- **E-mail:** teclado de e-mail, sem máscara. **Aleatória ou sem tipo:**
  texto livre, como antes.
- **Telefone já salvo:** o servidor guarda `+55DDDNÚMERO` (é o que o Pix
  espera); a tela mostra só `(DD) NNNNN-NNNN` e a pessoa digita sem o 55.
  O que vai gravado não mudou.
- **Onde vale:** Configurações do perfil, Configurações do grupo e o passo
  a passo de quem vai vender. A chave Pix das pessoas do grupo (repasse)
  não tem tipo e ficou como estava.
- **Testes:** `InputChavePix.test.ts` (5, novo) passa com `InputCpf`,
  `AtualizarPerfil`, `AtualizarGrupo`, `VendedorOnboarding`,
  `VendedorDocumentoPedido` e `TesteFechado` (22). Não foi visto no
  celular.

### Primeira troca de aba demorada: diagnóstico e pré-carga

A operadora notou que a primeira vez em cada aba demora. Medido no
servidor de desenvolvimento:

- **Causa:** cada aba do menu é um pedaço de código baixado só na primeira
  visita. No modo de desenvolvimento esse pedaço vai como dezenas de
  arquivos soltos, sem compressão: Mercado, 77 arquivos e 3,2 MB; Perfil,
  35 e 3,8 MB; Plantas, 20 e 2 MB. Pelo túnel até o celular isso pesa. O
  servidor em si responde rápido (0,1 s); o tempo é de download.
- **No ar será outra coisa:** na versão de produção cada aba é um arquivo
  só (Mercado tem 253 KB antes da compressão, na última build, de 19/11).
- **O que mudou:** com a pessoa logada e a primeira tela aberta, o app
  baixa em segundo plano o código de Mercado, Perfil, Plantas e Grupo, um
  por vez (`frontend/src/utils/preCarregarAbas.ts`, ligado no fim de
  `router.ts`). Não roda com economia de dados ligada nem em rede 2G.
- **Não medido:** o tempo das consultas de dados de cada aba (precisa de
  sessão logada) e o ganho real no celular.
- **Testes:** `preCarregarAbas.test.ts` (2, novo) passa.

### Dados financeiros antes do Cadastro fiscal

A pedido da operadora, nas Configurações do perfil o bloco "Dados
financeiros" (CPF e chave Pix) subiu para antes de "Cadastro fiscal". A
ordem ficou: Forma de entrega, Dados financeiros, Cadastro fiscal,
Mensalidade. Só mudou a posição; nenhum campo mudou. **A observar:** o
servidor continua recusando gravar a chave Pix enquanto o cadastro fiscal
não foi respondido, e agora o Pix aparece antes dele na tela. Não foi visto
no celular.

### Chave público/privado em cada contato do cabeçalho

A operadora pediu que, no cabeçalho das Configurações do perfil, cada
WhatsApp, rede social e endereço tivesse uma chave para tornar público ou
privado, no lugar da etiqueta que só informava. Antes a escolha só existia
ao cadastrar; para mudar era preciso apagar e cadastrar de novo.

- **Na tela:** a etiqueta virou uma chave "Público / Privado". Tornar
  privado vale na hora; tornar público pede a mesma confirmação do
  cadastro ("ficará visível para qualquer pessoa").
- **Onde vale:** Configurações do perfil e Configurações do grupo (o
  cabeçalho é o mesmo). No grupo, só quem administra.
- **Servidor:** seis rotas novas `PUT …/publico` (pessoa e grupo, para
  WhatsApp, rede social e endereço). No endereço da pessoa a troca entra
  como evento novo na trilha, sem apagar o anterior. Sem mudança de banco.
- **Testes:** `contatoPublico.test.ts` (3, novo) passa e `tsc` está limpo;
  no frontend, `GrupoPerfil.test.ts` (4 testes do cabeçalho trocados ou
  novos) passa com `AtualizarPerfil`, `AtualizarGrupo` e `PerfilHeader`.
  Não foi visto no celular.

### "Nenhum — só CPF" mostra o CPF que já está cadastrado

A operadora pediu que, ao responder no Cadastro fiscal que só tem CPF, a
tela mostrasse o CPF e explicasse que ele já veio dos Dados financeiros.
Ao marcar "Nenhum — só CPF" aparece "Seu CPF: 000.000.000-00. É o mesmo que
você já informou em Dados financeiros, logo acima. Não precisa digitar de
novo." Sem CPF gravado, o texto manda preencher lá. Vale só nas
Configurações do perfil: no grupo e no passo a passo "Quero vender" o bloco
não aparece. `CadastroFiscalForm.test.ts` ganhou um teste e passa. Não foi
visto no celular.

### A prestação de contas pública da plataforma voltou (D107)

A operadora pediu para recuperar a prestação de contas, tirada em 18/11
(D94) quando o serviço deixou de viver de doação. Voltou como estava antes
de sair, com dois ajustes:

- **O que voltou:** qualquer pessoa logada abre o seletor de perfil/grupo,
  vê a seção "Prestação de contas" com o grupo Feirinha Top e entra numa
  lente que só tem a aba de Finanças, só para leitura: lançamentos, totais
  e fotos dos cards. Sem "de quem é", sem quem comprou, sem quem lançou,
  sem pedidos do frete e sem horas.
- **O que não voltou:** o convite de doação e o botão do Apoia.se. No lugar
  há um aviso: "Prestação de contas. Estas são as contas da Feirinha Top…
  O site se mantém pela mensalidade de quem vende."
- **Cuidado novo:** cada mensalidade paga entra no livro como "Mensalidade
  de <quem pagou>". Para quem consulta, o lançamento aparece só como
  "Mensalidade", com valor e data.
- **Como foi feito:** os trechos vieram do histórico do git (o commit de
  19/11 que os removeu), reaplicados sobre o código de hoje. Sem mudança
  de banco.
- **Conferido no servidor local:** como uma conta de fora do grupo, o
  seletor traz o card "Feirinha Top", as permissões vêm como consulta e o
  resumo não tem nome de pagante nem campo de pessoa preenchido.
- **Textos legais (rascunho, versão de 25/11 não publicada):** Termos
  10.8, Política 3.8 e 4.3.
- **Testes:** `consultaFinancas.test.ts` (19, restaurado e com 3 novos)
  passa e `tsc` está limpo; no frontend, `GastosResumo`, `lente`,
  `GrupoPermissoes`, `subabas`, `MinhasPlantas` e `TopMenu` passam (126).
  As suítes inteiras não foram rodadas. Nada foi visto no celular nem
  clicado no navegador.
- **Pendências:** o Termo de Participação do grupo Feirinha Top ainda fala
  em doação; na fase de teste não há mensalidade, então a consulta mostra
  só os gastos.

## 2026-11-26 (depois) — Carrinho antes de entrar: vários produtos e uma prévia

A operadora pediu que a visitante pudesse pôr mais de um produto no
carrinho, conferir, tirar e pôr mais antes de entrar, com uma prévia do
carrinho na área deslogada, sem refazer o carrinho. Substitui a versão
pequena desta manhã (um anúncio só, guardado ao tocar "Entrar para
comprar"), descrita mais abaixo.

- **Nas vitrines deslogadas** (Feirinha Top, perfil de pessoa, vitrine de
  grupo e página do anúncio) o botão "Entrar para comprar" saiu. No lugar
  dele está o mesmo controle de quem já entrou: "Remover − 1 / Comprar + 1",
  o seletor de embalagem quando o anúncio tem mais de uma, e "Ir para o
  carrinho · N item(ns)".
- **"Ir para o carrinho", deslogada, abre a prévia:** a lista do que foi
  escolhido, com embalagem, preço, quem vende, quantidade (dá para mudar),
  "Tirar", o total dos produtos e dois botões: "Continuar escolhendo" e
  "Entrar para concluir a compra". A prévia não fecha pedido: endereço,
  frete e Pix continuam só no carrinho de verdade.
- **Onde fica guardado:** neste aparelho, por 24 horas desde a última
  mexida. Nada é reservado e o servidor não fica sabendo.
- **Tela de entrada:** o aviso passou a dizer "Seu carrinho tem N itens
  guardados", com "Conferir o carrinho".
- **Depois de entrar** (ou de criar a conta e aceitar os Termos), todas as
  linhas vão para o carrinho de verdade, que abre sozinho. O que ele recusa
  (sem estoque, anúncio fora do ar, anúncio próprio) vira um aviso com o
  motivo, e o resto entra.

Por dentro não há um segundo carrinho: é o mesmo dos logados, que sem
sessão lê e grava no aparelho em vez de no servidor.

Testes: 11 novos (9 da passagem para o carrinho de verdade, 2 do carrinho
sem sessão); a suíte do frontend passa inteira (67 arquivos). **Não foi
visto no navegador nem no celular**: as telas compilam e os testes passam,
mas ninguém tocou nos botões ainda. Anotado nas jornadas A1, A2 e B1. Sem
commit.

**Aviso de vários vendedores no carrinho (mesmo dia):** quando o carrinho
de quem entrou tem produtos de 2 ou mais vendedores, aparece acima dos
blocos o título "X Vendedores" (no tamanho dos títulos dos cards de venda e
de compra) e o texto "Você comprou de X vendedores, cada vendedor é uma
compra e uma entrega diferente". Não visto no celular.

**Carrinho, acertos de leitura (mesmo dia):** títulos do carrinho no
tamanho dos cards de compra e venda; 50 px abaixo do aviso de vários
vendedores e entre os blocos de cada vendedor; o botão passou a dizer
"Pagar com PIX · R$ XX,XX + entrega".

**Aba "Meu perfil" (mesmo dia):** o perfil não é só de quem vende. A
mensagem de quem ainda não tem perfil diz isso ("Não precisa vender para
ter um") e que ele aparece para os outros "caso ele esteja público". A aba
ganhou o interruptor Público/Privado (o mesmo das Configurações) e, quando
não há foto, nome nem descrição, o aviso "Seu perfil está vazio" com o
botão "Atualizar meu perfil", que leva às Configurações. Perfil sem
produtos passou a dizer "Nenhum produto à venda neste perfil". Não visto
no celular.

**Termos e Política em tela inteira (mesmo dia):** nas Configurações do
perfil e na tela de aceite depois do primeiro login, os dois documentos
deixaram de vir numa caixa rolável dentro da página (um scroll dentro do
outro). Cada um virou um botão ("Ler: Termos de Uso", "Ler: Política de
Privacidade") que abre o texto num modal do tamanho da tela, com "Fechar"
e o Voltar do celular. A etiqueta "Versão atual aceita / Aceite pendente"
fica embaixo de cada botão. O botão de aceitar não mudou e não exige ter
aberto os textos. Não visto no celular.

**Escolhas do agente:** a quantidade que vai para a conta é a da prévia,
limitada ao estoque da hora; se a conta já tinha o mesmo item em quantidade
maior, fica a maior (não soma); depois do login a pessoa termina sempre no
carrinho, e não mais na vitrine do anúncio tocado; continua valendo que, se
outra pessoa entrar no mesmo aparelho dentro das 24 horas, os produtos vão
para o carrinho dela.

## 2026-11-26 — A lista de convidados deixa de ser apagada inteira

A operadora perguntou se era mesmo preciso apagar a lista de convidados ao
fim do teste, já que o histórico tem valor. A regra "apaga tudo" era escolha
do agente, não exigência da lei. Ficou assim, na Política (item 3.11, versão
de 25/11, ainda não publicada):

- **Quem foi convidada e não criou conta:** o e-mail sai ao fim do teste (ou
  antes, se ela pedir). Guardar o e-mail de quem nunca entrou não serve a nada.
- **Quem criou conta:** o convite fica, só para a moderação, como parte do
  histórico de como a pessoa passou a vender. Sai junto com a conta.
- **Grupo:** o convite fica enquanto o grupo existir.

Ao conferir, apareceu uma falha: apagar a conta trocava o e-mail da conta mas
deixava o e-mail verdadeiro na lista de convidados. Agora o apagamento da
conta apaga também o convite (teste novo na suíte de exclusão, 15 de 15).

Depois, a operadora perguntou se o e-mail guardado atrapalha o login (não: a
lista só é lida quando alguém pede autorização para vender ou envia o
documento) e se convidar e tirar convite deveriam ter histórico. O histórico
já é gravado (quem convidou, quando, quem tirou, quando), mas a tela só
mostra os convites que valem. Um ajuste entrou: "Tirar convite" de quem ainda
não criou a conta agora apaga o e-mail de vez, como a Política promete; com
conta, ou grupo, o registro fica (suíte do teste fechado, 5 de 5).

**Em aberto:** ao fim do teste, tirar um a um os convites de quem não criou
conta (agora é um toque na tela, não mais no banco). Sem commit.

A aba Convites ganhou a lista "Convites retirados", abaixo dos que valem:
quem convidou, quem tirou e as duas datas. Entrou na F8 como trecho ainda
não visto no celular.

A operadora perguntou se "suspender" deveria ir para a tela de Segurança.
Ficou na moderação (é decisão sobre a pessoa, feita por quem modera). Para
ninguém confundir com o "Bloqueio de conta" da Segurança, esse cartão ganhou
um aviso: o bloqueio só impede a entrada; para tirar conta e anúncios do ar,
o link leva a "Suspender uma conta", e o aviso diz o que acontece com as
vendas (pedido sem pagamento confirmado é cancelado, pedido pago é avisado,
venda de grupo não muda). Entrou na F9 como trecho não visto no celular.

### Suspender um grupo (D103)

A operadora perguntou se o sistema deveria poder suspender um grupo. A
leitura do código mostrou um buraco: "revogar" só impedia anúncio novo, e
os anúncios antigos do grupo seguiam na vitrine recebendo pedido. Passou a
existir "Suspender grupo", na aba Grupos da moderação ("Ver histórico"):

- a página do grupo e os anúncios saem do ar (vitrine, link direto, prévia
  de link) e ninguém compra nem publica pelo grupo;
- pedido sem pagamento confirmado é cancelado com aviso; pedido pago fica e
  a compradora é avisada para guardar o comprovante;
- as contas das integrantes não mudam, e o caixa continua visível a elas;
- quem criou o grupo e quem pediu a autorização recebem o motivo;
- tudo fica na trilha da moderação, e "Reverter suspensão" devolve o grupo
  ao ar sem desfazer os cancelamentos.

A pedido dela, antes de confirmar uma suspensão a tela mostra uma tabela
com o que a ação alcança e o que não alcança: uma para o grupo, outra para
a conta de uma pessoa (aparece nos dois caminhos de suspender conta).

Banco: três colunas novas em `grupo`, migração aplicada no banco de
desenvolvimento, arquivo canônico conferido pelo script. Testes: suspensão
de grupo no servidor (5), suspensão de pessoa e estoque de grupo depois da
mudança (11), tela de moderação (13). A Política ganhou uma frase no item
3.3; o aviso da tela de Segurança e o procedimento privado da F9 foram
corrigidos para citar a suspensão de grupo. O procedimento privado ainda
dizia que o aviso automático mandava registrar boletim; corrigido.

**Em aberto:** conferir a jornada nova F10 no celular; confirmar as
escolhas do agente listadas na D103; as integrantes não veem um aviso de
suspensão dentro do grupo. Sem commit.

### O anúncio tocado antes de entrar vai para o carrinho

*(Substituído no mesmo dia pelo carrinho de visitante com prévia: ver a
entrada "Carrinho antes de entrar", acima.)*

A operadora perguntou sobre deixar a pessoa pôr produtos no carrinho antes
de entrar. Ficou a versão pequena, combinada com ela: não há carrinho de
visitante; o app guarda no aparelho, por 24 horas, o anúncio em que a
pessoa tocou "Entrar para comprar". A tela de login avisa que o produto
está guardado; depois da entrada (ou da conta nova e dos Termos), ele vai
sozinho para o carrinho e o carrinho abre. As regras de compra não mudam:
quem adiciona é o carrinho de sempre, já com a conta, e ele recusa o que
recusaria (sem estoque, fora da área, anúncio próprio), dizendo o motivo.

Vale nos cinco lugares do botão. Os rótulos não mudaram. Testes: 7 do
atalho; a tela compila. O fluxo inteiro (botão, login, carrinho) só foi
testado em partes, não de ponta a ponta nem no celular. Anotado na A1, que
continua aprovada com o trecho novo marcado como não visto.

**Escolhas do agente:** vai 1 unidade da embalagem escolhida ou, se a tela
não sabia, da primeira com estoque; guarda um anúncio só, o último tocado;
se outra pessoa entrar no mesmo aparelho dentro das 24 horas, o produto vai
para o carrinho dela.

### As jornadas ficam em dia com os dois dias de mudanças

A pedido da operadora, `docs/JORNADAS_A_PERCORRER.md` recebeu tudo o que
entrou em 25 e 26/11. Seção nova, "Trechos novos ainda não vistos no
celular": quinze linhas, cada uma com a mudança, a jornada em que ela mora
e onde olhar, para riscar ao conferir. Além disso: A2, A5, B1, D5, F3, F5,
F6 e F7 ganharam o trecho que cabe a cada uma; as fases 0 e 1 citam os
trechos novos; a F10 entrou na lista das jornadas necessárias para abril;
o resumo marca com "+ trecho novo" as jornadas aprovadas que mudaram, sem
tirar a aprovação delas.

## 2026-11-25 — Conferência: as duas suítes passam com a devolução por item

Dia sem código. Fecha o que a entrada de 24/11 deixou em aberto ("a suíte
inteira não foi rodada").

- **Suítes inteiras rodadas com tudo o que está sem commit**, incluindo a
  devolução por item (D99). API: 127 arquivos, 1.951 testes, nenhuma falha
  (2 marcados para pular, como antes). Frontend: 62 arquivos, 455 testes,
  nenhuma falha. As duas terminaram sozinhas; o travamento de 22/11 não
  voltou.
- **A troca da conferência de sessão (22/11) funciona no uso real.** No
  banco de desenvolvimento, das 14 sessões ativas, 7 já foram regravadas
  no formato novo ao serem usadas e 7 ainda estão no antigo, à espera do
  próximo uso. Ninguém foi deslogado.

**Teste fechado (D100), feito no mesmo dia, mais tarde.** A operadora
decidiu começar um teste só de convidados em 11/04/2027, em vez de
esperar o scan com o sistema parado.

- **Variável nova, `MODO_TESTE_FECHADO=true`.** Com ela ligada, só pede
  autorização para vender quem a moderação convidou: a pessoa pelo e-mail
  da conta, o grupo pelo endereço dele. Desligada, tudo continua como
  estava. Nesta máquina ela está desligada (linha comentada no
  `.env.docker`).
- **Quem recusa é o servidor**, no pedido da pessoa, no pedido do grupo e
  no envio do documento. Quem não foi convidado não chega a mandar
  documento de identidade.
- **Aba Convites na moderação**: convidar pessoa, convidar grupo, ver a
  lista (com "já tem conta" ou "ainda não criou a conta") e tirar
  convite. A aba avisa se o modo está ligado ou desligado no servidor.
- **Aviso no lugar do formulário** para quem não foi convidado: no "Quero
  vender", no interruptor de vendedor das Configurações do perfil e na
  autorização de venda das Configurações do grupo.
- Criar grupo e comprar continuam abertos, por decisão da operadora.
- Testes: 4 novos na API e 7 novos de tela; junto com os vizinhos, 27 na
  API e 22 de tela, todos passando. As suítes inteiras não foram rodadas
  de novo depois desta mudança. Nada foi aberto no celular.
- Tabela nova `convite_teste` (migração de 25/11 aplicada no banco de
  desenvolvimento; o arquivo canônico confere).
- Falta decidir: se o código abre em 11/04/2027 junto com o teste ou só
  depois do scan; se entra um aviso de "fase de teste" no cadastro de
  quem compra. O plano em `privado/` ganhou uma nota, mas não foi refeito.

**Conta de teste apagada de novo (noite).** A pedido da operadora, a
conta de teste dela foi apagada por inteiro do banco de desenvolvimento
(cadastro, sessão, senha, aceites e registros de acesso), para ela
refazer a entrada do zero até ser autorizada a vender. A conta era de
24/11, sem compras, anúncios, grupos nem arquivos. A varredura final não
achou o e-mail nem o id em nenhuma tabela.

**Jornadas atualizadas (noite).** Entrou a F8, "Convidar para o teste
fechado", com roteiro; C1, D5 e F1 ganharam o caminho com o modo ligado.
Placar: 12 de 41 aprovadas, 8 pela metade, 21 não começadas. A lista do
que falta passou a apontar os trechos novos ainda sem conferir no celular
(nome na compra em B1, "Pedir documento" em F1, devolução por item em B3).

**Fases (noite).** A operadora definiu as jornadas gerais que vai
percorrer, e elas viraram a ordem de trabalho em
`docs/JORNADAS_A_PERCORRER.md`: nove fases, de 0 a 8, cada uma com
roteiro que cita os trechos já traçados. A Fase 0 (entrar e comprar) está
concluída. A próxima é a Fase 1: quem vende, de conta sem autorização no
teste fechado até compartilhar o perfil para vender online, passando por
convite, autorização, grupo, pessoas e produtos. Depois: comprar e se
arrepender ou cancelar; registrar produção; administrar finanças;
despesa; ganho; fazer repasses; receber repasses.

**Conta denunciada como fraude (noite).** A operadora perguntou o que
fazer quando alguém diz que uma conta foi criada por um criminoso. Saíram
dois documentos, sem mudança de código:

- o procedimento da operadora, em `privado/` (congelar, guardar, conferir,
  decidir; o que nunca fazer; modelos de anotação e de resposta; perguntas
  para o advogado);
- a jornada **F9** em `docs/JORNADAS_A_PERCORRER.md`, para ensaiar o caso
  com contas de teste.

Para escrever os dois, li o que a suspensão fazia: bloqueava o login,
derrubava as sessões, tirava os anúncios da vitrine e cancelava os
pedidos pendentes que a conta tinha feito como compradora. Faltavam
quatro coisas, e a operadora pediu as quatro na mesma sessão (D101):

1. **Suspender direto.** Aba Usuários da moderação ganhou "Suspender uma
   conta": busca pelo endereço do perfil, mostra quem é (nome, anúncios
   no ar, vendas em aberto, sem e-mail) e suspende com motivo. Rota nova
   `GET /auth/moderacao/usuarios/buscar`.
2. **Perfil.** O perfil da conta suspensa deixa de abrir, como o de conta
   apagada.
3. **Link direto e compra.** O anúncio de quem está suspenso não abre
   pelo link, e a compra (avulsa ou pelo carrinho) é recusada.
4. **Vendas da conta.** Pedido sem pagamento confirmado é cancelado, com
   aviso a quem comprou; pedido já pago fica como está e quem comprou
   recebe o aviso novo `vendedor_suspenso`. Venda de grupo não é tocada.

Correção da operadora no mesmo dia: o banco não devolve Pix por
desacordo comercial, só por fraude. Os dois avisos a quem comprou
prometiam a devolução; passaram a dizer "se suspeita de golpe, avise o
seu banco e registre boletim; o banco analisa e só devolve quando há
fraude". Segunda correção, em seguida: sugerir boletim de ocorrência
num aviso automático acusa quem vende antes de qualquer conferência. Os
dois avisos ficaram só com o fato (conta suspensa; o valor foi direto
para quem vendia), sem golpe, boletim nem devolução. A orientação a cada
compradora passa a ser da operadora, caso a caso, e só com a fraude
confirmada; o procedimento em `privado/` foi reescrito assim. Terceira
correção: os avisos também deixaram de dizer que a plataforma "não
recebe nem guarda o valor", que soava como lavar as mãos; ficou "a
moderação está verificando o caso; guarde o comprovante do Pix". Dessa
conversa nasceu a ideia da operadora de conversar por WhatsApp e visitar
quem vai vender antes de aprovar, como gerente de banco (bloco abaixo).

Sem mudança de banco. Testes: arquivo novo `suspensaoVendedor.test.ts`
(4), mais as suítes vizinhas do servidor (pagamentoManual, denuncia,
contaExclusao, moderacaoLinhaDoTempo, userService: 93 passando) e a da
tela da moderação (11, sendo 2 novos). `tsc` e `vue-tsc` limpos. As
suítes completas não foram rodadas, e nada foi conferido no celular.

**Conhecer quem vende antes de aprovar (D102, noite).** Os cartões das
abas Vendedores e Grupos da moderação ganharam o bloco "Conhecer quem
vende": marcas "sem conversa / conversa feita" e "sem visita / visita
feita", a lista dos registros e um formulário com tipo (conversa por
WhatsApp, chamada de vídeo, visita), o dia em que aconteceu, anotação
opcional e botão Salvar. Não trava a aprovação e só a moderação lê.

- Banco: tabela nova `vendedor_contato` (migração
  `migracao_2026-11-25_vendedor_contato.sql`, aplicada no banco de
  desenvolvimento; `criacao_das_tabelas.sql` atualizado e conferido pelo
  `check-schema-sql.sh`). Prisma regenerado e API reiniciada.
- Servidor: `vendedorContatoService.ts`; rotas
  `POST /auth/moderacao/vendedor-contatos` e
  `DELETE /auth/moderacao/vendedor-contatos/:contatoId`; as duas filas da
  moderação passam a trazer `contatos`. A lista que a própria pessoa
  recebe do pedido dela não traz.
- Tela: `ContatosVendedor.vue`, usado em `Moderacao.vue`.
- Testes: `vendedorContato.test.ts` (5) e `ContatosVendedor.test.ts` (5),
  mais a suíte da tela da moderação (11). `tsc` e `vue-tsc` limpos. As
  suítes completas não foram rodadas, e nada foi conferido no celular.
- Em aberto: frase na Política de Privacidade sobre esse registro.

**Política de Privacidade, versão de 25/11/2026 (noite).** A pedido da
operadora, a Política acompanha as mudanças do dia (D100, D101, D102);
os Termos mudaram só de data. Entraram: a fase de teste com venda só de
convidados (2.1) e a lista de convidados (3.11, novo); a conversa e a
visita antes de aprovar, sem fotos nem gravações (3.5); o que acontece
quando alguém diz que uma conta usa os dados dela (3.12, novo, e 4.4); o
que sobra ao apagar a conta (5.6, 5.7 c); conta suspensa não é apagada
durante a verificação (5.8, novo); direitos de quem não tem conta (6.3,
novo). Saiu do 3.8 uma linha de base legal que sobrava da época da
doação. O resumo, com os compromissos novos e as perguntas para o
advogado, está em `docs/TERMOS_E_PRIVACIDADE.md`. Não publicada.

Para o texto ser verdadeiro, dois ajustes de código:

- apagar a conta apaga a anotação das conversas e visitas e mantém o
  tipo e o dia (`UserService.deleteUser`);
- a varredura diária não apaga conta suspensa pela moderação
  (`ContaExclusaoService.executarPendentes`).

Testes: `vendedorContato.test.ts` (6) e `contaExclusao.test.ts` (15)
passando; `Privacidade.test.ts` (3) passando; `tsc` e `vue-tsc` limpos.

Continua em aberto, das entradas anteriores:

- Publicar a versão de 25/11/2026 dos Termos e da Política em
  `/admin/termos` (substitui a de 24/11, que não foi publicada).
- Conferir no celular o que as entradas de 23 e 24/11 marcam com "falta
  conferir no celular".
- Commit: o teste fechado e as fases já foram enviados pela operadora;
  falta a F9, a suspensão de quem vende (D101) e o registro de conversa
  e visita (D102).
- Depois de 22/12/2026: apagar o caminho antigo da conferência de sessão
  (trecho LEGADO em `sessionServiceSecure.ts`).
- Decisão da operadora: gravar ou não as ameaças de nota menor que 7 em
  requisição autenticada (ver 22/11 à tarde).

## 2026-11-24 (noite) — A1 aprovada: entrar pela primeira vez

A operadora refez a jornada A1 do zero e aprovou. Para isso a conta de
teste dela foi apagada por inteiro do banco de desenvolvimento (cadastro,
sessão, aceites, registros de acesso e o pedido de teste de R$ 18,00 que
ela tinha feito; a unidade vendida voltou ao estoque), deixando e-mail e
CPF livres para um cadastro novo. O arquivo do comprovante daquele pedido
ficou no bucket, sem registro apontando para ele.

Placar: 12 de 40 jornadas aprovadas, 8 pela metade, 20 não começadas. Das
16 necessárias do plano, 9. Dia sem código.

## 2026-11-24 (depois) — As duas datas se separam: código em 11/04/2027, deploy em 25/03/2028

Dia de decisão, não de código (D98).

- **Código aberto em 11/04/2027, deploy em 25/03/2028.** A operadora não
  confia em pôr o sistema no ar sem ela mesma fazer o scan de
  vulnerabilidade, depois de terminar o curso de cibersegurança. O código
  abre primeiro, sem nada em produção. Curso e scan viraram condição do
  deploy.
- **Pausa.** Até o scan, ninguém de fora usa o sistema; o grupo com a
  amiga fica parado.
- **Plano reescrito** (arquivo fora do repositório): uma definição de
  pronto para cada data, marcos novos, painel com três linhas a mais
  (curso, scan da operadora, uso por gente de fora). A versão anterior
  ficou guardada. Acabou a cota mensal de jornadas: as 18 necessárias
  têm até o início de 2028. O que tem prazo curto agora é a higiene do
  repositório para abril.
- **Ficou em aberto:** a nova data do grupo das agricultoras (era maio de
  2027, agora depende do deploy); se o congelamento vale entre a
  abertura do código e o scan; qual curso e quando começa; os dois
  túneis abertos, que continuam de pé e são por onde o celular alcança o
  ambiente de desenvolvimento.

## 2026-11-24 — Nove jornadas aprovadas

A operadora repassou as jornadas no celular e deu por aprovadas: A2 (entrar
com Google), B1 (comprar), B2 (comprovante e acompanhamento), C3 (receber o
comprovante), C4 (separar), C5 (entregar), C6 (verificar as próprias
vendas), D7 (vendas do grupo e próprias) e D11 (entregar pelo grupo).
Marcadas `[x]` em `docs/JORNADAS_A_PERCORRER.md`.

Placar: 11 de 40 jornadas aprovadas, 9 pela metade, 20 não começadas. Das
16 que o plano de 10/04 trata como necessárias, 8 estão aprovadas; pelo
calendário do plano, C3 a C6 eram de janeiro e D7 e D11 de dezembro.

**Devolução por item (D99).** Pergunta da operadora: o que acontece quando
alguém se arrepende de um item só de um pedido com vários? Resposta lida
no código: nada de bom, a devolução era sempre do pedido inteiro, e pedido
com perecível junto era reembolsado inteiro. Passou a funcionar:

- "Quero devolver" num pedido entregue lista os itens. Os que podem voltar
  têm caixa de marcar e, com mais de uma unidade, um seletor de quantas.
  Perecível e item "não recebido" aparecem desligados, com o motivo. O
  modal mostra o valor a receber de volta antes de confirmar.
- Devolveu parte: o pedido continua entregue, só as unidades escolhidas
  viram devolvidas, o frete fica com quem vendeu e a divisão do dinheiro
  encolhe na parte de quem produziu o item (o repasse do grupo e o resumo
  do ano acompanham). Devolveu tudo: fecha em reembolsado, com o frete,
  como antes.
- Quem vende vê no card o que volta e quanto reembolsar; o aceite, o prazo
  de 3 dias e o comprovante não mudaram.
- Banco: tabela `compra_devolucao_item` e coluna `compra.devolvido_valor`
  (`migracao_2026-11-24_devolucao_parcial.sql`; `criacao_das_tabelas.sql`
  conferido com o `check-schema-sql.sh`).
- Termos 8.1 reescrito; versão de 24/11/2026 dos dois textos, não
  publicada.

Testes: servidor 264/264 nos 14 arquivos de pedido, reembolso e repasse
(5 novos em `arrependimentoService.test.ts`); telas 23/23 nos testes do
Mercado (novo `Mercado.devolucaoPorItem.test.ts`). Não foi aberto no
navegador nem no celular. A suíte inteira não foi rodada. Nada commitado.

## 2026-11-23 (fim da tarde) — "Ative as notificações" ao terminar a compra

- **Modal ao terminar a compra.** Depois de enviar o comprovante a pessoa
  continua caindo em Minhas compras, no card do pedido, e agora vê o modal
  "Ative as notificações": "Fique sabendo quando sua compra foi reconhecida,
  separada, conferida e entregue", com "Ativar notificações" e "Agora não".
  Vale também para quem anexa o comprovante compartilhando do app do banco.
- **Só aparece quando há o que decidir.** Quem já ativou não vê; quem
  bloqueou no navegador, ou usa um navegador sem push, também não. A
  permissão só é pedida no toque do botão. Enquanto a pessoa não decidir, o
  modal volta a cada compra terminada.
- Quatro testes novos. Falta conferir no celular (no iPhone o push só existe
  com o app instalado, então lá o modal não aparece no navegador).
- **Venda do grupo avisa quem gerencia as vendas.** Quando o comprador anexa
  o comprovante de uma compra feita num grupo, o aviso "Comprovante enviado"
  (sino e push, abrindo a venda na lente do grupo) vai também para quem tem
  `produtos / gerenciar` nele. Antes ia só para a produtora do item, quem
  criou o grupo e quem tem acesso total. Quem só visualiza ou só aprova
  anúncios não recebe; conta banida ou apagada também não. O aviso de
  entrega não realizada segue a mesma regra. Teste ajustado (45 passando na
  suíte de pagamento manual).
- **Seção Notificações nas Configurações.** Em Configurações do perfil,
  antes de "Alterar Senha", uma chave liga e desliga as notificações neste
  aparelho. Até aqui só dava para ligar (pelos convites do Mercado); para
  desligar era preciso mexer no navegador. Se o navegador bloqueou, ou não
  tem push (iPhone fora do app instalado, navegador de dentro do Instagram),
  a seção explica o que fazer em vez de mostrar a chave. Quatro testes novos;
  vista no navegador do computador com a conta de teste, sem tocar na chave.
  Falta conferir no celular.
- **Card da venda no desenho do card da compra.** Em Vendas feitas, o card
  aberto ganhou os mesmos títulos de bloco grandes ("Endereço de entrega",
  "Itens do pedido", "Pagamento"…), "Para onde vai o dinheiro" virou lista
  com nome, detalhe, valor e linha de total (antes era uma caixa à parte), e
  os comprovantes de pagamento, Correios e reembolso aparecem em lista
  ("Comprovante N", data do envio, imagem abaixo). O que é só de quem vende
  — etapas, confirmar pagamento, nota, reembolso, botões — ficou como estava.
  Dois testes novos; visto no navegador do computador com uma venda paga de
  uma conta de teste. Falta conferir no celular.
- **Entregas pendentes e Histórico de entregas no mesmo desenho.** As
  gavetas das duas telas, abertas, ganharam os títulos de bloco grandes do
  card da compra. Os itens viraram lista (nome em cima, quantidade embaixo,
  na cor da lente) no lugar da caixinha cinza. No histórico, "Valor pago
  pela entrega" virou lista com nome, detalhe e valor à direita (frete
  cobrado do comprador, pago nos Correios, a repassar a quem entregou), e o
  comprovante dos Correios aparece aberto, em lista, sob o título
  "Correios" (antes ficava fechado num dropdown). Na fila, a foto da
  conferência mostra "Data da conferência" e "Conferido por" como nos
  outros cards. O título do endereço passou a ser "Endereço de entrega",
  sem o alfinete, igual a compra e venda. Botões e regras não mudaram. Um
  teste novo; vistas no navegador do computador com uma conta de teste.
  Falta conferir no celular.
- **Conta de teste apagada** do banco de desenvolvimento três vezes, com os
  pedidos dela, para refazer a jornada da primeira compra; as unidades
  reservadas voltaram ao estoque.

## 2026-11-23 (tarde) — Mensalidades ganham aba e permissão próprias (D97)

- **Aba Mensalidades no topo, ao lado de Moderação.** A conferência dos
  comprovantes, a tabela de preços, as cortesias e as contas saíram de dentro
  das Finanças do grupo Feirinha Top. Agora é uma aba de administração
  (`/mensalidades`), que aparece na lente pessoal e some sob a lente de
  qualquer grupo, como Termos, Segurança e Moderação. As Finanças do grupo
  voltam a ser só a prestação de contas dele.
- **Permissão nova: `mensalidades / gerenciar`.** É de plataforma e pessoal.
  Cuidar das finanças do grupo Feirinha Top não dá mais acesso à cobrança dos
  clientes, e vice-versa. A permissão é concedida em Segurança → Permissões
  ou com `scripts/grant-mensalidades.ts`. A conta da operadora no banco de
  desenvolvimento já recebeu a permissão.
- **O dinheiro continua indo para o mesmo lugar.** O Pix cai na chave do
  grupo Feirinha Top e cada pagamento confirmado segue entrando no card
  "Mensalidades" das Finanças dele.
- **Avisos apontam para a aba nova.** "Comprovante para conferir" e
  "mensalidade de fulano vence em N dias" abrem `/mensalidades` na lente
  pessoal, inclusive os avisos antigos que estavam no sino.
- **Se a tela não carregar, ela diz.** Antes o painel simplesmente não
  aparecia; agora mostra "Não foi possível carregar" com "Tentar de novo".
- Testes: 112 passando nas quatro suítes da API tocadas (mensalidade, destino
  dos avisos, matriz de permissões, concessão) e 27 nas três do frontend.
  Schema conferido com `check-schema-sql.sh`.
- Conferido no navegador com uma conta de teste do seed: a aba aparece no
  topo, abre o painel completo e o endereço `/mensalidades` abre direto.
- **Falta:** percorrer a aba no celular e com a conta da operadora, e
  conceder a permissão em produção no dia do deploy.

## 2026-11-23 — O aviso "instalado" sai uma vez só

- **Um aviso de instalação, não dois.** No celular, ao tocar em Instalar no
  convite, a mensagem "Feirinha Top instalado!" aparecia na hora (antes de o
  app existir) e de novo quando a instalação terminava. O Chrome Android
  manda o sinal de "instalado" duas vezes: no aceite e na conclusão. Agora o
  primeiro sinal fica em silêncio e só o segundo avisa. Se o navegador mandar
  um sinal só, o aviso sai sozinho 30 segundos depois, para ninguém ficar sem
  resposta. Dois testes novos cobrem os dois caminhos. Falta conferir no
  celular de verdade.
- **A primeira compra mostra o nome, mesmo de quem entrou com Google.** Quem
  entra com Google já chega com o nome do perfil de lá, então a porta do
  carrinho pulava o campo e a pessoa nunca via que nome ia no pedido. Agora,
  enquanto falta o CPF (primeira compra), o campo do nome aparece já
  preenchido para conferir ou corrigir. Sem mudança, nada é regravado. Sob a
  lente do grupo continua igual: o nome só é pedido se faltar. Dois testes
  novos. Falta conferir no celular.
- **Títulos dos cards de Minhas compras no tamanho do Pagamento PIX.** Os
  títulos de bloco do card aberto ("Endereço de entrega", "Itens do
  pedido"…) passam a ter o mesmo tamanho dos do modal de pagamento, assim
  como o título "Pagamento" (e "Correios") acima dos comprovantes. O link
  do código Pix e QR Code usados ganhou 50px de ar acima e 30px abaixo. E
  "Para onde vai o seu dinheiro" deixou de ser uma caixa à parte: virou
  bloco com título, lista (nome, detalhe, valor) e linha de total, no mesmo
  desenho de "Itens do pedido" e do cartão do Pagamento PIX. Os comprovantes
  ("Pagamento", "Correios", "Reembolso") seguem o mesmo desenho: cada um é
  uma linha com "Comprovante N", a data do envio e o estado à direita, e a
  imagem logo abaixo. Os cards
  de Minhas vendas ficaram como estavam.
- **Conta de teste limpa.** A conta de compradora de primeira viagem foi
  apagada do banco de desenvolvimento para refazer a jornada da primeira
  compra.

## 2026-11-22 (tarde) — A conferência da sessão fica leve

Pendência antiga (item 4 de `privado/SO_A_OPERADORA_FUNDAMENTOS.md`),
decidida hoje pela operadora.

- **Sessão conferida com conta rápida.** Toda requisição de alguém logado
  refazia uma conta de senha (Argon2: 22 ms de processador, 32 MB de
  memória, 2 threads) para conferir o token da sessão. Isso era o teto de
  pessoas simultâneas e não protegia nada: o token é um número aleatório de
  256 bits, e o banco já guardava ao lado um hash rápido dele. Agora a
  conferência é HMAC-SHA-256 (0,003 ms). Senha continua em Argon2.
- **Ninguém foi deslogado.** Sessão antiga é aceita uma vez pelo caminho
  antigo e regravada no formato novo na hora. O caminho antigo pode ser
  apagado do código depois de 2026-12-22.
- **Detecção de ameaças uma vez só.** Em 66 rotas ela rodava duas vezes por
  requisição (dentro da conferência da sessão e de novo logo depois, cerca
  de 15 consultas repetidas). A segunda passada agora aproveita o resultado
  da primeira.
- `hashIP`, função que nunca era chamada, foi apagada.

Achado, sem mudança: ameaça de nota menor que 7 em requisição autenticada
nunca é gravada nem gera ação automática, porque o registro é tentado sem o
id da sessão e é recusado. Já era assim. Ligar isso passaria a aplicar
captcha e limite de taxa para notas 3 a 6; fica como decisão da operadora.

Detalhes em `docs/SEGURANCA_HASH_SALT_PEPPER.md`, seção 3.3.

## 2026-11-22 — Testes voltam a terminar, e mais rápido

Os testes estavam demorando demais e deixando o computador lento. Eram
duas causas, uma em cada lado.

- **Frontend (Vitest): a suíte não terminava.** Nenhum teste desmontava a
  tela que montava. Em `GastosResumo.test.ts` as telas dos testes
  anteriores ficavam vivas e todas reagiam a cada troca de lente de grupo;
  o custo crescia a cada teste até o processo ficar preso, usando um
  núcleo inteiro e quase 3 GB de memória. Agora todo teste desmonta o que
  montou (`enableAutoUnmount` em `src/utils/__tests__/setup.ts`). A suíte
  inteira (57 arquivos, 433 testes) termina em cerca de 1 min 10 s.
  Também em `vitest.config.ts`: a suíte usa metade dos núcleos, para o
  computador continuar utilizável, e o limite por teste foi de 5 s para
  15 s.
- **API (Jest): de 11 min 41 s para 6 min 24 s.** Cada compra criada nos
  testes desenhava o QR Pix como imagem PNG, o que é muito lento dentro do
  Jest. Os testes agora usam um QR de mentira
  (`API/tests/__mocks__/qrcode.js`); só `pixQrArquivoService.test.ts`, que
  confere o QR de verdade, usa o pacote real. O `npm test` também recriava
  o banco de teste duas vezes seguidas; ficou uma vez só. 125 arquivos,
  1.935 testes, todos passando.
- Um erro solto em `AtualizarGrupo.salvar.test.ts` (a caixa da mensalidade
  recebia uma resposta falsa sem `comprovantes`) foi corrigido no teste.

O que continua lento: `tests/auth.test.ts` (76 s). O tempo é o hash de
senha e de sessão de verdade; não foi enfraquecido para o teste andar.

## 2026-11-21 e 22 — Seis jornadas percorridas no celular, com correções

A operadora percorreu do começo ao fim, no celular: **A2** (entrar com
Google), **B1** (comprar), **B2** (enviar o comprovante e acompanhar o
pedido), **C3** (receber o comprovante), **C4** (separar o produto) e
**C5** (entregar o produto). Os achados abaixo foram corrigidos. As seis
ficam marcadas como `[~]` em `docs/JORNADAS_A_PERCORRER.md`: falta
repassar mais uma vez para dar como completas e aprovadas.

O que passou a funcionar por causa delas:

- **Localização sem login.** "Usar minha localização" dava "Não
  identificamos seu município" quando o site era aberto pelo endereço do
  túnel: a API de desenvolvimento não aceitava esse endereço. Agora aceita
  o endereço configurado em `FRONTEND_BASE_URL`.
- **Depois de criar a conta com Google**, o primeiro login leva à vitrine,
  não ao perfil.
- **Chave Pix: trocar de tipo.** Mudar de e-mail para CPF (no grupo e no
  perfil) era recusado, porque o tipo era gravado sozinho, ainda com a
  chave antiga. Tipo e chave agora são gravados juntos, pelo botão Salvar.
- **Cartão do pagamento Pix.** Títulos "Endereço de entrega", "Produtos e
  frete" e "Para onde vai o seu dinheiro" no mesmo formato, com as partes
  do dinheiro listadas como os produtos; mais espaço em volta do QR e dos
  botões. O bloco "Para onde vai o seu dinheiro" perdeu as linhas
  repetidas de produtos e frete e a de impostos (a plataforma não
  intermedia imposto).
- **Depois de anexar o comprovante compartilhado do app do banco**, a
  pessoa cai em Minhas Compras com o pedido selecionado. Minhas Compras
  ganhou o convite para ligar os avisos do pedido.
- **Foto de conferência do pedido.** Antes de enviar aparece a
  confirmação com a foto grande, e tocar nela abre em tela cheia. Vale
  também para a foto do produto devolvido.
- **Botão Voltar do celular** fecha a confirmação da foto e a linha do
  tempo do pedido de quem comprou (esta fechava e reabria sozinha).
- **Entregas pendentes.** "Registrar entrega" à direita; "Não consegui
  entregar" à esquerda, em vermelho. A quantidade do item mostra
  embalagens × tamanho ("1 × 500 g") em vez de "1 g"; o mesmo conserto no
  histórico de entregas e nos itens do repasse do grupo.
- **"Entregue" duas vezes na história do pedido.** Não eram dois
  registros da entrega: o segundo é o aviso `entregue_sem_nota`. Ele
  ganhou nome próprio para quem vende e deixou de aparecer para quem
  compra.

**Comprar passa a exigir nome (22/11, complemento da D96).** A porta do
carrinho pede também o nome de quem ainda não tem (conta criada por e-mail
nasce sem; a do Google já vem com o nome da conta Google). A garantia é do
servidor: `assertCompradorTemNome` recusa o pedido sem nome, inclusive na
compra pelo grupo, ao lado das que já existiam (WhatsApp, CPF na compra
pessoal, endereço). O modal grava na ordem nome → CPF → WhatsApp → endereço.
Testes: servidor 249/249 nos nove arquivos ligados, modal 11/11. Não aberto
no navegador.

**Comprar passa a exigir CPF (D96, 22/11).** Conversa que começou em
"o que fica quando a conta é apagada" (as vendas já ficavam 6 anos, com
"Conta removida" no lugar do nome) e terminou numa regra nova, pedida pela
operadora para a declaração de quem vende:

- A porta do carrinho pede o CPF junto do WhatsApp e do endereço, e o
  servidor recusa a compra pessoal sem ele. Compra em nome de grupo
  continua pelo CNPJ.
- O CPF é copiado para dentro de cada pedido, então continua com a venda
  pelo prazo fiscal mesmo que quem comprou apague a conta.
- O pedido mostra o CPF aos dois lados ("CPF no pedido" em Minhas
  Compras, "CPF de quem comprou" em Vendas feitas) e a planilha das vendas
  traz o CPF.
- "Resumo do ano para a declaração" em Vendas feitas: o que entrou em
  cada mês e no ano, pela data do pagamento, na tela e em CSV.
- Política de Privacidade (3.6, 4.3, 5.3, 5.7) e Termos (6.1) reescritos,
  versão de 22/11, ainda não publicada.

Fica para a contadora: quais colunas cada tipo de vendedora declara, e se
o frete entra na receita. Quem vende dentro de um grupo declara o repasse,
e o resumo ainda não cobre isso.

Em aberto: nada disto foi commitado; a conta de teste do Google foi
apagada do banco de desenvolvimento quatro vezes para repetir a A2, e o
registro de auditoria de cada remoção ficou.

---

## 2026-11-20 — Conferência das chaves depois de uma troca

- **Script novo, `API/scripts/conferir-chaves.sh`.** Recria a API (para ela
  reler o arquivo de ambiente) e pergunta a cada serviço se aceita a chave
  em uso: banco, os dois buckets (grava, lê e apaga um arquivo de teste),
  e-mail (login no servidor, sem enviar), captcha, par de chaves do push,
  moderação de imagens (uma foto do bucket público, gasta uma análise da
  cota) e município por GPS. Os segredos gerados na máquina só são vistos
  por tamanho. Não imprime valor de chave; sai com erro se algo falhar.
  Antes dele nada avisava de uma chave errada: os testes automáticos não
  usam as chaves de verdade e a API sobe do mesmo jeito.
- **Rodado depois das trocas feitas pela operadora:** 13 conferências
  passaram, nenhuma falhou; o captcha não tem chave em desenvolvimento. Na
  primeira rodada, sem recriar a API, duas chaves foram recusadas: o
  container ainda estava com os valores antigos, já cancelados nos
  provedores.

---

## 2026-11-19 — Bucket privado ligado no ambiente de desenvolvimento

A operadora criou o bucket privado no provedor de armazenamento, deu à chave
permissão nos dois buckets e ligou `SPACES_PRIVATE_BUCKET`. Conferido de
dentro do container: leitura e escrita funcionam no bucket privado, e o aviso
"R2 sem SPACES_PRIVATE_BUCKET" sumiu do log da API.

Os arquivos antigos (`documentos/`, `comprovantes/`, `qrcodes/`) foram
copiados do bucket público para o privado com
`API/scripts/migrar-objetos-privados.ts --copiar`: 200 de 200, nenhum erro;
a segunda passada achou os 200 já no destino.

Fica em aberto: as cópias antigas continuam no bucket público (falta rodar
com `--apagar-origem`, depois de ver na tela que um comprovante antigo
abre). A pasta `API/scripts` não é montada no container, então o comando do
cabeçalho do script não roda como está escrito; foi preciso mandar o arquivo
para dentro do container antes.

**Minhas vendas: o botão da direita conta as entregues** (`Mercado.vue`).
Antes dizia "28 vendas — R$ 855,00", somando canceladas e reembolsadas num
dinheiro que não entrou. Agora diz "10 entregues" com a soma só das
entregues do recorte, e tocar nele lista só essas. Para ver todas as vendas
do recorte (inclusive canceladas e reembolsadas), tocar de novo no botão que
está aceso: os dois apagam e a lista mostra tudo. Passou na checagem de
tipos; falta conferir no celular.

**Minhas vendas / Nossas vendas: itens na cor da lente** (`Mercado.vue`).
No card aberto de uma venda, o nome e a quantidade de cada item aparecem na
cor da lente (verde na pessoa, âmbar no grupo) e em negrito, para achar
rápido o que separar no meio de endereço, divisão do pagamento e etapas. O
subtotal e a linha "Entrega" seguem neutros. A pedido, o mesmo destaque
entrou depois nos cards de Minhas compras / Nossas compras.
Passou na checagem de tipos e no build; falta conferir no celular.

**Defeito: "Dados de entrada inválidos" ao registrar entrega não feita**
(`API/src/middleware/validation.ts`). Achado pela dona do projeto na
jornada: Entregas pendentes → "Não consegui entregar" → "Não consegui
postar nos Correios" → Registrar. A limpeza de texto que roda em toda
requisição tirava o sublinhado dos campos de texto comum, então o motivo
`nao_postado` chegava à validação como `naopostado` e era recusado. O mesmo
defeito pegava, sem ninguém ter visto ainda: "Quem comprou não veio buscar",
"Não encontrei o endereço", três motivos de recusa de comprovante
(valor diferente, favorecido errado, não está no extrato) e dois de
cancelamento (comprovante não conferido, sem estoque). Correção: o
sublinhado passa a ser aceito em texto comum (não abre brecha: não fecha tag
nem atributo). Teste de regressão em `API/tests/sanitizeBody.test.ts`
(passou). Falta repetir o toque no celular.

**Entregas pendentes: quantas tentativas sem sucesso forem necessárias**
(`compraService.ts`, `Mercado.vue`). O servidor já aceitava várias, mas
descartava em silêncio a tentativa igual (mesma pessoa, mesmo texto) feita
em até 1 minuto, e a tela dizia "Registrado" do mesmo jeito. Nos Correios há
um motivo só e sem detalhe, então toda segunda tentativa era "igual". A
janela caiu para 5 segundos (só segura o toque repetido) e, quando o
servidor descarta, a tela avisa em vez de dizer "Registrado". Cada tentativa
registrada avisa quem comprou. Teste novo em `marketplaceService.test.ts`
(passou). Falta conferir no celular.

**Entregas pendentes: o card lista todas as tentativas sem sucesso**
(`Mercado.vue`). Antes mostrava a quantidade e só o motivo da última; agora
uma linha por tentativa (data e hora, motivo e detalhe), da mais recente
para a mais antiga; na lente do grupo, também quem tentou. Teste da tela
ajustado (passou). Falta conferir no celular.

**Link de anúncio sem estoque não morre mais** (`UserProfile.vue`,
`GrupoPublico.vue`, `ProdutoDetalhe.vue`). O link compartilhado de um card
leva à vitrine de quem vende com `?produto=`; como anúncio com estoque
zerado sai da prateleira, quem tocava no link caía na vitrine sem o produto
e sem explicação. Agora, se o card não está na vitrine, a pessoa vai para a
página do anúncio: vê o produto, o aviso "Sem estoque no momento." e não
consegue pôr no carrinho. Deslogada, o aviso entra no lugar do "Entrar para
comprar". Vale também para anúncio pausado ou fora da área de entrega. As
vitrines e o feed continuam mostrando só o que tem estoque. Passou na
checagem de tipos; falta conferir no celular.

**Entregas pendentes no mesmo desenho do Histórico de entregas**
(`Mercado.vue`). Cada entrega pendente virou uma gaveta, como no histórico:
fechada mostra a etiqueta colorida do tipo, quem comprou, a data do pedido,
o aviso de tentativas sem sucesso e o frete à direita; aberta mostra os
blocos centrados com título (tipo, endereço, pedido, tentativas) e, no fim,
"Conversar com o cliente", "Registrar entrega ✓" e "Não consegui entregar".
As gavetas abrem fechadas (escolha minha, para a fila ficar igual ao
histórico); o Voltar do celular fecha as abertas. Testes da tela passaram;
falta conferir no celular. Observado: um erro solto de `MensalidadeCaixa`
aparece ao rodar o teste de `AtualizarGrupo` (não é desta mudança; os testes
passam) — fica para olhar.

**Histórico de entregas da pessoa: sai o "a repassar"** (`Mercado.vue`).
Na lente pessoal quem vende é a única pessoa que entrega, então não há a
quem repassar: somem o total "a repassar" do contador e o valor no cabeçalho
do card; dentro da entrega, o frete do Delivery aparece como "Frete cobrado
do comprador". No grupo nada mudou. Falta conferir no celular.

**Vendas feitas: card aproximado do desenho do Histórico de entregas**
(`Mercado.vue`). Só onde cabia: o cabeçalho do card passa a ter a etiqueta
colorida do tipo de entrega, quem comprou em negrito, data e quantidade de
itens em letra miúda e o total à direita (as etiquetas de estado ficam
embaixo); no card aberto, os títulos "Endereço de entrega", "Código de
rastreio" e o novo "Itens do pedido" ficam centrados com o mesmo espaço do
histórico. Etapas, divisão do pagamento, nota fiscal, comprovantes e botões
não mudaram. Testes da tela passaram; falta conferir no celular. A pedido,
o mesmo desenho entrou depois nos cards de Minhas compras / Nossas compras
(com quem vendeu no lugar de quem comprou).

**Foto da conferência e itens no card da entrega** (`Mercado.vue`,
`compraService.ts`).

- Minhas/Nossas compras: a foto do pedido na conferência deixa de ser uma
  miniatura com link e passa ao desenho do comprovante (data, quem conferiu,
  imagem centrada, toque para ampliar).
- O título do bloco, em compras e em vendas, vira "Foto do pedido na
  conferência" no padrão dos outros blocos do card (centrado, como no
  Histórico de entregas).
- Entregas pendentes: a gaveta ganha "Itens da entrega" (nome e quantidade,
  sem preço, na cor da lente) e a foto da conferência. O servidor passa a
  mandar os itens e a foto na fila de entregas; a foto só vem enquanto o
  pedido está conferido.

Testes do servidor e das telas passaram; conferido com dado real que a fila
devolve itens e foto. Falta conferir no celular.

**Devolução: registrar que o produto voltou** (`compraService.ts`,
`Mercado.vue`; entrou apesar do congelamento, a pedido). Até aqui a
plataforma só registrava o dinheiro voltando (reembolso). Agora, num pedido
que chegou a ser entregue e está em "devolução solicitada" ou já
"reembolsado", o card da venda mostra "Registrar que recebi o produto de
volta": foto obrigatória do produto como voltou, a resposta "volta à venda /
não volta" e uma observação opcional.

- Vira uma linha na história do pedido (quem, quando, estado, foto), visível
  para os dois lados, e um bloco "Produto devolvido" no card da venda e no
  da compra. Quem comprou recebe aviso no sino.
- É anotação: não muda o status e o reembolso não depende dela (pode vir
  antes ou depois).
- Uma vez por pedido; só quem vende registra (no grupo, quem gerencia os
  anúncios ou a produtora do item).
- O estoque NÃO muda sozinho: a resposta "volta à venda" fica só registrada;
  repor a quantidade continua sendo no anúncio.
- Sem mudança no banco: usa a tabela de eventos do pedido.

Ficou de fora (versão maior, para depois do lançamento): coleta como item da
fila de Entregas pendentes, tentativas de coleta, repasse de quem foi buscar
e o rastreio da devolução pelos Correios. Testes do servidor (3 novos) e das
telas passaram; a tela nova não foi aberta no navegador — falta percorrer no
celular.

**Botão Voltar na área deslogada e depois de entrar** (`Login.vue`,
`TermosEPolitica.vue`). Conferido no navegador do computador (deslogada);
falta o teste no celular e o teste entrando de verdade com uma conta:

- Deslogada, quem tocava "Entrar para comprar", desistia, voltava à aba
  Feirinha Top e abria um anúncio caía no formulário de login ao apertar
  Voltar. Agora volta à Feirinha Top.
- Depois de entrar vindo de um "Entrar para comprar", o Voltar devolvia a
  pessoa ao mesmo lugar (ficava presa). Agora vai para o feed de produtos —
  também quando a pessoa passa pela tela de Termos antes (conta nova), que
  agora sai do histórico depois do aceite.
- Entrar sem destino (login comum): o feed toma o lugar do login no
  histórico, em vez de empilhar sobre ele.
- Defeito achado no caminho: o "Entrar para comprar" de um card do feed
  deslogado perdia o destino — a pessoa entrava e caía no feed, não na
  vitrine do anúncio. Corrigido.

**Etiquetas viram filtro da Feirinha Top, com sugestões e moderação**
(decisão da dona do projeto: não dá para lançar sem; entrou apesar do
congelamento). Sem tabela nova — a etiqueta continua sendo de quem vende.

- **Filtro no topo do feed** (deslogado e logado; `FiltroEtiquetas.vue`): uma
  linha de botões com as etiquetas dos anúncios visíveis para a cidade,
  somadas pelo nome ("Hortaliças" e "hortaliças" são um botão só), da mais
  usada para a menos, até 20. `GET /produtos` e `/auth/produtos` aceitam
  `?etiqueta=` e devolvem `etiquetas`. Conferido no navegador, deslogada.
- **Sugestões no cadastro**: além das etiquetas da própria pessoa/grupo,
  aparecem as mais usadas na feira inteira (`GET /auth/tags/sugestoes`).
- **Moderação**: quem tem o acesso de moderação (fora da lente de grupo) vê
  o lápis das etiquetas em qualquer card do feed logado e corrige ali. A
  troca fica na linha do tempo do anúncio ("Etiquetas corrigidas pela
  moderação", com antes e depois). Quem vende NÃO recebe aviso no sino.
- Texto de ajuda do cadastro/edição agora diz os dois lugares onde a
  etiqueta aparece (anúncio + filtro; Finanças em "Por etiqueta").
- Testes do servidor passando (`tagProduto.test.ts`, 8). Falta testar
  logada: o filtro no feed logado, as sugestões e o lápis da moderação.

**Filtros do feed logado sempre à vista** (`Mercado.vue`): saiu o
"Filtros ▾"; preço mínimo e máximo numa linha, a ordem em três etiquetas na
linha de baixo; o filtro por unidade de medida foi removido. Sem teste na
tela (precisa entrar).

**Voltar sobe o feed** (`utils/voltarAoTopoDoFeed.ts`, nos dois feeds): com
o feed da Feirinha Top rolado para baixo, o Voltar do celular sobe ao topo
(busca, filtros e etiquetas) em vez de sair; já no topo, faz o de sempre.
Custou três versões. (1) Só marcador no histórico: no Chrome do celular o
Voltar pula entradas criadas sem toque, e rolar não conta como toque. (2) Só
CloseWatcher: no Firefox e no Opera o Voltar da barra não passa por ele e
saía da página. (3) As duas técnicas ligadas juntas — a que vale. Testado
com o Voltar de verdade no Firefox (feed deslogado: rolar e voltar, subir
com o dedo, abrir anúncio e voltar) e no Chrome do computador. Falta
confirmar no celular e no feed logado. Limite conhecido: em Chrome/Opera, se
a pessoa não tocou em nada na página desde que chegou, o Voltar da barra
ainda pode sair do feed.

**Aviso de colheita pendente em grupo, em Minhas Vendas** (`Mercado.vue`,
`CompraService.pendenciasColheitaPorGrupo`, `GET
/auth/compras/vendas/pendencias-grupos`). Na lente pessoal, acima de "Para
colher e separar", um aviso por grupo ("Você tem N pedidos pagos para colher
e separar no grupo X") com botão que troca a lente e abre as Nossas Vendas
do grupo. Conferido nos dados de desenvolvimento pelo servidor (Maria 2,
José 1, Gustavo 2, na Feirinha Da Esquina); a tela não foi vista (precisa
entrar) e não há teste automático. Achado: a lista que aparece em Minhas
Vendas da Ana Vendedora são 5 vendas PESSOAIS pagas e nunca marcadas como
separadas (4 de agosto, 1 de 19/11) — não são do grupo; continuam lá.

**Lista de jornadas revisada** (`docs/JORNADAS_A_PERCORRER.md`). Entrou no
topo "O que falta percorrer": das 40 jornadas vivas, 2 percorridas, 10 pela
metade, 28 não começadas, na ordem em que fazem falta. C7 (pagar a
mensalidade) e F4 (conferir a mensalidade) voltaram, reescritas para a D93.
Os caminhos de B2, C1, C2, C4, C5, D7, D8, D10, D11 e F1 foram acertados com
o que mudou desde outubro (chat interno fora, repasse pago pelo comprovante,
prazo de 15 dias, entrega não realizada, pedir documento, lista para
colher). D1, D5, D6, E2 e E3 passaram a "pela metade" com base neste diário;
falta a operadora confirmar até onde cada uma foi. Nenhuma jornada nova foi
percorrida hoje.

---

## 2026-11-18 (tarde) — A mensalidade volta, manual; sai a prestação de contas pública (D93, D94)

Decisão da operadora no meio da sessão: cobrar pelo serviço de rodar a
Feirinha, sem provedor de pagamento, e parar de apresentar o projeto como
doação. Entrou durante o congelamento, por decisão dela.

- **Quem vende paga uma mensalidade; quem compra não paga.** Vale para a
  pessoa que anuncia em nome próprio e para o grupo que anuncia. O grupo
  Feirinha Top é isento.
- **O primeiro mês é de teste.** Começa quando o cliente publica o primeiro
  anúncio. Quem já vende entra no mês de teste na varredura das 8h do dia
  seguinte à subida.
- **Paga-se como se paga um pedido:** Pix para a chave do grupo Feirinha
  Top, comprovante anexado em Configurações → Mensalidade (da pessoa ou do
  grupo). A operadora vê o comprovante, confere o extrato e confirma: o
  cliente fica liberado por mais um mês, contado do fim do período atual.
  Se não confere, recusa com o motivo e a pessoa envia de novo.
- **Cortesia:** a operadora dispensa de 1 a 12 meses de qualquer cliente.
- **Vencimento:** aviso 7 dias antes, para o cliente e para a operadora.
  Vencido, nada muda por 7 dias. Depois disso os anúncios saem da vitrine,
  não entram pedidos novos e não se publica anúncio novo. Pedidos já
  feitos, repasses, finanças e dados nunca são tocados. Comprovante
  aguardando conferência segura a suspensão.
- **Aba Mensalidades**, em Finanças sob a lente do grupo Feirinha Top, só
  para quem tem financeiro/gerenciar nele: o valor da mensalidade (um para
  pessoa, um para grupo, com botão Salvar), a fila de comprovantes, os
  clientes com a situação de cada um e o botão da cortesia, e as contas:
  quanto entrou, quanto foi dispensado (teste e cortesia, pelo preço de
  tabela) e quanto entraria por mês se todos pagassem. Em cada cliente,
  "Ver pagamentos" abre os períodos dele (teste, pagos, cortesias) e os
  comprovantes enviados, com o arquivo e a decisão.
- **Ao anexar o comprovante da mensalidade, abre a prévia do arquivo** (a
  mesma dos outros comprovantes): só confirmando ele é enviado.
- **Aviso ao entrar em Minhas Vendas / Nossas Vendas** quando a mensalidade
  está vencida ou suspensa e não há comprovante aguardando conferência, com
  o botão "Pagar agora" levando às Configurações. No grupo, só quem
  administra o grupo vê. Aparece a cada entrada na tela.
- **Histórico de comprovantes da mensalidade dos dois lados:** quem
  enviou vê, em Configurações → Mensalidade, a lista "Comprovantes
  enviados"; a operadora vê, na aba Mensalidades, "Comprovantes já
  conferidos". Em cada um, tocar abre o arquivo; a linha traz data, valor,
  a decisão e o motivo da recusa.
- **Cada período da mensalidade virou um dropdown:** abrindo, aparece o
  comprovante que pagou aquele mês (ou "não houve pagamento", no mês de
  teste e na cortesia). Vale na caixa do cliente e no "Ver pagamentos" da
  operadora. Comprovantes aguardando ou recusados, que não pertencem a
  período nenhum, ficam numa lista à parte logo abaixo.
- **O comprovante recusado aparece dentro do período que ele tentava
  pagar:** o primeiro mês pago registrado depois do envio dele, junto com o
  comprovante aceito e com o motivo da recusa. Recusado sem pagamento
  depois, e o que aguarda conferência, ficam num dropdown igual aos outros,
  com as datas do mês seguinte ao último período e a etiqueta "não pago";
  quando o mês é pago, passam para dentro do período de verdade.
- **Em dia, o Pix da mensalidade fica escondido.** O QR, o código e o
  botão de anexar só aparecem a partir de 7 dias antes do vencimento (junto
  com o aviso) e depois dele. Antes disso a caixa mostra o valor e a data em
  que o Pix volta a aparecer, e a API recusa comprovante enviado fora dessa
  janela. Evita pagamento por engano.
- **Tocar num aviso da mensalidade leva direto à caixa da Mensalidade:**
  pagamento confirmado, comprovante recusado, vence em breve, venceu e
  suspensa abrem as Configurações (do grupo ou da pessoa) já roladas até
  onde se paga. Vale também para os avisos antigos que já estavam no sino.
- **Comprovantes paginados no servidor.** A aba Mensalidades não carrega
  mais todos os comprovantes de uma vez: a fila "para conferir" e os "já
  conferidos" chegam 5 por página (o servidor nunca manda mais de 50), cada
  lista com a sua paginação e o total no título. Os comprovantes de um
  cliente vêm só quando se abre o "Ver pagamentos" dele.
- **Mensalidade paga entra nas Finanças do grupo Feirinha Top.** Cada
  comprovante confirmado vira um ganho no card "Mensalidades" (criado
  sozinho na primeira vez), com o nome do cliente, o valor e a data da
  confirmação. Entra nos totais e nos filtros de período como qualquer
  ganho. Teste e cortesia não entram. Os dois pagamentos que já estavam
  confirmados no ambiente de desenvolvimento foram lançados (R$ 180,00).
  Ao confirmar um comprovante na aba Mensalidades, a tela de Finanças logo
  abaixo recarrega sozinha e o card já aparece com a linha nova.
- **Lista de clientes da aba Mensalidades em ordem alfabética, com busca
  pelo nome** (não diferencia acento nem maiúscula).
- **Corrigido o link do "Compartilhar" na aba Meu perfil.** Ele mandava o
  endereço da própria aba (`/meu-perfil`), que para quem recebe abre o
  perfil de quem recebeu, ou o login. Agora manda sempre o link público da
  pessoa (`/u/@`), o mesmo que a página pública compartilha.
- **A moderação pode pedir um documento que faltou (D95).** Na solicitação
  de vendedor, além de aprovar e rejeitar, há "Pedir documento": a
  moderadora diz qual documento falta e escreve uma mensagem. A pessoa é
  avisada e, em "Quero vender", lê a mensagem e envia a foto (com prévia). O
  documento entra na mesma solicitação, que volta para a fila, e a moderação
  é avisada. Enquanto espera, a solicitação aparece na fila marcada como
  "aguardando documento" e ainda pode ser aprovada ou rejeitada.
- **Corrigido o texto "Quanto custa vender" do formulário de vendedor**, que
  ainda dizia que a Feirinha não cobra mensalidade e vive de doação.
- **Os valores da mensalidade aceitam vírgula** (mesmo campo dos preços de
  anúncio).
- **Saiu a prestação de contas pública da plataforma** (a consulta das
  finanças do grupo Feirinha Top por qualquer pessoa logada) e o botão de
  doação pelo Apoia.se. A prestação de contas e os repasses de cada grupo
  para as suas produtoras continuam iguais.
- **Termos de Uso e Política de Privacidade reescritos nos trechos de
  gratuidade e doação** (versão de 18/11, não publicada).
- **Conferido:** 14 testes da regra na API e 9 das duas telas; na API
  rodando, uma conta comum recebe "não encontrado" em todas as rotas da
  operadora e "sem permissão" na mensalidade de um grupo que não
  administra; o arquivo do banco continua fiel ao banco de desenvolvimento.
  As telas não foram abertas no navegador.
- **Falta, do lado da operadora:** definir os dois valores na aba (sem
  valor ninguém consegue pagar e as contas ficam em zero); cadastrar a
  chave Pix do grupo Feirinha Top (hoje está sem); ler os itens 10.2 a 10.5
  dos Termos, que trazem prazos e uma devolução proporcional que são
  compromissos dela, e publicar; decidir o que fazer com o rascunho do
  Termo de Participação do grupo, que ainda fala em contas abertas; e a
  conversa com contador sobre receber como pessoa física.
- **Escolhas feitas sem perguntar, fáceis de mudar:** 7 dias de tolerância;
  o mês de teste começa no primeiro anúncio, não no cadastro; um preço só
  para grupo, sem faixa por tamanho; o seed dá 12 meses de cortesia às
  contas de teste.

---

## 2026-11-18 — Modelo de variáveis de ambiente da API volta a bater com o código

- **`API/exemplo.env.docker` lista de novo tudo o que a API lê.** Faltavam
  oito variáveis opcionais (inatividade da sessão, redes para o alerta de
  sessões simultâneas, intervalo do histórico de alertas, carência da
  exclusão de conta, limite de recusas de comprovante, os dois números da
  quarentena de compras e o serviço de consulta de CNPJ). Todas têm valor
  padrão no código; agora quem instala sabe que existem.
- **Saíram duas variáveis que não faziam nada, com o código morto delas.**
  A chave do frontend (`FRONTEND_API_KEY`) era conferida por um middleware
  que nenhuma rota usava: parecia proteção e não protegia. O endereço de
  rede da API era entregue ao serviço de imagens, que o ignorava. O
  middleware e o parâmetro foram apagados; a variável do Jest saiu do modelo
  por não ser configuração. Ficam 85 variáveis, conferidas uma a uma contra
  `API/src`; tipos e testes de imagem (18) verdes.
- **Saíram do modelo as referências a documentos que não são mais públicos.**
- **Os interruptores do limitador de taxa dizem no nome onde valem.**
  `DISABLE_RATE_LIMIT` virou `DEV_DISABLE_RATE_LIMIT` (só desliga em
  desenvolvimento; em produção é ignorada) e `ENABLE_RATE_LIMIT` virou
  `TEST_ENABLE_RATE_LIMIT` (só os testes usam). O comportamento é o mesmo.
  Conferido na API rodando: de 35 buscas seguidas num endereço limitado a 30
  por minuto, 5 foram recusadas.
- **Saíram quatro variáveis de geo que ninguém configurava**: as duas da
  previsão do tempo (ClimAPI), o endereço do PronaSolos e o caminho do mapa
  de clima. Solo e clima passam a usar o endereço e o arquivo fixos do
  código, como já usavam; a previsão do tempo, que nunca teve fonte ligada,
  fica respondendo vazio. O modelo e o arquivo real ficam com 81 variáveis.
- **O `.env.docker` real foi reorganizado na ordem do modelo**, com as
  mesmas variáveis em uso e os mesmos valores, sem as duas que não tinham
  efeito.
- **Apagado o `API/.env`, resto de antes do Docker.** Apontava para um banco
  que não existe mais e nada do que roda hoje o lia. Saiu junto a linha do
  `index.ts` que tentava carregar um `.env` na raiz do projeto, arquivo que
  também não existe. A API recebe as variáveis só pelo `env_file` do compose.
- **Pepper das senhas trocado; as contas de seed não precisaram ser
  refeitas.** As senhas do seed são gravadas em bcrypt, formato que não usa
  o pepper, então `Senha123!` continua valendo (conferido nas oito contas
  `@example.com` e com um login real na API). Só as senhas gravadas no
  formato com pepper (`a2p$`) dependem dele: as criadas com o pepper antigo
  param de abrir login até a pessoa redefinir a senha. Ficou anotado também
  que o login de hoje não converte o bcrypt antigo para o formato novo: a
  conversão automática existe em `verifyCredentials`, mas o login passa por
  outro caminho.
- **Em "Para colher e separar", o nome de cada produto abre o card dele.**
  Vale em Minhas Vendas e Nossas Vendas, na lista paga e na "aguardando
  baixa". O nome fica azul, como todo nome clicável, e leva à página do
  anúncio (a mesma que o nome do item abre dentro do pedido). Quando a soma
  junta dois anúncios diferentes de mesmo nome (duas produtoras com o mesmo
  produto, em "Todo o grupo"), abre o primeiro; escolhendo a produtora no
  dropdown, abre o dela. Testes da lista (19) verdes. A checagem de tipos
  do frontend (`vue-tsc -p tsconfig.app.json`) acusa 76 erros que já
  existiam antes desta mudança, nenhum nos arquivos da lista.
- **O card de Minhas Vendas / Nossas Vendas mostra a hora do pedido além
  da data** (ex.: 18/11/2026, 11:45).
- **Notificação de compra sem som: investigado, sem causa no código.** O
  servidor mandou o aviso com som ligado (fora das horas de silêncio,
  21h–7h) e sem erro de envio; o app aberto nunca teve som próprio, só a
  notificação do sistema toca. Falta saber em qual aparelho e conta foi.

---

## 2026-11-17 — "Para colher e separar" no topo das vendas; limpeza do histórico do git e dos arquivos de migração

Dia de faxina, e de uma lacuna da jornada "vender no grupo" fechada.

### Para colher e separar

- **A lista do que colher aparece no topo de Minhas Vendas e de Nossas
  Vendas.** Soma os itens dos pedidos pagos e ainda não separados, por
  produto e unidade ("Tomate — 12 kg"), sem misturar unidades nem tamanhos
  de pacote. Antes era preciso abrir pedido por pedido e somar à mão. Ao
  marcar um pedido como Separado, os itens dele saem da lista.
- **Sob a lente do grupo, um dropdown escolhe a produtora** e a lista mostra
  só o que ela tem para colher. Abre em quem está olhando ("você"), quando
  ela tem itens; a opção "Todo o grupo" soma todas, para quem monta as
  cestas. Fora da lente é uma lista só, sem dropdown.
- **Pedido com comprovante enviado mas sem baixa fica à parte**, apagado,
  como "aguardando baixa do pagamento — ainda não colher": serve para
  planejar, não para colher para um Pix que não caiu.
- **A lista não muda com os filtros da tela** (período, estado): pedido em
  aberto sempre conta.
- **"De quem é" cada item passou a vir da divisão congelada na compra**, a
  mesma do repasse. Com isso a pessoa cadastrada sem conta e o anúncio "do
  grupo" aparecem na lista e no card do pedido, e trocar a dona do anúncio
  depois não muda quem colhe o que já foi vendido. Só o lado de quem vende
  recebe esse dado. Nenhuma mudança no banco.
- **Conferido:** testes da soma e do bloco (17) e da API (pessoa sem conta,
  pessoa com conta, anúncio antigo, do grupo, lado comprador). Na API de
  desenvolvimento os itens já chegam com a produtora.
- **Em aberto:** falta ver o bloco na tela com um pedido de verdade — o
  banco de desenvolvimento não tem hoje nenhuma venda paga esperando
  separação. Fica para a jornada "vender no grupo".

### Limpeza

Nenhuma mudança no comportamento do sistema nesta parte.

- **Levantado o que precisa sair do histórico do repositório de
  desenvolvimento.** Além dos arquivos de ambiente, logs e cópias do banco
  já apontados nas revisões de segurança, entraram os documentos que em
  02/11 foram para a pasta privada: cada um foi localizado no histórico pelo
  conteúdo ou pelo nome que tinha na época. São 202 caminhos.
- **Script de reescrita com conferência antes e depois.** Sem argumento ele
  só confere; para valer, copia o histórico atual, reescreve e verifica que
  nenhum caminho sobrou. Não faz push. Testado numa cópia descartável:
  492 → 464 commits, histórico de 355 MB para 30 MB, os arquivos de hoje
  idênticos.
- **Saíram os 47 arquivos de migração do banco.** A operadora rodou o
  rebuild a partir do `criacao_das_tabelas.sql`: 132 tabelas, as contagens
  de linhas iguais antes e depois. Com o arquivo canônico provado, as
  migrações já aplicadas viraram só registro, e o registro está no git. A
  regra para as próximas mudanças não muda (migração aditiva + edição do
  canônico).
- **Histórico reescrito pela operadora no mesmo dia** e enviado a um dos
  remotos privados; o outro ainda recebe. O repositório público não é
  afetado (já nasceu com histórico novo).
- **Em aberto:** nomes trocados dentro de arquivos que continuam no
  repositório ainda aparecem nas versões antigas; pede uma segunda passada,
  de troca de texto.

---

## 2026-11-13 — Fundamentos: duas requisições juntas, tudo ou nada, backup que volta

Dia de conferir o sistema contra dois artigos de fundamentos (engenharia de
software e banco de dados para quem programa com IA). Nenhuma tela nova: só
correção. O que os artigos pedem e o sistema já tinha: preço, frete e repasse
calculados no servidor, dinheiro em `numeric`, banco fechado para fora,
testes que batem no banco de verdade, reserva de estoque sem venda em dobro.

- **Cancelar e confirmar o Pix no mesmo instante não deixa mais o pedido
  torto.** Antes, se o comprador cancelava (ou a rotina de expiração
  cancelava) enquanto o vendedor dava a baixa, o pedido podia terminar
  "cancelado" com o Pix confirmado, ou "pago" com as unidades já de volta à
  prateleira (venda em dobro). Agora a condição vai dentro do próprio comando
  que grava, e quem chega em segundo não grava nada. A mesma correção entrou
  em: baixa do Pix tocada duas vezes, etapas do pedido (separar, conferir,
  entregar), reembolso tocado duas vezes e a reserva aberta do carrinho.
- **"Marcar entregue" virou tudo ou nada.** Eram quatro gravações soltas; se
  o servidor caísse antes da última, o pedido ficava entregue sem a data de
  liberação e nunca entrava na fila de repasse da produtora.
- **Ajuste de estoque no anúncio.** Dois "Salvar" juntos não dobram mais o
  estoque, e reduzir o estoque no instante em que alguém compra não apaga
  mais a unidade que acabou de ser reservada.
- **Um só repasse de entrega por compra, garantido pelo banco.** O código
  dizia que um índice garantia isso; o índice nunca tinha sido criado. Agora
  existe (`uq_repasse_entrega_unica`).
- **"Destaque" não é mais aceito de quem vende.** Montando a requisição à
  mão, qualquer vendedor punha o próprio anúncio no topo do Mercado.
- **30 índices nas chaves estrangeiras** que não tinham nenhum (pedidos por
  vendedor, título e preço atuais do anúncio, aceites de Termos, permissões,
  sessões). O Postgres não cria esses índices sozinho. Hoje não muda nada que
  se veja; é para as consultas não piorarem com o crescimento.
- **O backup foi restaurado de verdade pela primeira vez.** Script novo,
  `API/scripts/testar-restauracao-backup.sh`: restaura o backup mais recente
  num banco separado e compara com o banco em uso. O de hoje voltou inteiro em
  11 segundos, com as mesmas contagens. Descoberta do dia: o backup nunca
  saiu desta máquina (sem pendrive montado, sem R2 configurado).
- **Seis testes novos com duas requisições disparadas juntas**, lidos como
  frases ("quando o comprador cancela no mesmo instante em que o vendedor
  confirma o Pix, então..."). `criacao_das_tabelas.sql` atualizado e
  conferido com o `check-schema-sql.sh`.

**Segunda rodada, no mesmo dia** (a operadora pediu para fechar a lista que
tinha ficado para depois do deploy):

- **"Finalizar com Pix" duas vezes ao mesmo tempo** não abre mais dois
  pedidos nem dois Pix: os checkouts da mesma pessoa entram em fila, e o
  segundo reaproveita a reserva do primeiro. O teto de 10 pedidos pendentes
  deixou de ser furável.
- **Formulário de gasto, ganho ou horas enviado em dobro** não grava dois
  lançamentos: a tela gera um código por formulário aberto e o banco recusa o
  segundo (coluna `chave_envio`).
- **Comprovante do pedido**: não entra mais num pedido que acabou de receber
  a baixa ou de ser cancelado; reenviado por queda de conexão, não duplica; e
  o identificador Pix (E2E) passou a ser único no banco.
- **Repasse**: "pagar de novo" em dobro não deixa lote órfão; confirmar,
  contestar e recusar não avisam em dobro; a tela mostra o frete **declarado
  por quem postou ao lado do que o comprador pagou**, com aviso quando passa
  do dobro.
- **Grupo**: duas gestoras tirando a permissão uma da outra não deixam mais o
  grupo sem ninguém; a troca de coordenação virou tudo ou nada.
- **Tudo ou nada** também em: aceite de devolução com o reembolso, gasto com
  as fotos, item do carrinho com a reserva.
- **Consultas mais leves**: a conta "grupo em atraso" fica guardada por um
  minuto; finanças e prestação de contas pedem ao banco só o período
  escolhido; o gráfico de visitas soma no banco; comentários e avaliações
  têm teto.
- **Saíram**: a rota de compra avulsa que a tela não usava, o botão e o
  método do "banco de mentira", as variáveis de mensalidade e Mercado Pago do
  modelo de `.env`, e os modelos de configuração do servidor que estavam
  dentro da pasta do frontend.
- **Testes que já falhavam antes** por estarem atrás das regras foram postos
  em dia (retenção de logs de 2 anos, produtora autorizada, prateleira só com
  estoque).
- O que continua aberto, e por quê, está em
  `privado/PENDENCIAS_FUNDAMENTOS_POS_DEPLOY.md`: o que só a operadora pode
  fazer (backup fora da máquina, histórico do git), o que pede decisão
  (sessão por Argon2, datas com fuso) e o que reescreve tela principal
  (vitrine paginada no banco, listas de pedidos paginadas, divisão dos
  arquivos grandes).

**Terceira rodada, ainda em 13/11** (o que tinha ficado pela metade e o
que mexe em tela principal):

- **Compras feitas, Vendas feitas e histórico de entregas não baixam mais o
  histórico inteiro.** A tela pede ao servidor só o período escolhido (abre
  nos últimos 7 dias), mais o que ainda está em andamento e o pedido que um
  aviso mandou abrir. Tocar em "30 dias" ou "Tudo" busca o resto. A nota no
  card do produto continua valendo para compra antiga, e o CSV de vendas
  continua partindo da primeira venda.
- **"Meus grupos"** resolve as permissões com uma consulta só (eram sete por
  grupo), usando a mesma regra de sempre; um teste compara os dois caminhos
  para sete tipos de pessoa.
- **O identificador Pix (E2E) é único entre pagamento e reembolso**, no
  banco (tabela `pix_e2e_usado`).
- **Vitrine**: o banco passou a devolver só anúncio com estoque e, na busca,
  só o que contém o termo. O teto de 500 deixou de ser silencioso.
- **Primeiro teste da jornada inteira pelas rotas**: anunciar, aparecer na
  vitrine, carrinho, pedido com Pix, baixa, entrega, com as recusas no
  caminho.
- **Arquivos grandes, duas fatias**: `compraService.ts` perdeu 810 linhas
  para `compraSerializacao.ts` e `compraEstoque.ts`; as três cópias do filtro
  de período do `Mercado.vue` viraram `usePeriodoFiltro`. E o `Mercado.vue`
  ganhou o primeiro teste que monta a tela inteira.
- **Não foi visto num navegador.** A extensão do Chrome não respondeu; o que
  mudou nas telas tem teste automático, mas falta percorrer no celular. A
  lista do que olhar está em `privado/PENDENCIAS_FUNDAMENTOS_POS_DEPLOY.md`,
  seção 1. O que depende da operadora está em
  `privado/SO_A_OPERADORA_FUNDAMENTOS.md`.

**Entrega não realizada (D92), também em 13/11:**

- **Quem vai entregar e não consegue agora registra isso, com o motivo.** Na
  fila de entregas, ao lado de "Registrar entrega", há "Não consegui
  entregar": ninguém para receber, endereço não encontrado, a pessoa
  recusou, pediu para remarcar (na retirada, "não veio buscar"; nos
  Correios, "não consegui postar"), ou outro motivo, escrito. O pedido
  continua na fila; quem comprou recebe o aviso com o motivo e quem vende
  também, quando foi outra pessoa que tentou. O card passa a mostrar quantas
  tentativas houve e a última, e cada tentativa aparece na história do
  pedido dos dois lados. Testado no servidor (inclusive toque duplo e as
  recusas) e na tela; falta ver no celular.

## 2026-11-10 — Repasse do grupo: comprovante anexado já é pago (D90)

- **O produtor não precisa mais confirmar o repasse.** Os repasses da
  Feirinha da Esquina estavam pagos, com comprovante, mas parados em
  "aguardando confirmação do produtor". A regra virou: comprovante anexado
  = pago; só deixa de ser pago se quem recebe contestar (comprovante
  inválido, ou "não recebi" no lote sem comprovante). Saíram os lembretes
  de 2 e 7 dias pedindo confirmação e o modal que abria sozinho. Na tela do
  grupo, a tabela "Por pessoa" mostra **Pago** e **Sem comprovante** no
  lugar de Confirmado e Aguardando; o lote mostra "pago — comprovante
  anexado" ou "falta anexar o comprovante". Em Meus repasses, o lote com
  comprovante tem um único botão, "Não recebi / comprovante inválido".
  Confirmar ficou opcional e só aparece no lote sem comprovante. Os lotes
  antigos passaram a contar como pagos sem migração. Testes do servidor e
  da tela atualizados e passando.
- **Prazo de 15 dias para contestar (D91).** Quem recebe tem 15 dias, a
  partir do comprovante, para dizer que o dinheiro não chegou; depois
  disso o repasse fica encerrado como pago (não dá mais para recusar o
  comprovante nem anexar outro). Cinco dias antes do fim sai um aviso
  único dizendo até que dia dá para avisar. Em Meus repasses o lote mostra
  a data-limite; encerrado, mostra "prazo para contestar encerrado" e
  nenhum botão. O "i" da tela de repasses explica a regra. Lote sem
  comprovante não tem prazo. O prazo nasceu em 30 dias e foi igualado aos
  15 da tolerância de atraso do grupo no mesmo dia. Termos de Uso, item
  9.6, reescrito com a regra nova (versão de 10/11/2026, ainda não
  publicada). De passagem: o teste do destino dos avisos
  esperava `/repasses` e o sistema já abria o lote direto desde a D53;
  expectativa corrigida.
- **"Por pessoa" sem a coluna "Sem comprovante".** Na tela, registrar o
  pagamento e enviar o comprovante são um passo só, então a coluna vivia
  zerada. Saiu. No caso raro de o envio do comprovante falhar depois de o
  pagamento ser registrado, a pessoa ganha a etiqueta "falta comprovante:
  valor" e o lote segue marcado "falta anexar o comprovante".
- **"i" na tabela "Por pessoa".** Botão azul no canto superior direito da
  tabela abre a explicação das colunas: Vendido e Quinhão contam todo
  pedido já pago pelo cliente; Pendente só conta depois da entrega (mais 7
  dias se houver item não perecível); Pago é o repasse com comprovante.
  Explica por que o Quinhão pode ser maior que Pago + Pendente.
- **Código Pix e QR Code à mão para auditoria.** O copia-e-cola e a
  imagem do QR de cada repasse e de cada pedido já eram guardados (texto no
  banco, PNG no bucket privado) e já havia rota para ler, mas nenhuma tela
  mostrava depois do pagamento. Agora há um bloco fechado, "Código Pix e QR
  Code usados neste pagamento", acima do comprovante em Repasses do grupo,
  Meus repasses, Compras feitas e Vendas feitas (`PixUsado.vue`); a imagem
  só é buscada ao abrir. Quando o PNG não foi arquivado, a rota regenera o
  QR do código guardado em vez de responder 404
  (`PixQrArquivoService.regenerar`). Repasse feito a quem não tinha chave
  Pix na hora não tem código, e o bloco não aparece.
- **Meus repasses: só os meus produtos, com link para a venda.** Em cada
  compra do repasse aparecem apenas os itens de quem recebe (antes vinha o
  pedido inteiro, com os dela destacados) e um link "Ver esta venda em
  Nossas Vendas", que abre o card do pedido no Mercado. Em repasse de
  entrega não há lista de produtos: só o aviso de que é entrega (ou
  reembolso de postagem) e o link.
- **Link de venda cai na venda.** O `?venda=` do Mercado (usado pelos
  avisos, por Finanças e agora por Meus repasses) abria Nossas Vendas com o
  botão "pendentes" aceso; venda já entregue ficava escondida. Agora, se a
  venda está encerrada, acende "todas as vendas"; se o período escolhido a
  deixa de fora, cai para "Tudo"; e a tela rola até o card.

## 2026-11-09 — Balanço de ritmo; as horas saem da prestação de contas (D88 → D89)

- **Fechamento do dia: as horas saíram da prestação de contas (D89).** Mais
  tarde, no mesmo dia, a decisão abaixo sobre o nome (D88) foi trocada por
  uma mais simples: hora digitada pela própria pessoa, exposta como
  prestação de contas, abre mais brecha para má-fé do que ajuda. Agora a
  prestação de contas mostra só dinheiro (entradas e gastos). As horas
  ficam em "Minhas finanças", na lente pessoal e na lente de grupo, e só
  quem as registrou vê. Saíram: o gráfico de horas na consulta, a linha
  "por pessoa", a seção "Prestação de contas" de Configurações, a rota e a
  coluna `usuario.prestacao_contas_mostra_nome` (DROP aplicado na dev;
  `check-schema-sql.sh` confere; diagramas regenerados). O servidor não
  devolve mais hora de outra pessoa: nem no resumo em consulta, nem no
  gráfico (o `escopo=grupo` deixou de existir). Textos reescritos: Política
  3.7, 3.8, 4.3; Termos 10.4, 10.6; termo de participação. Continuam da
  D88: retirada não é por hora (10.6) e "registro de horas não é ponto"
  (12.4). Testes: API 35 em quatro suítes (consulta, horas, histórico,
  gastos); front 94 em cinco arquivos (gráfico, Finanças, Configurações,
  sub-abas). Não foi aberto no navegador. O que está abaixo sobre "nome
  nas horas" e sobre a coluna nova fica como registro do caminho, não do
  estado final.

- Pergunta do dia: no ritmo medido até aqui, quando o aplicativo vai ao ar,
  e o que pensar do modelo (gratuito, por doação) e da segurança com o
  código aberto. Resposta dada com os números do diário e do git.
- Painel do plano de 10/04 atualizado: novembro tem 6 dias de sessão, 0 das
  47 caixas do roteiro marcadas e 0 jornadas novas (a meta de jornadas do
  mês é 0; o que atrasou foi o bloco A, previsto para 07–08/11). As sessões
  de 05 e 06/11 foram de simplificação (sai "planta", sai "espécie", sai o
  admin financeiro), que diminui o sistema mas não fecha item do plano.
- Conferido: a licença é AGPL-3.0 nos dois repositórios (o de trabalho e
  o `feirinha_top_publico`), coerente com o modelo.
- Modo de percorrer mantido: o que aparece na jornada é consertado na
  hora, como até aqui. Se o ritmo não fechar com a data, quem cede é o
  escopo, pela regra de atraso do plano.
- **Nome nas horas só com autorização (D88).** A prestação de contas
  mostrava a qualquer pessoa logada quem fez cada hora. Passou a funcionar
  assim: quem consulta vê as horas sem autoria; o nome só aparece se a
  pessoa ligar "Prestação de contas" em Configurações (a seção só existe
  para quem faz parte do grupo Feirinha Top; nasce desligada; desligar tira
  o nome na leitura seguinte). No gráfico, horas sem nome somam numa linha
  "sem nome"; se ninguém autorizou, fica só o total. Quem tem acesso de
  verdade às finanças do grupo continua vendo quem fez cada hora. Conferido
  no banco de dev: 16 registros de hora em 60 dias, a gestora vê os 16 com
  autor, quem consulta vê os 16 sem autor e sem anotação.
- **Retirada não é por hora (D88).** Decisão da operadora: por enquanto só
  ela trabalha no grupo, e uma eventual retirada das doações não é
  calculada pelas horas registradas. Muda o que a D79 dizia.
- **Textos (versão de 09/11/2026, substitui a de 02/11 que não chegou a ser
  publicada):** Política 3.7, 3.8 e 4.3 (horas na prestação de contas,
  nome por consentimento, aviso de que com pouca gente dá para deduzir de
  quem são); Termos 10.4, 10.6 (retirada aparece como gasto e não é por
  hora) e 12.4 ("o registro de horas não é ponto"). Rascunho do
  `docs/TERMO_DE_PARTICIPACAO_GRUPO_FEIRINHA_TOP.md`, para a primeira
  pessoa que entrar no grupo. Nenhum dos três foi revisado por advogado;
  as perguntas estão em `privado/PENDENCIAS.md`.
- Banco: `usuario.prestacao_contas_mostra_nome`
  (`migracao_2026-11-09_prestacao_contas_mostra_nome.sql`, aplicada na dev;
  `criacao_das_tabelas.sql` conferido com `check-schema-sql.sh`; diagramas
  regenerados).
- Dois achados no caminho, corrigidos: o interruptor "Grupos" do perfil
  gravava mas reabria sempre desligado (`/auth/profile/full` não devolvia
  o campo); e o teste das horas em consulta nunca criava a hora, então
  conferia listas vazias.
- Testes: API 52 nas quatro suítes tocadas (consulta, horas, usuário);
  front 100 nas telas tocadas (gráfico de horas, Configurações, Finanças).
  A seção nova de Configurações não foi aberta no navegador.

## 2026-11-06 — O "admin financeiro" da plataforma sai de vez (D86)

- **Pedido da operadora:** o script `grant-financeiro.ts` "não precisa mais
  porque a plataforma não cobra mensalidade mais. Remova todo esse código
  morto e esse grant". Conferido antes de apagar: o grant `financeiro /
  gerenciar` de plataforma não abria tela nem rota desde D78, o painel de
  segurança já não o concedia (matriz só aceita seguranca, compliance e
  moderacao), e a tabela `plataforma_comissao` não era lida nem escrita.
- **Saiu:** o script; o flag `hasFinanceiroAccess` que o login e o
  `/auth/me` devolviam e o AuthStore guardava sem ninguém ler; o modelo
  Prisma e a tabela `plataforma_comissao` (SQL canônico, diagrama, FK).
  Migração nova com soft-delete dos grants de plataforma `financeiro/*` e
  `DROP TABLE`. Docs: ARCHITECTURE, EXPLICADOR §tabelas,
  REGRAS_DO_MARKETPLACE §2 reescrito para a realidade pós-D78.
- **Segunda rodada ("remova o código em volta do MARKETPLACE_COMMISSION_PCT.
  O marketplace não vai cobrar comissão"):** saiu a própria ideia de "parte
  da plataforma" no dinheiro de uma compra. Apagados o serviço que lia a env,
  a env no `.env.docker`, a coluna `pagamento_pix.platform_amount` (Prisma,
  SQL canônico, diagrama, migração), as chaves `platform`/`commission_pct`
  do split, a linha "Feirinha (plataforma)" que o comprador via na divisão
  do checkout e em Minhas compras, e `parte_plataforma`/"comissão da
  plataforma" nas Finanças (Comissão do grupo e Minhas vendas). O split
  agora é grupo × frete × produtores; `seller_amount` é o total do Pix.
  Script `conferir-financas` ajustado (a conferência A3/A7 sem plataforma).
  Testes reescritos para o que vale: produtor recebe 100% na venda pessoal,
  80/20 na venda de grupo com 20%, frete por fora.
- **Ficou, de propósito:** `financeiro` como funcionalidade **de grupo**
  (é o que dá acesso ao caixa, à chave Pix e aos repasses do grupo — nada a
  ver com a plataforma).
- **Verificação:** `tsc` da API e `vue-tsc` do front limpos; Prisma
  regenerado e API reiniciada; vitest do front (GastosResumo, sub-abas: 87
  testes) e Jest da API (marketplace, vendedor autorização, frete, resumo
  comissão, repasses, ledger, consulta) rodados.
- **Scripts conferidos a pedido:** `migrar-objetos-privados.ts` continua
  necessário (bucket privado ainda não existe; 173 objetos privados no
  bucket público do dev); `seed-historico-alertas.ts` está em dia (compila,
  chaves iguais às do motor). O `seed-marketplace.ts` já tinha saído em D84;
  o que sobrava era o rastro: `seed-acessos-teste.ts` procurava o slug
  antigo `associacao-feirinha-da-esquina` (no banco é `feirinha-da-esquina`)
  e três roteiros de teste manual, o relatório de acessos, a doc de
  autorização de venda e o EXPLICADOR ainda mandavam rodar o seed. Corrigido
  — e desfeito horas depois, quando o seed voltou (item seguinte).
  De quebra, o `seed-migracao-grupo.ts` (o seed vivo, da jornada D12) não
  compilava: import duplicado da D84, `GastoService.add` que não existe
  mais (virou `addAtividade`) e um id possivelmente nulo nas vendas.
  Consertado; os três seeds passam no `tsc` do projeto.
- **Seed do marketplace de volta (D87):** "recupere e atualize o
  seed-marketplace porque eu quero que qualquer um possa rodar o projeto em
  casa". Recuperado do git (3.195 linhas, 35 erros de tipo) e reescrito
  para o sistema de hoje; depois, treze rodadas contra um banco recriado do
  zero, cada uma esbarrando numa regra que nasceu depois do seed (cadastro
  fiscal, gasto não pendura em atividade, dia do repasse, comprovante de
  reembolso, quem pagou a postagem, atraso de repasse suspendendo o grupo,
  identidade para agir pelo grupo, anúncio pendente não vende, estoque,
  comprovante privado, avaliação só de quem comprou). No fim: seed do zero,
  seed de novo sem duplicar, acessos e migração em cima, `--reset` e
  `conferir-financas` fechando. `npm run seed:marketplace` existe de novo;
  `docs/README.md` ganhou o passo "5b. Dados de exemplo"; os roteiros de
  teste voltaram a apontar para o seed. Ficou de fora, de propósito: o
  arquivo dos comprovantes do seed (só a linha no banco; o visor dá 404).
- **Criar grupo sem CNPJ e sem "slug":** pergunta da operadora ("o sistema
  exige CNPJ para criar grupo?"). Não exigia — o campo era opcional no modal
  e no servidor — mas aparecer ali dava a ideia de exigência. Saiu do modal:
  o CNPJ do grupo é do cadastro fiscal, nas Configurações, e grupo nenhum
  precisa dele para existir (D78: pessoa física). O campo "Slug" virou
  "@ do grupo", com prefixo @ e uma linha dizendo que é o endereço na
  vitrine (feirinhatop.com/g/…), com o exemplo montado ao vivo; "Sem slug"
  na lista virou "Sem @ (defina nas Configurações do grupo)"; o editor de @
  do perfil trocou o placeholder "meu-slug" por "meu-arroba".
- **Grupo novo não conseguia enviar imagem (iPhone):** conta criada hoje,
  Safari no iOS 18. Diagnóstico pelos logs: nenhum upload chegou ao
  controller em dois dias, e a recusa do multer (tipo/extensão) era muda.
  Causa mais provável: foto HEIC — o logo do grupo e a foto de perfil
  mandavam o arquivo original, sem transcodificar, e o filtro do servidor
  recusa HEIC; o `sharp` deste servidor também não lê HEIC. Correção em
  três camadas: (1) logo e avatar passam pelo mesmo `comprimirParaUpload`
  das fotos de anúncio (HEIC vira JPEG, foto grande encolhe) e o seletor
  aceita `image/*`; (2) o filtro do servidor decide pelo tipo declarado e
  deixa a extensão em paz (foto transcodificada chega como `.heic` com tipo
  JPEG) e registra no log cada recusa com nome, tipo e tamanho; (3) a
  mensagem de "não consegui ler a imagem" explica o ajuste do iPhone.
  **Continuou falhando** — e o log mostrou que nenhum pedido chega ao
  servidor: o erro é no próprio telefone, antes de enviar. Duas frentes a
  mais: (4) todo envio de arquivo que não passava pela compressão
  (documento de identidade, documento de vendedor, comprovantes de Pix,
  reembolso, postagem e nota) agora passa pelo `prepararArquivoParaEnvio`
  (imagem → `comprimirParaUpload`; PDF segue como está), e os filtros de
  comprovante do servidor ganharam a mesma régua e o mesmo log; (5) o
  `comprimirParaUpload` ganhou um plano B: quando o `createImageBitmap`
  falha (Safari no iPhone com HEIC, ou sem suporte às opções de
  redimensionar), decodifica por `<img>` + canvas, que é o que o Safari
  sabe exibir. Erro de tamanho do multer também vai para o log agora.
  **Ainda falhou**, e continuava sem nenhum pedido no servidor. Como o erro
  é no telefone, o app passou a contar ao servidor o que deu errado
  (`reportarFalhaDeUpload` → `POST /auth/diagnostico/upload`, uma linha
  `[Upload][cliente]` no console: contexto, mensagem, nome/tipo/tamanho,
  navegador, página; nunca o arquivo). Ligado na compressão, no
  `api.postForm`, nos envios de comprovante e no logo do grupo. O portão de
  identidade mostra a mensagem real em vez de "Erro de conexão". Pendente:
  a pessoa tentar de novo — agora o motivo aparece no log. Também entrou
  um registro de requisições na API (`[req]`): uma linha por escrita e por
  resposta de erro, com rota, status, duração e usuário; leituras com 2xx
  ficam de fora. **Com ele, a tentativa dela apareceu: `POST /imagens 500`
  em 51 ms, sem nenhuma outra linha** — erro do parser do multipart
  (busboy), que não é MulterError nem tem status e morria mudo no tratador
  final. Reproduzido com corpo truncado ("Unexpected end of form") e sem
  boundary. Agora: o tratador final registra todo erro; esses dois viram
  400 com "o arquivo não chegou inteiro"; e o app lê o arquivo inteiro na
  memória antes de enviar (foto do iCloud não baixada, no iPhone, falha no
  meio da leitura — agora falha no telefone, com orientação, em vez de
  cortar o multipart).
- **Banco de dev:** migração aplicada no fim da sessão (a pedido: "a live
  db não está igual a criacao_das_tabelas.sql. Conserte isso");
  `check-schema-sql.sh` confirma "schema idêntico". Pendente: commit.

## 2026-11-05 — Um tipo só de produção: os últimos "planta" saem da tela

- **Conferência pedida pela operadora:** "Minha produção" e "Produção do
  grupo" ainda tinham dois tipos (planta e produto artesanal)? Não: desde
  11/10 (D60) a tela lista só produções, e em 26/10 as 24 plantas do banco
  de dev viraram produtos (zero planta viva hoje; 38 produções). O que
  sobrava era resquício de texto e código morto, não um segundo tipo.
- **Limpeza no front:** tooltip da aba e do menu dizia "Minhas plantas"
  (agora "Minha produção"); "vê esta planta" na visibilidade; aviso "a
  planta ou o produto"; o modal "Trazer para o grupo" tinha uma linha
  "N plantas"; o "trocar dono" de Finanças oferecia "Plantação · X" por
  planta da espécie (e gravava em `/auth/plantas/...`). A página de editar
  planta (`/plantas/:id`), sem link em lugar nenhum desde outubro, foi
  removida com a rota. Testes ajustados (GastosResumo, migração para o
  grupo, sub-abas); `vue-tsc` limpo.
- **Mesmo dia, segunda rodada ("faça o que ficou sobrando"): o esqueleto
  da planta sai da API e do banco (D84).** Removidos 30 rotas
  `/auth/plantas/*`, dois controladores, cinco serviços de planta, o
  serviço de migração planta → produto e o script dele, a votação de
  visibilidade por contribuidor (só a planta tinha), a coluna
  `planta_ou_semente_id` em atividade, lançamento financeiro e denúncia
  (o arco exclusivo da denúncia virou três alvos) e sete tabelas.
  `gastoService`, `migracaoGrupoService`, `producaoGrupoService`,
  `atividadeService`, `cardHistoricoService`, `resourceAuthService`,
  `denunciaService`, `userService` (exportação LGPD), `especieService`
  (popularidade = produções) e `especieUnificacaoService` ficaram sem
  o ramo de planta. Migração `migracao_2026-11-05_sem_planta.sql`
  aplicada no dev (zero dado vivo perdido), `criacao_das_tabelas.sql` e
  `tabelas_para_diagramas.sql` atualizados, `check-schema-sql.sh` idêntico.
  Testes da API reescritos para produto (grupoLens 53, migração, finanças,
  unificação de espécie, histórico); `seed-migracao-grupo.ts` convertido;
  `seed-marketplace.ts` apagado (morto desde a D60). Front: tipos sem
  `planta`, detalhe da atividade e seletor de proveniência do Mercado.
  Docs: ARCHITECTURE, ATIVIDADE_UNIFICADA, PERMISSOES_DE_GRUPO, EXPLICADOR,
  estudos 12 e 13.
- **Terceira rodada: a espécie sai (D85).** A operadora: "a parte que liga
  espécie ao produto é parte do sistema que está morto… a não ser que seja
  estritamente usado para o risco ZARC". Conferido que o ZARC lê só o
  próprio catálogo (as duas telas usam `/auth/zarc/*` por `zarc_crop_code`),
  saíram: 4 tabelas (`especie`, `especie_nome_popular`, `variedade`,
  `especie_unificacao`), 6 colunas (produção, anúncio, lançamento, horas),
  3 serviços e 1 controlador de espécie, 7 rotas de espécie/admin e a
  `/auth/zarc/avaliar`, a funcionalidade `planta_admin` com a aba "Admin de
  plantas" e o flag no login, 3 scripts, a linha de espécie em Finanças
  (API e front: lançamento, horas, histórico, mover, trocar dono) e os
  campos de espécie nos tipos do front. Migração
  `migracao_2026-11-05_sem_especie.sql` aplicada no dev (apagou 2
  lançamentos, 4 horas e 14 históricos de card de espécie — dado de teste;
  63 produções só perderam o vínculo), SQL canônico e diagrama idênticos ao
  banco. Testes: 13 suítes da API reescritas para produto (236 testes),
  `zarcService.test` por `zarcCropCode`, 8 suítes do front (fixture de
  Finanças vira linha de produto). Docs: EXPLICADOR §6.1, ARCHITECTURE,
  ATIVIDADE_UNIFICADA, PERMISSOES_DE_GRUPO, ZARC (nota de revisão),
  ONBOARDING.
- **Achado de passagem (pendente, anterior a hoje):** a suíte completa da
  API tem 5 arquivos que já falhavam antes desta limpeza e não tocam em
  planta: `produtoVendaResponsavelHistorico` e `grupoPessoaService`
  (esperam criar anúncio em nome de pessoa sem a marca de produtora
  autorizada, regra de 26/10), `notificacaoDestino` (URL de repasse ganhou
  `?face=meus&lote=`), `securityLogCleanupService` e `passwordHash` (a
  suíte nem sobe). 118 arquivos / 1880 testes passam. Atualizar esses
  cinco é tarefa de uma sessão curta.

## 2026-11-04 — "Já pode ir pro ar?" Pode; o que falta não é código

- A pergunta do dia: depois de consertar as notas de segurança, o sistema
  pode ir ao ar? Resposta, depois de reler as duas revisões, a lista de
  pendências e o estado da máquina: os achados que dependiam de código estão
  fechados. O que segura a onda 1 é operação: dois túneis `trycloudflare`
  ainda de pé (3000 e 5173), container da API em `development` com CORS
  permissivo, segredos não trocados (o do SightEngine em uso é o mesmo que
  vazou no log antigo), senha da conta admin, bucket privado ausente, túnel
  sem nome, Termos de 02/11 não publicados. O repositório do GitHub segue
  privado (conferido sem login).
- Entregue: `privado/ROTEIRO_IR_PRO_AR_ONDA_1.md`, roteiro de fim de semana
  em quatro blocos (tirar a API de dev da internet; trocar o que vazou;
  endereço fixo, bucket privado e frontend de produção; termos e trava de
  criar grupo), com o que dá para fazer sozinha e o que é melhor fazer em
  sessão. Estimativa: quatro a cinco sessões. Sem código hoje.
- **Decisão do dia (D83).** Depois de pesar "lançar este mês" contra
  "percorrer todas as jornadas antes", a operadora fixou: **primeiro
  deploy e código aberto em 10 de abril de 2027, ao meio-dia**. Medido
  pelo diário, outubro teve 27 dias de sessão e fechou 4 jornadas, porque
  cada uma levantou decisões de produto; com as decisões tomadas e o
  congelamento, uma a duas jornadas por semana é realista. Plano de trás
  para frente em `privado/PLANO_10_DE_ABRIL_2027.md` (definição de pronto,
  marcos por mês, painel de acompanhamento atualizado a cada sessão, regra
  de atraso: corta escopo, não mexe na data). O roteiro ganhou os blocos
  F (repasse: ALT-5 e jornadas D7, D9, D10, D11, perguntas ao contador e
  ao advogado) e G (repositório público e scan automático). O grupo com a
  amiga já roda sem repasse; o grupo das agricultoras com repasse começa
  em maio.

## 2026-11-03 — Sessão abandonada deixa de contar como ativa

- **O bug.** A operadora tinha 3 sessões em uso e o painel mostrava 5, com
  alerta de "sessões simultâneas de redes diferentes". As duas a mais eram do
  Chrome do celular, de 23/10, abertas pelo domínio do túnel antigo: o
  navegador nunca mais abriu o site, ninguém fez logout, e a sessão só
  morreria em 30 dias. Não havia regra de inatividade (comentário no código:
  "melhor UX para marketplace"), então "ativa" significava "não revogada e
  não expirada", mesmo sem uso há dez dias.
- **A regra nova.** Uma sessão é ativa se não foi revogada, não expirou e foi
  usada nos últimos 7 dias (`SESSION_INACTIVITY_DAYS`, mínimo 1). A cláusula
  vive num só lugar (`API/src/services/auth/sessaoAtiva.ts`) e é usada pela
  contagem do painel (geral e por usuário), pela lista de sessões ativas da
  administração, pelo limite de 5 por conta, pela lista de aparelhos do
  usuário e pelo detector de sessões simultâneas. A limpeza horária passa a
  revogar as abandonadas (razão `inactivity_timeout`, com `logout_time` em
  `sessao_detail`), e uma sessão ociosa que reaparece é revogada na hora,
  não apagada.
- **De quebra.** O limite de 5 contava sessões revogadas e, ao estourar,
  *apagava* a mais antiga (sumia da auditoria); agora conta só as ativas e
  revoga com razão `max_sessions`.
- **O alerta continua possível.** Com celular no 4G, PC em casa e PC em
  outra rede, são três faixas distintas, e a régua do alerta é três
  (`CONCURRENT_SESSION_MIN_NETWORKS`). Isso é o detector funcionando como
  foi desenhado, não o bug; para uma pessoa só com três redes, subir para 4
  é uma decisão de configuração, não de código.
- Testes: SessionThreatDetector, sessionService e accessGrant (158) passam.
  Documentação: explicador geral, catálogo de atividades suspeitas, README
  do threatDetection, explicação no painel e `.env.docker`.

**Atividade por sessão (mesmo dia, depois).** A operadora perguntou: "o
painel não deveria deixar filtrar por sessão, para ver tudo que o usuário
fez numa sessão, caso ela seja uma invasão?" Deveria, e o esquema já tinha
sido desenhado para isso: `user_activity_log.sessao_detail_id`. Só que o
middleware lia um campo da requisição que ninguém preenchia: 80 mil linhas
de atividade, zero com sessão. Entregue:

- `user_activity_log.sessao_id` (migração `migracao_2026-11-03_atividade_por_sessao.sql`,
  SQL canônico conferido pelo `check-schema-sql.sh`), gravado pelo
  middleware a partir de `req.sessionId`, que a autenticação já definia.
- Filtro `sessaoId` em `/admin/security/activity-logs`, com a sessão em cada
  linha da resposta e na visão de aparelho.
- No painel: campo "Id da sessão" e coluna "Sessão" na aba Logs de
  Atividade (clicável), botão "Atividade" em cada sessão da aba de acessos e
  em cada sessão do modal/diálogo do alerta de sessões simultâneas. O botão
  limpa os outros filtros, abre a janela de 30 dias (vida máxima de uma
  sessão) e fecha o alerta.
- Histórico anterior a 03/11 fica sem sessão (não há como recuperar com
  certeza); a tela avisa. Teste novo no `securityDashboard.test.ts` (41
  passam).

## 2026-11-01 — Fim da mensalidade; as contas do site abertas para consulta

- **Decisão do dia (D78).** Depois de uma longa conversa sobre estrutura
  (sem administrar empresa, sem cooperativa de desconhecidos, "o que eu
  quero com a feirinha é ver o sistema sendo usado por quem produz"), a
  operadora decidiu: o serviço é **gratuito**, custeado por doação, e a
  cobrança mensal sai do sistema de vez. Saíram a assinatura de quem vende
  (com comprovante e cobrança Pix), a conta da plataforma no Mercado Pago
  (cofre, webhook, Banco de Mentira), a afiliação ("vender a Feirinha" pelo
  link, contrato, cupom, aba Indicações, venda interna) e a tela
  `/financeiro` do admin. Migração aplicada no dev; `criacao_das_tabelas.sql`
  conferido; os docs da cobrança viraram histórico. O Pix manual dos pedidos,
  o quinhão do grupo e os repasses não mudam. A tela "Quanto custa vender" do
  onboarding agora diz: nada.
- **Prestação de contas (D79).** As finanças do grupo Feirinha Top (o grupo
  da plataforma) ficam abertas a qualquer pessoa logada, em **consulta**: um
  nível implícito, sem linha de acesso e sem convite — a página de
  configurações do grupo não lista ninguém a mais. Quem consulta vê a aba de
  Finanças com os lançamentos e totais (os gastos de uma pessoa do grupo
  aparecem como gastos do grupo) e as horas trabalhadas de todo o grupo no
  gráfico (a medida pública do trabalho, sem anotações), e nada mais: sem
  Pix, repasses, pessoas, comprovantes ou quem comprou (as fotos dos cards
  ficam: são as mesmas da vitrine). No seletor de lente há uma
  seção "Prestação de contas" com o grupo; nessa lente só existe a aba de
  Finanças. Testes: 14 na API (`consultaFinancas.test.ts`), 5 no front.
- **Queijo sem inspeção (D80).** "Posso ser processada se alguém vender
  queijo sem autorização?" A resposta virou código: o anúncio pergunta se o
  produto é de origem animal e, se for, exige o registro da inspeção
  sanitária (SIM, SIE, SIF ou selo ARTE), que aparece no card do produto para
  quem compra conferir. Vale na criação e na edição; produto comum não
  guarda registro. A Feirinha não inspeciona: registra a declaração. Teste
  na API (`registroSanitario.test.ts`); migração aplicada.
- **Linha do tempo da moderação (D81).** "A lei me obriga a inspecionar?"
  Não: obriga a agir quando avisada e a saber dizer o que fez. Agora cada
  decisão da moderação vira uma linha numa trilha que não se apaga (denúncia
  julgada, anúncio retirado, aviso, documento de identidade enviado,
  aprovado ou rejeitado), e a tela de Moderação ganhou "Linha do tempo" em
  cada denúncia e identidade: tudo que aconteceu com aquele anúncio ou
  aquela conta, em ordem, com quem e por quê, sem expor quem denunciou. Os
  três buracos de antes fecharam: a retirada pela moderação agora fica no
  histórico do anúncio; reenviar o documento não apaga a rejeição anterior;
  a suspensão e as autorizações entram na mesma lista. Testes: 5 na API, 2
  no front; migração aplicada.
- **Doação pelo Apoia.se (D82).** A conversa da noite foi sobre dinheiro:
  "preciso botar comprovante de tudo". Decidido: doação só de particulares
  (prefeitura e órgão público ficam de fora — dinheiro público não sai por
  doação; quando a etapa da prefeitura vier, ela hospeda a própria instância
  e a operadora atua como voluntária), por uma página no Apoia.se sem
  recompensas, de modo que o dado de quem doa fica lá e não aqui. No sistema
  entrou só o link: a env `LINK_DOACAO` vai no resumo de Finanças do grupo da
  plataforma, e a prestação de contas ganhou o aviso "A Feirinha é gratuita e
  se mantém por doação. Estas são as contas." com o botão "Apoiar pelo
  Apoia.se". Regra do livro-razão: um ganho por mês com o comprovante do
  repasse do Apoia.se (sem nome de doador), a taxa deles como gasto; nunca o
  comprovante Pix de uma doação direta na foto do lançamento, porque essas
  fotos são públicas. Testes: 3 na API, 3 no front.
- **Para a operadora fechar:** nova versão dos Termos de Uso e da Política
  de Privacidade (sem mensalidade, cupom, afiliação e Mercado Pago;
  responsável pessoa física; seção de doação voluntária, sem contrapartida,
  com o custo publicado, citando o Apoia.se como intermediário) — a versão
  de 26/10 ainda não publicada fica superada; criar a página no Apoia.se
  (CPF, sem recompensas) e pôr o link em `LINK_DOACAO` no `.env.docker`,
  recriando o container; lançar o repasse mensal do Apoia.se como ganho no
  livro-razão do grupo; incluir a rota de consulta no escopo do pentest.
- **Conversa do dia, sem código:** o e-mail à cooperativa (opinião: pedido
  claro faltando, links de túnel que morrem, repositório privado); o gasto
  do projeto nos 12 meses (a maior parte em ferramentas de IA, "é normal");
  CNPJ não é exigido para site gratuito, só para vender; doação é lícita e
  isenta de IR, com ITCMD estadual a conferir.

## 2026-11-02 — O repositório se prepara para ficar público: faxina, textos legais de 02/11 e o guia de instalação

- **Por que.** A conversa dos últimos dias fechou em três pontos: o sistema é
  um bem público que não vai render dinheiro enquanto a operadora estiver no
  banco; o que o projeto devolve nesses anos é currículo e reputação; e
  reputação exige repositório aberto, com o nome dela e sem nada de pessoa
  real dentro. Decidido: repositório novo, com histórico limpo, aberto sem
  anúncio até a onda 1. Antes dele, a faxina de hoje.
- **A varredura.** 204 documentos versionados (fora o código), 45 capturas
  de tela, 2 PDFs e os arquivos de exemplo foram passados por busca de
  e-mail, telefone, CPF/CNPJ, IP, túnel, segredo, nome de pessoa, valor em
  R$ e menção a banco/compliance/advogado. Resultado: nenhum segredo real;
  os e-mails, CPFs e CNPJs são todos de teste; os PDFs de nota são falsos e
  dizem isso; a captura conferida só tem contas de teste. Dado real achado e
  tirado: os dois e-mails da operadora em dois documentos, o nome da amiga
  (e o do grupo dela) no diário e no DECISION_LOG, o começo do e-mail dela
  numa entrada, o IP do Tailscale e da rede local num estudo, o gasto do
  projeto e as projeções de renda (D46, agora marcada como superada).
- **A pasta `privado/`** (no `.gitignore`), com a regra para as próximas
  sessões em `privado/LEIAME.md`: 144 arquivos saíram do repositório em sete
  grupos — pessoal (os dezesseis `ON_*`, conclusões, perspectiva, renda e
  carreira, planos de reunião), terceiros e estratégia (IDR, cooperativas,
  monetização, posicionamento, Instagram, análise jurídica da exposição,
  roadmap), segurança com itens abertos (revisões de 06/10 e 21/10,
  pendências de 12/09, achados, scan, pentest, auditoria do painel), infra
  desta instância (VPS, DigitalOcean, CI, tokens do GitHub, backup), estudos
  do curso, superados pela D78 (afiliação, cupom, cobrança, confirmação
  automática, textos legais antigos) e cerca de setenta resumos de sessão
  (`CAPTCHA_*`, `TURNSTILE_*`, `AUTO_ACTION_*`, planos de sprint executados).
  O `git status` mostra cada um como apagado.
- **Termos de Uso e Política de Privacidade, versão de 02/11/2026** (ainda
  não publicada). Escrita a partir de D78 a D82: gratuidade (Termos 1.3), a
  seção 10 virou "Gratuidade, doações e prestação de contas" (Apoia.se como
  terceiro que trata o dado de quem doa; nada de doador na plataforma;
  doação de órgão público recusada; doar não dá nada e não doar não tira
  nada); responsável pessoa física mantendo software livre (2.1, 11.1);
  registro da inspeção sanitária e responsabilidade pela regularidade do
  produto (5.4, D80); trilha da moderação (4.5, D81). Na Política: 3.8 virou
  "Doações e prestação de contas", saiu o Mercado Pago e o `?v=@` do
  navegador, entraram o registro sanitário (público, no anúncio) e as
  decisões da moderação (3.3, 5.7). `DATA_REDACAO` = 02/11/2026; o teste da
  página passa. Para publicar: `/admin/termos`, preencher nome, e-mail e
  cidade/UF.
- **Documentação curada.** `docs/README.md` reescrito como guia do
  repositório: o que é, como está organizado, como fazer funcionar em casa
  com Docker (senha do banco, os três `.env`, tabelas, e-mail), como pôr
  online de graça com os dois túneis da Cloudflare (qual endereço vai em
  qual arquivo e por quê), como ligar o login do Google (usuários de teste,
  origens autorizadas, política publicada — apontando para
  `LOGIN_COM_GOOGLE.md`), como dar os primeiros grants de administração por
  script e como rodar os testes. Um `README.md` curto na raiz aponta para
  ele. `EXPLICADOR_GERAL_DO_SISTEMA.md`: título "Feirinha Top", seção 1 sem
  a mensalidade, 7.7 virou "Gratuidade, doação e prestação de contas" (com o
  que a vitrine mostra de quem vende e o registro sanitário), 9 ganhou a
  trilha da moderação, 10 e 11 sem os documentos que saíram, catálogo das
  seções 13 e 14 só com o que ficou, pendências da seção 15 atualizadas.
  `frontend/exemplo.env.docker` ganhou `VITE_GOOGLE_CLIENT_ID`.
- **Banco de dados, no fim do dia.** A operadora rodou o
  `rebuild-db-from-schema.sh` no banco da dev e ele fechou limpo: o
  `criacao_das_tabelas.sql` está em dia. O `tabelas_para_diagramas.sql` foi
  regenerado do banco (estava com as 5 tabelas da mensalidade que saíram em
  01/11). A pasta `API/banco_de_dados/backup/` inteira passou para o
  `.gitignore` (o rebuild grava ali GBs de dados reais; as cópias antigas dos
  `.sql` saíram). As migrações ficam no repositório: são o caminho de subir de
  versão uma instância que já tem dados. O `docs/README.md` ganhou a seção "O
  banco de dados" explicando os três arquivos, o rebuild como prova de que o
  canônico está em dia e como regenerar o diagrama. A lista completa de
  pendências está em `privado/PENDENCIAS.md`.
- **O repositório público, montado** (fim do dia). Decisão: abrir logo, sem
  anunciar, porque é o que deixa o filho da organizadora rodar e o Livres
  ver. Feito: `API/dist/` saiu do git (o contêiner compila); `SECURITY.md`
  (como avisar de falha, sem issue pública) e `CONTRIBUTING.md` (o que uma
  mudança traz junto; o que não entra: cobrança, venda de dados, pessoa real
  em teste); as 45 capturas de `docs/acessos/` conferidas, só contas de
  teste; os workflows de deploy, os manifestos Kubernetes, os scripts de
  deploy e uma dúzia de scripts `fix-*` de sessões antigas foram para
  `privado/`; o CI ficou só com testes e auditoria; o modelo de VPS em
  `deploy/vps/` trocou o usuário e o domínio por `SEU-USUARIO`/`SEU-DOMINIO`.
  O repositório novo está em `../feirinha_top_publico`, 805 arquivos, 15 MB,
  um commit, histórico do zero; este repositório fica como arquivo privado.
  A varredura final do repositório novo achou o que a dos documentos não
  via: o nome completo e o @ da amiga e o grupo dela em três testes do app
  (viraram "Joana Artesã", `@joanarte`, "Ateliê Teste"; 39 testes passam), e
  em `API/scripts/create-admin.ts` o nome, o e-mail e **a senha** reais da
  conta admin, escritos no código desde o começo. Agora vêm de variáveis de
  ambiente (`ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASS`), e a senha dessa
  conta precisa ser trocada antes do push. Falta só criar o remoto no
  GitHub e dar o push — depois de trocar os segredos.
- **Para a operadora fechar antes de abrir o repositório:** trocar todos os
  segredos (pendente desde 21/10); publicar os textos de 02/11; criar a
  página no Apoia.se e preencher `LINK_DOACAO` e `GRUPO_PLATAFORMA_ID`;
  não versionar `API/dist/` nem `API/banco_de_dados/backup/rebuild-*/`;
  escrever um `SECURITY.md`; passar o olho nas 44 capturas restantes de
  `docs/acessos/`; e, no repositório novo, começar o histórico do zero,
  guardando este como arquivo privado.
- **Efeito colateral da faxina, corrigido.** O app abriu com erro
  `ENOENT … frontend/.vite-ssg-temp/lk0fw4omcw/vite.svg` no `style.css`.
  A pasta era resto de um build antigo do vite-ssg, estava versionada e
  foi movida para `privado/` hoje; o servidor de dev do contêiner, no ar
  havia dois dias, guardava em memória uma referência a ela (o Tailwind v4
  acumula o que já varreu). Pasta tirada do índice do git e posta no
  `.gitignore`; `docker restart frontend` resolveu.
- **Comprovante de repasse "dá erro" no celular, mas chega** (noite). Os
  dois envios da operadora, pelo Android via túnel, entraram com 200 no
  servidor e o mesmo arquivo ficou anexado em dobro ao lote: a moderação da
  imagem leva uns 8 s e a conexão do celular caiu antes de a resposta
  chegar; o app dizia "falha" e ela reenviava. Dois lados: (1) o servidor
  ignora o reenvio do mesmo arquivo (mesmo lote, mesma pessoa, mesmo
  tamanho e tipo, em 15 min, não recusado), descartando o upload novo;
  (2) o app, quando o upload cai na rede, recarrega a lista e compara a
  contagem — "chegou, não precisa reenviar" ou "falhou, confira a
  conexão". Testes: `grupoRepasseComprovante.test.ts` (+2) e
  `RepassesGrupo.test.ts` (+1). O comprovante duplicado de hoje continua no
  lote de teste; quem recebe pode marcá-lo como inválido no app.

## 2026-10-29 — Filtro de usuário nos logs de atividade do painel de segurança

- **Erro interno ao filtrar por usuário**, corrigido. As sugestões do campo
  devolvem e-mails, mas o servidor jogava o texto direto na coluna `uuid` e
  o Prisma rejeitava (P2023), dando 500 a cada letra digitada. Agora o filtro
  aceita o id **ou** o e-mail, inteiro ou um pedaço (`da` acha
  `da…@…`). A mesma correção vale para os logs suspeitos e para as ações
  automáticas, que tinham o mesmo problema
  (`securityDashboardService.usuarioIdsDoFiltro`).
- **CPF fora da vitrine** (31/10). O card do produto mostrava o CPF
  mascarado de quem vende como pessoa física (`***.456.789-**`). Com o nome
  ao lado, os 6 dígitos do meio deixam só 1.000 CPFs possíveis (os dois
  últimos são dígitos verificadores), e o card é lido por qualquer visitante
  ou robô. Agora a vitrine mostra só o perfil fiscal, o CNPJ (quando há) e o
  município; o CPF mascarado aparece só para quem comprou, no pedido ("Vendido
  por … · CPF ***…", campo `vendedor_documento_exibicao`, tirado do retrato
  fiscal da venda). A moderação continua vendo o CPF mascarado. A Política de
  Privacidade (versão de 26/10, ainda não publicada) diz isso no item 4.
- **CNPJ de MEI também fora da vitrine** (31/10). MEI é pessoa física: a
  consulta pública do CNPJ na Receita devolve o nome, o endereço (quase
  sempre a casa) e, nos MEIs antigos, o CPF inteiro na razão social. O card
  mostra o CNPJ só de empresa e de grupo que não é MEI; o do MEI vai inteiro
  no pedido, para quem comprou, e a moderação continua vendo
  (`fetchIdentidadesPublicas(..., { moderacao })`).
- **Card sem rótulo de perfil fiscal** (31/10). Saíram "sem nota fiscal",
  "MEI", "produtor rural (IE)" e "emite nota fiscal": os dois do meio expunham
  a situação fiscal de uma pessoa física, e "emite nota fiscal" soava como
  promessa que a Feirinha não garante (há dispensas). A linha fica "{CNPJ de
  empresa} · {município}"; se a venda tem nota, diz o bloco "Nota fiscal" do
  pedido, calculado venda a venda.
- **CNPJ de empresa fica no card** (decisão de 31/10). CNPJ de pessoa
  jurídica não é dado pessoal (a LGPD não alcança), e o Decreto 7.962/2013
  (art. 2º) pede a identificação de quem fornece em local de destaque.
  Pendente: confirmar com o advogado como o decreto se aplica à vendedora de
  um marketplace.
- **Rolar a vitrine não abre mais produto por engano** (31/10). Encostar o
  dedo para parar uma rolagem com impulso contava como toque na foto do card
  (o detector por pointerdown/pointerup só olha se o dedo se moveu na tela, e
  quem se moveu foi a página). Agora o toque é descartado se a tela estava
  rolando quando o dedo encostou ou rolou enquanto ele estava lá
  (`utils/toqueSemRolagem.ts`, um listener de scroll em captura; 150 ms de
  sossego). Vale para a foto, o slide de produção e o título do card.
- **"Ver produção" virou "Clique para ver a produção"** no slide de produção
  do card (31/10), com a ajuda em Produção acompanhando.
- **A conta raiz da plataforma não edita mais a produção dos outros** (31/10,
  achado da jornada). "Clique para ver a produção" abria a produção de outro
  grupo com lápis, lixeira e "+ foto" para quem não é do grupo. A API já
  exigia `producao / gerenciar` do grupo dono, mas tinha um atalho para a
  conta com `seguranca / gerenciar` (a administradora da plataforma, hoje só
  uma). Administrar a plataforma não é licença para mexer no registro de
  produção alheio: o atalho saiu de gerenciar (editar, excluir, fotos,
  anotações, horas, visibilidade) e ficou só em ver, que a moderação precisa
  (`ResourceAuthService.canManageRow`, `GrupoAuthService.hasGrupoGrant` com
  `semRaiz`). O front ficou estrito: só com `pode_gerenciar: true` vindo da
  API os controles aparecem; sem o campo (lista, endpoint público) nada
  aparece. Teste novo na API (`resourceAuthSemRaiz.test.ts`): criadora e
  membro com gerenciar editam; quem só vê, quem é de fora e a raiz tomam
  403 e o registro fica intacto.
- **Card da produção: descrição abaixo da foto** (31/10), a mesma ordem do
  card do anúncio (primeiro se vê, depois se lê).
- **Um só glifo para produção** (31/10): a planta no solo de "Minha
  produção" aparece no título do card da produção e no slide "Clique para
  ver a produção" do anúncio, no lugar da folha.
- **O perfil só mostra o grupo (e os anúncios feitos pelo grupo) com a
  autorização da pessoa** (31/10, achado da jornada + decisão). O perfil
  público listava todo anúncio do grupo cadastrado pela pessoa (o anúncio do
  grupo guarda como vendedor quem o digitou) e derivava "grupos desta pessoa"
  desses anúncios, mesmo com o perfil privado, com o argumento circular de
  que "a associação já era pública". A associação pessoa↔grupo é dado
  pessoal; o vendedor de direito do anúncio do grupo é o grupo (CNPJ na nota,
  repasse, regras dele). Agora há uma autorização por pessoa,
  `usuario.perfil_mostra_grupos`, desligada por padrão (interruptor "Grupos"
  em Configurações, ao lado de Público/Privado, salva na hora). Sem ela,
  `/u/<slug>` lista só anúncios pessoais e nenhum grupo, e o diretório de
  usuários também não mostra grupos; com ela, entram os anúncios feitos pelo
  grupo e os grupos de que participa (estes ainda sob o perfil público). A
  vitrine do grupo não depende disso. Migração
  `migracao_2026-10-31_perfil_mostra_grupos.sql`, `criacao_das_tabelas.sql`
  conferido pelo check-schema. Testes: suíte de usuário ajustada (público sem
  autorização = sem grupos; autorização sem público = sem grupos; tirar a
  autorização esconde de novo) e caso novo no marketplace (anúncio do grupo
  só entra na prateleira pessoal com a autorização). A falha conhecida em
  `grupoPessoaService.test.ts › helpers de responsável` continua a mesma de
  antes (depende da ordem dos testes), não é desta mudança.
- **O gasto não pendura mais em produção (D75, 31/10).** Decisão da
  operadora depois de percorrer a jornada de finanças: "vincular gasto com
  produção é overengineering, mas a parte de gastos na aba de Finanças é
  essencial". Saíram o "+ gasto" de dentro do card de produção e o seletor
  "Atividade" do "+ gasto" do card de Finanças (que escolhia uma produção ou
  criava uma nova). O gasto do card vai sempre para o produto/planta do
  card; o "+ ganho" e as horas trabalhadas não mudaram. Na mesma sessão a
  operadora pediu o motor fora também: saíram da API as rotas e o CRUD de
  gasto por produção, o restore dessa forma, os "processos" do resumo e os
  gastos da produção de origem no quinhão (o quinhão vira o saldo da
  pessoa); gasto manual com `atividade_id` passa a ser recusado (o ganho
  continua marcando o lote vendido); "mover despesas" perde o destino
  "produção dentro do card". As 49 linhas já gravadas no dev (todas de
  teste) foram apagadas de vez pela migração
  `migracao_2026-10-31_sem_gasto_por_producao.sql`, fotos em cascata. No
  front saíram `GastosSection.vue`, os drawers de gasto por produção, o
  modal "Editar gasto", a lixeira de gastos e as barras de gasto/saldo da
  face "minhas". As colunas `atividade_id` e `planta_ou_semente_id` ficam
  (ganho e migrações de produção ainda as usam). Testes: API (gastoService
  reescrito, ledgerUnificado, grupoLens, moverGastos, producaoDoAnuncio e 7
  suítes vizinhas verdes); front (376 testes verdes, 3 suítes de Finanças
  reescritas). Detalhe no adendo do D75.
- **Produtora em azul na vitrine do grupo (31/10).** No card de produto o
  nome de quem produz é branco e o nome do grupo é azul `info` (o mesmo do
  botão Compartilhar): o azul marca o toque que leva a outro perfil. Na
  vitrine do próprio grupo o nome do grupo já ficava branco (é o título da
  página) e o card não tinha nada azul, embora o toque na produtora
  levasse ao perfil dela. Agora, quando o card está na vitrine do grupo
  (`grupo-da-pagina`), a produtora com perfil fica no azul do Compartilhar;
  sem perfil (produtora sem conta) continua branca. Mercado e outras
  páginas não mudam. Os cards de membro da metade "Membros" já usavam o
  mesmo tom (`--cor-link` = azul `info` do tema escuro). Testes: 3 novos
  em `CadastroFiscalForm.test.ts` (bloco do card), montados sob o tema
  escuro para ler a cor real; suítes de GrupoPerfil/GrupoPublico verdes.
- **Quem assina a produção do grupo depende de quem vê (D76, 31/10).** A
  operadora perguntou se o `@` de quem postou cada foto/anotação no card
  "ver a produção" é invasão de privacidade ou reconhecimento do esforço.
  É os dois: dentro do grupo é reconhecimento e responsabilidade; fora, o
  `@` do membro vazava pelo card do grupo para qualquer visitante, com
  link para o perfil, mesmo com perfil privado ou "mostrar grupos"
  desligado. Regra nova, dois públicos: de dentro (dona, raiz, membro com
  `producao / visualizar` — incluído de propósito, é quem mais quer saber
  quem tornou pública a produção com a foto dele) vê a pessoa em todas as
  chips, inclusive "quem definiu a visibilidade"; de fora vê o GRUPO, nome
  e logo com link para a vitrine, como autor da produção, das fotos e das
  anotações, e a chip de visibilidade some. O teste pegou um vazamento a
  mais: o `created_by` cru da produção e das anotações, que tem rota
  pública por id — agora sai `null` para quem é de fora. Produção pessoal
  não muda. API: `ResourceAuthService.isInsider`, `atividadeAutor.ts`,
  `toGrupoChip`; front: `UserChip` desenha o grupo (logo + nome, `/g/`).
  Testes: 3 novos em `resourceAuthSemRaiz.test.ts` (de dentro × de fora ×
  pessoal), 2 em `AtividadeDetailView.test.ts`; grupoLens, gastoService,
  producaoDoAnuncio e imageModeration verdes. Ao vivo no container, o
  visitante deslogado recebe "Feirinha Da Esquina" com logo e nenhum id de
  pessoa. A suíte inteira do front acusava
  `GastosResumo.cardDescricaoHoras` (face "minhas", R$/h): era timeout de
  5 s sob a carga da suíte completa (o arquivo leva ~15 s ali e passa
  sozinho), não a mudança; o teste ganhou 20 s de folga e a suíte fechou
  verde, 381 testes.
- **Horas trabalhadas desvinculadas da produção (D77, 31/10).** Depois da
  pergunta sobre autorização das rotas do card, a operadora decidiu:
  "vincular as horas a uma atividade cadastrada na parte de produção é
  overengineering", mesma régua do gasto (D75), mantendo as horas nas abas
  de Finanças. API: saíram `GET/POST /auth/atividades/:id/horas`, o
  `horas` na criação da atividade, o `atividade_id` em `POST/PUT
  /auth/gastos/horas` (e o seu desvio por produção), o `atividade` dentro
  de `registros_horas`, os campos `horas`/`registros_horas` do detalhe e
  da lista; o histórico do card das horas usa só o card. Migração
  `migracao_2026-10-31_sem_hora_por_producao.sql` zera `atividade_id` (1
  linha no dev, que já tinha card; a coluna fica). Front: o card de
  produção perdeu a seção de horas inteira; em Finanças saíram o seletor
  "Atividade" do "+ hr trabalhada", o link "Produção · data" no item e a
  consulta a `/auth/gastos/alvos` que o alimentava; o gráfico de horas por
  dia e o R$/h não mudaram. Compartilhar/migrar planta não leva horas
  (nunca houve coluna de planta); as do produto artesanal acompanham.
  Testes: API 73 verdes em 5 suítes (gastoService e grupoLens reescritos,
  migracaoGrupo, horasNoAnuncio, horarioEHistorico); front 377 verdes
  (AtividadeDetailView, GastosResumo e cardDescricaoHoras reescritos).
- **Nenhum modal fecha ao tocar fora (31/10).** Ao preencher o "+ hr
  trabalhada", um toque fora do modal fechava tudo e perdia o que estava
  digitado. A operadora pediu o mesmo para todos os modais: os 99
  `n-modal` do front ganharam `:mask-closable="false"` (91 não tinham o
  prop; 8 fechavam fora só quando não estavam salvando, e agora nunca).
  Cada um continua fechando pelo X do card, pelo Cancelar/Fechar ou pelo
  Esc; conferi um a um os 25 sem `preset="card"`, todos têm botão
  próprio. Drawers e diálogos de confirmação (`useDialog`) não mudaram.
  Suíte do front verde, 377 testes.
- **Arrastar para a aba Perfil sob a lente caía em "Meus grupos" (31/10).**
  Com a lente no Feirinha Top, o arrasto do Mercado/Produção para a aba da
  esquerda mostrava a lista de escolher grupo, com o grupo já escolhido, e
  o arrasto seguinte não saía dali. Causa: o TopMenu pousava nas rotas
  PESSOAIS da faixa (`grupos` / `perfil`), que montam `AtualizarPerfil`
  com a lista "Meus grupos" e só depois redirecionam ao grupo — e o
  redirecionamento esperava o guard `grupoScoped` consultar `/auth/grupos`
  na API, segundos no celular; enquanto isso a faixa pessoal (Grupos | Meu
  perfil) ainda capturava o arrasto. Três correções: (1) `pousoDaAba` em
  `utils/subabas.ts` — sob a lente a aba Perfil pousa direto na rota do
  grupo com o id da lente (vitrine entrando pela esquerda, Configurações
  pela direita), e o TopMenu usa isso no arrasto e no prefetch; (2)
  `AtualizarPerfil` sob a lente não desenha nada (nem a lista) e não
  registra a faixa de arrasto — o gesto passa ao TopMenu; (3) o guard
  `grupoScoped` não consulta a API quando a lente já é aquele grupo (o
  TopMenu valida o contexto ao montar). Testes: `pousoDaAba` em
  `subabas.test.ts` (3), `AtualizarPerfil.lente.test.ts` novo (2: chegar
  em `grupos` e em `meu-perfil` sob a lente redireciona, sem a lista
  aparecer). Suíte do front verde, 382 testes.

## 2026-10-27 — Vendas feitas ganha o toggle "todas × pendentes"; o histórico de entregas vira um dropdown por entregador
`sem commit ainda` · front (`Mercado.vue`)

- **Toggle "todas × pendentes" em Vendas feitas.** Pedido da operadora. O
  contador "4 vendas · R$ 266,00 no recorte" virou dois botões no mesmo
  estilo dos botões de período (7 dias / 30 dias / Tudo): o da esquerda,
  aceso por padrão ao abrir, conta só as pendentes ("4 pendentes / R$ …
  no recorte"); o da direita, todas as vendas do recorte ("4 vendas /
  R$ … no recorte"). O botão aceso é o que a lista mostra. Acima dos chips
  de status entrou o título "Estados da compra"; o bloco da planilha CSV
  ficou centrado, com o botão embaixo dos dizeres.
  Pendente = comprovante já enviado e a venda ainda não chegou ao fim:
  nem entregue, nem cancelada, nem reembolsada (devolução solicitada
  conta, porque está esperando o reembolso). O recorte é o mesmo dos
  chips: período + status. Uma primeira versão com um título acima dos
  chips foi apagada no mesmo dia a pedido dela.
- **Histórico de entregas: as entregas ficam dentro do card de quem
  entregou.** Pedido da operadora. Antes havia os cards de resumo por
  entregador, uma fileira de chips "Todos os entregadores" e a lista
  solta de todas as entregas embaixo. Agora cada card de entregador é um
  dropdown: tocar no nome abre as entregas daquela pessoa, uma gaveta por
  entrega no mesmo estilo dos gastos e ganhos dos cards de Finanças
  (etiqueta colorida do tipo de entrega, nome de quem comprou, data, e o
  valor à direita em vermelho — frete do Delivery a repassar ou o pago nos
  Correios). Abrir a gaveta mostra os mesmos blocos de antes (tipo, valor,
  endereço, rastreio, itens, histórico da entrega, comprovante dos
  Correios). Os chips de tipo de entrega e de "quem pagou a postagem"
  continuam filtrando o que aparece dentro de cada card; os chips de
  entregador saíram (ficaram redundantes). O Back do celular fecha as
  gavetas e os cards abertos antes de sair da aba, como antes.
- **Filtros de período: o dia escolhido era "um dia antes".** Pedido da
  operadora. Duas causas, as duas consertadas:
  1. *Servidor (Finanças).* O recorte `from`/`to` lia `2026-10-27` como
     meia-noite de Londres (21:00 do dia 26 no Brasil) e o fim do dia no
     relógio do servidor (UTC). Uma venda paga às 22:00 do dia 26 aparecia
     no dia 27. Agora o recorte conta **dias do calendário do Brasil**
     (`utils/diaBrasilia.ts`): instante real (`paid_at`, `created_at`) vira o
     dia no relógio de Brasília; data de calendário (`@db.Date`, gasto com
     data, horas) vira o dia escrito; as duas pontas são inclusivas. Vale
     para o resumo, a visão Comissão e Minha parte. Teste
     `tests/utils/diaBrasilia.test.ts`.
  2. *Telas.* O seletor de data devolve o dia tocado **com a hora de agora**
     quando o campo estava vazio (depois de "Tudo" ou de limpar). "Início =
     27/10" montado às 17:30 cortava a manhã do dia 27. Todo seletor de
     período (Compras, Vendas, Histórico de entregas, Finanças, Gastos,
     Repasses, Visitas da vitrine, Produção) agora leva o valor para a
     meia-noite local (`utils/dia.ts`). Os botões 7 dias / 30 dias / Tudo já
     estavam certos (hoje inclusive, contando para trás).
  3. *Vendas feitas.* Era a causa do print da operadora: o período filtrava
     pela data da **última alteração** do pedido (baixa, entrega,
     reembolso…), mas o card mostra a data **do pedido**. Filtrar 27/10
     trazia vendas escritas "26/10" que só tinham sido entregues ou
     reembolsadas no dia 27. Agora o período usa a data do pedido, a
     mesma do card e a mesma de Minhas compras.
  - De quebra, o teste `gastoResumoComissao` voltou a passar: faltava
    marcar as pessoas como produtoras autorizadas (regra de ontem).
- **Gráfico de horas trabalhadas (Finanças): "editar" na lista do dia e
  arrastar para trocar de semana.** Pedido da operadora. Tocar numa barra
  abre os registros do dia; cada registro agora tem **editar**, que abre o
  mesmo formulário de horas de Finanças já preenchido (a API passou a
  devolver o alvo — espécie / produto / anúncio / atividade — e a data no
  `GET /auth/gastos/horas/periodo`). E o gráfico aceita arrastar para o
  lado: para a esquerda vai para a próxima semana, para a direita volta;
  toque curto continua abrindo o dia e o arrasto vertical continua rolando
  a página. Botões ‹ › seguem funcionando. Testes no componente. Na
  primeira tentativa o arrasto não chegava ao gráfico: o motor de arrastar
  entre abas (`swipePager.ts`) captura todo arrasto horizontal da página;
  o gráfico ganhou `data-no-swipe`, que é como esse motor cede o gesto.
  Depois, a animação: as colunas seguem o dedo (com um pouco de
  resistência e esmaecendo), ao soltar além de 40px deslizam para fora e a
  semana nova entra pelo outro lado; aquém disso voltam de mola. Os botões
  ‹ › fazem a mesma animação. Movimento reduzido = troca seca. Na lista do
  dia, o "editar" virou o mesmo lápis amarelo da lista de horas de
  Finanças, e ao lado entrou a lixeira vermelha, que abre o modal de
  confirmação já existente antes de apagar o registro. E o dia tocado no
  gráfico passou a mandar em dois lugares: vira o filtro de período do
  cabeçalho (Início = Fim = o dia) e é a data pré-selecionada de uma hora
  trabalhada nova ("+ hr trabalhada", geral ou do card). O caminho de
  volta também vale: filtro de um dia só já abre esse dia tocado no gráfico.
- **Finanças: o filtro de período foi para a faixa fixa do topo.** Pedido da
  operadora. Os botões 7 dias / 30 dias / Tudo e os dois seletores de data
  ficam logo abaixo do título "Minhas finanças" / "Finanças do grupo" e se
  comportam como ele: não rolam com a página. Mesmo mecanismo do título
  (teleport para um slot novo da casca, `#app-filtro-slot` em App.vue). O
  filtro "De quem é" ficou na página, como primeiro item, para a faixa
  não crescer demais no celular.
- **Um só "+ foto" / "+ comprovante" no app inteiro.** Pedido da operadora:
  todos os botões de adicionar foto ou comprovante ficam centrados e no
  estilo do card de produto da aba Produção — botão laranja com a câmera e
  o rótulo em negrito. Virou o componente `BotaoAdicionarFoto.vue` (com o
  input de arquivo dentro, ou só clique para quem abre o próprio seletor)
  e substituiu as versões soltas: formulários de produção, atividade e
  produto; "+ foto" do card em Finanças e dos anúncios (novo e edição);
  "+ comprovante" dos gastos e lançamentos (formulários e o link azul
  dentro das gavetas); comprovante dos Correios e do reembolso. O gráfico
  de horas ganhou 3px de folga para a borda azul do dia tocado não ser
  cortada em cima.
- **Diagnóstico de "fiz uma compra e não recebi a notificação".** O aviso
  do sininho foi gerado (para a operadora e para a produtora); o push não
  saiu porque o celular da operadora não tem assinatura de push registrada
  — ela só é criada pelo convite "Ativar avisos" em Vendas feitas, por
  endereço, e cada túnel novo do trycloudflare é um endereço novo. Sem
  mudança de código.

## 2026-10-26 — Venda pelo grupo: quem pede precisa estar identificado; a moderação vê os dados antes de aprovar; consulta pública do CNPJ; "sem repasse" para MEI; produtora autorizada por pessoa
`sem commit ainda` · back (`grupoVendedorAutorizacaoService.ts`, `identidadeService.ts`, `cnpjConsultaService.ts`, `grupoService.ts`, `grupoPessoaService.ts`, `grupoMemberService.ts`, `grupoRepasseService.ts`, `produtoVendaService.ts`, `utils/repasseCiclo.ts`, testes) · front (`Moderacao.vue`, `AtualizarGrupo.vue`, `Mercado.vue`, `ResponsavelSelect.vue`, `RepassePoliticaInfo.vue`, `stores/GrupoPessoas.ts`, testes) · banco (`grupo.repasse_ciclo = 'nenhum'`, `grupo_pessoa.produtora_autorizada`; `migracao_2026-10-26_sem_repasse_mei_e_produtora_autorizada.sql`)

- **"Sem repasse" para grupo MEI.** Pedido da operadora. Um grupo que é um
  MEI tem uma conta só: todo o dinheiro das vendas já cai nela, e não existe
  quinhão a repassar. Nas Configurações do grupo, o seletor do ciclo ganhou
  a opção **"Sem repasse (MEI)"**, que só aparece com cadastro fiscal MEI e
  grava na hora (não tem dia). O servidor só aceita com MEI e com **no
  máximo uma** pessoa marcada como produtora (é na conta dela que tudo
  cai). Com "sem repasse" o grupo publica anúncios sem dia de repasse, não
  há pendência, vencimento nem bloqueio por atraso, e o "i" do repasse
  explica. Se o cadastro fiscal deixar de ser MEI, o grupo volta a precisar
  de um dia de repasse para anunciar (o servidor confere na hora de
  publicar). Banco: `repasse_ciclo` aceita `'nenhum'` (constraint refeita).
- **Produtora autorizada, pessoa a pessoa.** Pedido da operadora. Em
  Configurações do grupo → Pessoas, cada membro (com ou sem conta) tem a
  caixa **"Pode ser produtora em anúncios"**. Só quem está marcada pode ser
  vinculada como produtora de um produto à venda — na escolha explícita, no
  "automático" (herdado da produção ou de quem anuncia) e na troca de
  responsável; o servidor recusa as outras com uma mensagem que diz onde
  marcar. O seletor "De quem é" do anúncio só lista as marcadas. Planta,
  produção e gasto continuam aceitando qualquer pessoa. Com "sem repasse"
  só uma pode estar marcada, e marcar a segunda é recusado nomeando a
  atual. Banco: `grupo_pessoa.produtora_autorizada` (default false), com
  backfill de quem já era responsável de algum anúncio (5 pessoas na dev).
  Todo membro com conta passou a vir no quadro com o `pessoa_id` da própria
  linha (antes só as sem conta).
- **"Vincular produção" de volta no "+ Anunciar produto".** Pedido da
  operadora: uma produção pode estar em vários anúncios, e desde 20/10 o
  único caminho para vincular na criação era vir do card da produção (ou
  vincular depois, pelo ícone do card do anúncio). O seletor múltiplo de
  plantios/colheitas/fabricações voltou ao modal de cadastro, igual ao do
  "Vincular produção" do card, com o 👁 Ver de cada escolhida; vindo do card
  da produção, já chega preenchido e dá para somar outras. O "Automático"
  do "De quem é" volta a herdar a dona da produção vinculada. O servidor
  nunca deixou de aceitar `atividade_ids` na criação.
- **Só produção do mesmo dono entra no anúncio.** Pedido da operadora.
  Anúncio do grupo só vincula produção daquele grupo; anúncio pessoal só
  produção pessoal (fora de grupo). A lista da tela já vinha particionada
  pela lente, mas o servidor só conferia se a pessoa *gerenciava* a
  produção — quem gerencia dois grupos conseguiria cruzar. Agora
  `linkProvenance` compara o `grupo_id` de cada produção com o dono da venda
  (criação e edição) e recusa com mensagem clara; o modal diz "só produções
  deste grupo". Teste em `marketplaceService.test.ts`.
  Depois, a operadora ainda via produção "de fora" no seletor do NIP
  Artes: a lista de produções fica guardada no navegador entre recargas
  (`persistRef`), e trocar de lente recarrega a página — a lista da lente
  anterior aparecia até a nova chegar (ou ficava, se a busca falhasse).
  Agora cada produção guarda o grupo dela e o seletor só oferece as da
  lente atual. Mas tomate e batata-doce continuaram aparecendo — e a
  operadora tinha razão: não são produção do NIP. São **plantas**
  (planta_ou_semente) cadastradas no grupo em setembro, antes da
  unificação da produção (11/10), que tirou a lista de plantas da tela de
  Produção. A tabela ficou; nenhuma tela lista plantas; mas as produções
  penduradas nelas saíam no seletor do anúncio — fantasmas que ninguém
  consegue abrir, devolver ou excluir pelo app. O seletor agora só oferece
  produção pendurada num produto (a que tem card em Produção). No banco
  ainda há 25 plantas vivas: 3 no NIP (2 tomates, batata-doce), o resto é
  seed/demonstração (Feirinha da Esquina, Rede de Sementes, contas de
  teste) e 2 da seed de migração de 24/10. A operadora perguntou: "as
  plantas não deveriam ter virado produção?" — sim, era o pedaço que faltou
  na unificação de 11/10.
- **Plantas → produtos: a unificação terminada.** `PlantaParaProdutoService`
  (`services/producao/`) converte cada planta num produto com o **mesmo id**
  (nada que apontava para ela se perde): nomes, descrições, fotos e trocas
  de visibilidade copiados com autoria e data; produções e lançamentos
  financeiros passam a pendurar no produto, e a espécie/variedade da planta
  fica gravada na produção que não as tinha; o histórico do card muda só o
  tipo; a planta fica marcada como excluída (a tabela não cai agora —
  aposentar o código de plantas, 19 arquivos no servidor, fica para depois,
  aos poucos). Idempotente. Script
  `scripts/migrar-plantas-para-produtos.ts` (o container de dev não tem
  ts-node: o cabeçalho traz o `node` direto sobre o compilado); rodado na
  dev: as 24 plantas viraram produtos (os 2 tomates e a batata-doce do NIP
  agora são cards de Produção do grupo, que a operadora pode devolver ou
  excluir pelo app). Teste `plantaParaProduto.test.ts` (migra só os ids
  pedidos — outras suítes criam plantas ao mesmo tempo). Em produção não há
  plantas ainda; o script fica para o primeiro boot, por segurança.
- **O card do anúncio de grupo mostra a produtora, não quem publicou.**
  Achado na jornada: a operadora anunciou o "Brinco" pelo grupo com a
  amiga como produtora, e o card na feirinha e na vitrine do grupo
  mostrava a operadora. O banco estava certo (responsável = a produtora, gravado na
  criação); o `ProdutoCard` desenhava `vendedor` (quem apertou publicar). A
  gestora publica em nome de todas; o repasse segue a produtora — é ela
  que aparece. Agora: anúncio de grupo → a produtora responsável (com link
  para o perfil dela, se tiver conta); "do grupo" → o próprio grupo;
  anúncio pessoal → quem publicou, como sempre. Teste no card.
  Em seguida a operadora editou o Brinco para ficar "no nome do grupo" e o
  card voltou a mostrar a operadora: na edição, "sem produtora" caía na regra de
  20/10 "volta a quem publicou", que ignorava a marca de produtora (a operadora
  não tem) e o que a pessoa quis dizer. Regra nova, nos três caminhos
  (criar, editar, trocar dono): produtora escolhida à mão sem a marca →
  erro; sem produtora ("automático") → quem publicou **só se** for
  produtora marcada, senão o anúncio fica **do grupo** — a gestora publica
  em nome do grupo e não vira dona por acidente. O Brinco foi corrigido
  pelo serviço (histórico guardado). Rótulos do "De quem é" na edição
  passaram a dizer isso. Teste na suíte `semRepasseProdutora` (cria
  anúncio de grupo com e sem a marca; edição sem pessoa fica do grupo).
- **Etiquetas de produto (categorias) nos anúncios e em Finanças.** Pedido
  da operadora. Nomes livres ("doces", "artesanato", "horta"), do dono da
  venda (as do grupo só valem no grupo; as pessoais, só fora), sem
  repetição por caixa/espaços, até 10 por anúncio. Entram no "+ Anunciar
  produto" e no editar, com as já existentes como sugestão de um toque. Em
  Finanças, o card do anúncio mostra as suas como chips (lápis edita no
  lugar, quem gerencia produtos), e nasce a seção **"Por etiqueta"**: um
  card por categoria somando ganhos, gastos e saldo dos anúncios que a
  têm (um anúncio com duas etiquetas conta nas duas); tocar o card ou o
  chip filtra a lista para aquela etiqueta. Etiqueta que ficou sem anúncio
  some sozinha. Banco: `produto_tag` e `produto_venda_tag`
  (`migracao_2026-10-26_etiquetas_de_produto.sql`, aplicada na dev;
  canônico conferido). API: `tagProdutoService.ts`, `tags` no criar/editar
  anúncio, `PUT /auth/produtos/:id/tags`, `GET /auth/tags`; o resumo de
  Finanças leva `tags` na linha do anúncio. Testes: 4 no servidor, 1 em
  Finanças.
  Logo depois a operadora disse "as tags não aparecem": conferido com os
  dados do NIP, o card de Finanças é quase sempre a linha do **produto**
  (anúncio vinculado a uma produção não vira linha própria), e eu tinha
  posto as etiquetas só na linha de anúncio solto. Segunda rodada: a
  etiqueta também pendura no **produto** (`produto_artesanal_tag`,
  `migracao_2026-10-26_etiquetas_no_produto_artesanal.sql`, mesma tabela
  de etiquetas); a linha de Finanças mostra a **união** das do produto e
  dos anúncios atrás dele (`tags`), e o lápis edita as do próprio card
  (`tags_proprias`: do produto na linha de produto, do anúncio na de
  anúncio; `PUT /auth/produtos-artesanais/:id/tags`, gate
  produto_artesanal/gerenciar). Em "Nossos anúncios", cada card mostra as
  etiquetas sob o título com um lápis que abre um modal para adicionar ou
  tirar, sem passar pelo editar. Etiqueta órfã só some quando sai de todos
  os anúncios E produtos. DBML regenerado.
  Terceira rodada, a pedido: o card da etiqueta ficou **igual ao card de
  produto** — dono no topo (o grupo, sob a lente; você, fora), carrossel
  com as fotos somadas dos cards da etiqueta (até 8), nome, barras e
  totais de gastos/saldo/ganhos — e a seção virou uma **visão**: dois
  botões acima de Gastos/Saldo/Ganhos, "Por produto/atividade" e "Por
  etiqueta", trocando a lista inteira; os cards de etiqueta obedecem à
  mesma ordenação. "Ver os produtos desta etiqueta" volta à lista
  filtrada; "ver tudo" desfaz.
- **`tabelas_para_diagramas.sql` ganhou gerador.** Pedido da operadora de
  atualizar o canônico (já estava, conferido pelo script) e o DBML do
  dbdiagram, que estava um mês atrasado (14 tabelas faltando, 4 que já não
  existiam) e era mantido à mão. Agora
  `scripts/gerar-tabelas-para-diagramas.py` lê o banco vivo e escreve o
  arquivo no mesmo formato: cores por família (as que cada tabela já
  tinha; tabela nova herda pelo nome), nota da tabela (COMMENT do banco +
  CHECKs limpos) e de cada coluna (COMMENT ON COLUMN; sem ele, a nota que
  estava escrita à mão continua), [pk]/[not null, default]/[unique]/[ref],
  e o bloco de índices com "Parcial: WHERE …" e "ordem: … DESC". Rodar
  depois de toda migração, junto com o check-schema.
- **Confirmação automática de Pix pelo Mercado Pago (D72).** Pedido da
  operadora: "ao invés da Efí, o Mercado Pago". O Mercado Pago não fala a
  API Pix do BC, então entrou como segundo tipo de cliente
  (`pixBanco/clienteMercadoPago.ts`) atrás da interface que o núcleo já
  usava; o perfil ganhou `api` e `credenciais`, e o Mercado Pago é o
  primeiro da lista (recomendado), com guia de cinco passos. Só o Access
  Token (APP_USR-/TEST-), sem chave Pix nem certificado; a cobrança nasce
  como pagamento Pix com `external_reference = txid` e `notification_url`
  do nosso webhook; a prova é `search` por txid → `approved`; o aviso
  (corpo ou `?data.id=` na URL) só aponta o pagamento e a Feirinha
  reconsulta. O Mercado Pago exige e-mail de pagador: o pedido leva o do
  comprador, a mensalidade o de quem gerou. A tela mostra o apelido da
  conta no lugar da chave. Custo escrito na tela e no doc: o token não tem
  escopos — cofre, sem estorno/saque no código, aplicação própria revogável.
  Efí e banco de mentira continuam. Testes: 4 novos na suíte da conta
  bancária com um Mercado Pago falso em memória.
- **Termos atualizados e Efí removida.** Pedido seguinte da operadora. Termos
  de Uso 6.8 e Política de Privacidade na **versão de 26/10**: "provedor de
  pagamento (hoje, o Mercado Pago)", a frase de que o app recusa permissão
  de mover dinheiro saiu (o Mercado Pago não limita a credencial) e entrou o
  compromisso de nunca enviar/transferir/estornar/sacar, a credencial cifrada
  e a aplicação própria revogável; a Política passa a dizer que o e-mail de
  quem compra vai ao Mercado Pago (ele exige). **Ainda não publicados** — é
  em /admin/termos, e faz todo mundo aceitar de novo (D58). A Efí saiu do
  produto: perfil, guia e menções na tela; o motor da API Pix do BC ficou
  para o Banco de Mentira e bancos futuros, coberto por um "banco falso"
  registrado só em teste (`registrarPerfilParaTestes`). Docs: seção da Efí
  virou "o motor que ficou", com a pesquisa de tarifa guardada como
  histórico; D72 ganhou o adendo.
- **Integração por API só para a plataforma (D73).** A operadora não
  conseguiu criar a credencial pelo celular e perguntou se integrar a conta
  de cada pessoa não era "impossível e inseguro". É: tarefa de computador, e
  um token que move dinheiro de cada vendedora guardado na plataforma. Pedido:
  "remova essa automatização e deixe como estava originalmente" — mantendo a
  conta da plataforma para a mensalidade. Saíram a caixa "Confirmação
  automática pelo banco" do perfil e do grupo, as rotas `/auth/conta-bancaria`
  e `/auth/grupos/:id/conta-bancaria`, o "já caiu?" do pedido, a coluna
  `pagamento_pix.conta_bancaria_api_id` e `usuario_id/grupo_id` da conta
  (migração aplicada em dev, contas de vendedoras apagadas; SQL canônica e
  DBML atualizados). Pedidos = Pix manual, como antes de 21/10. Termos 6.8 e
  as linhas da Política saíram (versão 26/10, ainda não publicada). Testes
  reescritos: `contaBancariaApi.test.ts` agora só prova a conta da
  plataforma (14), `assinaturaCobranca.test.ts` e o do componente ajustados.
- **Chave Pix de telefone com +55 e fim do "Pagar pelo meu banco" (D74).**
  Na compra do brinco da o grupo da amiga o banco da operadora disse "chave não
  encontrada: 11974468497": a chave de telefone estava salva sem o +55 e o
  BR Code leva a chave como está. Agora pessoa e grupo gravam a chave
  normalizada pelo tipo (`utils/chavePix.ts`) e a migração arrumou as já
  salvas. No mesmo print apareceu o bloco "Pagar pelo meu banco" (Open
  Finance com banco de mentira, D64) — a operadora pediu "como era
  antigamente": removido por inteiro (serviço, rotas, tabela
  `pagamento_iniciacao`, envs, teste e o bloco no checkout). Pedido = chave +
  comprovante + baixa, e só.
- **Frete estimado realista.** O brinco de R$ 20 da o grupo da amiga (Guarujá)
  para Londrina saía com frete de R$ 43 "nacional, 12 dias". Duas causas: a
  faixa de distância era por prefixo de CEP (1º dígito ≠ → "nacional", o que
  separa até São Paulo de Campinas) e a semente da tabela era alta demais.
  Agora a faixa é por estado (`utils/cepUf.ts`: mesma cidade / mesmo estado /
  estado vizinho / resto) e a tabela aproxima o PAC balcão 2026 (300 g: R$
  13 / 17 / 21 / 26). Guarujá → Londrina: R$ 21, 7 dias úteis. Continua
  "estimado" e arredondado para cima; `npm run calibrar:frete` segue sendo o
  jeito de afinar com a calculadora oficial.
- **Venda só existe depois do comprovante.** A compra da "Maria vendedora"
  continuava em Vendas feitas da o grupo da amiga depois de o item sair do
  carrinho: pelo D55 o pedido pendente sem comprovante é carrinho do
  comprador, mas a lista de quem vende o mostrava desde o primeiro Pix.
  Agora `listSales` esconde a reserva aberta, e tirar a linha do carrinho
  (ou esvaziá-lo) cancela a reserva e devolve o estoque na hora. Teste novo
  em `marketplaceService.test.ts`; dois testes antigos que esperavam a
  reserva na lista passaram a ler o pedido pelo id.
- **Comprovante numa venda do grupo avisa quem tem acesso total.** Antes o
  aviso "Comprovante enviado" ia só para a produtora de registro do item;
  agora, numa venda do grupo, vai também para quem criou o grupo e para quem
  tem `perfil / gerenciar` — sino e push, e o toque abre a venda em Vendas
  feitas na lente do grupo (`/mercado?venda=<id>&lente=<grupo>`), que já era
  o destino desse tipo. Teste novo em `pagamentoManual.test.ts`.
- Testes: suíte nova `semRepasseProdutora.test.ts` (ciclo 'nenhum', roster
  com a marca, trava do anúncio, MEI + único produtor, política, perda do
  MEI); fixtures dos repasses marcam as pessoas (a regra nova vale para
  elas também); `ResponsavelSelect` com `so-produtoras`. Pendência
  encontrada no caminho: `grupoPessoaService.test.ts › helpers de
  responsável` já falhava no código commitado (listMine vazio depois de
  remover a pessoa) — não é desta mudança; fica para olhar.

- **Só se aprova grupo pedido por pessoa identificada.** Pedido da
  operadora. Quem solicita a venda pelo grupo responde por ele; agora
  precisa ter **CPF válido no perfil** e **documento de identidade aprovado
  pela moderação** (a mesma fila de identidades que a lente já usava). A
  regra está no servidor, em dois momentos: ao solicitar (a pessoa recebe o
  que falta) e ao aprovar (a moderação não consegue aprovar se a identidade
  foi rejeitada ou voltou a "em análise" no meio do caminho). Antes, a rota
  de solicitação do grupo passava sem nenhum desses dois — a lente exigia
  identidade, mas a solicitação não.
- **Nas Configurações do grupo**, o bloco "Autorização de venda" mostra os
  passos que faltam a quem está vendo: campo do CPF com Salvar, e o envio do
  documento (foto ou PDF), com a situação (em análise / não aceito e por
  quê). O botão "Solicitar" só acende com os dois resolvidos.
- **Na aba Grupos da moderação**, cada solicitação — pendente ou no
  histórico — traz os **dados fiscais do grupo** (perfil, CNPJ/MEI/razão
  social ou IE) e **quem pediu**: nome com link para o perfil, CPF
  mascarado, situação da identidade com a miniatura do documento (abre no
  visor; PDF abre em aba) e se a pessoa já é vendedora aprovada. "Aprovar"
  fica travado com explicação quando a identidade não está aprovada, e a
  confirmação nomeia a pessoa, o CPF mascarado e a situação da identidade.
- **Confirmação em todos os botões da moderação.** Já era assim para
  aprovar (modal de confirmação) e para rejeitar, revogar, reverter,
  suspender, quarentena e denúncias (modal de motivo). Faltava só o
  "Exportar" do CSV fiscal, que agora também confirma, avisando que o
  arquivo leva CPF/CNPJ de terceiros. Botões que só abrem algo (ver
  documento, histórico, abrir produto) continuam sem confirmação.
- Testes: 2 novos no servidor (sem CPF / sem identidade não pede; a fila
  traz `grupo_fiscal` e `solicitante_dados`; aprovar re-checa a identidade)
  e 2 na moderação (card com dados e confirmação; Aprovar travado).
- **"+ Anunciar produto" não abria nada.** Achado na jornada "vender no
  grupo" (o grupo da amiga): o botão chamava `abrirNovoProduto` sem parênteses, e
  o Vue passa o evento do clique como primeiro argumento. Desde o pacote
  pré-preenchido do card da Produção (22/10), esse argumento é o pacote: a
  função via "algo" chegando, tentava ler `atividade_ids` do evento,
  quebrava em silêncio e a janela nunca abria. Pelo card da Produção
  funcionava, por isso passou. Corrigido o botão (`abrirNovoProduto()`) e
  a função só aceita pacote de verdade. Lição: toda checagem do servidor
  estava verde — a causa era um erro de JavaScript na tela, que não deixa
  rastro no log do servidor.
- **Consulta pública do CNPJ na moderação.** A operadora perguntou se devia
  exigir documento do CNPJ para aprovar o grupo; a resposta foi não como
  regra (o "cartão CNPJ" é público e não prova vínculo; metade dos grupos não
  tem CNPJ) e sim conferir de graça o que é público. Na aba Grupos, com CNPJ
  no cadastro fiscal, o botão "Consultar CNPJ na Receita" busca na BrasilAPI
  (base da Receita Federal, sem chave): razão social oficial, nome fantasia,
  situação cadastral, natureza jurídica, MEI, município/UF, atividade e
  quadro de sócios. E cinco conferências automáticas, como etiquetas ✓/✗:
  situação ativa; razão social digitada confere com a oficial; MEI marcado
  confere; **CPF embutido na razão social do MEI é o de quem pediu** (a
  razão social do MEI é "NOME + CPF"); **quem pediu está no quadro de
  sócios** (empresa/cooperativa) — pelo nome ou, mais forte, pelos seis
  dígitos do meio do CPF, que a Receita publica mascarados por sócio. Nada disso trava a aprovação — é
  informação para quem decide. Servidor: `cnpjConsultaService.ts`, rota
  `GET /auth/grupo-vendedor/autorizacao/:id/cnpj` (moderação), cache de 24 h
  em memória, 503 quando o serviço está fora, `CNPJ_CONSULTA_URL` para
  trocar a fonte. 7 testes (fetch simulado) + 1 na tela. No primeiro uso
  real deu "indisponível": a hospedagem da BrasilAPI (Vercel) responde 403
  ao User-Agent padrão do Node — do computador (curl) passava, do container
  não. Agora vai `feirinha-top/1.0` no cabeçalho, o status da fonte fica no
  log, e o teste confere o cabeçalho. De quebra, o cliente Prisma do
  container estava desatualizado (não conhecia as relações da solicitação):
  `prisma generate` + restart. Documento de
  vínculo (ata/procuração) fica para a onda 3, só para empresa/cooperativa
  cujo solicitante não está no quadro de sócios.

## 2026-10-25 — Botões "Salvar" de volta nas Configurações, teclado numérico e administração só fora da lente
`sem commit ainda` · front (`CadastroFiscalForm.vue`, `AtualizarPerfil.vue`, `AtualizarGrupo.vue`, `TopMenu.vue`, `router.ts`, testes) · back (`middleware/adminAuth.ts`, teste)

- **Administração é pessoal: sob a lente do grupo, as abas somem e o
  servidor recusa.** Pedido da operadora, com a regra no servidor por
  segurança. Agindo em nome de um grupo, a pessoa não é administradora de
  nada — as abas Termos (compliance), Segurança, Moderação, Admin de plantas
  e Financeiro deixam de aparecer no menu, e as rotas delas redirecionam
  para o perfil. A trava de verdade está nos três middlewares de permissão
  de plataforma (`requireAdmin`, `requireAnyGrant`/`requireSecurityRead`,
  `requireGrant`): com o header `x-grupo-contexto` presente, 403
  "Administração é pessoal — saia da lente do grupo", mesmo para quem tem o
  grant. Quatro testes novos no servidor (uma por middleware + header vazio
  não conta como lente).

- **Não dava para preencher o cadastro fiscal do grupo.** Achado na jornada
  "vender no grupo": o pedido de autorização de venda do grupo Feirinha Top
  era recusado com "Responda o cadastro fiscal do grupo antes de continuar",
  e o servidor nunca recebeu o cadastro. Causa: desde 10/10 o formulário não
  tem botão e grava sozinho, mas a razão social só gravava com **Enter**;
  quem digitava e saía do campo não gravava nada, sem nenhum aviso. Agora a
  razão social também grava ao sair do campo, e há um botão **Salvar**
  sempre à vista, que acende quando há um cadastro válido ainda não gravado
  (na primeira versão do dia ele só aparecia nessa hora, e a operadora
  continuou sem ver botão). Vale para o cadastro da pessoa e para o do grupo.
- **E os outros campos digitados também.** Pedido da operadora: "coloque os
  botões todos de volta". Desde 10/10 as Configurações gravavam sozinhas,
  sem botão; nos campos digitados isso deixava dúvida (a chave PIX, por
  exemplo, só gravava no Enter). Agora têm botão **Salvar** ao lado: no
  perfil da pessoa, CPF, chave PIX e taxa do Delivery; no grupo, taxa do
  Delivery, chave PIX e comissão. O botão fica embaixo do campo,
  centralizado e em negrito (ajuste pedido depois), apagado enquanto não há
  mudança. A gravação automática continua (o CPF ao ficar completo, a taxa
  e a comissão quando a pessoa para de digitar, o Enter). Caixas de marcar,
  seletores e cidades continuam gravando no clique, e o que mora em janelas
  (nome, bio, WhatsApp, redes, endereço, horários) já tinha botão.
- **CPF e CNPJ abrem o teclado numérico.** Pedido da operadora. Os campos
  já pediam `inputmode="numeric"`, mas no `n-input` do Naive o atributo fica
  na caixa em volta, não no `<input>`, e o celular abria o teclado de
  letras. Passou para `:input-props`, como já era no CEP e no WhatsApp do
  cabeçalho. Corrigido em CNPJ e Inscrição Estadual (cadastro fiscal), CPF
  (Configurações), CPF, CEP e WhatsApp (passo a passo de quem começa a
  vender) e chave da nota fiscal. Teste novo confere o atributo no
  `<input>` de verdade.

## 2026-10-24 — Horas com início e fim em semanas, o "i" com o histórico de cada card, cupom de quem vende a Feirinha (D71) e a versão de 24/10 dos Termos, da Política e do Contrato de Afiliação
`sem commit ainda` · front (`HorasDoDiaBarras.vue`, `InputHorarioTrabalho.vue`, `AtividadeDetailView.vue`, `CardHistoricoBotao.vue`, `GastosResumo.vue`, `MinhasPlantas.vue`, `Mercado.vue`, `utils/historicoAnuncio.ts`, `Indicacoes.vue`, `TopMenu.vue`, `stores/Afiliacao.ts`, `AssinaturaSituacao.vue`, `AdminAssinaturas.vue`, `legal/*`, testes) · back (`cardHistoricoService.ts`, `gastoService.ts`, `atividadeService.ts`, serviços do produto artesanal, `afiliacaoService.ts`, `assinaturaService.ts`, `assinaturaCobrancaService.ts`, `assinaturaVendaService.ts`, `compraService.ts`, controllers, rotas, testes) · banco (`trabalho_registro.hora_inicio_min/hora_fim_min`, `card_historico`; `cupom_afiliado`, desconto e parte congelada em usuário e grupo, retrato do preço na assinatura) · docs (D71, `CONTRATO_AFILIACAO.md` v2, `TERMOS_E_PRIVACIDADE.md`, `MONETIZACAO.md`)

- **Horas: início e fim, semana a semana.** Pedido da operadora. O "+ hr
  trabalhada" de Finanças já tinha início e fim (outra sessão, ontem); agora o
  "+ horas" do detalhe da produção também tem. O gráfico de barras de 24h
  passou a mostrar **uma semana por vez**, de segunda a domingo, com ‹ › para
  paginar e "esta semana"; abre na semana do fim do filtro de período. Cada
  coluna mostra o total do dia; passar o dedo ou o mouse num trecho mostra
  horário, card e duração. Depois, outro ajuste pedido: o título virou
  "Horas trabalhadas na semana" (o número ao lado parecia uma soma geral das
  horas; sempre foi só a semana mostrada), e o eixo virou — 0h embaixo, na
  origem, 24h em cima.
- **Comprovante em todo gasto de Finanças.** Pedido da operadora. O modal
  "+ gasto" ganhou "+ comprovante (opcional)": a foto sobe na hora e vai
  junto quando o gasto é salvo (o servidor já aceitava, só faltava a tela).
  E todo gasto já registrado tem um "+ comprovante" azul, em qualquer lente,
  que abre a edição do gasto, onde a foto é anexada; na edição de um
  lançamento de gasto sem foto o botão também diz "+ comprovante". O aviso
  "⚠ sem comprovante" e a conta dos que faltam continuam só na lente do
  grupo, que é onde há prestação de contas; na pessoal aparece só a
  miniatura, quando tem.
- **O "i" de cada card: o histórico.** Pedido da operadora. Nos cards de
  Produção (anúncio e produto artesanal) e de Finanças (espécie, produto,
  anúncio e atividade avulsa), o "i" abre o que mudou, quem mudou e quando:
  produto criado, renomeado, foto, descrição, visibilidade, dono; produção
  registrada, editada, excluída; gasto ou venda adicionado, editado
  ("valor R$ 12,00 → R$ 15,00"), excluído, recuperado; despesas movidas
  ("saíram para…" e "recebidas de…"); horas registradas, editadas, apagadas.
  O anúncio soma o histórico que já tinha (o mesmo do Mercado). É um
  histórico por card, partido como o ledger: o pessoal de cada pessoa e o do
  grupo; no grupo, quem não vê o financeiro só lê as linhas de produção.
  Gravar o histórico nunca derruba a operação.
- **Cupom de quem vende a Feirinha e a aba "Indicações" (D71).** Decisão da
  operadora: tabela R$ 99, com cupom R$ 75 **para sempre**, valendo também nos
  planos de grupo (462/792/1.188 → 350/600/900); a vendedora recebe 1/3 do
  que o cliente paga, a cada mês pago, enquanto ele pagar e enquanto ela
  estiver no grupo da Feirinha. O cupom é o @ dela, nasce no aceite do
  contrato v2, entra sozinho pelo link ou é digitado na tela de assinatura. A
  parte dela fica fixa por cliente desde a indicação. Travas: primeira
  indicação vale, ninguém usa o próprio cupom nem o de alguém do próprio
  grupo. A aba **Indicações** no menu de cima, só para quem faz parte do grupo
  da Feirinha, tem o cupom e o link para copiar ou mandar pelo WhatsApp, os
  preços com a parte dela, os clientes (sem contato) e o registro de cada
  mensalidade paga com comissão e repasse — as mesmas vendas internas que
  Finanças mostra. A comissão de quem aceitou o contrato v1 continua; o cupom
  pede o v2.
- **Termos, Política e Contrato de Afiliação na versão de 24/10.** Além do
  cupom e do histórico, os textos foram acertados com o que o sistema já
  fazia: a confirmação pelo banco da própria vendedora (D68), a mensalidade
  paga por cobrança no banco da plataforma, e a saída do chat do pedido (a
  conversa é pelo WhatsApp desde 11/10). **Ainda não publicados**: publicar
  em /admin/termos faz todo mundo aceitar de novo na hora (D58).
- **"+ hr trabalhada" embaixo do gráfico, e o card destacado.** Pedido da
  operadora. Em Minhas finanças, o mesmo botão dos cards fica centralizado
  embaixo do gráfico semanal; o modal pergunta de qual card de Finanças são as
  horas (espécie, produto ou anúncio) e segue igual. No detalhe do dia, o
  nome do card é azul clicável: tocar acende as horas daquele card na semana
  (as outras ficam apagadas) e mostra o total dele; tocar de novo, ou em
  "mostrar todos", desfaz. O destaque continua ao trocar de semana.
- **Achados no caminho.** O "D70" já era a decisão das três ondas, então o
  cupom virou D71. A cobrança Pix aberta era reaproveitada mesmo com o preço
  mudado por um cupom; agora o valor entra na comparação.
- Testes: API `horarioEHistorico.test.ts` (3), `cupomAfiliado.test.ts` (6),
  `assinaturaService` atualizado para os preços novos; front
  `HorasDoDiaBarras` (3, reescrito para semanas), `CardHistoricoBotao` (2),
  `Indicacoes` (3), `AssinaturaSituacao` (+3). `check-schema-sql.sh` ✔.

## 2026-10-24 — Jornada D12: um grupo que começa como pessoa e migra depois de meses (roteiro + seed)
`sem commit ainda` · `docs/ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md`, `docs/JORNADAS_A_PERCORRER.md` (D12), `API/scripts/seed-migracao-grupo.ts`

- **Pergunta da operadora:** dá para servir um grupo que começa no perfil
  individual e migra para o grupo depois? Na prática a ponte vai durar meses,
  talvez um ano. Resposta: dá — a migração de 2026-10-23 é para isso — mas
  ninguém andou nela de ponta a ponta. Ficou um **roteiro de 23 passos** com
  quatro personas (Rosa, que vendeu o ano todo como pessoa; Tião, futuro
  membro; Pedro, o cliente; a moderação) e os pontos de "conferir" que uma
  ponte longa torna importantes: os links antigos que os clientes guardaram,
  os pedidos em andamento no dia da migração, o que sobra em Minhas finanças
  da pessoa (gastos vão com a produção; horas são da pessoa), a avaliação do
  produto, a avulsa que não migra. E quatro perguntas de desenho para depois.
- **Seed próprio, idempotente** (`seed-migracao-grupo.ts`, roda do host com
  `--env docker` — a pasta `scripts/` não é montada no container): Rosa com
  vendedora + identidade aprovadas, Pix, endereço, cadastro fiscal
  respondido; alface e mandioca (plantio + colheita + gastos), farinha
  (artesanal + fabricação); três anúncios ligados à produção; quatro vendas
  entregues ao Pedro **recuadas no tempo** (março a setembro, uma avaliada) e
  duas em andamento hoje (paga sem entregar; pendente); seis registros de
  horas com horário; atividade avulsa. Tião só com a conta. Tropeços que
  viraram regra no script: os dois CPFs "de teste" conhecidos já estavam em
  uso (gera um válido e livre); `endereco` não tem `ibge`; a compra marca o
  tempo em `timestamp`, não `created_at`; o item da compra chega ao anúncio
  por `tipo`, e o comprador é `usuario_comprador_id`; anunciar exige o
  cadastro fiscal respondido mesmo para pessoa física.

## 2026-10-23 — Vitrine do grupo igual pela aba Perfil e pelo Mercado (Produtos | Membros embaixo); Grupos à esquerda de Meu perfil; migrar produção/anúncios pessoais para o grupo e atribuir a um membro; card de Finanças com descrição e fotos; horas trabalhadas na face Minhas finanças da lente; afiliação: a Feirinha vende a própria assinatura pelo seu grupo (D69); por que a prévia do WhatsApp sai sem foto na dev; horas trabalhadas por dia em barras de 24h
`sem commit ainda` · front (`AtualizarGrupo.vue`, `GrupoPerfil.vue`, `AtualizarPerfil.vue`, `TopMenu.vue`, `MinhasPlantas.vue`, `GastosResumo.vue`, `Mercado.vue`, `MeusGrupos.vue`, `AuthStore.ts`, `main.ts`, `utils/indicacao.ts`, `subabas.ts`, testes) · back (`migracaoGrupoService.ts`, `afiliacaoService.ts`, `assinaturaVendaService.ts`, `produtoVendaService.ts`, `compraService.ts`, `carrinhoService.ts`, `producaoDoAnuncioService.ts`, `grupoService.ts`, `gastoService.ts`, controllers, rotas, testes) · banco (`trabalho_registro.produto_venda_id`; afiliação: `indicado_por_usuario_id` em usuário e grupo, `produto_venda.interno`, `assinatura.compra_id`, `afiliacao_aceite`) · docs (D69, `CONTRATO_AFILIACAO.md`)

- **Horas trabalhadas por dia, em barras de 24h (Minhas finanças).** Pedido
  da operadora. Logo abaixo do filtro de período, uma barra por data, lado a
  lado: a barra é o dia inteiro (0h em cima, 24h embaixo) e os trechos
  preenchidos são os horários trabalhados; dia sem trabalho fica vazio. Tocar
  numa barra lista os registros do dia (horário, card, nota, duração). Segue o
  filtro (7/30 dias/datas; "Tudo" mostra os últimos 30; mais de 62 dias corta
  nos últimos 62, limite do endpoint `/auth/gastos/horas/periodo`). Para os
  trechos existirem, o "+ hr trabalhada" ganhou **início e fim** (opcionais):
  com os dois, a duração sai deles; registro só com duração conta no total e
  ganha um ponto amarelo embaixo da barra. O horário aparece também na lista
  de horas do card. Só na lente pessoal e na face "Minhas finanças" do grupo.
  `HorasDoDiaBarras.vue` + testes (3 novos, 2 no formulário).
- **Afiliação: a Feirinha vende a própria assinatura pelo seu grupo (D69).**
  Decisão da operadora, com o motivo "no começo vai ser só nós duas". O que
  entrou: (1) **link de quem vende** `/?v=@slug` — o app guarda 30 dias
  (`utils/indicacao.ts`, lido em `main.ts` antes do router, porque o
  redirect de `/` perdia a query) e manda `indicacao_slug` no cadastro, no
  Google e na criação de grupo; o servidor grava `indicado_por_usuario_id`
  (primeira indicação vale; nunca a si mesma); (2) **ponte cobrança paga →
  venda interna**: `AssinaturaService.registrar` (o único lugar onde a
  assinatura nasce, nos três caminhos) chama `AssinaturaVendaService`, que
  cria compra paga/entregue sem frete e com liberação imediata, item
  "Assinatura Feirinha Top", pagamento `paid` com o split do grupo congelado
  — 2/3 Feirinha (percentual 66,67) e 1/3 para a pessoa do grupo que indicou
  (só com aceite vigente e ainda membro); sem indicação, "do grupo";
  best-effort, nunca derruba o pagamento; `assinatura.compra_id` liga as
  duas; (3) **anúncio interno** (`produto_venda.interno`), criado sozinho na
  primeira venda, fora da vitrine/Mercado/página/prévia, recusado no
  carrinho e na compra, listado em Nossos anúncios; (4) **contrato de
  afiliação** (`docs/CONTRATO_AFILIACAO.md`, versão no serviço) com aceite
  por membro na seção **"Vender a Feirinha"** das Configurações do grupo da
  plataforma (`grupo.plataforma`), que mostra o link e o botão Copiar; sem @
  não há link. Config da operadora: `GRUPO_PLATAFORMA_ID` no `.env.docker`,
  grupo autorizado a vender, chave Pix do grupo (o split exige), percentual
  66,67 em Split, pessoas do grupo com Pix, ciclo de repasse, categorias
  avulsas Pró-labore/Impostos/Banco/Servidor/Reserva. Testes:
  `assinaturaVenda.test.ts` (API, 5), `indicacao.test.ts` (front, 3).
  Pendente da operadora: contador (RPA × nota), fundo de reserva, revisão
  quando entrar um terceiro vendedor. Passo a passo do que ela faz em
  `docs/AFILIACAO_PASSO_A_PASSO.md`.
- **Travadinha no arrastar entre as abas do topo.** Pedido da operadora.
  Três causas no motor do deslize (`swipePager.ts`): (1) o invólucro que
  desliza só virava camada do compositor no primeiro movimento (`will-change`
  ligado junto com o primeiro `transform`), o que obrigava a pintar a página
  inteira no meio do gesto; (2) a faixa do título (`TituloSticky`) e a
  etiqueta de acesso (`AcessoTag`) eram `position: fixed` dentro desse
  invólucro — ao ganhar `transform`, ele virava o bloco de referência dos
  fixos e a faixa pulava a cada arrasto; (3) a tela vizinha só começava a
  baixar depois de soltar. Conserto: a faixa e a etiqueta viraram filhos
  normais da casca (`App.vue`), teleportadas para `#app-titulo-slot` e
  `#app-acesso-slot` logo abaixo do menu — sem fixed, sem spacer, sem medir
  altura (a etiqueta fica sempre sob o título pela ordem dos slots); com isso
  o invólucro ganhou `will-change: transform` permanente (`.swipe-page`) e o
  motor só escreve o `transform`; e o pager do TopMenu ganhou `prefetch`:
  quando o arrasto trava na horizontal, o módulo da tela vizinha já começa a
  carregar. Testes de `TituloSticky` e `AcessoTag` reescritos para o novo
  desenho; `swipePager`, `GastosResumo` e `MinhasPlantas` seguem verdes.
- **Perfil e Configurações do grupo não abriam (corrigido na hora).** O
  observador novo que carrega a seção "Vender a Feirinha" em
  `AtualizarGrupo.vue` lia `grupo` antes da declaração (TDZ) e derrubava a
  tela inteira sob a lente. Movido para depois da declaração. A tela não
  tinha teste de montagem; ganhou um (`AtualizarGrupo.afiliacao.test.ts`):
  abre em grupo comum sem a seção, e no grupo da plataforma mostra contrato,
  aceite e link.
- **Produto que vai pelos Correios aparece para o Brasil inteiro.** Pedido
  da operadora. A regra já existia na vitrine (Correios ignora a área
  atendida), mas dependia de a "Forma de entrega" do vendedor ou do grupo
  estar ligada — no dev, a "Semente de Milho Crioulo Palha Roxa" da rede de
  sementes estava marcada como enviável com o Correios do grupo desligado e
  sumia fora da cidade. Agora marcar o anúncio como enviável liga o Correios
  do dono (criar e editar), e o dado do dev foi corrigido. Teste em
  `marketplaceService.test.ts`; regra em REGRAS §3.
- **Lançamento em três ondas (D70).** Conversa do dia, fechada pela
  operadora: (1) só a lente de pessoa para clientes, grupos travados;
  (2) a lente de grupo no ar só para o grupo da Feirinha, com ela e a
  parceira como membros validando a jornada de grupo com dinheiro real
  (D69); (3) grupos abertos para clientes. Pendente de código: a trava de
  criar grupo no servidor com exceção para `GRUPO_PLATAFORMA_ID`.

- **Card de Finanças: descrição, editar, excluir e adicionar foto.** Pedido
  da operadora. A linha do anúncio e a do produto artesanal ganharam a
  **descrição** abaixo do subtítulo, com lápis que edita no lugar (como o
  nome), e, abaixo do carrossel, as **fotos da entidade** com ✕ em cada uma e
  um "+ foto". Tudo pelas rotas que já existiam (anúncio: `PUT
  /auth/produtos/:id`, `/imagens`; produto: `/descricao`, `/imagens`) — o
  resumo passou a trazer `descricao` e `fotos_editaveis` (com id) por linha.
  A linha de espécie não tem (várias plantas). Anúncio do grupo: editar
  manda à fila, como no Mercado. Acerto na mesma sessão, a pedido: o lápis
  foi para o canto superior direito do bloco da descrição; a lixeira fica
  **sobre a foto exibida** no carrossel (como nos modais de foto), não numa
  faixa de miniaturas; excluir pede confirmação (o mesmo diálogo dos outros
  "remover"); toque na foto abre em tela cheia (o `FotoLightbox` do app já
  cobre todo carrossel). Depois: nos campos de editar nome e descrição, os
  botões Cancelar/Salvar ficam numa linha própria abaixo do texto,
  centralizados — não mais à direita. Depois ainda: descrição justificada, reta
  nas duas bordas (o bloco herdava o "centralizado" do título; `pre-line` para
  os espaços esticarem); lápis do nome na ponta direita da linha do título,
  que ocupa a linha inteira e quebra se for longo. E no card de **produção**
  do grupo (`MinhasPlantas.vue`), o nome ganhou uma linha dedicada abaixo da
  linha de botões (anunciar, visibilidade, grupo, excluir), inteiro, com o
  lápis à direita; editando, o campo ocupa a linha e Cancelar/Salvar ficam
  embaixo.
- **Mover despesas de um card de Finanças para outro.** Pedido da operadora.
  Em "Detalhes" de qualquer card (produto, espécie, anúncio ou atividade
  avulsa) há "Selecionar despesas para mover": cada despesa ganha uma caixa,
  "Todas as despesas" marca tudo, e "Mover para outro card" abre a escolha do
  destino. Dentro do destino escolhe-se a "categoria": a produção, num card de
  produto, ou o rótulo, numa atividade avulsa. Digitar um nome novo cria uma
  atividade avulsa. Toda despesa movida vira lançamento do card de destino,
  inclusive o gasto que estava pendurado numa produção do card de origem.
  Valor, data, fotos, autora e "de quem é" não mudam. Só despesas (ganhos e
  vendas ficam), só da lente aberta, tudo ou nada. No grupo pede financeiro ·
  gerenciar. Rota nova `POST /auth/gastos/mover`.
  Ajuste de layout pedido em seguida: barra de botões centralizada com 30px
  abaixo, e a caixa de marcar numa coluna antes do título, 20px de cada lado.
  **Três defeitos achados no caminho e corrigidos:** (1) o "+ gasto" no card
  do anúncio ia parar numa atividade avulsa com o nome do gasto, porque o
  controller descartava o anúncio; (2) lançamento no card do anúncio não
  podia ser editado nem apagado, e com produção ligada contava duas vezes no
  resumo; (3) digitar uma produção nova no seletor do "+ gasto" falhava no
  banco, porque usava o tipo antigo 'fabricacao' (D60 deixou só 'producao').
  Testes: `moverGastos.test.ts` (API, 3) e
  `GastosResumo.moverDespesas.test.ts` (front, 3); as suítes de finanças da
  API (8, 104 testes) e do front (80 testes) seguem verdes.
- **Horas trabalhadas na face "Minhas finanças" da lente, como na pessoal.**
  Pedido da operadora. Duas coisas por trás: (1) o **anúncio virou alvo de
  horas** (`trabalho_registro.produto_venda_id`, migração
  `migracao_2026-10-23_horas_no_anuncio.sql`) — o card de Finanças é o
  anúncio (D67) e a linha dele não tinha "+ hr trabalhada" em lente nenhuma;
  (2) a **lente registra as horas DA PESSOA** (`created_by`, `grupo_id` =
  lente), porta de membro sem grant de financeiro, e o resumo da lente
  devolve só as de quem pede. A face "Minhas finanças" mostra "N h minhas
  trabalhadas · R$ X/h", com **X = (meu quinhão − meus gastos) ÷ minhas
  horas** (do `resumo-minha-parte`, no front); a face do grupo continua sem
  horas (D42 ali segue). Quem registrou edita/apaga as suas; financeiro ·
  gerenciar apaga as de todos. Pelo detalhe da atividade é o mesmo serviço.
  Testes: `horasNoAnuncio.test.ts` (API, 3), `GastosResumo.cardDescricaoHoras
  .test.ts` (front, 4); `gastoService`, `grupoLens` (regra antiga trocada) e
  `GastosResumo` seguem verdes. `check-schema-sql.sh` ✔.
  **Correção no mesmo dia:** no card de **produto artesanal do grupo** (sem
  anúncio), "+ hr trabalhada" dava "Produto artesanal não pertence à lente
  de grupo". Era uma trava de antes de `produto_artesanal.grupo_id` existir.
  Agora as horas seguem a mesma partição dos lançamentos: na lente, produto
  do grupo; fora dela, só o próprio produto pessoal. Teste novo em
  `horasNoAnuncio.test.ts` (4 no total).

- **Migrar produção e anúncios pessoais para o grupo, como "do grupo".**
  Pedido da operadora, em três botões na tela de Produção: (1) na lente do
  grupo, abaixo do filtro de datas, **"Trazer minha produção e meus anúncios
  para o grupo"** — tudo o que é pessoal de quem está na lente; (2) na lente
  pessoal, **"Migrar para o grupo"** em cada card de anúncio; (3) o
  "Compartilhar com grupo" do card de produto virou o mesmo fluxo. O que migra
  passa a ser **do grupo, sem repasse a ninguém**: produção sem responsável,
  anúncio com `do_grupo` e de volta à fila de aprovação do grupo. Não existe
  "usuário grupo" no sistema — "do grupo" é essa marca. O **conjunto ligado vai
  junto** (anúncio ↔ proveniência ↔ outros anúncios da mesma produção), em vez
  da recusa "desvincule antes" de 2026-09-01; o modal mostra o **plano** (o que
  vai, nome a nome, e os bloqueios) antes do "Migrar". Permissões pelo que vai:
  Produção · gerenciar para produção, Produtos · gerenciar para anúncio (e o
  grupo autorizado a vender). Só a autoria move; a autoria fica; lançamentos
  de venda não trocam de ledger. Back: `MigracaoGrupoService` (`POST
  /auth/grupo/migracao/plano` e `/auth/grupo/migracao`, grupo no header),
  `GET /auth/grupos` passou a dizer `produtos_acesso`, `GET
  /auth/produtos/producao` traz `do_grupo`. Evento novo no histórico do
  anúncio: "Migrado da conta pessoal para o grupo".
- **Atribuir o anúncio a um membro pelo card de Produção.** Na lente do grupo
  o card do anúncio ganhou o lápis "De quem é" (Produtos · gerenciar): aponta
  uma pessoa do grupo — o quinhão e o repasse das próximas vendas seguem ela —
  ou devolve ao grupo ("Do grupo (sem produtor)"). Rota própria `PUT
  /auth/produtos/:id/responsavel` que **não** manda o anúncio de volta à fila
  (o `PUT /auth/produtos/:id` manda, porque é edição do conteúdo). Para
  planta/produto o botão já existia (Produção · gerenciar). Vendas passadas
  não mudam (split congelado). Testes: `migracaoGrupo.test.ts` (API, 4) e
  `MinhasPlantas.migracaoGrupo.test.ts` (front, 3); `grupoLens` e
  `produtoVendaResponsavelHistorico` seguem verdes. Regras em
  `PERMISSOES_DE_GRUPO.md` e `REGRAS_DO_MARKETPLACE.md` §5.

- **Lente de pessoa: a faixa do Perfil passou a Grupos | Meu perfil |
  Configurações** (era Meu perfil | Grupos | Configurações, de ontem). Pedido
  da operadora. Uma só troca de ordem em `SUBABAS_PERFIL` e nos
  `<n-tab-pane>` de `AtualizarPerfil`; o swipe segue a lista, então vindo de
  Plantas para a direita agora se cai em Grupos (e voltando, em Configurações,
  como antes). Clicar na aba Perfil do TopMenu continua abrindo Meu perfil.
  Teste `subabas.test.ts` atualizado.

- **Sob a lente, a aba Perfil ficou Perfil | Configurações no topo, e a
  vitrine do grupo ganhou a barra de baixo Produtos | Membros** — a mesma da
  página pública que o comprador abre pelo Mercado (`/g/@`). Pedido da
  operadora: a vitrine vista pela aba Perfil era diferente da vista pelo
  Mercado (Produtos e Membros eram duas abas no topo). Agora `GrupoPerfil`
  desenha a própria barra (teleportada para `#app-bottom-slot`), e o
  `?aba=membros` do deep link só escolhe a metade inicial. O swipe entre
  subabas anda por Perfil ↔ Configurações. O título da tela de configurações
  do grupo passou de "nome do grupo" para **"Configurações do perfil" com a
  engrenagem**, como na tela da pessoa (o nome do grupo continua no cabeçalho
  logo abaixo). Testes: `GrupoPerfil.test.ts` (barra e troca de metade),
  `subabas.test.ts`.
- **Diagnóstico: o link do túnel mandado no WhatsApp sai sem ícone e sem
  título.** Duas causas. (1) A raiz (e qualquer caminho fora de `/produto`,
  `/u`, `/g`) entrega a SPA sem tags Open Graph — o WhatsApp não usa favicon
  nem `<title>`, precisa de `og:image` absoluta. (2) Para os links que TÊM
  prévia, a `og:image` apontava para um túnel morto (HTTP 530): o container da
  API foi criado antes da edição do `.env.docker`, e `docker restart` não relê
  o `env_file` — só `docker compose up -d api` recria com o env novo. O
  WhatsApp guarda a prévia por URL no celular; depois de corrigir, mandar o
  link com algo novo (`?v=2`). Fica para a operadora: recriar a API; decidir se
  a raiz ganha tags OG (precisa de URL absoluta, que na dev muda a cada túnel).

## 2026-10-22 — Perfil pessoal com subabas no topo (Meu perfil | Grupos | Configurações); perfil do grupo só leitura; mensalidade paga por cobrança Pix no banco da plataforma, confirmada pelo banco; plano do canal sem rosto
`sem commit ainda` · front (`AtualizarPerfil.vue`, `UserProfile.vue`, `TopMenu.vue`, `GrupoPerfil.vue`, `subabas.ts`, `router.ts`, `AssinaturaSituacao.vue`, `ContaBancariaPix.vue`, `AdminFinanceiro.vue`, `AdminAssinaturas.vue`, testes) · back (`assinaturaCobrancaService.ts`, `contaBancariaApiService.ts`, `assinaturaService.ts`, controllers, rotas, `baixaLembreteService.ts`, migração `migracao_2026-10-22_assinatura_cobranca.sql`, `criacao_das_tabelas.sql`, Prisma, testes) · docs (`CONFIRMACAO_AUTOMATICA_PIX.md`, `MONETIZACAO.md`, `REGRAS_DO_MARKETPLACE.md`, `exemplo.env.docker`)

- **A aba Perfil pessoal ganhou a mesma faixa de subabas do grupo: Meu
  perfil | Grupos | Configurações**, no topo (TopMenu). Era o menu de baixo
  "Configurações | Meu perfil" — o último lugar do app com subviews embaixo.
  "Meu perfil" é a vitrine da própria pessoa **exatamente como o comprador a
  vê** (`UserProfile` embutido, recebendo o @ por prop; sem @ ainda, a caixa
  explica e leva às Configurações). "Configurações" é a tela de editar de
  sempre (rota `/perfil`, para os redirecionamentos que já existiam
  continuarem caindo nela). Tocar na aba Perfil abre Meu perfil (ponta
  esquerda), espelho do que a lente faz com o grupo; o pouso vindo de Plantas
  cai em Configurações (ponta direita). Abrir `/u/<meu @>` redireciona para
  Meu perfil. Deslizar entre as três funciona (`useSubTabSwipe`).
- **Perfil do grupo (Produtos | Membros) virou só leitura, igual à página
  pública.** Pedido da operadora: o cabeçalho que a pessoa vê ali é o que o
  comprador vê em `/g/@` — sem lápis, sem chave público/privado, só os
  contatos marcados como públicos, sem horários. Editar fica em
  Configurações, nas duas lentes (grupo e pessoa). `GrupoPerfil.vue` perdeu
  o código de edição de identidade (nome, @, bio, logo, contatos, horários),
  que já existia inteiro em `AtualizarGrupo`.
- **A mensalidade passou a ser paga e confirmada como um pedido é.** Pedido
  da operadora: "implemente essa função de verificar e validar os pagamentos
  igual dos clientes, mas para a assinatura do SaaS — o mesmo tipo,
  igualzinho; substitua o modelo atual". Saiu a chave Pix estática da
  plataforma (`COBRANCA_PIX_CHAVE/NOME`) + comprovante anexado + operador
  conferindo o extrato. Entrou: a **plataforma liga a própria conta com API
  Pix** em /financeiro (a mesma caixa `ContaBancariaPix` das vendedoras, com
  `plataforma = true` em `conta_bancaria_api`, uma só, atrás do grant
  financeiro/gerenciar e da senha); na caixa da assinatura a pessoa (ou quem
  gere o grupo) escolhe os meses e toca "Gerar cobrança Pix"; a `cob` nasce
  no banco da plataforma com o nosso txid (tabela `assinatura_cobranca`), a
  tela mostra o QR dinâmico e o copia-e-cola e pergunta "já caiu?" a cada
  3 s; webhook, varredura de 2 min e consulta sob demanda reusam o mesmo
  núcleo (`pixBanco/*`) e **só confirmam depois de reconsultar a cob no
  banco** — então `AssinaturaService.registrar` grava a linha com o E2E do
  Pix e a cobrança fica paga (idempotente; valor menor não confirma;
  cancelar remove a cob no banco; expiradas são marcadas pela varredura
  diária). O aviso "pagamento registrado" sai do sistema (não de quem pagou,
  que seria descartado como auto-notificação). Sem conta da plataforma, a
  caixa diz "a plataforma ainda não ligou a conta do banco". O banco de
  mentira de dev funciona também para a mensalidade (botão "Pagar no banco
  de mentira"). Os comprovantes antigos continuam visíveis em /financeiro só
  enquanto houver algum; o operador segue registrando cortesias à mão.
  Testes: `assinaturaCobranca.test.ts` (9, com o banco falso), ajuste em
  `assinaturaService.test.ts`; front `AssinaturaSituacao.test.ts` reescrito
  (9), `GrupoPerfil.test.ts`, `subabas.test.ts`. `check-schema-sql` confere.
- **Tarifa da Efí (pergunta da operadora):** 1,19% por Pix recebido pela API
  (QR dinâmico), sem mensalidade; consultar a cobrança e receber o webhook
  não custam — a tarifa é só sobre o Pix que entra. Tabela pública de
  2026 (sejaefi.com.br/tarifas), que avisa que pode variar por contrato.
  Fica para a operadora: ligar a conta da plataforma em /financeiro (em dev,
  o banco de mentira serve), apagar `COBRANCA_PIX_*` do `.env.docker`,
  commit.
- **2FA: a tela de Configurações passou a dizer quando o aplicativo é
  obrigatório.** Pergunta da operadora: o que acontece com e-mail e
  aplicativo ativados juntos? Resposta: a pessoa escolhe no login; para conta
  com acesso administrativo (`mobile_required`), o servidor já tirava o e-mail
  da lista — mas a tela mostrava "código a cada login" no card do e-mail e
  nada no do aplicativo. Agora o card do aplicativo leva a etiqueta
  "obrigatório para a sua conta" e explica por quê; o card do e-mail avisa
  que o código fica desativado no login enquanto a exigência durar e que a
  configuração continua guardada. Só leitura de um campo que a API já mandava.
- **"anunciar" no card da produção.** Pedido da operadora: no card de
  produto artesanal (aba Produção), no mesmo lugar do link "anúncio" do card
  de anúncio, um botão que abre o modal "+ Anunciar produto" do Mercado já
  preenchido. O botão empacota nome, descrição, fotos (só as que a própria
  pessoa enviou — a API recusa as de outra, e o modal diz quantas ficaram de
  fora), as produções do card (o anúncio nasce vinculado a elas, único
  caminho de cadastro que vincula) e, sob a lente, a responsável; vai ao
  Mercado por `?anunciar=<id>` com o pacote em sessionStorage
  (`utils/anunciarPrefill.ts`), que abre Meus anúncios e o modal com um aviso
  "a partir da produção X — complete preço e estoque". A API passou a mandar
  o `imagem_id` nas fotos do produto artesanal. Teste do pacote em
  `anunciarPrefill.test.ts`.
- **Repasses do grupo: tabela "Por pessoa" alinhada e cada pendência diz de
  qual semana é.** (1) Os títulos das colunas saíam do lugar dos números
  porque cabeçalho e cada linha eram grades CSS separadas, cada uma medindo
  as próprias colunas ("CONFIRMADO" e "R$ 1.234,56" empurravam larguras
  diferentes); virou uma `<table>` de verdade, números à direita. (2) A
  pendência mostrava só o total e, no dropdown, "liberada dd/mm" — não dava
  para saber a que semana de repasse pertencia. O servidor passou a mandar,
  por venda, o ciclo e a janela que o vencimento cobre
  (`janelaDoVencimento` em `repasseCiclo.ts`: semanal = os 7 dias que
  terminam no dia do repasse; mensal = do dia seguinte ao repasse anterior
  até o dia do repasse), e o card agrupa as vendas por janela: "📅 Semana de
  03/10 a 09/10 · 1 venda · venceu sex 09/10", uma linha por semana com o
  valor quando há mais de uma; grupo sem dia de repasse lê "vence na
  liberação". Cada venda do dropdown ganhou "vence dd/mm". Testes na API
  (`repasseCiclo.test.ts`) e no front (`RepassesGrupo.test.ts`).
  Da foto do celular da operadora saíram mais dois acertos: na tabela os
  valores vão sem o "R$" repetido (o título diz "valores em R$") e
  "Confirmado"/"Aguardando" encurtam em tela estreita, para caber em ~360px
  sem quebrar linha; e a etiqueta "Você pode gerenciar" caía em cima do botão
  "Tudo" porque `AcessoTag` só media e reservava espaço na montagem — em
  Repasses o nível chega depois (permissões em paralelo), então a etiqueta
  nascia sem faixa reservada. Agora remede quando o nível aparece ou muda.
- **O grupo sobrevive à falta de quem o criou.** Pergunta da operadora: "e
  se o criador do grupo morrer?" Até hoje só o criador concedia/removia
  `perfil / gerenciar` e pedia a autorização de venda, e não saía do grupo;
  com a conta dele apagada, o grupo ficava preso. Três mudanças: (1) **poder
  delegado** — quem administra concede e remove o acesso total e pede a
  autorização de venda; a única trava é que a última gestora viva não pode
  ser removida (`GrupoAuthService.gestores` conta só contas não apagadas e
  não banidas); (2) **sucessão automática** — o criador sair do grupo ou
  apagar a conta passa a coordenação (`created_by`) para a gestora mais
  antiga, ou, sem gestora, para o membro mais antigo, que ganha o acesso
  total; avisos `grupo_coordenacao_assumida`; a exclusão de conta roda a
  sucessão antes de anonimizar; (3) **aviso na tela** — Configurações do
  grupo mostra em vermelho "Só uma pessoa administra este grupo" enquanto
  `gestores === 1`, e o seletor de permissões passou a oferecer "perfil /
  gerenciar" a toda gestora. Fora do escopo, registrado: não há transferência
  voluntária da coordenação com a criadora viva e presente (ela sai e a
  sucessão age; ou concede o acesso total e pronto). Testes reescritos em
  `grupoMemberService.test.ts` (poder delegado, última gestora, sucessão).
  Doc: `docs/PERMISSOES_DE_GRUPO.md`.
- **Remover permissão de um membro pede confirmação.** O "x" da etiqueta é
  pequeno e vizinho de outros; um toque errado tirava o acesso sem aviso.
  Agora abre "Remover permissão?" (ou "Cancelar convite?") com o nome da
  pessoa e a permissão, avisa quando era a última permissão dela (ela sai do
  grupo), Voltar / Remover, e o Voltar do celular fecha o modal.
- **Conceder acesso: a busca de usuário explicava nada.** A operadora
  relatou "não busca o usuário e não consigo adicionar". Diagnóstico com os
  dados de dev: a API funciona como a revisão de segurança de 06/10 decidiu
  (nome só acha perfil PÚBLICO; perfil privado só pelo e-mail completo ou
  pelo @usuário, contra a extração de e-mails) — e as contas dela são
  privadas, então o nome não achava ninguém e a tela ficava muda; além
  disso, com o e-mail completo, era preciso tocar na pessoa na lista, senão o
  botão seguia desligado. Tela: dica permanente abaixo do campo com a regra;
  aviso âmbar "ninguém encontrado com X — perfil privado só pelo e-mail ou @";
  e-mail/@ exato com um resultado já fica selecionado; a pessoa escolhida
  aparece numa etiqueta verde (com x para trocar). Segundo relato
  ("ana.seller@example.com existe e não acha"): a conta era MEMBRO do grupo,
  e a busca escondia quem já tinha permissão — não havia como somar uma
  permissão a quem já estava dentro, e o aviso culpava o perfil privado.
  Agora a busca devolve membros marcados "já é membro" (só o criador fica de
  fora) e o aviso de e-mail exato sem resultado diz "confira o e-mail e se a
  pessoa já criou a conta". Teste da busca atualizado.
- **O aviso "só uma pessoa administra" some ao conceder o acesso total.**
  Ele lia `gestores` só no carregamento da tela; agora reconta no servidor
  depois de conceder ou remover permissão. Convite de acesso total ainda não
  aceito não conta (regra do servidor) — o aviso diz isso enquanto o convite
  estiver pendente.
- **"i" em cada membro: o histórico de acessos, inclusive de quem já saiu.**
  Pedido da operadora. Novo `GET …/members/:usuarioId/historico` (quem
  gerencia): toda concessão — convite, aceite, concessão direta, revogação,
  recusa, abrir mão — com quem fez e quando, e, derivado disso, quando a
  pessoa **entrou**, **saiu** (ficou sem nenhum acesso aceito, por si ou
  removida por alguém) e **voltou** ao grupo; o criador leva "criou o grupo".
  Modal "Acessos de Fulana" com linha do tempo colorida (entradas em verde,
  saídas e revogações em âmbar). "Quem já saiu do grupo" (link ao lado de
  "Anúncios excluídos") lista `GET …/members/antigos`: quem teve acesso
  aceito e hoje não tem nenhum, com a data da última saída, se saiu ou foi
  removida, "conta apagada" quando for o caso — e o mesmo "i". Tudo
  derivado da tabela de acessos, que já era append-only por soft delete:
  nenhuma coluna nova. Teste em `grupoMemberService.test.ts` percorre
  convite → aceite → entrou → revogado → saiu → voltou → saiu por si.
- **Plano do canal sem rosto** (`docs/PLANO_CANAL_SEM_ROSTO.md`). Da
  conversa "não quero ser vista, quero que meu produto seja visto": o canal
  (YouTube + recortes no Instagram) ensina Instagram, venda na Feirinha,
  atendimento e administração pelo celular, com voz e identidade fixas no
  lugar do rosto. Quatro trilhas, os vinte primeiros episódios mapeados às
  jornadas de `JORNADAS_A_PERCORRER.md`, molde de roteiro, produção (OBS,
  Kdenlive, dados de mentira, nada de URL interna), cadência quinzenal e o
  uso dos vídeos no onboarding e no WhatsApp. Trilha da Feirinha só se grava
  depois do congelamento e fica não listada até o lançamento. Fica para a
  operadora decidir se as trilhas genéricas vão ao ar antes do lançamento
  (choca com a regra de outubro de só filosofia e natureza no @feirinha.top).
- **Arrastar entre abas e sub-abas ficou fluido: um motor só, em três
  camadas** (`frontend/src/utils/swipePager.ts`; `useSubTabSwipe.ts` virou o
  registro nele; `App.vue`, `TopMenu.vue`, `Mercado.vue`). Pedido da
  operadora: "deixar as opções de arrastar para o lado mais fluidas". Antes
  eram três cópias do mesmo gesto (TopMenu, composable, Mercado), todas
  secas: só olhavam onde o dedo começou e soltou e trocavam a rota de uma
  vez. Agora: (1) **a troca desliza** — o conteúdo sai para um lado e o novo
  entra pelo outro, também quando se toca na faixa; (2) **a tela segue o
  dedo** em tempo real, com elástico na ponta de tudo; (3) **encaixe ao
  soltar** — um quarto da largura ou um peteleco rápido troca, menos que
  isso volta com mola. A pilha de pagers mantém a regra de antes: a faixa da
  tela anda primeiro e, na ponta, o passo sobe para as abas principais (sub-
  aba mais à esquerda/direita da vizinha). O painel por rolagem horizontal
  nativa (a terceira opção conversada) não convive com as sub-abas como
  rotas separadas; o encaixe do motor entrega a mesma sensação. Sem
  animação disponível (testes, `prefers-reduced-motion`) a troca é
  imediata, como era. Bloqueios mantidos e ampliados: carrossel, slider,
  scroll horizontal, modal/gaveta/lightbox, borda da tela (gesto de voltar
  do sistema), `data-no-swipe`. 13 testes novos do motor; suíte inteira
  verde (41 arquivos, 326). **Falta conferir no celular de verdade** — a
  sensação do gesto não se testa no jsdom.
  Detalhe técnico: `touch-action: pan-y pinch-zoom` entrou em `.app-scroll`
  para o navegador cuidar do pan vertical sozinho enquanto o motor cuida do
  horizontal.
- **Sob a lente, arrastar do Risco ZARC para a esquerda cai em Configurações
  do grupo** (`subabas.ts`, `SUBABAS_PERFIL_LENTE`). Pedido da operadora.
  Era regressão de hoje: quando a faixa pessoal virou Meu perfil | Grupos |
  Configurações, 'perfil' passou a ser a ponta direita e, sob a lente, o
  TopMenu empurrava 'perfil', que AtualizarPerfil redireciona para Produtos.
  A lente ganhou lista própria para o TopMenu ('perfil' | 'grupos'); o teste
  de `subabas` confere o pouso.
- **O risco azul da faixa acompanha o dedo** (`swipePager.ts`,
  `useSubTabSwipe.ts`, `TopMenu.vue`). Pedido da operadora: "o top menu
  acompanhar a velocidade da rolagem da tela para os lados". Enquanto a
  tela anda, o risco embaixo da aba (o `.n-tabs-bar` do Naive UI) desliza
  proporcionalmente entre a aba atual e a vizinha, na faixa que está em
  jogo: a de sub-abas (teleportada em `#topmenu-actions-slot`) ou, na ponta
  dela, a das abas principais. Ao soltar, termina o percurso ou volta junto
  com a tela; depois da troca o próprio Naive escreve os valores finais.
  Depende de um detalhe interno do Naive (left/max-width do risco,
  conferido na 2.44.1): se mudar, o risco volta a só andar no fim e o
  teste acusa. 5 testes novos. **Conferir no celular** junto com o
  arrastar.

## 2026-10-21 — Revisão de segurança (2ª rodada); confirmação automática de Pix pelo banco de quem vende (D68); "Ver produção" no azul do Compartilhar; visitas à vitrine hora a hora; subabas do grupo no topo
`sem commit ainda` · segurança (`auth.controllers.ts`, `emailService.ts`, `twoFactorService.ts`, `sessionAuth.ts`, `configGuard.ts`, `openFinanceService.ts`, `index.ts`, manifests, `.gitignore`, `k8s/staging/ingress.yaml`, testes) · front (`ProdutoCard.vue`, `VisitasVitrineLinha.vue`, `AtualizarGrupo.vue`, `AtualizarPerfil.vue`, `AuthStore.ts`, `subabas.ts`) · back (`vitrineVisitaService.ts`, testes) · conta bancária com API (`pixBanco/*`, `cofre.ts`, `contaBancariaApi.controllers.ts`, `compraService.ts`, migração `migracao_2026-10-21_conta_bancaria_api.sql`, `ContaBancariaPix.vue`, `Mercado.vue`, docs D68)

- **Revisão de segurança do sistema inteiro, com correções no mesmo dia**
  (`docs/REVISAO_SEGURANCA_2026-10-21.md`). Quatro leituras por área
  (autenticação, autorização, entrada/injeção, infraestrutura), audit de
  dependências e um pentest curto na API local. O mais grave: reconfigurar o
  2FA ou trocar os códigos de backup só pedia a senha — uma sessão roubada
  desligava o 2FA por fora da trava de 13/10; agora exige o código do
  aparelho, como a desativação. Também: e-mails de alerta com escape (o
  user-agent vinha do atacante), teto por conta no código 2FA por e-mail,
  recuperação de 2FA que não apaga mais a exigência, apagar conta pede a
  senha, "confiar neste aparelho" só nos 15 min após entrar, token do stream
  fora da URL em produção, segredo de exemplo do webhook Open Finance
  tratado como ausente, limitadores nas leituras públicas, `proxy-addr`
  crítico e mais vinte e tantas dependências atualizadas (API e frontend com 1
  item residual cada, só em tempo de build), binário, uploads e scripts de
  depuração fora do git, ingress de staging com HSTS/CSP. Dez testes novos
  em `revisaoSeguranca2026-10-21.test.ts`; suítes afetadas passam.
  **O que fica com a operadora** está no início do relatório: derrubar os
  túneis `cloudflared` (a API de dev continua na internet), trocar os
  segredos vazados (o do Sightengine em uso ainda é o do histórico), acertar
  o `.env.docker` e reconstruir as imagens para as dependências novas
  valerem no container.

- **A aba Perfil sob a lente de grupo ganhou faixa de subabas no topo:
  Produtos | Membros | Configurações.** Era o menu de baixo "Configurações |
  Produtos | Membros" — o único lugar do app em que subviews ficavam embaixo;
  Plantas e o Perfil pessoal já usavam a faixa do TopMenu, que sob a lente
  ficava vazia. Produtos leva o logo da Feirinha Top (o mesmo da aba Mercado):
  a vitrine do grupo é a feirinha do grupo. Deslizar entre as três passou a
  funcionar (mesmo `useSubTabSwipe` das outras telas), a barra de baixo saiu e
  a tela ganhou a altura dela. Vale também fora da lente, quando se abre um
  grupo a partir de Meus grupos — uma forma só. O pouso vindo de Plantas
  continua em Configurações (ponta direita), como a regra do swipe manda;
  teste em `subabas.test.ts`.

- **Visitas à vitrine: o gráfico passou a trocar junto com o período.** Ao
  tocar 7 dias / 30 dias / Tudo ou mexer nas datas, as linhas de origens que
  saíram da janela ficavam no gráfico até fechar o modal — o ECharts fundia a
  opção nova na antiga. Agora a opção substitui a anterior (`notMerge`), e uma
  resposta atrasada de um período anterior é descartada em vez de sobrescrever
  a atual (tocar dois presets em seguida mostrava o errado).
- **Janela de um dia só mostra as visitas hora a hora.** Novo preset "Hoje"
  (e Início = Fim nas datas): o servidor devolve `por_hora`, da 0h até a hora
  de agora — a linha cresce conforme o dia passa — ou até as 23h num dia que
  já acabou; horas sem visita entram em zero, como os dias. Gráfico e tabela
  ("Por hora", faixa 08h–09h) seguem a mesma lista; janelas maiores continuam
  por dia. Testes do serviço cobrem a janela de hoje, "Tudo" com visitas só
  hoje e um dia inteiro passado (24 horas zeradas).

- **O slide "Ver produção" do card de produto (folha + rótulo) passou do
  branco para o mesmo azul `info` do botão Compartilhar.** Pedido da operadora,
  seguindo a convenção de outubro: azul = o que é clicável e leva a outra tela.
  A cor vem do tema (o `estiloLink` que o card já usava para o nome do grupo e
  os sinais do carrinho), não de um hex fixo; a sombra sobre a foto ficou.
- **Confirmação automática de Pix pelo banco de quem vende (D68).** A
  operadora perguntou se dava para a vendedora cadastrar a própria conta Efí
  e receber a confirmação dos Pix sem a plataforma intermediar; depois pediu
  para escolher o banco mais abrangente e barato e orientar quem quiser a
  abrir conta nele. Pesquisa: a API Pix é padrão do Banco Central (igual em
  todo banco); a Efí Pro é a única com API para pessoa física; Inter/Cora/
  Sicoob exigem CNPJ; nenhum confirma de graça pela API (Efí 1,19%, Cora 1%
  com teto de R$ 0,50). Implementado: tabela `conta_bancaria_api`
  (credenciais da pessoa OU do grupo, cifradas por `COFRE_CHAVE` com AES-GCM
  e AAD), cliente agnóstico da API Pix (`clienteApiPix.ts`) + perfil Efí
  (`perfisBanco.ts`), "Testar e ativar" em 5 etapas legíveis (recusa
  aplicação com `pix.send`; cobrança de 1 centavo criada e cancelada;
  webhook registrado e lido de volta), checkout cria a cob no banco da
  favorecida com o mesmo txid (QR dinâmico; banco fora = estático), três
  caminhos de confirmação (webhook `/webhooks/pix/:token`, varredura a cada
  2 min, consulta "já caiu?" da tela) todos reconsultando o banco antes do
  mesmo `markPaidByTxid`. Tela: caixa `ContaBancariaPix.vue` no perfil e nas
  configurações do grupo (guia passo a passo da Efí, senha em tudo, segredos
  nunca voltam); no Mercado o comprador lê "confirmado sozinho" e o modal
  vigia; a vendedora vê "confirmação automática" com a baixa manual como
  saída de emergência. `PIX_BANCO_ATIVO` + `COFRE_CHAVE` + `API_BASE_URL`
  https (trava no boot). 14 testes novos no backend (banco falso em
  memória), 4 no front; `check-schema-sql` confere. Doc com o raciocínio de
  cada precaução: `docs/CONFIRMACAO_AUTOMATICA_PIX.md`. Fica para a operadora:
  confirmar com o suporte da Efí que a Efí Pro libera API Pix com webhook
  para CPF e se há aprovação; cláusula nos Termos de Uso (mandato para emitir
  cobranças na conta da vendedora); testar de ponta a ponta no sandbox da
  Efí com uma conta real atrás de URL https.

- **Banco de Mentira da API Pix: a jornada da confirmação automática dá para
  percorrer em dev sem conta em banco nenhum.** A operadora pediu a opção
  pronta, segura, fácil de ligar e preparada para outros bancos — e conhece o
  sistema andando pelas jornadas; mas testar a conta Efí exigia conta real,
  sandbox e túnel https. Entrou um segundo perfil em `perfisBanco.ts`, o
  "Banco de Mentira (só testes)", cujo transporte responde a API Pix do BC em
  processo (`bancoSimulador.ts`): token com escopos, cob, webhook — sem
  rede, sem certificado, sem https. Regras de brinquedo no guia da tela:
  Client ID terminado em `-send` ganha `pix.send` (para ver a ativação ser
  barrada); chave com "errada" é recusada na cobrança. O QR do pedido vira o
  endereço de `/pix-simulador/pagar/<txid>` (lido no celular, abre a página
  do banco; no modal há "Pagar no banco de mentira"); "Pagar com biometria
  (de mentira)" marca CONCLUIDA e entrega o aviso ao webhook registrado —
  daí em diante é o caminho de um banco real (reconsulta → `markPaidByTxid`),
  e o modal do comprador, que já perguntava "já caiu?", fecha o ciclo. O
  núcleo ganhou o que faltava para um banco "diferente": certificado
  `nenhum`, webhook sem exigir https por perfil, transporte por perfil — e
  nada mais mudou, o que é a prova de que trocar de banco é um perfil novo.
  Em produção o perfil não existe (lista não oferece, linha salva é
  ignorada no checkout, rotas 404). Estado em `API/data/pix-simulador.json`
  (fora do git) para sobreviver ao restart do nodemon. 4 testes a mais no
  backend (18) e 1 no front (5): lista por ambiente, recusa por `-send`,
  jornada inteira com webhook em processo, produção ignora.

## 2026-10-20 — "+ venda" no card do produto; anúncio é sempre de alguém; anúncio "do grupo" sem repasse; perfil do grupo é a vitrine
`sem commit ainda` · front (`GastosResumo.vue`, `Mercado.vue`, `ResponsavelSelect.vue`, `GrupoPerfil.vue`, `AtualizarGrupo.vue`, `TopMenu.vue`) · back (`produtoVendaService.ts`, `compraService.ts`, `gastoService.ts`, testes) · banco (`do_grupo`) · dados

- **Perfil do grupo = a vitrine do grupo, com o cabeçalho editável.** Pedido
  da operadora: sob a lente, a aba Perfil do topo e o menu de baixo do grupo
  devem mostrar o mesmo que o comprador vê ao tocar o nome do grupo num card
  de produto (`/g/:slug`), mas com o cabeçalho de hoje (foto, nome, @,
  descrição, contatos e horários, com lápis para quem gere). `GrupoPerfil.vue`
  ganhou a linha de Compartilhar (e visitas, para quem gere) e as duas metades
  da página pública — "Anúncios do grupo" (os mesmos cards, com o controle de
  quantidade) e "Membros" (todos, como antes). O menu de baixo do grupo passou
  de "Configurações | Perfil do grupo" para "Configurações | Produtos |
  Membros", igual à barra da página pública (`?aba=membros` na rota
  `grupo-perfil`). A aba Perfil do topo sob a lente agora abre esse perfil
  (`grupo-perfil`), não mais as configurações; `/grupos` sob a lente continua
  caindo nas configurações. A prateleira é carregada por id
  (`GET /auth/produtos?grupo_id=`), porque o grupo pode ainda não ter @ — sem
  @, a linha do Compartilhar diz para definir o @. Testes: `GrupoPerfil.test.ts`
  (vitrine: carrega por id, mostra anúncios/membros conforme a metade, botão
  Compartilhar vs. aviso sem @) e `grupoLens.test.ts` (filtro `grupoId`).

- **Lixeira de anúncios: reprovados e esgotados também, com "Editar", e
  recuperar passa pela aprovação.** "Anúncios excluídos" passou a listar três
  saídas da prateleira — excluído, reprovado pelo grupo (com o motivo e quem
  reprovou) e estoque esgotado — cada uma dizendo por que está ali. Todo item
  tem "Editar" (o mesmo modal de Meus anúncios, com estoque, preço e fotos)
  antes de voltar. "Recuperar" num anúncio de grupo zera o carimbo de
  aprovação e manda para a fila ("Recuperar e enviar para aprovação");
  pessoal volta pausado, como antes. Esgotado não tem "Recuperar": repõe-se o
  estoque editando e ele volta sozinho — e Meus/Nossos anúncios não mostram
  mais anúncio sem estoque. "Recuperar" abre direto o modal de edição (título
  "Recuperar anúncio", aviso do que vai acontecer, botão "Salvar e
  recuperar"): a pessoa confere estoque e preço e o salvar conclui —
  só o excluído passa pelo `restaurar` (reprovado e esgotado voltam pela
  própria edição, que zera a aprovação — chamar `restaurar` neles dava
  "não está excluído nem reprovado" como erro); na lente do grupo a mensagem
  é sempre "foi para a fila de aprovação", na pessoal o esgotado volta quando
  o estoque salvo é maior que zero (sem estoque, avisa que segue na lixeira).
  Fechar a edição sem salvar não recupera. É o único botão do item (o
  "Editar" separado saiu a pedido da operadora). O "Salvar e recuperar" pede
  confirmação ("Recuperar anúncio?"), como o "Publicar anúncio?". Back: `listExcluidos` classifica
  (`motivo_lixeira`), `listMine` filtra estoque, `restaurar` aceita reprovado
  e reseta aprovação; testes em marketplaceService e grupoLens.
- **"Publicar anúncio?" pede confirmação.** No modal "+ Anunciar produto", o
  botão agora abre um "Publicar anúncio?" com o título e em nome de quem sai
  (grupo ou vitrine própria), com Voltar/Publicar — contra o clique sem
  querer. As validações do formulário (peso para Correios, perecível) rodam
  antes de abrir a confirmação; o Back do celular fecha a confirmação primeiro.
- **"Vincular produção" saiu do cadastro do anúncio.** O modal "+ Anunciar
  produto" não oferece mais o seletor de plantios/colheitas/fabricações: o
  vínculo se faz depois, pelo ícone do card (modal "Vincular produção"), com a
  produção já cadastrada na aba de produção. Sem produção no cadastro, o
  "Automático" do "De quem é" é sempre quem anuncia.
- **Botão Voltar do celular fecha o dropdown aberto.** Pedido da operadora no
  modal de anunciar produto, estendido ao app todo: com um `n-select`,
  `n-auto-complete`, `n-date-picker`, `n-time-picker` ou `n-dropdown` aberto,
  o Back fecha só ele — não sai da tela nem fecha o modal de baixo. Como os
  menus do Naive UI nascem teleportados no `<body>` (e fecham escondidos com
  `display: none`), um observador global (`utils/dropdownBackClose.ts`,
  instalado em `main.ts`) vê o menu aparecer, empurra o marcador de histórico
  e, no popstate, manda Escape ao menu (ou ao gatilho, no date picker) —
  marcando o evento para os tratadores dos modais cederem a vez. Teste com
  componentes reais (select, date picker, select dentro de modal).
- **Conferência das contas: `pnpm conferir:financas`.** Receio da operadora:
  "e se o repasse ou as finanças estiverem com erro de cálculo?". Novo script
  `API/scripts/conferir-financas.ts` percorre todas as vendas pagas e prova
  três camadas — o split congelado fecha sozinho (itens, frete, plataforma +
  grupo + produtores, proporção dos quinhões, colunas do pagamento); os
  repasses batem com os quinhões (ninguém recebe mais, quem recebe recebe
  inteiro, só quem está no split, lote = soma das linhas, lotes substituídos
  à parte); e as telas (Repasses por pessoa, pendências, Comissão) somam o
  que o banco diz. Resultado no dev: 137 vendas, 14 lotes, tudo fecha. Dois
  falsos alarmes da primeira rodada viraram regra do script: lote substituído
  após comprovante recusado não tem linhas, e pendências traz o frete dos
  entregadores além dos quinhões. Guia para a operadora repetir a prova na
  mão, com uma venda só, em `docs/COMO_CONFERIR_AS_CONTAS.md`.
- **Trocar a dona não mexe nos repasses passados — e agora nem no destaque.**
  Pergunta da operadora confirmada: o split é congelado na compra, então
  pendências, lotes e comissão não mudam quando a dona do anúncio troca; só
  as vendas seguintes. O único ponto que lia a dona atual era o "meu" de cada
  item no comprovante do lote; o split passou a guardar os anúncios de cada
  favorecido (`produtores[].post_ids`) e o destaque lê daí (compra antiga sem
  o campo cai na dona atual, como antes). Teste: troca a dona depois da venda
  e o lote continua marcando o item certo.
- **Anúncio "do grupo" sem repasse.** Pergunta da operadora: "os repasses são
  vinculados a quem é o dono atribuído do produto?" Sim — e por isso não
  havia como anunciar algo que é do grupo mesmo (cesta coletiva, mutirão) sem
  gerar quinhão para alguém. Nova coluna `produto_venda.do_grupo` e a opção
  **"Do grupo (sem produtor)"** no seletor "De quem
  é" do anúncio (criar, editar, vincular produção e "trocar dono" das
  Finanças). No split, o subtotal desse anúncio vai inteiro para o grupo,
  fora da porcentagem e do rateio; nenhum favorecido, nada em Repasses. A
  visão Comissão traz "Do grupo" como linha própria. Migração
  `migracao_2026-10-20_anuncio_do_grupo.sql`; regra em
  REGRAS_DO_MARKETPLACE.md §5 e no DECISION_LOG (adendo 2 do D42).

- **"+ venda" em vez de "+ ganho"** no card do produto em Finanças. O botão já
  abria o formulário de venda (quantidade × preço) e o modal já se chamava
  "+ venda"; só o rótulo do botão ficou para trás. Nas categorias avulsas
  continua "+ ganho", porque ali o lançamento é um ganho livre.
- **Anúncio de grupo é sempre de alguém.** Na jornada, a "Farinha de teste"
  da Maria Vendedora e o "Feijão do Mutirão" do José Vendedor apareciam como
  **Feirinha da Esquina** nas Finanças do grupo. Causa: o seletor "De quem é"
  no padrão "Automático" herdava a dona da produção vinculada e, sem produção,
  deixava o anúncio "do grupo"; os anúncios do seed nasceram assim. Regra
  nova: pessoa escolhida → ela; senão a dona da produção vinculada; senão
  **quem publicou**. Vale na criação e na edição (limpar o campo volta para
  quem publicou), e as Finanças do grupo mostram anúncio antigo sem
  responsável como de quem publicou — a mesma regra que o repasse já usava
  para pagar. "Do grupo" continua só para planta, produto artesanal e
  lançamento. Rótulos dos seletores no anúncio explicam ("Quem publicou o
  anúncio"); testes de histórico, lente, comissão e repasse ajustados
  (DECISION_LOG, adendo do D42).
- **Dados:** os 9 anúncios de grupo sem dona receberam quem os publicou
  (Farinha de teste e Farinha de Mandioca → Maria; Feijão do Mutirão e Cesta
  de Couve → José; Bolo e cestas de QA → Gustavo; Semente de Milho → José, na
  rede de sementes, que ainda não tinha suas pessoas criadas), cada um com
  uma linha nova na trilha "Histórico de quem é".

## 2026-10-19 — Finanças do grupo: um drawer por venda e por gasto; "+ gasto" sem atividade
`sem commit ainda` · front (`GastosResumo.vue`, teste) · back (`gastoService.ts`)

Pedido da operadora na jornada: no card do produto em Finanças do grupo, o
"Detalhes" abria um drawer "vendas" cujo cabeçalho repetia o nome do produto
logo abaixo do título do card; os gastos tinham o mesmo desenho (um drawer por
processo, com o nome da planta ou "Produção" no cabeçalho, e só dentro o gasto).

- **Um drawer por venda.** Sob "Detalhes", cada compra é uma linha própria:
  badge "venda", a **data da venda** como título e, embaixo, "Cliente Fulano
  de tal", unidades e a etapa ("separado, a entregar"); o valor recebido à
  direita. (Primeira versão da manhã trazia "Pedido #xxxxxxxx" no título;
  a operadora pediu data no título e cliente embaixo.) Abrindo: cliente,
  unidades, preço por unidade, total, etapa, dona do anúncio e o link azul
  "Abrir em Nossas Vendas — Pedido #…" (Minhas Vendas fora da lente), mesmo
  deep link de antes. O título do anúncio não aparece mais dentro do card.
  Back: cada linha de compra do resumo (`/auth/gastos/resumo`) passou a
  trazer `cliente` — nome do perfil de quem comprou ou, em compra em nome
  de grupo, a razão social/nome do grupo comprador.
- **Um drawer por gasto**, no mesmo desenho: badge "gasto", nome, data e
  valor no cabeçalho; dentro, a que processo ele pertence ("Produção ·
  05/01 · ver", que abre a atividade; ou o nome da planta), descrição,
  comprovante, "Cadastrado por", "De" e os botões de editar/remover.
- **O rótulo do "Detalhes" conta o que está dentro**: "2 gastos · 3 vendas ·
  1 lançamento" — antes contava processos e produtos.
- **"+ gasto" sem atividade.** O seletor de atividade do modal abre com a
  opção "Sem atividade — só no produto" no topo, placeholder "(opcional)" e
  a frase "Sem atividade, o gasto fica só no produto deste card". Escolher
  essa opção salva o gasto como lançamento manual da espécie/produto, sem
  criar nenhuma produção (o texto da opção nunca vira título de atividade
  nova). O back já aceitava alvo nulo; o que faltava era a porta na tela.
- Testes: drawer por venda, drawer por gasto e o caminho "Sem atividade"
  em `GastosResumo.test.ts` (73 passam).

---

## 2026-10-17 — Minhas finanças da lente: um card por produto; abas reordenadas
`sem commit ainda` · front (`GastosResumo.vue`, `MinhasPlantas.vue`, testes)

Pedido da operadora na jornada: em "Minhas finanças" sob a lente do grupo,
cada produto aparecia duas vezes — o card da minha parte (vendas, quinhão)
em cima e, embaixo, o card do ledger próprio com "+ gasto / + ganho".

- **Um card por produto.** O card do ledger (dono = eu) é o único: ganhou o
  bloco "Minhas vendas no grupo" com unidades, Vendido / Grupo / Quinhão e
  as compras discriminadas — o anúncio vendido é casado com a linha pelo id
  do anúncio. As fotos do anúncio entram no carrossel do card. O "+ gasto /
  + ganho" continua no "Detalhes" do mesmo card. Produto vendido sem linha
  no ledger (caso raro) segue no desenho antigo, para nada sumir.
- **Produto sem venda no período continua aparecendo**, com a frase
  "Nenhuma venda sua deste produto no período" (ou "no grupo ainda", no
  filtro Tudo).
- **Cada venda é clicável** e abre o pedido em Vendas (Nossas vendas sob a
  lente, Minhas vendas fora dela) pelo mesmo deep link do push
  (`?venda=<id>`). Vale também para as linhas de compra do drawer "vendas"
  da lente pessoal. Texto do link em azul, como manda a convenção.
- **Ordem das abas do topo** (igual nas duas lentes): Finanças do grupo na
  ponta direita; à esquerda dela, Minhas finanças; à esquerda, Produção.
  ZARC e Repasses (só lente) ficaram à esquerda de Produção — escolha minha,
  a operadora não falou delas; fácil de mover. O swipe segue a mesma ordem.
- **Swipe entre abas principais** (mesma tarde): vindo de "Aprovar anúncios"
  e arrastando para voltar, o gesto caía em Risco ZARC — o TopMenu tinha a
  ponta direita de Produção fixada em `zarc`. Agora a ordem das sub-abas
  vive em `utils/subabas.ts`, usada pela faixa, pelo swipe interno e pelo
  TopMenu: entrar por uma aba vindo da direita cai na sub-aba mais à direita
  (Finanças do grupo); vindo da esquerda, na mais à esquerda (ZARC). Teste
  `subabas.test.ts`.
- **Etapa do pedido nas linhas de venda** (fim do dia). Pergunta da operadora:
  "as vendas são contabilizadas só depois de entregues?". Não — entram na
  baixa do Pix (status pago, separado, conferido, entregue; a data é a do
  pagamento). Decidimos manter a regra (é o dinheiro que entrou; repasse e
  quinhão já seguem o pagamento; devolução/reembolso tiram da conta) e
  mostrar a obrigação aberta: cada linha de venda em Finanças (drawer
  "vendas", bloco "Minhas vendas no grupo", card remanescente) traz
  "pago, a entregar" / "separado, a entregar" / "conferido, a entregar";
  entregue não marca nada. A API passou a devolver `status` nas linhas de
  compra dos três resumos (ledger, comissão, minha parte).
- Testes: `GastosResumo.test.ts` (card unificado, produto sem venda, produto
  órfão, clique na venda) e `MinhasPlantas.subabas.test.ts` (ordem nas duas
  lentes). Pendência conhecida, anterior a hoje: `vue-tsc` acusa duas
  comparações de tipo em `MinhasPlantas.vue` (modal "Compartilhar com
  grupo", `compartilharAlvo?.tipo === 'planta'`) vindas do trabalho não
  commitado de dias anteriores.

## 2026-10-17 — Criadora do grupo "sem acesso" à produção do próprio grupo
`sem commit ainda` · front (`GrupoPermissoes.ts`, `AuthStore.ts`, teste novo do store)

Relato da jornada: a criadora do grupo não conseguia editar a produção
porque "não tinha acesso a gerenciar a produção". Dia de diagnóstico mais
do que de código.

- **O servidor nunca negou.** Conferido pelo container e por login real da
  conta de teste criadora (`maria.seller`, lente do grupo): `minhas-permissoes`
  devolve `can_manage: true, is_creator: true`; o detalhe da produção vem com
  `pode_gerenciar: true`; o PUT da produção e a lista de gastos respondem 200.
  A regra do backend (criadora = todos os grants, `GrupoAuthService.canManage`)
  está correta e tem teste.
- **Quem fechava a porta era o store de permissões do front.** Ele lia as
  permissões da lente uma vez por troca de lente, e QUALQUER erro (401 de
  sessão caída, API reiniciando, rede) virava "sem acesso" e marcava a lente
  como resolvida. Nada recarregava depois. O caminho concreto: app aberto com
  a lente do grupo salva no aparelho → a sessão tinha expirado (ou o aparelho
  não foi reconhecido) → a leitura das permissões levou 401 → a tela de login
  → a pessoa entra de novo (sem recarregar a página) → a lente continua a
  mesma, as permissões continuam "nenhuma" → a criadora vê "Você não tem
  acesso" e nenhum controle de edição na produção do grupo. No dev, a API
  reiniciando (tsc --watch) dava o mesmo efeito.
- **Correção.** O store só decide "sem acesso" com uma resposta de verdade
  (403 de permissão, 404). 401 fica "ainda não sei" (as telas ficam em
  carregando, não em "sem acesso"); 5xx/429/rede tentam de novo em
  0 / 0,4 / 2 / 5 s, o mesmo ritmo do `checkAuth`. Uma troca de lente ou um
  login no meio descartam a carga antiga. O AuthStore passa a chamar
  `recarregarPermissoes()` depois de todo login bem-sucedido (direto e por
  2FA), porque a lente sobrevive à sessão e a leitura feita no boot não vale
  para a sessão nova.
- Teste novo `GrupoPermissoes.test.ts` (5 casos: criadora, 403 real, 401 +
  login, API reiniciando, troca de lente no meio). Suíte do front rodada
  inteira.
- Para a operadora: se a tarja "Você não tem acesso" aparecer de novo para
  quem criou o grupo, trocar de lente e voltar (ou recarregar a página) já
  resolvia antes; agora não deve mais acontecer depois de um login.

---

## 2026-10-16 — Anúncio sem produção aparece em Produção; "+ produção" já nasce vinculado (D65)
`sem commit ainda` · API (`producaoDoAnuncioService.ts` novo, atividade.controllers, marketplace.controllers, index, validationPerfil, produtoVendaService), front (`MinhasPlantas.vue` + teste), docs (DECISION_LOG, ATIVIDADE_UNIFICADA)

A pergunta veio da jornada da venda: "e se cada produto que aparece nas
finanças aparecesse na produção, e a pessoa só adicionasse a atividade
vinculada?". Hoje eram dois lugares — cadastrar a produção em Produção,
depois ir ao Mercado e "Vincular produção" num seletor — e Finanças já
denunciava a lacuna com a linha "produto do mercado".

- **Seção nova em Produção: "Produtos do mercado sem produção".** Lista os
  anúncios da lente que não têm nenhuma produção vinculada (foto, título,
  espécie ou "produto do mercado", dona sob a lente, "pausado" quando for o
  caso). Mesma partição do Mercado: pessoal = os meus fora de grupo; grupo =
  os aprovados do grupo. `GET /auth/produtos/sem-producao`, gate
  `producao / visualizar`.
- **"+ produção" no anúncio.** Abre o mesmo modal de produção, com um aviso
  antes de salvar: a produção fica vinculada ao anúncio e nasce **pública**,
  e um produto com o nome do anúncio passa a guardá-la em Produção. O envio
  leva `produto_venda_id`; a API acha o produto artesanal de alguma produção
  já vinculada ou cria um com o título do anúncio (mesma lente, mesma dona),
  pendura a produção nele e vincula pelo caminho do "Vincular produção" do
  Mercado — a produção vira pública, o histórico do anúncio registra o evento
  e, em anúncio do grupo, ele volta para a fila de aprovação como em qualquer
  edição. Gerenciar o anúncio é conferido além da lente; anúncio pessoal sob
  a lente do grupo (e vice-versa) é recusado antes de criar qualquer coisa.
- **As duas telas passam a mostrar as mesmas linhas.** Depois da primeira
  produção o anúncio sai da seção e vive no card do produto; em Finanças a
  venda deixa "produto do mercado" e cai na linha do produto. A tela rola
  até o card novo. O modal do Mercado continua para vincular uma produção a
  mais de um anúncio.
- Testes: suíte nova da API (lista, cria produto + produção pública + vínculo,
  reaproveita o produto na segunda, recusa quem não gerencia e lente errada)
  e teste do front (seção, aviso, `produto_venda_id` no POST, recarga dos
  dois lados).
- Fora da lista de fechamento do congelamento (2026-10-13); feito por decisão
  explícita da operadora no mesmo dia da ideia.
- Fechamento (sessão seguinte, mesma manhã): suítes da API `producaoDoAnuncio`,
  `marketplaceService` e `produtoVendaResponsavelHistorico` verdes (112 testes),
  teste do front verde, `tsc` da API sem erros, e a listagem conferida contra o
  banco de dev pelo container (4 anúncios pessoais e 4 do grupo sem produção).
- **Depois: o anúncio sem produção virou um card igual ao de produção.** A
  operadora pediu "os cards da produção igual os cards que tinham antes para
  adicionar as atividades". A seção deixou de ser uma lista de linhas: cada
  anúncio é um card no molde do card de produto — dona no topo (sob a lente),
  título com avatar e a espécie (ou "produto do mercado") embaixo, etiqueta
  "pausado", link "anúncio" para a página dele no Mercado, carrossel com todas
  as fotos do anúncio, descrição, e a seção "Produções (0)" com o seu
  "+ produção". Nada no card é editável (o anúncio se edita no Mercado) e o
  "Ver excluídas" fica escondido (`ocultar-excluidas` em `AtividadesLista`). A
  API passou a devolver `descricao` e `imagens[]` além da primeira foto.
- **O modal "+ produção" ficou só com data e descrição (e as fotos).** A
  operadora pediu: "no modal de cadastrar, cadastre apenas a data e a
  descrição". Saíram quantidade, unidade, tempo trabalhado, lote e o seletor
  de origem — tudo isso continua editável depois, no detalhe da produção.
- **Saiu o encadeamento origem → derivada (D66).** "Retire a origem e a
  derivada das atividades da produção. É overengineering." Com o tipo único,
  a produção já se agrupa pela planta / pelo produto; a cadeia era uma segunda
  árvore com regras próprias que ninguém olhava. Foram embora a coluna
  `origem_id` (migração aplicada no dev; o SQL canônico confere pelo
  `check-schema-sql.sh`), as rotas `/origem` e `/derivadas`, as seções
  "Origem" / "Derivadas" e o "+ produção derivada" do detalhe, e os dois
  degraus de herança que a cadeia alimentava (responsável do anúncio, gastos
  por anúncio, fechamento ao compartilhar com o grupo). Testes da API e do
  front ajustados.
- **Fotos dos anúncios nos cards de Produção e de Finanças.** O produto
  criado pelo "+ produção" do anúncio nascia sem foto, com o anúncio cheio
  delas. Agora o card de produção mostra, depois das fotos próprias, as dos
  anúncios ligados pela proveniência (etiqueta "foto do anúncio"; não se
  apagam ali), e a linha de Finanças ganha as mesmas fotos mesmo sem venda no
  período. Teste da API cobre os dois lados.
- **"Ver tudo" dos gastos sem comprovante sempre alcançável.** Com "ver só
  esses" ligado, um período ou dono em que todos tinham comprovante apagava o
  botão de volta — a lista ficava vazia e os cards não voltavam. O botão fica
  enquanto o recorte estiver ligado, e a lista vazia também oferece "ver
  tudo". Teste do front cobre o caminho. Candidato ao relato "depois de
  consultar os gastos em Finanças do grupo não vejo os cards"; a confirmar
  com a operadora, porque a extensão do navegador não estava conectada para
  reproduzir.
- **O card padrão virou o ANÚNCIO, em Produção e em Finanças (D67).** "A
  farinha de mandioca artesanal está listada sob mandioca. Coloque apenas
  cards referentes aos anúncios." Finanças agrupava por espécie; agora cada
  anúncio da lente é uma linha e gasto, venda e lançamento caem no anúncio
  que a produção abastece (produção → planta → produto → espécie). Produção
  lista todo anúncio com as produções dentro; o produto artesanal só tem
  card próprio sem anúncio. Lançamento no card do anúncio ganhou a coluna
  `produto_venda_id` (migração aplicada no dev; SQL canônico confere). No
  grupo feirinha-da-esquina: 9 linhas, todas de anúncio; "mandioca" sumiu e
  a farinha ficou com a lenha e as vendas dela. Testes da API e do front
  ajustados à regra nova.
- **A produção mais recente vem aberta no card.** A operadora perguntou se
  várias produções por produto era overengineering. No modelo não é (cada
  lote tem data, fotos e gastos próprios, e a proveniência do comprador é de
  um lote), mas na tela a lista era um toque a mais. Agora o card mostra a
  mais recente já aberta (foto grande, data, descrição, quantidade, lote) e
  as anteriores ficam recolhidas em "lotes anteriores (N)"; o botão vira
  "+ novo lote" quando já existe uma. Teste do front cobre.
  **Noite: ficou só a mais recente.** "Faça essa versão da produção mais
  recente": saíram do card a lista recolhida de lotes anteriores e o contador
  "· N lotes". O card mostra uma produção, a atual; os lotes antigos continuam
  no banco, em Finanças e no histórico. O "+ novo lote" fica (cria a próxima,
  que passa a ser a mostrada). Teste do front ajustado.
- **Quem gerencia a produção edita qualquer produção do grupo.** "Deixe que
  quem tem acesso a gerenciar a produção possa editar todas as produções." A
  API já aceitava (dona, admin raiz ou membro com `producao / gerenciar` do
  grupo dono passam no `canManage`), mas o detalhe da produção só ligava os
  controles de edição (lápis, visibilidade, fotos, anotações, horas, excluir)
  para `is_owner` — quem cadastrou. Agora `GET /auth/atividades/:id` devolve
  `pode_gerenciar` (o mesmo `canManage`) e a tela liga os controles por ele;
  `is_owner` segue como autoria. Testes: API (`grupoLens`: membro com o grant
  vê `pode_gerenciar` true e edita; estranho vê false e é recusado) e front
  (controles aparecem sem `is_owner`, somem com `pode_gerenciar` false).
  Fora: "Ver excluídas" e restaurar continuam só de quem cadastrou.
  Vale para o modal aberto pelo card do produto e pelo anúncio sem produção.
  Quando se abre por "+ produção derivada" no detalhe, a origem continua indo
  no envio, só não aparece mais como campo. O catálogo de unidades deixou de
  ser carregado nesta tela (só servia ao seletor que saiu).

## 2026-10-14 — "De quem é" nas finanças: dono em tudo, filtro por dono e a face "Minhas finanças" passa a lançar
`sem commit ainda` · API (gastoService, gasto.controllers, grupoContexto, validationPerfil, index, schema + SQL + migração, grupoLens.test), front (GastosResumo + teste), docs (DECISION_LOG, PERMISSOES_DE_GRUPO)

A pergunta do dia foi "como cada pessoa do grupo registra o que gastou e
ganhou na coisa dela?". A resposta mexe em três lugares da tela de finanças
sob a lente:

- **Toda produção tem dono.** Plantação e produto já tinham "de quem é"
  (D42); a **atividade** (a categoria do ledger, terceiro tipo do
  "+ produção") não tinha — os donos do card eram só os dos lançamentos.
  Agora a atividade tem a sua pessoa (`atividade_avulsa.responsavel_pessoa_id`,
  migração `migracao_2026-10-14_atividade_avulsa_responsavel.sql`). O
  "+ produção" pergunta "de quem é" para os três tipos, e cada card de
  Finanças do grupo ganhou um botão **"trocar dono"** (ícone de pessoa com
  lápis) no canto superior direito — o mesmo botão entrou nos cards de
  plantação e produto de **Nossa produção**, ao lado da visibilidade. Na
  plantação de Finanças vale para todas as plantas daquela espécie no grupo
  (o modal avisa quantas); no produto e na atividade vale para a entidade.
  Plantação e produto pedem `producao / gerenciar`; a atividade,
  `financeiro / gerenciar`.
- **Toda produção é atribuível — inclusive a atividade de produção.** Ao
  testar, havia linhas de Finanças sem o botão: as que nascem de uma
  atividade sem plantação (fabricação solta, atividade criada pelo
  "vincular a" do + gasto) e as de anúncio vendido sem produção por trás —
  e a própria atividade (plantio / colheita / fabricação) não tinha campo de
  dona. Agora tem (`atividade.responsavel_pessoa_id`, migração
  `migracao_2026-10-14_atividade_responsavel.sql`, que também preenche o
  dado existente herdando da planta / do produto): nasce herdando a dona da
  planta ou do produto em que pendura, aceita valor explícito na criação e
  troca por `PUT /atividades/:id/responsavel`. O resumo de Finanças semeia a
  linha também pelas atividades da lente (com a dona), e o "trocar dono" do
  card abre **um seletor por produção da linha** (produto, cada plantação,
  cada atividade — com o produtor atual de cada uma) mais um "aplicar a
  todos"; salvar grava só o que mudou, um PUT por produção. A linha de
  anúncio vendido troca a dona do anúncio (`produtos / gerenciar`).
 Em Nossa produção, cada linha de
  produção dentro do card de plantação/produto ganhou o mesmo botão e a
  etiqueta "De …".
- **Tarde: nenhuma linha fica sem "trocar dono", e o dono aparece com
  foto e link.** Ao caminhar a tela, quatro linhas de Finanças do grupo
  seguiam sem o botão: as que nascem só de um anúncio vendido no Mercado
  (sem plantação nem atividade na lente). Duas causas: o resumo não mandava
  o id do anúncio da linha (`produto_row_id`, declarado mas nunca
  serializado — por isso também faltava o subtítulo "produto do mercado"),
  e a linha de espécie semeada só por venda não tinha nada a atribuir. Agora
  cada venda da linha carrega a dona do anúncio e o "De quem é" lista, além
  do produto, das plantações e das atividades, **cada anúncio vendido da
  linha** ("Anúncio · título"), gravando pela rota do anúncio — assim toda
  linha de Finanças tem ao menos um item atribuível. O botão aparece quando
  há item que a pessoa pode trocar (`producao / gerenciar` para produção,
  `produtos / gerenciar` para anúncio). E o "De …" deixou de ser texto: em
  Nossa produção (card de plantação e de produto, cada linha de produção)
  e em Finanças (lançamentos e vendas) a dona aparece como foto (ou
  iniciais) + nome, com link ao perfil quando tem conta; sem dona, o logo e
  o nome do grupo.
- **Fim do dia: o dono sobe para o topo do card em Nossa produção.** O
  card de plantação e o de produto, sob a lente, passam a abrir com a faixa
  da dona (foto ou iniciais + nome, link ao perfil) acima do título, como o
  cabeçalho de vendedor do card do Mercado e como Finanças já fazia. O botão
  de atribuir/trocar dono saiu da fileira de ícones e foi para o canto
  superior direito dessa faixa (só com `producao / gerenciar`); a linha
  "De … trocar" abaixo do título foi removida, porque virou redundante.
- **Noite: produção é uma coisa só — e a espécie saiu da aba Produção.**
  O "+ produção" de Finanças deixou de perguntar "plantação, produto ou
  atividade?": abre direto o cadastro de uma produção (nome, descrição,
  fotos, "de quem é" na lente), que é o antigo produto artesanal com outro
  nome. Na aba Produção, o menu inferior ficou igual ao de Finanças: um só
  botão, "+ produção", que abre o mesmo cadastro. Toda produção cadastrada
  em Finanças é, portanto, um card em Produção com o seu "+ atividade".
  Saiu da aba Produção, nas duas lentes, o cadastro de plantação com busca
  de espécie, sugestão do GBIF, "cadastrar nova espécie" e as variedades
  (picker e modais), e também o nome científico e a variedade exibidos no
  card da planta — decisão registrada como overengineering. As plantas já
  cadastradas continuam aparecendo (nome, fotos, descrição, atividades) e
  as linhas de Finanças que vêm delas também; só não nascem novas. A
  atividade avulsa de Finanças idem: as existentes seguem, novas não.
  `MinhasPlantas.vue` perdeu ~1.200 linhas; o cadastro de espécie e
  variedade na API ficou como está (nada chama mais pela tela).
- **Em seguida: os cards de planta saíram da aba Produção.** A aba lista
  só os cards de produção (produto artesanal): a busca, os filtros de autor
  e "de quem é", o período das atividades e a lixeira ("Produção excluída")
  passam a olhar só para eles. Saiu com os cards todo o código que só servia
  a planta: visibilidade com votação LGPD, edição de nome/descrição, fotos,
  excluir/recuperar e compartilhar/devolver de planta. As plantas antigas
  continuam no banco e nas linhas de Finanças; na tela, não aparecem mais.
  `MinhasPlantas.vue` foi de 4.798 para ~2.780 linhas no dia.


- **Filtro "De quem é"** abaixo do período, só na face do grupo: uma pessoa
  ou "do grupo (sem responsável)". O recorte é do servidor (`?dono=`), por
  **item**: cada gasto, venda e lançamento tem um dono — o responsável dele
  ou, sem ele, o da planta / do produto / da atividade em que pendura — e os
  totais são recalculados só com o que passou. A linha fica quando tem item
  do dono ou quando a própria produção é dele, mesmo zerada, para o
  "+ gasto" ter onde apertar. O card de frete fica fora de qualquer filtro
  (frete é do grupo, não de uma pessoa).
- **"Minhas finanças" sob a lente agora lança.** A face que só mostrava o
  quinhão das vendas e as entregas ganhou, abaixo disso, o MESMO ledger do
  grupo recortado a mim (`dono=eu`), com "+ gasto" / "+ ganho" em cada card
  e a barra "+ produção". É a **porta do próprio**
  (`resolveGrupoContextoFinanceiro`): o membro **sem** o acesso ao financeiro
  do grupo lê e escreve só o que é dele — alvo cuja dona é a pessoa
  vinculada à conta dele (plantação da espécie, produto, atividade) e
  lançamento sempre em nome próprio (o "de quem é" fica travado; devolver ao
  grupo ou passar a outra pessoa é recusado). Edita e apaga o que ele mesmo
  lançou em seu nome; renomeia e fotografa a atividade que criou em seu
  nome; não troca dono de nada. O gasto com atividade escolhida vai como
  lançamento manual ligado a ela (o gasto de produção pediria gerenciar a
  produção do grupo). Escrever pede identidade aprovada, como toda ação
  pela lente; ler a própria fatia, não.
- **Correção de partição:** sob a lente, o produto artesanal era checado
  pelo autor (`created_by`), então a gestora não conseguia lançar num
  produto cadastrado por outra pessoa, e a linha do produto do grupo nem
  entrava no resumo da lente. Agora o produto é do grupo (`grupo_id`), como
  a planta.

Testes: `grupoLens.test.ts` ganhou 5 casos (resolver com a porta do
próprio; dona da atividade avulsa; filtro por dono com herança e totais;
próprio lança/edita/apaga só o seu; produto do grupo pela gestora) — 51
verdes; `GastosResumo.test.ts` ganhou 4 e reescreveu 2 (a face "Minhas"
agora tem barra e ledger) — 69 verdes. `check-schema-sql.sh` fiel.

---

## 2026-10-13 — Finanças do grupo e Minhas finanças viram abas do top menu; 2FA na redefinição de senha e na desativação; aviso de senha alterada

`sem commit ainda` · front (MinhasPlantas, GastosResumo, IconeAba, TopMenu, router, ResetPassword, AtualizarPerfil, AuthStore), API (auth.controllers, twoFactorService, emailService, validation, index, testes), docs (ARCHITECTURE, GUIA_RACIOCINIO_SEGURANCA)

### Segurança: três buracos em volta do 2FA

A pergunta "o 2FA devia ser pedido antes de trocar a senha?" teve resposta
*não ali* (a troca já exige a senha atual) e levou a três correções nas
portas vizinhas:

- **Redefinir senha pelo e-mail respeita o 2FA.** O link "esqueci a senha"
  trocava a senha de qualquer conta sem pedir código: quem controlasse a
  caixa de e-mail tomava a conta mesmo com 2FA. Agora a tela de redefinição
  pergunta à API o que o link exige (`/auth/reset-password/etapa`) e, para
  contas com 2FA, pede o código do aplicativo (ou de backup) ou o código por
  e-mail (`/auth/reset-password/request-email-otp`), com os mesmos métodos
  que o login aceita. Código errado conta como tentativa de login e cai no
  mesmo bloqueio por conta. O link não é queimado por um código errado.
- **Desativar o 2FA pede senha e código.** Pelo aplicativo: senha + código
  do app ou de backup. Por e-mail: senha + código que o sistema manda ao
  abrir o modal (`/auth/2fa/email/request-otp`, com "Reenviar"). Antes, a
  senha sozinha bastava: uma sessão roubada com a senha em mãos tirava o 2FA
  antes de qualquer coisa.
- **Aviso por e-mail quando a senha muda.** Em toda troca (perfil, senha
  temporária, link de redefinição) sai "Sua senha foi alterada", com horário,
  IP, aparelho e o link para redefinir, caso não tenha sido a pessoa.

Limite honesto: para uma conta cujo único 2FA é por e-mail, exigir o código
por e-mail na redefinição não protege contra quem já controla a caixa; o
que protege é o aplicativo. Testes: `auth.test.ts` ganhou 12 casos (reset
com app, backup, e-mail, app obrigatório, bloqueio; desativar sem e com
código). Os 3 testes de "apagar conta" de `auth.test.ts`, que ainda
descreviam o apagamento imediato, foram reescritos para a carência de 30
dias (D57): pedido registrado sem apagar, varredura só depois da carência,
login durante a carência passa e avisa; a suíte inteira está verde.

### Finanças do grupo: um botão "+ produção" e três visões

- **Um botão só para cadastrar.** A barra inferior de Finanças tinha três
  botões (+ produto, + atividade, + espécie cultivada). Virou um "+ produção"
  que abre a escolha entre **atividade**, **produto** e **plantação** — os
  três abrem o mesmo modal, já no tipo. Sob a lente, produto e plantação só
  aparecem para quem gerencia a produção; se sobra só a atividade, o botão
  abre direto nela. "Espécie cultivada" virou "plantação" nos pontos de
  cadastro (Finanças e Produção); os nomes da lixeira ficaram.
- **Produção / Comissão / Frete.** Em Finanças do grupo, logo abaixo do
  filtro de período, três fichas no desenho dos presets. Produção é o ledger
  de sempre, agora sem o card de frete; Frete é o card de frete sozinho;
  **Comissão** é novo: quanto o grupo ganhou de comissão nas vendas dos
  membros no período, com totais (vendido, para o grupo, quinhões), por
  pessoa e por produto. A decisão de pôr as visões em fichas, e não no menu
  inferior, segue a regra do dia: embaixo se faz, em cima se vê. A lente
  pessoal não muda (o frete continua dentro do ledger).
- **API: `GET /auth/gastos/resumo-comissao`** (lente, financeiro/visualizar).
  Soma a parte do grupo de cada compra paga (bruto × porcentagem congelada
  no split), rateada por produto e por pessoa a partir da lista de produtores
  do split (D42); compras antigas sem divisão contam só o bruto e são
  avisadas. Teste `gastoResumoComissao.test.ts` (grupo com 10%, três vendas,
  período). Front: teste das fichas em `GastosResumo.test.ts`.

### Foto de quem é o dono no card das finanças

- **Sob a lente, cada card de Finanças do grupo mostra o dono no topo**, numa
  faixa igual ao cabeçalho de vendedor do card de produto do Mercado: a foto
  redonda e o nome, clicáveis para o perfil público quando há conta. Para
  quem não tem foto ou não tem conta (os "perfis vazios" de pessoa do
  grupo), as iniciais do nome no lugar da foto. O cabeçalho aparece SEMPRE:
  sob a lente, todos os donos da linha ou, sem dono definido, o próprio
  grupo (logo e nome); na lente pessoal, você. Uma linha de espécie pode ter
  mais de um dono (plantações de pessoas diferentes): aparecem lado a lado,
  sem repetir. Vale para as linhas de plantação, de produto vendido e de
  atividade avulsa (os donos dos lançamentos dela), e para a lista por
  produto da visão Comissão. A lente pessoal não muda: ali o dono é sempre
  você. API: o resumo passou a devolver `responsaveis` por linha e por
  categoria avulsa, e a comissão o `responsavel` de cada anúncio.
  Componente novo `PessoaAvatar`; testes em `grupoLens.test.ts` e
  `GastosResumo.test.ts`.

### Pix pelo Open Finance: a opção padrão de pagar, sem intermediar (D64)

- **"Pagar pelo meu banco" é o padrão do checkout.** O comprador escolhe o
  banco, autoriza no app dele, e o Pix sai da conta dele direto para a chave
  de quem vende. A plataforma não toca no dinheiro — só recebe o resultado e
  dá a baixa, pelo mesmo caminho da baixa manual, com ator "sistema" e o E2E
  do Pix gravado. Sem comprovante, sem conferência. A chave Pix com
  comprovante ficou atrás de "Prefiro pagar com a chave Pix", e volta sozinha
  quando o banco recusa ou a pessoa desiste.
- **O que foi construído:** tabela `pagamento_iniciacao` (append-only, uma
  linha por tentativa; migração aplicada na dev e `criacao_das_tabelas.sql`
  conferido), `OpenFinanceService` com dois adaptadores — `fake`, um banco
  de mentira servido pela própria API para caminhar a jornada em dev, e
  `http`, o contrato REST genérico para o iniciador contratado, único lugar a
  adaptar —, rotas de iniciar/consultar, webhook assinado por HMAC e
  idempotente, a volta do banco por `?of=retorno` com consulta até liquidar,
  e a trava que impede a expiração de um pedido com iniciação em curso.
- **Pré-condições reais:** CNPJ e contrato com um iniciador. Até lá, o
  ambiente de dev está ligado com o banco de mentira
  (`PAGAMENTO_OPEN_FINANCE_ATIVO=true`, `OPEN_FINANCE_PROVEDOR=fake`); o
  container da API foi recriado no fim do dia e já responde
  `open_finance: true, simulador: true`. As rotas do simulador ganharam
  validação do id (UUID): id malformado devolve 400, inexistente 404 — antes
  caía em 500 do Prisma. Testes: `openFinance.test.ts` (autoriza, recusa, só
  o comprador, webhook inválido e válido, desligado). Regras em
  `REGRAS_DO_MARKETPLACE.md` §6.

### Comprovante do gasto: sempre possível, nunca obrigatório

- **Todo gasto aceita foto do comprovante.** O lançamento manual já aceitava;
  agora o gasto de produção (o "+ gasto" dentro de uma atividade ou
  plantação) também: na criação, as fotos sobem antes e vão junto; na edição,
  anexar e remover gravam na hora. Vale na aba Produção e no modal "Editar
  gasto" de Finanças. A foto é sempre opcional: o gasto entra sem ela.
- **Em Finanças do grupo, a falta fica à vista.** Sob a lente, cada gasto
  mostra as miniaturas do comprovante ou a marca âmbar "sem comprovante".
  Abaixo dos totais, uma faixa diz quantos gastos do período estão sem
  foto e quanto somam, com "ver só esses" para listá-los numa lista chapada
  (card de origem, atividade, nome, valor, data). Sem nenhum pendente, a
  faixa fica verde. A lente pessoal não ganha marca nem faixa: a conferência
  é do caixa coletivo. Decisão discutida antes: marcar em vez de bloquear,
  porque metade dos gastos reais não tem papel e bloquear devolveria as
  pessoas ao caderno; exigir acima de um valor fica para quando um grupo
  pedir.
- **API:** `imagens` nos gastos de produção (lista, criação com
  `imagem_ids`, `POST/DELETE …/gastos/:id/imagens`, itens do resumo).
  Testes em `gastoService.test.ts` e `GastosResumo.test.ts`.

### Decisão registrada

- **D42, adendo: por que horas não entram na lente do grupo.** Além da
  adoção (motivo de setembro), ficaram escritos o risco de fraude no
  registro de horas em organização e o risco de o registro caracterizar
  vínculo de emprego para a associação. Nada mudou no código: o servidor já
  recusava e a tela já escondia.

### Telas

- **A alternância Nossas/Minhas saiu do menu inferior.** Sob a lente de grupo,
  a tela de finanças tinha dois botões embaixo ("Finanças do grupo" /
  "Minhas finanças") disputando espaço com os cadastros. Agora são duas
  sub-abas no top menu, ao lado de Produção do grupo: **Finanças do grupo**
  (cifrão + grupo) e **Minhas finanças** (cifrão + pessoa), cada uma com
  rota própria (`/gastos` e `/minhas-financas`), então deep link, swipe
  lateral e botão voltar funcionam como nas outras abas. O menu inferior
  ficou só com os cadastros (+ produto, + atividade, + espécie) e some na
  face "Minhas finanças", que não cadastra nada. Fora da lente, a aba única
  continua "Minhas finanças" (agora com o glifo cifrão + pessoa) e
  `/minhas-financas` cai em `/gastos`. Quem não tem acesso ao financeiro do
  grupo continua caindo direto em Minhas finanças. Os dois glifos moram em
  `IconeAba` e aparecem também na faixa de título. Teste novo
  (`views/__tests__/MinhasPlantas.subabas.test.ts`) monta a tela inteira sob
  a lente, clica na aba e confere rota, título, busca da parte do membro e
  sumiço da barra inferior.
- **Seção 2FA centralizada em qualquer largura.** Nos dois cards (celular e
  email), o cabeçalho, a linha de status (tag em cima, botões embaixo) e os
  avisos ficam no centro; antes só o celular centralizava e, no desktop, o
  status ia para a esquerda e os botões para a direita. Título de seção
  longo ("Autenticação em dois fatores (2FA)") quebrava em duas linhas no
  celular com a segunda encostada à esquerda; agora o texto do título é
  centralizado, em Perfil e em Configurações do grupo.
- **"Baixar meus dados" no mesmo desenho dos "Ativar 2FA".** Em Dados
  pessoais, o botão era o default cinza; passou a primary/small como os
  botões de ativar 2FA da mesma tela.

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
