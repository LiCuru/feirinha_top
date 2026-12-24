# Arquitetura da Feirinha Top

Este guia mostra como ler o código da Feirinha, da tela que aparece no navegador às tabelas do PostgreSQL. Para acompanhar um fluxo completo, siga a [busca de produtos](#5-a-api-por-dentro) ou a [alteração do nome no perfil](#como-o-nome-do-perfil-é-salvo).

Os caminhos partem da raiz do repositório. Os exemplos de rede usam o ambiente local iniciado por `scripts/subir.sh --sem-tuneis`. Para instalar o sistema, siga o [README](../README.md#como-rodar-na-sua-máquina).

## Mapa do guia

Comece pelo [mapa do repositório](#mapa-do-repositório) para localizar os arquivos ou leia as [explicações originais da autora no README](#explicações-originais-do-readme).

1. [Arquitetura e responsabilidades](#1-as-três-partes-da-feirinha)
2. [Dockerfiles, Compose, redes e volumes](#2-docker-imagens-e-contêineres)
3. [Dependências, TypeScript e execução no Node.js](#3-javascript-nodejs-e-typescript)
4. [Inicialização, rotas e estado da interface](#4-vue-naive-ui-e-vite)
5. [API HTTP e fluxo de dados entre os arquivos](#5-a-api-por-dentro)
6. [Sessões, validação e registro de operações](#6-segurança-e-permissões)
7. [PostgreSQL, Prisma, histórico e migrações](#7-o-banco-de-dados)
8. [Configuração por ambiente](#8-os-arquivos-env)
9. [Scripts e testes](#9-os-scripts)
10. [Dicionário de termos](#10-pequeno-dicionário)

## Mapa do repositório

Um **repositório Git** guarda os arquivos do projeto e o histórico das alterações. A **raiz** é a pasta que contém `README.md`, `compose.yaml` e os diretórios abaixo. Os caminhos da árvore são relativos a essa pasta.

```text
feirinha_top/
├── .github/
│   └── workflows/             Verificações automáticas do GitHub
├── API/                       Servidor e persistência
│   ├── banco_de_dados/        Criação das tabelas, migrações e diagrama
│   ├── data/                  Dados de referência usados pela aplicação
│   ├── docs/                  Notas técnicas específicas da API
│   ├── prisma/                Modelos, relações e configuração do Prisma
│   ├── public/                Arquivos estáticos servidos pelo Express
│   ├── scripts/               Manutenção, importações e dados de teste
│   ├── src/
│   │   ├── controllers/       Entrada e saída das requisições HTTP
│   │   ├── middleware/        Verificações comuns a várias rotas
│   │   ├── services/          Regras da Feirinha e integrações
│   │   ├── types/             Declarações de tipos para o TypeScript
│   │   └── utils/             Funções auxiliares do servidor
│   └── tests/                 Testes da API e recursos de apoio
├── frontend/                  Aplicativo que roda no navegador
│   ├── dockerfile_development/ Imagem para desenvolvimento com Vite
│   ├── dockerfile_production/  Imagem que serve a versão compilada
│   ├── public/                Ícones, manifesto e service worker
│   └── src/
│       ├── assets/            Fontes e imagens importadas pelo código
│       ├── components/        Componentes visuais reutilizáveis
│       │   ├── AdminTermos/   Publicação de versões dos textos legais
│       │   └── financas/      Totais, comissões, frete e formatação
│       ├── docs/              Textos de apoio ao painel de segurança
│       ├── environment/       Endereço da API e modo de autenticação
│       ├── legal/             Termos de Uso e Política de Privacidade
│       ├── stores/            Estado compartilhado com Pinia
│       ├── utils/             Funções auxiliares do aplicativo
│       └── views/             Telas associadas às rotas
│           └── mercado/       Seções e lógica de compra e venda
├── scripts/                   Inicialização e operações do projeto
│   └── security/              Auditoria das dependências
├── deploy/
│   └── vps/                   Configuração de um servidor próprio
└── docs/                      Guias, decisões e roteiros de teste
    ├── acessos/               Capturas de tela das permissões de grupo
    ├── estudos/
    │   └── dominar_o_sistema/ Estudos de fluxos completos
    ├── rascunhos/             Propostas de documentos
    └── telas/                 Imagens de demonstração usadas no README
```

A árvore mostra as principais pastas de trabalho. Depois de instalar ou compilar o projeto, você também pode encontrar `node_modules/`, com dependências instaladas, e `dist/`, com a saída da compilação. Para corrigir uma funcionalidade, altere os arquivos de origem em `src/`. A próxima compilação pode substituir o conteúdo de `dist/`.

### Por qual arquivo começar?

| Se a dúvida é sobre… | Comece aqui | Depois acompanhe |
|---|---|---|
| Um produto que sumiu da vitrine | [ComprarFeirinha.vue](../frontend/src/views/mercado/ComprarFeirinha.vue) | [useMercadoBase.ts](../frontend/src/views/mercado/useMercadoBase.ts) monta a pesquisa e [produtoVendaService.ts](../API/src/services/marketplace/produtoVendaService.ts) filtra os resultados. |
| O valor de um pedido | [ModalCarrinho.vue](../frontend/src/views/mercado/ModalCarrinho.vue) | [CartStore.ts](../frontend/src/stores/CartStore.ts) mantém as quantidades. [compraCheckout.ts](../API/src/services/marketplace/compraCheckout.ts) trata a criação do pedido no servidor. |
| Os totais das finanças | [MinhasPlantas.vue](../frontend/src/views/MinhasPlantas.vue) | [GastosResumo.vue](../frontend/src/components/GastosResumo.vue) organiza o painel. Os módulos em [services/gasto](../API/src/services/gasto/) calculam e conferem os resultados. |
| Uma nota fiscal | [AjudaNotaFiscal.vue](../frontend/src/views/AjudaNotaFiscal.vue) | [NotaFiscalBloco.vue](../frontend/src/components/NotaFiscalBloco.vue) exibe as ações do pedido. [compraNotaFiscal.ts](../API/src/services/marketplace/compraNotaFiscal.ts) trata a solicitação e os anexos. |
| A instalação local | [scripts/subir.sh](../scripts/subir.sh) | [compose.yaml](../compose.yaml) define os serviços. [federacao-dev.sh](../scripts/federacao-dev.sh) prepara a segunda feira e a troca de catálogos. |

### Arquivos da raiz

| Arquivos | Função |
|---|---|
| [README.md](../README.md), [ONBOARDING.md](../ONBOARDING.md) e [LICENSE](../LICENSE) | Apresentação e instalação, orientação técnica para quem chega ao projeto e condições de uso do código. |
| [DIARIO_DE_BORDO.md](../DIARIO_DE_BORDO.md) e [docs/DECISION_LOG.md](DECISION_LOG.md) | O diário conta a evolução do projeto em ordem cronológica. O registro de decisões documenta as escolhas técnicas e de produto. |
| [package.json](../package.json), [pnpm-workspace.yaml](../pnpm-workspace.yaml), [pnpm-lock.yaml](../pnpm-lock.yaml) e [.npmrc](../.npmrc) | Definem os comandos comuns, os pacotes do projeto, as versões resolvidas e as regras de instalação. A [seção 3](#3-javascript-nodejs-e-typescript) explica como eles interagem. |
| [compose.yaml](../compose.yaml), [compose.federacao.yaml](../compose.federacao.yaml) e [compose.federacao.tuneis.yaml](../compose.federacao.tuneis.yaml) | Definem a instalação local, acrescentam a segunda feira e configuram os endereços temporários, respectivamente. |
| [compose.prod.yaml](../compose.prod.yaml) e [docker-compose-debug.yaml](../docker-compose-debug.yaml) | O primeiro testa as imagens de produção localmente. O segundo altera o comando do serviço `server` para depuração e publica o inspetor do Node.js em `127.0.0.1:9229`. |
| [.gitignore](../.gitignore) e [.dockerignore](../.dockerignore) | O primeiro indica os arquivos locais que o Git deve ignorar. O segundo exclui arquivos do contexto enviado ao Docker durante a construção das imagens. |

### Dentro de `API/`

O ponto de entrada é [src/index.ts](../API/src/index.ts). Para seguir uma operação, procure o caminho HTTP nesse arquivo, veja quais funções estão associadas à rota e abra o controller correspondente. A [seção 5](#5-a-api-por-dentro) percorre dois exemplos completos.

| Pasta ou arquivo | Conteúdo e responsabilidade |
|---|---|
| [src/controllers](../API/src/controllers/) e [src/middleware](../API/src/middleware/) | Os arquivos `*.controllers.ts` agrupam operações HTTP por assunto. Os middlewares permitem reutilizar verificações de sessão, permissões e formato dos dados em várias rotas. |
| [src/services](../API/src/services/) | Cada subpasta reúne um domínio. Em `marketplace/`, [compraService.ts](../API/src/services/marketplace/compraService.ts) reúne as operações de pedido. Os arquivos `compraPagamento.ts`, `compraEntrega.ts` e `compraCancelamento.ts` detalham as respectivas etapas. |
| [src/utils](../API/src/utils/) e [src/types](../API/src/types/) | Utilitários executam tarefas reaproveitáveis, como cálculos monetários. Arquivos `.d.ts` descrevem interfaces para o compilador. Por exemplo, `sightengine.d.ts` declara os métodos disponíveis na biblioteca de análise de imagens. |
| [banco_de_dados](../API/banco_de_dados/), [prisma](../API/prisma/) e [src/prismaClient.ts](../API/src/prismaClient.ts) | Os arquivos SQL criam e atualizam a estrutura. `schema.prisma` mapeia os modelos e `prismaClient.ts` fornece o cliente usado pelos serviços. Veja a [seção 7](#7-o-banco-de-dados). |
| [data](../API/data/) e [public](../API/public/) | [climaService.ts](../API/src/services/geo/climaService.ts) lê `koppen-geiger.bin.gz` para identificar a classificação climática por coordenadas. O Express serve arquivos públicos como `reset-password.html`. |
| [scripts](../API/scripts/) e [docs](../API/docs/) | Os scripts automatizam tarefas como restaurar uma cópia do banco e importar municípios. A documentação da API inclui exemplos, guias de integração e registros históricos. |
| [tests](../API/tests/) | `services/` testa as regras de negócio. `integration/` exercita fluxos que atravessam várias partes do servidor. `middleware/`, `utils/`, `securityAlerts/` e `threatDetection/` agrupam testes por área. `fixtures/` fornece arquivos de exemplo, `helpers/` reúne funções de apoio e `__mocks__/` simula dependências. |

[API/package.json](../API/package.json) define os comandos usados pelo [Dockerfile](../API/Dockerfile). O Compose local escolhe o estágio `dev` desse arquivo. Há também um `Dockerfile_dev` no diretório. Para identificar qual receita está em uso, consulte os campos `dockerfile` e `target` do serviço `server`.

<details>
<summary>Ver as 17 pastas de serviços da API e um arquivo de referência em cada uma</summary>

Em `API/src/services/`, o nome da pasta indica o assunto. A coluna central aponta para um arquivo que ajuda a começar a leitura daquele módulo.

| Pasta | Arquivo de referência | Responsabilidade da pasta |
|---|---|---|
| [auth](../API/src/services/auth/) | [sessionServiceSecure.ts](../API/src/services/auth/sessionServiceSecure.ts) | Validação de sessões, login, senhas e verificação em duas etapas. |
| [user](../API/src/services/user/) | [userProfileService.ts](../API/src/services/user/userProfileService.ts) | Perfil, endereços, identidade e ciclo de vida da conta. |
| [grupo](../API/src/services/grupo/) | [grupoAuthService.ts](../API/src/services/grupo/grupoAuthService.ts) | Participantes, permissões e dados de cada grupo. |
| [atividade](../API/src/services/atividade/) | [atividadeService.ts](../API/src/services/atividade/atividadeService.ts) | Atividades da produção, autoria, comentários e imagens. |
| [colheita](../API/src/services/colheita/) | [unidadeService.ts](../API/src/services/colheita/unidadeService.ts) | Catálogo de unidades de medida, como kg, maço e dúzia. |
| [producao](../API/src/services/producao/) | [producaoGrupoService.ts](../API/src/services/producao/producaoGrupoService.ts) | Produções de grupo e migração de uma produção individual. |
| [produtoArtesanal](../API/src/services/produtoArtesanal/) | [produtoArtesanalService.ts](../API/src/services/produtoArtesanal/produtoArtesanalService.ts) | Cadastro, nome, descrição e imagens de produtos artesanais. |
| [historico](../API/src/services/historico/) | [cardHistoricoService.ts](../API/src/services/historico/cardHistoricoService.ts) | Histórico dos cartões de produção e de finanças. |
| [gasto](../API/src/services/gasto/) | [conferenciaFinancasService.ts](../API/src/services/gasto/conferenciaFinancasService.ts) | Lançamentos, resumos de frete e comissão e conferência das finanças. |
| [marketplace](../API/src/services/marketplace/) | [compraService.ts](../API/src/services/marketplace/compraService.ts) | Anúncios, carrinho, pedidos, entregas e pagamentos. A subpasta [pixBanco](../API/src/services/marketplace/pixBanco/) contém o cliente bancário e um simulador. |
| [fiscal](../API/src/services/fiscal/) | [fiscalService.ts](../API/src/services/fiscal/fiscalService.ts) | Perfil fiscal, documentos e acompanhamento das vendas sem nota. |
| [federacao](../API/src/services/federacao/) | [catalogoService.ts](../API/src/services/federacao/catalogoService.ts) | Publicação, consulta e importação de catálogos de outras feiras. |
| [geo](../API/src/services/geo/) | [climaService.ts](../API/src/services/geo/climaService.ts) | Coordenadas, clima, previsão do tempo e risco de plantio. |
| [content](../API/src/services/content/) | [imageService.ts](../API/src/services/content/imageService.ts) | Armazenamento e moderação de imagens e geração de miniaturas. |
| [social](../API/src/services/social/) | [denunciaService.ts](../API/src/services/social/denunciaService.ts) | Denúncias, bloqueios, seguidores e prévias de links. |
| [security](../API/src/services/security/) | [activityLogService.ts](../API/src/services/security/activityLogService.ts) | Registros de atividade, acessos e alertas. A subpasta [threatDetection](../API/src/services/security/threatDetection/) organiza os detectores e as respostas automáticas. |
| [infra](../API/src/services/infra/) | [emailService.ts](../API/src/services/infra/emailService.ts) | E-mails, notificações no celular, armazenamento e tarefas de limpeza. |

As pastas `__mocks__/` de `content/` e `infra/` fornecem implementações de teste para a moderação e o armazenamento de arquivos.

</details>

### Dentro de `frontend/`

O arquivo [index.html](../frontend/index.html) contém o elemento em que [src/main.ts](../frontend/src/main.ts) monta o aplicativo. A partir de [src/router.ts](../frontend/src/router.ts), é possível descobrir qual tela atende a cada endereço.

| Pasta ou arquivo | Conteúdo e responsabilidade |
|---|---|
| [src/views](../frontend/src/views/) e [src/views/mercado](../frontend/src/views/mercado/) | As telas principais combinam componentes. No Mercado, `Comprar*.vue` e `Vender*.vue` organizam as seções, `Modal*.vue` e `Modais*.vue` contêm os diálogos, `useMercado*.ts` reúne a lógica por assunto e `tipos.ts` descreve os dados em TypeScript. |
| [src/components](../frontend/src/components/) | Contém elementos reutilizáveis como `ProdutoCard.vue`. Em `financas/`, os componentes `FinancasTotais.vue`, `FinancasComissao.vue` e `FinancasFrete.vue` apresentam partes do resumo. [AdminTermos/DocSection.vue](../frontend/src/components/AdminTermos/DocSection.vue) permite publicar uma nova versão de um documento legal. |
| [src/stores](../frontend/src/stores/), [src/utils](../frontend/src/utils/) e [src/environment](../frontend/src/environment/) | As stores compartilham dados entre telas. `utils/api.ts` prepara as chamadas HTTP e `environment/environment.ts` resolve a URL do servidor e o modo de autenticação. |
| [src/assets](../frontend/src/assets/) e [public](../frontend/public/) | `assets/fonts/` contém as fontes e suas licenças. Em `public/`, `manifest.webmanifest` descreve o aplicativo instalável, `icons/` fornece os ícones e `sw.js` recebe, entre outras tarefas, o compartilhamento de comprovantes. |
| [src/legal](../frontend/src/legal/) e [src/docs](../frontend/src/docs/) | `legal/index.ts` importa os documentos `.txt` como texto. `src/docs/` contém explicações e um guia para os alertas de segurança. |
| `__tests__/` | Dentro de `components/`, `views/`, `stores/` e `utils/`, essas pastas agrupam os testes Vitest próximos ao código que verificam. |

Os arquivos `vite.config.ts` e `vitest.config.ts` configuram, respectivamente, a transformação do aplicativo e os testes. [eslint.config.js](../frontend/eslint.config.js) define as regras de análise do código, enquanto [.prettierrc](../frontend/.prettierrc) define a formatação. A pasta `.vscode/` recomenda extensões para o editor.

### Documentação, automação e servidor

| Local | O que você encontra |
|---|---|
| [docs](./) | O [guia do repositório](README.md), os [roteiros de teste](JORNADAS_A_PERCORRER.md), guias de integração e [estudos por operação](estudos/dominar_o_sistema/00_GUIA_GERAL.md). As imagens de `telas/` ilustram o README da raiz. As de `acessos/` acompanham as permissões dos grupos. |
| [scripts](../scripts/) | Comandos que atuam no projeto inteiro, como `subir.sh`, `federacao-dev.sh` e `carregar-zarc.sh`. A [referência de scripts](#9-os-scripts) também cobre os utilitários específicos da API. |
| [.github/workflows/ci-cd.yml](../.github/workflows/ci-cd.yml) | Define as verificações automáticas do GitHub Actions para o servidor, a interface e as dependências. |
| [deploy/vps](../deploy/vps/) | O [compose.yaml do servidor](../deploy/vps/compose.yaml) reúne Caddy, frontend, API e PostgreSQL. O [Caddyfile](../deploy/vps/Caddyfile) configura HTTPS e encaminha as requisições de cada domínio ao serviço correspondente. `backup.sh` cria cópias, `testar-restauracao.sh` verifica a recuperação e `capacidade.sh` monitora o uso de recursos. Veja o [guia do servidor](DEPLOY_VPS.md). |

[Voltar ao mapa do guia](#mapa-do-guia)

## 1. As três partes da Feirinha

O repositório reúne duas aplicações, [frontend](../frontend/) e [API](../API/). Elas usam um banco PostgreSQL. No desenvolvimento local, cada parte tem seu próprio contêiner.

```text
Navegador
  ├── GET /perfil       → Vite entrega o aplicativo Vue
  └── PUT /auth/profile/nome
          ↓ HTTP com dados em JSON
      API Express → serviço de perfil → Prisma → PostgreSQL
          ↓ HTTP 200 com o nome salvo
      Vue atualiza o formulário
```

**Frontend.** O servidor de desenvolvimento Vite entrega HTML, JavaScript e CSS. O navegador executa o aplicativo Vue, mantém o estado da tela e envia requisições HTTP à API. HTTP é o protocolo usado para trocar essas mensagens. JSON é o formato de texto usado em muitos dos corpos de requisição e resposta.

**Backend.** O processo Node.js executa o servidor Express. A API é a interface que esse servidor expõe, com métodos, caminhos, parâmetros e respostas definidos para cada operação. O servidor identifica a conta, verifica permissões, aplica regras de negócio e coordena o acesso aos dados.

**Persistência.** O PostgreSQL mantém registros e relações entre eles. O servidor usa o Prisma para ler e gravar esses registros. Fotos e documentos têm um fluxo próprio de armazenamento, descrito na [configuração de arquivos](../README.md#6-configurar-os-recursos-opcionais).

Uma distinção importante ao ler o código é **quem interpreta o caminho**. `/perfil` é uma rota de tela registrada no Vue Router. `PUT /auth/profile/nome` é uma operação registrada no Express. Abrir a tela e salvar o formulário são eventos diferentes.

## 2. Docker, imagens e contêineres

### O que os arquivos do Docker definem?

O Docker constrói **imagens** e cria **contêineres** a partir delas. Uma imagem contém camadas de arquivos e configurações padrão, como o comando de inicialização. Um contêiner é uma instância dessa imagem, com uma camada gravável própria, variáveis de ambiente, rede e pontos de montagem. Vários contêineres podem usar a mesma imagem.

Um **Dockerfile** descreve a construção da imagem. `FROM` escolhe a imagem de base, `COPY` inclui arquivos, `RUN` executa tarefas durante a construção e `CMD` define o comando padrão para iniciar o contêiner.

| Arquivo | O que acontece na construção e na inicialização |
|---|---|
| [API/Dockerfile](../API/Dockerfile) | Parte de Node.js 22 em Alpine Linux. O estágio `dev` instala as dependências da API, gera o Prisma Client e compila o TypeScript. Ao iniciar, gera o cliente novamente e chama `pnpm run dev:watch`. O estágio `production` compila a API, reduz as dependências instaladas e executa `node ./dist/index.js`. |
| [frontend/dockerfile_development/Dockerfile](../frontend/dockerfile_development/Dockerfile) | Instala as dependências do frontend com Node.js 24.3. O comando de inicialização executa o Vite com `--host 0.0.0.0` para aceitar conexões pela rede do contêiner. |
| [frontend/dockerfile_production/Dockerfile](../frontend/dockerfile_production/Dockerfile) | O estágio `builder` recebe configurações de publicação e gera `dist/`. A imagem final copia essa pasta e usa `serve -s dist -l 5173` para servir o aplicativo compilado. |
| [.dockerignore](../.dockerignore) | Filtra o que entra no contexto de construção. Exclui, por exemplo, dependências locais, diretórios de saída e arquivos locais de ambiente. |

O **contexto de construção** é o conjunto de arquivos disponíveis para o Dockerfile. No [compose.yaml](../compose.yaml), `build.context: .` aponta para a raiz do projeto. Assim, mesmo em pastas diferentes, os dois Dockerfiles conseguem copiar o arquivo de dependências compartilhado.

<details>
<summary>Como um contêiner difere de uma máquina virtual?</summary>

Uma máquina virtual executa seu próprio sistema operacional sobre hardware virtualizado. Os contêineres Linux compartilham o núcleo do sistema Linux que os executa. O núcleo mantém separados recursos como os processos, as interfaces de rede e as montagens de cada contêiner. No macOS e no Windows, o Docker Desktop pode usar uma máquina virtual Linux para fornecer esse núcleo.

</details>

### Como ler o `compose.yaml`

O **Docker Compose** define serviços, conecta os contêineres a redes e configura o armazenamento. Um serviço é a definição usada para criar um contêiner. O nome do serviço e o nome do contêiner podem ser diferentes.

| Chave em `services` | `container_name` | Origem da imagem | Porta local → interna |
|---|---|---|---|
| `frontend` | `frontend` | Dockerfile de desenvolvimento do frontend | `127.0.0.1:5173 → 5173` |
| `server` | `api` | `API/Dockerfile`, estágio `dev` | `127.0.0.1:3000 → 3000` |
| `db` | `database` | Imagem pronta `postgres:18` | `127.0.0.1:5432 → 5432` |

Essa diferença aparece nos comandos. `docker compose logs server` procura o serviço pela chave do YAML. `docker logs api` procura o contêiner pelo nome.

O banco executa `pg_isready` como verificação de disponibilidade (*healthcheck*). O serviço `server` tem `depends_on.db.condition: service_healthy` e aguarda o banco aceitar conexões. A criação das tabelas em uma instalação nova é outra etapa, coordenada por [scripts/subir.sh](../scripts/subir.sh).

### Redes e portas

Em `127.0.0.1:3000:3000`, os três campos indicam o endereço de escuta no computador, a porta publicada e a porta dentro do contêiner. O navegador local acessa a API em `http://localhost:3000`. Dentro do contêiner da API, `localhost` aponta para o próprio contêiner. A API usa `database:5432` para alcançar o PostgreSQL.

No Compose base, as redes usam o driver `bridge`. A `network_API` conecta os serviços `frontend` e `server`. A `network_postgres` conecta `server` e `db`. A `network_frontend` inclui apenas `frontend`. O código Vue roda no navegador e usa a URL pública da API, mesmo quando o Vite e o Express compartilham uma rede Docker.

### Onde ficam o código e os dados?

| Tipo de montagem | Exemplo no projeto | Efeito |
|---|---|---|
| Diretório local (*bind mount*) | `./API/src` em `/repo/API/src` | O compilador dentro do contêiner enxerga as alterações feitas no editor. O frontend monta `./frontend` em `/repo/frontend`. |
| Volume anônimo | `/repo/frontend/node_modules` | Mantém as dependências do ambiente Linux separadas das instaladas no computador. |
| Volume nomeado | `db-data` em `/var/lib/postgresql` | Mantém os dados do PostgreSQL ao recriar o contêiner. O nome físico configurado é `feirinha_da_esquina_db-data`. |
| Segredo do Compose | `API/secrets/db-password.txt` | O serviço `db` recebe o arquivo em `/run/secrets/db-password`. O PostgreSQL lê o caminho em `POSTGRES_PASSWORD_FILE` na inicialização do banco. |

### Como entram a segunda feira e os túneis?

O script [federacao-dev.sh](../scripts/federacao-dev.sh) combina o arquivo base com [compose.federacao.yaml](../compose.federacao.yaml). Essa configuração acrescenta `frontend-b`, `server-b` e `db-b`. A segunda feira reutiliza as imagens das aplicações e mantém o banco no volume `db-data-b`.

| Ambiente sem túneis | Endereço das telas | Endereço da API no navegador |
|---|---|---|
| Feirinha Top | `http://localhost:5173` | `http://localhost:3000` |
| Feirinha do Vale | `http://127.0.0.1:5174` | `http://127.0.0.1:3001` |

Com túneis, o script inclui ainda [compose.federacao.tuneis.yaml](../compose.federacao.tuneis.yaml), que ajusta os endereços para os links públicos temporários. Já [compose.prod.yaml](../compose.prod.yaml) permite testar localmente as imagens de produção, com um banco separado.

## 3. JavaScript, Node.js e TypeScript

**JavaScript** é a linguagem executada pelo navegador e pelo **Node.js**, o ambiente que executa o servidor. **TypeScript** acrescenta tipos estáticos ao JavaScript. Esses tipos descrevem os valores que uma função aceita e devolve, e permitem detectar incompatibilidades durante a análise do código.

```ts
function total(preco: number, quantidade: number): number {
  return preco * quantidade
}
```

Em `total(12, 2)`, os argumentos e o resultado são números. A chamada `total("doze", 2)` gera um erro de tipos. As anotações `: number` desaparecem no JavaScript gerado. Por isso a API ainda precisa validar os dados recebidos pela rede em tempo de execução.

### Como o projeto fixa as dependências?

O repositório usa um **workspace pnpm**. Os pacotes `API` e `frontend` declaram dependências separadamente e compartilham a resolução das versões.

| Arquivo | Responsabilidade |
|---|---|
| [package.json da raiz](../package.json) | Fixa a versão do pnpm em `packageManager`, reúne comandos de preparação e define ajustes de versões em `pnpm.overrides`. |
| [pnpm-workspace.yaml](../pnpm-workspace.yaml) | Inclui os diretórios `API` e `frontend` no workspace. |
| [API/package.json](../API/package.json) e [frontend/package.json](../frontend/package.json) | Declaram as bibliotecas, as ferramentas de desenvolvimento e os comandos de cada pacote. |
| [pnpm-lock.yaml](../pnpm-lock.yaml) | Registra as versões resolvidas, inclusive das dependências indiretas. Nas imagens, `pnpm install --frozen-lockfile` exige que o arquivo esteja compatível com os manifestos. |
| [.npmrc](../.npmrc) | Configura a instalação de pacotes. A opção `ignore-scripts` explica por que os Dockerfiles executam explicitamente a preparação de alguns módulos, como `esbuild` e `argon2`. |

### O que acontece quando você salva um arquivo?

**Na API**, [tsconfig.json](../API/tsconfig.json) inclui `src/**/*.ts`, ativa `strict` e configura a saída em `dist/` com módulos CommonJS e alvo ES2020. O comando `dev:watch` executa dois processos em paralelo.

1. `tsc --watch` recompila o TypeScript alterado. Por exemplo, `API/src/index.ts` gera `API/dist/index.js`. Os mapas de código-fonte (*source maps*) relacionam o JavaScript gerado às linhas originais de TypeScript.
2. O [nodemon.json](../API/nodemon.json) observa os arquivos de `src/` e `dist/` e reinicia `node dist/index.js` quando detecta alterações.

**No frontend**, [tsconfig.json](../frontend/tsconfig.json) referencia [tsconfig.app.json](../frontend/tsconfig.app.json) para o código do aplicativo e [tsconfig.node.json](../frontend/tsconfig.node.json) para as ferramentas. O Vite transforma os módulos para o navegador. O comando `build` deste pacote executa `vite build`. A verificação completa de tipos dos componentes Vue é uma tarefa separada.

## 4. Vue, Naive UI e Vite

### Do HTML à tela de mercado

1. [frontend/index.html](../frontend/index.html) declara o elemento `<div id="app">` e carrega `/src/main.ts` como módulo JavaScript.
2. [main.ts](../frontend/src/main.ts) cria a aplicação com `createApp(App)`, importa o CSS global, registra Naive UI, Pinia e Vue Router e monta o componente raiz em `#app`.
3. [App.vue](../frontend/src/App.vue) define a estrutura compartilhada, os provedores de tema, mensagens e diálogos e o elemento `RouterView`. Esse elemento exibe o componente correspondente à rota atual.
4. [router.ts](../frontend/src/router.ts) associa `/mercado` a [Mercado.vue](../frontend/src/views/Mercado.vue). O `import()` dinâmico permite carregar o módulo sob demanda. O guarda de navegação `beforeEach` avalia as condições de acesso antes de concluir a troca de tela.
5. [Mercado.vue](../frontend/src/views/Mercado.vue) chama `useMercado()` no `setup` e exibe a seção escolhida. Na aba de produtos, o componente é [ComprarFeirinha.vue](../frontend/src/views/mercado/ComprarFeirinha.vue).

O **Vue 3** é o framework de interface. Um arquivo `.vue` pode reunir o modelo visual em `<template>`, a lógica em `<script>` e as regras de apresentação em `<style>`. A biblioteca **Naive UI** fornece componentes como `n-input` e `n-button`. Os estilos compartilhados ficam em [style.css](../frontend/src/style.css), que importa [retro.css](../frontend/src/retro.css).

O [vite.config.ts](../frontend/vite.config.ts) registra os plugins do Vue e do Tailwind CSS, além de funções específicas da Feirinha, como aplicar o nome configurado ao HTML e ao manifesto do aplicativo. Em desenvolvimento, o Vite atualiza os módulos alterados no navegador. Na publicação, agrupa e otimiza os arquivos em `frontend/dist/`.

### Onde fica o estado da tela?

**Estado** é o conjunto de valores que determina o que a interface exibe. O Vue rastreia as dependências reativas do componente. Quando uma lista muda, ele atualiza os elementos que usam essa lista.

| Alcance | Mecanismo | Exemplo real |
|---|---|---|
| Um componente | `ref` cria um valor reativo. `computed` deriva um valor de outros. | [PublicProdutos.vue](../frontend/src/components/PublicProdutos.vue) calcula `temMais` comparando a quantidade carregada com o total disponível. |
| Uma tela e suas seções | Um *composable* encapsula lógica reutilizável. `provide` e `inject` compartilham referências entre componentes da mesma árvore. | [useMercado.ts](../frontend/src/views/mercado/useMercado.ts) combina os módulos do Mercado e fornece o contexto. As seções o recebem por `useMercadoCtx()`. |
| Várias telas | Uma *store* do Pinia mantém estado e operações compartilhadas. | [CartStore.ts](../frontend/src/stores/CartStore.ts) define `useCartStore`, com operações para carregar o carrinho e alterar quantidades. [LocalizacaoCompradorStore.ts](../frontend/src/stores/LocalizacaoCompradorStore.ts) mantém a localização usada nas consultas. |

As telas ficam em [views](../frontend/src/views/), as peças reutilizáveis em [components](../frontend/src/components/) e as stores em [stores](../frontend/src/stores/). Os documentos exibidos nas telas legais ficam em [legal](../frontend/src/legal/).

## 5. A API por dentro

Um **endpoint HTTP** combina um método e um caminho. `GET` consulta um recurso, `POST` envia dados para processamento, `PUT` define ou atualiza um recurso, `PATCH` aplica uma alteração parcial e `DELETE` solicita a remoção. Os parâmetros depois de `?` formam a *query string*. O corpo da requisição leva dados como o novo nome de uma conta.

O arquivo [API/src/index.ts](../API/src/index.ts) inicializa o Express, registra os tratamentos globais e associa cada rota a uma sequência de funções. No fluxo usual, os **middlewares** fazem verificações compartilhadas, o **controller** converte a requisição em argumentos para o **service**, e o serviço aplica as regras do domínio e consulta o banco. O controller transforma o resultado em uma resposta HTTP.

### Como a busca por tomate chega ao banco?

A vitrine pública e o Mercado de quem entrou na conta usam rotas distintas. Para seguir a busca digitada no campo “Buscar produtos…”, comece pelo Mercado autenticado.

| Origem | Requisição | Função no servidor |
|---|---|---|
| [Login.vue](../frontend/src/views/Login.vue) exibe [PublicProdutos.vue](../frontend/src/components/PublicProdutos.vue) | `GET /produtos` por `fetch`. A função `buscarLote` envia localização, página, tamanho do lote e, se selecionada, etiqueta. | `searchProdutosPublic`, com limite de consultas do catálogo público e `forUserId: null`. |
| [Mercado.vue](../frontend/src/views/Mercado.vue) exibe [ComprarFeirinha.vue](../frontend/src/views/mercado/ComprarFeirinha.vue) | `GET /auth/produtos` por `api.get`. Inclui também busca textual, faixa de preços e ordenação quando preenchidas. | `searchProdutos`, com identificação da conta para personalizar o resultado. |

As duas rotas aceitam o parâmetro `q` no servidor. A diferença está nos parâmetros que cada tela efetivamente envia.

**1. Entrada e temporização.** Em [ComprarFeirinha.vue](../frontend/src/views/mercado/ComprarFeirinha.vue), `v-model:value="busca"` vincula o campo ao estado. A cada alteração, `onBuscaInput` em [useMercadoVitrine.ts](../frontend/src/views/mercado/useMercadoVitrine.ts) cancela o temporizador anterior e agenda `aplicarFiltros` para 300 ms depois. Essa técnica se chama *debounce* e reduz as consultas enquanto a pessoa digita.

**2. Montagem da URL.** Em [useMercadoBase.ts](../frontend/src/views/mercado/useMercadoBase.ts), `aplicarFiltros` volta ao primeiro lote. `loadProdutos` só consulta a API quando há uma localização definida. `paramsDoLote` usa `URLSearchParams` para montar a consulta. A store de localização acrescenta `loc_ibge`, `loc_cidade` e `loc_uf` conforme os dados disponíveis.

Uma requisição com cidade e estado pode ter a seguinte forma.

```http
GET /auth/produtos?q=tomate&page=1&page_size=24&loc_cidade=Santos&loc_uf=SP HTTP/1.1
```

**3. Recepção.** [utils/api.ts](../frontend/src/utils/api.ts) combina o caminho com o endereço da API e chama `fetch` com os dados de sessão. O Express direciona a solicitação para `searchProdutos` em [marketplace.controllers.ts](../API/src/controllers/marketplace.controllers.ts). O controller lê `req.query`, converte parâmetros numéricos, traduz `page_size` para `pageSize` e chama `ProdutoVendaService.search`.

**4. Consulta e regras.** Em [produtoVendaService.ts](../API/src/services/marketplace/produtoVendaService.ts), `search` separa o trabalho entre PostgreSQL e código TypeScript.

- **No banco**, `prisma.produtoVenda.findMany` recebe um filtro `where` que considera anúncios ativos, disponibilidade, aprovação de anúncios de grupo e restrições de vendedor. Para termos com pelo menos dois caracteres, busca em títulos ou descrições sem diferenciar maiúsculas de minúsculas.
- **No servidor**, o serviço confere horários de venda, calcula o estoque por variante e verifica o texto contra o título e a descrição atuais. Pode combinar anúncios federados, aplicar a ordenação e verificar quais ofertas atendem à cidade escolhida.
- **Na paginação**, o serviço calcula as etiquetas, aplica o filtro de etiqueta e separa a página com `slice`. O tamanho padrão é 24, com máximo de 60 por página. A consulta inicial limita os candidatos locais a 500, priorizando destaques e registros mais recentes. Esse limite vem antes dos filtros em memória e é diferente do tamanho de cada página.

**5. Resposta e atualização.** O controller usa `res.json`. A resposta inclui `items`, `total`, `page`, `pageSize`, `ocultos_fora_da_area`, `etiquetas` e `etiqueta_chave`. A tela compara o identificador da requisição com `pedidoProdutos` para descartar respostas antigas. [feedPorLotes.ts](../frontend/src/utils/feedPorLotes.ts) reúne os lotes sem repetir anúncios. Cada item é exibido por [ProdutoCard.vue](../frontend/src/components/ProdutoCard.vue).

### Como o nome do perfil é salvo?

Este fluxo mostra uma gravação e permite localizar o arquivo responsável por cada etapa.

1. Em [AtualizarPerfil.vue](../frontend/src/views/AtualizarPerfil.vue), `handleSaveNome` remove espaços nas pontas com `trim()` e envia o nome por `api.put`.
2. Em [api.ts](../frontend/src/utils/api.ts), `api.put` serializa o objeto com `JSON.stringify`. O corpo enviado pode ser `{"nome":"Maria de Souza"}`.
3. Em [index.ts](../API/src/index.ts), o Express registra a operação com a sequência abaixo.

```ts
taskRouter.put('/auth/profile/nome', ...A, validateBody(updateNomeBody), updateNome)
```

4. `...A` expande a lista `[authenticateSession, monitorThreats]`. `validateBody(updateNomeBody)` verifica o corpo. Se a validação falhar, a resposta HTTP 400 encerra o fluxo antes da gravação.
5. Em [userProfile.controllers.ts](../API/src/controllers/userProfile.controllers.ts), `updateNome` obtém o identificador da conta autenticada em `req.user.id` e o novo nome em `req.body.nome`.
6. Em [userProfileService.ts](../API/src/services/user/userProfileService.ts), `UserProfileService.updateNome` confere o tamanho e chama `prisma.usuarioNome.create`. Cada alteração insere uma linha no histórico.
7. O controller responde com HTTP 200 e `{"message":"Nome atualizado com sucesso","nome":"Maria de Souza"}`. A tela lê `data.nome` e atualiza tanto `originalNome` quanto `nomeInput`. Se `res.ok` for falso, exibe a mensagem de erro.

## 6. Segurança e permissões

### O que acontece antes do controller?

A ordem de registro em [API/src/index.ts](../API/src/index.ts) determina quais funções do Express recebem uma requisição. Um **middleware** pode alterar os dados, encerrar a requisição com uma resposta ou chamar `next()` para continuar. No fluxo de edição de nome, estas são as etapas relevantes.

| Etapa | Arquivo e comportamento |
|---|---|
| Leitura da mensagem | Em [index.ts](../API/src/index.ts), `express.json` interpreta corpos JSON e `cookieParser` lê os cookies. O servidor também configura CORS, que controla quais origens o navegador pode autorizar a ler respostas da API. |
| Limites e tratamento de campos | [validation.ts](../API/src/middleware/validation.ts) define `globalRateLimiter` e `sanitizeBody`. Este último percorre os campos de texto do primeiro nível de `req.body` e escolhe o tratamento conforme a chave, como `email` ou `preco`. |
| Autenticação | [sessionAuth.ts](../API/src/middleware/sessionAuth.ts) identifica o token no cabeçalho Bearer ou no cookie `session`. `SecureSessionService.validateSession` verifica a sessão. Uma requisição sem token para essa rota recebe HTTP 401. |
| Validação do formulário | [validationPerfil.ts](../API/src/middleware/validationPerfil.ts) declara `updateNomeBody` com Joi. O campo `nome` deve ser um texto obrigatório de 2 a 255 caracteres após `trim()`. |
| Entrega ao controller | Em [validation.ts](../API/src/middleware/validation.ts), `validateBody` usa `abortEarly: false` para reunir erros, `stripUnknown: true` para remover campos desconhecidos e `convert: true` para permitir conversões do esquema. Em caso de sucesso, substitui `req.body` pelo resultado validado. |

**Autenticação** identifica a conta. **Autorização** determina as operações que essa conta pode executar sobre determinado recurso. Na edição do próprio nome, o controller usa o ID da sessão. Para ações administrativas ou em nome de um grupo, veja [adminAuth.ts](../API/src/middleware/adminAuth.ts) e [grupoContexto.ts](../API/src/middleware/grupoContexto.ts). Os middlewares associados à rota e as verificações do serviço definem as permissões efetivas.

### Como o sistema relaciona uma requisição às gravações?

1. Em [activityLogger.ts](../API/src/middleware/activityLogger.ts), `initRequestContext` inicia uma lista de tabelas afetadas. [requestContext.ts](../API/src/requestContext.ts) usa `AsyncLocalStorage` do Node.js para manter essa lista associada à execução assíncrona da requisição.
2. [prismaClient.ts](../API/src/prismaClient.ts) cria o cliente de banco e aplica uma extensão com `$extends`. Após as operações de escrita monitoradas, ela registra tabela, operação e identificador da linha quando disponível. Alguns modelos de auditoria são excluídos para evitar registros recursivos.
3. Ao finalizar uma resposta autenticada, `activityLogger` encaminha os dados da operação ao serviço de registro de atividade. Esse registro complementa o histórico de nomes, que pertence ao próprio domínio do perfil.

<details>
<summary>Outros conceitos e arquivos de segurança</summary>

- **Validação e sanitização.** Validar significa verificar as condições de aceitação de um dado. Sanitizar significa transformar o conteúdo conforme seu uso. Na apresentação de texto, o risco de o navegador interpretar conteúdo como código é conhecido como XSS.
- **Consultas parametrizadas.** O Prisma recebe os valores separadamente da estrutura da consulta. Essa separação é importante para evitar que um texto digitado seja interpretado como uma instrução SQL.
- **Senha e sessão.** A verificação da senha usa um valor derivado chamado *hash*. A sessão identifica as requisições seguintes. O [guia de proteção das senhas](./SEGURANCA_HASH_SALT_PEPPER.md) explica o armazenamento em mais detalhes.
- **Monitoramento.** [securityCheck.ts](../API/src/middleware/securityCheck.ts) trata bloqueios. [threatDetection.ts](../API/src/middleware/threatDetection.ts) e [ipSpoofingDetection.ts](../API/src/middleware/ipSpoofingDetection.ts) analisam sinais de atividade suspeita. [errorHandler.ts](../API/src/middleware/errorHandler.ts) define o tratamento de erros dos serviços.

Veja também o [guia de raciocínio sobre segurança](./GUIA_RACIOCINIO_SEGURANCA.md).

</details>

## 7. O banco de dados

### O que cada arquivo descreve?

O **esquema** de um banco descreve tabelas, colunas, tipos, índices e restrições. A Feirinha mantém representações dessa estrutura para finalidades diferentes.

| Arquivo | Papel no projeto |
|---|---|
| [criacao_das_tabelas.sql](../API/banco_de_dados/criacao_das_tabelas.sql) | Define a estrutura completa para bancos novos. Contém comandos SQL de criação de tabelas, chaves, índices e dados de referência. |
| [migracao_*.sql](../API/banco_de_dados/) | Cada arquivo descreve uma alteração a aplicar a um banco já existente. O nome identifica a data e o assunto. |
| [schema.prisma](../API/prisma/schema.prisma) | Mapeia tabelas e relações para modelos usados pelo cliente TypeScript. `prisma generate` lê esse arquivo para gerar o Prisma Client. A estrutura física do banco é criada pelos arquivos SQL. |
| [prismaClient.ts](../API/src/prismaClient.ts) | Configura a conexão a partir de `DATABASE_URL`, aplica a extensão de auditoria e exporta o objeto `prisma` usado pelos serviços. |
| [tabelas_para_diagramas.sql](../API/banco_de_dados/tabelas_para_diagramas.sql) | Apesar da extensão, o conteúdo é DBML, uma linguagem de descrição de tabelas para o [diagrama da Feirinha](https://dbdiagram.io/d/feirinha-top-68e72146d2b621e422f6c8d4). O [gerador em Python](../API/scripts/gerar-tabelas-para-diagramas.py) lê a estrutura do banco para produzir esse arquivo. |

### Como o PostgreSQL guarda o histórico de nomes?

No [schema.prisma](../API/prisma/schema.prisma), `model UsuarioNome` corresponde à tabela SQL `usuario_nome` por meio de `@@map("usuario_nome")`. No cliente gerado, o serviço usa `prisma.usuarioNome`. São três formas de referenciar os mesmos registros.

| Coluna | Tipo no PostgreSQL | Função |
|---|---|---|
| `id` | `UUID` | Chave primária que identifica uma versão do nome. |
| `usuario_id` | `UUID` | Chave estrangeira que aponta para `usuario.id`. Vários nomes podem pertencer à mesma conta. |
| `nome` | `VARCHAR(255)` | Texto obrigatório com limite de 255 caracteres. |
| `timestamp` | `TIMESTAMP(3)` | Data e hora do registro, preenchidas por padrão com `CURRENT_TIMESTAMP`. |

A **chave primária** identifica uma linha. A **chave estrangeira** exige uma referência válida a outra tabela. A relação entre conta e nomes é de um para muitos. Quando Maria altera o nome, o serviço insere outro `id` com o mesmo `usuario_id`.

Para ler o perfil, `UserProfileService.getFullProfile` seleciona o registro mais recente da relação `usuario_nomes`. Abaixo está a parte da consulta do [serviço de perfil](../API/src/services/user/userProfileService.ts) que seleciona o nome, isolada em um objeto para facilitar a leitura.

```ts
const selecaoDoNome = {
  usuario_nomes: {
    orderBy: { timestamp: 'desc' },
    take: 1,
    select: { nome: true },
  },
} as const
```

Em SQL, a leitura isolada do nome de uma conta pode ser expressa assim. O parâmetro `$1` recebe o UUID da conta.

```sql
SELECT nome
FROM usuario_nome
WHERE usuario_id = $1
ORDER BY timestamp DESC
LIMIT 1
```

O índice composto `usuario_nome_user_ts_idx` organiza as entradas por `usuario_id` e, dentro de cada conta, por `timestamp DESC`. O PostgreSQL pode usar essa ordem para encontrar o nome mais recente sem ordenar todo o histórico. Essa consulta ilustra a operação de leitura. O Prisma pode gerar instruções diferentes ao carregar o perfil completo.

Na busca de produtos, há uma relação semelhante. `ProdutoVenda` corresponde a `produto_venda`. As relações `titulos` e `descricoes` apontam para `produto_titulo` e `produto_descricao`, ligadas ao anúncio por `produto_id`. É por isso que o filtro de busca percorre relações e o serviço ainda confere os valores atuais do anúncio.

### Como manter os arquivos sincronizados?

Ao mudar uma coluna, atualize o SQL de criação para novas instalações e escreva uma migração para os bancos em uso. Se a alteração afetar o modelo da aplicação, ajuste `schema.prisma` e gere o cliente novamente. O script [check-schema-sql.sh](../API/scripts/check-schema-sql.sh) cria um banco temporário com o SQL de criação e compara a estrutura com a do banco em uso. A correspondência com o modelo Prisma precisa de uma conferência própria.

## 8. Os arquivos `.env`

Uma variável de ambiente é um par de nome e valor fornecido ao processo. Um arquivo `.env` armazena esses pares em texto. No ambiente local, o campo `env_file` do Compose indica o arquivo a carregar em cada serviço.

```dotenv
# Endereço da API visto pelo navegador no teste local
VITE_API_URL=http://localhost:3000
```

### De onde vem cada valor?

| Origem | Quem usa | Como o valor chega ao programa |
|---|---|---|
| [API/exemplo.env.docker](../API/exemplo.env.docker) | Serviço `server` | O script copia o modelo para `API/.env.docker` se o arquivo estiver ausente. A API lê as variáveis em `process.env`, incluindo `DATABASE_URL`. |
| [frontend/exemplo.env.docker](../frontend/exemplo.env.docker) | Serviço `frontend` | A cópia local é `frontend/.env.docker`. O Vite disponibiliza as configurações públicas em `import.meta.env`. |
| `API/secrets/db-password.txt` | Serviço `db` e instalação local | O Compose monta o segredo no banco. Em [subir.sh](../scripts/subir.sh), o script codifica a senha para uso na URL e substitui o marcador inicial em `DATABASE_URL`. |
| `environment` dos arquivos Compose | Serviço indicado no YAML | Uma variável definida explicitamente em `environment` tem prioridade sobre a mesma chave em `env_file`. Isso permite configurar endereços diferentes para cada feira. |

**Exemplo de precedência.** No teste com duas feiras, [compose.federacao.yaml](../compose.federacao.yaml) define `VITE_API_URL` para cada frontend. Com túneis, [compose.federacao.tuneis.yaml](../compose.federacao.tuneis.yaml) sobrepõe esses endereços. Alterar apenas o endereço no arquivo local pode não mudar o valor recebido pelo frontend.

### Como a interface escolhe a API e envia a sessão?

[environment.ts](../frontend/src/environment/environment.ts) resolve a URL base pela variável `VITE_API_URL`. Se ela estiver ausente, procura o nome legado `ENDERECO_DE_REDE_DA_API` quando disponível e depois usa a origem da página no navegador. A origem inclui protocolo, domínio e porta. No desenvolvimento, usar a origem da página enviaria a requisição à porta 5173, enquanto o Express atende na 3000.

O mesmo arquivo define `AUTENTICA_POR_COOKIE`. A configuração padrão usa cookie no build de produção e o cabeçalho `Authorization: Bearer …` em desenvolvimento. `VITE_COOKIE_AUTH` permite ajustar essa escolha. [api.ts](../frontend/src/utils/api.ts) aplica o modo selecionado ao montar a requisição, incluindo `credentials: 'include'` no modo de cookie.

**Quando a mudança entra em vigor?** No desenvolvimento, repita o comando de inicialização para que o Compose recrie os serviços cuja configuração mudou. Na imagem de produção do frontend, os valores usados pelo Vite ficam incorporados aos arquivos gerados. Para mudá-los, é preciso gerar e publicar um novo build.

Os valores `VITE_` ficam visíveis no navegador. Mantenha os segredos nos arquivos privados do servidor. O [`.gitignore`](../.gitignore) controla quais arquivos locais o Git ignora e o [`.dockerignore`](../.dockerignore) filtra o contexto de construção das imagens. Consulte o [passo a passo das integrações](../README.md#6-configurar-os-recursos-opcionais) para preencher cada serviço.

## 9. Os scripts

### Como a instalação é coordenada?

O script [subir.sh](../scripts/subir.sh) confere o Docker, verifica se a senha do banco existe, cria as cópias de configuração que faltam e inicia o serviço `db`. Em seguida, consulta `information_schema.tables` no esquema `public`. Se a contagem for zero, gera os segredos iniciais e aplica `criacao_das_tabelas.sql`. Em um banco que já tem tabelas, essa etapa é pulada. As migrações pendentes precisam ser tratadas separadamente.

Depois, [federacao-dev.sh](../scripts/federacao-dev.sh) constrói as imagens de desenvolvimento se faltarem, combina os arquivos Compose e prepara a comunicação entre os catálogos. A federação permite consultar anúncios de outra feira, mantendo separados os bancos das duas instalações.

### Como os testes estão organizados?

| Arquivo | Execução e escopo |
|---|---|
| [frontend/vitest.config.ts](../frontend/vitest.config.ts) | Configura o Vitest com o plugin Vue, o ambiente de navegador simulado `happy-dom` e a [preparação global](../frontend/src/utils/__tests__/setup.ts). |
| [API/jest.config.js](../API/jest.config.js) | Configura o Jest para executar os testes TypeScript em Node.js. O [globalSetup.js](../API/tests/globalSetup.js) chama [pretest.sh](../API/scripts/pretest.sh), que recria a estrutura do banco de testes. |
| [userProfileService.test.ts](../API/tests/services/userProfileService.test.ts) | Exercita o serviço com o Prisma. Os testes de `updateNome` verificam a remoção dos espaços, os limites de tamanho e a criação de novos registros a cada alteração. |

### Comandos para o ambiente local

Depois de [preparar o projeto](../README.md#como-rodar-na-sua-máquina), abra o terminal na pasta `feirinha_top`.

| Quero… | Comando |
|---|---|
| Ligar as duas feiras no meu computador | `scripts/subir.sh --sem-tuneis` |
| Conferir o que está ligado | `scripts/federacao-dev.sh estado` |
| Atualizar os anúncios compartilhados entre as feiras | `scripts/federacao-dev.sh buscar` |
| Fechar os túneis e desligar a Feirinha do Vale | `scripts/federacao-dev.sh parar` |
| Desligar também a Feirinha Top, depois do passo anterior | `docker compose down` |

Um **túnel** cria um endereço público temporário para abrir a feira em outro aparelho. Como as senhas de exemplo são públicas, leia os [cuidados para testar no celular](../README.md#5-abrir-no-celular-com-um-link-temporário) antes de compartilhar o link.

### Referência dos demais scripts

Os arquivos `.sh` contêm comandos de terminal. As extensões `.ts`, `.js` e `.py` indicam programas escritos em TypeScript, JavaScript e Python, respectivamente.

As listas abaixo são para consulta. Alguns scripts alteram dados ou permissões. Para conhecer o aplicativo, bastam os comandos da tabela acima.

<details>
<summary>Preparar dados de exemplo e fazer testes</summary>

Um *seed* cria dados fictícios para testar o sistema. É assim que a Maria, o Pedro e os produtos de exemplo aparecem em uma instalação nova.

| Arquivo em [API/scripts](../API/scripts/) | Para que serve |
|---|---|
| `seed-marketplace.ts` | Cria contas, anúncios, grupos, pedidos e lançamentos financeiros. |
| `seed-acessos-teste.ts` | Prepara contas com diferentes permissões de grupo. |
| `seed-migracao-grupo.ts` | Simula vendas individuais antes da mudança para um grupo. |
| `seed-security-data.ts` e `seed-historico-alertas.ts` | Criam atividades e alertas de exemplo para o painel de segurança. |
| `seed-fiscal-smoke.ts` e `smoke-fiscal-api.py` | Preparam e executam um teste rápido da parte fiscal. |
| `pretest.sh` | Limpa e recria o banco de testes antes dos testes automáticos. |

</details>

<details>
<summary>Conferir o banco e as cópias de segurança</summary>

| Arquivo em [API/scripts](../API/scripts/) | Para que serve |
|---|---|
| `backup-db.sh` | Faz uma cópia de segurança do banco. |
| `testar-restauracao-backup.sh` | Restaura a cópia em um banco separado e compara os resultados. |
| `check-schema-sql.sh` | Compara a estrutura criada pelo arquivo SQL com a do banco em uso. |
| `rebuild-db-from-schema.sh` | Faz uma cópia, recria a estrutura, repõe os dados e confere as contagens. |
| `gerar-tabelas-para-diagramas.py` | Gera o arquivo do diagrama a partir do banco. |

</details>

<details>
<summary>Criar contas e administrar permissões</summary>

| Arquivo em [API/scripts](../API/scripts/) | Para que serve |
|---|---|
| `create-admin.ts` | Prepara a primeira conta de administração. |
| `criar-conta-teste.ts` | Cria uma conta para testes. |
| `reset-password.ts` | Troca a senha de uma conta. |
| `grant-moderacao.ts` | Dá acesso à moderação de vendedores e denúncias. |
| `grant-seguranca.ts` | Dá acesso ao painel de segurança. |
| `grant-legal.ts` | Permite publicar os Termos de Uso e a Política de Privacidade. |
| `grant-mensalidades.ts` | Permite administrar as mensalidades. |

</details>

<details>
<summary>Carregar cidades e dados de plantio</summary>

O [carregar-zarc.sh](../scripts/carregar-zarc.sh) busca os dados do Zoneamento Agrícola de Risco Climático (ZARC). Eles ajudam a consultar as épocas de plantio por município e cultura.

Em [API/scripts](../API/scripts/), `import-municipios.ts` importa a lista de cidades do IBGE. Os arquivos `import-zarc.ts` e `refresh-zarc.sh` carregam e atualizam os dados de risco.

</details>

<details>
<summary>Conferir as finanças e fazer manutenção</summary>

| Arquivo em [API/scripts](../API/scripts/) | Para que serve |
|---|---|
| `conferir-financas.ts` | Procura diferenças entre vendas, repasses e registros financeiros. |
| `conferir-chaves.sh` e `conferir-chaves.js` | Verificam se os serviços externos aceitam as chaves configuradas. |
| `gerar-miniaturas.ts` | Cria versões menores das fotos que já estão no sistema. |
| `migrar-objetos-privados.ts` | Move documentos e comprovantes para um espaço privado. |
| `migrate-images-to-spaces.js` | Transfere fotos do disco para o armazenamento na nuvem. |
| `unificar-aparelhos.js` | Reúne registros duplicados de um aparelho. |

Na pasta [scripts](../scripts/), `security/audit-deps.sh` verifica se os pacotes têm falhas conhecidas. O `marcar-producao.sh` registra no Git qual versão está no servidor.

</details>

## 10. Pequeno dicionário

| Termo | Em poucas palavras |
|---|---|
| **API** | Conjunto de operações que o servidor oferece ao aplicativo. |
| **Autenticação** | Verificação de quem está usando a conta. |
| **Autorização** | Verificação do que a conta pode fazer. |
| **Backend** | Parte do sistema que trabalha no servidor. |
| **Banco de dados** | Conjunto organizado de informações, como contas e pedidos. |
| **Biblioteca** | Código pronto para reutilizar em um programa. |
| **Compilar** | Transformar código em outro formato, como TypeScript em JavaScript. |
| **Componente** | Peça de uma tela, como o cartão de um produto. |
| **Contêiner** | Instância de uma imagem com processos, rede e armazenamento configurados. |
| **Controller** | Função que recebe uma solicitação e coordena a resposta. |
| **Docker** | Programa que cria e executa contêineres. |
| **Endpoint** | Combinação de método HTTP e caminho que identifica uma operação da API, como `GET /produtos`. |
| **Esquema** | Descrição das tabelas, colunas e relações de um banco. |
| **Federação** | Conexão entre feiras que compartilham anúncios. |
| **Framework** | Estrutura que ajuda a organizar um aplicativo. |
| **Frontend** | Parte do aplicativo que você usa no navegador. |
| **Imagem** | Conjunto de camadas de arquivos e configurações que serve de base para criar contêineres. |
| **Índice** | Estrutura auxiliar que pode acelerar pesquisas e ordenações no banco. |
| **Middleware** | Função que participa do atendimento de uma solicitação, por exemplo, conferindo a sessão. |
| **Migração** | Alteração que atualiza a estrutura de um banco em uso. |
| **Node.js** | Programa que executa JavaScript fora do navegador. |
| **Porta** | Número que, junto ao endereço IP e ao protocolo de transporte, identifica o destino da comunicação. |
| **Prisma** | Ferramenta que permite consultar e gravar dados usando TypeScript. |
| **Sanitizar** | Tratar um dado para remover conteúdo indesejado. |
| **Script** | Arquivo de instruções que automatiza uma tarefa. |
| **Service** | Parte do código que aplica as regras da Feirinha. |
| **SQL** | Linguagem para criar tabelas, consultar e alterar dados. |
| **Tipo** | Categoria de um dado, como número ou texto. |
| **Túnel** | Conexão que permite acessar a feira local por um endereço público temporário. |
| **Validar** | Conferir se um dado segue as regras esperadas. |
| **Variável de ambiente** | Configuração que o programa recebe de fora do código. |
| **Volume** | Armazenamento gerenciado pelo Docker com ciclo de vida independente do contêiner. |
| **Workspace** | Conjunto de pacotes que o pnpm gerencia como parte do mesmo projeto. |

## Explicações originais do README

Os trechos abaixo reproduzem a explicação da autora no [README do commit `b582adb`](https://github.com/licuru/feirinha_top/blob/b582adb77594e7d861d8f468671ce6fcef44bf5e/README.md). A redação e os exemplos são os originais. Os títulos, os espaços e os destinos dos links foram adaptados para este guia. A numeração dos passos remete àquela edição do README.

**Para acompanhar os exemplos hoje**, consulte o [mapa atual do repositório](#mapa-do-repositório) e a [seção técnica sobre Docker](#2-docker-imagens-e-contêineres). A comparação com um pendrive ajuda a visualizar a reutilização de uma imagem. Uma imagem do Docker é formada por camadas de arquivos. Os contêineres que ela origina compartilham o núcleo Linux do ambiente de execução.

<details>
<summary>Por que a autora escolheu estes conceitos</summary>

### Para entender a arquitetura do sistema:
Recomendo ler o arquivo abaixo. Nesse documento, eu listei para o Claude os conceitos e as definições que considero importantes para entender como está construído e como funciona esse sistema. Pedi para o Claude explicar esses conceitos para que um iniciante em TI possa entender. Apesar dele ter sido gerado com IA, eu li ele e achei que está bom. Se você dominar os conceitos que a IA explica nesse arquivo, você vai entender a arquitetura geral do sistema. Vale a pena ir pedindo para uma IA ir tirando suas dúvidas acerca de cada conceito apresentado no arquivo. Lembrando que apesar desse documento ter sido escrito por uma IA, os conceitos que ele explica foram escolhidos por mim, uma humana, que acha que esses conceitos são importantes de serem compreendidos para entender o sistema.

- **Arquitetura explicada para quem está começando (escrito para iniciantes em TI):** [`docs/ARQUITETURA_E_EXPLICACOES.md`](#mapa-do-guia)

</details>

<details>
<summary>O que o sistema faz para quem compra, vende e produz</summary>

### O que o sistema faz

Quer ver antes de ler? [Pule para as telas do sistema](../README.md#telas-do-sistema).

- Ao consumidor, é apresentado um feed de produtos que vendem na sua cidade com opção de delivery, envio por transportadora ou retirada na loja.
- Outra opção é o link da lojinha do vendedor, que apresenta um feed de produtos daquele vendedor ou grupo.
- Os produtos à venda também podem apresentar, caso tenha sido cadastrado no sistema, a história da produção daquele produto via texto, fotos e vídeos.
- Oferece uma aba para organizar a produção e finanças, podendo ranquear produtos baseado no gasto, no ganho ou no lucro, visualizando com gráficos, foto do produto, e as vendas discriminadas.
- O sistema não tem comissão, mas sim mensalidade. Caso um preço tenha sido configurado na moderação do site, é cobrada a devida mensalidade dos produtores/grupos que vendem no site. Também é possível rodar o sistema sem cobrança nenhuma.
- O pagamento é por pix direto a quem vende ou a grupos (associações, coletivos, cooperativas) de produtores, com geração dinâmica e automática do QR code e do código pix da venda. Não existe conta intermediária. É possível integrar uma conta do banco Efí ao sistema e automatizar a confirmação do pagamento das compras, o que exige um serviço do mantenedor do site para fazer essa integração. Caso o grupo ou pessoa vendedora não solicite a integração dessa conta do banco Efí ao sistema, o vendedor recebedor do pix confere manualmente o recebimento do valor e a validade do comprovante enviado pelo cliente.
- Dentro dos grupos, o sistema calcula os repasses devidos aos participantes vendedores. Isso é porque cada grupo configura a sua comissão e, no momento da venda, recebe via código pix 100% do valor cobrado do cliente que comprou pelo site.
- Consulta o risco ZARC (Zoneamento Agrícola de Risco Climático) do ministério da agricultura.
- Para poder vender no site, os usuários ou grupos que pretendem vender precisam preencher um formulário para serem aprovados pela moderação. Nesse formulário se identificam apresentando documentação necessária.

</details>

<details>
<summary>Como o sistema roda, da imagem às redes do Docker, com a árvore original do repositório</summary>

### Como o sistema roda

O sistema roda com Docker, então, para entender o sistema, é necessário entender o que o Docker faz. Esta seção é para quem nunca ouviu falar, ou tem dúvidas a respeito do Docker. Se você já conhece, pode pular para a próxima.

#### O problema que o Docker resolve

Um sistema como este não é um programa só. Ele precisa de um banco de dados instalado, de uma versão certa do Node.js, de dezenas de bibliotecas, cada uma na versão certa, e de várias configurações. Instalar tudo isso à mão no seu computador dá trabalho, demora, e costuma dar errado: o que funciona no computador de uma pessoa não funciona no de outra, porque cada um tem um sistema operacional e versões diferentes das coisas.

O **Docker** é um programa que resolve isso através de **contêineres**. Em vez de você instalar cada peça no seu computador, o sistema já vem "embalado" junto com tudo de que ele precisa, e o Docker roda esse kit já pré configurado e aí é só alegria.

No seu computador você instala só o Docker; o resto fica lá dentro.

#### O que é um contêiner

Talvez você já tenha ouvido falar de **máquina virtual**: um programa que finge ser um computador inteiro dentro do seu computador. Dá para, por exemplo, abrir uma janela com um Linux completo rodando dentro de um Windows. Isso se chama virtualização.

O **contêiner** é, por assim dizer, a evolução dessa ideia. Para quem está começando, pode pensar assim: **cada contêiner é como uma pequena máquina virtual**, um computadorzinho separado, com um sistema operacional (um Linux bem enxuto) e com tudo instalado para rodar uma parte do sistema. O que acontece dentro de um contêiner não bagunça o seu computador, e o que está instalado no seu computador não atrapalha o contêiner.

A diferença para uma máquina virtual de verdade é que o contêiner é muito mais leve. Ele não finge um computador inteiro: aproveita o "motor" do sistema operacional (o kernel) que já está rodando e separa só o que é dele (os arquivos, os programas, a rede). Por isso liga em segundos e ocupa pouco espaço, e dá para ter vários ligados ao mesmo tempo num computador comum.

#### O que é uma imagem

Se o contêiner é o computadorzinho ligado, a **imagem** é o que vem antes dele: É como se fosse um pendrive com arquivo de instalação .iso de Linux ou Windows + alguns programas.  No caso, são 3 imagens:

- **o sistema operacional + a API** *(repare que existe uma pasta chamada `API` neste repositório)*

- **o sistema operacional + o frontend** *(repare que existe uma pasta chamada `frontend` neste repositório)*

- **o sistema operacional + banco de dados.**

A relação entre o **contêiner** e **imagem**:

- a **imagem** é o molde, parado, guardado no disco (seria tipo o pendrive com o sistema operacional + programas dentro)
- o **contêiner** é o computador rodando depois de você instalar o sistema operacional com os programas que vem dentro do pendrive

Da mesma **imagem** dá para replicar vários **contêineres**, como de uma mesma receita de bolo saem vários bolos, ou de um pendrive com Linux (**imagem**), você liga vários computadores rodando aquele mesmo linux do pendrive (**contêiner**).

#### De onde vem a imagem: o Dockerfile e a fase de build

Uma imagem é montada a partir de um arquivo de texto chamado **Dockerfile**. Repare que, dentro da pasta `API` existe um arquivo `Dockerfile` ([abrir o `API/Dockerfile`](../API/Dockerfile)), e que, dentro da pasta `frontend` (na subpasta `dockerfile_development`), existe outro arquivo `Dockerfile` ([abrir o `frontend/dockerfile_development/Dockerfile`](../frontend/dockerfile_development/Dockerfile)). Ele é a receita, escrita passo a passo:

- "baixe e instale um Linux com o Node.js"
- "copie o código do programa para dentro da imagem",
- "instale as bibliotecas"
- "quando ligar, rode este comando"

O `Dockerfile` é literalmente uma série de instruções que vai gerar uma **imagem**. Pra fins didáticos, é como se ele gerasse um arquivo .iso, igual esses arquivos .iso dentro de pendrive para instalar um sistema operacional em uma máquina. É como se o **Dockerfile** gerasse o arquivo .iso (mas não é isso de fato)

O Docker lê esse `Dockerfile` e executa os passos, um por um, até a imagem ficar pronta. Essa etapa se chama **build** (construção). Ela é a parte demorada da primeira vez que você manda o docker subir a aplicação com o comando `docker compose up` (não se preocupe, está explicado o que é esse comando mais abaixo), porque, da primeira vez, ele faz o **build**: roda os comandos do `Dockerfile`, baixando tudo da internet e efetuando as configurações. Das vezes seguintes que você roda o `docker compose up` a imagem já está guardada no computador, no cache, então ele não faz o build, e o Docker só liga o contêiner usando a imagem que já está guardada no seu computador.

Acontece assim:

- **Dockerfile** (a receita) está lá guardada nas pastas `API` e `frontend`: são dois, o [`API/Dockerfile`](../API/Dockerfile) e o [`frontend/dockerfile_development/Dockerfile`](../frontend/dockerfile_development/Dockerfile)
- Você manda o Docker subir a aplicação
- O Docker constrói (**build**) cada **imagem** usando o seu respectivo **Dockerfile**
- O Docker pega cada **imagem** e roda cada uma em um **contêiner**
- O Docker cria redes de comunicação entre os 3 contêineres (API, frontend, e banco de dados)

#### Os 3 contêineres deste sistema

A Feirinha roda em 3 contêineres, cada um com um trabalho:

| Contêiner | O que faz | De onde vem a imagem |
|---|---|---|
| `frontend` | O **app**: as telas que você vê no navegador ou no celular. | É construída aqui, pela receita [`frontend/dockerfile_development/Dockerfile`](../frontend/dockerfile_development/Dockerfile). |
| `api` | O **servidor**: recebe os pedidos do app, aplica as regras (quem pode o quê, quanto custa, quem recebe) e conversa com o banco. | É construída aqui, pela receita [`API/Dockerfile`](../API/Dockerfile). |
| `database` | O **banco de dados** (PostgreSQL): onde ficam guardadas as contas, os anúncios, os pedidos. | Não é construída aqui. O PostgreSQL já publica uma imagem pronta na internet (`postgres:18`), e o Docker só baixa e liga. |

Repare na diferença: os contêineres **API** e **frontend** são códigos deste repositório. Ou seja, existe uma pasta `API` e uma pasta `frontend`, cada uma com seu respectivo `Dockerfile`. Isso quer dizer que a **API** e o **frontend**, cada um tem a sua **imagem**, criada pelo **Dockerfile** que é lido pelo processo de **build** (etapa de construção da **imagem**). `API`, `frontend` e `database` cada uma dessas imagens roda em um contêiner.

O banco de dados também roda em um contêiner, mas a imagem dele vem pronta, ou seja, ela não passa pelo processo de **build**, não é construída, dentro do seu computador. A **imagem** do banco de dados é simplesmente baixada pronta. Ela é feita por outras pessoas e usada no mundo inteiro, então não há o que construir: basta baixar a **imagem oficial**.

#### O que é o `compose.yaml`

Três contêineres precisam ser ligados na ordem certa, com as configurações certas, e precisam conseguir conversar entre si. Fazer isso digitando um comando para cada um seria trabalhoso e é a mesma coisa que pedir pra errar e ter dor de cabeça. Então existem arquivos prontos com as instruções do tipo:

- construa a imagem do contêiner
- suba o contêiner
- ligue os contêineres

Cada instrução dessas é uma burocracia pra fazer manualmente.

O **Docker Compose** resolve isso. Ele é a parte do Docker que cuida de **vários contêineres de uma vez** lendo as instruções de um arquivo só: o **`compose.yaml`**, na raiz do repositório. Esse trabalho de reger vários contêineres juntos se chama **orquestração**, como um maestro que diz a cada músico quando entrar.

No `compose.yaml` está escrito:

- **quais contêineres existem** (`frontend`, `api` e `database`) e de onde sai a imagem de cada um (de um Dockerfile daqui ou de uma imagem pronta da internet);
- **a ordem**: o servidor só liga depois que o banco de dados avisa que está pronto;
- **as redes** que ligam um contêiner ao outro (explicadas logo abaixo);
- **as portas**: por qual "porta" do seu computador você alcança cada contêiner. É por isso que o app abre em `http://localhost:5173` e o servidor responde em `http://localhost:3000`;
- **os arquivos de configuração e a senha** que cada contêiner recebe ao nascer;
- **onde os dados ficam guardados**: num espaço do Docker chamado volume, que continua existindo quando o contêiner é desligado. Por isso desligar o sistema não apaga as contas nem os anúncios.

Com esse arquivo, um comando só (`docker compose up`) , o Docker lê o arquivo `compose.yaml` (que está na pasta raiz desse repositório) e constrói as imagens que faltam, cria as redes e liga os três contêineres.

O script `scripts/subir.sh`, do passo 4 mais abaixo, usa esse mesmo Docker Compose por baixo, mas faz mais do que o `docker compose up` sozinho:

- **antes**, prepara o que falta: confere a senha do banco e os arquivos de configuração e cria as tabelas do banco de dados, se ele estiver vazio;
- **depois**, sobe **duas** feirinhas em vez de uma: a sua e uma de exemplo, já com contas e anúncios. Para isso ele soma ao `compose.yaml` um segundo arquivo, o `compose.federacao.yaml`, que descreve mais três contêineres (`frontend-b`, `api-b` e `database-b`). No total ficam seis contêineres ligados.

O passo 4 explica esse script e o outro que trabalha junto com ele.

#### As redes entre os contêineres

Como cada contêiner é um computadorzinho separado, um não enxerga o outro sozinho. É preciso ligá-los por uma rede, como se ligam computadores de verdade com um cabo. O `compose.yaml` cria essas redes, que só existem dentro do Docker:

- uma rede liga o **app** (`frontend`) ao **servidor** (`API`);
- outra rede liga o **servidor** (`API`) ao **banco de dados** (`database`).

O app e o banco de dados **não** têm uma rede em comum. Isso é de propósito e é requisito de segurança: quem fala com o banco é só o servidor, e é o servidor que confere se cada pedido é permitido antes de ler ou gravar qualquer coisa.

```
  você (navegador ou celular)
          │
          ▼
   ┌────────────┐      ┌────────────┐      ┌────────────┐
   │  frontend  │─────▶│    api     │─────▶│  database  │
   │   o app    │ rede │ o servidor │ rede │  o banco   │
   └────────────┘      └────────────┘      └────────────┘
   └────────────── tudo dentro do Docker, no seu computador ──────────────┘
```

#### Juntando tudo

Quando você roda o sistema, é isto que acontece no seu computador:

1. o Docker lê o `compose.yaml`;
2. constrói a imagem do app e a do servidor, seguindo o Dockerfile de cada um (só na primeira vez, ou quando a receita muda), e baixa a imagem pronta do banco de dados;
3. cria as redes;
4. liga os três contêineres, na ordem certa;
5. o sistema está no ar, e você abre o app no navegador.

Tudo isso roda **dentro da sua máquina**, sem instalar banco de dados, Node.js nem biblioteca nenhuma nela. Essa é a grande mágica do Docker: ele administra os contêineres, e cada contêiner carrega consigo tudo de que precisa. Para tirar o sistema do computador, basta desligar e apagar os contêineres; nada fica espalhado.

Quem quiser se aprofundar encontra estes mesmos conceitos, com mais detalhes, em [`docs/ARQUITETURA_E_EXPLICACOES.md`](#mapa-do-guia).

### Como o repositório é organizado

```
feirinha_top/
├── compose.yaml                # sobe os três contêineres (app, API, banco)
├── compose.federacao.yaml      # soma a segunda feirinha de teste (usado pelo scripts/federacao-dev.sh)
├── API/                        # servidor: Node.js + TypeScript + Express + Prisma
│   ├── Dockerfile              #   a receita da imagem do servidor
│   ├── src/                    #   controllers, services, middleware
│   ├── tests/                  #   testes (Jest) — rodam contra um banco de teste
│   ├── prisma/schema.prisma    #   modelo do banco para o Prisma
│   ├── banco_de_dados/         #   criacao_das_tabelas.sql (canônico), migracao_*.sql, tabelas_para_diagramas.sql
│   ├── scripts/                #   backup, rebuild do banco, conceder acessos, seeds
│   └── exemplo.env.docker      #   modelo do .env.docker da API
├── frontend/                   # app: Vue 3 + TypeScript + Vite + Naive UI (PWA)
│   ├── dockerfile_development/ #   a pasta da receita da imagem do app
│   │   └── Dockerfile          #     a receita em si
│   ├── src/                    #   views, components, stores, legal/ (Termos e Política)
│   └── exemplo.env.docker      #   modelo do .env.docker do app
├── docs/                       # a documentação: explicador, decisões, guias, roteiros de teste
├── scripts/                    # subir.sh (liga o sistema, sempre), federacao-dev.sh (parar, estado, buscar, apagar),
│                               #   marcar-producao.sh (anota no git qual versão está no servidor)
│                               #   e carregar-zarc.sh (preenche as tabelas do risco ZARC)
├── deploy/vps/                 # modelo de compose, Caddyfile e scripts para um servidor próprio
└── privado/                    # NÃO está no git: notas pessoais, segurança aberta, infra própria
```

Os dois Dockerfiles, para abrir e ler: [`API/Dockerfile`](../API/Dockerfile) (o do servidor) e [`frontend/dockerfile_development/Dockerfile`](../frontend/dockerfile_development/Dockerfile) (o do app). O que é um Dockerfile está explicado em [De onde vem a imagem](#de-onde-vem-a-imagem-o-dockerfile-e-a-fase-de-build).

### Diagrama do banco de dados

https://dbdiagram.io/d/feirinha-top-68e72146d2b621e422f6c8d4

Diagrama gerado pelo arquivo `API/banco_de_dados/tabelas_para_diagramas.sql` no site do DBdiagram.

</details>

<details>
<summary>O que é um arquivo de ambiente e por que as credenciais ficam fora do código</summary>

### 3. Preencher os dois arquivos de ambiente

#### Antes de preencher: o que é um arquivo de ambiente (o "env")

A Feirinha Top não faz tudo sozinha. Para mandar e-mail ela usa o Gmail ou o Resend; para guardar as fotos, o Cloudflare R2; para descobrir a cidade pelo GPS, o LocationIQ; para cotar frete, o Melhor Envio. São serviços de outras empresas, oferecidos pela internet, e o sistema pede o trabalho a eles enquanto roda.

Nenhum desses serviços atende um desconhecido. Você cria uma conta no site de cada um, e o site entrega a você uma **credencial**: um texto comprido, cheio de letras e números, que os sites chamam de "chave de API", "token", "secret" ou "senha de app". Ela funciona como uma senha. Quem apresenta a credencial usa o serviço **em nome de quem a gerou**. Quando a Feirinha manda um e-mail, ela mostra ao Gmail a sua credencial, e o Gmail envia como se fosse você.

O **arquivo de ambiente** é onde essas credenciais ficam guardadas. É um arquivo de texto comum, com uma configuração por linha, no formato `NOME=valor`:

```
RESEND_API_KEY=re_AbCdEf123456
SPACES_BUCKET=fotos-da-minha-feirinha
```

O sistema lê esse arquivo ao ligar e passa a usar os valores que encontrou. O nome "env" vem de *environment*, "ambiente" em inglês: são as configurações do ambiente onde o sistema está rodando. Aqui são dois arquivos, um do servidor (`API/.env.docker`) e um do app (`frontend/.env.docker`). Além das credenciais, eles guardam ajustes simples, como o endereço do site.

**Por que as credenciais não vêm prontas dentro do código?**

- **Porque o código é público.** Este repositório está aberto na internet. Uma credencial escrita no código seria uma senha publicada para o mundo: qualquer pessoa poderia mandar e-mail em nome da dona da conta, gastar a cota dela, ou apagar as fotos guardadas.
- **Porque cada credencial pertence a uma conta, e a conta tem uma pessoa responsável.** O limite de uso, a cobrança (quando o serviço é pago) e a responsabilidade pelo que foi feito recaem sobre quem cadastrou. Por isso cada instalação da Feirinha usa as credenciais de quem a instalou. As minhas não servem para você, e as suas não devem ser entregues a ninguém.
- **Porque cada instalação tem os seus valores.** O seu endereço, o seu espaço de fotos e o seu e-mail de remetente são diferentes dos de outra feirinha. Com esses valores fora do código, o mesmo código serve para todas.
- **Porque assim dá para trocar uma credencial sem mexer no código.** Se uma chave vazar, você gera outra no site, troca uma linha do arquivo e liga o sistema de novo.

**Cada credencial abre um serviço só.** Não existe uma chave mestra. A senha de app do Gmail só manda e-mail pela sua conta do Gmail e não abre as suas fotos no Cloudflare; a chave do Cloudflare R2 só mexe nos seus arquivos de lá; a do Melhor Envio só fala com o Melhor Envio. Por isso a lista abaixo é longa: é um cadastro, e uma credencial, para cada serviço. Se uma vazar, o estrago fica naquele serviço, e basta trocar aquela.

**Cuidados com esses arquivos:**

- Os dois `.env.docker` estão na lista do que o git ignora (o `.gitignore`), então não sobem para o GitHub junto com o código. Não tire eles de lá.
- O que vai para o git são os modelos, `exemplo.env.docker`, que têm os nomes das variáveis e as explicações, mas nenhuma credencial de verdade. Foi deles que você fez as cópias no passo 2.
- Não mande esses arquivos, nem foto da tela com eles abertos, para grupos, fóruns ou pedidos de ajuda. Se precisar mostrar um erro, apague antes o que vem depois do `=`.

</details>

<details>
<summary>Como os scripts ligam as duas feiras e o que são os links temporários</summary>

> **Nota para o teste local.** O comando sem opções abre túneis públicos. Para testar só no computador, use `scripts/subir.sh --sem-tuneis`. O comando `scripts/federacao-dev.sh parar` encerra os túneis e a segunda feira. Para desligar a primeira também, siga o [passo 8 do guia atual](../README.md#8-desligar-e-voltar-depois).

### 4. Rodar o script

```bash
scripts/subir.sh
```

Na primeira vez ele baixa e constrói tudo: conte de 10 a 20 minutos. Ele sobe a sua feirinha e uma segunda (a "Feirinha do Vale"), ligadas uma à outra pela federação. Numa instalação nova, as duas já vêm com contas e anúncios de exemplo. No fim imprime o endereço de cada uma.

Para rodar só no próprio computador, sem túnel e sem precisar do cloudflared: `scripts/subir.sh --sem-tuneis`. Os endereços passam a ser `http://localhost:5173` e `http://127.0.0.1:5174`. Mas se você fizer isso, vai ter muita dor de cabeça para conseguir abrir no celular com um link sem entender de redes. Então suba com os túneis e facilite sua vida.

**São dois scripts na pasta `scripts/`, e cada um tem um papel.** Não confunda os dois:

| Script | Papel | Quando você usa |
|---|---|---|
| `scripts/subir.sh` | **Liga o sistema.** Confere o Docker e o cloudflared, confere a senha do banco e os arquivos de ambiente, sobe o banco de dados e, se ele está vazio, cria as tabelas e sorteia os segredos. No fim, ele mesmo chama o `federacao-dev.sh subir`. | Sempre que quiser ligar: na primeira vez e em todas as seguintes. |
| `scripts/federacao-dev.sh` | **Cuida das duas feirinhas.** Tem cinco comandos: `subir` (sobe a sua feirinha e a de exemplo, abre os túneis e apresenta uma à outra), `estado`, `buscar`, `parar` e `apagar`. | Diretamente, só para `parar`, `estado`, `buscar` e `apagar`. O `subir` dele você não precisa chamar: o `subir.sh` já chama. |

Resumindo: **para ligar, `scripts/subir.sh`; para desligar, `scripts/federacao-dev.sh parar`** (passo 8).

Dois detalhes:

- Numa instalação nova, o `scripts/federacao-dev.sh subir` chamado direto não funciona: ele não cria as tabelas da sua feirinha, então para e pede o `scripts/subir.sh`.
- Nenhum dos dois apaga os seus dados ao ligar ou desligar. O único comando que apaga alguma coisa é o `scripts/federacao-dev.sh apagar`, e só o banco da feirinha de exemplo.

### 5. O que são os endereços que o script imprime

São endereços do tipo `https://quatro-palavras-sorteadas.trycloudflare.com`. Cada um é um **túnel**: uma passagem que o Cloudflare abre da internet até o seu computador. Quem abre o endereço, em qualquer aparelho e em qualquer rede, está usando o sistema que roda na sua máquina.

- **Para abrir no celular:** mande o endereço para o seu próprio WhatsApp (uma conversa com o seu número) e toque nele no celular.
- **São temporários:** só funcionam com o computador ligado e o sistema no ar. Depois que os túneis são fechados (ao desligar o sistema ou o computador), o Cloudflare sorteia outros endereços na próxima vez.
- **São públicos:** qualquer pessoa que tiver o endereço abre o site. As duas feirinhas têm contas de exemplo com uma senha fixa, que está escrita neste README: quem tiver o endereço consegue entrar nelas, inclusive como moderadora. Mande os endereços só para quem você quer que veja, e desligue quando terminar.

</details>

[Voltar ao mapa do guia](#mapa-do-guia)

## Para continuar

- [Veja as telas da Feirinha no celular](../README.md#telas-do-sistema).
- [Experimente a Feirinha no seu computador](../README.md#como-rodar-na-sua-máquina).
- [Conheça os recursos para quem compra, vende ou trabalha em grupo](./EXPLICADOR_GERAL_DO_SISTEMA.md).
- [Leia a documentação técnica da arquitetura em inglês](./ARCHITECTURE.md).
