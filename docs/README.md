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
├── deploy/vps/               # modelo de compose, Caddyfile e scripts para um servidor próprio
├── SECURITY.md, CONTRIBUTING.md  # como avisar de uma falha; como contribuir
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

Você precisa de **Docker** com o Docker Compose (https://docs.docker.com/get-docker/) e de **git**. Nada mais é instalado na sua máquina: Node, pnpm e Postgres rodam dentro dos contêineres.

### 1. Clonar

```bash
git clone <endereço-do-repositório> feirinha_top
cd feirinha_top
```

### 2. Senha do banco

```bash
mkdir -p API/secrets
echo 'uma-senha-forte' > API/secrets/db-password.txt
```

### 3. Arquivos de ambiente

Copie os modelos e edite:

```bash
cp API/exemplo.env.docker API/.env.docker
cp API/exemplo.env.test   API/.env.test
cp frontend/exemplo.env.docker frontend/.env.docker
```

Cada variável está explicada dentro dos próprios arquivos. Para rodar só no computador, basta:

- em `API/.env.docker`: `EMAIL_VERIFY_SECRET` e os demais segredos com valores aleatórios longos (`openssl rand -hex 32` gera um); `FRONTEND_BASE_URL=http://localhost:5173`.
- em `frontend/.env.docker`: `VITE_API_URL=http://localhost:3000`.

**E-mail.** O cadastro por senha exige confirmar o e-mail, e o link de confirmação sai por e-mail. Sem um transporte configurado a API só registra no log que pulou o envio. Duas saídas: configurar o `SMTP_*` do `API/.env.docker` (o modelo mostra como usar uma senha de app do Gmail) ou entrar com o Google (passo 7), que já cria a conta com o e-mail confirmado.

### 4. Subir

```bash
docker compose up
```

Três contêineres sobem: `frontend` (app, porta 5173), `api` (servidor, porta 3000, serviço `server` no compose) e `database` (Postgres, porta 5432). As portas ficam só em `127.0.0.1`.

### 5. Criar as tabelas (só na primeira vez)

Com os contêineres de pé, em outro terminal, da pasta `feirinha_top`:

```bash
API/scripts/rebuild-db-from-schema.sh
```

Num banco vazio o script só aplica o `criacao_das_tabelas.sql` (o pré-voo nota que não há nada a perder). Num banco que já tem dados ele também funciona, porque preserva os dados; o que vale em todos os casos é a seção "O banco de dados" acima e, para mudar o banco de uma instância com dados reais, o ritual da seção 12.1 do `EXPLICADOR_GERAL_DO_SISTEMA.md`.

### 5b. Dados de exemplo (opcional)

Para ver o sistema cheio sem clicar em tudo à mão — oito contas, duas dezenas de anúncios, dois grupos em Londrina/PR com produção, finanças, pedidos em todos os status, entregas, repasses e avaliações:

```bash
docker exec -w /repo/API api npm run seed:marketplace
```

Entre com qualquer um dos e-mails que o script imprime no fim (`maria.seller@example.com`, `pedro.buyer@example.com`…), senha `Senha123!`. É idempotente (rodar de novo não duplica) e `--reset` apaga só o que ele criou. Detalhes em [`../API/docs/MARKETPLACE_SEED.md`](../API/docs/MARKETPLACE_SEED.md). Os comprovantes de Pix do seed são linhas sem arquivo no bucket — o visor deles devolve 404, de propósito.

### 6. Abrir

http://localhost:5173. Crie uma conta e confirme o e-mail (ou entre com o Google).

### 7. Entrar com o Google (opcional, mas o caminho mais simples)

O botão só aparece quando o ID do cliente OAuth está nos dois lados: `VITE_GOOGLE_CLIENT_ID` em `frontend/.env.docker` e `GOOGLE_CLIENT_ID` em `API/.env.docker`, com o **mesmo** valor. O passo a passo no Google Cloud está em [`LOGIN_COM_GOOGLE.md`](./LOGIN_COM_GOOGLE.md). O resumo:

1. Crie um projeto no https://console.cloud.google.com e uma **tela de permissão OAuth** do tipo Externo, com os escopos básicos (`email`, `profile`, `openid`).
2. Crie uma credencial **ID do cliente OAuth**, tipo Aplicativo da Web. Em "Origens JavaScript autorizadas" coloque o endereço do **app**: `http://localhost:5173` e, se for usar túnel, o endereço do túnel do app (passo 8). Não precisa de URI de redirecionamento.
3. Enquanto a tela de permissão estiver em **modo de teste**, só os e-mails cadastrados em **"Usuários de teste"** conseguem entrar. Adicione ali o seu e-mail e o de quem vai testar (até 100). Publicar o app libera para qualquer pessoa.
4. Copie o ID do cliente para os dois arquivos e recrie os contêineres: `docker compose up -d --force-recreate server frontend` (um `restart` não relê o `.env`).
5. O Google exige um link de política de privacidade: publique a Política em `/admin/termos` (passo 9).

### 8. Pôr online de graça, com túneis da Cloudflare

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

Ele não mexe no `API/.env.docker`. O que faz, nesta ordem: sobe os contêineres da B (`database-b`, `api-b`, `frontend-b`) com o mesmo código da sua pasta; cria o banco dela do arquivo SQL canônico; semeia contas, anúncios, grupos e pedidos de exemplo (o `seed-marketplace.ts` completo, uns dois minutos na primeira vez); cadastra cada feirinha na lista de confiança da outra; e busca os dois catálogos na hora. Pode rodar de novo quantas vezes quiser.

| | No navegador | Conta |
|---|---|---|
| Feirinha A (a sua) | `http://localhost:5173` | a sua |
| Feirinha do Vale | `http://127.0.0.1:5174` | `maria.seller@example.com` / `Senha123!` (vende e modera na B) |

Na B use sempre `127.0.0.1`, não `localhost`: o navegador guarda a sessão por nome de máquina, sem olhar a porta, e é a diferença de nome que deixa as duas sessões abertas ao mesmo tempo.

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

**Em produção.** O `deploy/vps/Caddyfile` já encaminha `https://<site>/federacao/catalogo` para a API, então a outra operadora só precisa saber o endereço do seu site. As fotos dos anúncios de fora são copiadas para o seu próprio acervo (pasta `federacao/` do bucket).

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
- [`ATUALIZAR_TUNEL_CLOUDFLARE.md`](./ATUALIZAR_TUNEL_CLOUDFLARE.md) — quando o endereço do túnel muda.
- [`JORNADAS_A_PERCORRER.md`](./JORNADAS_A_PERCORRER.md) — as jornadas por persona.
- [`estudos/dominar_o_sistema/`](./estudos/dominar_o_sistema/00_GUIA_GERAL.md) — treze roteiros, tela a tela.
- [`RELATORIO_ACESSOS_GRUPO.md`](./RELATORIO_ACESSOS_GRUPO.md), [`SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md`](./SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md), [`TESTE_MANUAL_ESTOQUE_DE_GRUPO.md`](./TESTE_MANUAL_ESTOQUE_DE_GRUPO.md), [`TESTE_MANUAL_REPASSES_DE_GRUPO.md`](./TESTE_MANUAL_REPASSES_DE_GRUPO.md), [`ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md`](./ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md) — roteiros de teste manual, com elenco fictício.
- [`TOOLCHAIN_AND_DEPENDENCIES.md`](./TOOLCHAIN_AND_DEPENDENCIES.md) — pnpm, lockfile, auditoria de dependências.
- [`../API/docs/`](../API/docs/) — ZARC (risco de plantio), seed do marketplace, detecção de IP.

**O que não está aqui.** Notas pessoais, conversas com terceiros, análise de estratégia e da exposição jurídica da operadora, revisões de segurança com itens abertos e a configuração desta instância (domínios, servidor, backups, CI) ficam numa pasta fora do git. A regra do que fica fora está em `privado/LEIAME.md`, que também não é versionado: em resumo, nada sobre pessoas reais, custos, segredos ou falhas ainda não corrigidas. Alguns documentos antigos ainda citam, pelo nome, arquivos que foram para lá; a informação que importa está no `DECISION_LOG.md` e no explicador.
