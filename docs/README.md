## Bem Vind@ ao projeto Feirinha da Esquina !

**Última Atualização**: 21 JAN 2026

## Como contribuir
Vá em Projects aqui neste repositório mesmo:

<img width="126" height="43" alt="projects-github" src="https://github.com/user-attachments/assets/f7496240-7474-4907-9037-9e5e07a5e883" />

e acesse o projeto Feirinha da Esquina.

Lá você ficará sabendo o que está sendo trabalhado atualmente, e o contexto do que precisa ser feito.


## Estrutura das pastas e do projeto

Este projeto está estruturado como um monorepo contendo a API, o frontend e docs (documentação).


```
|- 📁 feirinha_da_esquina
  |-------- ⚓ compose.yaml
  |-------- 📁 API
  |-------- 📁 frontend
  |-------- 📁 docs
```


**Banco de Dados** - PostgreSQL

**API** - node.js com typescript

**frontend** - Vuejs com typescript

## Docker e os containers

O arquivo `compose.yaml` é para a configuração do Docker, para que o frontend, o backend e o banco de dados ambos rodem e se comuniquem. :shamrock:.

Neste projeto, o Docker roda 3 contêineres:
 - um para a API. Chamado de `api`
 - um para o frontend. Chamado de `frontend`
 - um para o banco de dados. Chamado de `database`

## Como funciona o Docker e os containers

Cada container roda um sistema operacional, que oferece as bases para que cada aplicação rode. Além de rodarem, as aplicações precisam se comunicar entre si. O Docker também faz essa rede, chamada de docker networking.

Sobre a criação de cada Docker image:
- Em cada uma das pastas `API` e  `frontend`, existe o arquivo `Dockerfile`. O Dockerfile configura a geração da **imagem** do container, chamada de Docker image. A Docker image contém todas bibliotecas, dependências, and arquivos para rodar no container. 
- para o banco de dados, a imagem já veio pré pronta, e não foi necessário construir um Dockerfile.



## Arquitetura da API
Repare que a pasta API/src tem a seguinte estrutura:

```
|- 📁 API/src
  |-------- 📁 controllers
  |-------- 📁 generated
  |-------- 📁 middleware
  |-------- 📁 services
  |-------- 📁 types
  |-------- 📁 utils
```

As pastas `API/src/middleware` , `API/src/services` a `API/src/controllers` refletem a arquitetura de middleware, services e controllers.
Para entender essa arquitetura, acesse o arquivo [/API/ARCHITECTURE_EXPLAINED.md](https://github.com/LiCuru/feirinha_da_esquina/blob/main/API/ARCHITECTURE_EXPLAINED.md) que explica bem como que essa arquitetura funciona.

A pasta `API/src/generated` é uma pasta gerada automaticamente pelo Prisma (um ORM que acessa o banco de dados na API)

A pasta `API/src/types` contém uma declaração de tipo no typescript utilizada pelo Sight Engine. O Sight Engine é um serviço utilizado para monitorar via IA as imagens uploaded no sistema, evitando uploads de imagens ofensivas.

A pasta `API/src/utils` será eliminada via refatoração (22 JAN 2026). Um código utilizado na API deve estar ou na pasta controllers, ou na middleware, ou na services.

## Estado atual do desenvolvimento do repo

**Últimos meses** (31 DEZ 2025)

Recentemente, nos últimos meses, foquei no desenvolvimento de muitas funcionalidades relacionadas à segurança na API e no banco de dados. Com isso, o front tem muitos ruídos de comunicação com o back. Atualmente, o front não sai da tela de login.



**Últimas semanas** (31 DEZ 2025)

Mais recentemente, nas últimas semanas, fiz muitas alterações na estrutura das tabelas banco de dados. A API ainda não foi completamente atualizada desde então. (22 JAN 2026)

## Documentação
**Banco de dados**
O diagrama do banco de dados pode ser consultado em https://dbdiagram.io/d/68e72146d2b621e422f6c8d4



**feirinha_da_esquina/docs**
Contém instruções para deploy pelo github actions. Mas suspendi os deploys devido ao custo e ao fato de estar refazendo o sistema de autenticação e login. Não tem deploy nem para testes e nem para produção no momento.



**feirinha_da_esquina/API/docs**
Contém documentação extensiva dos incrementos do código gerada via IA. Lendo esses arquivos é possível perceber que uma revisão do sistema e uma documentação mais organizada é tarefa de um futuro próximo.

**feirinha_da_esquina/API**
Contém explicações do andamento dos últimos desenvolvimentos gerados pela IA.




## Como rodar o projeto
<a name="como-rodar-o-projeto"></a>


### Passo 1
Clone o projeto:

Se quiser HTTPS:
```
git clone https://github.com/LiCuru/feirinha_da_esquina.git
```

Se quiser SSH:
```
git clone git@github.com:LiCuru/feirinha_da_esquina.git
```



### Passo 2 - Criação do aquivo secret

Depois de clonar, você vai precisar criar um arquivo `feirinha_da_esquina/API/secrets/db-password.txt`.

Dentro desse arquivo, coloque a senha do banco de dados.

(O arquivo `feirinha_da_esquina/API/secrets/db-password.txt` é solicitado pelo docker no final do arquivo `compose.yaml`)



### Passo 3 - Edite os API/exemplo.env.*

Edite o arquivo `feirinha_da_esquina/API/exemplo.env.docker` e renomeie o arquivo `exemplo.env.docker` para `.env.docker`

Edite o arquivo `feirinha_da_esquina/API/exemplo.env.test` e renomeie o arquivo `exemplo.env.test` para  `.env.test`



### Passo 4 - Rode o projeto com Docker
Vá na pasta `feirinha_da_esquina` e rode:

`docker compose up`



### Passo 5 - Acesse o banco de dados e crie as tabelas
Acesse o banco de dados no container `database`:

`docker exec -it database psql -U ecde_user -d ecde_db`

Rode o script SQL do arquivo:

`API/banco_de_dados/criacao_das_tabelas.sql`


Saia do Postgres:

`\q`



### Passo 6 - Acesse o frontend e o backend
**O front:** Acesse [localhost:5173](http://localhost:5173/) para acessar o front, que hoje não sai da tela de login. Mesmo assim, é para estar rodando no docker.

**O back:** O terminal onde você rodou `docker compose up` tem uns logs do container que roda a API
