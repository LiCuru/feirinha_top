## Bem Vind@ !

**Feirinha da Esquina** - Este projeto está estruturado como um monorepo contendo tanto a API quanto o frontend. :shamrock:

**Última Atualização**: 24 de Dez 2025

```
|- 📁 feirinha_da_esquina
  |-------- ⚓ compose.yaml
  |-------- 📁 API
  |-------- 📁 frontend
  |-------- 📁 docs
```

## Estado atual do desenvolvimento do repo

Este README ainda não está pronto. Ainda não finalizei as instruções de como rodar o projeto (24/12/2025)

Recentemente (últimos meses) foquei no desenvolvimento de muitas funcionalidades relacionadas à segurança na API e no banco de dados. Com isso, o front não está conversando com o back mais.

Mais recentemente (essa semana) fiz muitas alterações no banco de dados e ainda não fiz update na API. O diagrama do banco de dados pode ser consultado em https://dbdiagram.io/d/68e72146d2b621e422f6c8d4

Documentação sobre como é a API estão na pasta API/docs. Vou fazer um update no outro readme.md que apresenta a estrutura da API, que é o `API/docs/README.md`

Além disso eu estou apagando arquivos desnecessários esses dias (24/dez/2025).

## Como rodar o projeto
Hoje, 24 DEZ 2025, ainda não finalizei as instruções de como rodar o projeto. Essas instruções não estão completas e não vão fazer o projeto rodar direito

#### Passo 1
Clone o projeto.

#### Passo 2 - Criação do aquivo secret
Depois de clonar, cocê vai precisar criar um arquivo `API/secrets/db-password.txt` (que é consultado pelo docker no final do arquivo `compose.yaml`). Dentro desse arquivo, coloque a senha do banco de dados

#### Passo 3 - Criação do API/.env
Vou por um `API/exemplo.env` com alguns dados que precisam ser preenchidos.

#### Passo 4 - Senha do banco de dados no .env
Bote a senha criada no arquivo `API/secrets/db-password.txt` na URL que acessa o banco de dados no `API/exemplo.env`

#### Passo 5 - Rode com docker
Vá na pasta `feirinha_da_esquina` e rode `docker compose up`.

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
