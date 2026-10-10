# Feirinha da Esquina — explicador geral do sistema

> Escrito em 2026-09-11 a partir de uma revisão de todos os arquivos `.md` do repositório contra o código como ele está hoje. Cada documento referenciado aqui foi lido, comparado com o código e, quando estava defasado, corrigido no próprio arquivo (nota `> Revisado em 2026-09-11`) ou marcado como registro histórico (nota `> HISTÓRICO`). O que nenhum documento explicava está explicado aqui mesmo, na seção 12.

## Como ler este documento

Este arquivo tem duas metades. A primeira (seções 1 a 12) é um **explicador**: conta o que a Feirinha é e como funciona, de fora para dentro, em ordem didática, para uma pessoa curiosa que não precisa saber programar. A segunda (seções 13 a 15) é um **catálogo**: lista cada arquivo `.md` do repositório, diz se ele descreve o sistema de hoje ou o passado, e resume o que ele diz.

Três etiquetas aparecem no catálogo:

- **Atual**: o documento descreve o sistema como ele é hoje e não precisou de correção.
- **Atualizado**: descrevia o sistema de hoje com erros ou omissões, e foi corrigido em 2026-09-11.
- **Histórico**: descreve um plano já executado, um desenho abandonado ou um registro de depuração. Foi mantido, com um aviso no topo dizendo o que ele é e onde está o estado atual. Continua útil para entender *por que* algo é como é.

Quando este texto cita um caminho de arquivo, é um convite a abrir aquele arquivo. Quando cita uma tabela ou uma rota, é para quem for procurar no código.

---

## 1. O que é a Feirinha

A Feirinha da Esquina é um sistema para **pequenos produtores rurais e artesãos venderem o que produzem sem intermediário financeiro**, com duas partes que se alimentam:

1. **O caderno da produção e das finanças.** Cada pessoa (ou grupo) registra plantas cultivadas, produtos artesanais, as atividades ligadas a eles (plantio, colheita, fabricação), horas trabalhadas, gastos e receitas. É o "caderno" que hoje vive em papel ou no WhatsApp.
2. **A vitrine e o pedido.** O que foi produzido vira anúncio. Compradores da mesma região montam um carrinho, pagam por Pix **direto para o vendedor ou para o grupo** e anexam o comprovante. O vendedor confere, separa, entrega. O dinheiro nunca passa pela plataforma.

O público que dirige o que se constrói é um só, por decisão registrada (D32, em `docs/DECISION_LOG.md`): **o grupo informal de agricultoras que já vende pela internet sem plataforma**. Uma artesã acompanha como segunda usuária. Cooperativas são ouvidas, não atendidas, até 2028. O produto é principalmente **hortifrúti perecível** (ciclo pedir → colher na sexta → entregar no sábado); sementes crioulas são um filtro opcional de conformidade, não o eixo.

Algumas decisões estruturais que explicam a forma do sistema:

- **O grupo é o caixa e a entrega.** A plataforma é software. Ela nunca precifica, guarda ou divide o dinheiro; o grupo faz isso com os próprios membros. O que a plataforma faz é registrar e tornar visível: quem deve a quem, quanto, desde quando.
- **Pagamento manual por Pix é permanente**, não um tapa-buraco. O checkout gera um QR Pix estático apontando para a chave do vendedor ou do grupo. O comprovante anexado é "alegação"; o extrato do vendedor é "prova". Quem confirma o recebimento é sempre quem vê o dinheiro na própria conta.
- **A receita é assinatura mensal de quem vende, nunca comissão.** Comprador nunca paga. Preço anunciado desde o primeiro dia (D40): R$75/mês para vendedor avulso; grupos R$350 (até 10 pessoas), R$600 (até 25), R$900 (acima). Piloto grátis com esse preço dito. Assinatura compra capacidade, nunca confiança: reputação não é comprável.
- **A gestora opera por todas.** Grupos com pouca familiaridade digital funcionam com uma pessoa registrando em nome do coletivo. Por isso existem "pessoas do grupo" sem conta, e cada planta, produto, anúncio e lançamento tem um "de quem é" separado de "quem digitou" (D42).
- **Nota fiscal é do vendedor.** A plataforma não emite, não calcula e não recolhe imposto. Ela pergunta ao vendedor qual documento ele tem, deriva um perfil fiscal, e exige a nota no momento certo quando a lei obriga.
- **Só existe um ambiente hoje**: a máquina de desenvolvimento, exposta por um túnel da Cloudflare às primeiras usuárias reais. O servidor próprio (VPS) está desenhado e adiado para 2027. O lançamento com o grupo tem dois portões (liderança, depois grupo inteiro); a data do primeiro não é fixa: ele abre quando o portão de segurança fechar, provavelmente em 2028 (D50).

O registro de todas as decisões, numeradas D1 a D45 com data e razão, está em `docs/DECISION_LOG.md`. O diário do que passou a funcionar dia a dia está em `DIARIO_DE_BORDO.md`.

---

## 2. Como o sistema é construído

### 2.1 Duas metades num repositório só

O repositório é um **monorepo** gerenciado pelo pnpm, com duas aplicações:

| Parte | O que é | Tecnologia |
|---|---|---|
| `API/` | O servidor. Recebe pedidos do app, valida, autoriza, grava no banco e responde. | Node 22, Express 4, TypeScript 5.9, Prisma 6 (só como cliente de consulta), PostgreSQL 18 |
| `frontend/` | O app que a pessoa vê no navegador ou instala como PWA no celular. | Vue 3.5, Vite 6, Pinia 3, Naive UI, Tailwind 4, Sass |

Um número para dar escala: a API registra **452 rotas** (endereços que o app chama), organizadas em **33 controllers** finos que delegam a **~120 serviços** em 17 pastas por domínio (auth, grupo, marketplace, atividade, planta, especie, geo, fiscal, security, user…). O banco tem **138 tabelas**, descritas num único arquivo SQL escrito à mão, `API/banco_de_dados/criacao_das_tabelas.sql`, e espelhadas em `API/prisma/schema.prisma`. O app tem **27 telas** (views), 13 stores de estado e cerca de 59 componentes.

### 2.2 O caminho de um pedido

Quando o app pede algo à API, o pedido atravessa uma fila de verificações antes de chegar ao código que faz o trabalho. Na ordem, para uma rota autenticada típica:

1. **CORS e cabeçalhos de segurança** (escritos à mão, sem a biblioteca Helmet).
2. **Leitura do corpo** (JSON até 10 MB) e **sanitização** de entradas.
3. **Limite global de requisições** por IP, depois um **contexto de requisição** (para o log saber quais tabelas cada pedido tocou).
4. **Detecção de IP forjado** e **registro de atividade** (toda requisição autenticada vira uma linha em `user_activity_log`: método, endereço, status, dispositivo).
5. Por rota: **restrições de segurança** (IP bloqueado? dispositivo limitado?), **detecção de ameaças**, **limitador específico**, **validação do formato** (Joi), **sessão** (`authenticateSession`), **vínculo com o aparelho** (`verifyDevice`), **monitor de ameaças**.
6. Se a rota for de grupo: a **lente** (`x-grupo-contexto`, ver seção 4). Se for administrativa: o **grant** (`requireGrant`). O aceite dos termos é conferido dentro do próprio `authenticateSession` (resultado positivo em cache por alguns minutos), fora de uma lista curta de rotas de conta (`isConsentExempt`).
7. **Controller → serviço → Prisma → Postgres**, e a resposta volta.

Os erros seguem uma convenção: erro de validação vira 400, "não encontrado" 404, "sem permissão" 403, conflito 409, tudo mapeado por `handleServiceError`.

### 2.3 O banco de dados e como ele muda

O banco nasce do arquivo SQL canônico. Não se usa `prisma migrate` nem `prisma db push`, porque o Prisma renomearia centenas de chaves estrangeiras que têm nomes escolhidos à mão. Há dois caminhos para uma mudança de esquema:

- **Máquina de desenvolvimento limpa**: edita-se o SQL canônico e o `schema.prisma`, e roda-se `API/scripts/rebuild-db-from-schema.sh`, que faz backup, derruba o esquema, recria a partir do SQL, restaura os dados por nome de coluna e confere as contagens.
- **Banco com dados reais** (o caso da dev de hoje, porque as primeiras usuárias já estão nela): o rebuild é **proibido**. A mudança chega por um arquivo `migracao_*.sql` aditivo e idempotente, aplicado por `prisma db execute` de dentro do container da API. Depois, `prisma generate` no container e `docker restart api`.

O banco também tem uma família de tabelas **append-only**: nome do usuário, nome do grupo, título/descrição/preço do anúncio, chave Pix da pessoa do grupo, @username, histórico fiscal, comprovantes, eventos do pedido, aceite de termos. Em vez de sobrescrever, o sistema acrescenta uma linha com data. A "verdade atual" é a linha mais recente; a auditoria é o resto.

### 2.4 Como roda em desenvolvimento

`compose.yaml` sobe três contêineres: `frontend` (porta 5173, Vite com recarga ao vivo), `api` (porta 3000) e `database` (Postgres 18, porta 5432). A senha do banco vem de um arquivo-segredo (`API/secrets/db-password.txt`); as demais variáveis, de `API/.env.docker`. Mudar esse arquivo exige `docker compose up -d server`, porque um simples restart não relê o `env_file`.

Os testes da API (Jest, ~1.500 casos) rodam contra um banco separado, `ecde_db_test`, recriado do SQL canônico por `scripts/pretest.sh`, que se recusa a tocar em qualquer banco cujo nome não termine em `_test`. Os testes do app usam Vitest. No GitHub Actions (`ci-cd.yml`) o mesmo fluxo roda com um Postgres de serviço, mais uma auditoria de dependências; a construção e publicação das imagens Docker acontece só em push para `main`.

Um **backup diário cifrado** do banco da dev roda por timer do systemd (`feirinha-backup.timer`), com verificação de integridade e retenção de 14 dias no disco, 60 no pendrive quando montado, e um destino na nuvem ainda pendente. A passphrase precisa de cópia fora da máquina.

Documentos desta seção: `docs/ARCHITECTURE.md` (mapa geral), `docs/README.md` (porta de entrada e como rodar), `ONBOARDING.md`, `docs/TOOLCHAIN_AND_DEPENDENCIES.md` (por que o pnpm está configurado como está), `docs/BACKUP_DEV.md`, `docs/GITHUB_ACTIONS_SETUP.md`, `.github/workflows/README.md`.

---

## 3. Contas, login e segurança

### 3.1 Entrar

Uma conta nasce com e-mail e senha, ou pelo botão "Entrar com Google" (construído; falta cadastrar o identificador no Google Cloud, então o botão fica escondido até `VITE_GOOGLE_CLIENT_ID` existir). O e-mail precisa ser confirmado por link assinado. A senha nunca é guardada: o que vai ao banco é um **hash Argon2id** calculado sobre a senha misturada a um segredo do servidor, o **pepper**. Sessões e tokens de redefinição de senha recebem o mesmo tratamento. O documento `docs/SEGURANCA_HASH_SALT_PEPPER.md` explica hash, salt e pepper com uma analogia de cadeados e chave-mestra, e diz exatamente onde cada variável de ambiente é lida e o que acontece se ela faltar.

A sessão é um token aleatório de 32 bytes, guardado no navegador (no `localStorage`, enviado como `Bearer`, e também num cookie httpOnly; se os dois chegam, precisam ser iguais) e, no banco, só como hash. Expira em 30 dias sem timeout de inatividade, e cada conta tem no máximo cinco sessões abertas. Ela fica **presa ao aparelho**: o app manda em toda requisição um resumo do aparelho (navegador, tipo, resolução, cor), o servidor recalcula a impressão digital e, se não bate, revoga a sessão; um aparelho marcado como confiável tem comparação mais frouxa. Trocas de IP dentro da sessão são registradas, e rotação excessiva proíbe o aparelho para aquela conta. Há **2FA** por aplicativo autenticador (TOTP, com dez códigos de backup) ou por código no e-mail, com fluxo de recuperação. O login tem captcha da Cloudflare (Turnstile), limite por IP que conta só falhas (por causa de roteadores compartilhados no campo), e bloqueio da conta por 15 minutos após cinco falhas em 15 minutos. O login com Google não passa pelo captcha.

### 3.2 Permissões: duas grades separadas

Tudo o que alguém pode fazer além do básico é um **grant**: um par `funcionalidade × acesso`. Existem duas grades, cada uma com a sua matriz de pares válidos:

- **Plataforma** (administração do site): `seguranca` (visualizar ou gerenciar), `moderacao`, `compliance`, `planta_admin`, `revisor_botanico` (só gerenciar). Concedidos no painel de segurança, que desde 2026-09-09 só oferece esses pares e marca como "fora do escopo" qualquer grant antigo de funcionalidade de grupo concedido por engano no nível da plataforma.
- **Grupo** (o que um membro pode fazer dentro de um grupo): `producao`, `produtos` (com o nível extra `aprovar`), `financeiro`, `perfil` (o super-acesso), `entrega_local`, `entrega_correios`, `entrega_retirada` (níveis `entregar` e `gerenciar`) e `compras`. Concedidos pela gestão do grupo no quadro de membros. Detalhe na seção 4.

### 3.3 O painel de segurança e a detecção de ameaças

Há um painel (`/seguranca`, grant `seguranca`) que é ferramenta da operadora, não do usuário. Ele mostra alertas de segurança, logs de atividade, atividades suspeitas com pontuação de risco, ações automáticas tomadas, bloqueios de IP, contestações de reembolso, comprovantes recusados, detalhe de dispositivos, concessão de permissões, senha temporária de uso único, e, desde 2026-09-08, a busca de @username (quem já usou um @ e quando, para usuários e grupos).

Por trás, **cinco detectores** rodam em paralelo a cada requisição: rede (Tor, VPN, faixas maliciosas), comportamento (bots pelo user-agent, horário da madrugada), geografia (viagem impossível, país novo), padrões de ataque (força bruta escalonada, credential stuffing, password spray, enumeração de contas) e sessão (sessões simultâneas de redes diferentes, indícios de tomada de conta, abuso de 2FA e de recuperação). Cada achado recebe um risco de 0 a 10 e vai para `suspicious_activity_log`; se a detecção falhar, a requisição passa (fail-open). Nas rotas sensíveis, `detectThreats` registra a partir de 8 e bloqueia com 403 só a partir de 9; nas rotas do dia a dia, `monitorThreats` **nunca bloqueia**, só registra e dispara a ação automática. A ação é escolhida por faixa de risco **e** tipo de ameaça (`AutoActionStrategy`): travar a conta, proibir o aparelho, revogar a sessão, bloquear o IP por tempo (24 h, 4 h, 1 h ou 15 min conforme o risco), limitar o dispositivo, ou só sinalizar captcha. Tudo fica em `auto_action_log`. Bloqueio de IP e limitação de dispositivo só são **aplicados** nas rotas de autenticação (`checkSecurityRestrictions`, resposta 429). Há ainda uma detecção de IP forjado em toda rota: cabeçalhos de proxy vindos de quem não é Cloudflare, localhost ou rede privada viram um registro de risco 8, sem bloquear. O alerta de "sessões simultâneas" só é avaliado quando uma sessão nasce (login ou 2FA concluído), nunca a cada requisição; IPs privados/Docker contam como uma única rede (`local`), IPv4 agrupa por /16 e IPv6 por /32, e o mínimo de redes distintas vem de `CONCURRENT_SESSION_MIN_NETWORKS` (padrão 3). No painel, alertas iguais (mesma razão e mesmo usuário) viram um card só com "×N", e marcar como revisado revisa o grupo inteiro (as irmãs ganham a nota "Revisada em lote"). Ele mostra, para cada sessão aberta, o IP e a localidade aproximada (IP privado ou de Docker é reconhecido localmente; IP público consulta um serviço externo só quando `IP_GEO_LOOKUP=ip-api` está no ambiente).

O IP real atrás da Cloudflare vem de `CF-Connecting-IP` só quando `CF-Ray` acompanha; o `trust proxy` do Express é uma lista fixa de faixas da Cloudflare, nunca "confie em tudo". Os logs de segurança (atividade, suspeitas, ações, tentativas de login, 2FA e reset, bloqueios expirados) têm poda diária em 90 dias; a auditoria de ações de administrador fica 365; sessões revogadas somem após 90. Pendências de configuração conhecidas, do scan de 2026-09-01: CORS permissivo na dev, cabeçalhos de segurança ainda não no Caddyfile do VPS, e alguns bumps de dependências.

Documentos: `docs/SEGURANCA_HASH_SALT_PEPPER.md`, `SECURITY_DASHBOARD_AUDIT.md` (registro corrido de tudo que mudou no painel), `API/src/services/security/threatDetection/README.md`, `API/SUSPICIOUS_ACTIVITY_CATALOG.md`, `API/docs/IP_DETECTION_AND_TRUST_PROXY.md`, `SECURITY_ALERTS.md`.

---

## 4. Lentes: agir por si ou pelo grupo

### 4.1 A ideia

A mesma pessoa pode usar o sistema **em nome próprio** ou **em nome de um grupo** de que participa. Chamamos isso de **lente**. O app manda, em cada pedido à API, um cabeçalho `x-grupo-contexto` com o identificador do grupo; sem o cabeçalho, a pessoa age por si. O servidor nunca aceita o grupo vindo do corpo do pedido, só do cabeçalho, e autoriza cada ação contra os grants daquela pessoa naquele grupo.

A **partição é estrita**: cada planta, produto artesanal, atividade, lançamento financeiro, anúncio e compra pertence a exatamente uma partição, pessoal ou de um grupo. A lente pessoal nunca mostra o que é do grupo, e a lente do grupo nunca mostra o que é pessoal. Ganhos de grupo aparecem só sob a lente do grupo; o quinhão de uma pessoa nunca se mistura em "Minhas finanças". Uma planta ou produto pessoal pode ser **movido** para o grupo ("Compartilhar com grupo") e depois **devolvido**; só quem cadastrou move, e o histórico vai junto.

Agir pela lente exige **identidade aprovada**: a pessoa envia uma foto de documento, que fica num cofre privado, e a moderação aprova numa fila. Sem isso, a lente abre uma porta fechada com explicação (`IdentidadeGate`).

### 4.2 Quem pode o quê

Os grants de grupo e suas implicações:

| Funcionalidade | Níveis | O que abre |
|---|---|---|
| `producao` | visualizar, gerenciar | Nossa Produção: plantas, produtos, atividades |
| `produtos` | visualizar, gerenciar, aprovar | Nossos Anúncios; `aprovar` é a fila de aprovação interna |
| `financeiro` | visualizar, gerenciar | Nossas finanças, repasses, comissão do grupo, Pix/CNPJ |
| `perfil` | gerenciar | Super-acesso: edita o grupo e pode tudo |
| `entrega_local`, `entrega_correios`, `entrega_retirada` | entregar, gerenciar | Marcar pedidos como entregues por tipo; `gerenciar` abre o histórico com totais |
| `compras` | visualizar, gerenciar | Compras feitas em nome do grupo (CNPJ) |

Regras que atravessam tudo: `visualizar` é satisfeito por qualquer nível; `gerenciar` só por gerenciar; `aprovar` só por aprovar (quem gerencia anúncios não aprova por tabela, por separação de deveres). Quem criou o grupo pode tudo, é o único que concede ou retira `perfil / gerenciar`, e não sai do grupo. Membro é quem criou ou tem ao menos um grant aceito; convite pendente não confere nada. No app, cada botão só aparece se a permissão existe: nada renderiza um botão que devolveria 403. Uma tela sem grant abre um painel que diz quem gerencia e oferece "Pedir acesso", que notifica a gestão.

### 4.3 Pessoas do grupo e "de quem é"

Desde o D42, um grupo tem um **quadro de pessoas** (`grupo_pessoa`): a gestora cadastra por nome, com chave Pix opcional, sem exigir conta. Uma pessoa pode ser vinculada a uma conta depois. Pessoa sem conta não tem permissão nenhuma; ela existe para ser **responsável** por coisas.

Cada planta, produto artesanal, anúncio e lançamento do grupo tem um campo "de quem é" (`responsavel_pessoa_id`), distinto de "quem digitou" (`created_by`). Vazio significa "do grupo". É esse campo que decide o **quinhão** de uma venda e para quem vai o **repasse**. O responsável do anúncio tem histórico próprio; a chave Pix de cada pessoa também. Remover uma pessoa do grupo exclui os anúncios em nome dela, com auditoria.

Horas trabalhadas ficam **fora** da lente do grupo: são pessoais. Sob a lente, a API recusa registrar horas e o app esconde essa superfície.

Documentos: `docs/PERMISSOES_DE_GRUPO.md` (o documento-mãe, atualizado), `docs/RELATORIO_ACESSOS_GRUPO.md` (teste de 13 logins, histórico), `docs/SPRINT_GESTORA_PESSOAS_E_RESPONSAVEL.md` (guia da sprint D42, histórico).

---

## 5. Produção: plantas, produtos, atividades e finanças

### 5.1 As duas raízes

Tudo na produção pende de duas "raízes": a **planta cultivada** (`planta_ou_semente`, ligada a uma espécie do catálogo e opcionalmente a uma variedade) e o **produto artesanal** (`produto_artesanal`, sem espécie: um pão, um doce, uma peça). As duas têm nome e descrição versionados, fotos, visibilidade `private` ou `public`, e pertencem a uma partição (pessoal ou grupo). Uma planta com mais de um contribuidor só fica pública por **votação unânime** dos contribuidores; qualquer "não" rejeita.

### 5.2 Atividades

Desde o D41 (2026-08-30), plantio, colheita e fabricação são **uma entidade só**: `atividade`, com `tipo` (plantio, colheita, fabricacao), subtipo livre para fabricação, data, quantidade e unidade, fotos, comentários e visibilidade. Uma atividade pode apontar para outra como **origem** (a colheita deriva do plantio, a fabricação da colheita), formando uma cadeia de proveniência. Um anúncio pode apontar para várias atividades de origem (D44), e vincular uma atividade a um anúncio a torna pública, para o comprador poder ver de onde o produto veio.

Na tela Minhas plantas / Nossa Produção, cada card mostra as atividades da planta ou produto. O **filtro de período** (7 dias, 30 dias, Tudo, ou intervalo) escolhe **quais cards aparecem**, pela data da última atividade de cada um; dentro do card, a história inteira fica visível. Card sem atividade aparece sempre. Ao cadastrar uma atividade que cairia fora do período, o filtro muda para "Tudo" com aviso.

### 5.3 Finanças

O ledger é uma tabela só, `atividade_financeira`, com gastos e receitas. Um gasto de produção fica preso a uma atividade ou a uma planta. Um lançamento manual aponta para uma espécie, um produto artesanal ou uma **atividade avulsa** (uma categoria livre criada pela pessoa, com fotos). Horas trabalhadas ficam em `trabalho_registro`, com valor-hora, e entram no resumo pessoal. O ledger do grupo é coletivo: quem gerencia o financeiro edita qualquer linha. A tela "Minhas finanças" / "Nossas finanças" resume por período, por espécie ou produto, com frete pago nos Correios como card próprio.

Documentos: `docs/ATIVIDADE_UNIFICADA.md` (atualizado), `API/banco_de_dados/MIGRACAO_LEDGER_UNIFICADO.md` (histórico da migração do ledger).

---

## 6. Catálogo de espécies, saber colaborativo e clima

### 6.1 Espécies, nomes e variedades

Uma espécie nasce de três jeitos: escolhida no autocomplete (ordenado por quantas plantas a usam), cadastrada com nome científico e ao menos um nome popular (se o científico já existe, o sistema só acrescenta o nome popular), ou **anônima**, quando a pessoa só conhece o nome popular. Nomes populares são vários por espécie; o primeiro vira o rótulo. Variedades pertencem a uma espécie, podem não ter nome e carregam a marca `is_crioula`.

Duplicatas são **unificadas** por quem tem `planta_admin` na tela `/admin/plantas`: a duplicata vira uma lápide apontando para a canônica, todos os filhos são reapontados, e a operação fica registrada com o que foi movido, para desfazer sem perda. Nada é apagado.

### 6.2 O que sobrou do saber colaborativo

Houve desenhos ambiciosos de uma base botânica colaborativa com votos, reputação e badges. Foram abandonados antes de existir (ver catálogo, seção 13.4), e a "coleção" de onze categorias foi removida em julho de 2026. O que existe hoje é enxuto e vale a pena conhecer:

- **Dicas de cultivo** por espécie ou variedade: um vídeo do YouTube e/ou um texto. Toda dica exige declarar o tipo de conhecimento, `experiencia_pessoal` ou `fonte_publicada` (com citação); o tipo `conhecimento_tradicional` é recusado pelo servidor por decisão de política, explicada em `API/docs/politica_conhecimento_tradicional.md` (Lei 13.123/2015: a plataforma não consegue verificar consentimento prévio informado com seriedade).
- **Revisor botânico**: um grant de plataforma dado à mão a agrônomos e extensionistas; permite confirmar ou desconfirmar uma dica, o que vira um selo. Dicas sem selo continuam visíveis. A ordem de exibição é confirmadas, depois mesma UF do leitor, depois recentes.
- **Discussão** por espécie, com remoção suave pelo autor ou pela moderação.
- O **perfil da espécie** mostra dicas, discussão e até sete fotos de plantas públicas daquela espécie.

### 6.3 Clima, solo e ZARC

O **ZARC** (Zoneamento Agrícola de Risco Climático, do MAPA/Embrapa) diz, para cada cultura, município, tipo de solo, ciclo e manejo, em quais janelas de dez dias o plantio tem risco de 20, 30 ou 40%. Não é dica: é condição de crédito rural, Proagro e subvenção do seguro (`API/docs/ZARC_REGULATORY_CONTEXT.md` explica com fontes). Os dados vêm do CSV oficial, com cerca de um milhão de linhas, carregado por um importador idempotente (`API/docs/ZARC_IMPORT_GUIDE.md`). Duas telas usam isso: **O que plantar** (dado um lugar e uma data, quais culturas estão na janela) e **Risco ZARC × tempo** (uma cultura ao longo do ano). Coordenada vira município via LocationIQ, só com chave no ambiente; sem ela, tudo degrada para "sem município", nunca erro.

O clima de um ponto é classificado por um raster Köppen embutido no repositório; o solo, por consulta ao PronaSolos da Embrapa ou informado pela pessoa; a previsão do tempo, pela ClimAPI da Embrapa com cache de seis horas. As rotas de clima, localização e previsão existem só no servidor: nenhuma tela do app as chama ainda, e o app ainda não anexa localização à atividade, então o banner ZARC no detalhe de uma atividade só devolve "sem município".

Documentos: `API/docs/ZARC_PLANTING_RISK.md` (atualizado), `API/docs/ZARC_IMPORT_GUIDE.md`, `API/docs/ZARC_REGULATORY_CONTEXT.md`, `API/docs/politica_conhecimento_tradicional.md`.

---

## 7. O Mercado: do anúncio ao repasse

### 7.1 Anunciar

Um anúncio (`produto_venda`) tem título, descrição e preço versionados, variantes por unidade (kg, maço, unidade…) com estoque, fotos, marcação de perecível e de "pode ir pelos Correios", e uma proveniência opcional: as atividades de onde veio. Para publicar, o vendedor atravessa **gates em ordem**: ser vendedor aprovado pela moderação (e, se vende pelo grupo, o grupo ter autorização de venda), ter respondido o cadastro fiscal, ter assinatura ativa (só quando a cobrança estiver ligada) e, no caso do grupo, não ter repasse atrasado. Um anúncio de grupo ainda passa por uma **fila de aprovação interna** (grant `aprovar`) antes de ir à prateleira. O estoque é uma linha por unidade (`produto_unidade`: disponível → reservado → vendido ou devolvido); todo ajuste de estoque, para cima ou para baixo, fica no histórico do anúncio com quem fez (`estoque_adicionado` / `estoque_removido`, desde 2026-09-16).

Um anúncio pode ser **pausado** (some da vitrine, continua na lista) ou **excluído** (sai da vitrine e das filas, mas a linha fica: há uma lixeira "Anúncios excluídos" com "Recuperar", e o anúncio recuperado volta pausado). Tudo o que muda num anúncio vira um evento no seu histórico.

**Compartilhar no boca a boca (2026-09-15).** O anúncio (`/produto/:id`), a vitrine da pessoa (`/u/:slug`) e a do grupo (`/g/:slug`) têm um botão "Compartilhar" que abre a folha nativa do celular (ou copia) com uma linha de texto pronta — "Tomate, R$ 8,00 por kg, de Dona Maria. Veja na Feirinha Top:" — e o link. Para o link aparecer com **foto, título e preço** no WhatsApp, a API tem `GET /previa/produto/:id`, `/previa/u/:slug` e `/previa/g/:slug` (`previaLink.controllers.ts` + `services/social/previaLinkService.ts`), que devolvem um HTML só com as tags Open Graph; o app é uma SPA e o robô de prévia não executa JavaScript. Quem manda o robô para lá é o proxy na frente do app, reconhecendo o User-Agent: na dev, um middleware do Vite (`frontend/vite.config.ts`, `previaDeLinkParaRobos`, que fala com a API pela rede do compose via `PREVIA_API_INTERNA`); no VPS, o matcher `@robos` do `deploy/vps/Caddyfile`. A prévia usa o **mesmo portão da vitrine pública** (anúncio excluído, de grupo sem aprovação ou de vendedora suspensa dá 404; perfil privado gera prévia só com o @). A foto da prévia sai **com a logo da Feirinha no canto inferior direito**: `GET /previa/imagem/<tipo>/<chave>.jpg` (`previaImagemService.ts`, `sharp`) busca a foto só do nosso bucket (`SPACES_CDN_URL`) ou de `/uploads/`, reduz a 1200 px, carimba a logo (embutida em base64 em `previaLogo.ts`, porque a imagem Docker da API não copia `public/`) e guarda 10 min em memória; o proxy repassa esse caminho à API com qualquer User-Agent. Sem foto, a prévia usa o ícone do app como reserva. `FRONTEND_BASE_URL` (a mesma base dos links de e-mail) entra no `og:url` e redireciona quem abrir a prévia direto. Pendência de produto: `/produto/:id` continua exigindo login — o comprador que chega pelo link cai no "Entrar" e volta ao anúncio depois; abrir a página do anúncio a deslogados é decisão separada (D47).

### 7.2 Comprar

A vitrine é regional: entrega e retirada só valem na área que o vendedor declarou (município dele mais as cidades listadas), então o comprador define sua cidade e a prateleira se ajusta. O carrinho pode ter itens de vários vendedores; no checkout, ele é dividido por vendedor e grupo, e nasce **uma compra e um Pix por vendedor**. No Pix manual, enquanto o comprovante não entra, o pedido continua no carrinho do comprador: reabrir o carrinho e finalizar de novo devolve o mesmo Pix, e só o comprovante (ou a baixa do vendedor) tira as linhas de lá. Antes disso, o sistema avalia o frete: itens perecíveis de quem não entrega nem oferece retirada na cidade do comprador saem do carrinho.

### 7.3 Pagar: o Pix manual

O checkout gera um **BR Code Pix estático** (padrão do Banco Central) apontando para a chave do vendedor, ou do grupo quando a venda é do grupo. O comprador paga no aplicativo do banco e **anexa o comprovante** ao pedido; o arquivo vai para um cofre privado e só pode ser lido por quem faz parte daquela compra, por um proxy autenticado que registra cada leitura. A cobrança expira em 24 horas.

Quem confirma é sempre quem vê o dinheiro na própria conta: o vendedor clica "Confirmar pagamento recebido" (reversível), ou marca **"Não confere"** com um motivo enumerado (valor diferente, favorecido errado, não está no extrato, ilegível). O pedido continua pendente, o comprador reenvia; sem comprovante novo em 48 horas, o sistema cancela e devolve o estoque. Há uma integração opcional com a Efí (Pix dinâmico, split entre contas), atrás de variáveis de ambiente, mas o modo manual é o do piloto e é permanente.

### 7.4 Separar, entregar, e a janela do arrependimento

O pedido percorre `pendente → pago → separado → conferido → entregue`, cada passo com autor e data numa linha do tempo append-only; reverter e cancelar exigem motivo. A entrega pode ser **na cidade** (taxa fixa do vendedor ou grupo), **retirada** (sem frete) ou **Correios** (PAC; cotação real com contrato, senão uma tabela local calibrada à mão, sempre arredondando para cima; perecível não viaja; só vendedor cujo perfil fiscal emite nota). Nos Correios, "entregar" significa "postado", e a baixa exige código de rastreio, valor pago no balcão e recibo anexado.

Ao confirmar a entrega, o sistema estampa a **data de liberação** do dinheiro pela regra do Código de Defesa do Consumidor (art. 49): pedido só de perecíveis libera na hora; qualquer item não perecível, sete dias depois da entrega. Nessa janela o comprador pode pedir devolução sem que o vendedor possa recusar; sem resposta em três dias, o sistema aceita sozinho, e o reembolso integral inclui o frete.

O **reembolso** é uma transferência manual do vendedor, com comprovante. O comprador pode contestar ("Não recebi"), o que avisa o vendedor e reabre a rodada; sem contestação em sete dias, encerra como recebido. A plataforma não arbitra: disputa de verdade vai ao banco, ao MED do Pix e ao Procon.

### 7.5 Nota fiscal

A plataforma não emite nota de produto. No cadastro fiscal o vendedor diz qual documento tem, e o sistema deriva um de quatro perfis: `nao_contribuinte` (só CPF), `mei_dispensado_pf`, `produtor_ie`, `obrigado_sempre` (CNPJ). O pedido guarda um retrato do emitente no momento da compra. Se a nota é devida (pelo perfil, pelo comprador ser CNPJ, por ele ter pedido nota, ou por ser Correios), o pedido mostra a quem vende e a quem compra o aviso "a lei exige nota fiscal nesta venda", com o lugar para colar a chave de 44 dígitos e/ou anexar o arquivo. O aviso não trava nada: a baixa em "entregue" ou "postado" segue, e o servidor registra o evento `entregue_sem_nota` como prova de que avisou (D51, 2026-09-26; antes travava). Vendedor informal não vê nada disso, mas não usa Correios. O operador tem um CSV das operações para a contabilidade.

Um grupo com CNPJ também pode **comprar em nome próprio** (grant `compras`), o que obriga a nota do vendedor e desliga o arrependimento.

### 7.6 Repasses dentro do grupo

Numa venda do grupo, o dinheiro cai na conta do grupo, mas cada item tem um responsável. O sistema calcula o **quinhão** de cada pessoa a partir do responsável do anúncio e congela isso no pedido. Quando a janela do CDC vence, o quinhão vira **pendência** de repasse. A gestora paga em **lote** (um Pix para o total acumulado de cada pessoa, com QR arquivado), anexa o comprovante, e **a pessoa favorecida confirma** ou rejeita. Pessoa sem conta não confirma: vale o comprovante. A tela "Repasses por pessoa" separa vendido, quinhão, confirmado, aguardando confirmação e pendente.

Desde 2026-10-03 (D53) o grupo **escolhe o dia do repasse** (toda semana num dia da semana, ou todo mês num dia do mês) em Configurações do grupo — sem ele o grupo não publica anúncio. Cada venda liberada **vence** no primeiro dia de repasse a partir da liberação. Quem cuida do financeiro é cobrado em escada, uma vez por vencimento: 2 dias antes, no dia, 7 dias depois e 3 dias antes do bloqueio. Quem produziu é avisado no dia do vencimento e lembrado de confirmar o lote aos 2 e 7 dias do registro. **15 dias depois do vencimento** sem pagamento registrado, o grupo entra em **atraso**: moderação e gestoras são notificadas e o grupo é **suspenso como vendedor** até que a parcela vencida seja paga (D48, 2026-09-16): anunciar e aprovar recusam com a mensagem que diz quanto e a quem, a vitrine esconde os anúncios do grupo e o checkout recusa com uma mensagem ao comprador sem valores. Pedidos já feitos seguem o fluxo normal. Comprovante recusado por quem recebe, sem confirmação, faz o quinhão voltar a contar como devido (lote **contestado**); pagar de novo move a linha para o lote novo. Todo aviso de repasse sai pelo sino, por push e por **e-mail** (com link de descadastro por categoria), e o clique abre o lote certo na face certa da tela. O **"i"** da tela de Repasses mostra o dia, quem responde (com o histórico de quem concedeu e revogou o financeiro) e quando cada aviso sai — gerado das mesmas constantes que disparam os avisos. Grupo sem ciclo (legado) continua no lembrete de sexta e vence na liberação.

### 7.7 Assinatura

A assinatura de quem vende é uma tabela append-only por pessoa ou grupo, com plano por tamanho e tipo (paga ou cortesia); "vencida" é derivado das datas. Paga-se por Pix manual à chave da plataforma, anexando o comprovante no site, que o admin financeiro confere. O gate na criação de anúncio só age com `COBRANCA_ATIVA=true`; anúncio no ar nunca cai por vencimento.

### 7.8 O que a plataforma não faz

Não segura dinheiro nem faz escrow. Não verifica comprovantes. Não arbitra disputas. Não emite nota de produto, não calcula nem retém imposto. Não cobra comissão. Não vende visibilidade nem teto de preço (reputação e teto seguem em desenho). Não cota por agregadores nem gera etiqueta dos Correios.

Documentos: `docs/PAGAMENTO_MANUAL.md`, `docs/FRETE_E_POSTAGEM.md`, `docs/NOTA_FISCAL.md`, `docs/COMPROVANTES_PRIVADOS.md`, `docs/MONETIZACAO.md`, `docs/AUTORIZACAO_VENDA_GRUPO.md`, `API/EFI_SANDBOX.md` (todos atualizados); `docs/COMPROVANTE_PIX_RECUSA.md` e `docs/REEMBOLSO_CONTESTACAO.md` (planos executados, históricos).

---

## 8. Avisos, push e conversa

Todo aviso passa por um serviço único que grava uma linha em `notificacao` e a entrega ao sino do app em tempo real (SSE, `/auth/stream`). Cada aviso carrega a **lente** em que o destino existe (pessoal ou o grupo) e o endereço da tela, para o toque abrir o pedido no contexto certo; alguns ainda carregam `&evento=`, que faz o Mercado abrir um modal explicando o que aconteceu.

O **push web** é a terceira perna, reservada ao que pede ação com o app fechado: comprovante chegou, pedido mudou, reembolso, repasse a confirmar, atraso, mensagem nova. Regras de desenho: o texto manda conferir o extrato, nunca diz "você recebeu"; a permissão só é pedida pelo botão "Ativar avisos"; silêncio entre 21h e 7h (chega sem som); lembrete matinal às 8h com dedupe. A assinatura de push é por navegador e acompanha a conta logada; sem chaves VAPID o push fica desligado e o sino segue.

Há um **chat** por pedido, entre comprador e vendedor, e uma conversa pré-venda por vendedor. Mensagens podem ser apagadas pelo autor.

Documento: `docs/AVISOS_PUSH.md` (atualizado).

---

## 9. Moderação e operação

A tela `/moderacao` (grant `moderacao`) tem sete filas: **vendedores** (autorização para vender, com documentos), **identidades** (documento para usar a lente de grupo), **grupos** (autorização de venda do grupo), **sementes crioulas** (autorização para anunciar como crioula), **denúncias** (contra anúncio, usuário, atividade, planta ou mensagem; motivos: ofensivo, sementes ilegais, assédio, spam, golpe, outro), **usuários** (suspensão com motivo, reversível, registrada) e, desde 2026-09-07, **repasses** (grupos há mais de um mês sem repassar o quinhão). Autorizações são append-only: vale a última linha aprovada.

A tela `/financeiro` (admin financeiro) é onde a plataforma registra pagamentos de assinatura e confere comprovantes. `/admin/termos` (grant `compliance`) publica versões dos Termos e da Política, e o aceite passa a ser exigido de todo mundo até a versão vigente. `/admin/plantas` (grant `planta_admin`) unifica espécies duplicadas. `/seguranca` é o painel da seção 3.

Documentos: `docs/GUIA_PENDENCIAS_OPERACAO.md` (inventário das áreas de operação, atualizado), `docs/AUTORIZACAO_VENDA_GRUPO.md`.

---

## 10. LGPD, termos e responsabilidade

**O que o sistema coleta.** O cadastro mínimo é e-mail e senha (ou Google). Nome, @username, endereço, WhatsApp, nascimento e gênero são opcionais e privados por padrão. Vendedores dão CPF/CNPJ/MEI/IE (cadastro fiscal) e chave Pix; quem usa a lente de grupo envia documento de identidade. O marketplace guarda compras, comprovantes de Pix, notas fiscais anexadas. A segurança guarda sessões, dispositivos, IPs e um log de toda requisição autenticada, podado em 90 dias.

**Consentimento.** Os textos dos Termos e da Política são versionados no banco e publicados pelo `/admin/termos`. Enquanto a pessoa não aceita a versão vigente, a API devolve `CONSENT_REQUIRED` e o app a leva à tela `/termos`. O aceite guarda IP, navegador e o hash SHA-256 do texto aceito. As páginas `/privacidade` e `/termos-de-uso` são públicas.

**Direitos.** "Baixar meus dados" entrega um JSON com conta, contatos, endereços, aceites, fiscal, grupos, conteúdo, compras e vendas, mensagens enviadas e os últimos 2000 logs. "Apagar minha conta" anonimiza o usuário, apaga contatos, senha, 2FA, identidade e arquivo, dados fiscais e Pix, e retira as finanças pessoais; registros de contrapartes (compras, mensagens, grupo) permanecem com "Conta removida", porque são também de outra pessoa.

**Responsabilidade.** A análise em `docs/RESPONSABILIDADE_LEGAL_PLATAFORMA.md` classifica a Feirinha como marketplace **sem intermediação financeira** (o código confirma: o Pix vai direto ao vendedor), o que muda o que a lei exige. Para números informados pelo grupo (preço de entrega, pagamento a membro), a plataforma é conduto, no sentido do Marco Civil. Para dados pessoais, é controladora de todo jeito.

**Um risco operacional a saber.** Os textos atuais e corretos estão em `docs/TERMOS_E_PRIVACIDADE.md` (rascunho de setembro de 2026, atualizado hoje com Google, identidade, pepper, geolocalização de IP e histórico de @). Os arquivos `API/banco_de_dados/termos_de_uso.md` e `politica_de_privacidade.md` são do produto anterior e ainda são os que o **seed** publica na tabela de termos. Eles foram anotados como históricos com 25 notas de revisão apontando cada divergência.

**Pendências jurídicas conhecidas**, todas registradas nos docs: verificação de idade inexistente; retenção de logs de 90 dias abaixo dos seis meses do Marco Civil prometidos nos textos; comprovantes e notas sem prazo de descarte; cláusulas anti-golpe ainda fora do texto vigente; canal de atendimento com registro; nome-fantasia como favorecido de reserva no BR Code; troca de chave Pix sem confirmação reforçada nem histórico (a pessoa do grupo tem histórico, o usuário não).

Documentos: `docs/TERMOS_E_PRIVACIDADE.md` (atualizado); `docs/TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md`, `docs/RESPONSABILIDADE_LEGAL_PLATAFORMA.md`, `docs/PLANO_REDUCAO_EXPOSICAO_LEGAL.md` (históricos com status item a item).

---

## 11. Onde o sistema roda e para onde vai

Hoje: um ambiente só, a máquina de desenvolvimento, com os três contêineres da seção 2.4, exposta às primeiras usuárias por um **túnel da Cloudflare** (`cloudflared`, endereços `*.trycloudflare.com`, um túnel para o app e outro para a API). É por isso que o banco da dev tem dados reais e o rebuild é proibido nele. A máquina precisa ficar acordada (`API/docs/keep-awake.md` mostra como); o backup diário é a rede de segurança.

Planejado para 2027: um **VPS** pequeno em São Paulo (Hostinger KVM 1), com quatro contêineres (Caddy fazendo TLS e proxy, app, API e Postgres), Cloudflare na frente, mídia e dumps no R2. Os arquivos estão prontos em `deploy/vps/`, o runbook em `docs/DEPLOY_VPS.md` (inclui, desde 2026-09-25, um vigia de capacidade: `capacidade.sh` no cron avisa o celular quando disco, banco, RAM ou carga passam do limiar, e o `/health` toca o banco para o monitor externo ver lentidão), e há um workflow manual de deploy. Nada foi provisionado; a decisão de adiar é financeira e está no D34.

Guardado como "forma de escala": manifestos Kubernetes em `k8s/staging/` e scripts em `scripts/deploy/`, herança de uma fase em que o projeto rodou num cluster da DigitalOcean. Não existe cluster hoje. Os gatilhos para voltar a isso (três ou mais grupos, zero-downtime) estão em `docs/PLANO_DEPLOY_VPS.md`.

As imagens Docker são sempre construídas pelo CI e publicadas em `ghcr.io/licuru/feirinha-api` e `feirinha-frontend`. Domínios: `feirinhatop.com` e `api.feirinhatop.com`.

---

## 12. O que nenhum documento explicava

A revisão listou assuntos que o sistema tem e nenhum arquivo `.md` descrevia. Ficam explicados aqui.

### 12.1 O túnel da dev e o ritual de mudar a dev com dados reais

O app e a API da máquina de desenvolvimento são expostos por dois túneis rápidos da Cloudflare (`cloudflared tunnel --url http://localhost:5173` e `…:3000`), que geram endereços `*.trycloudflare.com` novos a cada subida. O endereço da API entra em `frontend/.env.docker` como `VITE_API_URL`. É assim que as primeiras usuárias entram, inclusive pelo PWA instalado no celular. Consequências: a máquina não pode dormir, o endereço muda se o túnel cair, e o banco da dev é um banco de produção de fato.

O ritual para mudar esse ambiente sem quebrar dados: (1) editar o SQL canônico e o `schema.prisma`; (2) escrever um `migracao_*.sql` aditivo e idempotente, com backfill quando fizer sentido; (3) aplicá-lo com `docker exec -i api npx prisma db execute --schema /repo/API/prisma/schema.prisma --stdin < arquivo.sql`, porque a pasta `banco_de_dados` não é montada no container; (4) `docker exec -u root api npx prisma generate --schema /repo/API/prisma/schema.prisma`; (5) `docker restart api`; (6) se `API/.env.docker` mudou, `docker compose up -d server` em vez do restart. Testar antes na suíte, que recria o banco de teste do SQL canônico.

### 12.2 Tempo real: o barramento e o `/auth/stream`

O app abre uma conexão SSE (`GET /auth/stream`) com o token de sessão na URL, porque o `EventSource` do navegador não aceita cabeçalhos; por isso a rota tem uma autenticação própria (`authenticateStream`). O cliente fica em `frontend/src/utils/realtime.ts`: uma conexão só por token, e, se ela nunca sobe, as stores seguem funcionando por consulta periódica ao contador e à lista. No servidor, um barramento em memória (`realtimeBus.ts`, um `EventEmitter` indexado por usuário) emite três tipos de evento: `notificacao`, `mensagem` e `mensagem_deletada`. Quem cria uma notificação ou uma mensagem publica no barramento; a conexão daquele usuário recebe e o sino ou o chat atualizam sem recarregar. É por processo: se um dia houver mais de uma instância da API, isso precisa virar Redis ou similar. O servidor manda um `: ping` periódico para a conexão não cair por inatividade.

### 12.3 Limitadores de taxa

Além do limitador global por IP, `API/src/index.ts` define limitadores por finalidade: login, registro, logout e logout geral, troca e redefinição de senha, regenerar códigos de 2FA, confiar em dispositivo, revogar sessão, envio de mensagem, upload e exclusão de imagem, exportar dados, apagar conta, consulta de CEP. Há três fábricas: por IP, por usuário e híbrida (IP antes do login, usuário depois). Nos testes os limitadores ficam desligados por padrão; `DISABLE_RATE_LIMIT=true` desliga em dev, e `ENABLE_RATE_LIMIT=true` força ligar.

### 12.4 As variáveis de ambiente

A API lê 89 variáveis (87 por `process.env.X` e duas de retenção por nome dinâmico); o modelo comentado com todas é `API/exemplo.env.docker`. As que importam para entender o sistema, por grupo:

- **Banco e servidor**: `DATABASE_URL`, `PORT`, `NODE_ENV`, `FRONTEND_BASE_URL` (endereço público do app: links de e-mail e, desde 2026-09-15, o `og:url` da prévia de link), `PRISMA_TX_*`.
- **Segredos de senha e sessão**: `PASSWORD_PEPPER`, `SESSION_TOKEN_PEPPER`, `ARGON2_PEPPER`, `EMAIL_VERIFY_SECRET`. Perder o primeiro impede qualquer login; trocar o segundo desloga todo mundo.
- **Login e proteção**: `GOOGLE_CLIENT_ID`, `TURNSTILE_SECRET_KEY`, `IDENTIDADE_EXIGIR`, `IP_ROTATION_*`, `IP_GEO_LOOKUP`, `DISABLE_RATE_LIMIT`, `SESSION_CLEANUP_INTERVAL_MS`, `SECURITY_LOG_RETENTION_DAYS`, `ADMIN_AUDIT_RETENTION_DAYS`.
- **Pagamento e marketplace**: `PAGAMENTO_MANUAL`, `EFI_*` (11 variáveis), `MARKETPLACE_EXIGIR_VENDEDOR_APROVADO`, `MARKETPLACE_EXIGIR_PIX_VENDEDOR`, `MARKETPLACE_COMPROVANTE_RECUSADO_HORAS`, `MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS`, `MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS`, `MARKETPLACE_COMMISSION_PCT` (só dev), `FRETE_CORREIOS_MARGEM_PCT`, `CORREIOS_*`.
- **Fiscal e cobrança**: `FISCAL_EXIGIR_CADASTRO`, `FISCAL_GRACE_ATE`, `FISCAL_PRODUTOR_IE_DISPENSA_PF`, `COBRANCA_ATIVA`, `COBRANCA_PIX_CHAVE`, `COBRANCA_PIX_NOME`.
- **Serviços externos**: `SPACES_*` (armazenamento, bucket público e privado, CDN), `SMTP_*` ou `RESEND_API_KEY`, `VAPID_*` (push), `SIGHTENGINE_*` (moderação de imagem), `LOCATIONIQ_*`, `CLIMAPI_*`, `PRONASOLOS_WFS_URL`, `KOPPEN_RASTER_PATH`.
- **Só desenvolvimento**: `ALLOW_LAN`, `LAN_PORT_FLEX`, `PERMISSIVE_DEV_CORS`, `DEV_CORS_ALLOW_ORIGINS`, `CORS_DEBUG`, `DEBUG_HTTP`, `DEBUG_FORCE_PERMISSIVE`, `DISABLE_HTTP_CACHE`, `EFI_FAKE`.

O modelo comentado, com as 89 e o padrão de cada uma, é `API/exemplo.env.docker` (reescrito em 2026-09-11); o de testes, `API/exemplo.env.test`, sem peppers de propósito.

### 12.5 Os tipos de aviso

O serviço de notificações usa cerca de 45 tipos, agrupáveis assim: **pedido** (`pedido_pago`, `pedido_cancelado`, e os demais passos, que abrem um modal no Mercado via `&evento=`), **comprovante e reembolso**, **repasse** (`repasse_pago`, `repasse_comprovante`, `repasse_confirmado`, `repasse_comprovante_rejeitado`, `repasse_lembrete`, `repasse_atrasado`, `repasse_atraso_moderacao`), **anúncio** (`anuncio_aguardando_aprovacao`, `anuncio_aprovado`, `anuncio_reprovado`, `nova_avaliacao`), **grupo** (`grupo_convite`, aceito e recusado, `grupo_pedido_acesso`, `grupo_permissao_concedida` e revogada, `grupo_membro_saiu`, `grupo_vendedor_autorizado`), **conta** (`identidade_aprovada` e rejeitada, `vendedor_autorizado`, `sementes_autorizado`, `conta_suspensa`, `conta_reativada`, `aviso_moderacao`), **assinatura** (`assinatura_registrada`, comprovante recebido e recusado), **lembretes** (`baixa_lembrete`, `nota_lembrete`) e `nova_mensagem`. Vinte e um deles também vão por push.

### 12.6 Atividade avulsa a partir das finanças

Em Minhas finanças, um lançamento precisa de um "alvo": uma espécie, um produto artesanal ou uma atividade avulsa. `GET /auth/gastos/alvos` lista os alvos disponíveis na lente atual, e `POST /auth/gastos/alvos/atividades` cria uma atividade avulsa nova sem sair da tela de finanças. É a porta de entrada da pessoa que só quer anotar "gasolina da feira" sem cadastrar planta nenhuma.

### 12.7 O produto artesanal por si

O vertical do produto artesanal espelha o da planta, sem espécie: `produto_artesanal` (partição pessoal ou grupo, responsável), nome e descrição versionados (`produto_artesanal_nome`, `_descricao`), fotos com principal, visibilidade, exclusão suave com lixeira e restaurar, e um espelho público (`produto_artesanal_public`) que só existe quando a visibilidade é pública. As atividades dele são de tipo `fabricacao`, com subtipo livre ("massa", "cozimento", "embalagem"), e são elas que aparecem como proveniência num anúncio. O serviço tem: criar, listar os meus, listar os do grupo, listar públicos, definir responsável, obter, definir visibilidade, remover, restaurar e listar excluídos.

### 12.8 O histórico de @ do grupo

Igual ao do usuário: `grupo_username_slug` grava uma linha por valor assumido, com origem `criacao` (veio com o grupo), `alteracao` ou `backfill`. `GrupoService.slugHistorico` devolve; o painel de segurança consulta pela aba "Busca de @" e por `GET /admin/security/grupo/:id/slugs`.

### 12.9 A ordem exata da lente

`resolveGrupoContexto` faz, nesta ordem: lê o cabeçalho; valida que é um UUID; confere que o grupo existe; exige identidade aprovada do usuário (a menos que `IDENTIDADE_EXIGIR=false`); e só então procura o grant pedido, aceitando `perfil / gerenciar` e o criador como coringas. Falha em qualquer passo devolve 403 com mensagem em português.

### 12.10 O app por dentro

`frontend/src/main.ts` registra a Naive UI, o Pinia, o roteador e, opcionalmente, o PostHog (analytics de produto, ligado só quando há chave); ouve o evento `app:consent-required` para levar a `/termos`; e registra o service worker só em https. O service worker é de propósito **pass-through** (sem cache, sem offline): existe para o Android oferecer "Instalar app", para receber o comprovante compartilhado pelo app do banco ("compartilhar → Feirinha") e para o push. As 27 views ficam em `views/`, os 59 componentes em `components/`, 13 stores em `stores/` (autenticação, carrinho, chat, lente de grupo, permissões, pessoas do grupo, imagens, localização do comprador, notificações, produtos, painel de segurança, tela principal). Dezoito views antigas usam `<style lang="sass">` indentado: chaves nesses blocos quebram o build, um erro que já derrubou o app uma vez.

### 12.11 As 138 tabelas por domínio

- **Conta e sessão**: `usuario`, `usuario_nome`, `usuario_username_slug`, `usuario_bio`, `usuario_imagem`, `usuario_endereco`, `usuario_whatsapp`, `usuario_social_profile`, `usuario_password`, `sessao`, `sessao_detail`, `sessao_ip_log`, `device_detail`, `login_attempt`, `usuario_lockout`, `usuario_trusted_device`, `usuario_forbidden_device`, `forbidden_device`, `two_factor_attempt`, `two_factor_email_otp`, `two_factor_recovery`, `usuario_two_factor_mobile_enabled`, `usuario_two_factor_mobile_required`, `usuario_two_factor_email_enabled`, `password_reset_token`, `password_reset_attempt`, `push_subscription`, `usuario_follow`, `usuario_block`, `usuario_identidade`.
- **Permissões**: `funcionalidade`, `acesso`, `usuario_funcionalidade_acesso`, `grupo_usuario_funcionalidade_acesso`, `tabela`/`tabela_modificada` (índice de tabelas para o log).
- **Grupo**: `grupo`, `grupo_nome`, `grupo_username_slug`, `grupo_bio`, `grupo_endereco`, `grupo_imagem`, `grupo_whatsapp`, `grupo_social_profile`, `grupo_pessoa`, `grupo_pessoa_pix_historico`, `grupo_commission`, `grupo_ou_usuario_fornece`, `entrega_local_cidade`, `grupo_vendedor_autorizacao` e seu `_evento`.
- **Produção**: `planta_ou_semente`, `_public`, `planta_nome`, `planta_descricao`, `planta_imagem`, `planta_visibility_proposal`, `planta_visibility_vote`, `produto_artesanal`, `_public`, `_nome`, `_descricao`, `_imagem`, `atividade`, `atividade_public`, `atividade_imagem`, `atividade_comentario`, `atividade_avulsa`, `atividade_avulsa_imagem`, `atividade_financeira`, `atividade_financeira_imagem`, `trabalho_registro`, `unidade`.
- **Catálogo e geo**: `especie`, `especie_unificacao`, `especie_nome_popular`, `variedade`, `especie_dicas_cultivo`, `botanical_discussao`, `clima`, `solo`, `clima_lookup_cache`, `solo_lookup_cache`, `solo_deteccao`, `clima_previsao_cache`, `municipio`, `municipio_lookup_cache`, `zarc_recomendacao`, `observacao_localizacao`, `endereco`.
- **Marketplace**: `produto_venda`, `produto_titulo`, `produto_descricao`, `produto_preco_unitario`, `produto_unidade_tipo`, `produto_unidade`, `produto_imagem`, `produto_evento`, `produto_venda_responsavel_historico`, `produto_venda_atividade`, `carrinho_item`, `compra`, `compra_status_evento`, `compra_produto`, `compra_produto_imagem_snapshot`, `pagamento_pix`, `pagamento_pix_comprovante`, `repasse`, `grupo_repasse_lote`, `grupo_repasse_comprovante`, `avaliacao_produto`, `avaliacao_produto_comentario`, `avaliacao_vendedor`, `conversa`, `mensagem`, `notificacao`, `plataforma_comissao`, `usuario_commission`.
- **Autorizações, fiscal e cobrança**: `usuario_vendedor_autorizacao` e `_evento`, `vendedor_documento_imagem`, `usuario_sementes_autorizacao` e `_evento`, `documento_imagem`, `cadastro_fiscal_historico`, `assinatura`, `assinatura_comprovante`, `denuncia`, `imagem`.
- **Termos e segurança**: `termos_de_uso`, `usuario_termos_de_uso`, `politica_de_privacidade`, `usuario_politica_de_privacidade`, `suspicious_activity_log`, `auto_action_log`, `ip_block`, `user_activity_log`.

### 12.12 Miudezas que enganam

- O "consenso" das dicas de cultivo é degenerado: cada dica é um agrupamento de um contribuidor só, então o sinal "N pessoas em SP dizem isso" que o desenho prometia não existe.
- As rotas de clima, localização e previsão do tempo existem só no servidor; nenhuma tela as chama.
- `API/.env` está rastreado pelo git (só com uma URL de banco local, com senha antiga); `API/.env.docker`, o arquivo real, não está. O runbook das pendências diz como fechar isso.
- `DIARIO_DE_BORDO.md` para em 2026-08-22; o `DECISION_LOG.md` já tem D41 a D45.
- `primevue`, `@primeuix/themes`, `tailwindcss-primeui` e `vite-ssg` estão instalados no app sem nenhum uso.
- `API/.nvmrc` ainda diz Node 18.18; as imagens usam Node 22.
- O seed de segurança publica os textos legais antigos (seção 10).

---

## 13. Catálogo dos documentos que descrevem o sistema

Cada entrada diz o caminho, a etiqueta (**Atual**, **Atualizado** em 2026-09-11, ou **Histórico**) e o que o documento diz. Quando um histórico ainda tem uma parte que vale, a entrada diz qual.

### 13.1 Arquitetura, código e como rodar

- `docs/ARCHITECTURE.md` — **Atualizado.** O mapa geral: monorepo, stack de cada metade, árvore de pastas da API (33 controllers, ~120 serviços em 17 domínios, 13 middlewares), famílias das 452 rotas, o app (32 rotas com guardas, 27 views, 13 stores), as entidades do banco por domínio, a ordem real dos middlewares e a infraestrutura. Correções: a seção do app descrevia outra biblioteca de UI e dez views; a do banco citava modelos que não existem; o pipeline citava Helmet; a infra citava um staging Kubernetes. A avaliação de janeiro de 2026 ficou como registro com status item a item.
- `docs/README.md` — **Atualizado.** A porta de entrada em português: como contribuir, a estrutura, os três contêineres, como rodar do zero (segredo do banco, arquivos de exemplo de ambiente, `docker compose up`, SQL canônico ou rebuild), e um índice de toda a pasta `docs/`. Ganhou o parágrafo do estado atual (o antigo dizia que o sistema só cadastrava usuário) e um bloco com os trinta documentos de julho a setembro que não estavam indexados.
- `ONBOARDING.md` — **Atualizado.** Passo a passo para um clone novo: `corepack enable`, `pnpm run setup`, variáveis que importam, subir só o banco, aplicar o SQL, rodar API e app. Corrigidos nomes de arquivos de exemplo, variáveis inexistentes, comandos com o gerenciador certo, e o aviso de nunca usar `prisma db push`.
- `docs/TOOLCHAIN_AND_DEPENDENCIES.md` — **Atualizado.** Guia didático da cadeia nvm → corepack → pnpm → Vite/tsc → Docker, do lockfile, do `.npmrc` (scripts de instalação desligados, quarentena de sete dias para versões novas, versões exatas) e da auditoria de dependências. Corrigidas as imagens Node reais, o servidor estático do app em produção e o status das vulnerabilidades forçadas por override.
- `frontend/SETUP_DEV_ENV.md` — **Atualizado.** Os arquivos de ambiente do app, a chave de teste do Turnstile e o botão do Google.
- `docs/LEIAME.md` — **Atualizado.** Boas-vindas de três linhas, agora com o nome certo do projeto e ponteiros.
- `API/docs/README.md` — **Histórico.** Retrato da API em novembro de 2025: quatro controllers e 32 rotas. Vale só para a genealogia da camada de serviços.
- `API/docs/controllers/README.md` — **Histórico.** As convenções de controller (extrair, validar, chamar serviço, responder com `{message, data}` ou `{error}`, erros mapeados por `handleServiceError`) **ainda são as usadas**; o resto do arquivo não.
- `docs/controller-services-plan.md` — **Histórico.** Plano de janeiro de 2026 que introduziu a camada de serviços; executado.
- `frontend/README.md` — **Histórico.** README do teste técnico de onde o app nasceu; as justificativas de TypeScript, Pinia e Naive UI continuam verdadeiras.
- `API/banco_de_dados/MVP_SCHEMA.md` — **Histórico.** Proposta inicial de esquema de marketplace com comissão de 10%; nenhuma dessas tabelas entrou.
- `API/banco_de_dados/SYSTEM_FUNCTIONALITIES.md` — **Histórico.** Inventário funcional de início de 2026; as partes de conta, grupo, compra, termos e segurança seguem válidas, as de coleção botânica, badges e plantio/colheita separados, não.
- `docs/SEGURANCA_HASH_SALT_PEPPER.md` — **Atual.** Escrito em 2026-09-10 a partir do código: hash, salt e pepper explicados de forma didática, onde cada variável é lida, o que acontece se faltar, e a tabela-resumo de cada segredo do sistema.

### 13.2 Mercado, pagamento, frete, fiscal e cobrança

- `docs/PAGAMENTO_MANUAL.md` — **Atualizado.** O modo real do piloto e permanente: QR Pix estático, comprovante privado, baixa só por quem recebe, "Não confere" com cancelamento em 48 horas, cobrança que expira em 24 horas. Corrigidos a permanência (era "temporário"), o passo da recusa e o rateio interno, que hoje é feito no sistema.
- `docs/FRETE_E_POSTAGEM.md` — **Atualizado.** Os três métodos, a área de atendimento, a cotação dos Correios que nunca derruba o checkout, o que a baixa exige. Corrigidos o rótulo "Entrega" na interface, a regra "Correios só para quem emite nota" e os campos de rastreio e custo real, que o texto dizia serem opcionais ou adiados.
- `docs/NOTA_FISCAL.md` — **Atualizado.** Quem emite, os quatro perfis fiscais, o momento em que a nota é exigida, o CSV do operador. A linha do tempo dizia "uma semana de trabalho"; agora diz o que foi construído e o que fica para 2027.
- `docs/COMPROVANTES_PRIVADOS.md` — **Atualizado.** Por que um comprovante nunca tem URL pública: dois buckets, o banco guarda só a chave, proxy autenticado com log. Ganhou a lista das outras famílias de documento que usam o mesmo cofre.
- `docs/MONETIZACAO.md` — **Atualizado.** Assinatura de quem vende, nunca comissão; os preços do D40; sem plano grátis; piloto grátis com preço dito; três meses de aviso; assinatura compra capacidade, nunca confiança; piso de custo e break-even. As seções de plano grátis e de preços antigos foram marcadas como superadas.
- `docs/AUTORIZACAO_VENDA_GRUPO.md` — **Atualizado.** Como um grupo passa a poder vender: o criador solicita, a moderação decide, vale a última linha aprovada. Ganhou a exigência de cadastro fiscal, a rota de reativar e a cadeia de gates que vem depois.
- `API/EFI_SANDBOX.md` — **Atualizado.** O manual dos modos de pagamento (simulado, sem Efí, sandbox, split, manual), do onboarding do vendedor em camadas, dos gates do anúncio, do frete e da janela do CDC. Ganhou a linha do modo manual, os gates novos e o parágrafo dos repasses em lote com atraso.
- `API/docs/MARKETPLACE_SEED.md` — **Atualizado.** O script que enche o banco de dev com um elenco de teste (oito usuários, dois grupos em Londrina, pedidos em todos os status, repasses, conversas), idempotente, com opção de reset. Corrigidas as contagens e o modo de pagamento padrão.
- `docs/COMPROVANTE_PIX_RECUSA.md` — **Histórico.** O plano do "não confere", executado em 2026-08-21; os cinco mecanismos estão no ar como descritos.
- `docs/REEMBOLSO_CONTESTACAO.md` — **Histórico.** O plano da contestação de reembolso, executado na mesma data.
- `docs/SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md`, `docs/PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md`, `docs/SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md` — **Históricos.** O guia, o porquê e o roteiro de teste da sprint fiscal de 2026-08-22, toda executada. O "plano" é a melhor leitura sobre o momento legal da nota e a matriz de obrigação.
- `docs/SPRINT_COBRANCA.md` — **Histórico.** O guia da sprint que construiu a assinatura; os valores no texto são os antigos, o aviso no topo traz os vigentes.
- `API/docs/MARKETPLACE_FULL_VERSION.md` — **Histórico.** O plano por fases que levou o marketplace do MVP à versão completa; explica de onde veio cada tabela, mas ainda descreve Efí com comissão.
- `API/docs/MARKETPLACE_PHASE11_NOTIFICATIONS_CHAT.md` — **Histórico.** O desenho de notificações, chat por pedido e SSE, construído; o que veio depois está na seção 8.
- `API/docs/MARKETPLACE_PRODUCT_ASSESSMENT.md` — **Histórico.** Opinião de produto da época do MVP; quase todas as lacunas que apontava foram fechadas.

### 13.3 Grupos, permissões, produção e avisos

- `docs/PERMISSOES_DE_GRUPO.md` — **Atualizado.** O documento-mãe de como um grupo funciona: a lente, a matriz de grants e suas implicações, o criador, a identidade obrigatória, as pessoas do grupo, o responsável, o quinhão, a exclusão de anúncios, as portas visíveis. Ganhou a matriz de plataforma, o vocabulário de atividade unificada, o ledger consolidado e a ordem das migrações para um ambiente novo.
- `docs/ATIVIDADE_UNIFICADA.md` — **Atualizado.** A decisão de unir plantio, colheita e fabricação numa tabela, com origem encadeada, e o que muda nas rotas e telas. Corrigidos as horas (só pessoais), o gasto consolidado, os vínculos N:N do anúncio e o filtro de período por card.
- `docs/AVISOS_PUSH.md` — **Atualizado.** O web push: por que existe, a lista fechada do que vai por push, a lente em cada aviso, o silêncio noturno, a assinatura que segue a conta. Corrigida a lista de tipos (21) e o ambiente.
- `docs/GUIA_PENDENCIAS_OPERACAO.md` — **Atualizado.** Inventário das cinco áreas de operação de 25/08, quase tudo executado; corrigidas as referências a um staging que não existe.
- `docs/LOGIN_COM_GOOGLE.md` — **Atual.** Como o botão do Google funciona, o que exige, e o passo que falta no Google Cloud.
- `docs/RELATORIO_ACESSOS_GRUPO.md` — **Histórico.** Teste de agosto com treze logins, um por permissão, e a tabela do que cada um consegue; anterior a compras, identidade e pessoas do grupo.
- `docs/SPRINT_GESTORA_PESSOAS_E_RESPONSAVEL.md` — **Histórico.** O guia da sprint D42, executada em 2026-09-03.
- `API/banco_de_dados/MIGRACAO_LEDGER_UNIFICADO.md` — **Histórico.** A migração que fez da atividade avulsa uma entidade e fundiu a tabela de gastos no ledger; aplicada.
- `API/banco_de_dados/MIGRATION_ESPECIE_MES_EVENTO.md` — **Histórico.** Guia para unir tabelas de calendário fenológico que já não existem; nada a executar.
- `docs/artisan-process-photos-plan.md` — **Histórico.** Plano de fotos de processo do artesão, não implementado; a necessidade foi coberta pelas atividades de fabricação e pela proveniência do anúncio.
- `API/banco_de_dados/BADGE_SYSTEM.md` — **Histórico.** Um sistema de badges que nunca foi construído.

### 13.4 Catálogo botânico, saber colaborativo e clima

- `API/docs/ZARC_PLANTING_RISK.md` — **Atualizado.** O ZARC explicado para leigos e a implementação: decêndios, riscos, solo, manejo, importador, LocationIQ, as duas telas. Corrigidos o nome da coluna de localização, o cron (não instalado), e a lista de rotas e telas criadas depois; anotada a porta pendente do banner no detalhe da atividade.
- `API/docs/ZARC_IMPORT_GUIDE.md` — **Atual.** Como carregar a Tábua de Risco do MAPA, safra a safra, de forma idempotente.
- `API/docs/ZARC_REGULATORY_CONTEXT.md` — **Atual.** Por que o ZARC é exigência de crédito, Proagro e seguro, com fontes; o próprio texto avisa que muda a cada Plano Safra.
- `API/docs/politica_conhecimento_tradicional.md` — **Atual.** A posição vinculante sobre conhecimento tradicional (Lei 13.123/2015) e os compromissos da operadora sobre a base de dicas.
- `API/docs/CROWDSOURCED_BOTANICAL_DATA_WITH_VOTING.md` — **Atualizado** (já era superado; ganhou a nota de que o sucessor também virou histórico e de que a única votação do sistema é a de visibilidade de planta).
- `API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md` — **Histórico.** O plano em fases que substituiu os votos; sobreviveram a taxonomia das dicas, o revisor credenciado, a ordenação por UF e a discussão.
- `API/docs/DATA_QUALITY_CROWDSOURCING_SYSTEM.md`, `API/docs/GEOGRAPHIC_DATA_ENHANCEMENTS.md`, `API/banco_de_dados/DADO_BOTANICO_CROWDSOURCING.md` — **Históricos.** Desenhos de base colaborativa com confiança, reputação e geografia por contribuição; nunca saíram do papel. O contexto geográfico que existe é outro (seção 6.3).

### 13.5 Infraestrutura, deploy e backup

- `docs/BACKUP_DEV.md` — **Atual.** O backup diário cifrado da dev, verificado, com retenção em três destinos e instruções de restauração.
- `API/docs/keep-awake.md` — **Atual.** Como impedir a máquina de dormir; a seção 11 diz por que isso importa hoje.
- `docs/GITHUB_ACTIONS_SETUP.md` — **Atualizado.** O pipeline real: testes da API com Postgres de serviço, testes do app, auditoria de dependências, build e publicação de imagens. Corrigidos os nomes dos jobs, os gatilhos, os segredos e os comandos.
- `.github/workflows/README.md` — **Atualizado.** Índice dos três workflows (CI, staging legado, VPS manual) e da tabela de segredos por ambiente.
- `scripts/deploy/README.md` — **Atualizado** (com aviso histórico). Os scripts portáveis: construir e publicar imagens, aplicar manifestos Kubernetes por ambiente, preparar um cluster do zero.
- `docs/DEPLOY_VPS.md` — **Histórico** (guardado para 2027). O runbook do VPS: hardening, `.env` com os mesmos nomes de variável da dev, DNS, deploy manual, backup. Confere com os arquivos em `deploy/vps/`.
- `docs/PLANO_DEPLOY_VPS.md` — **Histórico.** O porquê do VPS no lugar do Kubernetes e os gatilhos para voltar.
- `docs/configuracao_do_VPS.md` — **Histórico.** Transcrição de um hardening de Debian em dezembro de 2025; referência.
- `docs/DIGITALOCEAN_K8S_DEPLOYMENT.md`, `docs/MULTI_ENVIRONMENT_DEPLOYMENT.md`, `docs/MULTI_REPO_CI_CD.md`, `docs/GITHUB_TOKEN_PERMISSIONS.md` — **Históricos.** A fase Kubernetes na DigitalOcean e um desenho de três repositórios que nunca foi adotado.
- `CAPTCHA_STAGING_SETUP.md`, `CAPTCHA_GITHUB_SETUP_STEPS.md` — **Históricos.** Ligar o Turnstile num staging Kubernetes com o domínio antigo; o que vale é a distinção entre chave de site e chave secreta.

### 13.6 Termos, privacidade e responsabilidade

- `docs/TERMOS_E_PRIVACIDADE.md` — **Atualizado.** O rascunho vigente dos Termos e da Política, escrito a partir do código para a fase de teste. Ganhou o login com Google, a senha com segredo do servidor, a identidade para a lente, a consulta de localidade de IP, o histórico de @ e o detalhe do que sobrevive ao apagamento.
- `docs/TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md` — **Histórico.** Inventário das cláusulas que os Termos precisam ter para cada fluxo de dinheiro, com o mecanismo de sistema atrás de cada uma; os mecanismos existem, as cláusulas ainda não estão no texto vigente.
- `docs/RESPONSABILIDADE_LEGAL_PLATAFORMA.md` — **Histórico.** A análise de como CDC, Marco Civil, LGPD, Bacen e a reforma tributária alcançam a plataforma, agora com o status de cada item de exposição.
- `docs/PLANO_REDUCAO_EXPOSICAO_LEGAL.md` — **Histórico.** Seis itens de código; dois feitos, um parcial, três abertos, todos anotados.
- `API/banco_de_dados/termos_de_uso.md`, `API/banco_de_dados/politica_de_privacidade.md` — **Históricos.** Os textos do produto anterior, com 25 notas de revisão apontando cada divergência; ainda são os que o seed publica.

### 13.7 Segurança e painel

- `SECURITY_DASHBOARD_AUDIT.md` — **Atual.** A auditoria do painel de 2026-08-10, com achados numerados e status (os críticos e importantes foram feitos), mais os adendos datados de setembro: histórico de @, IP e localidade nas sessões simultâneas, matriz de grants de plataforma, senhas em Argon2id com pepper. Tudo confere com o código.
- `API/src/services/security/threatDetection/README.md` — **Atualizado.** O guia do módulo de detecção: os cinco detectores, o risco 0 a 10, a diferença entre `detectThreats` e `monitorThreats`, o fail-open. Corrigidos o limiar de bloqueio (9, não 8), a tabela de ações (por faixa e tipo, com as durações do bloqueio de IP) e a lista de tipos declarados sem detector.
- `API/SUSPICIOUS_ACTIVITY_CATALOG.md` — **Atualizado.** O catálogo de desenho com dezoito categorias de atividade suspeita. Ganhou no topo uma tabela "o que o código faz hoje", categoria por categoria, porque vários critérios nunca foram implementados como escritos e cinco categorias não têm detector.
- `API/IP_BLOCK_FEATURE.md` — **Atualizado.** A tabela `ip_block`, a duração proporcional ao risco, o 429 nas rotas de autenticação, o bloqueio manual pelo painel com histórico. As rotas "futuras" viraram as rotas reais.
- `API/docs/IP_DETECTION_AND_TRUST_PROXY.md` — **Atualizado.** A melhor visão geral de onde vem o IP de uma requisição, por que cabeçalhos são forjáveis e como o `trust proxy` restrito à Cloudflare evita isso; corrigidos a escala de risco e as durações.
- `API/docs/IP_SPOOFING_DETECTION_IMPLEMENTATION.md`, `API/docs/IP_SPOOFING_DETECTION_TESTING.md` — **Atualizados.** A detecção de IP forjado (risco 8, só registro) e como testá-la, que exige um cliente com IP público fora da Cloudflare.
- `API/AUTO_ACTION_IMPLEMENTATION.md` — **Atualizado.** O motor que escolhe a ação automática pelo tipo, risco e contexto disponível, com fallback quando falta contexto.
- `SECURITY_ALERTS.md` — **Atualizado.** Os cinco tipos de alerta agregados dos logs, a extensão de bloqueios, a permissão de leitura versus ação, e o detalhe das sessões simultâneas.
- `CLOUDFLARE_IP_DETECTION.md` — **Atualizado.** Como o servidor descobre o IP real atrás da Cloudflare e por que o limitador de login conta só falhas.
- `CONFIGURATION_DEFAULT_HISTORY_DAYS.md` — **Atualizado.** Os drawers de histórico do painel abrem em sete dias, com filtro no cliente.
- `docs/SCAN_SEGURANCA_PRE_GRUPO.md` — **Atualizado.** O scan enxuto de 2026-09-01 (auditoria de dependências, ZAP, revisão de autorização), com o que foi corrigido e o que segue pendente, conferido no código.
- `CAPTCHA_SETUP.md` — **Atualizado.** O Turnstile no login: chave pública no build do app, chave secreta na API, quando a verificação é pulada, e que o Google não passa pelo captcha.
- `TURNSTILE_MOBILE_GUIDE.md` — **Atualizado.** Orientação prospectiva sobre captcha em celular e WebView; não há app nativo.
- `frontend/FRONTEND_LOGIN_UPDATE.md` — **Atualizado.** O vínculo sessão-aparelho de ponta a ponta: os campos da impressão digital, o cabeçalho em cada requisição, a revogação por divergência, a rotação de IP, o token no `localStorage` e no cookie. Uma seção sobre "pontuação de risco aditiva" que nunca existiu foi substituída.
- `API/THREAT_DETECTION_IMPLEMENTATION.md` — **Histórico.** O resumo da primeira integração; o limiar e a tabela de ações são os antigos.
- `SECURITY_ENFORCEMENT_IMPLEMENTATION.md` — **Histórico.** A primeira versão em que bloqueio de IP e limitação passaram a valer; a duração fixa de uma hora deu lugar à tabela `ip_block`.
- `frontend/DEVICE_INFO_TESTS.md` — **Histórico.** A suíte original da coleta de informação do aparelho; a função hoje coleta só o que o servidor usa.
- `MIGRATION_SESSION_FIX.md` — **Histórico.** A migração em que o zoom do navegador deixou de derrubar sessões e o logout passou a revogar em vez de apagar; os fatos que cita continuam valendo.

---

## 14. Registros históricos e documentos de contexto

### 14.1 Registros técnicos de tarefas concluídas

São "diários de agente" de abril e maio de 2026, em inglês, escritos ao fechar cada tarefa do painel de segurança, do captcha ou do deploy Kubernetes. Não descrevem o sistema de hoje, e muitos citam `suspicious_device_activity`, que virou `suspicious_activity_log`. O que ainda vale em cada um:

- `CORS_CROWDSTRIKE_FIX.md` — **ainda vale**: explica por que a API aceita requisição sem cabeçalho `Origin` (proxies corporativos), regra que continua no código.
- `DEBUG_FINGERPRINT_ISSUE.md` — o cabeçalho de 2026-08-16 explica os dois hashes de aparelho que existem hoje; o resto é histórico.
- `TURNSTILE_COMPLETE_SOLUTION.md` — a precedência dos arquivos de ambiente do Vite ainda vale; `TURNSTILE_LOCAL_TESTING.md` e `frontend/QUICK_START_CAPTCHA.md` dizem que a chave de teste mostra "For testing only" e é normal; `TURNSTILE_SITEKEY_TYPE_FIX.md`, não misturar a classe automática com renderização manual do widget; `CHECK_CLOUDFLARE_CONFIG.md`, chave de site versus chave secreta.
- `SUSPICIOUS_ACTIVITY_ENHANCEMENTS.md` — a tabela de faixas de risco por categoria é referência útil; `API/SUSPICIOUS_ACTIVITY_IMPLEMENTATION.md`, a regra "só o genuinamente suspeito entra na tabela".
- `NEW_SECURITY_TABS_COMPLETE.md` — a descrição funcional das abas de logs suspeitos e ações automáticas ainda corresponde.
- `TESTING_STATUS.md` — a postura "os testes de segurança são os críticos" continua; os números não (hoje cerca de 1.500 testes).
- `docs/SESSION_NOTES_2026-07-08_MVP_AND_PWA.md` — **fonte das decisões D1 a D25**; só a seção sobre Efí com comissão foi superada.
- `docs/PR_SPRINT_FISCAL.md` — bom sumário das quatro decisões da sprint fiscal.
- `docs/GIT_MERGE_AND_PULL_GUIDE.md` — tutorial genérico de git; nada específico.
- Sem nada que valha hoje além do fato registrado: `ACTIVITY_LOGS_AUTOCOMPLETE.md`, `API/ACTIVITY_LOGS_FIX.md`, `API/AUTO_ACTION_LOG_DEDICATED_TABLE.md`, `API/AUTO_ACTION_LOG_MIGRATION_COMPLETE.md`, `API/AUTO_ACTION_SEED_COMPLETE.md`, `API/AUTO_ACTION_TESTING_AND_LOGGING.md`, `API/RENAME_COMPLETE.md`, `API/TABLE_RENAME_SUMMARY.md`, `API/SEED_AUTO_ACTIONS_VERIFICATION.md`, `API/TEST_RESULTS_SUSPICIOUS_ACTIVITY.md`, `API/THREAT_DETECTION_TEST_STATUS.md`, `AUTO_ACTION_COMPLETE_SUMMARY.md`, `CAPTCHA_DEBUGGING.md`, `CAPTCHA_FIX_V2.md`, `CAPTCHA_IMPLEMENTATION_COMPLETE.md`, `CHANGELOG_SECURITY_DASHBOARD_IMPROVEMENTS.md`, `DEBUG_CORS_ERROR.md`, `IMPLEMENTATION_SUMMARY.md`, `NEW_TABS_IMPLEMENTATION.md`, `PERFORMANCE_OPTIMIZATION_GUIDE.md`, `SLOWNESS_FIX_SUMMARY.md`, `TESTING_COMPLETE_SUMMARY.md`, `TURNSTILE_FINAL_FIX.md`, `TURNSTILE_FIX_ROOT_CAUSE.md`, `VERIFY_GITHUB_SECRET.md`, `WORKFLOW_SECRET_FIX.md`.

### 14.2 Decisões, planejamento e avaliações

- `docs/DECISION_LOG.md` — decisões D1 a D45, cada uma dita uma vez com razão e ponteiro, marcadas quando dependem de advogado ou contador, ou quando foram superadas. É a fonte de verdade de tudo que se chama "decidido".
- `DIARIO_DE_BORDO.md` — o que passou a funcionar, dia a dia, mais recente primeiro, com uma linha de escala e blocos sobre o significado de cada entrega. Para em 2026-08-22.
- `docs/DELIVERY_ROADMAP.md` — o roteiro de entrega redesenhado em agosto com base no ritmo medido: postura de fornecedora de software, os dois portões de 2027, LGPD, advogado e contador, Gantt.
- `docs/MVP_VALIDATION_STRATEGY.md` — a avaliação de julho de que grupos são o produto, o painel é ferramenta de operação e a validação vem em etapas com uma artesã e um grupo de doze.
- `docs/PERSPECTIVA_SINCERA_DO_PROJETO.md` — avaliação de agosto: o código já venceu, o destino é o funil de gente; dois riscos, o viés de produzir código e a transição de construtora para operadora.
- `IMPRESSOES_ADOCAO.md` — o concorrente real é WhatsApp mais caderno mais Pix; adoção viaja por pessoas; a porta de entrada precisa ser estreita.
- `SOBRE_TERMINAR_ESTE_PROJETO.md` — um sim fundamentado à pergunta do título; os riscos reais são energia e adoção, nenhum deles código.
- `docs/CONCLUSIONS.md` — as conclusões humanas de um longo trecho de planejamento, companheiro emocional do registro de decisões.

### 14.3 Roteiros de contato

- `docs/ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE.md` — a reunião com o grupo que é o cliente-alvo: convite a parceria de desenho, não piloto prometido; as seis perguntas; os fios de alarme contra escopo.
- `docs/IDR_COOPERATIVAS_ANALISE_E_ROTEIRO.md` — a análise das conversas com o IDR-Paraná e cooperativas, e o roteiro para entrar ouvindo.
- `docs/FIRST_MEETING_DEMO_PLAN.md` e `docs/DEMO_SHOT_LIST.md` — o que mostrar na primeira reunião e o plano do vídeo de dois minutos.

### 14.4 Reflexões para reler no celular

Dezesseis textos curtos em `docs/`, escritos entre julho e agosto para os dias em que o projeto parece demais: `ON_GETTING_BACK_ON_TRACK.md` (posso não produzir hoje e voltar amanhã?), `ON_LOOKING.md` (ficar olhando o site é tempo perdido?), `ON_MAINTAINING_IT.md` (este ritmo sobrevive à produção?), `ON_SAYING_NEXT_YEAR.md` (dizer "ano que vem" na feira), `ON_STAYING_UNNAMED.md` (operar sem virar pessoa pública), `ON_THE_FEAR.md` (o medo antes da primeira reunião), `ON_THE_GRIND.md` (vencer exige se moer?), `ON_THE_HURRY.md` (a pressa é sentimento, não fato), `ON_THE_LIST.md` (a lista que parece uma parede de dois anos), `ON_THE_RIGHT_TO_REST.md` (o direito a um dia sem código), `ON_THE_SCAN.md` (segurança e golpes são dois problemas), `ON_TOO_MUCH_TIME.md` (o cronograma é longo demais?), `ON_WASTED_TIME.md` (a culpa vestida de aritmética), e os três de avaliação abaixo. Três deles são avaliações com dados, não encorajamento: `ON_THE_ODDS.md` (as chances, com riscos em ordem honesta), `ON_THE_PACE.md` (o veredito do histórico do git) e `ON_TOO_MUCH.md` (o projeto é grande demais? não, como está escopado; o risco é o escopo crescer em silêncio).

---

## 15. Pendências que este levantamento deixou registradas

Reunindo o que cada grupo apontou como lacuna ou pendência, sem repetir o que já está nas seções acima:

0. **Ambiente da dev** (passos em `docs/PENDENCIAS_SEGURANCA_E_INTEGRIDADE_2026-09-12.md`, blocos 1 e 2): documentos e comprovantes ainda no bucket público até `SPACES_PRIVATE_BUCKET` ser ligado e os objetos migrados (`API/scripts/migrar-objetos-privados.ts`); CORS permissivo porque o compose força `NODE_ENV=development`; `API/.env` rastreado pelo git.
1. **Textos legais**: colar `docs/TERMOS_E_PRIVACIDADE.md` no `/admin/termos` e trocar o que o seed publica; incluir as cláusulas anti-golpe; decidir retenção de comprovantes e notas; subir a poda de logs para o prazo prometido; verificação de idade.
2. **Segurança**: considerar trocar o Argon2 dos tokens de sessão por HMAC simples (ver conversa de 2026-09-11 sobre `token_lookup`); confirmação reforçada e histórico ao trocar chave Pix de usuário; nome-fantasia como favorecido de reserva no BR Code; CORS permissivo na dev e cabeçalhos de segurança no Caddyfile; o detector de rede grava faixas maliciosas sob a razão `brute_force_attack`.
3. **Geo**: anexar localização à atividade no app para o banner ZARC funcionar; decidir se as rotas de clima e previsão ganham tela.
4. **Documentação**: um README atual do app e um índice atual de `API/docs/`; um relatório de acessos que cubra `compras` e pessoas sem conta; atualizar o diário de bordo com setembro.
5. **Higiene**: `API/.env` no git; dependências instaladas sem uso no app; `.nvmrc` desatualizado; unificar `pnpm exec ts-node` versus `npx ts-node` nos guias de importação.
6. **Operação**: inventariar as filas novas (identidades, repasses atrasados, anúncios excluídos) no guia de pendências; escrever o "manual da operadora" sugerido na perspectiva sincera.
