# Feirinha Top — guia do repositório

> Revisado em 2026-11-02, quando o repositório passou a ser preparado para ficar público, em 2026-11-28, quando a operadora decidiu mantê-lo privado (D108), e em 2026-12-05, quando ela o abriu (D115). Substitui o índice de julho de 2026.

A Feirinha Top é um aplicativo para **pequenas produtoras rurais e artesãs venderem o que produzem sem atravessador**: um caderno de produção e finanças (plantas, produtos, atividades, horas, gastos, receitas) e uma vitrine regional onde quem produz anuncia e quem mora perto compra. O dinheiro nunca passa pela plataforma: quem compra paga por Pix direto a quem vende e anexa o comprovante. Grupos (associações, coletivos, cooperativas) vendem em nome próprio e dividem o resultado entre as produtoras dentro do sistema.

O serviço é mantido por uma **mensalidade de quem vende** (D93: Pix + comprovante, conferido à mão; quem compra não paga), operado por uma pessoa física. O código é **software livre** (licença AGPL-3.0, arquivo `LICENSE`; repositório público desde 2026-12-05, D115). Qualquer pessoa pode rodar a própria instância; este guia mostra como.

## Comece por aqui

| Para | Leia |
|---|---|
| Entender o sistema inteiro, de fora para dentro | [`EXPLICADOR_GERAL_DO_SISTEMA.md`](./EXPLICADOR_GERAL_DO_SISTEMA.md) |
| Saber por que cada coisa é como é | [`DECISION_LOG.md`](./DECISION_LOG.md) (decisões numeradas, com data e razão) |
| Ver o que foi entregue, dia a dia | [`../DIARIO_DE_BORDO.md`](../DIARIO_DE_BORDO.md) |
| Conhecer o sistema tela a tela | [`estudos/dominar_o_sistema/00_GUIA_GERAL.md`](./estudos/dominar_o_sistema/00_GUIA_GERAL.md) |
| Testar como uma usuária | [`JORNADAS_A_PERCORRER.md`](./JORNADAS_A_PERCORRER.md) |
| Ler a arquitetura | [`ARCHITECTURE.md`](./ARCHITECTURE.md) |

## Como o repositório é organizado

```
feirinha_top/
├── compose.yaml              # sobe os três contêineres (app, API, banco)
├── compose.federacao.yaml    # soma a segunda feirinha de teste (usado pelo scripts/federacao-dev.sh)
├── API/                      # servidor: Node.js + TypeScript + Express + Prisma
│   ├── src/                  #   controllers, services, middleware
│   ├── tests/                #   testes (Jest) — rodam contra um banco de teste
│   ├── prisma/schema.prisma  #   modelo do banco para o Prisma
│   ├── banco_de_dados/       #   criacao_das_tabelas.sql (canônico), migracao_*.sql, tabelas_para_diagramas.sql
│   ├── scripts/              #   backup, rebuild do banco, conceder acessos, seeds
│   └── exemplo.env.docker    #   modelo do .env.docker da API
├── frontend/                 # app: Vue 3 + TypeScript + Vite + Naive UI (PWA)
│   ├── src/                  #   views, components, stores, legal/ (Termos e Política)
│   └── exemplo.env.docker    #   modelo do .env.docker do app
├── docs/                     # esta pasta: explicador, decisões, guias, roteiros de teste
├── scripts/                  # subir.sh (sobe tudo depois do clone) e federacao-dev.sh (duas feirinhas federadas)
├── deploy/vps/               # modelo de compose, Caddyfile e scripts para um servidor próprio
└── privado/                  # NÃO está no git: notas pessoais, segurança aberta, infra própria
```

## O banco de dados

PostgreSQL, com três arquivos em `API/banco_de_dados/` que importa conhecer:

- **`criacao_das_tabelas.sql` é o arquivo que gera o banco.** Numa instalação nova, é ele que cria todas as tabelas, índices, comentários e os dados de referência (unidades, climas, solos, funcionalidades). Ele é a **fonte da verdade** do esquema: `schema.prisma` e o banco de cada instância devem bater com ele.
- **`migracao_*.sql`** são as mudanças aditivas aplicadas, uma por sprint, a um banco que já tem dados. Cada migração **também atualiza o `criacao_das_tabelas.sql`** no mesmo commit (quando a mudança é feita com o agente de IA, o prompt pede as duas coisas juntas; `API/scripts/check-schema-sql.sh` confere que o SQL e o `schema.prisma` batem). Uma instância antiga sobe de versão aplicando as migrações que ainda não aplicou; uma instância nova não precisa delas, porque o arquivo canônico já nasce com tudo. As 47 migrações escritas até 13/11/2026 foram apagadas da pasta em 17/11/2026, depois que o `rebuild-db-from-schema.sh` reconstruiu o banco a partir do arquivo canônico sem perder nenhuma linha (132 tabelas); quem precisar delas encontra no histórico do git.
- **`tabelas_para_diagramas.sql`** é o mesmo esquema em DBML, para ver o diagrama em https://dbdiagram.io/d/feirinha-top-68e72146d2b621e422f6c8d4 (ou colar o conteúdo num diagrama novo em https://dbdiagram.io). É o jeito mais rápido de entender o sistema: as tabelas vêm coloridas por família (conta, grupo, produção, mercado, segurança…), com os comentários de cada coluna.

**Conferir que o arquivo canônico está em dia.** O script `API/scripts/rebuild-db-from-schema.sh` recria o esquema do banco a partir do `criacao_das_tabelas.sql` **mantendo todos os dados**: faz um backup completo, exporta os dados, apaga o esquema, recria do arquivo, recarrega os dados e confere a contagem de linhas de cada tabela. Qualquer coluna que o arquivo tenha esquecido aparece na hora como dado perdido, e o script desfaz tudo e volta ao backup. Por isso ele serve de prova: se rodar até o fim, o banco está exatamente no esquema do arquivo. Rodar da pasta `feirinha_top`, com os contêineres de pé:

```bash
API/scripts/rebuild-db-from-schema.sh
```

Ele lê a conexão de dentro do contêiner `api` (nenhuma senha na linha de comando) e deixa o backup e os dumps em `API/banco_de_dados/backup/` (pasta fora do git; pode pesar alguns GB, apague quando não precisar mais, ou aponte `BACKUP_ROOT=/outro/lugar`). Um pré-voo recusa mudanças que transformam dado (coluna apagada, tipo incompatível, `NOT NULL` novo sem default) antes de tocar no banco; essas pedem um passo manual. É assim que todas as instâncias ficam com o **mesmo banco**: todas nascem do mesmo arquivo, e qualquer uma pode provar que continua nele.

**Atualizar o diagrama.** Depois de uma migração, regenere o DBML a partir do banco vivo (só lê, nunca escreve), da pasta `API`, com o contêiner `database` de pé:

```bash
cd API && python3 scripts/gerar-tabelas-para-diagramas.py          # reescreve banco_de_dados/tabelas_para_diagramas.sql
cd API && python3 scripts/gerar-tabelas-para-diagramas.py --stdout # só mostra
```

As tabelas que já estavam no arquivo mantêm a ordem e a cor; as novas entram no fim, com a cor da família do nome. Depois, cole o arquivo no dbdiagram.io para atualizar o diagrama.

## Como fazer funcionar em casa

O caminho é este: instalar o Docker, clonar, gravar a senha do banco, copiar os dois arquivos de ambiente, preenchê-los e rodar um script. O script sobe a sua feirinha e uma segunda feirinha de exemplo, já ligadas uma à outra pela federação, cada uma com endereço público por túnel.

### 1. Instalar o que precisa (uma vez só)

| Programa | Para quê | Como instalar |
|---|---|---|
| **Docker**, com o Docker Compose | Roda o banco, a API e o app dentro de contêineres. Node, pnpm e Postgres **não** são instalados na sua máquina. | https://docs.docker.com/get-started/get-docker/ (Windows e Mac: Docker Desktop; Linux: https://docs.docker.com/engine/install/) |
| **git** | Baixar o código. | https://git-scm.com/downloads |
| **cloudflared** | Os túneis que dão endereço público às feirinhas. Dispensável se você for usar só no próprio computador. | https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/ |

No Linux, depois de instalar o Docker, faça o passo que deixa usá-lo sem `sudo`: https://docs.docker.com/engine/install/linux-postinstall/. Para conferir que está tudo no lugar:

```bash
docker --version          # mostra a versão do Docker
docker compose version    # mostra a versão do Compose
docker run --rm hello-world   # baixa e roda um contêiner de teste; imprime "Hello from Docker!"
```

No Windows, use o terminal do WSL (o Docker Desktop instala): os comandos abaixo são de Linux.

No Mac, os comandos são os mesmos, no Terminal, com o Docker Desktop aberto; o `cloudflared` instala com `brew install cloudflared`. O guia e os scripts foram escritos e testados no Linux. Para Mac com processador Apple (M1 em diante), o `API/Dockerfile` baixa os dois motores do Prisma, o de Intel e o de ARM; isso foi conferido num computador Intel, mas a subida completa num Mac desses ainda não foi testada por ninguém. Se a API não subir, `docker logs api` mostra o motivo.

### 2. Do clone até os arquivos de ambiente

Rode os comandos na ordem, um por vez. O que vem depois do `#` explica a linha.

```bash
# Baixa o código para uma pasta chamada feirinha_top.
git clone <endereço-do-repositório> feirinha_top

# Entra na pasta. Todos os comandos deste guia são dados daqui.
cd feirinha_top

# Cria a pasta onde fica a senha do banco de dados (ela não vai para o git).
mkdir -p API/secrets

# Grava a senha do banco. Troque o texto entre aspas por uma senha sua,
# longa, de preferência só com letras e números. Ela é escolhida AGORA e vale
# para sempre: o banco é criado com ela.
echo 'troque-por-uma-senha-longa' > API/secrets/db-password.txt

# Copia o modelo de configuração da API (o servidor) para o arquivo de verdade.
cp API/exemplo.env.docker API/.env.docker

# Copia o modelo de configuração do app (as telas).
cp frontend/exemplo.env.docker frontend/.env.docker

# Copia o modelo de configuração dos testes automáticos (só é usado se você
# for rodar os testes; pode pular).
cp API/exemplo.env.test API/.env.test
```

### 3. Preencher os dois arquivos de ambiente

Abra `API/.env.docker` e `frontend/.env.docker` num editor de texto. Cada variável tem, em cima dela, o que ela faz, de onde vem o valor e o endereço do site onde ele é gerado.

**Reserve mais de uma hora para preencher tudo.** Quase todo valor é uma chave que você gera criando conta num site (Cloudflare, Google, SightEngine, LocationIQ, Melhor Envio), e cada cadastro leva de 5 a 20 minutos. Não precisa fazer tudo de uma vez:

| Para | Preencha | Onde está |
|---|---|---|
| Ver o sistema abrir e olhar as telas | Nada. O script do passo 4 põe a senha do banco no lugar e sorteia os segredos. | — |
| Criar conta e entrar | E-mail (uma senha de app do Gmail) **ou** o "Entrar com Google" | `API/.env.docker`, seções 7 e 4; `frontend/.env.docker`, seção 2 |
| Enviar fotos | O armazenamento de arquivos (Cloudflare R2) | `API/.env.docker`, seção 8 |
| Avisos no celular | Um par de chaves gerado na sua máquina | `API/.env.docker`, seção 9 |
| Filtro de imagens impróprias | SightEngine | `API/.env.docker`, seção 10 |
| Cidade pelo GPS e Delivery por km | LocationIQ | `API/.env.docker`, seção 11 |
| Despacho por transportadora | O cadastro do seu site no Melhor Envio | `API/.env.docker`, seção 13 |

Três avisos:

- **Sem a seção 8 nenhuma foto sobe**, e a segunda feirinha de exemplo aparece sem fotos.
- **O "Entrar com Google" e o Melhor Envio não funcionam em túnel de endereço sorteado**: os dois só aceitam endereços cadastrados no painel deles. No túnel, entre com e-mail e senha.
- **Guarde uma cópia do `API/.env.docker` fora do computador** depois de pronto. Sem o `PASSWORD_PEPPER` que estiver nele, nenhuma conta consegue mais entrar.

Sempre que editar um desses arquivos com o sistema no ar, rode o script do passo 4 de novo: ele recria os contêineres, que só leem os arquivos ao nascer.

### 4. Rodar o script

```bash
# Sobe tudo: a sua feirinha, a Feirinha do Vale (de exemplo) e os túneis.
scripts/subir.sh
```

Na primeira vez ele baixa e constrói as imagens e semeia a segunda feirinha: conte de 10 a 20 minutos. O que ele faz, nesta ordem:

1. confere se o Docker está instalado e ligado (e o `cloudflared`, para os túneis);
2. confere a senha do banco e os dois arquivos de ambiente;
3. põe a senha do banco no `DATABASE_URL` do `API/.env.docker`, se ali ainda estiver o texto do modelo;
4. sobe o banco de dados;
5. numa instalação nova, sorteia os segredos que ainda estão em branco e cria as tabelas (a partir de `API/banco_de_dados/criacao_das_tabelas.sql`);
6. chama o `scripts/federacao-dev.sh subir --tuneis`, que sobe a sua feirinha e a **Feirinha do Vale** (contas, anúncios, grupos e pedidos de exemplo), cadastra uma na lista de confiança da outra e abre quatro túneis do Cloudflare.

No fim ele imprime os dois endereços `https://….trycloudflare.com` e a conta de exemplo da Feirinha do Vale (`maria.seller@example.com` / `Senha123!`). A seção 11 explica a federação e os outros comandos (`buscar`, `estado`, `parar`, `apagar`).

Variações:

```bash
scripts/subir.sh --sem-tuneis     # só no seu computador: http://localhost:5173 e http://127.0.0.1:5174
scripts/subir.sh --nome-a "Feira da Serra" --nome-b "Feira do Vale"   # dá nome às duas
```

Pode rodar de novo quantas vezes quiser. Num banco que já tem tabelas, o script não toca em segredo nem em tabela. Os endereços dos túneis mudam cada vez que os túneis são abertos.

Para desligar tudo:

```bash
scripts/federacao-dev.sh parar   # fecha os túneis e tira a segunda feirinha do ar
docker compose down              # desliga a sua (os dados ficam guardados)
```

**Os dois scripts, lado a lado.** Para o dia a dia bastam dois comandos: `scripts/subir.sh` para subir e `scripts/federacao-dev.sh parar` para desligar.

| Script | O que faz | Quando usar | Apaga dados? |
|---|---|---|---|
| `scripts/subir.sh` | Prepara o computador (confere o Docker, a senha e os arquivos de ambiente), cria as tabelas da sua feirinha se o banco está vazio e chama o `federacao-dev.sh subir`. | Logo depois do clone e **toda vez** que quiser subir o sistema de novo. | Não. Num banco que já tem tabelas ele não toca em tabela nem em segredo. |
| `scripts/federacao-dev.sh` | Cuida das duas feirinhas já instaladas: `subir`, `buscar`, `estado`, `parar` e `apagar` (seção 11). | Para desligar (`parar`), ver como estão (`estado`) ou buscar os catálogos na hora (`buscar`). | Só o `apagar`, e só o banco da Feirinha do Vale. O banco da sua feirinha ele nunca recria; no `subir`, grava nela a linha da lista de confiança e troca a senha das contas de exemplo (`*@example.com`). |

O `federacao-dev.sh subir` não cria as tabelas da sua feirinha. Numa instalação nova ele para e pede o `subir.sh`.

### 5. Criar a sua conta

Abra o endereço da **sua** feirinha, impresso pelo script, e crie uma conta. Para a conta ser confirmada é preciso e-mail configurado (seção 7 do `API/.env.docker`) ou o "Entrar com Google" (passo 7 deste guia). Depois, dê a si mesma os acessos de administração (passo 9).

Para ver a federação funcionando, abra o Mercado: os anúncios da Feirinha do Vale aparecem misturados aos seus, com a marca "De outra feirinha".

### 5b. Dados de exemplo na sua feirinha (opcional)

A Feirinha do Vale já nasce com dados de exemplo. Para ver a **sua** também cheia sem clicar em tudo à mão — oito contas, duas dezenas de anúncios, dois grupos em Londrina/PR com produção, finanças, pedidos em todos os status, entregas, repasses e avaliações:

```bash
docker exec -w /repo/API api npm run seed:marketplace
```

Entre com qualquer um dos e-mails que o script imprime no fim (`maria.seller@example.com`, `pedro.buyer@example.com`…), senha `Senha123!`. É idempotente (rodar de novo não duplica) e `--reset` apaga só o que ele criou. Detalhes em [`../API/docs/MARKETPLACE_SEED.md`](../API/docs/MARKETPLACE_SEED.md). Os comprovantes de Pix do seed são linhas sem arquivo no bucket — o visor deles devolve 404, de propósito.

### 6. Sem o script: só a sua feirinha, à mão

Se você não quer a segunda feirinha nem os túneis, o caminho manual é curto. Com os passos 1 a 3 feitos, e o `DATABASE_URL` do `API/.env.docker` com a sua senha no lugar de `SENHA_DO_BANCO_DE_DADOS`:

```bash
docker compose up -d                     # sobe os três contêineres: frontend (porta 5173), api (3000) e database (5432)
API/scripts/rebuild-db-from-schema.sh    # só na primeira vez: cria as tabelas
```

As portas ficam só em `127.0.0.1`. Abra http://localhost:5173. Num banco vazio o `rebuild-db-from-schema.sh` só aplica o `criacao_das_tabelas.sql`; num banco com dados ele também funciona, porque preserva os dados (seção "O banco de dados" acima).

### 7. Entrar com o Google (opcional, mas o caminho mais simples)

O botão só aparece quando o ID do cliente OAuth está nos dois lados: `VITE_GOOGLE_CLIENT_ID` em `frontend/.env.docker` e `GOOGLE_CLIENT_ID` em `API/.env.docker`, com o **mesmo** valor. O passo a passo no Google Cloud está em [`LOGIN_COM_GOOGLE.md`](./LOGIN_COM_GOOGLE.md). O resumo:

1. Crie um projeto no https://console.cloud.google.com e uma **tela de permissão OAuth** do tipo Externo, com os escopos básicos (`email`, `profile`, `openid`).
2. Crie uma credencial **ID do cliente OAuth**, tipo Aplicativo da Web. Em "Origens JavaScript autorizadas" coloque o endereço do **app**: `http://localhost:5173` e, se for usar túnel, o endereço do túnel do app (passo 8). Não precisa de URI de redirecionamento.
3. Enquanto a tela de permissão estiver em **modo de teste**, só os e-mails cadastrados em **"Usuários de teste"** conseguem entrar. Adicione ali o seu e-mail e o de quem vai testar (até 100). Publicar o app libera para qualquer pessoa.
4. Copie o ID do cliente para os dois arquivos e recrie os contêineres: `docker compose up -d --force-recreate server frontend` (um `restart` não relê o `.env`).
5. O Google exige um link de política de privacidade: publique a Política em `/admin/termos` (passo 9).

### 8. Túneis abertos à mão (sem o script)

O `scripts/subir.sh` já abre os túneis e configura tudo. Esta seção é para quem quer abrir os túneis por conta própria, só para a sua feirinha.

O app no seu computador pode ser aberto de qualquer celular sem servidor pago, com dois **túneis rápidos** da Cloudflare. Instale o `cloudflared` (https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/) e abra **dois terminais**, um para cada túnel:

```bash
cloudflared tunnel --url http://localhost:3000     # túnel da API
cloudflared tunnel --url http://localhost:5173     # túnel do app
```

Cada um imprime um endereço `https://alguma-coisa.trycloudflare.com`. Agora informe um ao outro:

| Endereço impresso | Vai em | Variável |
|---|---|---|
| do túnel da **API** | `frontend/.env.docker` | `VITE_API_URL=https://…trycloudflare.com` |
| do túnel do **app** | `API/.env.docker` | `FRONTEND_BASE_URL=https://…trycloudflare.com/` |

A API precisa saber o endereço do app por dois motivos: o link de confirmação de e-mail aponta para ele, e o CORS só aceita chamadas vindas dele. Na dev, `PERMISSIVE_DEV_CORS=true` em `API/.env.docker` aceita qualquer origem; se preferir fechar, ponha o endereço do app em `DEV_CORS_ALLOW_ORIGINS`. Se usa o Google, acrescente o endereço do app às "Origens JavaScript autorizadas" (passo 7).

Depois de editar, recrie os contêineres:

```bash
docker compose up -d --force-recreate server frontend
```

Os túneis rápidos **mudam de endereço toda vez que sobem**; quando um cair, [`ATUALIZAR_TUNEL_CLOUDFLARE.md`](./ATUALIZAR_TUNEL_CLOUDFLARE.md) diz o que trocar. Um túnel nomeado (`cloudflared tunnel create`, com um domínio seu) tem endereço fixo. Enquanto o computador for o servidor, ele não pode dormir: [`../API/docs/keep-awake.md`](../API/docs/keep-awake.md).

### 9. Os primeiros acessos de administração

Moderação, painel de segurança, publicação dos Termos e conferência das mensalidades são **grants de plataforma**, concedidos por script a um e-mail que já tem conta. Com os contêineres de pé:

```bash
docker exec -w /repo/API api npx ts-node scripts/grant-moderacao.ts seu@email --env prod
docker exec -w /repo/API api npx ts-node scripts/grant-seguranca.ts seu@email --env prod
docker exec -w /repo/API api npx ts-node scripts/grant-legal.ts     seu@email --env prod
docker exec -w /repo/API api npx ts-node scripts/grant-mensalidades.ts seu@email --env prod
```

(Dentro do contêiner o `DATABASE_URL` já está no ambiente; o `--env prod` só evita que o script procure o `.env.test`.) Depois, em `/admin/termos`, carregue o texto redigido dos Termos e da Política (`frontend/src/legal/`), preencha nome, e-mail de contato e cidade/UF e publique: sem versão publicada ninguém passa da tela de aceite, e o Google não aceita o link vazio.

Para marcar o grupo da sua instância como o da plataforma: crie o grupo no app e ponha o id dele em `GRUPO_PLATAFORMA_ID` (`API/.env.docker`). É a chave Pix desse grupo que recebe a mensalidade, e cada pagamento confirmado entra no card "Mensalidades" das Finanças dele. Quem opera a cobrança é quem tem a permissão de plataforma `mensalidades / gerenciar` (concedida em Segurança → Permissões, ou com `npx ts-node scripts/grant-mensalidades.ts <email>`): na aba de administração Mensalidades, fora da lente de qualquer grupo, define o valor, confere os comprovantes e concede cortesia. Sem a variável, ou com o grupo sem chave Pix, ninguém consegue pagar; quem instala a própria cópia e não quer cobrar deixa o valor em R$ 0,00 ou dá cortesia. A consulta pública das finanças desse grupo e o link de doação (`LINK_DOACAO`) saíram em 2026-11-18.

### 10. Rodar os testes

```bash
# API (Jest). O pretest recria o banco de teste; nunca rode duas vezes em paralelo.
cd API && PGPASSWORD="$(cat secrets/db-password.txt)" pnpm test -- tests/services/compraService.test.ts
# app (Vitest)
cd frontend && npx vitest run
```

Para rodar a API e o app fora do Docker (`pnpm dev`), o [`../ONBOARDING.md`](../ONBOARDING.md) explica o `corepack enable` e o `pnpm run setup`.

### 11. Federação: mostrar anúncios de outras feirinhas (opcional)

Várias instalações da Feirinha podem mostrar os anúncios umas das outras (decisão D116). **A vitrine federa, a venda não:** cada feirinha publica um catálogo público dos anúncios, as outras o buscam de tempos em tempos, e o toque num anúncio de fora leva à feirinha de quem vende. Pedido, Pix e comprovante nunca saem da feirinha de origem. Nasce desligada.

**Ligar nesta instalação.** Em `API/.env.docker`:

```bash
FEDERACAO=true
FEDERACAO_NOME=Feirinha Top   # como esta feirinha se apresenta às outras
```

Depois recrie o contêiner da API. `docker restart` não relê o arquivo de ambiente:

```bash
docker compose up -d server
```

Com isso ligado:

- o catálogo passa a responder em `http://localhost:3000/federacao/catalogo` (com a federação desligada, responde 404);
- a chave **Outras feirinhas** aparece nas Configurações da pessoa e do grupo, ao lado de Público/Privado. Quem desliga sai do catálogo;
- a aba **Feirinhas** de `/moderacao` passa a buscar de verdade. Ela exige a permissão `moderacao / gerenciar` da plataforma (passo 9).

**Cadastrar outra feirinha.** Em `/moderacao` → Feirinhas → "Adicionar uma feirinha": o nome que vai aparecer no cartão e o endereço do **site** dela (`https://…`, sem nada depois da barra). O catálogo é procurado em `<site>/federacao/catalogo`; se a API de lá fica em outro endereço, preencha o campo do catálogo. Toque em "Buscar agora" para trazer os anúncios na hora; depois disso a busca roda sozinha a cada 30 minutos. Os anúncios aparecem no Mercado e na vitrine deslogada, misturados aos de casa, com a marca "De outra feirinha".

**O que a busca exige do endereço.** Só `https`, sem usuário e senha, sem porta, e o nome não pode apontar para rede interna. Isso vale no cadastro e de novo em cada busca, para o catálogo e para cada foto. Uma feirinha cujo catálogo não é buscado com sucesso há mais de 6 horas some do Mercado sozinha.

**Testar com duas feirinhas no mesmo computador.** Um comando sobe a sua feirinha com a federação ligada e, ao lado dela, uma segunda feirinha de teste (a "Feirinha B"), com banco de dados próprio:

```bash
scripts/federacao-dev.sh subir
```

Ele supõe a sua feirinha já instalada (tabelas criadas). Num clone novo, use o `scripts/subir.sh` do passo 4, que cria as tabelas e chama este comando.

Ele não mexe no `API/.env.docker`. O que faz, nesta ordem: sobe os contêineres da B (`database-b`, `api-b`, `frontend-b`) com o mesmo código da sua pasta; cria o banco dela do arquivo SQL canônico; semeia contas, anúncios, grupos e pedidos de exemplo (o `seed-marketplace.ts` completo, uns dois minutos na primeira vez); cadastra cada feirinha na lista de confiança da outra; e busca os dois catálogos na hora. Pode rodar de novo quantas vezes quiser.

| | No navegador | Conta |
|---|---|---|
| Feirinha A (a sua) | `http://localhost:5173` | a sua |
| Feirinha do Vale | `http://127.0.0.1:5174` | `maria.seller@example.com` / `Senha123!` (vende e modera na B) |

Na B use sempre `127.0.0.1`, não `localhost`: o navegador guarda a sessão por nome de máquina, sem olhar a porta, e é a diferença de nome que deixa as duas sessões abertas ao mesmo tempo.

**Anúncios da B que viajam.** Um anúncio só aparece como "Envio por transportadora" quando quem vende tem a conta do Melhor Envio conectada, e a feirinha de teste não tem conta nenhuma. Para que quem navega de outra cidade veja na B (e, pela federação, na sua) anúncios que pode receber, o script dá a cada vendedora e grupo de exemplo com anúncio enviável uma conta do Melhor Envio **de mentira**, só no banco da B. Ela serve para mostrar: o selo aparece na vitrine e o catálogo sai com o despacho ligado. Fechar um pedido com despacho na B continua pedindo uma conta de verdade (a cotação responde "conecte a conta de novo"). Precisa da integração com o Melhor Envio configurada no `API/.env.docker`; sem ela o passo é pulado.

Os outros comandos:

```bash
scripts/federacao-dev.sh buscar   # busca os catálogos de novo, sem esperar os 30 minutos
scripts/federacao-dev.sh estado   # contêineres e a lista de confiança de cada uma
scripts/federacao-dev.sh parar    # tira a B do ar e devolve a sua ao normal; o banco da B fica guardado
scripts/federacao-dev.sh apagar   # parar + apaga o banco da B
```

**Dar nome a cada uma.** `--nome-a` e `--nome-b` trocam o nome em todos os textos das telas, na aba do navegador, no aplicativo instalado, nos e-mails, na prévia de link e no cartão "De outra feirinha" que a outra mostra:

```bash
scripts/federacao-dev.sh subir --nome-a "Feirinha do Norte" --nome-b "Feirinha do Sul"
```

Numa instalação de verdade, o nome se configura em duas variáveis, com o mesmo valor: `VITE_NOME_DA_FEIRINHA` no `frontend/.env.docker` (tudo o que o app mostra) e `NOME_DA_FEIRINHA` no `API/.env.docker` (o que o servidor escreve: e-mails, prévia de link, nome no aplicativo de códigos do 2FA e algumas mensagens). Sem valor, as duas valem "Feirinha Top". Três coisas não mudam com elas: os Termos e a Política, que são documentos publicados à parte; o logotipo e os ícones; e o endereço de remetente padrão dos e-mails (`SMTP_FROM`). Os textos foram escritos para um nome feminino ("na …", "da …").

**Com túneis do Cloudflare.** Para abrir as duas no celular ou mostrá-las a outra pessoa:

```bash
scripts/federacao-dev.sh subir --tuneis
```

O script abre quatro túneis rápidos (app e API de cada feirinha), lê os endereços que o Cloudflare sorteou, configura as duas para eles e mostra os endereços no fim. Não é preciso abrir túnel à mão nem editar arquivo de ambiente. Neste modo `FEDERACAO_DEV_INSEGURO` fica desligada: uma feirinha busca o catálogo da outra pelo túnel, em `https`, passando pelas mesmas conferências de produção. Os endereços mudam a cada vez que os túneis são abertos; o `parar` fecha os túneis. O login do Google e a conexão com o Melhor Envio não funcionam nesses endereços, porque os dois só aceitam endereço cadastrado no painel deles. Atenção: com túnel, a Feirinha B fica pública com uma conta de moderação de senha conhecida (`Senha123!`) e ligada ao seu acervo de fotos; feche com `parar` quando terminar.

O que saber antes de usar:

- Sem `--tuneis`, o app da sua feirinha passa a falar com a API em `http://localhost:3000`, qualquer que seja o endereço no `frontend/.env.docker`: abra-a em `http://localhost:5173`, no próprio computador. Pelo celular ou por um túnel aberto à mão ela não funciona neste modo; para isso use `--tuneis`.
- Sem `--tuneis`, enquanto as duas estão no ar, a sua feirinha roda com `FEDERACAO=true` e `FEDERACAO_DEV_INSEGURO=true`, que libera `http`, porta e endereço local na busca dos catálogos. Essa exceção é ignorada com `NODE_ENV=production` e nunca deve ser ligada num servidor exposto: a busca passaria a alcançar a rede interna dele. O `parar` desfaz.
- Na B os horários de pedido das vendedoras de exemplo são apagados, para o catálogo dela ter o que mostrar a qualquer hora (fora da janela de pedidos, um anúncio sai da vitrine e do catálogo).
- As fotos dos anúncios de exemplo da B são figuras coloridas de enfeite, enviadas ao seu bucket na pasta `seed-enfeite/` (uns 150 arquivos pequenos, de anúncios e de produções, com nome fixo: rodar de novo sobrescreve, não acumula). É o que faz os anúncios da B chegarem à sua feirinha com foto; os três anúncios de grupo do seed não têm foto.
- A B usa o mesmo `API/.env.docker` da sua (mesmos segredos e mesmo acervo de fotos). As fotos que ela copia vão para a pasta `federacao/` do seu bucket.
- A linha "Feirinha do Vale" fica na lista de confiança da sua feirinha depois do `parar`; remova em `/moderacao` → Feirinhas quando não quiser mais.
- O desenho (redes, portas, o que cada contêiner enxerga) está comentado em `compose.federacao.yaml`.

**Em produção.** O passo a passo do servidor está em [`DEPLOY_VPS.md`](./DEPLOY_VPS.md). O `deploy/vps/Caddyfile` já encaminha `https://<site>/federacao/catalogo` para a API, então a outra operadora só precisa saber o endereço do seu site. As fotos dos anúncios de fora são copiadas para o seu próprio acervo (pasta `federacao/` do bucket).

**Testes da federação:**

```bash
cd API && PGPASSWORD="$(cat secrets/db-password.txt)" pnpm test -- tests/services/federacaoCatalogo.test.ts tests/services/federacaoEntrada.test.ts tests/services/federacaoBusca.test.ts tests/services/federacaoFeed.test.ts
```

## Como colaborar

- Abra uma *issue* descrevendo o que viu, com a jornada que estava percorrendo. Achou uma falha de segurança? Não abra issue pública: escreva para o e-mail de contato dos Termos de Uso da instância.
- Toda mudança de esquema vem com `migracao_*.sql` **e** a edição de `criacao_das_tabelas.sql` (depois `API/scripts/check-schema-sql.sh` e, para provar, `API/scripts/rebuild-db-from-schema.sh`), e regenera o `tabelas_para_diagramas.sql`. Depois de mudar o `schema.prisma`: `docker exec -w /repo/API api npx prisma generate` e `docker restart api`.
- Testes acompanham a mudança: API em `API/tests/services/`, app em `frontend/src/**/__tests__/`.
- Decisão nova vai para `DECISION_LOG.md` com número, data e razão; o que foi entregue vai para `DIARIO_DE_BORDO.md`.

## Índice da documentação (`docs/`)

**O sistema**
- [`EXPLICADOR_GERAL_DO_SISTEMA.md`](./EXPLICADOR_GERAL_DO_SISTEMA.md) — o explicador completo mais o catálogo de todos os documentos.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — monorepo, stack de cada metade, rotas, views, stores, banco por domínio, ordem dos middlewares.
- [`DECISION_LOG.md`](./DECISION_LOG.md) — as decisões, D1 em diante.
- [`PERMISSOES_DE_GRUPO.md`](./PERMISSOES_DE_GRUPO.md) — como um grupo funciona: a lente, as permissões, o criador, as pessoas do grupo, o quinhão.
- [`ATIVIDADE_UNIFICADA.md`](./ATIVIDADE_UNIFICADA.md) — plantio, colheita e fabricação como uma entidade só.
- [`AVISOS_PUSH.md`](./AVISOS_PUSH.md) — os avisos no aparelho.
- [`LOGIN_COM_GOOGLE.md`](./LOGIN_COM_GOOGLE.md) — o botão do Google e o passo a passo no Google Cloud.

**Mercado, pagamento, entrega e fiscal**
- [`PAGAMENTO_MANUAL.md`](./PAGAMENTO_MANUAL.md) — o Pix manual: QR estático, comprovante, "não confere", cancelamento.
- [`FRETE_E_POSTAGEM.md`](./FRETE_E_POSTAGEM.md) — entrega na cidade, retirada e Correios.
- [`NOTA_FISCAL.md`](./NOTA_FISCAL.md) — os perfis fiscais e quando a nota é exigida.
- [`COMPROVANTES_PRIVADOS.md`](./COMPROVANTES_PRIVADOS.md) — por que um comprovante nunca tem link público.
- [`COMO_CONFERIR_AS_CONTAS.md`](./COMO_CONFERIR_AS_CONTAS.md) — como ler as finanças de um grupo.
- [`AUTORIZACAO_VENDA_GRUPO.md`](./AUTORIZACAO_VENDA_GRUPO.md) — como um grupo passa a poder vender.
- [`../API/REGRAS_DO_MARKETPLACE.md`](../API/REGRAS_DO_MARKETPLACE.md) — onboarding de quem vende, gates do anúncio, frete, CDC, split do grupo.

**Termos, privacidade e segurança**
- [`TERMOS_E_PRIVACIDADE.md`](./TERMOS_E_PRIVACIDADE.md) — onde estão os textos, a história de cada versão e como publicar.
- [`TERMO_DE_PARTICIPACAO_GRUPO_FEIRINHA_TOP.md`](./TERMO_DE_PARTICIPACAO_GRUPO_FEIRINHA_TOP.md) — rascunho do combinado com quem trabalhar no grupo Feirinha Top (horas como anotação só da pessoa, o que a prestação de contas mostra, retirada).
- [`TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md`](./TERMOS_DE_USO_PROTECAO_CONTRA_GOLPES.md) — as cláusulas anti-golpe e o mecanismo atrás de cada uma.
- [`GUIA_RACIOCINIO_SEGURANCA.md`](./GUIA_RACIOCINIO_SEGURANCA.md) — como pensar segurança neste sistema; a versão adversária das jornadas.
- [`GUIA_ALERTAS_SEGURANCA.md`](./GUIA_ALERTAS_SEGURANCA.md) — o que cada alerta do painel significa.
- [`SEGURANCA_HASH_SALT_PEPPER.md`](./SEGURANCA_HASH_SALT_PEPPER.md) — os segredos do sistema, explicados.

**Rodar, operar e testar**
- [`DEPLOY_VPS.md`](./DEPLOY_VPS.md) — pôr a feirinha num servidor próprio: firewall, imagens, segredos, backup e as conferências de segurança. Ainda não percorrido de ponta a ponta.
- [`ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md`](./ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md) — a lista de conferência antes de deixar pessoas reais usarem a sua feirinha: jornadas, segurança, backup restaurado, vigia, LGPD e plano de incidente, explicados para iniciantes. Ainda não percorrida de ponta a ponta.
- [`ETIQUETAS_E_VERSAO_DO_SERVIDOR.md`](./ETIQUETAS_E_VERSAO_DO_SERVIDOR.md) — o que é uma etiqueta do git e a rotina de anotar qual versão está no servidor (`scripts/marcar-producao.sh`): primeiro deploy, cada atualização, voltar atrás e como consertar um engano.
- [`ATUALIZAR_TUNEL_CLOUDFLARE.md`](./ATUALIZAR_TUNEL_CLOUDFLARE.md) — quando o endereço do túnel muda.
- [`JORNADAS_A_PERCORRER.md`](./JORNADAS_A_PERCORRER.md) — as jornadas por persona.
- [`estudos/dominar_o_sistema/`](./estudos/dominar_o_sistema/00_GUIA_GERAL.md) — treze roteiros, tela a tela.
- [`RELATORIO_ACESSOS_GRUPO.md`](./RELATORIO_ACESSOS_GRUPO.md), [`SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md`](./SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md), [`TESTE_MANUAL_ESTOQUE_DE_GRUPO.md`](./TESTE_MANUAL_ESTOQUE_DE_GRUPO.md), [`TESTE_MANUAL_REPASSES_DE_GRUPO.md`](./TESTE_MANUAL_REPASSES_DE_GRUPO.md), [`ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md`](./ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md) — roteiros de teste manual, com elenco fictício.
- [`TOOLCHAIN_AND_DEPENDENCIES.md`](./TOOLCHAIN_AND_DEPENDENCIES.md) — pnpm, lockfile, auditoria de dependências.
- [`../API/docs/`](../API/docs/) — ZARC (risco de plantio), seed do marketplace, detecção de IP.

**O que não está aqui.** Notas pessoais, conversas com terceiros, análise de estratégia e da exposição jurídica da operadora, revisões de segurança com itens abertos e a configuração desta instância (domínios, servidor, backups, CI) ficam numa pasta fora do git. A regra do que fica fora está em `privado/LEIAME.md`, que também não é versionado: em resumo, nada sobre pessoas reais, custos, segredos ou falhas ainda não corrigidas. Alguns documentos antigos ainda citam, pelo nome, arquivos que foram para lá; a informação que importa está no `DECISION_LOG.md` e no explicador.
