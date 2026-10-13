## Bem Vind@ ao projeto Feirinha de Sementes !

> **Comece por aqui:** [`EXPLICADOR_GERAL_DO_SISTEMA.md`](./EXPLICADOR_GERAL_DO_SISTEMA.md) — o explicador geral do sistema (2026-09-11), com o catálogo de todos os documentos, o que cada um diz e se descreve o presente ou o passado.


> Revisado em 2026-09-11: acrescentado o estado atual (set/2026), o passo do `frontend/.env.docker`, o script de rebuild do banco, a lista dos documentos novos não indexados e corrigido o caminho dos Dockerfiles.

**Última Atualização**: 21 JAN 2026 (índice em 12 JUL 2026; revisão em 11 SET 2026)

## Como contribuir
Vá em Projects aqui neste repositório mesmo:

<img width="126" height="43" alt="projects-github" src="https://github.com/user-attachments/assets/f7496240-7474-4907-9037-9e5e07a5e883" />

e acesse o projeto Feirinha de Sementes.

Lá você ficará sabendo o que está sendo trabalhado atualmente, e o contexto do que precisa ser feito.


## Estrutura das pastas e do projeto

Este projeto está estruturado como um monorepo contendo a API, o frontend e docs (documentação).


```
|- 📁 feirinha_de_sementes
  |-------- ⚓ compose.yaml
  |-------- 📁 API
  |-------- 📁 frontend
  |-------- 📁 docs
```


**Banco de Dados** - PostgreSQL

**API** - node.js com typescript

**frontend** - Vuejs com typescript

## Índice da documentação (docs/)

*Atualizado em 12 JUL 2026.* Resumo de todos os documentos desta pasta.

**Estratégia, produto e planejamento**
- [DECISION_LOG.md](DECISION_LOG.md) — Registro consolidado das decisões-chave (08–13/jul/2026), cada uma com uma linha de justificativa e ponteiro para o documento detalhado; inclui as decisões substituídas ao longo do caminho.
- [CONCLUSIONS.md](CONCLUSIONS.md) — As conclusões duráveis (as humanas primeiro) para reler no celular quando bater o cansaço: o gate do perfeccionismo, "usuários primeiro", prazo, "demais para uma pessoa", entrega/dinheiro/lei, a primeira reunião.
- [ON_THE_FEAR.md](ON_THE_FEAR.md) — Para ler no celular antes da primeira reunião, quando o medo de se decepcionar com as pessoas e de "se enrascar" aperta: a primeira visita não é negociação, o plano leve é o anti-armadilha, e o próximo passo é só comprar alface e ser um rosto amigável.
- [ON_THE_HURRY.md](ON_THE_HURRY.md) — Para ler no celular quando bater a culpa por ter escolhido a mãe ou o carinho em vez de codar: não há pressa real, os relacionamentos são o solo do projeto (não uma distração), e manter o ritmo da vida é o jeito certo de construir algo enraizado na terra.
- [ON_TOO_MUCH_TIME.md](ON_TOO_MUCH_TIME.md) — Para ler no celular quando o prazo em si parece longo demais: "tempo demais para quê?" — não há relógio real, os meses até o lançamento *são* a contribuição e a vida, e o tempo só é "demais" se for vazio (o seu não é).
- [ON_THE_LIST.md](ON_THE_LIST.md) — Companion to the one above, for when a *new pile of tasks* (the ethical-hacking course, opening a CNPJ, accounting and taxes, partnerships) lines up as a single two-year sequential chain: the tasks run on different clocks (CNPJ is fast, accounting is delegated to a contador, the course is parallel, only partnerships/validation are slow — and for a good reason, tied to the planting season), the ordering you already chose (validate before incorporating) is right, and the only real risk is the list becoming the new scoreboard pointed inward. A list is a map, not a debt.
- [ON_LOOKING.md](ON_LOOKING.md) — For when just *looking* at the app — noticing what to fix, imagining how people will use it — feels like wasted time. It isn't: it's design sense, the half of building that doesn't show up as a diff (the modal-not-route picker, the pack-size price, the button that lost its number all came from it, not from typing). The real question isn't whether to do it but whether it *discharges or loops* — generative looking leaves you with something written down and a lighter head; ruminative looking spins the same worries with nothing captured. What converts one into the other is capture: give each "this feels off" a backlog to land in, so the looking feeds a list instead of your nervous system. The weight is in the holding, not the looking.
- [ON_THE_RIGHT_TO_REST.md](ON_THE_RIGHT_TO_REST.md) — Para ler no celular quando bater a culpa por ter descansado em vez de codar: o ritmo é empurrar-e-recuperar, o burnout (não o descanso) é o único risco real do cronograma, cuidar das plantas e cozinhar com a mãe é viver o *porquê* do projeto — e ninguém pode revogar um direito que só você concede.
- [ON_WASTED_TIME.md](ON_WASTED_TIME.md) — Para ler no celular quando a culpa vier fantasiada de aritmética ("não codei hoje, então desperdicei o dia"): é a mesma onda com fantasia nova — não se rebate, se reconhece; a semana já entregou muito, o tempo não era "devido" a ninguém, e dia vivido não é dia desperdiçado.
- [ON_THE_GRIND.md](ON_THE_GRIND.md) — Para ler no celular quando voltar a crença de que "para vencer é preciso se moer e fazer mais que os outros": não há outros (é corrida contra fantasma), consistência vence o grind, e o próprio histórico do repositório registra a contraprova — o overengineering foi produto do grind, e a decisão descansada de cortá-lo valeu mais que semanas de labuta. "Fazer o que eu posso" é a estratégia vencedora, não a desistência.
- [ON_GETTING_BACK_ON_TRACK.md](ON_GETTING_BACK_ON_TRACK.md) — A nota mais curta da família, de propósito: "voltar aos trilhos" pressupõe que o dia de descanso está fora deles — não está; o trilho escolhido ("fazer o que eu posso") inclui dias assim por projeto. Não existe "voltar": existe só o trilho, e os dias de descanso estão pavimentados nele.
- [ON_THE_PACE.md](ON_THE_PACE.md) — A companheira de dados da família: o veredito do `git log` (386 commits em 197 dias, atividade em só 43% deles, gaps de até 18 dias sempre seguidos de retorno — o maior deles seguido do 2º mês mais produtivo, pico de commits às 22h). Descansar mais da metade dos dias foi o ritmo que construiu tudo até aqui — e o roadmap (em dias-ativos) já contava com ele.
- [ON_MAINTAINING_IT.md](ON_MAINTAINING_IT.md) — A pergunta virada para o futuro: esse ritmo mantém o sistema depois do deploy de produção? Sim — por design, não por esforço: alertas só para emergências de verdade (descansar *seguro*, não às cegas), SLA humano via WhatsApp com a feira como fallback físico, e **uma noite sagrada de manutenção por mês** para o drift (o assassino silencioso — ex.: o override do esbuild já venceu). Manutenção em escala de piloto cabe com folga no ritmo que construiu tudo.
- [ON_SAYING_NEXT_YEAR.md](ON_SAYING_NEXT_YEAR.md) — Para ler no celular antes de ir à feira, quando o medo perguntar se dizer "ano que vem" é um retrocesso: ninguém está esperando um sistema (não se decepciona expectativa que não existe), "próxima safra" é o calendário *deles*, o ano de escuta transforma usuários em coautores, e o verdadeiro retrocesso seria lançar às pressas um fluxo de pagamento com bug entre pessoas que confiam umas nas outras. Inclui as falas prontas para o primeiro contato.
- [MVP_VALIDATION_STRATEGY.md](MVP_VALIDATION_STRATEGY.md) — Avaliação do escopo do MVP, plano de validação (1 artesã + grupo de 12 agricultores) e o cronograma decidido; correção de escopo (o produto é principalmente **hortaliças**, não só sementes).
- [DELIVERY_ROADMAP.md](DELIVERY_ROADMAP.md) — Roadmap de entrega na postura **leve (o grupo entrega os próprios produtos por meio de um membro; a plataforma é software)**: estimativas em dias-ativos pelo ritmo de commits, gates **M1** (piloto, ~jul/2027) e **M2** (grupo completo + suporte à entrega do grupo, ~nov/2027), fluxos de cibersegurança/LGPD/fiscal e o Gantt. A postura "Path 1 / operador" foi adiada como opção de escala.
- [SESSION_NOTES_2026-07-08_MVP_AND_PWA.md](SESSION_NOTES_2026-07-08_MVP_AND_PWA.md) — Notas de sessão (índice de temas 1–22): estratégia de MVP, PWA, segurança, desenvolvimento guiado por UX, como abordar os agricultores, e a rede loopback/`localhost`.
- [FIRST_MEETING_DEMO_PLAN.md](FIRST_MEETING_DEMO_PLAN.md) — O que demonstrar na primeira reunião, em que ordem, e o que decidir na mesa vs. o que levar para os agricultores responderem.
- [DEMO_SHOT_LIST.md](DEMO_SHOT_LIST.md) — Roteiro de gravação (3 fluxos: anunciar, comprar, grupo) para o vídeo da primeira reunião, com **linhas de narração em português**.
- [MONETIZACAO.md](MONETIZACAO.md) — Estratégia de monetização: por que não cobrar cedo (o catálogo crioulo depende do efeito de rede).
- [POSICIONAMENTO_NO_MERCADO.md](POSICIONAMENTO_NO_MERCADO.md) — O que diferencia a Feirinha Top no mercado (2026-10-04): a frase de posicionamento ("software de operação para o grupo que já vende"; "caderno e loja no mesmo lugar"), a leitura da entrevista de Pinheiro-Machado à BBC (pirâmide aspiracional, o sonho que dá para sustentar sem mentir), tabela contra Instagram/WhatsApp/marketplaces/loja virtual/plataformas institucionais/projetos de cesta, por que a vitrine de grupo em autoatendimento não existe pronta no Brasil, entregas do grupo como coordenação (não logística), o R$/hora por produto como diferencial mais raro, separação→nota na conta individual, o que o nicho dá e cobra, o indivíduo (canal fraco, gestão forte) e o tamanho do mercado de grupos (Censo Agro, SIES, Mapa das Feiras: sobra mercado, falta alcance), e o Instagram como porta e não motor (o dos grupos dissemina; o da plataforma é credencial; WhatsApp vem antes; medir origem das visitas). Com fontes.
- [artisan-process-photos-plan.md](artisan-process-photos-plan.md) — Plano (adiado) para fotos do processo de produção do artesão.

**Arquitetura e código**
- [ARCHITECTURE.md](ARCHITECTURE.md) — Documentação de arquitetura (monorepo: API Node.js/REST + SPA Vue 3).
- [controller-services-plan.md](controller-services-plan.md) — Plano de implementação de *services* para os controllers da API.
- [TOOLCHAIN_AND_DEPENDENCIES.md](TOOLCHAIN_AND_DEPENDENCIES.md) — Guia de build, instalação e segurança das dependências.

**Deploy e infraestrutura**
- [DIGITALOCEAN_K8S_DEPLOYMENT.md](DIGITALOCEAN_K8S_DEPLOYMENT.md) — Deploy no Kubernetes da DigitalOcean via GitHub Actions.
- [MULTI_ENVIRONMENT_DEPLOYMENT.md](MULTI_ENVIRONMENT_DEPLOYMENT.md) — Deploy em *staging* e produção usando o GHCR.
- [MULTI_REPO_CI_CD.md](MULTI_REPO_CI_CD.md) — Estratégia de CI/CD multi-repositório para Kubernetes.
- [configuracao_do_VPS.md](configuracao_do_VPS.md) — Passo a passo de configuração do VPS.

**Git e CI/CD**
- [GITHUB_ACTIONS_SETUP.md](GITHUB_ACTIONS_SETUP.md) — Configuração do CI/CD com GitHub Actions.
- [GITHUB_TOKEN_PERMISSIONS.md](GITHUB_TOKEN_PERMISSIONS.md) — Permissões de tokens do GitHub para commits, push, Actions e deploy.
- [GIT_MERGE_AND_PULL_GUIDE.md](GIT_MERGE_AND_PULL_GUIDE.md) — Referência completa de `git merge` e `git pull`.

**Outros**
- [LEIAME.md](LEIAME.md) — Boas-vindas e documentação para manutenção e coletivização do código (esquerdacompra.com).
- [README.md](README.md) — Este arquivo: estrutura do projeto, Docker e como rodar.

**Documentos mais recentes (jul–set/2026, não descritos acima)**
- Produção e finanças: [ATIVIDADE_UNIFICADA.md](ATIVIDADE_UNIFICADA.md) (plantio/colheita/fabricação viraram uma só entidade `atividade`), [SPRINT_GESTORA_PESSOAS_E_RESPONSAVEL.md](SPRINT_GESTORA_PESSOAS_E_RESPONSAVEL.md) (pessoas do grupo sem conta, responsável por item, quinhão/repasses), [PERMISSOES_DE_GRUPO.md](PERMISSOES_DE_GRUPO.md) e [RELATORIO_ACESSOS_GRUPO.md](RELATORIO_ACESSOS_GRUPO.md) (lente de grupo e permissões), [AUTORIZACAO_VENDA_GRUPO.md](AUTORIZACAO_VENDA_GRUPO.md).
- Pagamento, fiscal e entrega: [PAGAMENTO_MANUAL.md](PAGAMENTO_MANUAL.md), [COMPROVANTE_PIX_RECUSA.md](COMPROVANTE_PIX_RECUSA.md), [COMPROVANTES_PRIVADOS.md](COMPROVANTES_PRIVADOS.md), [REEMBOLSO_CONTESTACAO.md](REEMBOLSO_CONTESTACAO.md), [SPRINT_COBRANCA.md](SPRINT_COBRANCA.md) (assinatura mensal em vez de comissão), [NOTA_FISCAL.md](NOTA_FISCAL.md), [SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md](SPRINT_FISCAL_E_COMPRA_POR_GRUPO.md), [FRETE_E_POSTAGEM.md](FRETE_E_POSTAGEM.md).
- Conta, legal e segurança: [LOGIN_COM_GOOGLE.md](LOGIN_COM_GOOGLE.md), [TERMOS_E_PRIVACIDADE.md](TERMOS_E_PRIVACIDADE.md), [TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md](TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md), [RESPONSABILIDADE_LEGAL_PLATAFORMA.md](RESPONSABILIDADE_LEGAL_PLATAFORMA.md), [PLANO_REDUCAO_EXPOSICAO_LEGAL.md](PLANO_REDUCAO_EXPOSICAO_LEGAL.md), [SEGURANCA_HASH_SALT_PEPPER.md](SEGURANCA_HASH_SALT_PEPPER.md), [SCAN_SEGURANCA_PRE_GRUPO.md](SCAN_SEGURANCA_PRE_GRUPO.md), [AVISOS_PUSH.md](AVISOS_PUSH.md).
- QA por jornadas: [JORNADAS_A_PERCORRER.md](JORNADAS_A_PERCORRER.md) (as 40 jornadas por persona, com caminho, o que conferir e estado; a versão adversária é a seção 10 de [GUIA_RACIOCINIO_SEGURANCA.md](GUIA_RACIOCINIO_SEGURANCA.md)).
- Operação e deploy: [BACKUP_DEV.md](BACKUP_DEV.md) (a dev exposta por túnel Cloudflare é o único ambiente com dados reais), [DEPLOY_VPS.md](DEPLOY_VPS.md) e [PLANO_DEPLOY_VPS.md](PLANO_DEPLOY_VPS.md) (VPS do piloto, 2027), [GUIA_PENDENCIAS_OPERACAO.md](GUIA_PENDENCIAS_OPERACAO.md).
- Reflexões e roteiros: [ON_STAYING_UNNAMED.md](ON_STAYING_UNNAMED.md), [ON_THE_ODDS.md](ON_THE_ODDS.md), [ON_THE_SCAN.md](ON_THE_SCAN.md), [ON_TOO_MUCH.md](ON_TOO_MUCH.md), [PERSPECTIVA_SINCERA_DO_PROJETO.md](PERSPECTIVA_SINCERA_DO_PROJETO.md), [ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE.md](ROTEIRO_GRUPO_QUE_JA_VENDE_ONLINE.md), [IDR_COOPERATIVAS_ANALISE_E_ROTEIRO.md](IDR_COOPERATIVAS_ANALISE_E_ROTEIRO.md).

## Docker e os containers

O arquivo `compose.yaml` é para a configuração do Docker, para que o frontend, o backend e o banco de dados ambos rodem e se comuniquem. :shamrock:.

Neste projeto, o Docker roda 3 contêineres:
 - um para a API. Chamado de `api`
 - um para o frontend. Chamado de `frontend`
 - um para o banco de dados. Chamado de `database`

## Como funciona o Docker e os containers

Cada container roda um sistema operacional, que oferece as bases para que cada aplicação rode. Além de rodarem, as aplicações precisam se comunicar entre si. O Docker também faz essa rede, chamada de docker networking.

Sobre a criação de cada Docker image:
- Na pasta `API` existe o arquivo `Dockerfile` (alvo `dev` usado pelo compose; alvo `production` para imagem final) e na pasta `frontend` existem `dockerfile_development/Dockerfile` (usado pelo compose) e `dockerfile_production/Dockerfile`. O Dockerfile configura a geração da **imagem** do container, chamada de Docker image. A Docker image contém todas bibliotecas, dependências, and arquivos para rodar no container. 
- para o banco de dados, a imagem já veio pré pronta, e não foi necessário construir um Dockerfile.

## Estado atual do desenvolvimento do repo

**Setembro de 2026** (revisão de 11 SET 2026)

O sistema está funcional de ponta a ponta: cadastro/login (senha Argon2id, 2FA, Google), perfil e grupos com lente de grupo e permissões, produção (`atividade` unificada, plantas/sementes, horas, ledger financeiro `atividade_financeira`), marketplace (anúncios, carrinho, compras, Pix manual direto ao vendedor, frete, nota fiscal, repasses do grupo), moderação e painel de segurança. A API tem ~452 rotas e o banco 138 tabelas. Não existe staging nem produção: o único ambiente é a dev local, exposta a primeiros usuários por túnel Cloudflare; o VPS do piloto está planejado para 2027. Os parágrafos abaixo são histórico.

**Últimos meses** (03 FEV 2026)

Recentemente, nos últimos meses, foquei no desenvolvimento de muitas funcionalidades relacionadas à segurança na API e no banco de dados. Com isso, o front tem muitos ruídos de comunicação com o back. Atualmente, o sistema cadastra usuário, faz login e alteração de senha.



**Últimas semanas** (31 DEZ 2025)

Mais recentemente, nas últimas semanas, fiz muitas alterações na estrutura das tabelas banco de dados. A API ainda não foi completamente atualizada desde então. (22 JAN 2026)

## Documentação
**Banco de dados**
O diagrama do banco de dados pode ser consultado em https://dbdiagram.io/d/68e72146d2b621e422f6c8d4



**feirinha_de_sementes/docs**
Contém instruções para deploy pelo github actions. Mas suspendi os deploys devido ao custo e ao fato de estar refazendo o sistema de autenticação e login. Não tem deploy nem para testes e nem para produção no momento.



**feirinha_de_sementes/API/docs**
Contém documentação extensiva dos incrementos do código gerada via IA. Lendo esses arquivos é possível perceber que uma revisão do sistema e uma documentação mais organizada é tarefa de um futuro próximo.

**feirinha_de_sementes/API**
Contém explicações do andamento dos últimos desenvolvimentos gerados pela IA.




## Como rodar o projeto
<a name="como-rodar-o-projeto"></a>


### Passo 1
Clone o projeto:

Se quiser HTTPS:
```
git clone https://github.com/LiCuru/feirinha_de_sementes.git
```

Se quiser SSH:
```
git clone git@github.com:LiCuru/feirinha_de_sementes.git
```



### Passo 2 - Criação do aquivo secret

Entre na pasta feirinha_de_sementes:

`cd feirinha_de_sementes/API`

Crie a pasta `secrets`:

`mkdir secrets`

Entre na pasta secrets:

`cd secrets`

Crie o arquivo `db-password.txt`:

`touch db-password.txt`

Crie a senha do banco de dados dentro do arquivo e salve.

(O arquivo `feirinha_de_sementes/API/secrets/db-password.txt` é solicitado pelo docker no final do arquivo `compose.yaml`)



### Passo 3 - Edite os API/exemplo.env.*

Edite o arquivo `feirinha_de_sementes/API/exemplo.env.docker` e renomeie o arquivo `exemplo.env.docker` para `.env.docker`

Edite o arquivo `feirinha_de_sementes/API/exemplo.env.test` e renomeie o arquivo `exemplo.env.test` para  `.env.test`

Edite o arquivo `feirinha_de_sementes/frontend/exemplo.env.docker` e renomeie para `frontend/.env.docker` (o compose lê esse arquivo para o container do front; nele ficam `VITE_API_URL` e, opcionalmente, `VITE_POSTHOG_KEY`).



### Passo 4 - Rode o projeto com Docker
Vá na pasta `feirinha_de_sementes` e rode:

`docker compose up`



### Passo 5 - Acesse o banco de dados e crie as tabelas
Acesse o banco de dados no container `database`:

`docker exec -it database psql -U ecde_user -d ecde_db`

Quando ele pedir a senha do banco de dados, use a senha que você criou em:

`API/secrets/db-password.txt`

Rode o script SQL do arquivo:

`API/banco_de_dados/criacao_das_tabelas.sql`

(Alternativa, com os containers de pé: `cd API && scripts/rebuild-db-from-schema.sh`, que aplica o mesmo arquivo preservando os dados. Num banco que já tem dados reais, use os arquivos `API/banco_de_dados/migracao_*.sql` aditivos em vez de recriar.)


Saia do Postgres:

`\q`



### Passo 6 - Acesse o frontend e o backend
**O front:** Acesse [localhost:5173](http://localhost:5173/) para acessar o front.

**O back:** O terminal onde você rodou `docker compose up` tem uns logs do container que roda a API
