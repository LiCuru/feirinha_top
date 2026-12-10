# Arquitetura e explicações, para quem está começando

Este documento explica como a Feirinha Top é montada por dentro, para quem nunca trabalhou com programação. Não é preciso saber nada antes. Cada palavra técnica é explicada na primeira vez em que aparece, e há um pequeno dicionário no fim.

Leia na ordem: cada parte usa o que a anterior explicou. Quem já conhece o assunto encontra a versão resumida e técnica em [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Sumário

1. [A visão geral: três partes](#1-a-visão-geral-três-partes)
2. [Docker: imagem, contêiner e a rede entre eles](#2-docker-imagem-contêiner-e-a-rede-entre-eles)
3. [As linguagens: JavaScript, Node.js e TypeScript](#3-as-linguagens-javascript-nodejs-e-typescript)
4. [O frontend: Vue, Naive UI e Vite](#4-o-frontend-vue-naive-ui-e-vite)
5. [A API por dentro](#5-a-api-por-dentro)
6. [Como a segurança é pensada nos endpoints](#6-como-a-segurança-é-pensada-nos-endpoints)
7. [O banco de dados e os seus três arquivos](#7-o-banco-de-dados-e-os-seus-três-arquivos)
8. [Variáveis de ambiente e os arquivos `.env`](#8-variáveis-de-ambiente-e-os-arquivos-env)
9. [Os scripts](#9-os-scripts)
10. [Pequeno dicionário](#10-pequeno-dicionário)

---

## 1. A visão geral: três partes

Pense numa lanchonete.

- O **salão** é onde o cliente senta, olha o cardápio e faz o pedido. É a única parte que ele vê.
- A **cozinha** recebe o pedido, confere se pode ser feito, prepara e devolve o prato. O cliente não entra nela.
- A **despensa** guarda os ingredientes. Só a cozinha entra na despensa.

O sistema tem as mesmas três partes, com outros nomes:

| Na lanchonete | No sistema | Pasta | O que faz |
|---|---|---|---|
| Salão | **Frontend** (o app, as telas) | `frontend/` | Mostra as telas no celular ou no computador e envia os pedidos da pessoa. |
| Cozinha | **Backend**, também chamado de **API** (o servidor) | `API/` | Recebe os pedidos, confere quem está pedindo e se pode, aplica as regras e responde. |
| Despensa | **Banco de dados** | `API/banco_de_dados/` | Guarda tudo de forma organizada: contas, anúncios, pedidos, finanças. |

Um exemplo do caminho completo. Quando alguém abre a vitrine:

```
  Celular da pessoa                 Servidor (API)                Banco de dados
  ┌────────────────┐   "quais os    ┌────────────────┐  "me dê os  ┌────────────────┐
  │   Frontend     │   anúncios de  │  confere,      │  anúncios   │  procura nas   │
  │   (as telas)   │ ─────────────► │  aplica regras │ ──────────► │  tabelas       │
  │                │ ◄───────────── │  e monta a     │ ◄────────── │                │
  └────────────────┘   a lista      │  resposta      │  as linhas  └────────────────┘
                       pronta       └────────────────┘
```

Duas regras valem sempre:

- **O frontend nunca fala com o banco de dados.** Ele só fala com a API. É a cozinha que entra na despensa.
- **A API não confia no frontend.** Tudo o que chega é conferido de novo, porque quem está do outro lado pode não ser o app, e sim alguém mal-intencionado enviando pedidos falsos. A seção 6 explica como.

### O que faz o frontend

É o programa que roda **no aparelho de quem usa**, dentro do navegador. Ele desenha as telas, os botões e os formulários, guarda na memória o que a pessoa está fazendo (o carrinho, por exemplo) e conversa com a API. Ele não guarda nada de forma definitiva e não decide nada importante: se o frontend disser "este pedido custa R$ 1,00", quem decide o preço de verdade é a API.

### O que faz a API

É o programa que roda **no servidor**, longe do aparelho da pessoa. A sigla API quer dizer "interface de programação de aplicações": um conjunto de pedidos que um programa aceita de outro. É ela que cria contas, confere senhas, grava anúncios, calcula o total de um pedido, gera o código Pix, calcula os repasses de um grupo e decide quem pode ver o quê.

### O que faz o banco de dados

Guarda as informações em **tabelas**, parecidas com planilhas: uma tabela de usuários, uma de anúncios, uma de compras, e assim por diante. Cada linha é um registro (uma pessoa, um anúncio) e cada coluna é um dado desse registro (nome, preço). O programa de banco de dados usado aqui é o **PostgreSQL**, que é gratuito e muito usado.

---

## 2. Docker: imagem, contêiner e a rede entre eles

### O problema que o Docker resolve

Para o sistema funcionar, o computador precisa ter instalados vários programas, cada um numa versão certa: o Node.js, o PostgreSQL, dezenas de bibliotecas. Instalar tudo à mão dá trabalho, e é comum funcionar no computador de uma pessoa e não funcionar no de outra, por uma diferença pequena de versão.

O **Docker** resolve isso empacotando cada parte do sistema junto com tudo de que ela precisa.

### O que é uma imagem

Uma **imagem** é um pacote fechado e pronto, que contém um programa e tudo o que ele precisa para rodar: as bibliotecas, as configurações, os arquivos. Pense numa **receita com os ingredientes já separados e medidos**. A imagem não está "rodando": é só o pacote, parado, guardado no disco.

As imagens são descritas em arquivos chamados `Dockerfile`, que são a lista de passos para montar o pacote ("comece com o Node.js versão 22, copie estes arquivos, instale estas bibliotecas"). Neste repositório há um em `API/Dockerfile` e outro em `frontend/dockerfile_development/Dockerfile`. A imagem do banco de dados não é montada aqui: é baixada pronta (`postgres:18`).

### O que é um contêiner

Um **contêiner** é uma imagem **em execução**. Se a imagem é a receita com os ingredientes, o contêiner é o prato sendo preparado. A partir de uma mesma imagem dá para ligar vários contêineres, do mesmo jeito que uma receita serve para fazer vários pratos.

O contêiner se comporta como um pequeno computador isolado: tem os próprios arquivos, os próprios programas e o próprio endereço de rede. O que acontece dentro dele não bagunça o seu computador, e o que está instalado no seu computador não atrapalha o que roda dentro dele.

### Contêiner e máquina virtual

Antes dos contêineres, o jeito de isolar um programa era a **máquina virtual**: um computador inteiro simulado dentro do seu, com um sistema operacional completo próprio. Funciona, mas é pesado. Cada máquina virtual ocupa vários gigabytes, reserva uma fatia da memória só para ela e demora para ligar, porque precisa iniciar um sistema operacional inteiro.

O contêiner faz o mesmo isolamento de forma mais econômica. Em vez de simular um computador inteiro, ele **divide o núcleo do sistema operacional que já está rodando** e isola só o necessário: os arquivos, os programas e a rede.

| | Máquina virtual | Contêiner |
|---|---|---|
| O que carrega | Um sistema operacional inteiro | Só o programa e o que ele precisa |
| Tamanho típico | Gigabytes | Dezenas ou centenas de megabytes |
| Tempo para ligar | Dezenas de segundos ou minutos | Poucos segundos |
| Memória | Reserva uma fatia fixa | Usa só o que o programa precisa |

Uma comparação: a máquina virtual é uma **casa** para cada morador, com fundação, encanamento e telhado próprios. O contêiner é um **apartamento**: cada um tem a sua porta e a sua chave, mas a fundação e o encanamento do prédio são compartilhados. Por isso cabem muito mais apartamentos no mesmo terreno.

Por essa economia, hoje os contêineres são usados em muitas situações em que antes se usava uma máquina virtual. As máquinas virtuais continuam existindo e sendo úteis. Um detalhe: no Windows e no Mac, o Docker Desktop usa por baixo uma pequena máquina virtual com Linux, porque os contêineres deste sistema são de Linux. Você não precisa cuidar dela.

### Os três contêineres deste sistema

O arquivo `compose.yaml`, na raiz do repositório, é a lista do que o Docker deve ligar. Ele descreve três contêineres, um para cada parte da seção 1. É como se fossem **três computadores separados**:

| Contêiner | O que roda dentro | "Porta" |
|---|---|---|
| `frontend` | O app (as telas) | 5173 |
| `api` | O servidor | 3000 |
| `database` | O banco de dados PostgreSQL | 5432 |

A **porta** é um número que identifica um programa dentro de um computador. Um computador é como um prédio com um endereço só, e a porta é o número do apartamento. Por isso o app abre em `http://localhost:5173` (`localhost` quer dizer "este computador") e a API responde em `http://localhost:3000`.

Um único comando, `docker compose up`, lê o `compose.yaml` e liga os três.

### A rede virtual entre os contêineres

Três computadores separados só servem se conseguirem conversar. O `compose.yaml` também pede ao Docker para criar **redes virtuais**: redes que existem só dentro do seu computador e ligam os contêineres entre si, como se houvesse cabos entre eles.

Neste sistema são três redes pequenas, e não uma só, de propósito:

```
   ┌───────────┐  network_API   ┌───────────┐  network_postgres  ┌───────────┐
   │ frontend  │ ◄────────────► │    api    │ ◄────────────────► │ database  │
   └───────────┘                └───────────┘                    └───────────┘
```

- `network_API` liga o `frontend` à `api`.
- `network_postgres` liga a `api` ao `database`.
- `network_frontend` é só do `frontend`.

Repare que **não existe rede entre o `frontend` e o `database`**. É a regra da seção 1 ("o frontend nunca fala com o banco") garantida pela própria rede: mesmo que alguém invadisse o contêiner do frontend, não haveria caminho dali até o banco.

Dentro dessas redes, um contêiner chama o outro pelo nome. A API encontra o banco no endereço `database`, que é o nome do contêiner, sem precisar saber nenhum número.

### Onde os dados ficam guardados

Um contêiner pode ser apagado e recriado a qualquer momento. Para os dados do banco não sumirem junto, o `compose.yaml` cria um **volume**: uma pasta que fica fora do contêiner, guardada pelo Docker. Desligar e religar o sistema não apaga nada. Os dados só somem se alguém pedir para apagar o volume (por exemplo, com `docker compose down --volumes`).

---

## 3. As linguagens: JavaScript, Node.js e TypeScript

### Uma breve história do JavaScript

Uma **linguagem de programação** é um jeito de escrever instruções que o computador sabe seguir.

O **JavaScript** foi criado em 1995 para uma finalidade pequena: rodar **dentro do navegador**, no computador de quem visita um site, para dar vida às páginas. Coisas como mostrar um aviso quando um formulário está incompleto, ou abrir um menu ao clicar. Durante muitos anos foi só isso: uma linguagem que só existia dentro do navegador. O programa do servidor, do outro lado, tinha de ser escrito em outra linguagem.

### O que o Node.js faz

Em 2009 surgiu o **Node.js**. Ele pegou o "motor" que executa JavaScript dentro do navegador Chrome e o colocou para funcionar **fora do navegador**, direto no computador. Com isso, o JavaScript passou a poder ler arquivos, conversar com bancos de dados e atender pedidos pela rede. Ou seja, passou a poder ser usado para escrever o **servidor**.

O Node.js, então, é o programa que **executa código JavaScript fora do navegador**. Neste sistema, é ele que roda a API dentro do contêiner `api`.

A grande vantagem: o app e o servidor passam a ser escritos na **mesma linguagem**. Quem aprende uma parte consegue ler a outra.

Junto com o Node.js vem a ideia de **pacote**: um pedaço de código que outra pessoa escreveu e publicou para qualquer um usar. Em vez de escrever do zero o envio de e-mails, usa-se um pacote que já faz isso. A lista de pacotes de cada parte fica nos arquivos `package.json`, e o programa que os baixa aqui é o **pnpm**.

### O que é o TypeScript

O JavaScript é permissivo. Ele deixa, por exemplo, somar um número com um texto sem reclamar, e o erro só aparece quando o programa já está rodando, às vezes na frente do cliente.

O **TypeScript** é o JavaScript com uma camada a mais: os **tipos**. Um tipo é uma etiqueta que diz o que cada dado é: "isto é um número", "isto é um texto", "isto é um anúncio, que tem nome, preço e unidade". Com as etiquetas, o computador consegue conferir o código **antes** de ele rodar e avisar dos enganos.

Um exemplo:

```ts
// JavaScript: aceita, e o erro só aparece depois.
function total(preco, quantidade) {
  return preco * quantidade
}
total("dez", 2)   // devolve um resultado sem sentido

// TypeScript: as etiquetas ": number" dizem que os dois são números.
function total(preco: number, quantidade: number): number {
  return preco * quantidade
}
total("dez", 2)   // o editor avisa na hora: "dez" não é um número
```

Três coisas para guardar:

- Todo JavaScript válido é TypeScript válido. O TypeScript só acrescenta.
- O navegador e o Node.js não entendem TypeScript. Antes de rodar, o código passa por uma **compilação**: uma tradução automática que confere os tipos, tira as etiquetas e gera JavaScript comum.
- Os arquivos de TypeScript terminam em `.ts`. Neste sistema, a API e o frontend são escritos em TypeScript.

---

## 4. O frontend: Vue, Naive UI e Vite

### O que é um framework

Construir um app começando do zero é como construir uma casa fabricando cada tijolo. Um **framework** é uma **estrutura pronta**: já traz as fundações, as paredes principais e um jeito definido de organizar os cômodos. Quem programa preenche a estrutura com o que é próprio do seu sistema.

A diferença para uma **biblioteca**: a biblioteca é uma caixa de ferramentas que você pega quando quer; o framework é a planta da casa, que decide como o conjunto se organiza.

### Vue.js

O framework do frontend é o **Vue.js** (pronuncia-se "viu"), versão 3. Ele resolve o problema central de um app: manter a tela em dia com os dados. Quando o carrinho ganha um item, o número no ícone do carrinho muda sozinho, sem que seja preciso escrever "agora apague o número antigo e desenhe o novo".

No Vue, a tela é montada com **componentes**: peças que se encaixam, como blocos de montar. O cartão de um produto é um componente; a vitrine usa esse mesmo cartão muitas vezes. Cada componente fica num arquivo terminado em `.vue`, que junta três coisas: a aparência (o que aparece), o comportamento (o que acontece ao clicar) e o estilo (cores e tamanhos).

Onde ficam as coisas em `frontend/src/`:

| Pasta ou arquivo | O que tem |
|---|---|
| `views/` | As telas inteiras (a vitrine, o perfil, as vendas). |
| `components/` | As peças reutilizadas pelas telas (o cartão de produto, o menu). |
| `stores/` | A "memória" do app enquanto está aberto: quem está logado, o carrinho. Usa uma biblioteca chamada Pinia. |
| `router.ts` | O mapa de endereços: diz qual tela abre em cada endereço. |
| `legal/` | Os textos dos Termos de Uso e da Política de Privacidade. |

### Naive UI

A **Naive UI** é uma **biblioteca de componentes visuais** para o Vue: botões, campos de formulário, janelas, calendários, carrosséis de fotos, todos já prontos e com a mesma aparência. Ela foi escolhida para este sistema porque, na avaliação de quem o construiu, é muito mais bonita que as outras. Usar uma biblioteca assim poupa o trabalho de desenhar cada botão e mantém o app com a mesma cara em todas as telas.

### O que o Vite faz

O navegador não entende arquivos `.vue` nem TypeScript. Alguém precisa transformar o código do projeto em algo que o navegador entenda. Esse é o trabalho do **Vite** (pronuncia-se "vit"), que faz duas coisas:

- **Durante o desenvolvimento,** ele é um pequeno servidor (o da porta 5173) que entrega o app ao navegador e fica de olho nos arquivos. Quando você salva uma mudança, a tela se atualiza sozinha em menos de um segundo, sem recarregar a página.
- **Na hora de publicar,** ele junta as centenas de arquivos do projeto em poucos arquivos pequenos e otimizados, para o app abrir depressa no celular de quem usa.

O Vite também é quem coloca dentro do app as variáveis de ambiente que começam com `VITE_` (seção 8).

---

## 5. A API por dentro

A API é escrita em TypeScript, roda no Node.js e usa o **Express**, um framework para servidores. O Express cuida da parte repetitiva: receber um pedido pela rede, descobrir para qual função ele vai e devolver a resposta.

### O que é um endpoint

Um **endpoint** é um "guichê" da API: um endereço que atende um tipo de pedido. Cada endpoint é formado por duas coisas:

- um **verbo**, que diz a intenção: `GET` (quero ver), `POST` (quero criar), `PUT` (quero alterar), `DELETE` (quero apagar);
- um **caminho**, que diz sobre o quê: `/produtos`, `/auth/profile/nome`.

Assim, `GET /produtos` quer dizer "quero ver os anúncios", e `PUT /auth/profile/nome` quer dizer "quero alterar o meu nome".

### As camadas: do pedido até o banco

Dentro da API, um pedido passa por camadas, e cada camada tem uma única responsabilidade:

```
Pedido que chega
   │
   ▼
Middlewares   →  os porteiros: conferem e limpam o pedido antes de qualquer coisa
   │
   ▼
Controller    →  o atendente: entende o pedido e chama quem resolve
   │
   ▼
Service       →  o especialista: conhece as regras do negócio e decide
   │
   ▼
Prisma        →  o tradutor: conversa com o banco de dados
   │
   ▼
Banco de dados
```

Separar assim tem um motivo prático: cada regra mora num lugar só. Se a regra de cálculo do frete mudar, muda-se um service, e todos os endpoints que usam frete passam a seguir a regra nova.

### Middlewares: os porteiros

Um **middleware** é uma função que fica **no meio do caminho** entre o pedido chegar e ele ser atendido. Pense numa fila de porteiros, um depois do outro. Cada um olha o pedido, faz uma conferência e decide: deixa passar para o próximo, ou barra ali mesmo e devolve um erro.

Ficam em `API/src/middleware/`. Os principais:

| Arquivo | O que o porteiro confere |
|---|---|
| `sessionAuth.ts` | **Quem é você?** Confere se a pessoa está logada e descobre qual é a conta. |
| `validation.ts` e `validationPerfil.ts` | **O pedido está bem preenchido?** Conferem e limpam os dados que chegaram (seção 6). |
| `adminAuth.ts` | **Você tem permissão para isto?** Protege as áreas de moderação, segurança e administração. |
| `grupoContexto.ts` | **Você pode agir em nome deste grupo?** Confere a permissão da pessoa dentro do grupo. |
| `securityCheck.ts` | **Você está bloqueado?** Barra endereços e contas que foram bloqueados. |
| `threatDetection.ts` e `ipSpoofingDetection.ts` | **Isto parece um ataque?** Procuram sinais de comportamento suspeito. |
| `activityLogger.ts` | Não barra ninguém: **anota** o que cada pessoa logada fez, para auditoria. |
| `errorHandler.ts` | O último da fila: quando algo dá errado, transforma o erro numa resposta organizada. |

### Controllers: os atendentes

Um **controller** é a função que atende um endpoint. O trabalho dele é curto: pegar do pedido as informações necessárias (quem está pedindo, o que veio preenchido), chamar o service certo e devolver a resposta, com o código de sucesso ou de erro. Ele não contém regra de negócio.

Ficam em `API/src/controllers/`, um arquivo por assunto: `auth.controllers.ts` (entrar e sair), `marketplace.controllers.ts` (anúncios, carrinho, compras), `grupo.controllers.ts` (grupos), `federacao.controllers.ts` (federação), e assim por diante. São cerca de 40 arquivos.

### Services: os especialistas

Um **service** é onde moram as **regras do negócio**: as decisões que fazem deste sistema uma feirinha, e não outra coisa. "Um anúncio fora do horário de pedidos não aparece na vitrine." "O repasse de cada vendedora é o valor da venda menos a comissão do grupo." "Um pedido só pode ser cancelado enquanto não foi pago."

Ficam em `API/src/services/`, organizados em pastas por assunto. São cerca de 150 arquivos:

| Pasta | Assunto |
|---|---|
| `auth/` | Entrar, senhas, sessões, verificação em duas etapas. |
| `user/` | Conta, perfil, endereços, documentos de identidade. |
| `grupo/` | Grupos, participantes e permissões. |
| `atividade/`, `gasto/`, `producao/`, `produtoArtesanal/` | O caderno de produção e as finanças. |
| `marketplace/` | Anúncios, carrinho, compras, Pix, frete, repasses, mensalidade. |
| `federacao/` | A troca de catálogos com outras feirinhas. |
| `fiscal/` | Cadastro fiscal e notas. |
| `geo/` | Cidades, clima e risco ZARC. |
| `content/`, `social/` | Imagens, moderação, denúncias, seguir e bloquear. |
| `security/` | Painel de segurança, alertas, detecção de ameaças. |
| `infra/` | Envio de e-mails, avisos no celular, armazenamento de fotos, captcha. |

### Prisma: o tradutor

O banco de dados fala uma linguagem própria, chamada **SQL**. O **Prisma** é uma ferramenta que deixa o programa conversar com o banco **em TypeScript**, e traduz para SQL por baixo.

Em vez de escrever o SQL à mão:

```sql
SELECT * FROM usuario WHERE email = 'maria@exemplo.org';
```

o service escreve:

```ts
const pessoa = await prisma.usuario.findUnique({ where: { email: 'maria@exemplo.org' } })
```

O que se ganha com isso:

- **Menos erros.** O Prisma conhece as tabelas e as colunas. Se alguém escrever o nome de uma coluna que não existe, o TypeScript avisa antes de o programa rodar.
- **Mais segurança.** O Prisma separa o comando dos dados, o que protege contra um ataque clássico chamado injeção de SQL (seção 6).

O Prisma sabe como é o banco porque lê o arquivo `API/prisma/schema.prisma`, que descreve cada tabela. Um detalhe deste projeto: o Prisma é usado **só para consultar e gravar**. Quem cria as tabelas é um arquivo SQL (seção 7).

### Como os endpoints estão organizados

Todos os endpoints são declarados num único arquivo, `API/src/index.ts`. São algumas centenas de linhas parecidas com esta:

```ts
taskRouter.put('/auth/profile/nome', ...A, validateBody(updateNomeBody), updateNome);
```

Lendo da esquerda para a direita:

| Pedaço | O que quer dizer |
|---|---|
| `put` | O verbo: alterar. |
| `'/auth/profile/nome'` | O caminho: o nome do meu perfil. |
| `...A` | Os dois porteiros de quem está logado: um confere a sessão, o outro vigia sinais de ataque. |
| `validateBody(updateNomeBody)` | O porteiro que confere se o nome enviado é válido. |
| `updateNome` | O controller que atende, se todos os porteiros deixarem passar. |

Ter tudo num arquivo só permite ver de uma vez **quais porteiros protegem cada endpoint**. Os caminhos seguem uma convenção que já diz quem pode usar:

| O caminho começa com | Quem pode usar |
|---|---|
| `/auth/...` | Só quem está logado. |
| `/admin/...` | Só quem recebeu uma permissão de administração (moderação, segurança, termos, mensalidades). |
| Alguns poucos, como `/produtos` e `/register` | Qualquer pessoa, sem conta: a vitrine e o cadastro. |

---

## 6. Como a segurança é pensada nos endpoints

O princípio é um só: **a API nunca confia no que recebe**. Qualquer pessoa na internet pode enviar um pedido a um endpoint sem usar o app, escrevendo o que quiser nele. Então todo pedido é tratado como suspeito até passar pelas conferências.

As conferências são feitas em camadas. Se uma falhar, a seguinte ainda protege.

### Validação: o pedido tem o formato certo?

**Validar** é conferir se cada dado recebido é o que deveria ser. O preço é um número? É maior que zero? O e-mail tem cara de e-mail? O nome tem um tamanho razoável?

Neste sistema as regras de validação são escritas com uma biblioteca chamada **Joi**, em "esquemas": descrições do formato esperado de cada pedido. Um esquema diz, por exemplo, "o campo `nome` é um texto obrigatório de 2 a 100 letras". O middleware `validateBody` compara o pedido com o esquema e:

- se algo estiver fora do formato, **recusa o pedido** e devolve a lista dos problemas, antes de o controller sequer ser chamado;
- **joga fora os campos que o esquema não conhece**. Se alguém enviar, junto com o nome, um campo extra como "sou administrador: sim", esse campo é descartado e nunca chega às regras do sistema.

### Sanitização: tirar o que é perigoso

**Sanitizar** é limpar o dado: remover dele qualquer coisa que possa causar dano, mesmo que o formato esteja certo.

O exemplo clássico: alguém cadastra um anúncio e, no lugar da descrição, escreve um pequeno programa. Se o sistema guardasse aquilo e mostrasse a outras pessoas sem cuidado, o navegador delas poderia executar o programa, que roubaria a sessão delas. Esse ataque se chama **XSS**.

A defesa é limpar os textos na entrada. O middleware `sanitizeBody` roda em **todos** os pedidos, antes de qualquer endpoint, e há funções de limpeza específicas por tipo de dado (nome, endereço de perfil, preço, e-mail, telefone), todas em `API/src/middleware/validation.ts`.

### As outras camadas

| Camada | O que faz, em palavras simples |
|---|---|
| **Autenticação** | Confere quem a pessoa é. Ao entrar, a pessoa recebe um código de sessão, e cada pedido seguinte apresenta esse código. |
| **Autorização** | Confere se aquela pessoa pode fazer aquilo. Estar logada não basta: a Maria não pode editar o anúncio do José. |
| **Limite de pedidos** | Cada endereço e cada conta só pode fazer um certo número de pedidos por minuto. Isso atrapalha quem tenta adivinhar senhas ou derrubar o servidor por excesso de pedidos. |
| **Proteção contra injeção de SQL** | Injeção de SQL é enviar um comando de banco disfarçado de dado (por exemplo, no campo "nome"). Como o Prisma sempre separa o comando dos dados, o que a pessoa digitou é tratado só como texto, nunca como comando. |
| **Senhas** | Nenhuma senha é guardada como foi digitada. Guarda-se o resultado de um cálculo sem volta (um *hash*), de modo que nem quem tem acesso ao banco consegue ler as senhas. |
| **Detecção de ameaças e registro** | O sistema anota o que acontece e procura padrões suspeitos (muitas tentativas de senha, por exemplo), podendo bloquear sozinho e avisar no painel de segurança. |
| **Limite de tamanho** | Pedidos e arquivos acima de um certo tamanho são recusados. |

Para se aprofundar: [`GUIA_RACIOCINIO_SEGURANCA.md`](./GUIA_RACIOCINIO_SEGURANCA.md) explica como pensar segurança neste sistema, e [`SEGURANCA_HASH_SALT_PEPPER.md`](./SEGURANCA_HASH_SALT_PEPPER.md) explica como as senhas são protegidas.

---

## 7. O banco de dados e os seus três arquivos

O conjunto de tabelas de um banco, com as colunas de cada uma e as ligações entre elas, chama-se **esquema**. Na pasta `API/banco_de_dados/` há três tipos de arquivo que cuidam dele.

### O arquivo que recria o banco inteiro

`criacao_das_tabelas.sql` é a **receita completa do banco**. Rodado num banco vazio, ele cria todas as tabelas, as ligações entre elas e os dados de referência (as unidades de medida, por exemplo). É por isso que uma instalação nova fica pronta com um comando: o script de primeira instalação aplica esse arquivo.

Ele é a **fonte da verdade**: se houver dúvida sobre como o banco deve ser, vale o que está nele.

### Os arquivos de migração

Quando o sistema ganha uma função nova, o banco quase sempre precisa mudar: uma tabela nova, uma coluna a mais. Só que um banco que já está em uso tem dados dentro, e não dá para apagar tudo e recriar.

Para isso existe a **migração**: um arquivo pequeno com **só a mudança** ("acrescente a coluna X na tabela Y"). Aplicá-lo num banco em uso faz a alteração sem perder o que já estava guardado. Esses arquivos se chamam `migracao_<data>_<assunto>.sql`.

A regra do projeto: **toda mudança no banco gera um arquivo de migração e, no mesmo momento, atualiza o `criacao_das_tabelas.sql`**. Assim:

- quem já tem o sistema rodando aplica só a migração nova;
- quem instala do zero usa o `criacao_das_tabelas.sql`, que já nasce com tudo, e não precisa das migrações.

Dois scripts conferem que a regra foi seguida (seção 9): o `check-schema-sql.sh` e o `rebuild-db-from-schema.sh`.

### O arquivo dos diagramas

`tabelas_para_diagramas.sql` descreve o mesmo esquema num formato próprio para **desenhar**. Colado no site dbdiagram.io, ele vira um diagrama: cada tabela é uma caixa, e as linhas entre as caixas mostram as ligações (este pedido pertence a esta pessoa, este anúncio pertence a este grupo).

O diagrama pronto está aqui:

**https://dbdiagram.io/d/feirinha-top-68e72146d2b621e422f6c8d4**

É o jeito mais rápido de entender o sistema: as tabelas vêm coloridas por assunto, e cada coluna tem um comentário explicando o que guarda. Esse arquivo não é escrito à mão: o script `gerar-tabelas-para-diagramas.py` o gera a partir do banco.

---

## 8. Variáveis de ambiente e os arquivos `.env`

### O que é uma variável de ambiente

O mesmo programa precisa se comportar de jeitos diferentes em lugares diferentes. No seu computador, o endereço do app é `http://localhost:5173`; num servidor de verdade, é `https://sua-feirinha.org`. O código é o mesmo; o que muda é a **configuração**.

Uma **variável de ambiente** é uma configuração que fica **fora do código**: um nome e um valor que o programa lê ao ligar.

```
NOME_DA_FEIRINHA=Feirinha do Vale
```

Pense num formulário preenchido e entregue ao programa na hora em que ele começa a trabalhar: "o seu nome é este, o banco de dados fica neste endereço, a chave do serviço de e-mail é esta". Para mudar o comportamento, muda-se o formulário, sem tocar no código.

### Por que não escrever isso direto no código

Por dois motivos:

- **Cada instalação tem os seus valores.** Quem instalar a própria feirinha terá outro nome, outro endereço e outras chaves, sem precisar alterar o programa.
- **Segredos não podem ir para o repositório.** Senhas e chaves de serviços dão acesso a coisas de verdade (a conta de e-mail, o armazenamento de fotos). O código deste projeto é público; se as chaves estivessem nele, qualquer pessoa poderia usá-las.

### Os arquivos deste sistema

Um arquivo `.env` é um arquivo de texto com uma variável por linha.

| Arquivo | O que é |
|---|---|
| `API/exemplo.env.docker` | O **modelo** da configuração do servidor. Tem todas as variáveis, com a explicação de cada uma e o endereço do site onde o valor é obtido, mas **sem segredos**. Está no repositório. |
| `API/.env.docker` | A configuração **de verdade** do servidor, com as suas chaves. Você cria copiando o modelo. **Não vai para o repositório.** |
| `frontend/exemplo.env.docker` | O modelo da configuração do app. |
| `frontend/.env.docker` | A configuração de verdade do app. |
| `API/secrets/db-password.txt` | A senha do banco de dados, sozinha num arquivo. Também não vai para o repositório. |

O que impede os arquivos de verdade de irem para o repositório é o `.gitignore`: uma lista de arquivos que o git deve ignorar.

O `compose.yaml` é quem entrega cada arquivo ao contêiner certo, ao ligá-lo. Por isso, depois de editar um `.env`, é preciso **recriar o contêiner**: ele só lê o arquivo ao nascer.

### Um cuidado: o que começa com `VITE_`

O frontend roda no aparelho de quem usa. Tudo o que está nele pode ser lido por essa pessoa. Por isso há uma regra: só as variáveis cujo nome começa com `VITE_` são colocadas dentro do app, e **nenhuma delas pode ser segredo**. O endereço da API pode ir (`VITE_API_URL`); a senha do banco, nunca. Os segredos ficam todos em `API/.env.docker`, que só o servidor lê.

---

## 9. Os scripts

Um **script** é um arquivo com uma sequência de comandos para o computador executar sozinho, na ordem. Serve para duas coisas: **não repetir à mão** uma tarefa de vários passos e **não errar** nenhum deles. Em vez de digitar vinte comandos toda vez que for ligar o sistema, roda-se um script que digita os vinte.

Os terminados em `.sh` são comandos de terminal; os terminados em `.ts` e `.js` são pequenos programas em TypeScript e JavaScript; os terminados em `.py` são em Python, outra linguagem.

### Na pasta `scripts/` (ligar e desligar o sistema)

| Script | O que faz |
|---|---|
| `subir.sh` | Põe o sistema no ar, na primeira vez (logo depois de baixar o código) e em todas as seguintes: confere o Docker, prepara a senha do banco, cria as tabelas se o banco está vazio e liga tudo. |
| `federacao-dev.sh` | Liga duas feirinhas de uma vez (a sua e uma de exemplo), já trocando anúncios entre si, com ou sem túneis. Também desliga (`parar`) e mostra o estado (`estado`). |
| `security/audit-deps.sh` | Confere se algum dos pacotes usados pelo sistema tem falha de segurança conhecida. |

### Na pasta `API/scripts/`

**Banco de dados**

| Script | O que faz |
|---|---|
| `rebuild-db-from-schema.sh` | Recria o banco a partir do `criacao_das_tabelas.sql` **mantendo os dados**. Serve de prova de que esse arquivo está em dia: se faltar alguma coisa nele, o script percebe e desfaz tudo. |
| `check-schema-sql.sh` | Confere se o `criacao_das_tabelas.sql` e o `schema.prisma` descrevem o mesmo banco. |
| `gerar-tabelas-para-diagramas.py` | Gera o `tabelas_para_diagramas.sql`, o arquivo dos diagramas, a partir do banco. |
| `backup-db.sh` | Faz uma cópia de segurança do banco. |
| `testar-restauracao-backup.sh` | Prova que a cópia de segurança funciona: restaura num banco separado e compara com o banco em uso. |
| `pretest.sh` | Prepara o banco de testes. Roda sozinho antes dos testes automáticos. |

**Acessos e contas**

| Script | O que faz |
|---|---|
| `grant-moderacao.ts` | Dá a uma conta a permissão de moderar (aprovar vendedoras, cuidar de denúncias). |
| `grant-seguranca.ts` | Dá a permissão de ver o painel de segurança. |
| `grant-legal.ts` | Dá a permissão de publicar os Termos de Uso e a Política de Privacidade. |
| `grant-mensalidades.ts` | Dá a permissão de cuidar da cobrança das mensalidades. |
| `create-admin.ts` | Cria a primeira conta de administração. |
| `criar-conta-teste.ts` | Cria uma conta de teste pronta para entrar. |
| `reset-password.ts` | Troca a senha de uma conta. |

**Dados de exemplo (seeds).** *Seed* quer dizer "semente": um script que planta dados de mentira no banco, para o sistema não começar vazio e dar para testar.

| Script | O que faz |
|---|---|
| `seed-marketplace.ts` | O principal: cria contas, anúncios, grupos, pedidos e finanças de exemplo. |
| `seed-acessos-teste.ts` | Cria uma conta para cada tipo de permissão dentro de um grupo, para testar o que cada uma pode fazer. |
| `seed-migracao-grupo.ts` | Prepara o cenário de uma pessoa que vendia sozinha e passa a vender por um grupo. |
| `seed-security-data.ts` | Enche o painel de segurança com 30 dias de dados de exemplo. |
| `seed-historico-alertas.ts` | Cria um exemplo de cada tipo de alerta de segurança. |
| `seed-fiscal-smoke.ts` e `smoke-fiscal-api.py` | Preparam e executam um teste rápido da parte fiscal. |

**Dados de referência**

| Script | O que faz |
|---|---|
| `import-municipios.ts` | Carrega a lista de municípios do Brasil, a partir dos dados públicos do IBGE. |
| `import-zarc.ts` e `refresh-zarc.sh` | Carregam e atualizam os dados do risco ZARC, do Ministério da Agricultura. |

**Conferências e manutenção**

| Script | O que faz |
|---|---|
| `conferir-chaves.sh` e `conferir-chaves.js` | Depois de trocar uma chave no `.env`, conferem se cada serviço externo aceita a chave nova. |
| `conferir-financas.ts` | Prova que as contas de vendas, repasses e finanças de um grupo fecham. |
| `migrar-objetos-privados.ts` | Tarefa feita uma vez: moveu documentos e comprovantes para um armazenamento privado. |
| `migrate-images-to-spaces.js` | Tarefa feita uma vez: moveu as fotos do disco para o armazenamento na nuvem. |
| `unificar-aparelhos.js` | Tarefa feita uma vez: juntou registros repetidos de um mesmo aparelho. |

---

## 10. Pequeno dicionário

| Palavra | Em uma frase |
|---|---|
| **API** | O programa do servidor, que recebe os pedidos do app e responde. |
| **Backend** | Tudo o que roda no servidor, longe do aparelho da pessoa. Aqui, a API e o banco. |
| **Banco de dados** | O programa que guarda as informações em tabelas. |
| **Biblioteca** | Código pronto, escrito por outras pessoas, que se usa quando precisa. |
| **Compilar** | Traduzir o código de uma forma para outra (aqui, de TypeScript para JavaScript). |
| **Componente** | Uma peça de tela reutilizável, como o cartão de um produto. |
| **Contêiner** | Uma imagem em execução: um pequeno computador isolado. |
| **Controller** | A função que atende um endpoint e chama o service certo. |
| **Docker** | O programa que cria e liga os contêineres. |
| **Endpoint** | Um "guichê" da API: um verbo e um caminho que atendem um tipo de pedido. |
| **Esquema** | O desenho do banco: quais tabelas existem e como se ligam. |
| **Framework** | Uma estrutura pronta que organiza o programa inteiro. |
| **Frontend** | O app: o que roda no aparelho da pessoa e mostra as telas. |
| **Imagem** | O pacote fechado com um programa e tudo de que ele precisa. |
| **Middleware** | Um "porteiro": confere o pedido antes de ele ser atendido. |
| **Migração** | Um arquivo com uma mudança no banco, aplicável sem perder dados. |
| **Node.js** | O programa que executa JavaScript fora do navegador. |
| **Porta** | O número que identifica um programa dentro de um computador. |
| **Prisma** | A ferramenta que traduz o TypeScript para a linguagem do banco. |
| **Sanitizar** | Limpar um dado, tirando o que pode causar dano. |
| **Script** | Uma sequência de comandos guardada num arquivo. |
| **Service** | Onde moram as regras do negócio. |
| **SQL** | A linguagem dos bancos de dados. |
| **Tipo** | A etiqueta que diz o que um dado é (número, texto…). |
| **Túnel** | Uma passagem da internet até o seu computador, que dá a ele um endereço público temporário. |
| **Validar** | Conferir se um dado tem o formato esperado. |
| **Variável de ambiente** | Uma configuração que fica fora do código. |
| **Volume** | A pasta, fora do contêiner, onde os dados do banco ficam guardados. |

## Para continuar

- Rodar o sistema na sua máquina: o [`README.md`](../README.md) da raiz, seção "Como rodar na sua máquina".
- A arquitetura em versão técnica e resumida: [`ARCHITECTURE.md`](./ARCHITECTURE.md).
- O sistema explicado pelo que ele faz, e não por como é feito: [`EXPLICADOR_GERAL_DO_SISTEMA.md`](./EXPLICADOR_GERAL_DO_SISTEMA.md).
