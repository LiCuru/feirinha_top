## Bem vindo/a!

> HISTÓRICO (revisado 2026-09-11): este documento descreve o teste técnico de origem do frontend (`dicoi_teste_frontend`, sem login, `npm`); o estado atual (Vue 3 + Pinia + Naive UI, 27 views roteadas, 13 stores, pnpm workspace, `VITE_API_URL` em `.env.development`) está em `docs/ARCHITECTURE.md`, `frontend/SETUP_DEV_ENV.md` e `ONBOARDING.md`.

Este repositório é o frontend do teste solicitado.

Ele foi escrito em typescript, com [Pinia](https://pinia.vuejs.org/) e com a biblioteca de componentes de interface de usuário [Naive UI](https://www.naiveui.com/en-US/os-theme).


### Porque typescript
Como já explicado no repositório do back end, da API, typescript melhora a experiência do desenvolvedor e faz com que bugs sejam encontrados antes do código rodar. Também deixa o código mais organizado e mais rápido e simples de compreender.

### Porque pinia
Pinia torna o gerenciamento dos estados muito mais simples, ficando fácil de compartilhar estado de um componente para outro com menos verbosidade. Ele também facilita a compreensão do código com os estados, e a organização do código.

### Porque Naive UI?
Ao pesquisar várias bibliotecas de interface de usuário para VueJS, a Naive UI tinha alguns diferenciais muito relevantes:
 - tem opção com typescript
 - tem uma grande variedade componentes (mais do que outras bibliotecas)
 - o código é muito disponível para edição, você copia e cola, e edita dentro do seu projeto
 - tem dark theme, visão de tela escura
 - os componentes são muito bonitos

### Para rodar o projeto:
 - 1 - clone o projeto do front-end:
   - `git clone https://github.com/LiCuru/dicoi_teste_frontend.git`
 - 2 - vá para o diretório do projeto, instale as dependências:
   - `cd dicoi_teste_frontend`
   - `npm install`
 - 3 - se você usa VsCode, acesse os arquivos do projeto:
   - `code .`
 - 4 - altere a variável de ambiente `ENDERECO_DE_REDE_DA_API` no arquivo `src/environment/environment.ts` com o endereço de rede da API. Isso é importante porque "localhost" não é acessível do celular, quando o celular está conectado ao WIFI de onde o servidor da API está rodando. Para que as requisições HTTP funcionem quando o front é acessado por um celular, é necessário definir o destino da requisição com o endereço da rede, e não "localhost".
 - 5 - rode o projeto com `-- --host` para acessar o endereço de rede do front end :slightly_smiling_face: :
   - `npm run dev -- --host`

### Sobre a experiência de usuário
No projeto, é possível:
 - listar os produtos por usuário
 - editar um produto
 - deletar um produto
 - adicionar um produto
 - dar upload de fotos por produto
 - deletar foto
 - visualizar todos os produtos e suas fotos para venda.

O sistema emula uma área logada onde um usuário adiciona seus próprios produtos para venda, e visualiza todos os produtos de todos os usuários que estão à venda.
Não deu tempo de fazer o sistema de login, que seria feito com JWT.
