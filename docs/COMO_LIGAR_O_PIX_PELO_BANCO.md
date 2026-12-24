# Como ligar o Pix conferido pelo banco (para um grupo ou uma pessoa)

> Escrito em 2026-12-09 (D123 e D124). **Ainda não foi testado com um banco de
> verdade.** O caminho inteiro passa nos testes automáticos e funciona com o
> Banco de Mentira (seção 12), mas nenhuma conta real foi ligada até hoje.
> O passo a passo do Efí Bank foi escrito a partir das páginas públicas e do
> contrato da API Pix dele, lidos em 09/12/2026, sem abrir conta. A seção 5
> separa o que foi confirmado em fonte oficial do que não foi. Nomes de menu
> e tarifas mudam: quem ligar a primeira conta confere cada passo e corrige
> este guia.
>
> Este guia não é parecer jurídico. A parte de LGPD e de responsabilidade
> (seção 4) explica o raciocínio; o contrato de verdade pede revisão de quem
> é da área.

## 1. O que é

Na feirinha o pagamento é sempre Pix direto para quem vende: quem compra paga,
anexa o comprovante, e quem vende confere no extrato e dá a baixa
(`PAGAMENTO_MANUAL.md`). Isso continua sendo o modo de todo mundo.

O que este guia liga é um **serviço técnico opcional**: quem instalou a
feirinha conecta o servidor à conta bancária de quem vende, e os pedidos
dessa conta passam a ser **conferidos pelo próprio banco**. Quem compra paga
pelo QR e o pedido fica "pago" sozinho, em até um minuto, sem comprovante e
sem ninguém olhar extrato.

- Vale para **quantas contas você quiser**, uma para cada dono. O dono é um
  **grupo** (associação, cooperativa, empresa) ou uma **pessoa** que vende em
  nome próprio. Quem não foi ligado segue no Pix com comprovante.
- O dinheiro continua caindo **direto na conta de quem vende**. A feirinha não
  recebe, não guarda e não repassa nada.
- **Não existe tela para ligar.** Só quem tem acesso ao servidor liga, pelo
  arquivo de ambiente. Nenhuma pessoa usuária, nem a moderação, consegue
  ligar, ver ou trocar uma conta pelo site.

## 2. Por que a credencial fica no arquivo de ambiente, nunca no banco de dados

Para o servidor perguntar ao banco "esta cobrança foi paga?", o banco entrega
uma **credencial**: um identificador, um segredo e um certificado. Quem tem
os três fala com o banco em nome da conta. A pergunta de segurança é: **onde
isso mora?**

| | No banco de dados | No arquivo de ambiente e em arquivos do servidor |
|---|---|---|
| Uma falha no site que deixe ler tabelas (injeção de SQL, uma rota que devolve coluna demais) | entrega a credencial | não entrega: o site não tem nenhuma rota que leia esses arquivos |
| Cópia de segurança do banco de dados | carrega a credencial junto, para onde a cópia for | não carrega |
| Banco de dados copiado para testar em outra máquina | a credencial vai junto, sem ninguém perceber | não vai |
| Quem tem acesso de moderação ou administração do site | poderia chegar a ela por uma tela ou por um erro | não chega: só quem entra no servidor |
| Quantas cópias existem | uma por backup, por réplica, por dump | uma, no servidor |

Por isso a regra do sistema é fixa: **não existe tabela, coluna, tela nem rota
para credencial de banco.** Só o arquivo de ambiente (`.env`) e a pasta de
segredos do servidor.

O limite disso, sem enfeite: o arquivo de ambiente **também é um lugar
guardado no servidor**. Quem invadir o servidor como administrador lê o
arquivo. O arquivo de ambiente diminui muito os caminhos até a credencial,
mas não zera. O que protege o dinheiro no pior caso é o cuidado da seção 3.

## 3. O cuidado que importa: a credencial não pode mover dinheiro

Pense no pior caso: alguém invade o servidor e copia a credencial. O que essa
pessoa consegue fazer depende **só** das permissões que a credencial tem no
banco:

- credencial que só **cria e lê cobranças**: o invasor vê as cobranças da
  conta e consegue criar cobranças novas (que só fazem dinheiro *entrar* na
  conta). Não tira um centavo.
- credencial que também **envia Pix, devolve, paga contas ou lê saldo**: o
  invasor esvazia a conta ou a espiona inteira.

A regra é uma só: **a credencial tem as permissões `cob.write` e `cob.read`,
e nada mais.**

O sistema confere isso sozinho, conta por conta, antes de ligar. Ao pedir o
acesso, o banco responde com a lista de permissões concedidas. Se vier
qualquer permissão fora da lista de cobrança (por exemplo `pix.write`, que é
a devolução, ou `pix.send`, que é o envio), **aquela conta é recusada**, o
log diz qual permissão sobrou, e o dono dela continua no Pix com comprovante.
As outras contas não são afetadas. Se o banco não informar a lista, a conta
também é recusada, a menos que você confira no painel do banco e assuma isso
por escrito na configuração (`PIX_BANCO_<n>_ACEITAR_SEM_ESCOPOS=true`).

Carteiras que só entregam um "token geral", que vale para tudo o que a conta
faz, **não servem**: não há como provar que a credencial não move dinheiro.

## 4. Responsabilidade e LGPD

Ao ligar uma conta, você passa a guardar a credencial bancária de outra
pessoa ou de outra organização. Isso muda o seu papel.

**Quem é quem (LGPD, art. 5º e 39).** Quem vende é quem decide cobrar por
este caminho: é o **controlador** dos dados dos pagamentos que recebe. Você,
que instala e guarda a credencial para ele, age como **operador**: trata os
dados por conta dele e só pode fazer o que foi combinado. Operador que foge
do combinado, ou que descuida da segurança, responde junto pelos danos
(art. 42).

**O que a credencial deixa ver.** Com `cob.read`, quem tem a credencial lê as
cobranças daquela conta criadas pela API: valor, horário, situação e, quando
o banco informa, nome e documento de quem pagou. Isso é dado pessoal de quem
compra e é informação financeira de quem vende. O que o sistema faz com isso:

- guarda só situação da cobrança, valor, horário e o identificador do Pix;
- **descarta** nome e documento de quem pagou;
- nunca escreve identificador, segredo, certificado ou token no log.

**O que você precisa fazer, e por quê:**

1. **Combinado por escrito antes de tudo.** Sem ele, se der problema, é a sua
   palavra contra a do dono da conta. O papel diz: o que a credencial permite
   (criar e ler cobrança) e o que não permite; onde ela fica guardada; quem
   tem acesso ao servidor; que o dono pode cancelá-la no banco a qualquer
   hora, sem pedir a você; o que você faz se houver vazamento e em quanto
   tempo avisa; o que acontece quando o serviço acabar (você apaga tudo).
   Ainda não há modelo pronto deste combinado no repositório.
2. **A senha do banco nunca passa por você.** Quem entra no banco e cria a
   credencial é o dono da conta, no aparelho dele. Você fica ao lado (ou em
   chamada) dizendo onde clicar. Se você souber a senha do banco de alguém,
   qualquer movimentação estranha vira suspeita sobre você.
3. **Aviso a quem compra.** A Política de Privacidade da instalação precisa
   dizer que, nos pedidos de quem tem este serviço, o servidor consulta o
   banco de quem vende para confirmar o pagamento e o que guarda dessa
   resposta (ver `TERMOS_E_PRIVACIDADE.md`, ainda pendente de texto).
4. **Plano para vazamento (art. 48).** Se o servidor for invadido, ou se você
   suspeitar: (a) o dono cancela a credencial **no banco**, na hora; (b) você
   desliga a conta no servidor; (c) os dois avaliam se houve risco a quem
   comprou e, havendo, quem controla os dados comunica a ANPD e as pessoas
   afetadas. Combine antes quem faz o quê.
5. **Guarde o mínimo, pelo menor tempo.** Uma cópia da credencial, no
   servidor. Acabou o serviço: cancelar no banco, apagar os arquivos, apagar
   o bloco do arquivo de ambiente.

**O que o contrato do banco deste guia diz** (Termos e Condições de Uso do
Pix e da API Pix do Efí, lidos em 09/12/2026; outro banco, outro contrato):

- O dono da conta é "o único responsável por manter a segurança e o sigilo
  das credenciais" (3.6), e entregar a credencial a alguém "é de sua única e
  exclusiva responsabilidade" (3.7). Ou seja: perante o banco, quem responde
  é **o dono da conta**, não você. O combinado escrito entre vocês é o que
  diz o que você deve a ele.
- O próprio contrato descreve o risco da seção 3: credencial "com permissão
  para movimentar saldo" guardada em servidor de terceiro deixa todos com
  acesso a esse servidor movimentarem o saldo (3.5). É por isso que a nossa
  não tem essa permissão.
- O dono não pode "vender, alugar, sublicenciar, ou redistribuir o acesso à
  API a terceiros" (3.2). Aqui a credencial serve só para cobrar as vendas
  **do próprio dono**, na conta dele, e o contrato prevê credencial guardada
  em serviço de terceiro (3.5, 3.8). Ainda assim, se você **cobra** por este
  serviço, peça a quem é da área para ler esta cláusula antes.
- **Prazos de incidente (3.19):** havendo incidente de segurança com dados
  obtidos pela API, o dono da conta avisa o Efí em até **24 horas**
  (`privacidade@sejaefi.com.br`) e comunica a ANPD em até **48 horas**. Ponha
  no combinado que você avisa o dono **na hora**, para ele cumprir o prazo.
- O Efí pode encerrar a licença da API "a qualquer tempo, sem necessidade de
  aviso prévio" (3.10). Se acontecer, os pedidos voltam sozinhos ao Pix com
  comprovante.

Quem trabalha em instituição financeira ou tem outro vínculo que restrinja
prestar este serviço confere isso antes de oferecê-lo.

## 5. O banco deste guia: Efí Bank

O sistema fala com qualquer banco que ofereça a **API Pix do Banco Central**
com cobrança imediata e permissões separadas (seção 11). Para o passo a
passo foi escolhido um: o **Efí Bank** (antiga Gerencianet).

**Por que ele:**

- a tela de criar a aplicação deixa **marcar permissão por permissão**, então
  dá para criar uma credencial só com `cob.write` e `cob.read`;
- a resposta do pedido de acesso **traz a lista de permissões**, que é o que
  o sistema precisa para provar a regra da seção 3;
- a página de tarifas anuncia conta para empresa (CNPJ), para negócio sem
  CNPJ e para pessoa física, com abertura e manutenção gratuitas;
- tem ambiente de teste ("Homologação") sem dinheiro de verdade.

**O que pesa contra, e você precisa dizer ao dono da conta:**

- **Tem tarifa.** A página oficial da API Pix informa **"1,19% por transação
  Pix recebida"**. Num pedido de R$ 100, quem vende recebe R$ 98,81. O Pix
  com comprovante, na chave comum, não tem essa tarifa. A conferência
  automática é uma comodidade paga por quem vende.
- Banco é escolha de quem vende, não sua. Se o grupo já tem conta em
  cooperativa de crédito ou banco com API Pix, veja a seção 11.

**O que foi confirmado e o que não foi (09/12/2026):**

| Ponto | Situação | Fonte |
|---|---|---|
| Menus para criar aplicação, permissões e certificado | Confirmado | documentação oficial (`dev.efipay.com.br/docs/api-pix/credenciais`) |
| Menus para criar a chave aleatória | Confirmado | blog oficial (`sejaefi.com.br/blog/chave-aleatoria-pix`, atualizado em 08/2024) |
| Tarifa de 1,19% por Pix recebido pela API | Confirmado | `sejaefi.com.br/efi-pay/api-pix` e `sejaefi.com.br/tarifas` |
| Pessoa física pode contratar a API Pix | Confirmado no contrato: o usuário é "pessoa física ou jurídica", e o contrato remete aos termos das três modalidades de conta (Empresas, Pro, Para Você) | Termos da API Pix |
| Qual conta um CPF precisa ter | **Não confirmado em fonte oficial.** Um guia de terceiros (11/2026) diz que é preciso passar a conta para a modalidade "Pro" (CPF) ou "Empresas" (CNPJ), sem custo, no menu "Efí para negócios". Na comunidade do Efí (08/2024) alguém respondeu que "qualquer conta pode utilizar a API". | pergunte ao atendimento |
| A tarifa é a mesma para CPF | **Não confirmado.** A página de tarifas tem uma aba por tipo de conta e só consegui ler a de empresas. Na comunidade (05/2024), usuários dizem que é a mesma. | veja a aba da conta na página de tarifas |
| Chave aleatória funciona com a API | **Dúvida aberta.** A documentação oficial tem permissões próprias para chave aleatória, mas o mesmo guia de terceiros avisa que ela "pode não funcionar corretamente" na integração dele. | o teste de homologação do passo 8 responde |
| O passo a passo inteiro, numa conta de verdade | **Não feito.** | |

## 6. Passo a passo com o Efí

Faça os passos 1 a 4 **junto com o dono da conta**, ele no aparelho dele.

### Passo 0. O combinado

Escreva e assine o combinado da seção 4 antes de abrir qualquer tela.

*Cuidado:* inclua a tarifa de 1,19% no combinado, para o dono não descobrir
no primeiro extrato.

### Passo 1. Abrir a conta no Efí

- **Onde:** `sejaefi.com.br`, botão de abrir conta, ou o aplicativo "Efí
  Bank" na loja do celular.
- **Qual conta:** para grupo com CNPJ, a conta de empresa, aberta por quem
  representa o grupo no estatuto ou contrato. Para uma pessoa, a conta no
  CPF dela (confirme antes o acesso à API, seção 5).
- O banco pede documento com foto, selfie e, para CNPJ, os documentos da
  organização. A aprovação pode levar dias.
- Se o item "API" não aparecer no menu da conta (passo 3), a conta pode
  precisar mudar de modalidade (seção 5): pergunte ao atendimento do Efí.

*Cuidado, e por quê:*
- **A conta é do dono, aberta por ele, com o e-mail e o celular dele.** Nunca
  abra a conta de alguém no seu nome "para facilitar": o dinheiro cairia numa
  conta sua, você viraria intermediário de pagamento (o que a feirinha não é)
  e responderia por imposto e por cada centavo.
- **Ligue a verificação em duas etapas** do banco e não deixe a senha salva em
  computador compartilhado. A senha do banco pode tudo; a credencial que
  vamos criar, quase nada.
- Confira se o endereço é mesmo o do banco antes de digitar a senha. Página
  falsa de banco é o golpe mais comum.

### Passo 2. Criar a chave Pix da conta

- **Onde:** no aplicativo ou no site da conta, na tela inicial, **"Pix"**.
  Se for a primeira chave, **"Registrar Chave"**; se já houver alguma,
  **"Minhas Chaves"** e depois **"Cadastrar chave"**.
- **Qual chave:** escolha **"Chave aleatória"**, "continuar", "concluir". O
  banco gera um código longo, do tipo
  `1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed`. Para ver de novo: "Pix", "Minhas
  Chaves". (O blog do Efí informa limite de 5 chaves para pessoa física e 20
  para pessoa jurídica.)
- Se no teste do passo 8 o banco recusar a cobrança por causa da chave
  (dúvida aberta da seção 5), cadastre uma chave de **e-mail criado só para
  isto** e use essa. Evite CPF e telefone.
- Copie a chave. Ela vai em dois lugares: no arquivo de ambiente
  (`PIX_BANCO_<n>_CHAVE`) e no cadastro da chave Pix do grupo ou da pessoa
  **no site da feirinha**.

*Cuidado, e por quê:*
- **Aleatória, e não CPF, telefone ou e-mail.** A chave aparece para quem
  compra e fica gravada nos pedidos. CPF e telefone são dado pessoal; a chave
  aleatória não revela nada de ninguém.
- **A mesma chave no site e no arquivo de ambiente.** Quando o banco estiver
  fora do ar, o pedido sai no Pix comum, na chave cadastrada no site. Se as
  duas forem de contas diferentes, parte do dinheiro cai onde ninguém espera.
  O log avisa na partida quando são diferentes.
- A chave Pix **não é segredo**. Não confunda com a credencial.

### Passo 3. Criar a aplicação com só duas permissões

- **Onde:** dentro da conta, no site do Efí, item **"API"**, na parte de baixo
  do menu da esquerda. Depois **"Criar aplicação"**.
- Dê um nome que diga para que serve, por exemplo `feirinha-conferir-pix`.
- Habilite a **API Pix**.
- Na lista de permissões ("escopos"), em **Produção**, marque **somente**:
  - `cob.write` (criar e alterar cobrança)
  - `cob.read` (consultar cobrança)
- Deixe **todas as outras desmarcadas**. As que mais importam ficar de fora:

  | Permissão | O que faria na mão de um invasor |
  |---|---|
  | `pix.send` | enviar Pix da conta para qualquer pessoa |
  | `gn.qrcodes.pay` | pagar QR Code com o saldo da conta |
  | `pix.write` | devolver Pix recebido (o dinheiro sai) |
  | `gn.balance.read` | ver o saldo |
  | `gn.pix.evp.write` | criar e apagar chaves Pix da conta |
  | `gn.settings.write`, `webhook.write` | mudar configurações e mandar avisos da conta para outro endereço |
  | `pix.read`, `gn.reports.*`, `gn.receipts.read` | ler todo Pix recebido, relatórios e comprovantes |

- Se quiser testar antes sem dinheiro, marque as mesmas duas em
  **Homologação**.
- Clique em **"Continuar"** e confirme com a assinatura eletrônica da conta.
- A tela mostra o **Client_Id** e o **Client_Secret** de Produção (e outro par
  de Homologação). São o identificador e o segredo.
- Para conferir ou mudar depois: "API", "Aplicações", os três pontinhos da
  aplicação, "configurações".

*Cuidado, e por quê:*
- **Marcar "só por garantia" é o erro que custa caro.** Cada permissão a mais
  é uma coisa a mais que um invasor faria com a conta. E o sistema recusa a
  conta se vier qualquer uma além das de cobrança, então marcar a mais nem
  funciona.
- **Uma aplicação só para a feirinha.** Se o dono usa a API para outra coisa
  (um sistema de loja, por exemplo), aquela é outra aplicação, com outra
  credencial. Assim, cancelar uma não derruba a outra, e a da feirinha nunca
  herda permissão de ninguém.
- **O Client_Secret é uma senha.** Não fotografe a tela, não mande por
  WhatsApp, e-mail ou chat, não cole em conversa com assistente de IA, não
  guarde em bloco de notas na nuvem. O único destino é o arquivo do servidor
  (passo 5).

### Passo 4. Gerar o certificado

- **Onde:** "API", **"Meus Certificados"**. Escolha o ambiente (**Produção**),
  clique em **"Novo Certificado"**, dê uma descrição, confirme e **baixe** o
  arquivo. Ele termina em `.p12`.

*Cuidado, e por quê:*
- **O banco só deixa baixar uma vez**, logo depois de criar. Se o arquivo se
  perder, gera-se outro (o limite informado é de cinco por ambiente).
- **O certificado é metade da credencial.** Sem ele, identificador e segredo
  não abrem nada; com os três, abre-se o que a aplicação permite. Trate o
  arquivo como trata a senha.
- A documentação não informa senha para o `.p12` (indica deixar vazio quando
  uma ferramenta perguntar). Por isso `PIX_BANCO_<n>_CERTIFICADO_SENHA` fica
  sem preencher.
- Um mesmo certificado serve a várias aplicações da conta. Para a feirinha,
  gere um só dela: no dia de cancelar, você revoga esse sem mexer em outro.

### Passo 5. Levar a credencial para o servidor

No servidor, uma vez só, crie a pasta dos segredos do Pix:

```sh
cd /srv/feirinha
mkdir -p secrets/pix-banco
chmod 700 secrets/pix-banco
```

Do computador onde o certificado foi baixado, mande o arquivo direto para o
servidor, por conexão cifrada:

```sh
scp certificado-baixado.p12 SEU-SERVIDOR:/srv/feirinha/secrets/pix-banco/conta1.p12
```

No servidor, escreva o segredo num arquivo, com um editor (não com `echo`,
que deixaria o segredo no histórico de comandos):

```sh
nano /srv/feirinha/secrets/pix-banco/conta1-segredo.txt   # cole o Client_Secret, salve, saia
sudo chown -R 1000:1000 /srv/feirinha/secrets/pix-banco   # o usuário que roda a API no container
sudo chmod 600 /srv/feirinha/secrets/pix-banco/*
```

O `compose.yaml` de `deploy/vps/` já monta essa pasta dentro do container da
API, só para leitura, em `/run/secrets/pix-banco/`.

**Depois, apague as outras cópias:** o `.p12` da pasta de downloads (e da
lixeira), a área de transferência, qualquer anotação do segredo.

*Cuidado, e por quê:*
- **Fora do repositório.** `secrets/` e `.env` estão no `.gitignore`. Um
  segredo que entra num commit fica no histórico para sempre, mesmo apagado
  depois; se acontecer, a única saída é cancelar a credencial no banco.
- **Fora do backup do banco de dados**: ele nem passa por lá, porque a
  credencial não está em tabela nenhuma. E **não precisa de backup**: se o
  servidor se perder, o dono gera aplicação e certificado novos em minutos.
  Cada cópia de segurança de um segredo é mais um lugar para ele vazar.
- **`chmod 600`** faz só o usuário do serviço ler. Sem isso, qualquer programa
  rodando no servidor lê.
- O dono da conta **não fica com cópia** do certificado nem do segredo: ele
  não precisa, e pode gerar outros quando quiser. Menos cópias, menos lugares
  para vazar.

### Passo 6. Escrever o bloco da conta no arquivo de ambiente

Descubra o id de quem vai ser ligado. No servidor:

```sh
cd /srv/feirinha
docker compose exec -T database sh -c \
  'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -tA' <<'SQL'
-- grupo, pelo endereço da página dele (/g/ENDERECO-DO-GRUPO):
select 'grupo', id from grupo where username_slug = 'ENDERECO-DO-GRUPO';
-- pessoa, pelo e-mail da conta dela na feirinha:
select 'pessoa', id from usuario where email = 'EMAIL-DA-PESSOA';
SQL
```

No `/srv/feirinha/.env`, acrescente o bloco. O número (`1`) é o da conta:
todas as linhas da mesma conta levam o mesmo número.

```env
# Conta 1: grupo Tal, conta no Efí, ligada em DD/MM/AAAA
PIX_BANCO_1_GRUPO_ID=id-que-o-comando-devolveu
PIX_BANCO_1_CHAVE=chave-aleatoria-do-passo-2
PIX_BANCO_1_TARIFA_PERCENTUAL=1,19
PIX_BANCO_1_URL_API=https://pix.api.efipay.com.br/v2
PIX_BANCO_1_URL_TOKEN=https://pix.api.efipay.com.br/oauth/token
PIX_BANCO_1_TOKEN_FORMATO=json
PIX_BANCO_1_ESCOPOS=nenhum
PIX_BANCO_1_CLIENT_ID=client-id-de-producao
PIX_BANCO_1_CLIENT_SECRET_ARQUIVO=/run/secrets/pix-banco/conta1-segredo.txt
PIX_BANCO_1_CERTIFICADO_ARQUIVO=/run/secrets/pix-banco/conta1.p12
```

- Para uma **pessoa**, troque a primeira linha por
  `PIX_BANCO_1_USUARIO_ID=...`. Um bloco tem um dono só: ou grupo, ou pessoa.
- `TOKEN_FORMATO=json` e `ESCOPOS=nenhum` são do jeito do Efí: ele recebe o
  pedido de acesso em JSON e decide as permissões pelo que foi marcado na
  aplicação, não pelo que o pedido diz. O sistema continua conferindo as
  permissões que **voltam** na resposta.
- O Client_Id pode ficar no arquivo de ambiente. O segredo vai pelo arquivo
  (`..._ARQUIVO`), para não aparecer em quem lista as variáveis do container.

*Cuidado, e por quê:*
- **Confira o id duas vezes.** O bloco liga *uma conta bancária* a *um dono*
  no site. Id trocado faz os pedidos de um grupo nascerem na conta de outro.
  O log da partida mostra o nome de quem foi ligado: leia.
- `chmod 600 .env`, como já pede o guia de deploy.

### Passo 7. Reiniciar e ler o log

```sh
cd /srv/feirinha
docker compose up -d api
docker compose logs --since 2m api | grep '🏦'
```

Tem que aparecer, para cada conta:

```
🏦 Pix pelo banco [PIX_BANCO_1] LIGADO para o grupo "Nome do Grupo".
```

Qualquer outra linha com 🏦 diz qual conta não ligou e por quê (permissão a
mais, arquivo que não abriu, id que não existe, chave diferente da
cadastrada). Uma conta que não liga **não atrapalha as outras** e o dono dela
segue no Pix com comprovante.

### Passo 8. Compra de teste

Faça uma compra de valor pequeno num anúncio de quem foi ligado, pague pelo
QR com outro banco e veja o pedido ficar "pago" sozinho em até um minuto.
Confira no extrato do Efí que o valor entrou (menos a tarifa).

Quer testar antes sem dinheiro? Use o par de credenciais de **Homologação**,
um certificado de Homologação e os endereços
`https://pix-h.api.efipay.com.br/v2` e
`https://pix-h.api.efipay.com.br/oauth/token`, numa instalação de teste. A
documentação do Efí diz que, em homologação, cobranças de R$ 0,01 a R$ 10,00
são dadas como pagas sozinhas, e as maiores ficam em aberto.

### Passo 9. Registrar e fechar

Anote, **fora do servidor e sem nenhum segredo**: de quem é a conta, em que
dia foi ligada, o nome da aplicação e do certificado no Efí, e onde está o
combinado assinado. É o que você vai precisar no dia de trocar ou cancelar.

## 7. Ligar mais contas

Repita os passos 0 a 8 para cada dono e use o próximo número:

```env
# Conta 2: Fulana, vende em nome próprio
PIX_BANCO_2_USUARIO_ID=...
PIX_BANCO_2_CHAVE=...
PIX_BANCO_2_URL_API=https://pix.api.efipay.com.br/v2
PIX_BANCO_2_URL_TOKEN=https://pix.api.efipay.com.br/oauth/token
PIX_BANCO_2_TOKEN_FORMATO=json
PIX_BANCO_2_ESCOPOS=nenhum
PIX_BANCO_2_CLIENT_ID=...
PIX_BANCO_2_CLIENT_SECRET_ARQUIVO=/run/secrets/pix-banco/conta2-segredo.txt
PIX_BANCO_2_CERTIFICADO_ARQUIVO=/run/secrets/pix-banco/conta2.p12
```

Regras:

- **Uma credencial por conta bancária.** Nunca reaproveite a credencial de um
  dono para outro: cada uma só enxerga a conta de quem a criou, e é isso que
  mantém as contas separadas.
- **Um bloco por dono.** Dois blocos para o mesmo grupo ou a mesma pessoa:
  vale o de número menor e o outro é recusado, com aviso no log.
- **A conta de uma pessoa só vale para o que ela vende em nome próprio.** O
  que ela vende pelo grupo usa a conta do grupo, se o grupo tiver uma ligada;
  senão, vai pelo Pix com comprovante na chave do grupo.
- Os números não precisam ser seguidos. Tirar a conta 2 não obriga a
  renumerar a 3.
- Cada conta pode ser de um banco diferente.
- O bloco sem número (`PIX_BANCO_GRUPO_ID=...`), da primeira versão,
  continua valendo como mais uma conta.

Cada conta ligada é mais uma credencial sob a sua guarda e mais um combinado.
Ligue as que você consegue cuidar.

## 8. As variáveis

`<n>` é o número da conta.

| Variável | Para quê |
|---|---|
| `PIX_BANCO_<n>_GRUPO_ID` **ou** `PIX_BANCO_<n>_USUARIO_ID` | O dono da conta no site. É o que liga o bloco. |
| `PIX_BANCO_<n>_CHAVE` | A chave Pix da conta neste banco (a cobrança nasce nela). |
| `PIX_BANCO_<n>_TARIFA_PERCENTUAL` | Opcional. A tarifa que o banco cobra por Pix recebido pela API, em % (ex.: `1,19`). Com ela, Finanças mostra num card a tarifa **estimada** de cada pedido pago pelo banco, calculada pelo sistema (valor do Pix × percentual); o extrato do banco é que vale. A tarifa fica por conta do dono da conta: em venda de grupo, não mexe no quinhão de ninguém. Mudar o percentual só vale para os próximos pedidos. |
| `PIX_BANCO_<n>_URL_API` | Endereço da API Pix, até a versão (`.../v2`). Sempre `https`. |
| `PIX_BANCO_<n>_URL_TOKEN` | Endereço onde se pede o acesso. Sempre `https`. |
| `PIX_BANCO_<n>_CLIENT_ID` | Identificador da aplicação. |
| `PIX_BANCO_<n>_CLIENT_SECRET_ARQUIVO` | Caminho do arquivo com o segredo. (Existe `..._CLIENT_SECRET` direto, não recomendado.) |
| `PIX_BANCO_<n>_CERTIFICADO_ARQUIVO` | Caminho do certificado (`.p12` ou `.pem`). |
| `PIX_BANCO_<n>_CERTIFICADO_SENHA` | Senha do `.p12`, se houver. |

O que muda de banco para banco:

| Variável | Padrão | Para quê |
|---|---|---|
| `PIX_BANCO_<n>_TOKEN_FORMATO` | `form` | Como vai o pedido de acesso: `form` (formulário) ou `json` (Efí). |
| `PIX_BANCO_<n>_TOKEN_CREDENCIAL` | `basic` | Onde vão identificador e segredo: `basic` (cabeçalho; Efí) ou `corpo`. |
| `PIX_BANCO_<n>_ESCOPOS` | `cob.write cob.read` | Permissões **pedidas** ao banco. `nenhum` = não pedir (o banco decide pela aplicação; Efí). |
| `PIX_BANCO_<n>_ESCOPOS_PERMITIDOS` | cobrança, leitura de Pix, webhook e location | Permissões que a resposta **pode** trazer. Qualquer outra recusa a conta. Só mexa se o banco der outro nome a uma permissão que comprovadamente não move dinheiro. |
| `PIX_BANCO_<n>_ACEITAR_SEM_ESCOPOS` | `false` | `true` só se o banco não informa as permissões **e** você conferiu no painel dele que a credencial é só de cobrança. |
| `PIX_BANCO_<n>_CABECALHOS` | vazio | Cabeçalhos extras que o banco exige, em JSON. |

## 9. Como funciona depois de ligado

- **No pedido de quem foi ligado**, o QR e o "copia e cola" passam a ser uma
  cobrança criada no banco dele, com um código só daquele pedido. A tela de
  pagamento avisa que a conferência é automática e ganha o botão "Já paguei
  — conferir agora".
- **O servidor pergunta ao banco** a cada minuto pelas cobranças abertas (e na
  hora, quando a pessoa toca em "Já paguei"). Pago no valor certo, o pedido
  vira "pago" com a mesma baixa de sempre; no histórico o autor é o sistema.
- **Nada de fora chama o servidor.** Não há endereço de aviso (webhook) para
  o banco. Assim ninguém consegue fingir ser o banco e marcar um pedido como
  pago: a prova é sempre a resposta do banco a uma pergunta feita pelo
  próprio servidor, com a credencial daquela conta.
- **O comprovante continua valendo como reserva.** Se a pessoa pagar digitando
  a chave em vez de usar o QR, o banco não liga esse Pix à cobrança; ela anexa
  o comprovante e quem vende dá a baixa, como em qualquer pedido.
- **Banco fora do ar não para a venda.** Se o banco não responder na hora de
  criar a cobrança, aquele pedido sai com o Pix comum na chave cadastrada no
  site.
- **Pedido cancelado tem a cobrança removida no banco**, para ninguém pagar um
  pedido que não existe. Se um Pix entrar mesmo assim, o pedido **não** volta:
  quem vende e quem comprou recebem um aviso para combinar a devolução.
- **A baixa feita pelo banco não se desfaz pelo botão "desfazer".** Devolução
  é pelo caminho do reembolso, com comprovante, feita pelo dono no banco dele
  (a credencial do servidor não devolve nada, de propósito).

## 10. Desligar, trocar, e quando algo dá errado

- **Desligar uma conta:** apague o bloco dela do `.env` e reinicie a API. Os
  pedidos novos voltam ao Pix com comprovante; os que estavam abertos esperam
  comprovante. Depois, o dono cancela a aplicação e o certificado no banco, e
  você apaga os dois arquivos de `secrets/pix-banco/`.
- **Trocar a credencial** (uma vez por ano, quando alguém com acesso ao
  servidor sair, ou em qualquer suspeita): o dono cria aplicação e
  certificado novos, você troca os arquivos e o Client_Id, reinicia, confere
  o log, e só então ele cancela os antigos.
- **Suspeita de vazamento:** a ordem inverte. Primeiro o dono **cancela no
  banco**, na hora; depois se cuida do resto (seção 4, item 4).
- **O dono quer sair:** ele mesmo cancela a credencial no banco e o servidor
  para de conseguir perguntar. Ele não depende de você para isso, e é bom
  que não dependa.

## 11. Outros bancos

Serve qualquer banco que ofereça:

- a **API Pix do Banco Central** com cobrança imediata (`cob`);
- credencial com **permissões separadas**, para marcar só `cob.write` e
  `cob.read`;
- de preferência, a lista de permissões na resposta do pedido de acesso.

Cooperativas de crédito e bancos com conta para empresa ou associação
costumam ter (procure "API Pix" no portal de desenvolvedores do banco). Do
portal, anote os dois endereços e como o banco quer receber identificador e
segredo, e preencha a segunda tabela da seção 8. Compare a tarifa: há banco
que não cobra pelo Pix recebido por cobrança.

## 12. Experimentar sem banco (desenvolvimento)

Fora de produção existe o **Banco de Mentira**, que responde como a API Pix
do Banco Central sem dinheiro nenhum:

```env
PIX_BANCO_SIMULADOR=true
PIX_BANCO_1_GRUPO_ID=id-de-um-grupo-de-teste
PIX_BANCO_1_CHAVE=qualquer-texto
PIX_BANCO_2_USUARIO_ID=id-de-uma-pessoa-de-teste
PIX_BANCO_2_CHAVE=outro-texto
```

O QR do pedido abre uma página "Banco de Mentira" com o botão **Pagar**. Ao
tocar, o pedido é confirmado na feirinha. Para ver a recusa por permissão
demais, acrescente `PIX_BANCO_1_CLIENT_ID=feirinha-send` e
`PIX_BANCO_1_CLIENT_SECRET=segredo-dev`: o banco de mentira concede "enviar
Pix" e a conta 1 é barrada, enquanto a 2 segue ligada. Em produção
`PIX_BANCO_SIMULADOR=true` é recusado.

## 13. Onde está no código

- `API/src/services/marketplace/pixBanco/`: `configPixBanco.ts` (leitura dos
  blocos), `clienteApiPix.ts` (conversa com o banco), `pixBancoService.ts`
  (uma prova de credencial por conta), `pixBancoVarreduraService.ts`
  (relógio e log de partida), `bancoSimulador.ts`.
- `CompraService`: `criarCobrancaPix`, `conferirPixNoBanco`,
  `varrerPixDoBanco`, `conferirPixDoPedido`.
- Colunas `pagamento_pix.cobranca_banco` e `cobranca_banco_encerrada_em`
  (`migracao_2026-12-09_pix_conferido_pelo_banco.sql`). Nenhuma coluna guarda
  credencial.
- Testes: `API/tests/services/pixBanco.test.ts`.
