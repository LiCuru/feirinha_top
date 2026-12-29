# Como funciona o pagamento, e para que serve cada variável de ambiente

> Escrito em 2026-12-25 e conferido de novo com o código em 2026-12-26. Descreve o código como ele está nessa data. O Pix
> conferido pelo banco **foi testado com um banco de verdade em ambiente de
> Homologação** (Efí, em 25/12/2026, com dinheiro de mentira): a cobrança foi
> criada no banco, o pagamento foi feito e o pedido ficou "pago" sozinho.
> **Ainda não foi testado em Produção**, com dinheiro de verdade. O aviso
> do banco (webhook) **também foi testado em Homologação**: foi cadastrado
> no Efí e, em 25/12/2026, fechou um pedido em cerca de um segundo depois de
> chegar (pedido de R$ 5,00, com o servidor em modo "só o aviso").
>
> Este arquivo explica o **como funciona**. O passo a passo para ligar uma
> conta está em [`COMO_LIGAR_O_PIX_PELO_BANCO.md`](COMO_LIGAR_O_PIX_PELO_BANCO.md),
> e os detalhes do Pix com comprovante em [`PAGAMENTO_MANUAL.md`](PAGAMENTO_MANUAL.md).

## 1. Em poucas linhas

- **Todo pagamento é Pix direto para quem vende.** O dinheiro sai do banco de
  quem compra e cai na conta de quem vende (a pessoa ou o grupo). A feirinha
  não recebe, não guarda e não repassa dinheiro de venda.
- **Há dois jeitos de saber que o Pix caiu:**
  1. **Com comprovante** (o de todo mundo): quem compra anexa o comprovante e
     quem vende confere no extrato e dá a baixa. "Dar a baixa" é marcar o pedido como pago.
  2. **Conferido pelo banco** (opcional, por conta): o servidor cria a
     cobrança no banco de quem vende e pergunta ao próprio banco se foi paga.
     O pedido fica "pago" sozinho.
- **O segundo jeito só existe para as contas que quem instalou ligou**, por
  variáveis de ambiente. Não há tela para isso. Sem nenhuma variável, o
  sistema funciona inteiro pelo primeiro jeito.
- **O aviso do banco (webhook) é um acelerador do segundo jeito**: o banco
  avisa o servidor quando o Pix cai, e o pedido fecha em segundos em vez de
  em até um minuto.

## 2. A vida de um pedido

### 2.1. O que é igual nos dois jeitos

Os dois jeitos começam e terminam igual. Só muda quem diz que o dinheiro entrou: uma pessoa ou o banco.

1. **A pessoa fecha o pedido.** O servidor reserva o estoque, calcula o total
   (produtos e frete) e a divisão interna (o que é do grupo, o que é de cada
   pessoa que produziu). A divisão é feita sobre o valor cheio: a tarifa do
   banco não entra nessa conta (seção 4.6).
2. **O servidor descobre para quem é o Pix.** Venda com a marca de um grupo:
   a conta é a do **grupo**. Venda em nome próprio: a da **pessoa**.
3. **Nasce a cobrança**, que vale 24 horas, e a tela mostra o QR e o "copia e cola" (o mesmo código do QR, em texto, para colar no aplicativo do banco). O prazo existe para o estoque não ficar preso com quem desistiu.
4. **Quando o pedido vira "pago"**, o estoque reservado vira vendido, os dois
   lados são avisados e o histórico registra quem deu a baixa.

**Quem é avisado quando o pedido fica pago** (no sino e no celular):

- **Quem vende** recebe "Pagamento recebido", com o valor. Na venda em nome
  próprio: "Você recebeu um Pix de R$ 12,50 de um pedido."
- **Na venda de grupo**, o aviso vai também para quem criou o grupo e para
  quem tem os acessos `perfil / gerenciar` e `financeiro / gerenciar`, com o
  nome do grupo: "O grupo Tal recebeu um Pix de R$ 12,50 de um pedido." É o
  lembrete de cada entrada para quem cuida da conta. Cada pessoa recebe um
  aviso só.
- **Quem compra** recebe "Pagamento confirmado". O toque abre Compras feitas
  com o card daquele pedido aberto.
- Quem deu a baixa à mão não recebe aviso do próprio toque.

O que muda é o passo 3 (que cobrança nasce) e quem dá a baixa no passo 4.

### 2.2. Pix com comprovante

Aqui quem confirma é uma pessoa. Quem vende olha o extrato do banco e diz ao site que recebeu.

- **A cobrança** é um QR "estático": um código montado pelo próprio servidor,
  com a chave Pix cadastrada no site e o valor. Nenhum banco é consultado.
- **Quem compra** paga no aplicativo do banco e anexa o comprovante (imagem
  ou PDF) ao pedido. O arquivo fica num armazenamento privado.
- **Quem vende** abre o pedido, confere o comprovante com o extrato e toca em
  "Confirmar pagamento recebido". Se não bater, marca "Não confere" com o
  motivo, e quem comprou pode mandar outro.
- **A baixa é de uma pessoa**, e o histórico guarda o nome dela. Assim dá para saber, depois, quem confirmou cada pagamento.

### 2.3. Pix conferido pelo banco

Aqui quem confirma é o banco. O servidor cria a cobrança na conta de quem vende e pergunta ao banco se ela foi paga. Vale só para o pedido de quem tem a conta ligada (seção 4).

1. **O servidor pede acesso ao banco** com o identificador, o segredo e o
   certificado daquela conta (um arquivo que prova ao banco quem está chamando). O banco devolve uma permissão temporária (o token) e a lista do que ela pode fazer (os escopos: cada escopo é uma permissão, como "criar cobrança"; vêm no campo `scope` da resposta).
2. **O servidor confere a lista em cada token**, inclusive na renovação.
   Exige criar e ler cobranças. Só aceita também cadastrar o aviso do banco
   quando ele está configurado. Se a lista faltar ou vier uma permissão
   indevida, a conta segue no Pix com comprovante.
   - **Restrinja a aplicação no painel do banco.** O servidor só vê as
     permissões do token que recebeu. Quem copiar uma credencial com mais
     poderes poderá usá-la fora da feirinha.
   - **Não protege as vendas seguintes.** Quem invade o servidor pode fazer
     o site mostrar a quem compra o QR de outra conta, ou marcar pedido como
     pago sem ter sido. O dinheiro que já está na conta fica onde está.
   - **A credencial ainda lê.** As cobranças trazem valor e dados de quem
     pagou.
   - **O servidor confia na resposta do banco.** Ele não tenta enviar um Pix
     para ver se é recusado.
3. **O servidor cria a cobrança no banco**, com o valor, um código só daquele
   pedido (o `txid`) e a chave Pix da conta. O banco devolve o "copia e cola".
   Esse QR é "dinâmico": o banco sabe que ele pertence àquela cobrança.
4. **Quem compra paga.** A tela avisa que a conferência é automática e
   mostra o botão "Já paguei".
5. **O servidor pergunta ao banco se a cobrança foi paga:**
   - de minuto em minuto, por conta própria. As cobranças da última hora são
     conferidas a cada rodada; as mais antigas, a cada dez rodadas, porque quem paga costuma pagar logo;
   - na hora, quando a pessoa toca em "Já paguei" (no máximo uma pergunta a cada 10 segundos por pedido, para um toque repetido não virar uma fila de perguntas ao banco);
   - na hora, quando chega o aviso do banco (seção 2.4);
   - a cada 8 segundos, enquanto a janela do pagamento está aberta na tela de
     quem compra, e quando a pessoa volta do aplicativo do banco. É a tela que
     pede ao servidor, e vale o mesmo limite de uma pergunta ao banco a cada
     10 segundos por pedido.

   O servidor **só pergunta sobre cobrança que ainda espera pagamento**.
   Cada cobrança tem uma marca de "encerrada" (a coluna `cobranca_banco_encerrada_em` da tabela `pagamento_pix`), e cobrança encerrada sai da
   lista para sempre. Ela é encerrada quando:
   - o banco responde que foi paga: o pedido vira "pago" e a cobrança é
     encerrada na mesma hora;
   - venceu há mais de uma hora sem pagamento, ou o banco responde que ela não está mais ativa (situação diferente de `ATIVA`) ou que não a conhece;
   - o pedido foi cancelado: o servidor faz uma última pergunta, remove a
     cobrança no banco e encerra;
   - quem vende deu a baixa à mão antes do banco: o servidor faz uma última
     pergunta. Se o Pix também entrou pela cobrança, guarda o identificador dele (o `endToEndId`, o código único daquele Pix); se não entrou, remove a cobrança no banco. Depois encerra.

   Cada rodada confere no máximo 200 cobranças, as mais novas primeiro.
6. **O pedido só vira "pago" se o banco responder que:** a cobrança está concluída (situação `CONCLUIDA`), existe um Pix recebido nela, a soma recebida cobre o valor do pedido e o valor original da cobrança, quando o banco o informa, é o do pedido. A conta é feita em centavos.
7. **A baixa é do sistema**, e não se desfaz pelo botão "desfazer baixa". O botão existe para corrigir engano de pessoa; aqui a prova veio do banco.

**Se a pessoa pagar pela chave, e não pelo QR.** Pagar pelo QR e
pagar pelo "copia e cola" da tela é a mesma coisa: os dois levam o número da
cobrança, e o pedido fecha sozinho.

O caso diferente é a pessoa abrir o
aplicativo do banco dela, escolher "pagar com chave" e digitar a chave Pix de
quem vende (e-mail, telefone, CNPJ ou chave aleatória), como numa
transferência comum. Esse Pix chega na conta sem o número da cobrança, e o
banco não o liga ao pedido. Isso é a regra geral do Pix; não foi testado com o Efí.

Desde 26/12/2026 a janela do pagamento deste jeito não mostra mais "Anexar comprovante" nem "WhatsApp" enquanto a cobrança está aberta no banco: a pessoa fala com quem vende, que confere o extrato do banco e dá a baixa à mão. Só os botões saíram: o servidor continua aceitando comprovante nesses pedidos. Se a cobrança for encerrada sem pagamento, os dois botões voltam a aparecer.

### 2.4. O aviso do banco (webhook)

Webhook é um aviso que um sistema manda a outro quando algo acontece. Aqui, o banco avisa o servidor que caiu um Pix.

Opcional, por conta. Sem ele, o passo 5 acima depende da pergunta de minuto
em minuto ou do "Já paguei".

1. **Na partida da API**, o servidor cadastra no banco um endereço: "quando
   cair Pix nesta chave, avise aqui". O endereço leva um segredo, para estranhos não ficarem chamando esse endereço. O banco
   testa o endereço na hora, mandando um aviso de teste. Se ele recusar
   porque o endereço ainda não respondia, o servidor tenta de novo em 30
   segundos, 90 segundos e 4 minutos.
2. **Quando o Pix cai**, o banco manda uma mensagem para esse endereço com o
   código da cobrança. Há banco que acrescenta `/pix` ao fim do endereço; o
   servidor aceita das duas formas.
3. **O servidor não acredita na mensagem.** Dela só aproveita o código da
   cobrança. Se for uma cobrança dele, aberta e daquela mesma conta, faz ao
   banco a pergunta do passo 5. Quem dá a baixa continua sendo a resposta do banco. Há dois freios: o servidor olha no máximo 20 códigos por aviso e faz no máximo uma pergunta ao banco a cada 3 segundos por pedido (o aviso que chega antes disso fica agendado, não se perde).
4. **A tela de quem comprou** recebe o aviso "Pagamento confirmado" e
   confere na hora.

A pergunta de minuto em minuto continua ligada: aviso que se perde não trava
pedido.

**O certificado do banco.** O padrão do Pix pede que o servidor avisado confira o certificado do banco, para ter certeza de que o aviso veio dele. Essa conferência dos dois lados se chama mTLS. Isso não é feito pelo código da feirinha: é do
programa que atende a porta 443 (Caddy, nginx).

Com o Efí, dá para pedir ao
banco que dispense essa conferência, pela variável `CABECALHOS` (seção 4.3). Foi assim que o cadastro funcionou em Homologação, por um endereço de túnel (um endereço público temporário que leva até o seu computador).

## 3. Quando algo sai do caminho

Cada linha abaixo é uma situação fora do normal e o que o sistema faz nela. A ideia geral: a venda não para por causa do banco.

| Situação | O que o sistema faz |
|---|---|
| O banco não responde na hora de criar a cobrança | Aquele pedido sai com o Pix comum, na chave cadastrada no site. A venda não para. |
| O banco recusa a credencial ou o token não passa na conferência | A conta não liga, o log diz o motivo, e o dono segue no Pix com comprovante. As outras contas não são afetadas. |
| O banco recusa o endereço do aviso (webhook) | A conta continua ligada e o pedido fecha em até um minuto, pela pergunta periódica. O log traz a mensagem do banco, e o servidor tenta de novo em 30 segundos, 90 segundos e 4 minutos. |
| O pedido é cancelado com a cobrança ainda aberta | O servidor remove a cobrança no banco, para ninguém pagar um pedido que não existe. |
| Um Pix entra depois de o pedido ser cancelado | O pedido **não** volta. Quem vende e quem comprou recebem um aviso para combinar a devolução ou um pedido novo. |
| O Pix recebido é menor que o valor do pedido | Não dá baixa. O pedido segue aguardando. Se o banco der a cobrança por concluída com valor menor, o servidor a encerra e para de perguntar por ela; quem vende resolve à mão. |
| Ninguém paga e ninguém anexa comprovante | O pedido é cancelado sozinho depois de vencida a cobrança (24 horas) mais a folga de `MARKETPLACE_PEDIDO_NAO_PAGO_HORAS`, e o estoque volta. |
| Quem vende recusa o comprovante | Quem comprou tem `MARKETPLACE_COMPROVANTE_RECUSADO_HORAS` para mandar outro; a recusa de número `MARKETPLACE_MAX_RECUSAS_COMPROVANTE` cancela o pedido. |
| Quem vende deu a baixa à mão num pedido que tinha cobrança no banco | A baixa vale. Na rodada seguinte o servidor remove a cobrança no banco, ou registra o Pix se ele também entrou por lá. |
| Devolução ou reembolso | É uma transferência feita por quem vende, no banco dele, com o comprovante anexado ao pedido. A credencial do servidor não devolve dinheiro, de propósito. |

## 4. As variáveis de ambiente

Variável de ambiente é uma linha de configuração, no formato `NOME=valor`, que a API lê quando liga.

Ficam no arquivo de ambiente da API: `API/.env.docker` no seu computador,
`.env` num servidor. O modelo comentado é o `API/exemplo.env.docker`
(seção 12). Depois de mudar qualquer uma, a API precisa ser recriada para
reler o arquivo.

**Nenhuma é obrigatória.** Sem elas, todo mundo paga pelo Pix com
comprovante.

### 4.1. Como as contas são escritas

Cada conta bancária ligada é um **bloco** de linhas com o mesmo número:
`PIX_BANCO_1_...`, `PIX_BANCO_2_...`. Nas tabelas abaixo, `<n>` é esse número.

- Um bloco tem **um dono**: um grupo ou uma pessoa.
- Um bloco com erro não liga e não derruba os outros.
- Os números não precisam ser seguidos.
- O bloco sem número (`PIX_BANCO_GRUPO_ID`, `PIX_BANCO_CHAVE`...) também
  vale, como mais uma conta.

### 4.2. De quem é a conta

Estas linhas dizem quem recebe pela conta e em qual chave Pix o dinheiro cai.

| Variável | Como o sistema usa |
|---|---|
| `PIX_BANCO_<n>_GRUPO_ID` | Diz de qual grupo é a conta. É o id do grupo (o código que o identifica no banco de dados). É a linha que **liga o bloco**. Todo pedido com a marca desse grupo nasce nesta conta. |
| `PIX_BANCO_<n>_USUARIO_ID` | Diz de qual pessoa é a conta, quando ela não é de um grupo. É o id da pessoa. Vale só para o que ela vende **em nome próprio**; o que ela vende por um grupo usa a conta do grupo. |
| `PIX_BANCO_<n>_CHAVE` | Diz em qual chave Pix o dinheiro cai. É a chave Pix da conta **neste banco**. Vai dentro de cada cobrança, para o banco saber em qual chave o dinheiro cai; é também a chave em que o aviso do banco é cadastrado, e a que aparece para quem compra. Na partida, o log avisa se ela é diferente da chave cadastrada no site (que é para onde o pedido vai quando o banco falha). Não é segredo. |

Dois blocos para o mesmo dono: vale o de número menor e o outro é recusado.

### 4.3. Como falar com o banco

Estas linhas dizem onde fica o banco e como o servidor prova a ele quem é.

| Variável | Como o sistema usa |
|---|---|
| `PIX_BANCO_<n>_URL_API` | Diz onde o servidor conversa com o banco. É o endereço da API Pix do banco (API é a porta por onde um programa fala com outro), até a versão (`.../v2`). É para onde vão os pedidos de criar, consultar e remover cobrança e de cadastrar o aviso. Tem de começar com `https://`. Desde 26/12/2026 o endereço tem de ser de um banco da lista fixa do código (`API/src/services/marketplace/pixBanco/bancosAceitos.ts`; hoje, o Efí): editar só o arquivo de ambiente não aponta a conta para outro lugar. O "copia e cola" que o banco devolve também é conferido antes de ser gravado: tem de ser um código de cobrança apontando para um domínio do mesmo banco. |
| `PIX_BANCO_<n>_URL_TOKEN` | O endereço onde o servidor pede o acesso (a permissão temporária, o token). Tem de começar com `https://`. |
| `PIX_BANCO_<n>_CLIENT_ID` | Funciona como o "nome de usuário" do servidor no banco. É o identificador da aplicação criada no banco. Vai no pedido de acesso. |
| `PIX_BANCO_<n>_CLIENT_SECRET_ARQUIVO` | Funciona como a "senha" do servidor no banco, guardada num arquivo à parte. É o caminho do arquivo que guarda o segredo da aplicação. O servidor lê o arquivo na partida e usa o conteúdo no pedido de acesso. Existe também `..._CLIENT_SECRET`, com o segredo direto na linha; não é recomendado, porque aparece para quem lista as variáveis do container. |
| `PIX_BANCO_<n>_CERTIFICADO_ARQUIVO` | É o arquivo que prova ao banco que a chamada vem mesmo desta conta. A linha traz o caminho do certificado da conta (`.p12` ou `.pem`). O servidor o apresenta em **toda** conversa com o banco. O código não obriga esta linha; quem exige é o banco: o que pede certificado do cliente (mTLS, caso do Efí) recusa a conexão sem ele. |
| `PIX_BANCO_<n>_CERTIFICADO_SENHA` | A senha do arquivo `.p12`, quando o banco entrega um arquivo com senha. Vazia na maioria dos casos. |
| `PIX_BANCO_<n>_TOKEN_FORMATO` | Como o pedido de acesso é escrito: `form` (formulário, o padrão) ou `json`. Cada banco pede de um jeito. |
| `PIX_BANCO_<n>_TOKEN_CREDENCIAL` | Onde o identificador e o segredo vão no pedido de acesso: `basic` (no cabeçalho, o padrão) ou `corpo`. |
| `PIX_BANCO_<n>_CABECALHOS` | Serve para mandar, em cada chamada, informações extras que algum banco exija (os cabeçalhos), escritas em JSON. Vão em **todas** as chamadas àquele banco. No Efí, para cadastrar o aviso sem a conferência do certificado dele: `'{"x-skip-mtls-checking":"true"}'` (com as aspas simples em volta). |

### 4.4. As permissões da credencial

É aqui que mora a segurança do dinheiro. Escopo é o nome de cada permissão que o banco dá à credencial.

| Variável | Como o sistema usa |
|---|---|
| `PIX_BANCO_<n>_ESCOPOS` | As permissões que o servidor **pede** ao banco. O padrão é `cob.write cob.read` (criar e ler cobrança), mais `webhook.write` quando o aviso está ligado. `nenhum` = não pedir nada: o banco decide pelo que foi marcado na aplicação. |

A resposta do banco precisa trazer `scope` com `cob.write` e `cob.read`.
Só se aceita também `webhook.write` quando há um segredo de aviso configurado.

Nenhuma variável amplia essa lista. Mesmo com `ESCOPOS=nenhum`, a conferência
da resposta é obrigatória.

### 4.5. O aviso do banco

Estas duas linhas ligam o aviso do banco (seção 2.4). Uma guarda o segredo do endereço; a outra diz o endereço público da API.

| Variável | Como o sistema usa |
|---|---|
| `PIX_BANCO_<n>_WEBHOOK_SEGREDO` | Liga o aviso nesta conta. É um texto longo e aleatório (32 a 128 caracteres: letras, números, `-` ou `_`) que entra no endereço que o banco chama: `.../pix-banco/aviso/<segredo>`. Um pedido sem o segredo certo recebe "rota não encontrada" (erro 404), e o mesmo endereço IP só pode errar 20 vezes por minuto. Cada conta tem o seu; dois blocos com o mesmo segredo, o segundo é recusado. O servidor tira o segredo do endereço antes de escrever qualquer log. Existe `..._WEBHOOK_SEGREDO_ARQUIVO`. |
| `PIX_BANCO_WEBHOOK_URL_BASE` | Diz ao banco onde entregar o aviso. Uma só para a instalação, sem número. É o endereço público `https` da **API**. O servidor junta a ele o caminho e o segredo para montar o endereço que cadastra no banco. Sem ela (ou sem `https`), o cadastro não é feito e a conta segue conferindo de minuto em minuto. No seu computador não se preenche à mão: `scripts/subir.sh` (com túneis) e `scripts/subir.sh --webhook` (um túnel só, o da API; as telas ficam em localhost) escrevem nesta linha o endereço do túnel da API; sem túnel, o script a desliga. |

### 4.6. A tarifa do banco

Esta linha só serve para Finanças mostrar, por estimativa, quanto o banco cobrou.

| Variável | Como o sistema usa |
|---|---|
| `PIX_BANCO_<n>_TARIFA_PERCENTUAL` | O percentual que o banco cobra por Pix recebido pela API (ex.: `1,19`; aceita de 0 a 20). Quando o banco confirma um pedido, o servidor grava a tarifa **estimada** dele (valor do pedido × percentual, arredondado em centavos), e Finanças mostra num cartão separado. É só informação: não muda o que quem compra paga nem a parte de ninguém numa venda de grupo. Mudar o percentual vale para os próximos pedidos. Sem a linha, não há cartão. |

**Quem paga a tarifa numa venda de grupo.** O grupo. A divisão do pedido
(a parte do grupo e a de cada pessoa que produziu) é calculada sobre o valor
cheio, e nenhuma conta de repasse usa a tarifa. Na prática: o Pix cai na
conta do grupo já com o desconto do banco, e o grupo repassa a cada pessoa a
parte inteira dela.

Por que é assim:

- **A tarifa é uma estimativa.** O servidor não lê do banco quanto foi
  cobrado de fato; descontar de alguém um valor estimado geraria contestação
  por centavos.
- **A escolha do banco é do grupo.** Quem decide receber pela API do banco, e
  ganha a baixa automática com isso, é quem administra o grupo.
- **O repasse continua fácil de conferir.** Quem produziu vê "vendi R$ 100,
  minha parte é R$ 90", sem mais uma linha para explicar.

O que isso custa: a tarifa incide sobre o Pix inteiro, incluindo a parte de
quem produziu e o frete. Numa venda de R$ 100,00 com tarifa de 1,19%
(R$ 1,19):

- com comissão do grupo de 10%, o grupo fica com R$ 10,00, paga a tarifa e
  sobram R$ 8,81;
- com comissão de 0%, o grupo não fica com nada e ainda paga a tarifa: perde
  R$ 1,19 em cada venda conferida pelo banco.

O grupo cobre a tarifa pela comissão dele, sem mexer em nada no sistema. Num
grupo "sem repasse" a questão não aparece: o dinheiro todo é do grupo.

### 4.7. O Banco de Mentira e o modo de teste do aviso (só desenvolvimento)

Duas linhas para testar no seu computador, sem dinheiro de verdade. Nenhuma pode ir para o servidor.

| Variável | Como o sistema usa |
|---|---|
| `PIX_BANCO_SIMULADOR` | Serve para testar o pagamento sem banco e sem dinheiro. `true` troca o banco de **todas** as contas por um banco de mentira que roda dentro da própria API. O QR do pedido vira o endereço de uma página com o botão "Pagar (de mentira)". Só funciona com a API em modo de desenvolvimento ou teste; em produção (a variável `NODE_ENV`, que diz em que ambiente a API roda, igual a `production` ou `staging`) a API não sobe com esta linha. Com ela ligada, bastam o dono e a chave de cada bloco. O código também lê `PIX_BANCO_<n>_SIMULADOR=true`, que simula só a conta daquele bloco, com as mesmas travas; essa forma não está no modelo `API/exemplo.env.docker`. |
| `PIX_BANCO_SO_WEBHOOK` | Modo de teste do aviso do banco. Com `true`, o servidor para de perguntar ao banco por conta própria (de minuto em minuto, no "Já paguei" e na conferência automática da tela): **só o aviso do banco fecha pedido**. Serve para ver o aviso funcionar de verdade, porque sem isto a pergunta periódica fecha o pedido antes e não dá para saber quem fechou. Só vale em desenvolvimento e teste; em produção a API não sobe com esta linha, porque um aviso perdido deixaria o pedido preso. |

### 4.8. Prazos e freios do pedido

Valem para os dois jeitos de pagar. Todas têm um padrão; só mude sabendo o
porquê.

| Variável | Padrão | Como o sistema usa |
|---|---|---|
| `MARKETPLACE_PEDIDO_NAO_PAGO_HORAS` | `1` | Horas de folga depois que a cobrança vence (24 horas) antes de o pedido sem pagamento e sem comprovante ser cancelado sozinho. Zero ou menos desliga. |
| `MARKETPLACE_COMPROVANTE_RECUSADO_HORAS` | `48` | Depois de um "Não confere", quantas horas quem comprou tem para mandar outro comprovante antes de o pedido ser cancelado. |
| `MARKETPLACE_MAX_RECUSAS_COMPROVANTE` | `3` | Quantas recusas de comprovante cancelam o pedido. Zero ou menos desliga. |
| `MARKETPLACE_MAX_PEDIDOS_PENDENTES` | `10` | Quantos pedidos sem pagamento confirmado uma mesma conta pode manter abertos. Segura quem reserva estoque sem pagar. Zero ou menos desliga. |
| `MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS` | `3` | Dias que um pedido de devolução espera a resposta de quem vende antes de ser aceito sozinho. |
| `MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS` | `7` | Dias que quem comprou tem para contestar um reembolso antes de ele ser dado por encerrado. |

### 4.9. Outras variáveis que tocam no pagamento

Linhas de outras partes do sistema que mudam algo no pagamento.

| Variável | Como o sistema usa |
|---|---|
| `MARKETPLACE_EXIGIR_PIX_VENDEDOR` | Por padrão, ninguém anuncia sem chave Pix cadastrada (sem ela não haveria para onde pagar). `false` dispensa isso, só para testes no computador. |
| `MARKETPLACE_IMPOSTOS_PCT` | Um percentual de impostos **estimados**, só para aparecer na conta da divisão dentro de um grupo. Nada é retido nem cobrado. Padrão `0`. |
| `SPACES_PRIVATE_BUCKET` | O armazenamento privado onde ficam os comprovantes de Pix e a imagem de cada QR gerado (guardada para auditoria). Sem ela, esses arquivos iriam para o armazenamento público; a API avisa ao subir. |
| `GRUPO_PLATAFORMA_ID` | O grupo que representa a própria feirinha. É a chave Pix desse grupo que recebe a **mensalidade** de quem vende, paga por Pix com comprovante e conferida à mão. Não tem relação com o Pix conferido pelo banco. |
| `CONFERENCIA_FINANCAS` | `false` desliga a conferência que roda toda madrugada e compara vendas, repasses e as telas de Finanças, avisando a moderação quando um número não fecha. Só lê; não corrige nada. |
| `DOIS_FATORES_EXIGIR` | Trocar uma chave Pix já cadastrada no site pede senha e um código da verificação em duas etapas. Isso existe para quem pegar uma sessão aberta não desviar os pagamentos. `false` dispensa isso, só em desenvolvimento e teste; em produção a API não sobe com `false`. A primeira chave, cadastrada num campo vazio, não pede nada disso. |

## 5. Um bloco completo, comentado

Um exemplo com todas as linhas de uma conta, para copiar e adaptar. Os valores são de mentira.

```env
# Conta 1: o grupo Tal, no banco Tal, ligada em DD/MM/AAAA
PIX_BANCO_1_GRUPO_ID=00000000-0000-4000-8000-000000000000   # de quem é
PIX_BANCO_1_CHAVE=chave-pix-da-conta                        # onde o dinheiro cai
PIX_BANCO_1_URL_API=https://api.do.banco.example/v2          # onde criar e consultar cobrança
PIX_BANCO_1_URL_TOKEN=https://api.do.banco.example/oauth/token  # onde pedir o acesso
PIX_BANCO_1_CLIENT_ID=identificador-da-aplicacao
PIX_BANCO_1_CLIENT_SECRET_ARQUIVO=/run/secrets/pix-banco/conta1-segredo.txt
PIX_BANCO_1_CERTIFICADO_ARQUIVO=/run/secrets/pix-banco/conta1.p12
PIX_BANCO_1_TARIFA_PERCENTUAL=1,19                           # opcional: cartão em Finanças
PIX_BANCO_1_WEBHOOK_SEGREDO=texto-aleatorio-de-64-letras     # opcional: liga o aviso
PIX_BANCO_1_CABECALHOS='{"x-skip-mtls-checking":"true"}'      # Efí: aviso sem conferir o certificado dele
PIX_BANCO_WEBHOOK_URL_BASE=https://api.suafeira.example      # uma vez só: onde o banco avisa
```

No seu computador, a última linha é escrita pelo `scripts/subir.sh`, com o
endereço do túnel da API.

Na partida, o log da API diz o que aconteceu com cada bloco. As linhas
começam com 🏦:

```
🏦 Pix pelo banco [PIX_BANCO_1] LIGADO para o grupo "Nome do Grupo".
🏦 Pix pelo banco [PIX_BANCO_1]: aviso do banco (webhook) cadastrado — o pedido fecha assim que o Pix cair.
```

Para ler essas linhas no seu computador:

```sh
docker logs --since 3m api 2>&1 | grep '🏦'
```

Cada aviso que o banco manda aparece como `POST /pix-banco/aviso 200`, sem o
segredo.

## 6. O que fica guardado, e o que não fica

A regra: o banco de dados (onde o site guarda as informações; não é o banco do dinheiro) registra o que aconteceu com cada pedido. Ele nunca guarda o que dá acesso à conta.

- **No banco de dados:** por pedido, o código da cobrança, o "copia e cola",
  o valor, a situação, o identificador do Pix recebido, a tarifa estimada e a
  marca de que a cobrança nasceu num banco. Do que o banco responde, o
  servidor **descarta** nome e documento de quem pagou.
- **Nunca no banco de dados:** identificador, segredo, certificado e segredo
  do aviso. Eles existem só no arquivo de ambiente e na pasta de segredos do
  servidor. Não há tabela, coluna, tela nem rota para credencial de banco.
- **Nunca no log:** segredo, certificado, permissão temporária e o segredo
  do endereço de aviso.

## 7. Onde está no código

Para quando você quiser abrir o código e conferir este guia. Cada linha diz o arquivo e o que ele faz.

- `API/src/services/marketplace/pixManualService.ts`: o QR estático do Pix
  com comprovante.
- `API/src/services/marketplace/compraRateio.ts`: a divisão do pedido e a
  escolha entre criar a cobrança no banco ou o QR estático.
- `API/src/services/marketplace/compraPagamento.ts`: a baixa, a conferência
  no banco, a rodada de minuto em minuto, o "Já paguei" e o aviso.
- `API/src/services/marketplace/compraCancelamento.ts`: prazos, recusas e
  revogação da venda.
- `API/src/services/marketplace/pixBanco/`: leitura dos blocos
  (`configPixBanco.ts`), conversa com o banco e validação de cada token
  (`clienteApiPix.ts`), estado das contas (`pixBancoService.ts`), relógio e log de partida
  (`pixBancoVarreduraService.ts`), aviso do banco (`pixBancoAvisoService.ts`)
  e o Banco de Mentira (`bancoSimulador.ts`).
- `API/src/controllers/pixSimulador.controllers.ts`: a rota que recebe o
  aviso do banco (`receberAvisoPixBanco`) e a página do Banco de Mentira.
- `API/src/utils/configGuard.ts`: a trava que impede a API de subir em
  produção com as linhas de teste.
- `frontend/src/views/mercado/ModalPagamentoPix.vue` e
  `frontend/src/views/mercado/useMercadoCarrinho.ts`: a janela do pagamento, o
  "Já paguei" e a conferência a cada 8 segundos.
- Testes: `API/tests/services/pixBanco.test.ts`.
