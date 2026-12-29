# Deploy num servidor próprio

Como pôr a sua feirinha no ar num servidor alugado (VPS), com endereço fixo,
HTTPS e backup, e o que precisa de cuidado humano para ela continuar segura.

> **Este caminho ainda não foi percorrido de ponta a ponta.** Quem escreveu o
> sistema ainda não fez o deploy dele, porque o sistema ainda não está pronto:
> as jornadas de uso ainda estão sendo conferidas uma a uma e a varredura de
> segurança que antecede o deploy ainda não foi feita. Até lá ele só roda em
> computador pessoal, com túnel (o caminho do [`README.md`](./README.md)).
>
> O que está aqui vem da leitura do código e dos arquivos de
> [`deploy/vps/`](../deploy/vps/), não de um servidor que já esteja de pé. Os
> comandos foram conferidos contra o código, mas a sequência inteira nunca
> rodou. Se um passo falhar, o mais provável é que o erro seja do guia: avise
> (uma issue serve; se for falha de segurança, siga o
> [`SECURITY.md`](rascunhos/SECURITY.md)).
>
> Pelo mesmo motivo: **não ponha dados de pessoas reais numa instalação feita
> hoje.** Use para testar e aprender.

O que conferir em volta do deploy, antes de deixar pessoas reais usarem a
instalação (jornadas, rodada de segurança, backup restaurado, plano de
incidente), está em
[`ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md`](./ANTES_DE_ENTRAR_GENTE_DE_VERDADE.md).

Para só ver o sistema funcionando, não precisa de nada disto: o
[`README.md`](./README.md) sobe tudo no seu computador em um comando.

---

## A forma

```
celular → Cloudflare → o seu servidor
                         ├─ caddy     (HTTPS; recebe os dois endereços)
                         ├─ frontend  (as telas)
                         ├─ api       (o servidor)
                         └─ database  (PostgreSQL, num volume da máquina)
                       → acervo de arquivos (fotos, comprovantes, backups)
```

Só o Caddy fala com a internet. A API, as telas e o banco existem apenas na
rede interna dos contêineres.

No servidor tudo mora em `/srv/feirinha`. Os arquivos de `deploy/vps/` são os
canônicos: no servidor você só edita `.env`, `backup.env` e `secrets/`.

## 1. O que você precisa antes

| O quê | Para quê |
|---|---|
| Um domínio seu | Dois endereços: o do site (`SEU-DOMINIO`) e o da API (`api.SEU-DOMINIO`). Os dois precisam estar no mesmo domínio: a sessão usa um cookie que só funciona assim. |
| Conta na Cloudflare (grátis) | Fica na frente do servidor: esconde o IP dele, filtra robôs, dá o captcha do login (Turnstile) e pode guardar os arquivos (R2). |
| Um servidor Linux com IP público | O modelo foi dimensionado para 1 vCPU, 4 GB de memória e 50 GB de disco, com Debian 12. Menos que isso ninguém testou. |
| Um lugar para os arquivos | Dois "buckets" compatíveis com S3 (um público para fotos, um privado para comprovantes e documentos) e um terceiro só para backups. |
| Um envio de e-mail (SMTP) | Verificação de conta e redefinição de senha. |
| As chaves dos serviços que for usar | Moderação de imagens, localização por GPS, Melhor Envio, Entrar com Google. Cada uma está explicada no modelo [`API/exemplo.env.docker`](../API/exemplo.env.docker). |
| Docker no seu computador | Para construir as imagens (seção 4). |

## 2. A máquina e o firewall

1. Crie um usuário com `sudo`, entre **só por chave SSH** e desligue o login
   de `root` e o login por senha. Instale `fail2ban` e `unattended-upgrades`
   (correções de segurança do sistema entram sozinhas).
2. Instale o Docker com o plugin compose pelo guia oficial
   (https://docs.docker.com/engine/install/debian/).
3. Feche as portas. Entram só três: 22 (SSH), 80 e 443 (o site). As portas
   80 e 443 devem aceitar **somente a Cloudflare**; com elas abertas a todos,
   quem descobre o IP do servidor fala direto com ele, sem passar pelo filtro
   e pelos limites da Cloudflare.

> **O Docker passa por cima do `ufw`.** Porta publicada por contêiner (o
> Caddy publica 80 e 443) é aberta pelo próprio Docker, antes das regras do
> `ufw`. O `ufw status` mostra tudo fechado e a porta está aberta para o
> mundo.

Por isso a regra das portas 80 e 443 tem de ficar **fora da máquina**, no
firewall do painel do seu provedor (ele age antes do servidor, o Docker não
o alcança):

- 22: só do IP de onde você administra;
- 80 e 443: só das faixas da Cloudflare (https://www.cloudflare.com/ips/);
- o resto: fechado.

Se o seu provedor não tem firewall no painel, a regra precisa ir na cadeia
`DOCKER-USER` do `iptables`
(https://docs.docker.com/engine/network/packet-filtering-firewalls/). Este
guia não cobre esse caminho.

Depois de subir (seção 6), **prove de fora**, de outra rede, com o IP do
servidor em mãos:

```sh
curl -sk -m 8 --resolve SEU-DOMINIO:443:IP-DO-SERVIDOR https://SEU-DOMINIO/
```

Tem de dar tempo esgotado. Se responder, a porta está aberta para o mundo.

## 3. DNS na Cloudflare

- Dois registros `A`, `SEU-DOMINIO` e `api.SEU-DOMINIO`, apontando para o IP
  do servidor, os dois com o proxy ligado (nuvem laranja).
- SSL/TLS no modo **Full (strict)**.
- Na primeira subida, o Caddy pede o certificado sozinho. Se falhar
  (`docker compose logs caddy`), desligue o proxy dos dois registros (nuvem
  cinza), reinicie o Caddy, confirme o certificado e volte para laranja.
- Crie um widget do **Turnstile** para o seu domínio. Ele dá duas chaves: a
  pública entra na imagem das telas (seção 4), a secreta no `.env`
  (seção 5).

O sistema foi desenhado com a Cloudflare na frente e é esse o caminho deste
guia. Sem ela, a leitura do código indica que o IP do visitante continua
sendo lido certo (o Caddy ignora o cabeçalho de quem não está nas faixas
confiadas), mas as portas 80 e 443 ficam abertas a todos e ninguém testou.

## 4. Construir as imagens

O repositório não publica imagens prontas: cada feirinha constrói as suas,
porque o endereço da API, a chave do captcha e o nome da feirinha ficam
gravados dentro da imagem das telas.

Há dois caminhos. **Pela esteira** (seção 10.1), o GitHub constrói e publica
as imagens a cada push na branch `producao`, e você pula o resto desta
seção. **À mão**, é como segue.

No seu computador, na raiz do repositório (o contexto de construção é a
raiz, não as subpastas):

```sh
TAG=$(git rev-parse --short HEAD)      # o commit vira o nome da versão
REG=ghcr.io/SEU-USUARIO                # ou outro registro de imagens seu

docker build --file API/Dockerfile --target production \
  --tag $REG/feirinha-api:$TAG .

docker build --file frontend/dockerfile_production/Dockerfile \
  --build-arg VITE_API_URL=https://api.SEU-DOMINIO \
  --build-arg VITE_TURNSTILE_SITE_KEY=CHAVE-PUBLICA-DO-TURNSTILE \
  --build-arg VITE_NOME_DA_FEIRINHA="Nome da sua feirinha" \
  --tag $REG/feirinha-frontend:$TAG .

docker push $REG/feirinha-api:$TAG
docker push $REG/feirinha-frontend:$TAG
```

- `VITE_TURNSTILE_SITE_KEY` é obrigatória: sem ela a construção para.
- `VITE_NOME_DA_FEIRINHA` é opcional (sem ela, "Feirinha Top") e deve ter o
  mesmo valor de `NOME_DA_FEIRINHA` no `.env` do servidor.
- `VITE_GOOGLE_CLIENT_ID` (outro `--build-arg`) liga o botão "Entrar com
  Google"; ver [`LOGIN_COM_GOOGLE.md`](./LOGIN_COM_GOOGLE.md).
- Nada do que vai em `--build-arg` é segredo: tudo isso é baixado pelo
  navegador de quem abre o site. Segredo nenhum entra em imagem.
- Computador com processador ARM (Mac M1 em diante) e servidor Intel/AMD:
  acrescente `--platform linux/amd64` aos dois `docker build`.
- Antes de enviar, dá para subir as duas imagens no seu computador e ver se
  abrem: `docker compose -f compose.prod.yaml up --build`.

**Sem registro de imagens:** no lugar dos `docker push`, mande as imagens
direto para o servidor:

```sh
docker save $REG/feirinha-api:$TAG $REG/feirinha-frontend:$TAG | ssh USUARIO@IP-DO-SERVIDOR docker load
```

Se o registro for privado, o servidor precisa de `docker login` nele antes
de baixar.

## 5. Montar /srv/feirinha

No servidor:

```sh
sudo mkdir -p /srv/feirinha/{init,secrets,backups}
sudo chown -R $USER: /srv/feirinha
```

Do seu computador, na raiz do repositório:

```sh
DESTINO=USUARIO@IP-DO-SERVIDOR
scp deploy/vps/compose.yaml deploy/vps/Caddyfile deploy/vps/backup.sh \
    deploy/vps/capacidade.sh deploy/vps/testar-restauracao.sh \
    deploy/vps/atualizar.sh deploy/vps/feirinha-atualizar.service \
    deploy/vps/feirinha-atualizar.timer $DESTINO:/srv/feirinha/
scp API/banco_de_dados/criacao_das_tabelas.sql $DESTINO:/srv/feirinha/init/
scp API/exemplo.env.docker $DESTINO:/srv/feirinha/.env
ssh $DESTINO 'chmod +x /srv/feirinha/*.sh'
```

O `compose.yaml` não se edita no servidor: o endereço das imagens vem do
`.env` (`IMAGE_REPO`, logo abaixo). Pela esteira, a linha do
`criacao_das_tabelas.sql` pode ser pulada: o `atualizar.sh primeira-vez`
tira esse arquivo de dentro da imagem, na versão certa.

### 5.1 Os segredos

**Tudo gerado para este servidor, nada copiado do seu computador.** Segredo
compartilhado entre dois ambientes significa que o mais fraco decide a
segurança dos dois: um computador pessoal com túnel aberto não pode ter a
mesma chave do servidor.

```sh
cd /srv/feirinha
openssl rand -hex 32 > secrets/db-password.txt    # a senha do banco (só letras e números)
openssl rand -base64 48                           # rode uma vez para CADA segredo do .env
chmod 600 .env
chmod 700 secrets
chmod 644 secrets/db-password.txt
```

A senha do banco fica legível (`644`) dentro de uma pasta fechada (`700`). O
contêiner do banco roda com um usuário próprio, diferente do seu, e lê esse
arquivo de dentro do contêiner: com `600` ele não consegue abrir e o banco
não sobe. Quem protege o arquivo dos outros usuários do servidor é a pasta.

### 5.2 O `.env`

O arquivo que você copiou é o modelo comentado: cada variável tem, em cima
dela, o que faz e de onde vem o valor. Preencha como o modelo manda e, além
disso:

Acrescente no topo (usadas pelo compose e pelo Caddy):

```env
APP_DOMAIN=SEU-DOMINIO
API_DOMAIN=api.SEU-DOMINIO
ACME_EMAIL=um-email-seu          # a autoridade do certificado avisa por ele
IMAGE_REPO=ghcr.io/seu-usuario   # de onde vêm as imagens, em minúsculas
IMAGE_TAG=producao               # pela esteira; à mão, o TAG da seção 4
CSP_IMG_SRC=https://ENDERECO-PUBLICO-DAS-FOTOS https://i.ytimg.com
```

Confira estas, uma por uma:

| Variável | Valor no servidor |
|---|---|
| `NODE_ENV` | `production`. É a linha mais importante do arquivo: quase todas as travas dependem dela. |
| `DATABASE_URL` | Com a senha de `secrets/db-password.txt` no lugar de `SENHA_DO_BANCO_DE_DADOS`. |
| `FRONTEND_BASE_URL` | `https://SEU-DOMINIO`. Os links dos e-mails saem daqui, e o endereço entra sozinho na lista de sites aceitos pela API. |
| `TURNSTILE_SECRET_KEY` | A chave secreta do Turnstile. |
| `EMAIL_VERIFY_SECRET`, `PASSWORD_PEPPER`, `SESSION_TOKEN_PEPPER`, `ARGON2_PEPPER` | Um `openssl rand -base64 48` para cada. |
| `TWO_FACTOR_SECRET_KEY` | `openssl rand -hex 32` (64 caracteres hexadecimais). Cifra no banco a semente do 2FA de aplicativo. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Par novo: `npx web-push generate-vapid-keys`. |
| `SPACES_*` | O acervo de arquivos. Com Cloudflare R2, `SPACES_PRIVATE_BUCKET` é obrigatória. |
| `SIGHTENGINE_API_USER`, `SIGHTENGINE_API_SECRET` | Preenchidas. Sem elas as fotos entram **sem conferência**. |
| `NOME_DA_FEIRINHA` | O mesmo nome dado na imagem das telas. |
| `MOTOBOY`, `ZARC_E_CLIMA` | **Sem a linha**, se a sua feirinha não vai usar o motoboy pelo WhatsApp ou as telas do risco ZARC. Num servidor as duas vêm desligadas: as rotas dessas partes não existem (respondem 404) e o app esconde as telas. `=true` liga cada uma. |

Com `NODE_ENV=production` a API **se recusa a subir** se:

- faltar `TURNSTILE_SECRET_KEY`, `FRONTEND_BASE_URL`, `EMAIL_VERIFY_SECRET`,
  `PASSWORD_PEPPER`, um entre `SESSION_TOKEN_PEPPER` e `ARGON2_PEPPER`,
  `TWO_FACTOR_SECRET_KEY` (64 hexadecimais) ou, com R2,
  `SPACES_PRIVATE_BUCKET`;
- um desses segredos estiver com o texto de exemplo do repositório ou tiver
  menos de 32 caracteres;
- alguma chave de desenvolvimento estiver ligada (a tabela de "o que nunca
  pode estar no servidor", mais abaixo).

Ela também não sobe com `NODE_ENV` vazio ou com um valor que não seja
`production`, `staging`, `development` ou `test` — um `prod` digitado errado
poria o servidor em modo de desenvolvimento. O `compose.yaml` do servidor fixa
`NODE_ENV=production` por cima do `.env`. O registro diz o que falta
(`docker compose logs api`).

**Guarde uma cópia do `.env` fora do servidor**, num cofre de senhas. Perder
o `PASSWORD_PEPPER` significa que nenhuma conta consegue mais entrar; trocar
o `SESSION_TOKEN_PEPPER` desloga todo mundo; perder a `TWO_FACTOR_SECRET_KEY`
obriga quem usa o 2FA de aplicativo a configurá-lo de novo.

Use chaves de serviço separadas quando o serviço permitir: a chave do acervo
de fotos só alcança os buckets do site; a do backup, só o bucket de backup.

## 6. Subir pela primeira vez

```sh
cd /srv/feirinha
docker compose pull          # pule se mandou as imagens com docker save
docker compose up -d
docker compose ps            # tudo "running", api e database "healthy"
curl -s https://api.SEU-DOMINIO/health
```

**Pela esteira**, no lugar das três primeiras linhas:

```sh
cd /srv/feirinha
sudo ./atualizar.sh primeira-vez
```

Ele baixa as imagens, tira de dentro delas o arquivo que cria o banco, sobe
tudo, espera a API ficar saudável e anota as migrações que a versão já traz.
Se a API não ficar saudável, o motivo está em `sudo docker compose logs api`
(quase sempre uma variável do `.env`).

Na primeira subida, com o volume do banco vazio, o Postgres cria todas as
tabelas a partir de `init/criacao_das_tabelas.sql`. Isso acontece **uma vez
só**; depois, mudança de esquema chega por migração (seção 10).

Agora faça a prova de fora da seção 2 e a conferência da seção 14.

**Anote no git o que foi para o servidor.** Com a conferência aprovada, no
seu computador, na raiz do repositório:

```sh
scripts/marcar-producao.sh marcar
```

O script marca o commit das imagens com a branch `producao` ("o que está no
servidor agora") e com uma etiqueta datada (`producao-AAAA-MM-DD`). São só
marcas: o código continua um só, e o desenvolvimento segue na `main`. Daqui
em diante ninguém precisa lembrar de cabeça qual versão está no ar: o
`scripts/marcar-producao.sh ver` mostra, e mostra também o que mudou desde
então. Ele só envia as marcas para o GitHub se você responder que sim.

O que é uma etiqueta, a rotina passo a passo e como consertar um engano
estão em [`ETIQUETAS_E_VERSAO_DO_SERVIDOR.md`](./ETIQUETAS_E_VERSAO_DO_SERVIDOR.md).

## 7. A primeira conta, as permissões e os Termos

1. Crie a sua conta pelo site, como qualquer pessoa.
2. Moderação, painel de segurança, publicação dos Termos e conferência das
   mensalidades são permissões de plataforma. No computador pessoal elas são
   dadas por script; a imagem de produção não leva os scripts, então no
   servidor a primeira concessão é feita direto no banco:

```sh
cd /srv/feirinha
docker compose exec -T database sh -c \
  'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -v email="SEU-EMAIL"' <<'SQL'
INSERT INTO usuario_funcionalidade_acesso (usuario_id, funcionalidade_id, acesso_id, granted_by)
SELECT u.id, f.id, a.id, u.id
FROM usuario u, funcionalidade f, acesso a
WHERE u.email = :'email'
  AND a.acesso = 'gerenciar'
  AND f.funcionalidade IN ('moderacao', 'seguranca', 'compliance', 'mensalidades')
  AND NOT EXISTS (
    SELECT 1 FROM usuario_funcionalidade_acesso x
    WHERE x.usuario_id = u.id AND x.funcionalidade_id = f.id
      AND x.acesso_id = a.id AND x.deleted_at IS NULL);
SQL
```

   Tem de responder `INSERT 0 4`. `INSERT 0 0` quer dizer que o e-mail não
   tem conta (ou que as permissões já existiam). Daí em diante, as próximas
   pessoas recebem permissão pela tela Segurança → Permissões.
3. Em `/admin/termos`, carregue os textos dos Termos de Uso e da Política de
   Privacidade, preencha nome, e-mail de contato e cidade/UF e publique. Sem
   versão publicada ninguém passa da tela de aceite.

Os textos em `frontend/src/legal/` foram escritos para a Feirinha Top. Na sua
feirinha, **quem responde pelos dados das pessoas e pelo que os Termos
prometem é você**. Leia inteiros, troque o que não vale para o seu caso e,
se puder, mostre a quem entende de direito antes de publicar.

A licença (AGPL) também pede uma coisa de quem opera: se você mudar o código,
precisa oferecer o código da sua versão a quem usa o seu site.

## 8. Backup e restauração

O `backup.sh` faz uma cópia do banco inteiro, guarda 7 diárias e as de
domingo por 8 semanas, e manda para fora da máquina.

1. Instale `rclone` e `age` (`sudo apt install rclone age`).
2. `rclone config`: um destino do tipo S3 apontando para o bucket **só de
   backups**, com uma chave que só escreve nele. Assim nem um invasor no
   servidor consegue ler ou apagar o histórico.
3. No seu computador, `age-keygen` gera um par de chaves. A pública vai para
   o servidor; a privada **não mora no servidor**, vai para o cofre de
   senhas. O backup é o banco inteiro (e-mails, CPF, chaves Pix): sem
   cifrar, quem pega o arquivo pega tudo.
4. Crie `/srv/feirinha/backup.env`:

```env
RCLONE_REMOTE=NOME-DO-DESTINO:NOME-DO-BUCKET
BACKUP_AGE_RECIPIENT=age1...
```

5. `sudo crontab -e`:

```
17 3 * * * /srv/feirinha/backup.sh >> /var/log/feirinha-backup.log 2>&1
```

6. No bucket, uma regra de ciclo de vida que apague cópias velhas (o
   `rclone` só copia, nunca apaga).

**Backup que nunca foi restaurado não conta.** Antes de entrar gente de
verdade, e depois a cada três meses, rode o ensaio. Ele restaura num banco
separado, compara a contagem das tabelas e apaga o banco de teste; nunca
escreve no banco em uso:

```sh
AGE_IDENTITY=/root/chave-age.txt /srv/feirinha/testar-restauracao.sh
```

(Traga a chave privada só para o ensaio e apague depois.)

Se o provedor oferecer cópia diária da máquina inteira, vale como segunda
camada.

## 9. Capacidade e vigia

- **Aviso de queda:** um monitor de disponibilidade gratuito em
  `https://api.SEU-DOMINIO/health`, avisando o seu celular. O `/health`
  consulta o banco; com o banco fora, responde 503. Ligue também o alerta
  de tempo de resposta (2 segundos é um bom limite).
- **Aviso de limite:** o `capacidade.sh` lê disco, tamanho do banco, memória
  e carga uma vez por dia e só avisa quando algum passa do limite. O canal
  de aviso e os limites ficam no `backup.env` (o cabeçalho do script
  explica). `sudo crontab -e`:

```
47 7 * * * /srv/feirinha/capacidade.sh >> /var/log/feirinha-capacidade.log 2>&1
```

  Teste o canal uma vez: `LIM_DISCO=0 /srv/feirinha/capacidade.sh` tem de
  fazer o aviso chegar.
- **Quando o aviso chegar:** primeiro o barato (`docker system prune -f`,
  conferir a pasta `backups/`). Se o disco, a memória ou a carga sobem dois
  meses seguidos, troque de plano no provedor, depois de um `backup.sh`
  manual. Os limites do script foram escolhidos para 1 vCPU; com mais,
  ajuste `LIM_CARGA`.
- **Registros:** `docker compose logs -f api` (o compose já limita o tamanho
  dos arquivos de registro).

## 10. Atualizar para uma versão nova

1. Veja o que vai entrar. No seu computador, na raiz do repositório:

   ```sh
   scripts/marcar-producao.sh ver
   ```

   Ele mostra a versão que está no servidor, os commits novos desde ela e
   **as migrações de banco que ainda não foram aplicadas lá**. Leia também
   o `DIARIO_DE_BORDO.md` e o `docs/DECISION_LOG.md` desse período.
2. Construa as imagens do commit novo (seção 4) e copie de novo os arquivos
   de `deploy/vps/` (seção 5), refazendo a troca do endereço das imagens no
   `compose.yaml`.
3. **Backup manual antes:** `/srv/feirinha/backup.sh`.
4. Aplique as migrações que ainda não aplicou, na ordem das datas do nome:

```sh
docker compose exec -T database sh -c \
  'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -v ON_ERROR_STOP=1' \
  < migracao_AAAA-MM-DD_nome.sql
```

   O banco não guarda quais migrações já rodaram. Quem sabe é o git: a
   lista do passo 1 são exatamente as que entraram depois da última versão
   marcada. Uma instalação nova já nasce com todas as migrações que
   existiam no dia em que foi criada.
5. Troque `IMAGE_TAG` no `.env` e rode `docker compose pull && docker compose up -d`.
6. Faça a conferência da seção 14.
7. Com a conferência aprovada, marque a versão nova:
   `scripts/marcar-producao.sh marcar`. **Não pule este passo:** é ele que
   faz a lista do passo 1 estar certa na próxima atualização.

**Só para quem já tinha a feirinha no ar antes de 12/12/2026:** até essa
data a foto de um lançamento de Finanças (gasto ou ganho) era guardada como foto comum, com
endereço público. Daí em diante ela vai para o bucket privado. Para levar
as antigas para lá, rode uma vez, depois de subir a versão nova:

```sh
# primeiro sem alterar nada: só conta e lista
docker compose exec -T api node -e "require('./dist/services/gasto/moverComprovantesParaCofre').moverComprovantesAntigosParaCofre({}).then(r => { console.log(JSON.stringify(r, null, 2)); process.exit(0) })"
# depois, para valer
docker compose exec -T api node -e "require('./dist/services/gasto/moverComprovantesParaCofre').moverComprovantesAntigosParaCofre({ aplicar: true }).then(r => { console.log(JSON.stringify(r, null, 2)); process.exit(0) })"
```

A rotina copia cada arquivo para o bucket privado, confere a cópia e só
então apaga o público. Pode ser rodada de novo sem risco. O que ela não
move (uma imagem que também é foto de anúncio ou de perfil) sai na lista
`puladas`. Instalação nova não precisa disto.

**Voltar atrás:** ponha o `IMAGE_TAG` anterior no `.env` e
`docker compose up -d`. O `IMAGE_TAG` de cada deploy está anotado na etiqueta
dele (`git tag -n3 --list 'producao-*'`); depois de voltar, marque de novo
com `scripts/marcar-producao.sh marcar <commit>`. Isso desfaz o código, não o banco: se a versão nova
aplicou migração, a volta completa é restaurar o backup do passo 3.

**Nunca** rode `rebuild-db-from-schema.sh` num banco com dados de pessoas
reais. É ferramenta de computador pessoal.

## 10.1 A esteira: o servidor busca a versão nova

A seção 10 é o caminho à mão. Este é o automático. Ele foi testado numa
bancada (registro de imagens local e um servidor de mentira), não num
servidor de verdade.

```
seu computador ──push na branch producao──▶ GitHub
                                             │ constrói as duas imagens
                                             ▼
                                   registro de imagens (GHCR)
                                             ▲
              servidor ── pergunta a cada 5 minutos se há versão nova
```

**O GitHub nunca entra no servidor.** Nenhuma porta se abre para ele e
nenhuma chave do servidor fica guardada lá: o firewall da seção 2 continua
como está. Quem busca é o servidor, e só para baixar imagem.

### As três peças

| Peça | Onde fica | O que faz |
|---|---|---|
| [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) | no GitHub | A cada push na branch `producao`, constrói as imagens e publica com dois nomes: o do commit e `producao`. |
| [`deploy/vps/atualizar.sh`](../deploy/vps/atualizar.sh) | no servidor | Vê se o nome `producao` aponta para imagens novas. Se sim: backup, troca, confere a saúde; se a versão nova não ficar saudável, volta à anterior. |
| `feirinha-atualizar.timer` | no servidor | O relógio que roda o script a cada 5 minutos. |

### Configurar no GitHub, uma vez

Em **Settings → Environments → New environment**, crie o ambiente `producao`
e ponha nele, como **variáveis** (não como segredos: tudo isto é baixado pelo
navegador de quem abre o site):

| Variável | Valor |
|---|---|
| `VITE_API_URL` | `https://api.SEU-DOMINIO` (obrigatória) |
| `VITE_TURNSTILE_SITE_KEY` | a chave pública do Turnstile (obrigatória) |
| `VITE_NOME_DA_FEIRINHA` | o nome da sua feirinha (opcional) |
| `VITE_GOOGLE_CLIENT_ID` | liga o "Entrar com Google" (opcional) |

No mesmo ambiente:

- **Deployment branches and tags:** só a branch `producao`.
- **Required reviewers:** você. Cada deploy passa a esperar o seu toque em
  "Approve" antes de construir. É a trava contra alguém que consiga empurrar
  para a `producao` sem ser você.

Segredo nenhum vai para o GitHub. Os segredos da feirinha ficam só no `.env`
do servidor.

**Os pacotes de imagem.** Depois da primeira execução, as duas imagens
aparecem no seu perfil do GitHub, em *Packages*, como privadas. Escolha:

- **Deixar privadas:** o servidor precisa de `sudo docker login ghcr.io`, com
  um token do GitHub só de leitura de pacotes (`read:packages`).
- **Tornar públicas:** o servidor baixa sem credencial nenhuma. As imagens só
  trazem o código, que já é público, e os valores das variáveis acima.

### Configurar no servidor, uma vez

Com a pasta montada e o `.env` preenchido (seção 5), com
`IMAGE_REPO=ghcr.io/seu-usuario` e `IMAGE_TAG=producao`:

```sh
cd /srv/feirinha
sudo ./atualizar.sh primeira-vez
sudo cp feirinha-atualizar.service feirinha-atualizar.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now feirinha-atualizar.timer
```

### O deploy de cada dia

No seu computador:

```sh
scripts/marcar-producao.sh ver       # o que vai entrar e quais migrações traz
scripts/marcar-producao.sh marcar    # move a branch producao e envia
```

Responder "sim" ao envio é o que dispara a esteira. Aprove a execução no
GitHub, se ligou os revisores. Em alguns minutos o servidor troca a versão e,
se o canal de aviso estiver configurado (`ALERTA_URL` no `backup.env`, o
mesmo do aviso de limite da seção 9), avisa no celular.

### Quando a versão traz migração de banco

**Migração nunca entra sozinha.** O script vê que a versão nova traz uma
migração que este banco não recebeu, não troca nada e avisa. No servidor:

```sh
cd /srv/feirinha
sudo ./atualizar.sh migrar
```

Ele mostra a lista, pede confirmação, faz o backup, aplica uma por uma (cada
uma inteira ou nada) e só então troca a versão. As migrações viajam dentro
da imagem da API, em `/repo/banco`, então não é preciso copiar arquivo. As
recebidas ficam anotadas em `/srv/feirinha/migracoes-aplicadas.txt`.

### Os outros comandos

```sh
sudo ./atualizar.sh estado     # versão rodando, migrações, o que está pendente
sudo ./atualizar.sh agora      # confere já, sem esperar o relógio
sudo ./atualizar.sh voltar     # volta à versão anterior (não desfaz o banco)
sudo ./atualizar.sh pausar     # o relógio roda, mas não troca nada
sudo ./atualizar.sh retomar    # desfaz o pausar e o voltar
sudo journalctl -u feirinha-atualizar -n 50    # o que o relógio fez
```

### O que a esteira não faz

- **Não copia os arquivos de `deploy/vps/`.** Se o `compose.yaml`, o
  `Caddyfile` ou um script mudou no repositório, copie à mão (seção 5) e rode
  `sudo docker compose up -d`.
- **Não toca no `.env`.** Variável nova do `API/exemplo.env.docker` entra à
  mão.
- **Não roda os testes.** Eles rodam na `main` (`ci-cd.yml`). Só marque para
  a `producao` um commit que passou.
- **Não desfaz migração.** Voltar a versão volta o código; a volta completa é
  restaurar o backup (seção 8).

Quem pode empurrar para a branch `producao`, ou publicar no seu registro de
imagens, põe código para rodar no seu servidor em minutos. Por isso as duas
etapas da conta do GitHub e os revisores do ambiente fazem parte da
segurança do servidor.

## 11. O que nunca pode estar ligado no servidor

Variáveis que existem para facilitar o desenvolvimento. Cada uma abre uma
porta. No `.env` do servidor elas não devem existir, nem comentadas com
valor "para depois".

| Variável | O que abriria |
|---|---|
| `NODE_ENV` diferente de `production` | Quase todas as travas dependem dele. |
| `FEDERACAO_DEV_INSEGURO=true` | A busca de catálogos de outras feirinhas alcançaria a rede interna do servidor. O código ignora com `NODE_ENV=production`, mas a segunda trava é não ter a linha. |
| `DEV_DISABLE_RATE_LIMIT` | Desliga os limites de tentativas (login, Mercado, catálogo). |
| `PERMISSIVE_DEV_CORS=true`, `DEV_CORS_ALLOW_ORIGINS` | Qualquer site falaria com a API pelo navegador de quem está logada. |
| Chaves de teste (Turnstile de teste, `TEST-…` do Mercado Pago, `MELHOR_ENVIO_SANDBOX=true`) | Captcha que aprova tudo, pagamento ou etiqueta de mentira. |
| `PIX_BANCO_SIMULADOR=true` | Banco de mentira no lugar do banco do grupo. O código recusa com `NODE_ENV=production`, mas a segunda trava é não ter a linha. |
| `CORS_DEBUG=true`, `ENABLE_DEBUG_ROUTES=true`, `DEBUG_HTTP=true`, `DEBUG_FORCE_PERMISSIVE=true` | Páginas e registros de depuração (cabeçalhos, endereços completos dos pedidos). |
| `IDENTIDADE_EXIGIR=false` | A moderação abriria documentos de outras pessoas sem ter a própria identidade conferida. |

Desde 2026-12-21 a API **não sobe** em produção com `PERMISSIVE_DEV_CORS`, `DEBUG_FORCE_PERMISSIVE`, `DEV_DISABLE_RATE_LIMIT`, `DEV_CORS_ALLOW_ORIGINS`, `FEDERACAO_DEV_INSEGURO`, `PIX_BANCO_SIMULADOR` (ou `PIX_BANCO_<n>_SIMULADOR`), `CORS_DEBUG`, `ENABLE_DEBUG_ROUTES`, `DEBUG_HTTP` ligadas, nem com `IDENTIDADE_EXIGIR=false`, `DOIS_FATORES_EXIGIR=false` ou `PIX_BANCO_SO_WEBHOOK=true`.

Também nunca no servidor: `scripts/federacao-dev.sh`,
`scripts/subir.sh`, os `seed-*.ts` (criam contas com senha escrita no
repositório) e túnel rápido do `cloudflared`.

A API confere sozinha só as quatro variáveis obrigatórias da seção 5. A
lista acima é conferência sua:

```sh
cd /srv/feirinha
grep -nE '^(FEDERACAO_DEV_INSEGURO|DEV_|PERMISSIVE_DEV_CORS=true|MELHOR_ENVIO_SANDBOX=true|PIX_BANCO_SIMULADOR)' .env   # não pode imprimir nada
docker compose exec api printenv NODE_ENV                                                          # production
```

## 12. As listas mantidas à mão

O código confia nestas listas e nenhuma se atualiza sozinha. Lista velha é
trava que deixa de funcionar sem ninguém perceber.

| Lista | Onde mora | Para que serve | Quando mexer |
|---|---|---|---|
| **Faixas da Cloudflare** | Três lugares, sempre juntos: o firewall (seção 2), `deploy/vps/Caddyfile` (`trusted_proxies`) e `API/src/index.ts` (`cloudflareIPRanges`) | Dizem quem pode informar "o visitante real é fulano". Com faixa errada, ou o limite por IP conta todo mundo como um só, ou qualquer pessoa finge outro IP e escapa dos limites. | Conferir a cada 3 meses em https://www.cloudflare.com/ips/. |
| **Endereços proibidos** | `API/src/services/federacao/buscaSegura.ts` | A federação faz o servidor buscar endereços escolhidos por outra pessoa. Esta lista impede que o "endereço" seja o seu banco de dados ou um serviço interno do provedor. | Quando a rede do servidor mudar (VPN, rede nova no compose) e a cada atualização grande do Node, rodando depois `npx jest tests/services/federacao`. Nunca acrescente exceção: se uma feirinha parceira cai na lista, o endereço dela está numa rede interna. |
| **Sites aceitos pela API (CORS)** | `FRONTEND_BASE_URL` e `CORS_EXTRA_ORIGINS` no `.env` | Quais sites podem falar com a API pelo navegador de quem está logada. Nenhum endereço fica escrito no código: vale só o que estiver nestas duas variáveis. Se o site também abre com `www.`, ponha esse endereço em `CORS_EXTRA_ORIGINS`. | Só quando o endereço do site mudar. Nunca ponha endereço de túnel. |
| **Hosts de imagem** | `CSP_IMG_SRC` no `.env` | De onde a página pode carregar imagem. Sem a variável, aceita qualquer endereço `https`. | No deploy. |
| **Lista de confiança** | No banco, pela tela Moderação → Feirinhas | Quem está nela escreve no seu Mercado. | Seção 13. |

## 13. Federação

A federação nasce desligada. Para ligar: `FEDERACAO=true` no `.env` e
`docker compose up -d` (recria a API). O funcionamento está na seção 11 do
[`README.md`](./README.md). Antes de ligar num servidor:

- **Só entra na lista de confiança quem você conhece.** Quem está na lista
  escreve no seu Mercado (título, descrição, preço e fotos), com a sua marca
  no topo da página. O texto dos anúncios de fora não tem conferência
  automática; as fotos passam pela moderação de imagens.
- **Teto baixo no começo.** O teto de anúncios por feirinha limita quantos
  aparecem, quantos ficam guardados e quantos podem entrar no topo por dia.
- **Cloudflare e o catálogo.** As outras feirinhas leem
  `https://SEU-DOMINIO/federacao/catalogo` por um servidor, não por um
  navegador. Se o modo anti-robô da Cloudflare barrar essa leitura, crie uma
  regra que libere só esse caminho. Não desligue a proteção do site inteiro.
- **Teste as travas**, em Moderação → Feirinhas → adicionar. Os quatro têm
  de ser recusados: `http://exemplo.org` (sem https),
  `https://exemplo.org:8443` (porta), `https://127.0.0.1` e
  `https://169.254.169.254` (rede interna; estes dois são aceitos no
  cadastro e recusados no "Buscar agora").
- **Saiba cortar.** "Cortar" tira a feirinha inteira do seu Mercado na hora;
  "Esconder este anúncio daqui" tira um só. Treine os dois antes de
  precisar. Se algo estranho aparecer, corte primeiro e investigue depois.
- **Publique antes** o trecho da Política de Privacidade que conta o que a
  federação envia para fora (nome de quem vende, cidade, fotos).

## 13.1 Pix conferido pelo banco (opcional)

Um serviço técnico que quem instala pode oferecer a grupos e a pessoas que
vendem em nome próprio: ligar a conta bancária de cada um para os pedidos
serem confirmados pelo banco, sem comprovante. Quantas contas quiser, uma por
dono. Fica desligado se você não fizer nada. Antes de ligar, leia
[`COMO_LIGAR_O_PIX_PELO_BANCO.md`](COMO_LIGAR_O_PIX_PELO_BANCO.md) inteiro
(traz o passo a passo com um banco). O resumo do cuidado:

- A credencial do banco fica **só no `.env` e em `secrets/pix-banco/`**, nunca
  no banco de dados. Cada conta é um bloco `PIX_BANCO_<n>_*`.
- Ela **só pode criar e ler cobranças** (`cob.write`, `cob.read`). O sistema
  recusa a conta cuja credencial possa devolver, enviar ou pagar.
- O `compose.yaml` já monta `secrets/pix-banco/` no container da API, só para
  leitura. Arquivos com `chmod 600`, dono `1000:1000`, fora do repositório.
  Não entram no backup e não precisam: perdeu, gera-se outra credencial.
- **Aviso do banco (webhook), opcional (D164):** com
  `PIX_BANCO_<n>_WEBHOOK_SEGREDO` e `PIX_BANCO_WEBHOOK_URL_BASE`, o banco
  avisa o servidor quando o Pix cai e o pedido fecha em segundos. Abre a rota
  pública `POST /pix-banco/aviso/<segredo>` na API e pede a permissão
  `webhook.write` na credencial. O aviso nunca dá baixa sozinho: o servidor
  consulta o banco antes. O segredo aparece no log do proxy da frente; leia a
  seção 14 do guia, que trata também do certificado do banco (mTLS).
  **Antes de ligar o aviso no servidor, decida o certificado do banco:** o
  cabeçalho que dispensa a conferência (`x-skip-mtls-checking`, no Efí) é
  cômodo para testar por túnel; no servidor, o mais forte é tirar o cabeçalho
  e conferir o certificado no proxy. Com a Cloudflare na frente no modo
  comum essa conferência não funciona, e o guia mostra as saídas.
- Quem cria a credencial é o dono da conta, no banco dele. A senha do banco
  nunca passa por quem instala.
- Combine por escrito com cada dono o que você guarda e como ele cancela.
- Testado com um banco de verdade só em Homologação, nunca em Produção (ver "O que falta").

## 14. Conferências

**Depois de cada deploy (5 minutos):**

```sh
cd /srv/feirinha
docker compose ps                                   # tudo "running"/"healthy"
docker ps --format '{{.Names}} {{.Ports}}'          # só o caddy publica porta, e só 80 e 443
docker compose exec api printenv NODE_ENV           # production
docker compose logs --since 10m api | grep -iE 'erro|error|\[config\]' | head
```

E de fora:

- `https://api.SEU-DOMINIO/auth/moderacao/feirinhas` sem login → 401.
- `https://SEU-DOMINIO/federacao/catalogo` → 404 com a federação desligada.
- A prova de fora da seção 2, se o firewall foi tocado.
- As telas publicadas são as que você construiu:
  `scripts/vigia-das-telas.sh conferir https://SEU-DOMINIO telas-TAG.txt`,
  no seu computador. A lista `telas-TAG.txt` se faz logo depois de construir
  a imagem das telas (`scripts/vigia-das-telas.sh gerar IMAGEM > telas-TAG.txt`)
  e fica guardada fora do servidor. Repita de tempos em tempos: é a única
  conferência das telas que quem invadiu o servidor não consegue enganar.
- Nenhuma conta de exemplo:
  `SELECT count(*) FROM usuario WHERE email LIKE '%@example.com';` → 0.

**De tempos em tempos:**

| Quando | O quê |
|---|---|
| A cada 3 meses | Faixas da Cloudflare (os três lugares). Ensaio de restauração. Quem tem as permissões de plataforma. |
| A cada atualização grande do Node | `npx jest tests/services/federacao`, no seu computador. |
| Ao trocar qualquer chave | Atualizar também a cópia do `.env` guardada fora do servidor. |
| Quando o sistema avisar reinício pendente | Reiniciar a máquina, fora do horário de feira. |

**Sozinha, toda madrugada:** às 4h (horário de Brasília) o servidor confere se
as contas de venda, repasse e as telas de Finanças fecham. Tudo fechando, só
escreve `[ConferenciaFinancas] tudo fecha` no log; se algum número não fecha,
quem tem a permissão de moderação recebe um aviso no sino e a lista completa
vai para o log (`docker compose logs api | grep -A30 ConferenciaFinancas`).
Ela só lê. `CONFERENCIA_FINANCAS=false` no `.env` desliga. Para rodar na hora,
de dentro do servidor:

```sh
docker compose exec api node -e "require('./dist/services/gasto/conferenciaFinancasService').conferirFinancas().then(r=>{console.log(require('./dist/services/gasto/conferenciaFinancasService').textoDaConferencia(r));process.exit(r.problemas.length?1:0)})"
```

O que cada prova quer dizer: `docs/COMO_CONFERIR_AS_CONTAS.md`.

## 15. O que falta

Coisas que este guia sabe que não resolve:

- **Ninguém percorreu este caminho inteiro** (ver o aviso do topo).
- **A esteira (seção 10.1) só foi testada numa bancada**, com imagens de
  mentira: instalação nova, atualização, migração pendente, migração com
  erro, versão que não fica saudável e volta atrás. Falta o primeiro uso num
  servidor de verdade.
- **Não há tabela de migrações aplicadas** no banco (seção 10, passo 4). À
  mão, o `scripts/marcar-producao.sh` cobre isso pelo git, desde que cada
  deploy seja marcado. Pela esteira, a lista fica num arquivo do servidor
  (`migracoes-aplicadas.txt`), que entra no backup da pasta, não no do banco.
- **O Pix conferido pelo banco (13.1) nunca foi ligado a uma conta de
  Produção.** Em 25/12/2026 o caminho inteiro (cobrança, pagamento, pedido
  fechado, com e sem o aviso do banco) funcionou com o Efí em Homologação,
  num computador de desenvolvimento, com dinheiro de mentira. Falta a
  primeira ligação com dinheiro de verdade, num servidor: ela confere e
  corrige o passo a passo do guia.
- **HTTPS e computador quântico:** as senhas e os tokens guardados pelo
  sistema usam só hash e criptografia simétrica (Argon2id, HMAC-SHA256,
  AES-256), que resistem. A conexão HTTPS e o certificado dependem do Caddy
  e do navegador de cada pessoa, não do código.

O raciocínio por trás das travas está em
[`GUIA_RACIOCINIO_SEGURANCA.md`](./GUIA_RACIOCINIO_SEGURANCA.md).

## Declaração das vendas à Fazenda (DIMP) — opcional, não validada

A aba **Mensalidades** (permissão `mensalidades / gerenciar`) gera o arquivo da
DIMP, um por estado e por mês, no leiaute versão 10 do manual do CONFAZ. Os
dados de quem declara ficam no `.env` (`DIMP_*`, ver `API/exemplo.env.docker`);
sem eles a tela avisa o que falta. Três avisos antes de usar:

- O arquivo **nunca passou pelo programa oficial** que valida e transmite
  (TED-TEF). Foi escrito pela leitura do manual.
- O leiaute exige o **CNPJ de quem declara**. Instalação mantida por pessoa
  física não tem como preencher esse campo.
- Se a sua instalação é obrigada a entregar a DIMP, e a quais estados, é
  pergunta para **advogado ou contador**. O sistema não envia nada sozinho.

Cada download traz CPF e CNPJ de quem vendeu e de quem comprou e fica
registrado em `admin_action_log` (`dimp_export`).
