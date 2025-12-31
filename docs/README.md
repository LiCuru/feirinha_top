## Bem Vind@ !

**Feirinha da Esquina** - Este projeto está estruturado como um monorepo contendo a API, o frontend e docs (documentação). O arquivo `compose.yaml` é para o Docker.

O Docker roda o front, o back e o banco de dados já comunicando os 3 uns com os outros :shamrock:

**Última Atualização**: 31 de Dez 2025

```
|- 📁 feirinha_da_esquina
  |-------- ⚓ compose.yaml
  |-------- 📁 API
  |-------- 📁 frontend
  |-------- 📁 docs
```

## Estado atual do desenvolvimento do repo (31 DEZ 2025)

Este README ainda não está pronto.

### Últimos meses (31 DEZ 2025)

Recentemente, nos últimos meses, foquei no desenvolvimento de muitas funcionalidades relacionadas à segurança na API e no banco de dados. Com isso, o front tem muitos ruídos de comunicação com o back. Atualmente, front não sai da tela de login.

### Últimas semanas (31 DEZ 2025)

Mais recentemente, últimas semanas, fiz muitas alterações no banco de dados e a API não atualizou de acordo ainda.

### Documentação


  #### Banco de dados
  O diagrama do banco de dados pode ser consultado em https://dbdiagram.io/d/68e72146d2b621e422f6c8d4

  #### feirinha_da_esquina/docs
  Contém instruções para deploy pelo github actions.

  #### feirinha_da_esquina/API/docs
  Contém documentação extensiva dos incrementos do código gerada via IA. Lendo esses arquivos é possível perceber que uma revisão do sistema e uma documentação mais organizada é tarefa de um futuro próximo.

## Como rodar o projeto (31 DEZ 2025)
'Como rodar o projeto' está desatualizado. Essas instruções não vão fazer o projeto rodar porque ainda não tem instrução para os 2 arquivos `.env` necessários.

#### Passo 1
Clone o projeto:

Para HTTPS:
```
git clone https://github.com/LiCuru/feirinha_da_esquina.git
```

Para SSH
```
git clone git@github.com:LiCuru/feirinha_da_esquina.git
```

#### Passo 2 - Criação do aquivo secret

Depois de clonar, você vai precisar criar um arquivo `feirinha_da_esquina/API/secrets/db-password.txt`. Dentro desse arquivo, coloque a senha do banco de dados. O arquivo `feirinha_da_esquina/API/secrets/db-password.txt` é solicitado pelo docker no final do arquivo `compose.yaml`

#### Passo 3 - Criação do API/.env
Preencha o arquivo `feirinha_da_esquina/API/.env.docker`
Preencha o arquivo `feirinha_da_esquina/API/.env.test`
(31 DEZ 2025 - vou botar um exemplo de cada um desses arquivos .env desse com instruções para preencher)

#### Passo 4 - Senha do banco de dados no arquivo .env
Bote a senha criada no arquivo `API/secrets/db-password.txt` na URL que acessa o banco de dados no `API/env.test`
(31 DEZ 2025 - Vou botar um arquivo.env com instruções para preencher

#### Passo 5 - Rode o projeto com Docker
Vá na pasta `feirinha_da_esquina` e rode:

`docker compose up`.


#### Passo 6 - Preencha o banco de dados ecde_db
Acesse o conteiner do banco de dados:

`docker exec -it database psql -U ecde_user -d ecde_db`

Rode o script SQL do arquivo:

`API/banco_de_dados/criacao_das_tabelas.sql`


Saia do Postgres:

`\q`

#### Passo 7 - Acesse o sistema
Acesse [localhost:5173](http://localhost:5173/) para acessar o front (que não está conversando com o back hoje 24/12/2025). É para estar funcionando.
O terminal onde você rodou `docker compose up` tem uns logs do container que roda a API
