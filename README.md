# Feirinha Top

Mercado online (marketplace) federado em software livre, focado em agroecologia e economia solidária.

[Ver as telas do sistema](#telas-do-sistema)

Produto registrado no INPI (Instituto Nacional da Propriedade Industrial)

## Por onde começar

- **Quero ver como o sistema é:** [as telas do sistema](#telas-do-sistema)
- **Quero saber o que ele faz:** [o que o sistema faz](#o-que-o-sistema-faz)
- **Quero rodar no meu computador:** [como rodar na sua máquina](#como-rodar-na-sua-máquina) (tem um caminho curto, para só olhar)
- **Nunca ouvi falar de Docker:** [como o sistema roda](#como-o-sistema-roda)
- **Quero entender as pastas e o código:** [como o repositório é organizado](#como-o-repositório-é-organizado) e [a arquitetura explicada](#para-entender-a-arquitetura-do-sistema)
- **Quero saber o que posso fazer com o código:** [licença e usos](#licença-e-usos)
- **Quero saber quando fica pronto:** [quando o sistema fica pronto](#quando-o-sistema-fica-pronto)

## Avisos importantes

 - O sistema roda completo no seu computador se você seguir os passos abaixo. É possível usar o sistema e apresentar para outras pessoas só compartilhando o link gerado. Mas atenção: ele não está pronto para fazer deploy e rodar em produção! Não foram percorridas todas as jornadas dos usuários listadas em [`docs/JORNADAS_A_PERCORRER.md`](docs/JORNADAS_A_PERCORRER.md), cada uma com seu status. Só depois de percorrer todas as jornadas, "passar a limpo" todo o sistema, e depois ainda fazer mais um scan de vulnerabilidade, é que ele vai estar pronto. A estimativa de quando isso acontece, e os passos até lá, estão em [Quando o sistema fica pronto](#quando-o-sistema-fica-pronto).

 - Esse README (esse texto que você lê agora), foi feito com auxílio de IA, obviamente. Mas ele foi lido e relido e reescrito muitas e muitas vezes pensando na didática do conteúdo. Espero que quem quer que leia esse texto e seja um iniciante possa entender esses conceitos para conseguir rodar o sistema no seu próprio computador. É uma jornada longa.

 - Caso você tenha alguma dificuldade ou queira mais informações, fique à vontade para abrir uma issue aqui no GitHub.

## Quando o sistema fica pronto

Estimativa refeita em dezembro de 2026. O sistema só vai ser considerado pronto depois de três coisas, nesta ordem: percorrer todas as jornadas, passar o sistema a limpo e fazer um bom scan de vulnerabilidade. A abertura ao público está marcada para **25 de março de 2028**.

**Onde as jornadas estão:** das 43 jornadas de [`docs/JORNADAS_A_PERCORRER.md`](docs/JORNADAS_A_PERCORRER.md), 22 estão percorridas e aprovadas e 21 ainda faltam (4 pela metade e 17 não começadas).

**Como ele vai ao ar:** em passos, e não de uma vez. Quem decide cada passo é uma lista de conferência, não o calendário: as datas abaixo são previsões pelo ritmo de trabalho até aqui.

| Passo | O que é | Previsão |
|---|---|---|
| 1. Servidor no ar, vazio | Só eu uso, com contas inventadas. Serve para ensaiar o deploy e para o teste de segurança | fevereiro de 2027 |
| 2. Teste fechado com o primeiro grupo | Só vende quem foi convidado. A primeira venda é do grupo, sem repasse | a partir de 11 de abril de 2027; pelo ritmo atual, até agosto de 2027 |
| 3. Teste fechado com um segundo grupo | Entra depois da primeira venda do grupo de teste, das jornadas de moderação e do ensaio dos repasses | de junho a outubro de 2027 |
| 4. Abertura ao público | Todas as 43 jornadas percorridas e o scan de vulnerabilidade completo | 25 de março de 2028 |

**Andamento da lista de conferência:** cada fase abaixo é um pedaço da lista que decide os passos da tabela. As barras são refeitas a cada item conferido.

<!-- ANDAMENTO:INICIO -->
Atualizado em 29/12/2026.

Até a primeira venda do grupo de teste: **26 de 76** itens conferidos.

```
███████░░░░░░░░░░░░░
```

| Fase | Andamento | Feitos |
|---|---|---|
| 0. Pedidos e decisões que dependem de fora | `██████████` | 4 de 4 ✔ |
| 1. Jornadas: o grupo do teste vira vendedor | `██████████` | 14 de 14 ✔ |
| 2. Venda do grupo, cancelamentos e reembolsos | `██████████` | 4 de 4 ✔ |
| 3. O servidor no ar, vazio | `███░░░░░░░` | 4 de 13 |
| 4. Conferências essenciais para a primeira venda | `░░░░░░░░░░` | 0 de 17 |
| 5. Segurança | `░░░░░░░░░░` | 0 de 9 |
| 6. Documentos e combinados do teste | `░░░░░░░░░░` | 0 de 7 |
| 7. Primeira venda do grupo de teste | `░░░░░░░░░░` | 0 de 8 |
| 8. Moderação antes de novos convites | `░░░░░░░░░░` | 0 de 4 |
| 9. Repasses e entrada do segundo grupo | `░░░░░░░░░░` | 0 de 9 |
| 10. Até a abertura ao público | `░░░░░░░░░░` | 0 de 8 |

Lista inteira, até a abertura ao público: 26 de 97.
<!-- ANDAMENTO:FIM -->

**O que precisa estar conferido antes de entrar a primeira pessoa de fora** (a lista completa, explicada item por item para quem está começando, está em [`docs/ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md`](docs/ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md)):

- nenhuma funcionalidade nova, só conserto do que as jornadas revelarem;
- as jornadas que essa pessoa e quem compra dela vão usar, percorridas no celular;
- o servidor montado pelo [`docs/DEPLOY_VPS.md`](docs/DEPLOY_VPS.md), com o firewall provado de fora;
- uma rodada de segurança: bibliotecas com falha conhecida, segredos no histórico, scan automático, revisão do código e uma tentativa de ver os dados de uma conta a partir de outra;
- backup diário, com uma restauração feita de verdade;
- aviso no celular se o site cair ou o disco encher;
- Termos de Uso e Política de Privacidade publicados, e um plano escrito do que fazer se houver incidente;
- uma venda inteira ensaiada no servidor.

No teste fechado ficam desligados a federação, a compra pelo grupo, o motoboy e o risco ZARC. O Pix conferido pelo banco entra ligado para quem vende e tiver a conta conectada, depois de testado com um banco de verdade. Desligado quer dizer que as rotas dessas partes nem existem no servidor; no computador de quem está conhecendo o sistema, tudo continua ligado. O scan completo fica para o começo de 2028, de propósito: cada conserto feito durante as jornadas muda o código e pode abrir uma falha nova.

É uma estimativa, não uma promessa. O projeto é tocado nas horas vagas, e as previsões andam conforme o tempo que sobra.

## Licença e usos

[AGPL-3.0](LICENSE).

Copyright (C) 2025-2026 licuru (https://github.com/licuru)

Em palavras simples: você pode usar, estudar, copiar e modificar este código. Você pode fazer deploy e rodar a sua própria  instância da feirinha.


Você pode, no feed de anúncios, exibir os anúncios da sua própria feirinha, e também de outras feirinhas, de outros deploys, desde que autorize a outra feirinha, criando redes federadas. Federação é isso: as diferentes instâncias se comunicam entre si e compartilham os mesmos produtos em seus feeds de produtos.


Se você distribuir o programa ou oferecê-lo a outras pessoas pela internet, modificado ou não, precisa entregar a elas o código-fonte da sua versão, sob a mesma licença, e manter os avisos de autoria.

## O que o sistema faz

Quer ver antes de ler? [Pule para as telas do sistema](#telas-do-sistema).

- Ao consumidor, é apresentado um feed de produtos que vendem na sua cidade com opção de delivery, envio por transportadora ou retirada na loja.
- Outra opção é o link da lojinha do vendedor, que apresenta um feed de produtos daquele vendedor ou grupo.
- Os produtos à venda também podem apresentar, caso tenha sido cadastrado no sistema, a história da produção daquele produto via texto, fotos e vídeos.
- Oferece uma aba para organizar a produção e finanças, podendo ranquear produtos baseado no gasto, no ganho ou no lucro, visualizando com gráficos, foto do produto, e as vendas discriminadas.
- O sistema não tem comissão, mas sim mensalidade. Caso um preço tenha sido configurado na moderação do site, é cobrada a devida mensalidade dos produtores/grupos que vendem no site. Também é possível rodar o sistema sem cobrança nenhuma.
- O pagamento é por pix direto a quem vende ou a grupos (associações, coletivos, cooperativas) de produtores, com geração dinâmica e automática do QR code e do código pix da venda. Não existe conta intermediária. É possível integrar uma conta do banco Efí ao sistema e automatizar a confirmação do pagamento das compras, o que exige um serviço do mantenedor do site para fazer essa integração. Caso o grupo ou pessoa vendedora não solicite a integração dessa conta do banco Efí ao sistema, o vendedor recebedor do pix confere manualmente o recebimento do valor e a validade do comprovante enviado pelo cliente.
- Dentro dos grupos, o sistema calcula os repasses devidos aos participantes vendedores. Isso é porque cada grupo configura a sua comissão e, no momento da venda, recebe via código pix 100% do valor cobrado do cliente que comprou pelo site. 
- Consulta o risco ZARC (Zoneamento Agrícola de Risco Climático) do ministério da agricultura.
- Para poder vender no site, os usuários ou grupos que pretendem vender precisam preencher um formulário para serem aprovados pela moderação. Nesse formulário se identificam apresentando documentação necessária.


## Como o sistema roda

O sistema roda com Docker, então, para entender o sistema, é necessário entender o que o Docker faz. Esta seção é para quem nunca ouviu falar, ou tem dúvidas a respeito do Docker. Se você já conhece, pode pular para a próxima.

### O problema que o Docker resolve

Um sistema como este não é um programa só. Ele precisa de um banco de dados instalado, de uma versão certa do Node.js, de dezenas de bibliotecas, cada uma na versão certa, e de várias configurações. Instalar tudo isso à mão no seu computador dá trabalho, demora, e costuma dar errado: o que funciona no computador de uma pessoa não funciona no de outra, porque cada um tem um sistema operacional e versões diferentes das coisas.

O **Docker** é um programa que resolve isso através de **contêineres**. Em vez de você instalar cada peça no seu computador, o sistema já vem "embalado" junto com tudo de que ele precisa, e o Docker roda esse kit já pré configurado e aí é só alegria.

No seu computador você instala só o Docker; o resto fica lá dentro.

### O que é um contêiner

Talvez você já tenha ouvido falar de **máquina virtual**: um programa que finge ser um computador inteiro dentro do seu computador. Dá para, por exemplo, abrir uma janela com um Linux completo rodando dentro de um Windows. Isso se chama virtualização.

O **contêiner** é, por assim dizer, a evolução dessa ideia. Para quem está começando, pode pensar assim: **cada contêiner é como uma pequena máquina virtual**, um computadorzinho separado, com um sistema operacional (um Linux bem enxuto) e com tudo instalado para rodar uma parte do sistema. O que acontece dentro de um contêiner não bagunça o seu computador, e o que está instalado no seu computador não atrapalha o contêiner.

A diferença para uma máquina virtual de verdade é que o contêiner é muito mais leve. Ele não finge um computador inteiro: aproveita o "motor" do sistema operacional (o kernel) que já está rodando e separa só o que é dele (os arquivos, os programas, a rede). Por isso liga em segundos e ocupa pouco espaço, e dá para ter vários ligados ao mesmo tempo num computador comum.

### O que é uma imagem

Se o contêiner é o computadorzinho ligado, a **imagem** é o que vem antes dele: É como se fosse um pendrive com arquivo de instalação .iso de Linux ou Windows + alguns programas.  No caso, são 3 imagens:

- **o sistema operacional + a API** *(repare que existe uma pasta chamada `API` neste repositório)*



- **o sistema operacional + o frontend** *(repare que existe uma pasta chamada `frontend` neste repositório)*



- **o sistema operacional + banco de dados.**

A relação entre o **contêiner** e **imagem**:

- a **imagem** é o molde, parado, guardado no disco (seria tipo o pendrive com o sistema operacional + programas dentro)
- o **contêiner** é o computador rodando depois de você instalar o sistema operacional com os programas que vem dentro do pendrive

Da mesma **imagem** dá para replicar vários **contêineres**, como de uma mesma receita de bolo saem vários bolos, ou de um pendrive com Linux (**imagem**), você liga vários computadores rodando aquele mesmo linux do pendrive (**contêiner**).

### De onde vem a imagem: o Dockerfile e a fase de build

Uma imagem é montada a partir de um arquivo de texto chamado **Dockerfile**. Repare que, dentro da pasta `API` existe um arquivo `Dockerfile` ([abrir o `API/Dockerfile`](API/Dockerfile)), e que, dentro da pasta `frontend` (na subpasta `dockerfile_development`), existe outro arquivo `Dockerfile` ([abrir o `frontend/dockerfile_development/Dockerfile`](frontend/dockerfile_development/Dockerfile)). Ele é a receita, escrita passo a passo: 

- "baixe e instale um Linux com o Node.js"
- "copie o código do programa para dentro da imagem",
- "instale as bibliotecas"
- "quando ligar, rode este comando"

O `Dockerfile` é literalmente uma série de instruções que vai gerar uma **imagem**. Pra fins didáticos, é como se ele gerasse um arquivo .iso, igual esses arquivos .iso dentro de pendrive para instalar um sistema operacional em uma máquina. É como se o **Dockerfile** gerasse o arquivo .iso (mas não é isso de fato)

O Docker lê esse `Dockerfile` e executa os passos, um por um, até a imagem ficar pronta. Essa etapa se chama **build** (construção). Ela é a parte demorada da primeira vez que você manda o docker subir a aplicação com o comando `docker compose up` (não se preocupe, está explicado o que é esse comando mais abaixo), porque, da primeira vez, ele faz o **build**: roda os comandos do `Dockerfile`, baixando tudo da internet e efetuando as configurações. Das vezes seguintes que você roda o `docker compose up` a imagem já está guardada no computador, no cache, então ele não faz o build, e o Docker só liga o contêiner usando a imagem que já está guardada no seu computador.

Acontece assim:

- **Dockerfile** (a receita) está lá guardada nas pastas `API` e `frontend`: são dois, o [`API/Dockerfile`](API/Dockerfile) e o [`frontend/dockerfile_development/Dockerfile`](frontend/dockerfile_development/Dockerfile)
- Você manda o Docker subir a aplicação
- O Docker constrói (**build**) cada **imagem** usando o seu respectivo **Dockerfile**
- O Docker pega cada **imagem** e roda cada uma em um **contêiner**
- O Docker cria redes de comunicação entre os 3 contêineres (API, frontend, e banco de dados)


### Os 3 contêineres deste sistema

A Feirinha roda em 3 contêineres, cada um com um trabalho:

| Contêiner | O que faz | De onde vem a imagem |
|---|---|---|
| `frontend` | O **app**: as telas que você vê no navegador ou no celular. | É construída aqui, pela receita [`frontend/dockerfile_development/Dockerfile`](frontend/dockerfile_development/Dockerfile). |
| `api` | O **servidor**: recebe os pedidos do app, aplica as regras (quem pode o quê, quanto custa, quem recebe) e conversa com o banco. | É construída aqui, pela receita [`API/Dockerfile`](API/Dockerfile). |
| `database` | O **banco de dados** (PostgreSQL): onde ficam guardadas as contas, os anúncios, os pedidos. | Não é construída aqui. O PostgreSQL já publica uma imagem pronta na internet (`postgres:18`), e o Docker só baixa e liga. |

Repare na diferença: os contêineres **API** e **frontend** são códigos deste repositório. Ou seja, existe uma pasta `API` e uma pasta `frontend`, cada uma com seu respectivo `Dockerfile`. Isso quer dizer que a **API** e o **frontend**, cada um tem a sua **imagem**, criada pelo **Dockerfile** que é lido pelo processo de **build** (etapa de construção da **imagem**). `API`, `frontend` e `database` cada uma dessas imagens roda em um contêiner.

O banco de dados também roda em um contêiner, mas a imagem dele vem pronta, ou seja, ela não passa pelo processo de **build**, não é construída, dentro do seu computador. A **imagem** do banco de dados é simplesmente baixada pronta. Ela é feita por outras pessoas e usada no mundo inteiro, então não há o que construir: basta baixar a **imagem oficial**.

### O que é o `compose.yaml`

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

### As redes entre os contêineres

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

### Juntando tudo

Quando você roda o sistema, é isto que acontece no seu computador:

1. o Docker lê o `compose.yaml`;
2. constrói a imagem do app e a do servidor, seguindo o Dockerfile de cada um (só na primeira vez, ou quando a receita muda), e baixa a imagem pronta do banco de dados;
3. cria as redes;
4. liga os três contêineres, na ordem certa;
5. o sistema está no ar, e você abre o app no navegador.

Tudo isso roda **dentro da sua máquina**, sem instalar banco de dados, Node.js nem biblioteca nenhuma nela. Essa é a grande mágica do Docker: ele administra os contêineres, e cada contêiner carrega consigo tudo de que precisa. Para tirar o sistema do computador, basta desligar e apagar os contêineres; nada fica espalhado.

Quem quiser se aprofundar encontra estes mesmos conceitos, com mais detalhes, em [`docs/ARQUITETURA_E_EXPLICACOES.md`](docs/ARQUITETURA_E_EXPLICACOES.md).


## Como o repositório é organizado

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

Os dois Dockerfiles, para abrir e ler: [`API/Dockerfile`](API/Dockerfile) (o do servidor) e [`frontend/dockerfile_development/Dockerfile`](frontend/dockerfile_development/Dockerfile) (o do app). O que é um Dockerfile está explicado em [De onde vem a imagem](#de-onde-vem-a-imagem-o-dockerfile-e-a-fase-de-build).

## Diagrama do banco de dados

https://dbdiagram.io/d/feirinha-top-68e72146d2b621e422f6c8d4

Diagrama gerado pelo arquivo `API/banco_de_dados/tabelas_para_diagramas.sql` no site do DBdiagram.


## Como rodar na sua máquina

Do zero até o sistema aberto no navegador ou no celular.

**Onde isto já foi testado:** os scripts da pasta `scripts/` foram escritos para rodar no Linux e no Mac, mas até agora só foram rodados de verdade no Linux. No Mac, e no Windows pelo Ubuntu do WSL, ainda ninguém rodou. Se você rodar num deles e algo falhar, abra uma issue contando o erro.

**Só quer olhar o sistema? O caminho curto:** faça os passos 1, 2 e 4 e pule o passo 3 inteiro. No fim, o script do passo 4 imprime o endereço das duas feirinhas (a sua e a Feirinha do Vale) e, logo abaixo de cada um, o e-mail e a senha de uma conta pronta, que vende e modera nela. Abra um dos endereços, entre com essa conta e passeie pelas telas. A lista de todas as contas de exemplo está no passo 5. Não precisa criar conta em site nenhum. O que fica faltando sem o passo 3: criar contas novas (precisa do e-mail ou do "Entrar com Google") e enviar fotos. Dá para voltar e preencher depois.

### 1. Instalar o git, o Docker e o cloudflared

O **git** baixa o código. O **Docker** roda o banco de dados, o servidor e o app dentro de "contêineres", sem instalar mais nada no computador. O **cloudflared** cria os túneis que dão um endereço público ao sistema (passo 4).

**Linux (Ubuntu, Debian e parecidos)**, no terminal:

```bash
sudo apt update && sudo apt install -y git curl      # git
curl -fsSL https://get.docker.com | sudo sh          # Docker, com o Docker Compose
sudo usermod -aG docker $USER                        # deixa usar o Docker sem sudo; saia da sessão e entre de novo
curl -L -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i cloudflared.deb                         # cloudflared
```

**Mac**, no Terminal, com o [Homebrew](https://brew.sh) instalado:

```bash
brew install git cloudflared            # git e cloudflared
brew install --cask docker-desktop      # Docker Desktop; abra-o uma vez antes de continuar
```

**Windows**, no PowerShell aberto como administrador:

```powershell
wsl --install                                   # instala o WSL (um Linux dentro do Windows); reinicie o computador
winget install -e --id Docker.DockerDesktop     # Docker Desktop; abra-o uma vez antes de continuar
```

Depois abra o aplicativo **Ubuntu** que o WSL instalou e, dentro dele, rode as linhas do git e do cloudflared da parte de Linux acima (a do Docker não: o Docker Desktop já o entrega ao Ubuntu). Todos os comandos dos próximos passos são dados nesse terminal do Ubuntu.

Para conferir, em qualquer um dos três:

```bash
git --version && docker compose version && cloudflared --version
```

As páginas oficiais, se algum comando falhar: [git](https://git-scm.com/downloads), [Docker](https://docs.docker.com/get-started/get-docker/), [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/).

### 2. Baixar o código e preparar os arquivos

Rode na ordem, uma linha por vez. O que vem depois do `#` explica a linha.

```bash
# Baixa o código para uma pasta chamada feirinha_top.
git clone https://github.com/licuru/feirinha_top.git feirinha_top

# Entra na pasta. Todos os comandos seguintes são dados daqui.
cd feirinha_top

# Cria a pasta onde fica a senha do banco de dados (ela não vai para o git).
mkdir -p API/secrets

# Grava a senha do banco. Troque o texto entre aspas por uma senha sua, longa,
# só com letras e números. Ela é escolhida agora e vale para sempre.
echo 'troque-por-uma-senha-longa' > API/secrets/db-password.txt

# Copia o modelo de configuração do servidor para o arquivo de verdade.
cp API/exemplo.env.docker API/.env.docker

# Copia o modelo de configuração do app (as telas).
cp frontend/exemplo.env.docker frontend/.env.docker
```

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

#### Como preencher

Abra `API/.env.docker` e `frontend/.env.docker` num editor de texto. Cada variável tem, em cima dela, o que ela faz, de onde vem o valor e o endereço do site onde ele é gerado.

**Reserve mais de uma hora para preencher tudo.** Quase todo valor é uma chave que você gera criando conta num site, e cada cadastro leva de 5 a 20 minutos. Não precisa fazer tudo de uma vez:

- **Para ver o sistema abrir e olhar as telas, não preencha nada** e entre com a conta de exemplo que o script do passo 4 imprime. Esse script também põe a senha do banco no `DATABASE_URL` (seção 1) e sorteia os segredos da seção 3 do `API/.env.docker`. Essas duas seções não dependem de site nenhum.
- **Para criar conta e entrar**, preencha o e-mail (seção 7) **ou** o "Entrar com Google" (seção 4).
- **Para enviar fotos**, preencha o armazenamento de arquivos (seção 8).
- O resto pode ficar para depois.

As tabelas abaixo listam só as variáveis que dependem de um serviço de fora, na ordem em que aparecem em cada arquivo. As outras variáveis são ajustes do próprio sistema, já vêm com um valor que serve e estão explicadas dentro do arquivo.

**`API/.env.docker` (o servidor)**

| Seção do arquivo | Tipo de serviço | Variáveis | Onde buscar | O que faz no sistema |
|---|---|---|---|---|
| 4. Login: Google e captcha | Login com conta Google (Google Cloud) | `GOOGLE_CLIENT_ID` | https://console.cloud.google.com/apis/credentials (criar um "ID do cliente OAuth"; passo a passo em [`docs/LOGIN_COM_GOOGLE.md`](docs/LOGIN_COM_GOOGLE.md)) | Liga o botão "Entrar com Google". É o jeito mais simples de criar conta sem configurar e-mail. O mesmo valor vai em `VITE_GOOGLE_CLIENT_ID`, no arquivo do app. |
| 4. Login: Google e captcha | Captcha, o "não sou um robô" (Cloudflare Turnstile) | `TURNSTILE_SECRET_KEY` | https://dash.cloudflare.com/ → Turnstile → criar um "widget" (guia: https://developers.cloudflare.com/turnstile/get-started/) | Confere, no cadastro e no login, que quem está do outro lado não é um robô. Esta é a chave secreta; a pública vai em `VITE_TURNSTILE_SITE_KEY`, no arquivo do app. No seu computador pode ficar vazia. |
| 7. E-mail, opção A (recomendada)| Envio de e-mail por uma conta do Gmail (SMTP) | `SMTP_HOST`<br>`SMTP_PORT`<br>`SMTP_SECURE`<br>`SMTP_USER`<br>`SMTP_PASS`<br>`SMTP_FROM` | Primeiro ligue a verificação em duas etapas: https://myaccount.google.com/signinoptions/two-step-verification<br>Depois crie uma "senha de app": https://myaccount.google.com/apppasswords | Manda os e-mails de confirmar a conta, redefinir a senha e alguns avisos. `SMTP_USER` é o seu endereço do Gmail, `SMTP_PASS` é a senha de app de 16 letras e `SMTP_FROM` é como o remetente aparece. As três primeiras já vêm preenchidas para o Gmail. |
| 7. E-mail, opção B (para produção) | Envio de e-mail pelo Resend (em vez do Gmail; escolha um dos dois) | `RESEND_API_KEY` | https://resend.com/api-keys | O mesmo que o caminho A. O Resend só envia de um domínio seu, confirmado no painel dele. |
| 8. Armazenamento de arquivos | Armazenamento de fotos e documentos (Cloudflare R2) | `SPACES_ENDPOINT`<br>`SPACES_REGION`<br>`SPACES_BUCKET`<br>`SPACES_ACCESS_KEY`<br>`SPACES_SECRET_KEY`<br>`SPACES_CDN_URL`<br>`SPACES_PRIVATE_BUCKET` | https://dash.cloudflare.com/ → R2 (guia: https://developers.cloudflare.com/r2/get-started/)<br>Token de API: https://developers.cloudflare.com/r2/api/tokens/<br>Acesso público do bucket: https://developers.cloudflare.com/r2/buckets/public-buckets/ | Guarda as fotos dos anúncios, da produção e do perfil (bucket público, `SPACES_BUCKET`) e os documentos de identidade e comprovantes de Pix (bucket privado, `SPACES_PRIVATE_BUCKET`). `SPACES_ENDPOINT` é o endereço "S3 API" da sua conta, as duas chaves vêm do token de API, e `SPACES_CDN_URL` é o endereço público do bucket público. `SPACES_REGION` fica em `auto`. |
| 9. Avisos no celular | Avisos no celular (web push). Não tem site: as chaves são geradas na sua máquina | `VAPID_PUBLIC_KEY`<br>`VAPID_PRIVATE_KEY`<br>`VAPID_SUBJECT` | Com o sistema no ar, rode:<br>`docker exec -w /repo/API api npx web-push generate-vapid-keys` | Faz o celular de quem instalou o app receber aviso de pedido novo, mesmo com o app fechado. O comando imprime a chave pública e a privada; `VAPID_SUBJECT` é `mailto:` seguido do seu e-mail. |
| 10. Filtro de imagens impróprias | Moderação automática de fotos (SightEngine) | `SIGHTENGINE_API_USER`<br>`SIGHTENGINE_API_SECRET` | Conta em https://sightengine.com/<br>Credenciais em https://dashboard.sightengine.com/api-credentials | Confere cada foto enviada e barra nudez e violência. Sem as duas, as fotos entram sem conferência. |
| 11. Cidade e distância | Mapas: cidade pelo GPS e distância entre dois pontos (LocationIQ) | `LOCATIONIQ_API_KEY` | Conta em https://locationiq.com/<br>"Access Token" em https://my.locationiq.com/dashboard/ | Descobre a cidade a partir do ponto do GPS (o risco de plantio, ZARC, depende da cidade) e mede o caminho entre quem vende e quem compra, para o Delivery cobrado por km. |
| 11. Cidade e distância | Distância pelo Google (Routes API). Opcional, no lugar do LocationIQ; exige cartão | `GOOGLE_MAPS_API_KEY` | Ativar a API: https://console.cloud.google.com/apis/library/routes.googleapis.com<br>Criar a chave: https://console.cloud.google.com/apis/credentials | Mede a distância do Delivery. Quando preenchida, tem prioridade sobre o LocationIQ. |
| 12. Mercado: pagamento, regras e federação | Pix conferido pelo banco (conta bancária de quem vende; o guia usa o Efí Bank). Preencher esses é opcional. Eu mesma nem usei ainda | `PIX_BANCO_1_GRUPO_ID` (ou `PIX_BANCO_1_USUARIO_ID`)<br>`PIX_BANCO_1_CHAVE`<br>`PIX_BANCO_1_URL_API`<br>`PIX_BANCO_1_URL_TOKEN`<br>`PIX_BANCO_1_TOKEN_FORMATO`<br>`PIX_BANCO_1_CLIENT_ID`<br>`PIX_BANCO_1_CLIENT_SECRET_ARQUIVO`<br>`PIX_BANCO_1_CERTIFICADO_ARQUIVO` | No painel do banco da conta, seguindo [`docs/COMO_LIGAR_O_PIX_PELO_BANCO.md`](docs/COMO_LIGAR_O_PIX_PELO_BANCO.md) | Liga a conta bancária de um grupo ou de uma pessoa para os pedidos serem confirmados pelo próprio banco, sem comprovante. Cada conta é um bloco com o mesmo número (`PIX_BANCO_1_*`, `PIX_BANCO_2_*`…). Sem isso, o pagamento é Pix com comprovante conferido por quem vende. |
| 13. Frete: despacho pelo Melhor Envio | Cotação de frete e etiquetas de transportadoras (Melhor Envio) | `MELHOR_ENVIO_CLIENT_ID`<br>`MELHOR_ENVIO_CLIENT_SECRET`<br>`MELHOR_ENVIO_REDIRECT_URI`<br>`MELHOR_ENVIO_USER_AGENT`<br>`MELHOR_ENVIO_TOKEN_KEY`<br>`MELHOR_ENVIO_SANDBOX` | Para testar sem dinheiro de verdade: https://sandbox.melhorenvio.com.br/<br>O de verdade: https://melhorenvio.com.br/<br>No painel: Integrações → Área Dev. → cadastrar um aplicativo (documentação: https://docs.melhorenvio.com.br/) | Cadastra o seu site como "aplicativo" no Melhor Envio, o que permite a cada pessoa que vende conectar a conta dela para cotar frete e comprar etiqueta. O Client ID e o Secret vêm do aplicativo; `MELHOR_ENVIO_REDIRECT_URI` é o endereço do seu app seguido de `/melhor-envio/retorno`; `MELHOR_ENVIO_TOKEN_KEY` não vem do site, é gerada com `openssl rand -hex 32`; `MELHOR_ENVIO_SANDBOX=true` usa o ambiente de testes. Sem as cinco primeiras não há despacho: vende-se por Delivery e retirada. |

**`frontend/.env.docker` (o app)**

| Seção do arquivo | Tipo de serviço | Variáveis | Onde buscar | O que faz no sistema |
|---|---|---|---|---|
| 2. Entrar com o Google | Login com conta Google (Google Cloud) | `VITE_GOOGLE_CLIENT_ID` | https://console.cloud.google.com/apis/credentials | Faz o botão "Entrar com Google" aparecer na tela. É o mesmo valor de `GOOGLE_CLIENT_ID`, do arquivo do servidor. |
| 3. Captcha | Captcha, o "não sou um robô" (Cloudflare Turnstile) | `VITE_TURNSTILE_SITE_KEY` | https://dash.cloudflare.com/ → Turnstile (o mesmo "widget" da chave secreta) | Mostra o captcha nas telas de cadastro e de login. É a chave pública do par; a secreta é a `TURNSTILE_SECRET_KEY`, do arquivo do servidor. No seu computador pode ficar desligada. |
| 5. Estatísticas de uso | Contagem de quais telas são abertas (PostHog). Opcional | `VITE_POSTHOG_KEY`<br>`VITE_POSTHOG_HOST` | Conta em https://posthog.com/ ; a "Project API key" fica nas configurações do projeto | Conta quais telas são abertas. Vazio, nenhuma estatística é coletada (o recomendado enquanto isso não estiver na sua Política de Privacidade). `VITE_POSTHOG_HOST` só muda para contas criadas na Europa. |

Três avisos:

- **Sem a seção 8 nenhuma foto sobe**, e os anúncios de exemplo das duas feirinhas aparecem sem fotos.
- **O "Entrar com Google" e o Melhor Envio não funcionam logo de cara**: os dois só aceitam endereços cadastrados no painel deles. Então, para funcionar, você precisaria, depois de subir a aplicação e gerar os links de acesso, cadastrar o link gerado dentro do painel de cada um desses serviços. Cada vez que cair o túnel (o link), se quiser que o serviço de login com o Google e o do Melhor Envio funcionem, você precisa ir no painel deles (do Google e do Melhor Envio) e informar o link do aplicativo. O passo 6 mostra onde.
- **Guarde uma cópia do `API/.env.docker` fora do computador** depois de pronto. Sem o `PASSWORD_PEPPER` que estiver nele, nenhuma conta consegue mais entrar.

Sempre que editar um desses arquivos com o sistema no ar, rode o script do passo 4 de novo: ele recria os contêineres, que só leem os arquivos ao nascer.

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

#### As contas de exemplo, para entrar e passear

Numa instalação nova, **as duas feirinhas** já vêm com as mesmas oito contas prontas, de pessoas inventadas, e com os mesmos anúncios, grupos e pedidos de exemplo: a sua (a Feirinha Top) e a Feirinha do Vale. Dá para entrar em qualquer uma das duas.

O script só põe os dados de exemplo na sua feirinha quando ela ainda não tem **nenhuma** conta. Uma feirinha que já tem contas nunca é mexida. Se você quer começar com a sua vazia, rode da primeira vez `FEIRINHA_SEM_EXEMPLOS=1 scripts/subir.sh`. Abra o endereço de uma das feirinhas, toque em entrar e use um dos e-mails da lista mais abaixo.

**A senha das oito contas é `Senha123!`**

| E-mail para entrar | Quem é | O que dá para ver com ela |
|---|---|---|
| `maria.seller@example.com` | Maria Vendedora | Vende hortaliças (tomate, alface, cenoura, manjericão). **É também a moderadora** das duas feirinhas: é com ela que se abre a moderação. |
| `jose.seller@example.com` | José Vendedor | Vende mel, café, ovos e queijo. |
| `ana.seller@example.com` | Ana Vendedora | Vende frutas, raízes, mudas e sementes. |
| `pedro.buyer@example.com` | Pedro Comprador | Só compra: o carrinho e os pedidos de quem é cliente. |
| `lia.buyer@example.com` | Lia Compradora | Só compra, como o Pedro. |
| `carlos.entregador@example.com` | Carlos Entregador | Faz entregas pelo grupo de exemplo (a Associação); não vende. |
| `duda.entregadora@example.com` | Duda Entregadora | Faz entregas pelo grupo de exemplo; não vende. |
| `rafa.entregador@example.com` | Rafa Entregador | Faz entregas pelo grupo de exemplo; não vende. |

Para ver uma compra dos dois lados, entre como Pedro num navegador e como Maria em outro (ou numa janela anônima): um compra, a outra recebe o pedido.

Deixe o sistema ligado se for fazer os passos 6 e 7: os dois precisam dele no ar, e desligar faz os endereços mudarem. Como desligar está no passo 8.

### 6. Cadastrar os endereços no Google e no Melhor Envio (opcional)

Só faça este passo se você preencheu, no passo 3, as credenciais do "Entrar com Google" (seção 4) ou do Melhor Envio (seção 13). Sem elas, pule para o próximo.

**Por que este passo existe.** O Google e o Melhor Envio só atendem um site cujo endereço esteja cadastrado no painel deles. É uma proteção: impede que outro site use a sua credencial fingindo ser o seu. Como o endereço do túnel é sorteado pelo Cloudflare, eles ainda não o conhecem, e é você quem precisa informar.

**Qual endereço usar.** No fim do `scripts/subir.sh` aparece um bloco assim:

```
  Feirinha Top (a sua)
      https://quatro-palavras-sorteadas.trycloudflare.com
      maria.seller@example.com  /  Senha123!   (vende e modera nela)
```

É esse o endereço que você vai cadastrar: o da **sua** feirinha. Não use o da Feirinha do Vale, nem os que aparecem como "API da A" e "API da B". Copie sem barra no final.

#### No Google, para o botão "Entrar com Google"

1. Abra https://console.cloud.google.com/apis/credentials, com a mesma conta Google que criou a credencial.
2. Na lista "IDs do cliente OAuth 2.0", clique no nome do cliente que você criou no passo 3.
3. No campo **"Origens JavaScript autorizadas"**, clique em "Adicionar URI" e cole o endereço da sua feirinha, por exemplo `https://quatro-palavras-sorteadas.trycloudflare.com`.
4. O campo "URIs de redirecionamento autorizados" fica vazio. O botão não usa.
5. Clique em **Salvar**.

Não é preciso mexer nos arquivos de ambiente nem ligar o sistema de novo. O Google pode levar de alguns minutos a algumas horas para aceitar o endereço novo; se o botão der erro logo depois de salvar, espere um pouco e recarregue a página.

#### No Melhor Envio, para cotar frete e gerar etiquetas

Aqui são dois lugares: o painel do Melhor Envio e o seu arquivo de ambiente. O endereço tem de ser **idêntico** nos dois, letra por letra.

1. Abra o painel onde você cadastrou o aplicativo: https://sandbox.melhorenvio.com.br/ (o de testes) ou https://melhorenvio.com.br/ (o de verdade).
2. Vá em **Integrações → Área Dev.** e abra o aplicativo que você cadastrou no passo 3.
3. No campo **"URL de redirecionamento"**, coloque o endereço da sua feirinha seguido de `/melhor-envio/retorno`, por exemplo `https://quatro-palavras-sorteadas.trycloudflare.com/melhor-envio/retorno`. Salve.
4. Abra o `API/.env.docker` e ponha o mesmo endereço na variável `MELHOR_ENVIO_REDIRECT_URI` (seção 13):

   ```
   MELHOR_ENVIO_REDIRECT_URI=https://quatro-palavras-sorteadas.trycloudflare.com/melhor-envio/retorno
   ```

5. Rode `scripts/subir.sh` de novo, para o servidor ler o arquivo. **Não rode o `parar` antes:** enquanto os túneis estão abertos, o script reaproveita os mesmos, e o endereço continua igual.

Depois disso, cada pessoa que vende conecta a conta dela do Melhor Envio pela tela do próprio sistema.

#### Toda vez que o endereço mudar

O endereço do túnel muda sempre que os túneis são fechados (ao rodar `scripts/federacao-dev.sh parar` ou ao desligar o computador). O endereço antigo deixa de valer, e este passo precisa ser refeito com o novo: trocar a origem no Google, e trocar a URL de redirecionamento no Melhor Envio e no `API/.env.docker`. Aproveite para apagar do painel os endereços antigos.

Isso só acontece com os endereços sorteados. Numa instalação de verdade, com domínio próprio, o endereço é fixo e o cadastro é feito uma vez só.

### 7. Carregar o risco ZARC (opcional)

O **ZARC** (Zoneamento Agrícola de Risco Climático) é a tabela oficial do Ministério da Agricultura que diz, para cada cidade, cada cultura e cada tipo de solo, qual é o risco de perder a lavoura plantando em cada época do ano. É ela que alimenta as telas do **risco ZARC** do sistema, onde quem produz escolhe a cidade e vê quais culturas têm janela de plantio aberta.

Esses dados não vêm no repositório, porque são milhões de linhas. Logo depois do passo 4 o sistema funciona, mas as telas do risco ZARC abrem sem nenhuma cultura. Para preenchê-las, com o sistema já instalado pelo `scripts/subir.sh`:

```bash
scripts/carregar-zarc.sh
```

O script baixa os arquivos do portal de dados abertos do ministério (https://dados.agricultura.gov.br) e grava no banco de dados da sua feirinha. Ele preenche duas tabelas:

| Tabela | O que guarda | De onde vem |
|---|---|---|
| `zarc_recomendacao` | Uma linha para cada combinação de cidade, cultura, tipo de solo e safra, com o risco de cada época de plantio. | Dos arquivos "Tábua de Risco" do Ministério da Agricultura. |
| `municipio` | As cidades do Brasil: código do IBGE, nome e estado. É também a lista de cidades usada no Mercado. | Dos mesmos arquivos do ZARC, completada pela lista de cidades do IBGE. |

O que ele faz, nesta ordem:

1. confere se o Docker e o banco de dados estão no ar e se as tabelas já existem;
2. pergunta ao portal do ministério quais safras estão publicadas;
3. baixa e grava as safras que começam no ano passado ou depois (as mais antigas já foram substituídas) e o arquivo das culturas perenes, olerícolas e "sem safra";
4. completa a lista de cidades pelo IBGE;
5. mostra, no fim, quantas culturas e quantas linhas ficaram no banco para cada safra.

**Demora.** Cada arquivo tem perto de dois milhões de linhas. Deixe rodando e não feche o terminal.

Outros jeitos de usar:

```bash
scripts/carregar-zarc.sh listar       # só mostra o que o ministério publicou e o que já está no seu banco; não grava nada
scripts/carregar-zarc.sh 2026/2027    # carrega só a safra pedida
scripts/carregar-zarc.sh perene       # carrega só o arquivo das culturas perenes, olerícolas e sem safra
```

Pode rodar de novo quando quiser, por exemplo algumas vezes por ano, porque o ministério publica as culturas aos poucos: cada safra é substituída pela versão mais nova e nada fica duplicado. Se uma safra falhar no meio (internet, portal fora do ar), rode de novo só ela.

Dois detalhes:

- O script carrega só a **sua** feirinha. A Feirinha do Vale, de exemplo, fica sem o ZARC.
- Para a cidade ser achada sozinha pelo GPS nas telas do risco ZARC, preencha a `LOCATIONIQ_API_KEY` (seção 11 do `API/.env.docker`, passo 3). Sem ela, a cidade é escolhida à mão na própria tela.


### 8. Desligar, e ligar das próximas vezes

Para desligar tudo são dois comandos, nesta ordem. Repare que quem desliga é o `federacao-dev.sh`, não o `subir.sh`:

```bash
scripts/federacao-dev.sh parar   # fecha os túneis e tira a segunda feirinha do ar; a sua continua ligada
docker compose down              # desliga a sua também (os dados das duas ficam guardados)
```

Para ligar o sistema de novo, é o mesmo script da primeira vez:

```bash
scripts/subir.sh
```

O que já está feito ele não refaz: num banco que já tem tabelas, não toca em tabela nem em segredo. Ele liga as duas feirinhas, abre os túneis e imprime os endereços. Se o sistema tinha sido desligado, os endereços são novos e os da vez anterior deixam de valer. Nesse caso, se você usa o "Entrar com Google" ou o Melhor Envio, refaça o passo 6 com o endereço novo. Os dados da vez anterior continuam lá.

O script só funciona se o terminal estiver **dentro da pasta `feirinha_top`** e com o Docker ligado. Em cada sistema:

**Linux**, no terminal:

```bash
cd ~/feirinha_top                          # entra na pasta do projeto (troque pelo caminho onde você clonou)
scripts/subir.sh                           # liga tudo e imprime os endereços
```

**Mac**, no Terminal:

```bash
open -a Docker                             # abre o Docker Desktop; espere o ícone da baleia parar de se mexer
cd ~/feirinha_top                          # entra na pasta do projeto (troque pelo caminho onde você clonou)
scripts/subir.sh                           # liga tudo e imprime os endereços
```

**Windows:** abra o Docker Desktop pelo menu Iniciar e espere ele terminar de carregar. Depois abra o aplicativo **Ubuntu** (o mesmo terminal da instalação) e rode:

```bash
cd ~/feirinha_top                          # entra na pasta do projeto (troque pelo caminho onde você clonou)
scripts/subir.sh                           # liga tudo e imprime os endereços
```

Se aparecer "No such file or directory", o terminal não está na pasta certa: `pwd` mostra onde ele está, e `ls` deve listar as pastas `API`, `frontend` e `scripts`.

Todos os comandos dos dois scripts, dados da mesma pasta:

```bash
# scripts/subir.sh: liga o sistema
scripts/subir.sh                   # com túneis: endereços públicos, abre no celular
scripts/subir.sh --sem-tuneis      # sem túneis: só no próprio computador (http://localhost:5173 e http://127.0.0.1:5174)

# scripts/federacao-dev.sh: cuida das duas feirinhas depois de ligadas
scripts/federacao-dev.sh estado    # mostra o que está ligado
scripts/federacao-dev.sh buscar    # faz uma feirinha buscar os anúncios da outra agora, sem esperar os 30 minutos
scripts/federacao-dev.sh parar     # fecha os túneis e tira a segunda feirinha do ar
scripts/federacao-dev.sh apagar    # o mesmo que parar, e ainda APAGA o banco da feirinha de exemplo (o da sua não)
```




## Para entender a arquitetura do sistema:
Recomendo ler o arquivo abaixo. Nesse documento, eu listei para o Claude os conceitos e as definições que considero importantes para entender como está construído e como funciona esse sistema. Pedi para o Claude explicar esses conceitos para que um iniciante em TI possa entender. Apesar dele ter sido gerado com IA, eu li ele e achei que está bom. Se você dominar os conceitos que a IA explica nesse arquivo, você vai entender a arquitetura geral do sistema. Vale a pena ir pedindo para uma IA ir tirando suas dúvidas acerca de cada conceito apresentado no arquivo. Lembrando que apesar desse documento ter sido escrito por uma IA, os conceitos que ele explica foram escolhidos por mim, uma humana, que acha que esses conceitos são importantes de serem compreendidos para entender o sistema.

- **Arquitetura explicada para quem está começando (escrito para iniciantes em TI):** [`docs/ARQUITETURA_E_EXPLICACOES.md`](docs/ARQUITETURA_E_EXPLICACOES.md)


## Telas do sistema

Fotos tiradas no celular, com dados de exemplo.

### Quem compra

<p align="center"><img src="docs/telas/01-vitrine-visitante.jpeg" alt="A vitrine, sem precisar de conta" width="270"><br><sub>A vitrine, sem precisar de conta</sub></p>

<p align="center"><img src="docs/telas/02-vitrine-busca.jpeg" alt="Busca, cidade, preço e etiquetas" width="270"><br><sub>Busca, cidade, preço e etiquetas</sub></p>

<p align="center"><img src="docs/telas/03-vitrine-logada.jpeg" alt="A vitrine de quem já entrou" width="270"><br><sub>A vitrine de quem já entrou</sub></p>

<p align="center"><img src="docs/telas/04-anuncio.jpeg" alt="Um anúncio: preço, entrega e avaliações" width="270"><br><sub>Um anúncio: preço, entrega e avaliações</sub></p>

<p align="center"><img src="docs/telas/05-anuncio-carrinho.jpeg" alt="Comprar e ir para o carrinho" width="270"><br><sub>Comprar e ir para o carrinho</sub></p>

<p align="center"><img src="docs/telas/06-anuncio-de-grupo.jpeg" alt="Anúncio vendido por um grupo" width="270"><br><sub>Anúncio vendido por um grupo</sub></p>

<p align="center"><img src="docs/telas/07-outra-feirinha.jpeg" alt="Anúncio de outra feirinha da rede (federação)" width="270"><br><sub>Anúncio de outra feirinha da rede (federação)</sub></p>

### Quem vende

<p align="center"><img src="docs/telas/08-vendas-colher-separar.jpeg" alt="O que colher e separar hoje" width="270"><br><sub>O que colher e separar hoje</sub></p>

<p align="center"><img src="docs/telas/09-vendas-pendentes.jpeg" alt="Pedidos pendentes e entregues" width="270"><br><sub>Pedidos pendentes e entregues</sub></p>

<p align="center"><img src="docs/telas/10-vendas-estados.jpeg" alt="Estados da compra e planilha das vendas" width="270"><br><sub>Estados da compra e planilha das vendas</sub></p>

<p align="center"><img src="docs/telas/11-despacho-melhor-envio.jpeg" alt="Despacho por transportadora (Melhor Envio)" width="270"><br><sub>Despacho por transportadora (Melhor Envio)</sub></p>

### Produção e finanças

<p align="center"><img src="docs/telas/12-producao-produto.jpeg" alt="Uma produção, com foto e etiquetas" width="270"><br><sub>Uma produção, com foto e etiquetas</sub></p>

<p align="center"><img src="docs/telas/13-financas-produto.jpeg" alt="Gasto, saldo e ganho de um produto" width="270"><br><sub>Gasto, saldo e ganho de um produto</sub></p>

<p align="center"><img src="docs/telas/14-financas-lancamentos.jpeg" alt="Lançamentos: gastos, vendas e horas" width="270"><br><sub>Lançamentos: gastos, vendas e horas</sub></p>

<p align="center"><img src="docs/telas/15-financas-ranking.jpeg" alt="Ranking por gasto, saldo ou ganho" width="270"><br><sub>Ranking por gasto, saldo ou ganho</sub></p>

<p align="center"><img src="docs/telas/16-financas-horas.jpeg" alt="Horas trabalhadas na semana" width="270"><br><sub>Horas trabalhadas na semana</sub></p>

<p align="center"><img src="docs/telas/17-financas-periodo.jpeg" alt="Finanças por período" width="270"><br><sub>Finanças por período</sub></p>

<p align="center"><img src="docs/telas/18-risco-zarc.jpeg" alt="Risco ZARC: o que plantar e quando" width="270"><br><sub>Risco ZARC: o que plantar e quando</sub></p>

### Grupos (associações, coletivos, cooperativas)

<p align="center"><img src="docs/telas/19-grupo-pagina.jpeg" alt="A página pública do grupo" width="270"><br><sub>A página pública do grupo</sub></p>

<p align="center"><img src="docs/telas/20-grupo-anuncios.jpeg" alt="Os anúncios do grupo" width="270"><br><sub>Os anúncios do grupo</sub></p>

<p align="center"><img src="docs/telas/21-grupo-vendas.jpeg" alt="As vendas do grupo" width="270"><br><sub>As vendas do grupo</sub></p>

<p align="center"><img src="docs/telas/22-grupo-entregas-pendentes.jpeg" alt="Entregas pendentes do grupo" width="270"><br><sub>Entregas pendentes do grupo</sub></p>

<p align="center"><img src="docs/telas/23-grupo-historico-entregas.jpeg" alt="Histórico de entregas e repasses" width="270"><br><sub>Histórico de entregas e repasses</sub></p>

<p align="center"><img src="docs/telas/24-grupo-repasses.jpeg" alt="Quanto repassar a cada pessoa" width="270"><br><sub>Quanto repassar a cada pessoa</sub></p>
