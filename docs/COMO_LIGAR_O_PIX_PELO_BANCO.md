# Como ligar o Pix conferido pelo banco (para um grupo ou uma pessoa)

> Escrito em 2026-12-09 (D123 e D124). **Testado com um banco de verdade só em
> Homologação:** em 25/12/2026 o Efí, em Homologação, aceitou a credencial, o
> certificado e as permissões de uma conta, criou a cobrança, e o pedido
> ficou "pago" sozinho depois do pagamento (seção 15, caminho B). Em
> Produção, com dinheiro de verdade, nada foi testado. O aviso do banco
> (webhook) foi **cadastrado** no Efí em Homologação, com o endereço por
> túnel, e o aviso de teste chegou ao servidor (seção 15, passo 10); no mesmo
> dia um pedido de R$ 5,00 foi fechado pelo aviso, em cerca de um segundo,
> com o servidor em modo "só o aviso".
> O passo a passo do Efí Bank foi escrito a partir das páginas públicas e do
> contrato da API Pix dele, lidos em 09/12/2026, sem abrir conta. A seção 5
> separa o que foi confirmado em fonte oficial do que não foi. Nomes de menu
> e tarifas mudam: quem ligar a primeira conta confere cada passo e corrige
> este guia.
>
> Em 2026-12-25 (D164) entrou o **aviso do banco (webhook)**, opcional, que
> faz o pedido fechar em segundos: seção 14. Com banco de verdade, o
> cadastro e o fechamento de um pedido pelo aviso foram testados em
> Homologação; em Produção, não.
>
> Para experimentar no seu próprio computador, sem servidor, vá direto à
> seção 15. Para entender como o pagamento funciona e o que o sistema faz
> com cada variável, leia [`COMO_FUNCIONA_O_PAGAMENTO.md`](COMO_FUNCIONA_O_PAGAMENTO.md).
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
pelo QR e o pedido fica "pago" sozinho, em até um minuto (ou em segundos, com
o aviso do banco da seção 14), sem comprovante e sem ninguém olhar extrato.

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

**Restrinja a aplicação no banco** a `cob.write` e `cob.read`. Só acrescente
`webhook.write` quando configurar o aviso do banco (seção 14).

O servidor confere as permissões em cada token, inclusive na renovação.
O banco precisa informar as duas permissões de cobrança no campo `scope`.
Se faltar a lista ou alguma das duas permissões, ou se vier qualquer
permissão extra, o servidor recusa o token. Isso inclui `pix.read`,
`pix.write`, `webhook.read` e `webhook.write` sem o aviso configurado.
A conta segue no Pix com comprovante e as demais não são afetadas.

Nenhuma variável de ambiente pode ampliar essa lista ou dispensar a
conferência. O servidor vê apenas o que o banco declara para aquele token.
Se a aplicação puder pedir outros acessos, quem copiar a credencial poderá
usá-la fora da feirinha. Confira as permissões da aplicação no painel do banco.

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
| O passo a passo inteiro, numa conta de verdade | **Feito em Homologação em 25/12/2026** (seção 15, caminho B). Em Produção, não. | teste no computador |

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
  | `gn.settings.write` | mudar configurações da conta |
  | `webhook.write` | mandar os avisos de Pix recebido para outro endereço. Só marque se for ligar o aviso do banco (seção 14) |
  | `pix.read`, `gn.reports.*`, `gn.receipts.read` | ler todo Pix recebido, relatórios e comprovantes |

- **Vai ligar o aviso do banco (seção 14)?** Marque também `webhook.write`
  ("Alterar Webhooks"). São então três permissões, e nenhuma outra.
- Se quiser testar antes sem dinheiro, marque as mesmas em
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
- **Como o Efí recebe o pedido de acesso** (documentação oficial, lida em
  25/12/2026): identificador e segredo vão no cabeçalho (`Basic`), o corpo é
  `{"grant_type": "client_credentials"}` em JSON, e o certificado acompanha
  **toda** chamada, inclusive esta. A resposta traz o campo `scope` com as
  permissões concedidas, que é o que o sistema confere. O padrão do sistema
  já é `TOKEN_CREDENCIAL=basic`; por isso essa linha não aparece no bloco.
- Para o aviso do banco, o bloco ganha mais linhas: seção 14.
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
são dadas como pagas sozinhas **e o aviso (webhook) é enviado**; as maiores
ficam em aberto e não geram aviso. É o jeito de ver o aviso funcionar sem
gastar nada.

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
| `PIX_BANCO_<n>_URL_API` | Endereço da API Pix, até a versão (`.../v2`). Sempre `https`, e de um banco da lista fixa do código (`API/src/services/marketplace/pixBanco/bancosAceitos.ts`; hoje só o Efí). Para ligar outro banco, acrescente-o nessa lista: o domínio da API dele e o domínio que aparece dentro do "copia e cola" das cobranças dele. |
| `PIX_BANCO_<n>_URL_TOKEN` | Endereço onde se pede o acesso. Sempre `https`. |
| `PIX_BANCO_<n>_CLIENT_ID` | Identificador da aplicação. |
| `PIX_BANCO_<n>_CLIENT_SECRET_ARQUIVO` | Caminho do arquivo com o segredo. (Existe `..._CLIENT_SECRET` direto, não recomendado.) |
| `PIX_BANCO_<n>_CERTIFICADO_ARQUIVO` | Caminho do certificado (`.p12` ou `.pem`). |
| `PIX_BANCO_<n>_CERTIFICADO_SENHA` | Senha do `.p12`, se houver. |
| `PIX_BANCO_<n>_WEBHOOK_SEGREDO` | Opcional. Liga o aviso do banco (webhook) desta conta: seção 14. De 32 a 128 letras e números. (Existe `..._WEBHOOK_SEGREDO_ARQUIVO`.) |
| `PIX_BANCO_WEBHOOK_URL_BASE` | Uma só para a instalação, sem número: o endereço público `https` da API, onde o banco entrega o aviso. |

O que muda de banco para banco:

| Variável | Padrão | Para quê |
|---|---|---|
| `PIX_BANCO_<n>_TOKEN_FORMATO` | `form` | Como vai o pedido de acesso: `form` (formulário) ou `json` (Efí). |
| `PIX_BANCO_<n>_TOKEN_CREDENCIAL` | `basic` | Onde vão identificador e segredo: `basic` (cabeçalho; Efí) ou `corpo`. |
| `PIX_BANCO_<n>_ESCOPOS` | `cob.write cob.read` (mais `webhook.write` com o aviso ligado) | Permissões **pedidas** ao banco, limitadas às indicadas ao lado. No Efí, `nenhum` omite o campo no pedido. A lista na resposta continua obrigatória. |
| `PIX_BANCO_<n>_CABECALHOS` | vazio | Cabeçalhos extras que o banco exige, em JSON. |

## 9. Como funciona depois de ligado

- **No pedido de quem foi ligado**, o QR e o "copia e cola" passam a ser uma
  cobrança criada no banco dele, com um código só daquele pedido. A tela de
  pagamento avisa que a conferência é automática e ganha o botão "Já paguei
  — conferir agora".
- **O servidor pergunta ao banco** a cada minuto pelas cobranças abertas (e na
  hora, quando a pessoa toca em "Já paguei"). Pago no valor certo, o pedido
  vira "pago" com a mesma baixa de sempre; no histórico o autor é o sistema.
- **Quem prova o pagamento é sempre o banco, respondendo ao servidor.** Sem o
  aviso da seção 14, nada de fora chama o servidor. Com ele, o banco avisa
  que caiu um Pix, mas o aviso só adianta a pergunta: o pedido só vira "pago"
  depois que o próprio servidor consulta o banco, com a credencial daquela
  conta. Ninguém marca um pedido como pago fingindo ser o banco.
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
- a lista de permissões no campo `scope` de cada resposta de acesso.

Cooperativas de crédito e bancos com conta para empresa ou associação
costumam ter (procure "API Pix" no portal de desenvolvedores do banco). Do
portal, anote os dois endereços e como o banco quer receber identificador e
segredo, e preencha a segunda tabela da seção 8. Compare a tarifa: há banco
que não cobra pelo Pix recebido por cobrança.

## 12. Experimentar sem banco (desenvolvimento)

*O passo a passo completo, no seu computador, está na seção 15. Aqui fica só
o resumo.*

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
tocar, o pedido é confirmado na feirinha. Para experimentar o aviso do banco,
acrescente `PIX_BANCO_1_WEBHOOK_SEGREDO=` com o resultado de
`openssl rand -hex 32`: o log da partida diz "aviso do banco (webhook)
cadastrado" e o botão **Pagar** passa a entregar o aviso pela mesma porta de
um banco de verdade. Para ver a recusa por permissão
demais, acrescente `PIX_BANCO_1_CLIENT_ID=feirinha-send` e
`PIX_BANCO_1_CLIENT_SECRET=segredo-dev`: o banco de mentira concede "enviar
Pix" e a conta 1 é barrada, enquanto a 2 segue ligada. Em produção
`PIX_BANCO_SIMULADOR=true` é recusado.

## 13. Onde está no código

- `API/src/services/marketplace/pixBanco/`: `configPixBanco.ts` (leitura dos
  blocos), `clienteApiPix.ts` (conversa com o banco e valida cada token),
  `pixBancoService.ts` (estado de cada conta), `pixBancoVarreduraService.ts`
  (relógio e log de partida), `pixBancoAvisoService.ts` (aviso do banco),
  `bancoSimulador.ts`.
- `CompraService`: `criarCobrancaPix`, `conferirPixNoBanco`,
  `varrerPixDoBanco`, `conferirPixDoPedido`, `conferirPixDoAviso`.
- Rota do aviso: `POST /pix-banco/aviso/<segredo>` (`index.ts`, que tira o
  segredo da URL antes de qualquer log).
- Colunas `pagamento_pix.cobranca_banco` e `cobranca_banco_encerrada_em`
  (`migracao_2026-12-09_pix_conferido_pelo_banco.sql`). Nenhuma coluna guarda
  credencial.
- Testes: `API/tests/services/pixBanco.test.ts`.

## 14. O aviso do banco (webhook): o pedido fecha em segundos

*Opcional, por conta. Entrou em 2026-12-25 (D164). Com banco de verdade, só
o cadastro foi testado: em 25/12/2026 o Efí, em Homologação, aceitou o
endereço e mandou o aviso de teste. Falta ver um pedido fechado pelo aviso.*

### O que é

Sem o aviso, o servidor **pergunta** ao banco de minuto em minuto se as
cobranças abertas foram pagas. Com o aviso, o banco **conta** ao servidor
assim que o Pix cai, chamando um endereço da feirinha. Esse aviso se chama
*webhook*. O pedido fica "pago" em um ou dois segundos e a tela de quem
comprou mostra "Pagamento confirmado" sem a pessoa tocar em nada.

A pergunta de minuto em minuto continua ligada. Aviso se perde (servidor
reiniciando, rede fora), e pedido não pode ficar preso por isso.

### Por que o aviso não é uma porta para golpe

O endereço do aviso é público: qualquer pessoa pode mandar uma mensagem para
ele dizendo "o pedido tal foi pago". Por isso o servidor **não acredita no
aviso**. Dele só aproveita o código da cobrança (`txid`) e, com esse código,
faz ao banco a mesma pergunta de sempre. Quem dá a baixa é a resposta do
banco. Um aviso falso, no pior caso, adianta uma pergunta cuja resposta é
"não foi paga".

Além disso:

- **O endereço leva um segredo.** Sem o segredo certo a resposta é "rota não
  encontrada" e nada é consultado. Um IP que erra 20 vezes em um minuto é
  barrado por um minuto.
- **Só cobrança aberta e da própria conta.** Código desconhecido, de pedido
  já encerrado ou de outra conta é ignorado sem consultar o banco.
- **No máximo uma consulta a cada 3 segundos por pedido.** Uma enxurrada de
  avisos não vira uma enxurrada de consultas.
- **O segredo não vai para o log da API.** Ele é tirado do endereço antes de
  qualquer registro.

### O que muda de risco

- **A credencial ganha uma permissão: `webhook.write`.** Ela não move
  dinheiro. O que um invasor faria com ela é apontar os avisos da conta para
  um endereço dele: passaria a ver os Pix recebidos (valor, horário e o que
  mais o banco colocar no aviso) e a feirinha deixaria de ser avisada, mas
  seguiria conferindo de minuto em minuto. Conte isso ao dono da conta antes
  de marcar a permissão.
- **É mais uma porta pública no servidor.** Ela entra na lista do que se
  revisa em toda revisão de segurança.
- **O segredo do endereço vale como uma senha fraca**: ele aparece no log do
  proxy da frente (Caddy, nginx, Cloudflare) e no painel do banco. Vazar não
  dá baixa em nada (o banco continua sendo a prova); só permite adiantar
  consultas. Mesmo assim, troque-o junto com a credencial.

### Como ligar

1. **No banco**, marque na aplicação da feirinha a permissão `webhook.write`,
   além de `cob.write` e `cob.read` (passo 3). Nenhuma outra.
2. **Gere o segredo** no servidor, um por conta:

   ```sh
   openssl rand -hex 32
   ```

3. **No arquivo de ambiente**, acrescente ao bloco da conta e, uma vez só, o
   endereço público da API:

   ```env
   PIX_BANCO_1_WEBHOOK_SEGREDO=resultado-do-comando-acima
   PIX_BANCO_WEBHOOK_URL_BASE=https://api.suafeira.example
   ```

   O endereço é o da **API** (o mesmo que as telas usam para falar com o
   servidor), com `https` e sem barra no fim.
4. **Reinicie a API e leia o log** (passo 7). Tem que aparecer:

   ```
   🏦 Pix pelo banco [PIX_BANCO_1]: aviso do banco (webhook) cadastrado — o pedido fecha assim que o Pix cair.
   ```

   O servidor cadastra o endereço no banco sozinho, a cada partida. Se
   aparecer "NÃO cadastrado", a linha diz o motivo (falta o endereço público,
   falta a permissão, o banco recusou). A conta **continua ligada**,
   conferindo de minuto em minuto.
5. **Compra de teste** (passo 8): o pedido tem de ficar "pago" poucos
   segundos depois do Pix, com a tela do Pix aberta e também com ela fechada.

Para desligar o aviso, remova `webhook.write` no banco, apague a linha do
segredo e reinicie a API. Sem o segredo, o servidor recusa tokens que
ainda tragam essa permissão. O endereço passa a responder "rota não encontrada".

### O certificado do banco no aviso (mTLS)

O padrão do Banco Central diz que o banco se apresenta com um certificado ao
entregar o aviso, e que quem recebe confere esse certificado. Essa
conferência **não é feita pelo código da feirinha**: ela acontece no programa
que atende a porta 443 do servidor (Caddy, nginx), e não funciona com a
Cloudflare na frente no modo comum. Você tem dois caminhos:

- **Conferir o certificado no proxy**, só para o caminho `/pix-banco/aviso/`,
  com o certificado público que o banco divulga. É o mais forte e dá
  trabalho por banco.
- **Pedir ao banco para não exigir essa conferência** e contar com o segredo
  do endereço e com a regra de que o aviso nunca dá baixa sozinho.

### O aviso com o Efí, passo a passo

*Escrito a partir da página oficial de webhooks da API Pix do Efí
(`dev.efipay.com.br/docs/api-pix/webhooks`), lida em 25/12/2026, sem conta
aberta. A tabela no fim separa o que a página diz do que falta ver.*

**Como o Efí entrega o aviso:**

- O cadastro é uma chamada à API dele, `PUT /v2/webhook/<chave Pix>`, com a
  permissão `webhook.write`. **O servidor da feirinha faz essa chamada
  sozinho** a cada partida; você não precisa de `curl` nem de Postman.
- Na hora do cadastro, o Efí manda um **aviso de teste** para o endereço. O
  servidor responde "200" a qualquer chamada que traga o segredo certo.
- O Efí **acrescenta `/pix` ao fim do endereço** cadastrado. O servidor
  aceita o endereço com e sem esse `/pix`; não é preciso o truque do
  `?ignorar=` que a documentação dele ensina.
- O aviso sai do IP **`34.193.116.226`** (o que a página informa hoje).
- Se o servidor não responder "2xx", o Efí tenta de novo até 9 vezes, com
  intervalos de 5, 5, 5, 10, 20, 40, 80 e 160 minutos. Cada tentativa espera
  até 60 segundos. Enquanto isso, a pergunta de minuto em minuto já resolveu.
- Às vezes o aviso traz o nome e o CPF (mascarado) de quem pagou. **O
  servidor não lê nem guarda isso**: do aviso só usa o código da cobrança.

**1. No painel do Efí** (o dono da conta, no aparelho dele): "API",
"Aplicações", os três pontinhos da aplicação da feirinha, "configurações".
Marque `webhook.write` em Produção (e em Homologação, se for testar lá).
Ficam três permissões: `cob.write`, `cob.read`, `webhook.write`.

**2. Escolha como tratar o certificado do Efí:**

- **Sem conferir o certificado (o caminho mais simples, e o único com a
  Cloudflare na frente no modo comum).** O cadastro leva um cabeçalho que
  pede ao Efí para dispensar a conferência. O Efí avisa que, nesse caso,
  garantir que o aviso veio dele é responsabilidade de quem integra, e
  recomenda duas coisas juntas:
  - *um código secreto no endereço*: é o `WEBHOOK_SEGREDO` da feirinha;
  - *aceitar só o IP dele*: a feirinha **não faz isso no código**. Se quiser,
    faça no firewall ou no proxy, só para o caminho `/pix-banco/aviso/`,
    liberando `34.193.116.226`. O IP pode mudar: se os avisos pararem,
    confira a página do Efí. Sem essa trava, vale a regra de sempre (o aviso
    nunca dá baixa sozinho).
- **Conferindo o certificado no proxy.** Baixe o certificado público do Efí
  (`https://certificados.efipay.com.br/webhooks/certificate-chain-prod.crt`;
  em Homologação, `.../certificate-chain-homolog.crt`) e configure o proxy
  para exigir certificado de cliente assinado por ele, com TLS 1.2 ou mais
  novo, só no caminho `/pix-banco/aviso/`. Nesse caso **não** ponha o
  cabeçalho do passo 3.

**3. No arquivo de ambiente**, o bloco do passo 6 ganha estas linhas:

```env
PIX_BANCO_1_WEBHOOK_SEGREDO=resultado-de-openssl-rand-hex-32
PIX_BANCO_1_CABECALHOS={"x-skip-mtls-checking":"true"}
PIX_BANCO_WEBHOOK_URL_BASE=https://api.suafeira.example
```

- A linha `CABECALHOS` é só para o caminho "sem conferir o certificado".
- `ESCOPOS=nenhum` continua como está: no Efí, a permissão nova vem do que
  foi marcado no painel.

**4. Reinicie e leia o log** (passo 7). Além da linha "LIGADO", tem de
aparecer "aviso do banco (webhook) cadastrado". Se aparecer "NÃO
cadastrado":

| O log diz | O que conferir |
|---|---|
| falta `PIX_BANCO_WEBHOOK_URL_BASE` | a linha existe, começa com `https://` e é o endereço da **API** |
| a credencial não tem a permissão `webhook.write` | o passo 1; depois de marcar, reinicie a API |
| uma mensagem do banco | o Efí não conseguiu entregar o aviso de teste: o endereço público abre de fora? o proxy deixa passar `POST /pix-banco/aviso/...`? faltou (ou sobrou) o cabeçalho do passo 3? |

**5. Teste em Homologação antes** (passo 8): com as credenciais, o
certificado e os endereços de Homologação, uma cobrança de até R$ 10,00 é
dada como paga sozinha e o Efí manda o aviso. O pedido tem de ficar "pago" em
segundos. Só depois troque para Produção.

**O que a documentação do Efí diz e o que falta ver (25/12/2026):**

| Ponto | Situação |
|---|---|
| Cadastro por `PUT /v2/webhook/:chave`, com a permissão `webhook.write` | Confirmado na página de webhooks |
| O Efí manda um aviso de teste ao cadastrar | Confirmado. A página não diz o formato do teste; os erros do cadastro (endereço inacessível, tempo esgotado, código HTTP diferente, TLS mútuo não configurado) estão na tabela do passo 10 da seção 15 |
| O Efí acrescenta `/pix` ao endereço | Confirmado. O servidor aceita com e sem |
| IP de onde sai o aviso (`34.193.116.226`) e recomendação de código secreto no endereço | Confirmado |
| Endereços do certificado público e TLS 1.2 no mínimo | Confirmado |
| Novas tentativas (até 9) e espera de 60 segundos | Confirmado |
| Em Homologação, cobrança de até R$ 10,00 gera aviso | Confirmado |
| A resposta do pedido de acesso traz as permissões (`scope`) | Confirmado na página de credenciais |
| O cabeçalho `x-skip-mtls-checking` ("Skip-mTLS") | **Confirmado por teste em 25/12/2026, em Homologação.** Sem o cabeçalho o Efí recusou o túnel com "A autenticação de TLS mútuo não está configurada na URL informada"; com ele, cadastrou. A versão em português da documentação não fala nele; a em inglês, sim |
| Esse cabeçalho em todas as chamadas, e não só no cadastro, não atrapalha | **Confirmado em 25/12/2026:** com ele, o pedido de acesso e o cadastro funcionaram |
| Cadastrar de novo o mesmo endereço a cada partida não incomoda o Efí | **Confirmado em 25/12/2026** (várias partidas seguidas, mesmo endereço) |
| O aviso de teste do cadastro chega ao endereço com `/pix` e o servidor responde 200 | **Confirmado em 25/12/2026** |
| O Efí aceita um endereço de túnel `trycloudflare.com` | **Confirmado em 25/12/2026**, com o Skip-mTLS |
| O cadastro do aviso, em Homologação | **Feito em 25/12/2026** |
| Um pedido fechado pelo aviso, em Homologação | **Feito em 25/12/2026** (R$ 5,00, com `PIX_BANCO_SO_WEBHOOK=true`; o pedido ficou pago cerca de um segundo depois do aviso) |
| Um pedido fechado pelo aviso, numa conta de verdade (Produção) | **Não feito** |

## 15. No seu computador (ambiente de teste)

Os passos 5 a 7 da seção 6 são de um servidor (`/srv/feirinha`, `.env`,
`docker compose up -d api`). No seu computador os nomes mudam:

| No servidor | No seu computador |
|---|---|
| `/srv/feirinha/.env` | `API/.env.docker` (seção 12 do arquivo, bloco `PIX_BANCO_*`) |
| `/srv/feirinha/secrets/pix-banco/` | `API/secrets/pix-banco/` (fora do Git) |
| `docker compose up -d api` | `scripts/subir.sh --sem-tuneis` (ou `scripts/subir.sh --webhook`, para o aviso do banco; ou `scripts/subir.sh`, com os quatro túneis) |
| `docker compose logs ... api` | `docker logs --since 2m api 2>&1 \| grep '🏦'` |
| `docker compose exec -T database ...` | `docker exec -i database ...` |

Dentro do container da API, a pasta `API/secrets/pix-banco/` aparece em
`/run/secrets/pix-banco/`, igual ao servidor. Por isso os caminhos que você
escreve no arquivo de ambiente são os mesmos da seção 6.

Depois de mexer no `API/.env.docker`, **repita o comando com que você liga as
feirinhas**. É ele que recria o container e faz a API reler o arquivo; um
`docker restart api` não relê.

Há dois jeitos de testar. Comece pelo A.

### A. Com o Banco de Mentira (sem conta em banco nenhum)

Serve para ver a jornada inteira: o pedido nasce como cobrança "no banco", a
pessoa paga numa página de mentira e o pedido fecha sozinho.

**1. Descubra o id de quem vai ser ligado.** Com as feirinhas ligadas:

```sh
docker exec -i database sh -c \
  'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -tA' <<'SQL'
-- grupo, pelo endereço da página dele (/g/ENDERECO-DO-GRUPO), com a chave Pix cadastrada:
select 'grupo', id, pix_key from grupo where username_slug = 'ENDERECO-DO-GRUPO';
-- pessoa, pelo e-mail da conta:
select 'pessoa', id, pix_key from usuario where email = 'maria.seller@example.com';
SQL
```

**2. No `API/.env.docker`**, seção 12, tire o `#` e preencha:

```env
PIX_BANCO_SIMULADOR=true
PIX_BANCO_1_GRUPO_ID=id-que-o-comando-devolveu
PIX_BANCO_1_CHAVE=a-chave-pix-que-o-comando-devolveu
```

- Para uma pessoa, use `PIX_BANCO_1_USUARIO_ID` no lugar de `GRUPO_ID`.
- Em `CHAVE`, repita a chave Pix que já está cadastrada no site (a coluna
  `pix_key` do comando). O banco de mentira aceita qualquer texto, mas com a
  mesma chave o log não reclama de diferença.
- As outras linhas do bloco (endereços, Client_Id, certificado) ficam com
  `#`: o banco de mentira não usa.

**3. Para ver também o aviso do banco (webhook)**, gere um segredo e
acrescente a linha:

```sh
openssl rand -hex 32
```

```env
PIX_BANCO_1_WEBHOOK_SEGREDO=resultado-do-comando
```

Não mexa em `PIX_BANCO_WEBHOOK_URL_BASE`. Sem túnel o banco de mentira não
precisa dela, e com túnel o `scripts/subir.sh` escreve o endereço sozinho.

**4. Ligue de novo e leia o log:**

```sh
scripts/subir.sh --sem-tuneis
docker logs --since 2m api 2>&1 | grep '🏦'
```

Tem de aparecer:

```
🏦 Pix pelo banco [PIX_BANCO_1] LIGADO para o grupo "Nome do Grupo" (Banco de Mentira — nenhum dinheiro de verdade).
🏦 Pix pelo banco [PIX_BANCO_1]: aviso do banco (webhook) cadastrado — o pedido fecha assim que o Pix cair.
```

A segunda linha só aparece se você fez o passo 3.

**5. Faça a compra.** Entre como Pedro (`pedro.buyer@example.com`) e compre
um anúncio de quem foi ligado. Na tela do Pix:

- aparece o aviso de conferência automática e o botão "Já paguei";
- o "copia e cola" é um **endereço** (`.../pix-simulador/pagar/...`). Abra
  esse endereço em outra aba e toque em **Pagar (de mentira)**;
- volte à aba da feirinha: o pedido fica "pago" sozinho. Com o passo 3, em um
  ou dois segundos; sem ele, na hora em que a página de pagar confere.

No celular, o endereço de pagar só abre se as feirinhas foram ligadas com
túneis (`scripts/subir.sh`). Sem túnel ele aponta para `localhost`, que só
existe no computador.

**6. Para voltar ao Pix comum**, ponha o `#` de volta nas linhas e ligue de
novo.

### B. Com o Efí em Homologação (o banco de verdade, com dinheiro de mentira)

Aqui você cadastra o **Efí de fato**, no ambiente de testes dele
("Homologação"), no seu computador. Nenhum centavo se move. Serve para
conferir a credencial, o certificado, as permissões e o aviso do banco antes
de existir um servidor.

**Feito em 25/12/2026 até o cadastro do aviso** (passos 1 a 9 e o cadastro
do passo 10). Os passos vêm da documentação oficial do Efí
(`dev.efipay.com.br/docs/api-pix`, páginas de credenciais, cobranças
imediatas e webhooks, lidas em 25/12/2026). A tabela no fim da seção diz o
que foi feito e o que a documentação não responde.

#### Passo 1. Ter uma conta no Efí

A documentação pede só "uma Conta Digital Efí". Abra em `sejaefi.com.br` ou
no aplicativo "Efí Bank" (passo 1 da seção 6). Para este teste pode ser a
**sua** conta: em Homologação não entra dinheiro de ninguém.

Ela não diz se a conta precisa estar aprovada, nem de que tipo precisa ser,
para usar a Homologação. Se o item "API" não aparecer no menu da conta,
pergunte ao atendimento.

#### Passo 2. Criar a chave Pix da conta

No aplicativo ou no site da conta: **"Pix"**, **"Minhas Chaves"**,
**"Cadastrar chave"**, **"Chave aleatória"** (passo 2 da seção 6). Copie a
chave: é um código do tipo `1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed`.

Por que precisa: ao criar a cobrança, o Efí recusa com o erro
`chave_invalida` ("A chave informada não faz referência à conta Efí
autenticada") uma chave que não seja da conta. A documentação não diz se em
Homologação vale uma chave inventada; use a de verdade.

#### Passo 3. Criar a aplicação e marcar as permissões de Homologação

No site da conta: item **"API"**, na parte de baixo do menu da esquerda, e
**"Criar aplicação"**.

- Nome: `feirinha-teste`, por exemplo.
- Habilite a **API Pix**.
- Em **Homologação**, marque apenas `cob.write` e `cob.read`.
  Acrescente `webhook.write` só no passo 10.1, quando configurar o aviso.
- Na lista de **Produção**, deixe tudo desmarcado: esta aplicação é só de
  teste.
- Confirme. A tela mostra **dois pares** de Client_Id e Client_Secret: um de
  Produção e um de Homologação. Você vai usar **só o de Homologação**.

Para conferir ou mudar depois: "API", "Aplicações", os três pontinhos da
aplicação, "configurações".

#### Passo 4. Gerar o certificado de Homologação

No site da conta: **"API"**, **"Meus Certificados"**, escolha o ambiente
**Homologação**, botão **"Novo Certificado"**, dê uma descrição e baixe. O
arquivo termina em `.p12`.

- **Só dá para baixar uma vez**, logo depois de criar. Se perder, gere outro
  (até cinco por ambiente).
- Certificado de Produção **não funciona** nos endereços de Homologação, e
  vice-versa.
- A documentação não fala em senha para o arquivo; deixe
  `PIX_BANCO_1_CERTIFICADO_SENHA` sem preencher.

#### Passo 5. Guardar o certificado e o segredo no seu computador

No terminal, na pasta do projeto:

```sh
cd ~/feirinha_top        # ajuste para a pasta onde está o projeto
mkdir -p API/secrets/pix-banco && chmod 700 API/secrets/pix-banco
cp ~/Downloads/NOME-DO-ARQUIVO.p12 API/secrets/pix-banco/conta1.p12
nano API/secrets/pix-banco/conta1-segredo.txt
chmod 600 API/secrets/pix-banco/*
```

No `nano`, cole o **Client_Secret de Homologação**, salve (Ctrl+O, Enter) e
saia (Ctrl+X). Depois apague o `.p12` da pasta de downloads.

A pasta `API/secrets/` está fora do Git. Dentro do container da API ela
aparece como `/run/secrets/pix-banco/`.

#### Passo 6. Escolher quem vai ser ligado e achar o id

O mais simples é uma **pessoa de exemplo que já vende**, como a Maria. Com as
feirinhas ligadas:

```sh
docker exec -i database sh -c \
  'PGPASSWORD="$(cat /run/secrets/db-password)" psql -U ecde_user -d ecde_db -tA' <<'SQL'
select id from usuario where email = 'maria.seller@example.com';
SQL
```

Para um grupo, o id é o que aparece no endereço das configurações dele
(`/grupos/ID-DO-GRUPO`), e a linha do passo 7 passa a ser
`PIX_BANCO_1_GRUPO_ID`.

#### Passo 7. Escrever o bloco no `API/.env.docker`

Abra `API/.env.docker` num editor de texto e vá à seção 12. Tire o `#` e
preencha estas linhas:

```env
PIX_BANCO_1_USUARIO_ID=id-que-o-comando-devolveu
PIX_BANCO_1_CHAVE=chave-aleatoria-do-passo-2
PIX_BANCO_1_URL_API=https://pix-h.api.efipay.com.br/v2
PIX_BANCO_1_URL_TOKEN=https://pix-h.api.efipay.com.br/oauth/token
PIX_BANCO_1_TOKEN_FORMATO=json
PIX_BANCO_1_ESCOPOS=nenhum
PIX_BANCO_1_CLIENT_ID=client-id-de-homologacao
PIX_BANCO_1_CLIENT_SECRET_ARQUIVO=/run/secrets/pix-banco/conta1-segredo.txt
PIX_BANCO_1_CERTIFICADO_ARQUIVO=/run/secrets/pix-banco/conta1.p12
```

- O modelo traz os endereços de Produção (`pix.api`). Em Homologação é
  **`pix-h.api`**, nas duas linhas.
- `PIX_BANCO_SIMULADOR` fica **com `#`**. Se estiver ligada, todas as contas
  vão para o banco de mentira e o Efí nem é chamado.
- `PIX_BANCO_1_GRUPO_ID` fica com `#` (um bloco tem um dono só).
- Deixe a tarifa (`TARIFA_PERCENTUAL`) com `#`: em teste não há tarifa.

#### Passo 8. Ligar e ler o log

```sh
scripts/subir.sh --sem-tuneis
docker logs --since 2m api 2>&1 | grep '🏦'
```

O que tem de aparecer:

```
🏦 Pix pelo banco [PIX_BANCO_1] LIGADO para a pessoa "Maria ...".
```

Sem "(Banco de Mentira)" no fim. Essa linha quer dizer que o Efí aceitou o
Client_Id, o segredo e o certificado, e que as permissões são só as de
cobrança.

Também vai aparecer um aviso de que a chave Pix cadastrada no site é
diferente da `PIX_BANCO_1_CHAVE`. **Em teste, é esperado:** a Maria tem no
site uma chave de exemplo. Num servidor de verdade as duas têm de ser iguais.

Se a linha "LIGADO" não aparecer, o log diz o motivo:

| O log diz | O que conferir |
|---|---|
| nada (nenhuma linha com 🏦) | as linhas do bloco ainda estão com `#` na frente: linha com `#` é ignorada, mesmo preenchida. Tire o `#` e ligue de novo |
| "configuração incompleta: falta ..." | a linha citada está com `#` ou vazia no `API/.env.docker` |
| "não consegui ler ..._ARQUIVO" | o nome do arquivo no passo 5 e no passo 7 são iguais? rodou o `chmod 600`? ligou de novo depois de criar a pasta? |
| "O banco não aceitou o Client ID, o Client Secret ou o certificado" | o par é o de **Homologação**? o certificado é o de **Homologação**? os endereços são `pix-h.api`? |
| "permissão não permitida (...)" | desmarque no painel do Efí a permissão citada (passo 3) e ligue de novo |
| "a credencial não tem a permissão cob.write" (ou `cob.read`) | marque as duas em Homologação (passo 3) |
| "o id ... não é um usuário desta feirinha" | o id do passo 6 foi copiado inteiro? |

#### Passo 9. Compra de teste

Em Homologação o Efí **dá como pagas, sozinho,** as cobranças de R$ 0,01 a
R$ 10,00. Você não paga nada. Acima de R$ 10,00 a cobrança fica aberta para
sempre.

1. Entre como Pedro (`pedro.buyer@example.com`) e faça um pedido da Maria com
   **total de até R$ 10,00**, com retirada (para o frete não passar do
   limite).
2. Na tela do Pix tem de aparecer o aviso de conferência automática e o botão
   "Já paguei". O "copia e cola" agora é um código Pix gerado pelo Efí.
3. Espere até um minuto, ou toque em "Já paguei": o pedido fica "pago".
4. Na janela da Maria, em **Vendas**, o pedido aparece pago, e o histórico
   mostra que a baixa foi do sistema.

Se o pedido nascer **sem** o aviso de conferência automática, o Efí recusou a
cobrança e o pedido caiu no Pix comum. O motivo está no log:

```sh
docker logs --since 5m api 2>&1 | grep '🏦'
```

A linha "não consegui criar a cobrança" termina com a mensagem do Efí. A mais
provável é a da chave (`chave_invalida`): confira o passo 2 e a linha
`PIX_BANCO_1_CHAVE`.

#### Passo 10. Configurar o webhook do Efí em Homologação

O webhook é o aviso que o Efí manda ao seu servidor quando um Pix cai (seção
14). Só faça este passo depois que o passo 9 funcionar.

*Escrito a partir da página oficial de webhooks do Efí, nas versões em
português (atualizada em 22/10/2026) e em inglês (atualizada em 04/09/2025),
lidas em 25/12/2026. **O cadastro foi feito em 25/12/2026** (passos 10.1 a
10.5); a compra fechada pelo aviso (10.6), ainda não.*

**Como funciona, em quatro frases:**

- Você não cadastra nada à mão no painel do Efí. **A API da feirinha
  cadastra sozinha**, a cada partida, chamando `PUT /v2/webhook/<sua chave
  Pix>` no Efí com o endereço que ele deve avisar.
- O endereço é `https://ENDERECO-PUBLICO-DA-API/pix-banco/aviso/SEGREDO`. O
  Efí acrescenta `/pix` no fim ao chamar; o servidor aceita das duas formas.
- **Na hora do cadastro o Efí manda um aviso de teste** para esse endereço.
  Se o endereço não responder, o cadastro é recusado.
- Uma chave Pix só pode ter **um** endereço de aviso. Cadastrar outro
  substitui o anterior.

**O que você precisa ter:**

| O quê | Por quê |
|---|---|
| A permissão `webhook.write` marcada em Homologação, na aplicação (passo 3) | sem ela o Efí recusa o cadastro |
| Um **endereço público para a API** | o Efí só avisa endereço `https` que ele alcance pela internet; `localhost` não serve. O `scripts/subir.sh --webhook` cria esse endereço (passo 10.4) |
| O `cloudflared` instalado | é ele que abre os túneis (passo 5 do `README.md`) |
| Um segredo para o endereço | é o que impede qualquer pessoa de mandar avisos |

**10.1. No painel do Efí**, abra "API", "Aplicações", os três pontinhos da
aplicação, "configurações", e confira que `webhook.write` está marcada em
**Homologação**. Ficam três: `cob.write`, `cob.read`, `webhook.write`.

**10.2. Gere o segredo**, no terminal:

```sh
openssl rand -hex 32
```

Sai um texto de 64 letras e números. Copie.

**10.3. No `API/.env.docker`**, seção 12, tire o `#` e preencha estas duas
linhas do bloco da conta 1:

```env
PIX_BANCO_1_WEBHOOK_SEGREDO=texto-que-o-comando-devolveu
PIX_BANCO_1_CABECALHOS='{"x-skip-mtls-checking":"true"}'
```

- As aspas simples em volta do `CABECALHOS` fazem o texto chegar inteiro à
  API.
- **Não mexa em `PIX_BANCO_WEBHOOK_URL_BASE`.** No seu computador, o script
  de subir escreve essa linha sozinho no `API/.env.docker`, com o endereço
  do túnel da API, e tira o `#` dela (passo 10.4).
- A linha `CABECALHOS` é o ponto incerto. Leia o quadro abaixo antes de
  seguir.

> **O ponto incerto: o certificado do Efí (mTLS).**
> O Efí exige, por padrão, que o servidor avisado confira o certificado
> **dele** ("TLS mútuo"). Um túnel do Cloudflare não faz essa conferência.
> A versão em inglês da documentação descreve uma saída, o "Skip-mTLS": um
> cabeçalho `x-skip-mtls-checking: true` no pedido de cadastro, que dispensa
> a conferência (e deixa por conta de quem integra garantir que o aviso veio
> do Efí). É isso que a linha `CABECALHOS` faz.
> A versão em português, que é mais nova, não fala em Skip-mTLS, mas **ele
> funciona**: em 25/12/2026, em Homologação, o Efí recusou o túnel sem o
> cabeçalho ("A autenticação de TLS mútuo não está configurada na URL
> informada") e cadastrou com ele. Se um dia voltar a recusar mesmo com o
> cabeçalho, veja "Se o Efí recusar o túnel", no fim deste passo.

**10.4. Ligue criando o endereço público da API:**

```sh
scripts/subir.sh --webhook
```

Essa opção abre **um túnel só**, o da API da sua feirinha, e passa o endereço
sorteado para a API. As telas continuam em `http://localhost:5173`, como no
`--sem-tuneis`. No fim o script mostra:

```
Endereço público da API da sua feirinha, para o aviso do banco (webhook):
  https://quatro-palavras-sorteadas.trycloudflare.com
```

É para esse endereço que o Efí vai avisar. Você não precisa copiá-lo: o
script já o escreveu no `API/.env.docker` e avisa na tela:

```
Escrevi no API/.env.docker: PIX_BANCO_WEBHOOK_URL_BASE=https://quatro-palavras-sorteadas.trycloudflare.com
```

O `scripts/subir.sh` sem opção (ou com `--tuneis` no
`scripts/federacao-dev.sh`), que abre os quatro túneis, faz o mesmo. Use-o se
quiser testar pelo celular.

Quando você liga com `--sem-tuneis` ou roda `scripts/federacao-dev.sh parar`,
o túnel deixa de existir e o script põe o `#` de volta nessa linha. Um
endereço que não seja de túnel, escrito à mão, não é tocado.

**10.5. Leia o log:**

```sh
docker logs --since 3m api 2>&1 | grep '🏦'
```

O que tem de aparecer, além da linha "LIGADO":

```
🏦 Pix pelo banco [PIX_BANCO_1]: aviso do banco (webhook) cadastrado — o pedido fecha assim que o Pix cair.
```

Para ver que o aviso de teste do Efí chegou de fato:

```sh
docker logs --since 3m api 2>&1 | grep 'pix-banco/aviso'
```

Tem de haver uma linha `POST /pix-banco/aviso 200`. O segredo não aparece no
log, de propósito.

Se aparecer "aviso do banco (webhook) **NÃO** cadastrado", o resto da linha
é a mensagem do Efí (ou do próprio sistema):

| A linha termina com | O que quer dizer | O que fazer |
|---|---|---|
| "falta PIX_BANCO_WEBHOOK_URL_BASE..." | as feirinhas foram ligadas sem o endereço público da API | ligue com `scripts/subir.sh --webhook` |
| "o banco ainda não aceitou o endereço do aviso ... Tento de novo em 30 s" | o túnel acabou de abrir e ainda não respondia de fora | espere: a API tenta de novo sozinha em 30 segundos, 90 segundos e 4 minutos. Leia o log outra vez depois |
| "a credencial não tem a permissão webhook.write" | a permissão não está marcada em Homologação | passo 10.1; depois ligue de novo |
| "A autenticação de TLS mútuo não está configurada na URL informada" | o Efí exigiu a conferência do certificado dele | o Skip-mTLS não valeu: veja "Se o Efí recusar o túnel" |
| "A URL informada está inacessível" ou "Não foi possível receber uma resposta da URL informada", depois das novas tentativas | o Efí não alcançou o túnel | rode `scripts/subir.sh --webhook` de novo |
| "A URL informada atingiu o tempo limite de resposta" | o servidor demorou a responder ao aviso de teste | rode `scripts/subir.sh` de novo; se repetir, anote para corrigirmos |
| "A URL informada respondeu com o código HTTP 404" | o aviso de teste chegou sem o segredo certo, ou num caminho que o servidor não reconhece | confira a linha do segredo; se estiver certa, anote a linha do log `pix-banco/aviso` |
| "A URL do webhook deve usar o protocolo HTTPS" | o endereço não é `https` | não preencha `PIX_BANCO_WEBHOOK_URL_BASE` à mão no computador |

Mesmo sem o aviso cadastrado, **a conta continua ligada**: o pedido fecha em
até um minuto, como no passo 9.

**10.6. Ligue o modo de teste do aviso.** Sem ele, não dá para saber quem
fechou o pedido: a pergunta de minuto em minuto e a conferência automática
da tela consultam o Efí por conta própria e fecham o pedido antes, ou junto
com o aviso. No `API/.env.docker`, seção 12:

```env
PIX_BANCO_SO_WEBHOOK=true
```

Ligue de novo (passo 10.4). O log passa a mostrar:

```
🏦 Pix pelo banco: MODO DE TESTE DO AVISO (PIX_BANCO_SO_WEBHOOK=true) — o servidor NÃO pergunta ao banco por conta própria ...
```

Com essa linha, **só o aviso do banco fecha pedido**. O botão "Já paguei"
continua na tela, mas só mostra a situação atual. Se o aviso não chegar, o
pedido fica aguardando (dá para fechar tirando a linha e ligando de novo).
A linha só vale em desenvolvimento; em produção a API não sobe com ela.
**Tire-a ao terminar o teste.**

**Compra de teste.** Abra a feirinha (em `http://localhost:5173`, se
ligou com `--webhook`) e refaça a compra do passo 9 (total de até R$ 10,00, com
retirada). Deixe a tela do Pix aberta e não toque em nada.

- O pedido tem de ficar "pago" sozinho. A documentação do Efí não diz
  quanto tempo ele leva para dar a cobrança como paga em Homologação; com o
  modo de teste ligado, quando ficar "pago", foi o aviso.
- No log, o aviso aparece assim:

  ```sh
  docker logs --since 3m api 2>&1 | grep -E 'pix-banco/aviso|🏦'
  ```

  Uma linha `POST /pix-banco/aviso 200` com o horário colado ao do pedido
  pago quer dizer que foi o aviso, e não a pergunta de minuto em minuto, que
  fechou o pedido.

Se o pedido só fechar perto de um minuto e não houver linha de
`pix-banco/aviso` naquele horário, o Efí não mandou o aviso (ou mandou para
um endereço antigo): confira a linha "cadastrado" do passo 10.5 na subida
atual.

**10.7. O que muda a cada vez que você liga.** O endereço do túnel é
sorteado quando o túnel é aberto. Rodar `scripts/subir.sh --webhook` de novo
com o túnel ainda vivo reaproveita o mesmo endereço; depois de um
`scripts/federacao-dev.sh parar`, nasce outro. A API cadastra o endereço novo no Efí
sozinha, e o antigo deixa de valer. Não há nada a fazer à mão, mas o cadastro
só é refeito **na partida**: se o túnel cair e voltar com outro endereço sem
a API reiniciar, os avisos vão para o endereço velho até a próxima subida.

**10.8. Para desligar o aviso**, retire `webhook.write` da aplicação em
Homologação, ponha o `#` de volta nas duas linhas do passo 10.3 e ligue de
novo. Sem o segredo do aviso, a API recusa tokens com essa permissão.

**Se o Efí recusar o túnel (erro de TLS mútuo).** Quer dizer que a conferência
do certificado é obrigatória e o túnel rápido não serve. Nesse caso:

- no seu computador, teste o aviso com o **Banco de Mentira** (caminho A,
  passo 3), que percorre o mesmo código da feirinha;
- com o Efí, o aviso só poderá ser testado num servidor de verdade, com o
  proxy (Caddy ou nginx) configurado para exigir o certificado do Efí no
  caminho `/pix-banco/aviso/` (seção 14). O certificado de Homologação está
  em `https://certificados.efipay.com.br/webhooks/certificate-chain-homolog.crt`,
  e nesse caso a linha `CABECALHOS` não é usada;
- tire a linha `CABECALHOS` e a do segredo, e siga usando o Efí sem aviso:
  o passo 9 continua funcionando.

Anote o que aconteceu, com a mensagem do log, para o guia ser corrigido.

**O que mais a documentação diz, e que vale saber:**

- O aviso sai do IP `34.193.116.226`. O Efí recomenda aceitar só esse IP,
  junto com o segredo no endereço. A feirinha não filtra IP no código.
- Se o servidor não responder, o Efí tenta de novo até 9 vezes (em 5, 5, 5,
  10, 20, 40, 80 e 160 minutos).
- Em Homologação **não existe** o pedido de reenvio de avisos.
- Às vezes o aviso traz o nome e o CPF mascarado de quem pagou. O servidor
  não lê nem guarda isso.

#### Passo 11. Ao terminar

```sh
scripts/federacao-dev.sh parar
```

Isso fecha os túneis. Depois ponha o `#` de volta nas linhas do bloco no
`API/.env.docker`. O certificado e o segredo de Homologação podem ficar em
`API/secrets/pix-banco/` para o próximo teste, ou ser apagados e gerados de
novo.

Se o teste mostrou algo diferente do que este guia diz (nome de menu, chave
que não funcionou, cabeçalho recusado), corrija a tabela da seção 5 ou da
seção 14: é para isso que este teste serve.

*Cuidado, e por quê:*
- **Com túnel, o seu computador está na internet.** Qualquer pessoa com o
  endereço entra nas contas de exemplo, que têm senha conhecida. Use só dados
  de teste e feche os túneis ao terminar.
- **Não use credencial nem certificado de Produção no seu computador.** O
  ambiente de teste tem túneis abertos e contas de exemplo.
- **Trate o segredo de Homologação como o de verdade** (não fotografe, não
  mande por mensagem): é o hábito que vai valer em Produção.

**O que não foi conferido nesta seção:**

| Ponto | Situação |
|---|---|
| Caminho A (Banco de Mentira) pela tela | Passa nos testes automáticos; **não percorrido** depois da entrada do aviso (D164) |
| Caminho B, passos 1 a 8 (credencial, certificado e permissões aceitos pelo Efí em Homologação; linha "LIGADO" no log) | **Feito em 25/12/2026**, com um grupo |
| Caminho B, passo 9, primeira parte (cobrança criada no Efí, tela consultando o banco) | **Feito em 25/12/2026**, com um pedido acima de R$ 10,00, que por isso ficou aberto |
| Caminho B, passo 9, segunda parte (pedido de até R$ 10,00 pago sozinho) | **Feito em 25/12/2026** (pedidos de R$ 5,00, confirmados pelo Efí sem pagamento) |
| Caminho B, passo 10, cadastro (aviso do banco cadastrado no Efí por túnel) | **Feito em 25/12/2026** |
| Caminho B, passo 10, compra (pedido de até R$ 10,00 fechado pelo aviso, em segundos) | **Feito em 25/12/2026** (R$ 5,00, em modo "só o aviso") |
| A conta precisa estar aprovada, ou ser de um tipo específico, para usar a Homologação | **A documentação não diz** |
| Em Homologação vale uma chave Pix inventada | **A documentação não diz.** O erro `chave_invalida` indica que a chave tem de ser da conta |
| As permissões de Produção e de Homologação são marcadas em listas separadas | **A documentação não deixa claro.** Ela fala em escolher as permissões "em ambiente de Produção e Homologação" e em dois pares de credenciais |
| O cabeçalho `x-skip-mtls-checking` | Só na documentação em inglês, mas **funciona** (testado em 25/12/2026) |
| O Efí entrega o aviso num endereço `trycloudflare.com` | **Sim** (o aviso de teste do cadastro chegou, em 25/12/2026) |
