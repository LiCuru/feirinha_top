# Feirinha Top

A Feirinha Top é uma feira online de software livre voltada à agroecologia e à economia solidária. Você pode comprar de quem produz na sua região, montar uma vitrine ou organizar as vendas de um grupo.

**Estamos em fase de testes.** Por enquanto, as vendas na Feirinha Top são por convite e o uso é gratuito. Haverá cobrança no futuro.

## Por onde começar

- [Ver fotos das telas no celular](#telas-do-sistema)
- [Conhecer as opções para comprar, vender e trabalhar em grupo](#o-que-o-sistema-faz)
- [Experimentar no computador com contas prontas](#como-rodar-na-sua-máquina)
- [Configurar fotos, login, frete e outros recursos](#6-configurar-os-recursos-opcionais)
- [Entender o Docker, as imagens e os contêineres](#como-o-sistema-roda)
- [Aprender a ler um arquivo `.env`](#o-que-é-um-arquivo-env)
- [Encontrar os arquivos do projeto](#como-o-repositório-é-organizado)
- [Acompanhar os testes e as próximas etapas](#quando-o-sistema-fica-pronto)
- [Conhecer a licença do código](#licença-e-usos)

## O que o sistema faz

### Para quem compra

Escolha a cidade para ver os produtos disponíveis ou abra o link de uma vitrine. Alguns anúncios contam a história do produto com fotos e vídeos. Na hora de pedir, confira as opções de retirada, entrega local ou envio pelos Correios ou por transportadora.

O Pix vai direto para a pessoa ou o grupo que vendeu. Use o QR Code ou o código Pix Copia e Cola. Se a tela solicitar um comprovante, envie o arquivo. Quem vendeu confere o pagamento na conta.

### Para quem vende

Preencha o cadastro e envie os documentos para a equipe de moderação. Depois da aprovação, você pode publicar produtos, compartilhar sua vitrine e acompanhar os pedidos até a entrega.

Em **Minhas finanças**, registre gastos, vendas e horas de trabalho. Compare os resultados de cada produto e veja o saldo por período. Para planejar o plantio, consulte o risco climático na sua cidade.

### Para quem trabalha em grupo

Associações, coletivos e cooperativas podem vender em uma vitrine comum. O grupo recebe o valor total do pedido e define a própria comissão. Em **Finanças do grupo**, quem tem acesso pode consultar os resultados e acompanhar os repasses a cada participante.

### Para quem quer criar uma feira

Você pode instalar uma cópia do sistema para a sua comunidade e escolher se haverá mensalidade. A plataforma não desconta comissão das vendas.

Duas feiras independentes podem combinar de mostrar os produtos uma da outra. Chamamos essa conexão de **federação**. Cada feira continua com suas próprias contas e pedidos.

## Avisos importantes

O projeto ainda está em desenvolvimento. **Use dados fictícios e evite pagamentos reais nos testes.** Ainda faltam verificações antes de abrir uma feira ao público.

Se precisar de ajuda, [abra uma conversa no GitHub](https://github.com/licuru/feirinha_top/issues). Conte qual sistema usa, o que tentou fazer e em que ponto parou. Oculte senhas, chaves e dados pessoais antes de enviar uma imagem.

## Como rodar na sua máquina

Reserve de 10 a 20 minutos para a primeira inicialização. Os passos **1 a 4** abrem duas feiras de exemplo no navegador. Você pode explorar as telas sem criar contas em outros serviços.

Os scripts já foram testados no Linux. As orientações para macOS e Windows com Ubuntu pelo WSL ainda precisam de confirmação.

### 1. Instalar o Git e o Docker

O [Git](https://git-scm.com/downloads) baixa o código. O [Docker com Docker Compose](https://docs.docker.com/get-started/get-docker/) liga as partes da Feirinha no seu computador. Se já tem os dois, confira as versões no fim deste passo.

É seu primeiro contato com o Docker? [Veja como ele funciona na Feirinha](#como-o-sistema-roda).

<details>
<summary>Linux (Ubuntu ou Debian)</summary>

Abra o terminal e instale o Git.

```bash
sudo apt update
sudo apt install -y git curl
```

Siga o [guia de instalação do Docker](https://docs.docker.com/get-started/get-docker/) para sua distribuição. Inclua o Docker Compose e confira se consegue usar o Docker com sua conta.

</details>

<details>
<summary>macOS</summary>

Com o [Homebrew](https://brew.sh) instalado, abra o Terminal e execute os comandos abaixo. Depois, abra o Docker Desktop e espere ele iniciar.

```bash
brew install git
brew install --cask docker-desktop
```

</details>

<details>
<summary>Windows com Ubuntu pelo WSL</summary>

O WSL permite usar o Linux no Windows. Abra o PowerShell como administrador e instale o WSL e o Docker Desktop.

```powershell
wsl --install
winget install -e --id Docker.DockerDesktop
```

Reinicie o computador. Abra o Docker Desktop e confira se a integração com o Ubuntu está ativa. Abra o Ubuntu, conclua a criação do usuário e instale o Git.

```bash
sudo apt update
sudo apt install -y git curl
```

Use o terminal do **Ubuntu** daqui em diante.

</details>

Confira se os comandos abaixo mostram as versões do Git e do Compose e se o Docker responde.

```bash
git --version
docker compose version
docker info
```

### 2. Baixar o projeto e preparar a senha

Abra o terminal na pasta onde quer guardar o projeto. Execute uma linha por vez.

```bash
git clone https://github.com/licuru/feirinha_top.git feirinha_top
cd feirinha_top
```

Na primeira instalação, crie uma senha aleatória para o banco de dados. Este comando guarda a senha em um arquivo, sem mostrá-la na tela.

```bash
mkdir -p API/secrets
if [ ! -s API/secrets/db-password.txt ]; then
  od -An -tx1 -N32 /dev/urandom | tr -d ' \n' > API/secrets/db-password.txt
fi
```

Guarde esse arquivo. A senha serve para o sistema acessar o banco. Para entrar nas telas, você vai usar uma das contas do passo 4.

### 3. Ligar as duas feiras

Dentro da pasta `feirinha_top`, execute o comando abaixo para testar no próprio computador.

```bash
scripts/subir.sh --sem-tuneis
```

Na primeira vez, o script prepara os arquivos de configuração, preenche o endereço do banco (`DATABASE_URL`), cria as tabelas e gera as chaves internas. Depois, liga as duas feiras e mostra os endereços no terminal.

| Feira | Endereço para abrir no navegador |
|---|---|
| Feirinha Top (A) | [http://localhost:5173](http://localhost:5173) |
| Feirinha do Vale (B) | [http://127.0.0.1:5174](http://127.0.0.1:5174) |

Use os endereços como aparecem na tabela. Assim, você pode entrar nas duas feiras ao mesmo tempo no mesmo navegador.

Os exemplos só entram na feira A se ela ainda estiver sem contas. Se quiser começar com a A vazia, use `FEIRINHA_SEM_EXEMPLOS=1 scripts/subir.sh --sem-tuneis` desde a primeira vez e repita essa opção até criar sua conta.

### 4. Experimentar uma compra

Abra a Feirinha Top e toque em **Entrar**. A senha de todas as contas de exemplo é **`Senha123!`**.

1. Entre como Pedro (`pedro.buyer@example.com`). Procure o **Tomate Orgânico** da Maria na mesma feira e faça um pedido de teste. Pare antes de pagar o Pix.
2. Em uma janela anônima, abra o mesmo endereço e entre como Maria (`maria.seller@example.com`).
3. Abra **Vendas** para ver o pedido. Volte à janela do Pedro e acompanhe o andamento em **Compras**.

<details>
<summary>Ver as oito contas disponíveis nas duas feiras</summary>

| E-mail | O que você pode explorar |
|---|---|
| `maria.seller@example.com` | Venda de hortaliças e moderação da feira |
| `jose.seller@example.com` | Venda de mel, café, ovos e queijo |
| `ana.seller@example.com` | Venda de frutas, raízes, mudas e sementes |
| `pedro.buyer@example.com` | Carrinho e pedidos de quem compra |
| `lia.buyer@example.com` | Compras com outra conta |
| `carlos.entregador@example.com` | Entregas da associação |
| `duda.entregadora@example.com` | Entregas da associação |
| `rafa.entregador@example.com` | Entregas da associação |

</details>

Na vitrine, procure o selo **De outra feirinha**. As duas feiras atualizam os anúncios a cada 30 minutos. Para antecipar a busca, use **Moderação → Feirinhas → Buscar agora** ou `scripts/federacao-dev.sh buscar`.

Sem configurar o armazenamento, os anúncios de exemplo aparecem sem fotos. Para enviar arquivos ou criar uma conta nova, vá ao [passo 6](#6-configurar-os-recursos-opcionais). Se já terminou, veja [como desligar](#8-desligar-e-voltar-depois).

### 5. Abrir no celular com um link temporário

Este passo é opcional. O programa [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) cria um túnel que permite acessar a feira pela internet.

> **O link é público.** Qualquer pessoa com o endereço e a senha de exemplo pode entrar até como moderadora. Use apenas dados de teste, compartilhe o link com cuidado e feche os túneis ao terminar.

<details>
<summary>Instalar o cloudflared</summary>

No Ubuntu ou Debian com processador x86-64, inclusive no WSL, execute estes comandos.

```bash
curl -L -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i cloudflared.deb
```

No macOS com Homebrew, use `brew install cloudflared`. Confira a instalação com `cloudflared --version`.

</details>

Com o programa instalado, rode o script sem a opção `--sem-tuneis`.

```bash
scripts/subir.sh
```

Copie o link que aparece abaixo de **Feirinha Top** e abra no celular. Ele termina em `.trycloudflare.com`. Mantenha o computador ligado e a feira em execução. Ao fechar os túneis, os links deixam de funcionar. Na próxima vez, o programa cria outros.

### 6. Configurar os recursos opcionais

Para explorar a feira com as contas de exemplo, você pode pular este passo. Quando quiser testar um recurso como o envio de fotos, abra a opção correspondente na lista abaixo.

#### O que é um arquivo `.env`?

É um arquivo de texto que guarda as configurações do sistema. O nome vem de *environment*, que significa “ambiente”. Com ele, você pode ajustar a Feirinha ao seu computador sem alterar o código.

Cada configuração, também chamada de **variável de ambiente**, ocupa uma linha. Veja um exemplo do arquivo das telas.

```dotenv
# Onde o navegador encontra o servidor da Feirinha
VITE_API_URL=http://localhost:3000
```

Antes do sinal de igual vem o **nome** da configuração (`VITE_API_URL`). Depois vem o **valor** (`http://localhost:3000`), que neste caso é o endereço do servidor no seu computador. O sistema ignora as linhas que começam com `#`. Elas servem para explicar uma opção ou deixá-la desativada.

#### Qual arquivo devo editar?

Ao ligar a feira pela primeira vez, o script `scripts/subir.sh` cria dois arquivos a partir dos modelos do projeto.

- **`API/.env.docker`** guarda as configurações do servidor, como os dados de acesso ao banco e as senhas dos serviços. [Ver modelo da API](API/exemplo.env.docker)
- **`frontend/.env.docker`** guarda as configurações das telas. As variáveis cujo nome começa com `VITE_` têm valores visíveis no navegador. Nunca coloque senhas ou chaves secretas nesses campos. [Ver modelo das telas](frontend/exemplo.env.docker)

Abra o arquivo `.env.docker` indicado em um editor de texto. Procure a opção desejada e preencha o valor depois do `=`. Se a linha da opção começar com `#`, retire esse sinal para ativá-la.

**Proteja suas chaves.** Guarde uma cópia segura de `API/.env.docker` e de `API/secrets/db-password.txt` fora do computador. As contas dependem do `PASSWORD_PEPPER` original para entrar. Mantenha esses arquivos fora do Git e de capturas de tela.

Depois de salvar, repita o comando que usou para ligar as feiras. Se estiver usando túneis, execute `scripts/subir.sh` com eles abertos para manter os endereços.

#### Qual recurso você quer testar?

<details>
<summary>Criar contas por e-mail ou entrar com o Google</summary>

Para cadastrar novas pessoas, escolha uma das opções abaixo. O e-mail também serve para confirmar o cadastro, recuperar senhas e receber avisos.

- **Gmail.** Ative a [verificação em duas etapas](https://myaccount.google.com/signinoptions/two-step-verification) e crie uma [senha de app](https://myaccount.google.com/apppasswords). No arquivo da API, coloque o e-mail em `SMTP_USER`, a senha de app em `SMTP_PASS` e o remetente em `SMTP_FROM`. O modelo já sugere valores para `SMTP_HOST`, `SMTP_PORT` e `SMTP_SECURE`.
- **Resend.** Se você tem um domínio confirmado, gere uma [chave do Resend](https://resend.com/api-keys) e preencha `RESEND_API_KEY` na API.
- **Google.** Crie um ID de cliente OAuth nas [credenciais do Google Cloud](https://console.cloud.google.com/apis/credentials). Use o mesmo ID em `GOOGLE_CLIENT_ID` na API e `VITE_GOOGLE_CLIENT_ID` nas telas. Veja o [guia de login com Google](docs/LOGIN_COM_GOOGLE.md).

Para ativar o botão **Entrar com Google**, abra o cliente OAuth no painel do Google. Em **Origens JavaScript autorizadas**, adicione o endereço da feira A, sem a barra no fim. Para o teste local, use `http://localhost:5173`. Deixe as URIs de redirecionamento vazias e salve.

Se usar um túnel, copie o endereço da **Feirinha Top** que aparece no terminal. Sempre que o link mudar, substitua a origem antiga no painel. O Google pode levar algum tempo para aceitar o novo endereço.

</details>

<details>
<summary>Enviar fotos, comprovantes e documentos</summary>

No [painel da Cloudflare](https://dash.cloudflare.com/), abra o [guia do R2](https://developers.cloudflare.com/r2/get-started/) e crie dois espaços de armazenamento, chamados de *buckets*.

| O que guardar | Onde configurar na API |
|---|---|
| Fotos de produtos e perfis | Use `SPACES_BUCKET` para o nome do espaço e `SPACES_CDN_URL` para o [endereço público](https://developers.cloudflare.com/r2/buckets/public-buckets/). |
| Documentos, notas fiscais e comprovantes | Use `SPACES_PRIVATE_BUCKET` e mantenha esse espaço **privado**. |

Copie o endereço “S3 API” para `SPACES_ENDPOINT` e mantenha `SPACES_REGION=auto`. Gere um [token de acesso](https://developers.cloudflare.com/r2/api/tokens/) e guarde as duas chaves em `SPACES_ACCESS_KEY` e `SPACES_SECRET_KEY`.

</details>

<details>
<summary>Conferir o Pix pelo banco</summary>

Por padrão, quem vende confere o comprovante e o valor recebido na conta. Para testar a confirmação automática, siga o [guia do Pix pelo banco](docs/COMO_LIGAR_O_PIX_PELO_BANCO.md), que usa o Efí Bank como exemplo.

Na API, use um bloco numerado para cada conta. No primeiro, preencha os campos abaixo.

- Identifique o grupo com `PIX_BANCO_1_GRUPO_ID` ou a pessoa com `PIX_BANCO_1_USUARIO_ID`. Informe a chave Pix em `PIX_BANCO_1_CHAVE`.
- Configure a conexão com `PIX_BANCO_1_URL_API`, `PIX_BANCO_1_URL_TOKEN` e `PIX_BANCO_1_TOKEN_FORMATO`.
- Informe `PIX_BANCO_1_CLIENT_ID` e os caminhos dos arquivos em `PIX_BANCO_1_CLIENT_SECRET_ARQUIVO` e `PIX_BANCO_1_CERTIFICADO_ARQUIVO`.

Para a segunda conta, use o prefixo `PIX_BANCO_2_`.

</details>

<details>
<summary>Cotar frete e gerar etiquetas pelo Melhor Envio</summary>

Para experimentar sem gastar dinheiro, use o [ambiente de testes do Melhor Envio](https://sandbox.melhorenvio.com.br/). O [site principal](https://melhorenvio.com.br/) opera com envios reais.

1. Em **Integrações → Área Dev.**, cadastre um aplicativo. Na API, copie o identificador para `MELHOR_ENVIO_CLIENT_ID` e o segredo para `MELHOR_ENVIO_CLIENT_SECRET`. Em `MELHOR_ENVIO_USER_AGENT`, informe o nome do site e um e-mail de contato. Mantenha `MELHOR_ENVIO_SANDBOX=true` para testes.
2. No terminal, rode `openssl rand -hex 32` e guarde o resultado em `MELHOR_ENVIO_TOKEN_KEY`.
3. Ao endereço da feira A, acrescente `/melhor-envio/retorno`. O resultado será parecido com `https://quatro-palavras-sorteadas.trycloudflare.com/melhor-envio/retorno`.
4. Cole o endereço completo em **URL de redirecionamento** no painel e em `MELHOR_ENVIO_REDIRECT_URI` na API. Os dois precisam ser idênticos.
5. Salve e execute `scripts/subir.sh` de novo com os túneis abertos. Se o link mudar depois, atualize o endereço nos dois lugares.

Cada pessoa que vende pode então conectar a própria conta. Para gerar a etiqueta, anexe a chave de 44 dígitos da nota ao pedido. Consulte o [passo a passo do projeto](docs/COMO_LIGAR_O_MELHOR_ENVIO.md) e a [documentação do Melhor Envio](https://docs.melhorenvio.com.br/).

</details>

<details>
<summary>Encontrar a cidade pelo GPS e calcular distâncias</summary>

- **LocationIQ.** Crie uma [conta](https://locationiq.com/) e copie o [token de acesso](https://my.locationiq.com/dashboard/) para `LOCATIONIQ_API_KEY`. A feira pode identificar a cidade pelo GPS e calcular a distância de entregas cobradas por quilômetro.
- **Google Routes.** Para calcular rotas pelo Google, ative a [Routes API](https://console.cloud.google.com/apis/library/routes.googleapis.com) e crie uma [chave](https://console.cloud.google.com/apis/credentials) para `GOOGLE_MAPS_API_KEY`. Essa opção tem prioridade no cálculo da distância e exige cadastro de pagamento.

</details>

<details>
<summary>Receber avisos no celular</summary>

Com a feira ligada, gere as chaves para enviar notificações mesmo com o aplicativo fechado.

```bash
docker exec -w /repo/API api npx web-push generate-vapid-keys
```

Na API, copie cada chave para o campo correspondente, `VAPID_PUBLIC_KEY` ou `VAPID_PRIVATE_KEY`. Em `VAPID_SUBJECT`, escreva `mailto:` seguido do seu e-mail.

</details>

<details>
<summary>Filtrar imagens, verificar acessos e acompanhar o uso</summary>

- **Imagens.** Para verificar as fotos enviadas, crie uma [conta no Sightengine](https://sightengine.com/) e copie as [credenciais](https://dashboard.sightengine.com/api-credentials) para `SIGHTENGINE_API_USER` e `SIGHTENGINE_API_SECRET`. Sem essas chaves, as fotos entram sem esse filtro.
- **Proteção contra robôs.** Crie um [Turnstile da Cloudflare](https://developers.cloudflare.com/turnstile/get-started/). Coloque a chave secreta em `TURNSTILE_SECRET_KEY` na API e a pública em `VITE_TURNSTILE_SITE_KEY` nas telas.
- **Estatísticas.** Para acompanhar quais telas são abertas, configure `VITE_POSTHOG_KEY` e `VITE_POSTHOG_HOST` com os dados do [PostHog](https://posthog.com/). Deixe a coleta desligada até descrevê-la na Política de Privacidade.

</details>

### 7. Consultar o risco climático para o plantio

O Zoneamento Agrícola de Risco Climático (ZARC) ajuda a escolher a época de plantio de acordo com a cidade, a cultura e o solo. Os dados ocupam milhões de linhas e vêm separados do projeto.

Para preencher essa tela, deixe a feira ligada e execute o comando abaixo. A importação pode demorar. Mantenha o terminal aberto até aparecer o resumo por safra.

```bash
scripts/carregar-zarc.sh
```

O script baixa as safras recentes e as culturas sem safra definida do [Ministério da Agricultura](https://dados.agricultura.gov.br). Ele atualiza a tabela `zarc_recomendacao` e completa a lista de cidades em `municipio` com dados do IBGE. Só a feira A recebe esses dados. Sem GPS, você pode escolher a cidade na tela.

| Para fazer uma consulta ou atualização | Comando |
|---|---|
| Ver as safras publicadas e as que já estão no banco | `scripts/carregar-zarc.sh listar` |
| Atualizar uma safra específica | `scripts/carregar-zarc.sh 2026/2027` |
| Atualizar culturas perenes, hortaliças e culturas sem safra | `scripts/carregar-zarc.sh perene` |

Se a conexão cair, repita o comando da safra. A nova versão substitui os dados anteriores sem duplicar registros.

### 8. Desligar e voltar depois

Na pasta do projeto, execute os dois comandos em ordem. O primeiro fecha os túneis e desliga a feira B. O segundo desliga a feira A. Os dados das duas ficam guardados.

```bash
scripts/federacao-dev.sh parar
docker compose down
```

Para voltar, abra o Docker. No macOS, você pode usar `open -a Docker`. No Windows, abra também o Ubuntu. Entre na pasta do projeto e ligue as feiras novamente.

```bash
cd ~/feirinha_top
scripts/subir.sh --sem-tuneis
```

Se você baixou o código em outra pasta, ajuste o caminho depois de `cd`. Use `pwd` para ver onde está e `ls` para listar os arquivos. Para conferir quais feiras estão ligadas, use `scripts/federacao-dev.sh estado`.

**Cuidado com o comando `scripts/federacao-dev.sh apagar`.** Ele desliga a feira B e apaga o banco de dados dela. Para encerrar o teste e guardar os dados, use os dois comandos do início deste passo.

## Como o sistema roda

### O que é o Docker?

O **Docker** é um programa que permite rodar a Feirinha no seu computador sem precisar instalar cada parte separadamente. Ele cuida, por exemplo, de baixar e iniciar o banco de dados.

### Qual é a diferença entre imagem e contêiner?

Uma **imagem** é um pacote pronto com um programa e os arquivos de que ele precisa para funcionar. O Docker usa esse pacote para criar um **contêiner**, um espaço separado onde o programa roda.

As duas feiras de teste usam a mesma imagem do banco de dados, chamada `postgres:18`. O Docker cria um contêiner para cada feira. Assim, a Feirinha Top e a Feirinha do Vale usam a mesma versão do banco e cada uma guarda seus próprios pedidos.

Os dados ficam em um **volume**, um espaço de armazenamento separado do contêiner. É por isso que seus pedidos continuam lá quando você [desliga a feira e volta depois](#8-desligar-e-voltar-depois).

### De onde vêm as imagens?

O Docker pode baixar uma imagem pronta, como a do banco, ou montar uma imagem seguindo as instruções de um arquivo chamado **Dockerfile**. Essa montagem se chama *build* e ajuda a explicar por que a primeira inicialização demora mais.

A Feirinha tem um [Dockerfile para o aplicativo](frontend/dockerfile_development/Dockerfile) e outro [para o servidor](API/Dockerfile). O script do [passo 3](#3-ligar-as-duas-feiras) cuida dessa montagem para você.

### Como as partes trabalham juntas?

Quando você abre uma vitrine, três contêineres entram em ação.

| Parte | O que faz ao abrir a vitrine | Como aparece no Docker |
|---|---|---|
| Aplicativo | Mostra os produtos no navegador. | `frontend` |
| Servidor (API) | Recebe o pedido da tela, busca os anúncios disponíveis e devolve a lista. | `api` |
| Banco de dados (PostgreSQL) | Guarda as informações dos produtos, das contas e dos pedidos. | `database` |

No teste local, o navegador abre a feira A em `http://localhost:5173` e conversa com a API em `http://localhost:3000`. A API acessa o banco por uma rede separada das telas.

O **Docker Compose** lê o [compose.yaml](compose.yaml) para ligar as três partes, conectar as redes e organizar o armazenamento. O [compose.federacao.yaml](compose.federacao.yaml) acrescenta mais três contêineres para a Feirinha do Vale.

## Como o repositório é organizado

| Onde procurar | O que você encontra |
|---|---|
| [frontend/src](frontend/src/) | Telas, componentes, dados compartilhados e textos legais. O aplicativo usa Vue 3, TypeScript, Vite e Naive UI. |
| [API/src](API/src/) | Regras de negócio e comunicação com o banco. O servidor usa Node.js, TypeScript, Express e Prisma. |
| [API/tests](API/tests/) | Testes da API com Jest e um banco de teste. |
| [API/banco_de_dados](API/banco_de_dados/) | Arquivos SQL para criar e atualizar as tabelas. O [modelo do Prisma](API/prisma/schema.prisma) descreve como o código acessa esses dados. |
| [API/scripts](API/scripts/) | Ferramentas para criar dados de exemplo, conceder acessos e fazer cópias de segurança. |
| [scripts](scripts/) | Comandos para ligar as feiras, atualizar o ZARC e registrar a versão instalada no servidor. |
| [docs](docs/) | Guias, decisões do projeto e roteiros de teste. |
| [deploy/vps](deploy/vps/) | Modelos de configuração e scripts para um servidor próprio. |

### Diagrama do banco de dados

O [diagrama das tabelas](https://dbdiagram.io/d/feirinha-top-68e72146d2b621e422f6c8d4) mostra como os dados se relacionam. Para gerar outra cópia, use o [arquivo SQL do diagrama](API/banco_de_dados/tabelas_para_diagramas.sql).

### Para entender a arquitetura do sistema

O [guia de arquitetura para iniciantes](docs/ARQUITETURA_E_EXPLICACOES.md) explica como as partes se comunicam. Se estiver começando a programar, acompanhe uma ação que conhece, como abrir a vitrine, e veja o que acontece em cada etapa.

## Quando o sistema fica pronto

A previsão de abertura ao público é **25 de março de 2028**. O projeto é desenvolvido nas horas vagas. As datas podem mudar conforme o resultado dos testes e o tempo disponível.

Cada jornada é uma tarefa completa, como fazer uma compra e receber o pedido. Em dezembro de 2026, das [43 jornadas previstas](docs/JORNADAS_A_PERCORRER.md), 17 estavam aprovadas, 6 em andamento e 20 por começar.

| Etapa | O que precisa acontecer | Previsão |
|---|---|---|
| Preparar o servidor | Ensaiar a instalação e verificar a segurança com contas fictícias. | Fevereiro de 2027 |
| Convidar a primeira pessoa para vender | Testar a compra e a venda individual do início ao fim. | A partir de 11 de abril, com previsão até agosto de 2027 |
| Convidar o primeiro grupo | Concluir a primeira venda individual e testar as vendas e os repasses do grupo. | Junho a outubro de 2027 |
| Abrir ao público | Concluir as 43 jornadas, revisar o sistema e verificar a segurança novamente. | 25 de março de 2028 |

### Como vão os preparativos

As barras acompanham a [lista de tarefas antes da abertura](docs/ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md). Essa lista inclui os testes, a preparação do servidor e os cuidados com quem vai usar a feira.

<!-- ANDAMENTO:INICIO -->
Atualizado em 20/12/2026.

Até entrar a primeira pessoa de fora: **11 de 75** itens conferidos.

```
███░░░░░░░░░░░░░░░░░
```

| Fase | Andamento | Feitos |
|---|---|---|
| 0. Pedidos e decisões que dependem de fora | `██████████` | 4 de 4 ✔ |
| 1. Jornadas: o grupo do teste vira vendedor | `████░░░░░░` | 6 de 15 |
| 2. Jornadas: vender pelo grupo, devolver, avisar, finanças | `█░░░░░░░░░` | 1 de 13 |
| 3. O servidor no ar, vazio | `░░░░░░░░░░` | 0 de 19 |
| 4. A conferência e o código parado | `░░░░░░░░░░` | 0 de 2 |
| 5. Segurança | `░░░░░░░░░░` | 0 de 8 |
| 6. Papéis em ordem | `░░░░░░░░░░` | 0 de 7 |
| 7. Entra a primeira pessoa de fora | `░░░░░░░░░░` | 0 de 7 |
| 8. Entra o segundo grupo | `░░░░░░░░░░` | 0 de 9 |
| 9. Até a abertura ao público | `░░░░░░░░░░` | 0 de 4 |

Lista inteira, até a abertura ao público: 11 de 88.
<!-- ANDAMENTO:FIM -->

<details>
<summary>O que falta conferir antes dos primeiros convites</summary>

- Testar no celular os caminhos de quem compra e de quem vende. Nessa etapa, o foco é corrigir os problemas encontrados.
- Seguir o [guia do servidor](docs/DEPLOY_VPS.md), verificar o firewall e ensaiar uma venda completa.
- Revisar o código, as dependências, o histórico de chaves e a separação dos dados de cada conta. Fazer uma verificação automática de segurança.
- Fazer cópias de segurança diárias, testar a recuperação dos dados e ativar alertas para quedas do site e falta de espaço.
- Publicar os Termos de Uso e a Política de Privacidade e preparar um plano para incidentes.

No teste fechado, a federação, as compras em nome de grupos, o motoboy e a consulta ao ZARC ficam desligados no servidor. A confirmação automática do Pix depende de testes com o banco e da conexão da conta de quem vende. A revisão completa de segurança está prevista para o início de 2028, depois das correções.

</details>

## Licença e usos

Você pode usar, estudar, copiar e modificar o código, inclusive para criar sua própria feira. Ao distribuir o programa ou oferecer sua versão pela internet, disponibilize o código-fonte da versão em uso sob a mesma licença e mantenha os créditos de autoria. Consulte a [licença AGPL-3.0](LICENSE) para conhecer as condições completas.

Copyright © 2025–2026 [licuru](https://github.com/licuru). Produto registrado no Instituto Nacional da Propriedade Industrial (INPI).

Este README e o guia de arquitetura foram escritos com apoio de inteligência artificial e revisados pela autora para ajudar quem está começando.

## Telas do sistema

Veja como a feira aparece no celular. Todas as telas usam dados de exemplo.

### Quem compra

<p align="center"><img src="docs/telas/01-vitrine-visitante.jpeg" alt="A vitrine, sem precisar de conta" width="270"><br><sub>A vitrine, sem precisar de conta</sub></p>

<p align="center"><img src="docs/telas/02-vitrine-busca.jpeg" alt="Busca, cidade, preço e etiquetas" width="270"><br><sub>Busca, cidade, preço e etiquetas</sub></p>

<p align="center"><img src="docs/telas/03-vitrine-logada.jpeg" alt="A vitrine de quem já entrou" width="270"><br><sub>A vitrine de quem já entrou</sub></p>

<p align="center"><img src="docs/telas/04-anuncio.jpeg" alt="Preço, entrega e avaliações de um produto" width="270"><br><sub>Preço, entrega e avaliações de um produto</sub></p>

<p align="center"><img src="docs/telas/05-anuncio-carrinho.jpeg" alt="Comprar e ir para o carrinho" width="270"><br><sub>Comprar e ir para o carrinho</sub></p>

<p align="center"><img src="docs/telas/06-anuncio-de-grupo.jpeg" alt="Anúncio vendido por um grupo" width="270"><br><sub>Anúncio vendido por um grupo</sub></p>

<p align="center"><img src="docs/telas/07-outra-feirinha.jpeg" alt="Anúncio de outra feirinha da rede (federação)" width="270"><br><sub>Anúncio de outra feirinha da rede (federação)</sub></p>

### Quem vende

<p align="center"><img src="docs/telas/08-vendas-colher-separar.jpeg" alt="O que colher e separar hoje" width="270"><br><sub>O que colher e separar hoje</sub></p>

<p align="center"><img src="docs/telas/09-vendas-pendentes.jpeg" alt="Pedidos pendentes e entregues" width="270"><br><sub>Pedidos pendentes e entregues</sub></p>

<p align="center"><img src="docs/telas/10-vendas-estados.jpeg" alt="Etapas do pedido e planilha das vendas" width="270"><br><sub>Etapas do pedido e planilha das vendas</sub></p>

<p align="center"><img src="docs/telas/11-despacho-melhor-envio.jpeg" alt="Envio por transportadora com o Melhor Envio" width="270"><br><sub>Envio por transportadora com o Melhor Envio</sub></p>

### Produção e finanças

<p align="center"><img src="docs/telas/12-producao-produto.jpeg" alt="Uma produção, com foto e etiquetas" width="270"><br><sub>Uma produção, com foto e etiquetas</sub></p>

<p align="center"><img src="docs/telas/13-financas-produto.jpeg" alt="Gasto, saldo e ganho de um produto" width="270"><br><sub>Gasto, saldo e ganho de um produto</sub></p>

<p align="center"><img src="docs/telas/14-financas-lancamentos.jpeg" alt="Registro de gastos, vendas e horas de trabalho" width="270"><br><sub>Registro de gastos, vendas e horas de trabalho</sub></p>

<p align="center"><img src="docs/telas/15-financas-ranking.jpeg" alt="Produtos por gasto, saldo ou ganho" width="270"><br><sub>Produtos por gasto, saldo ou ganho</sub></p>

<p align="center"><img src="docs/telas/16-financas-horas.jpeg" alt="Horas trabalhadas na semana" width="270"><br><sub>Horas trabalhadas na semana</sub></p>

<p align="center"><img src="docs/telas/17-financas-periodo.jpeg" alt="Finanças por período" width="270"><br><sub>Finanças por período</sub></p>

<p align="center"><img src="docs/telas/18-risco-zarc.jpeg" alt="Épocas de plantio por cultura no ZARC" width="270"><br><sub>Épocas de plantio por cultura no ZARC</sub></p>

### Grupos (associações, coletivos, cooperativas)

<p align="center"><img src="docs/telas/19-grupo-pagina.jpeg" alt="A página pública do grupo" width="270"><br><sub>A página pública do grupo</sub></p>

<p align="center"><img src="docs/telas/20-grupo-anuncios.jpeg" alt="Os anúncios do grupo" width="270"><br><sub>Os anúncios do grupo</sub></p>

<p align="center"><img src="docs/telas/21-grupo-vendas.jpeg" alt="As vendas do grupo" width="270"><br><sub>As vendas do grupo</sub></p>

<p align="center"><img src="docs/telas/22-grupo-entregas-pendentes.jpeg" alt="Entregas pendentes do grupo" width="270"><br><sub>Entregas pendentes do grupo</sub></p>

<p align="center"><img src="docs/telas/23-grupo-historico-entregas.jpeg" alt="Histórico de entregas e repasses" width="270"><br><sub>Histórico de entregas e repasses</sub></p>

<p align="center"><img src="docs/telas/24-grupo-repasses.jpeg" alt="Quanto repassar a cada pessoa" width="270"><br><sub>Quanto repassar a cada pessoa</sub></p>
