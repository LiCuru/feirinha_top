# O que conferir antes de entrar gente de verdade

Uma lista de conferência para quem vai pôr uma feirinha no ar e deixar
pessoas reais comprarem e venderem nela. Foi escrita para quem está
começando: cada item diz **o que é**, **por que existe** e **como saber
que está pronto**.

> **Esta lista ainda não foi percorrida de ponta a ponta.** Ela é o
> plano que a autora do sistema vai seguir no próprio deploy, escrito
> em dezembro de 2026, antes de ele acontecer. O que a prática mostrar
> que falta ou sobra será corrigido aqui.

O passo a passo de montar o servidor está em
[`DEPLOY_VPS.md`](./DEPLOY_VPS.md). Este arquivo é o que vem em volta
dele: o que testar, o que proteger e o que deixar escrito.

**Por que tanto cuidado com um site pequeno:** o sistema guarda
documento de identidade, endereço e chave Pix. Um documento que vaza
não tem conserto. Com duas pessoas ou com duas mil, a responsabilidade
de quem opera é a mesma.

---

## 1. A ideia: entrar em passos

Não ponha tudo no ar de uma vez. A ordem sugerida:

1. **Servidor no ar, vazio.** Só você usa, com contas inventadas.
   Serve para ensaiar o deploy e para o teste de segurança.
2. **Uma pessoa que vende sozinha.** Só vende quem você convidou.
3. **Um grupo.** Só depois que a primeira pessoa tiver feito uma venda
   inteira, do anúncio ao dinheiro recebido.
4. **Abertura ao público.**

**Quem decide cada passo é a lista, não o calendário.** Marque uma
data como "primeiro dia possível" e confira a lista antes dela. Se a
lista não fechou, a data espera. Três coisas nunca saem da lista para
caber numa data: a segurança (item A6), o backup restaurado (A7) e os
Termos publicados (A9).

---

## 2. As palavras desta lista

- **Deploy:** pôr o sistema para rodar num servidor na internet, em vez
  de no seu computador.
- **Servidor (VPS):** um computador alugado, ligado o tempo todo.
- **Produção:** o sistema de verdade, com gente de verdade.
- **Jornada:** um caminho inteiro que uma pessoa faz no sistema, como
  "virar vendedora". As jornadas estão em
  [`JORNADAS_A_PERCORRER.md`](./JORNADAS_A_PERCORRER.md). Percorrer uma
  jornada é fazer esse caminho no celular, do começo ao fim, anotando o
  que confunde ou quebra.
- **Congelamento:** período em que não entra funcionalidade nova, só
  conserto.
- **Scan:** um programa que procura falhas conhecidas sozinho.
- **Teste ativo:** você mesma tentando furar o sistema, como uma
  atacante faria.
- **Backup:** cópia dos dados guardada em outro lugar.
- **LGPD:** a lei brasileira de proteção de dados pessoais.

---

## 3. O que ligar e o que deixar desligado

Regra: só fica ligado o que as primeiras pessoas vão usar e o que você
já percorreu. Cada coisa ligada é uma coisa a mais para testar, para
proteger e para explicar.

- **Teste fechado ligado:** `MODO_TESTE_FECHADO=true`. Com ele, só pede
  para vender quem está na lista de convites da moderação.
- **Federação desligada:** sem a linha `FEDERACAO=true`.
- **Compra pelo grupo desligada:** sem a linha `COMPRA_POR_GRUPO=true`.
- **Pix conferido pelo banco:** desligado (sem nenhum bloco
  `PIX_BANCO_`) até você ter ligado uma conta sua e pago pedidos de
  verdade. Ele nunca foi ligado a um banco de verdade: a primeira
  ligação confere e corrige o guia
  ([`COMO_LIGAR_O_PIX_PELO_BANCO.md`](./COMO_LIGAR_O_PIX_PELO_BANCO.md)).
  Se for usar desde a primeira pessoa, trate como um item da lista A:
  teste com a sua conta, confira que a credencial só cria e consulta
  cobranças, e faça o combinado por escrito com quem vende.
- **Motoboy desligado:** sem a linha `MOTOBOY=true`. As rotas do
  motoboy não existem no servidor (respondem "não encontrado") e o app
  esconde o botão "Chamar motoboy" e as páginas da corrida e do
  cadastro de entregador.
- **Risco ZARC e clima desligados:** sem a linha `ZARC_E_CLIMA=true`.
  A aba "Risco ZARC" some. A lista de cidades do Mercado continua
  funcionando.
- **Mensalidade sem preço configurado,** se você não vai cobrar no
  teste.

Num servidor essas chaves já vêm desligadas: desligar é não escrever a
linha. No seu computador, o `compose.yaml` de desenvolvimento liga o
motoboy e o ZARC, para quem está conhecendo o sistema ver tudo.

**Por que desligar no servidor e não só esconder na tela:** uma rota
que não existe não tem como ser atacada. Menos rotas no ar é menos
coisa para testar e para proteger.

Ligue cada um desses mais tarde, um por vez, depois de percorrer a
jornada dele.

---

## Lista A — antes da primeira pessoa que vende

### A1. Escopo congelado

**O que é:** a partir de um dia marcado, código novo é só conserto do
que as jornadas revelarem. Ideia nova vai para uma lista e espera.

**Por que:** sistema que muda toda semana nunca termina de ser
testado, e cada mudança pode abrir uma falha no que já estava
conferido.

**Pronto quando:** de uma semana para a outra, nenhuma funcionalidade
nova entrou.

### A2. As jornadas de quem compra e de quem vende sozinha

Percorra no celular, do começo ao fim, o que essas pessoas vão usar:

- **Entrar e comprar:** A1, A2, B1, B2.
- **Convidar para o teste fechado:** F8. É a porta do teste.
- **Virar vendedora e ser aprovada:** C1, com a F1 do lado da
  moderação.
- **Perfil e produto:** A3, C2, A4. O link da lojinha precisa abrir
  certo para quem não tem conta.
- **Vender:** C3, C4, C5, C6.
- **Devolução e reembolso:** B3. Quem compra pela internet pode se
  arrepender em 7 dias, e isso pode acontecer na primeira semana.
- **Avisos:** F7. Sino, push e e-mail, com o app fechado.
- **Termos e Política:** F5.
- **Revogar a venda e bloquear uma conta:** F9. É o freio de emergência; puxe uma vez
  antes de precisar.
- **Apagar a conta:** A5. Pedir para apagar os próprios dados é um
  direito garantido pela LGPD desde o primeiro dia.
- **Produção e finanças pessoais, se forem ficar à mostra:** E1 e E2.
  As abas de produção e de finanças não têm chave para desligar. Ou
  você percorre as duas jornadas, ou avisa que elas ainda não foram
  conferidas.

**Pronto quando:** cada uma está marcada como percorrida, com a data.

### A3. O despacho de verdade

Se alguém vai despachar por transportadora, o Melhor Envio precisa
sair do ambiente de teste (o "sandbox", onde nada é cobrado e nenhuma
etiqueta vale).

- Cadastre o aplicativo de produção no painel do Melhor Envio **com
  antecedência**: a aprovação depende deles.
- Passo a passo em
  [`COMO_LIGAR_O_MELHOR_ENVIO.md`](./COMO_LIGAR_O_MELHOR_ENVIO.md).

**Pronto quando:** uma etiqueta de verdade foi gerada e cancelada.

### A4. O servidor no ar, vazio

Monte o servidor pelo [`DEPLOY_VPS.md`](./DEPLOY_VPS.md) **semanas
antes** de entrar alguém. Montar um servidor pela primeira vez sempre
revela surpresas, e o teste de segurança precisa ser feito nele, não
no seu computador.

O que conferir, e por quê:

- **Modo produção.** A linha `NODE_ENV=production` é a mais importante
  do arquivo de configuração: quase todas as travas de segurança
  dependem dela.
- **Nada de facilidades de desenvolvimento.** A lista do que nunca pode
  estar ligado está na seção 11 do guia de deploy. Cada uma dessas
  variáveis abre uma porta que só faz sentido no seu computador.
- **Firewall por fora da máquina.** Firewall é o porteiro que decide
  quais portas do servidor a internet alcança. A armadilha: o Docker
  abre portas por conta própria, passando por cima do firewall de
  dentro (o `ufw`), que continua dizendo que está tudo fechado. Por
  isso o bloqueio é feito no painel do provedor, que fica antes da
  máquina.
- **Provar de fora.** De outra rede, tente falar direto com o IP do
  servidor. Tem de dar tempo esgotado. O comando está na seção 2 do
  guia de deploy.
- **Só duas portas abertas:** a 80 e a 443, e só no Caddy. O banco de
  dados, a API e o app não publicam porta nenhuma.
- **Entrada no servidor só por chave.** O acesso de administração (SSH)
  sem senha digitada e sem login direto do usuário root. Senha se
  adivinha por tentativa; chave, não.
- **Atualizações automáticas** do sistema operacional ligadas.
- **Documentos em lugar privado.** As fotos de anúncio ficam num espaço
  público, porque precisam aparecer no site. Documentos de identidade e
  comprovantes ficam em outro, o bucket privado, sem endereço público
  ([`COMPROVANTES_PRIVADOS.md`](./COMPROVANTES_PRIVADOS.md)).
- **E-mail com remetente verificado.** SPF e DKIM são dois registros no
  seu domínio que provam que o e-mail saiu mesmo de você. Sem eles, o
  e-mail de confirmação de conta cai no spam.
- **Captcha com as chaves de produção.**
- **Túneis de desenvolvimento fechados** no seu computador.

**Pronto quando:** as conferências da seção 14 do guia de deploy passam
inteiras, o "provar de fora" dá tempo esgotado, e a versão foi marcada
com `scripts/marcar-producao.sh marcar`.

### A5. As suas contas com duas etapas

**O que é:** a verificação em duas etapas pede, além da senha, um
código do seu celular. Ligue em tudo que dá acesso ao sistema: o
provedor do servidor, o domínio, o GitHub, o e-mail que recebe os
avisos, o armazenamento de arquivos, o painel do Melhor Envio e o do
serviço de e-mail.

**Por que:** a maior parte das invasões de sistemas pequenos não quebra
o código. Entra pela conta de quem opera, com uma senha vazada de outro
lugar. Com duas etapas, a senha sozinha não abre nada.

Guarde os códigos de recuperação de cada conta fora do celular.

**Pronto quando:** todas as contas da lista têm as duas etapas ligadas.

### A6. Segurança: procurar as falhas antes dos outros

Seis verificações, nesta ordem, feitas **no servidor já montado**:

1. **Dependências.** O sistema usa centenas de bibliotecas feitas por
   outras pessoas. Quando alguém descobre uma falha numa delas, ela
   entra numa lista pública. O comando `npm audit`, nas pastas `API` e
   `frontend`, compara as suas bibliotecas com essa lista.
2. **Segredos no histórico.** Uma ferramenta (gitleaks ou trufflehog)
   lê todo o histórico do git procurando senha ou chave esquecida.
   Vale para a sua cópia do repositório e para os seus arquivos de
   configuração.
3. **Scan automático.** O OWASP ZAP visita o site como um robô atacante
   e testa falhas conhecidas em cada página. Rode sem login e com
   login, para ele testar também as páginas de dentro. Rode junto os
   verificadores de cabeçalhos (Mozilla Observatory e
   securityheaders.com).
4. **Revisão do código que mudou** desde a última revisão, se você
   alterou o sistema.
5. **Teste ativo entre contas.** O exemplo clássico: entre como a conta
   A, abra um pedido seu e troque o número do pedido no endereço pelo
   de um pedido da conta B. Se abrir, é falha grave. Repita com
   perfil, comprovante, documento, etiqueta e convite. Tente também
   enviar um arquivo que não é imagem onde se espera imagem, e usar uma
   sessão depois de sair. Faça isso só no seu próprio servidor.
6. **Corrigir e conferir de novo.** Anote cada achado num caderno. Os
   graves são corrigidos, e o scan roda outra vez para provar o
   conserto.

Depois do scan, o código fica parado até a primeira pessoa entrar. Se
algo mudar, rode de novo o scan do que mudou.

O raciocínio por trás de cada tipo de falha está em
[`GUIA_RACIOCINIO_SEGURANCA.md`](./GUIA_RACIOCINIO_SEGURANCA.md). Se
encontrar uma falha no próprio sistema, avise pelo
[`SECURITY.md`](rascunhos/SECURITY.md).

**Pronto quando:** nenhum achado grave está aberto e o segundo scan
veio limpo.

### A7. Backup, com a restauração testada

**O que é:** uma cópia diária do banco de dados, cifrada (embaralhada
com uma chave, para que quem pegar o arquivo não consiga ler) e
guardada fora do servidor. Seção 8 do guia de deploy.

**Por que a restauração é o que conta:** um backup que nunca foi
restaurado é só uma esperança. Só se sabe que ele serve no dia em que
se monta o sistema de novo a partir dele.

- `backup.sh` rodando todo dia, e a cópia chegando ao armazenamento
  externo;
- uma segunda cópia, pelo backup do próprio provedor;
- **um ensaio de restauração** (`testar-restauracao.sh`): montar o
  banco a partir da cópia e conferir que as contas e os pedidos estão
  lá;
- a chave que decifra o backup e uma cópia do arquivo de configuração
  guardadas fora do servidor. Sem o `PASSWORD_PEPPER` desse arquivo,
  nenhuma conta consegue mais entrar.

**Pronto quando:** a restauração foi feita uma vez, com a data anotada.

### A8. Vigia: saber antes de quem usa

Seção 9 do guia de deploy.

- **Aviso de queda:** um serviço gratuito visita o endereço `/health` a
  cada poucos minutos e avisa o seu celular se o site ou o banco
  pararem.
- **Aviso de limite:** o `capacidade.sh` olha disco, memória e tamanho
  do banco uma vez por dia e avisa quando passam do limite. Disco cheio
  derruba o banco.
- **Teste cada aviso uma vez,** forçando o limite.
- **Painel de segurança do sistema:** olhe uma vez por dia nas
  primeiras semanas.
  [`GUIA_ALERTAS_SEGURANCA.md`](./GUIA_ALERTAS_SEGURANCA.md) diz o que
  é normal.

**Por que:** sem vigia, quem avisa que o site caiu é a cliente, e
ninguém avisa que o disco está enchendo.

**Pronto quando:** um aviso de teste de cada tipo chegou no celular.

### A9. Governança e LGPD: os papéis em ordem

Governança é saber quem responde pelo quê, e ter isso escrito.

- **Termos de Uso e Política de Privacidade publicados,** com o nome de
  quem responde, o contato e a cidade preenchidos
  ([`TERMOS_E_PRIVACIDADE.md`](./TERMOS_E_PRIVACIDADE.md)). Os textos
  que vêm no repositório são um modelo: quem responde pela sua
  feirinha é você.
- **Um canal de contato** para quem quiser saber, corrigir ou apagar os
  próprios dados. Pode ser um e-mail, escrito na Política.
- **Uma lista do que o sistema guarda:** que dado, para quê, por quanto
  tempo e quem vê. Uma página basta.
- **O plano de incidente** (mais abaixo), lido e adaptado.
- **Um aviso de "fase de teste"** dito às primeiras pessoas: o sistema
  é novo, pode ter falha, e o contato direto é você.
- **Bom ter:** uma conversa com advogada ou advogado e com contadora ou
  contador antes de abrir ao público.

**Pronto quando:** os quatro primeiros itens existem.

### A10. Ensaio geral em produção

Uma venda inteira, no servidor de verdade, pelo celular, fora do wi-fi
de casa, com contas suas fazendo os papéis:

1. convite, conta nova, virar vendedora, documento aprovado;
2. produto cadastrado com foto;
3. outra conta compra, paga e envia o comprovante;
4. a vendedora recebe o aviso, confere, gera a etiqueta (e cancela),
   registra a entrega;
5. uma devolução;
6. apagar uma das contas de ensaio.

**Pronto quando:** a volta inteira passou sem travar. O que travar a
venda se corrige antes do primeiro convite.

---

## Lista B — antes do primeiro grupo

Um grupo mexe com o dinheiro de várias famílias. Ele só entra com a
lista A fechada, com a primeira pessoa já tendo vendido e recebido, e
com o que segue. O grupo não entra pela metade.

### B1. As jornadas do grupo

- **Convidar o grupo para o teste:** F8 (o convite de grupo é pelo
  endereço do grupo).
- **Criar o grupo e o perfil dele:** D1.
- **Membros e permissões:** D2 e D3. Confira que uma pessoa **sem** a
  permissão não consegue fazer a ação. As permissões estão explicadas
  em [`PERMISSOES_DE_GRUPO.md`](./PERMISSOES_DE_GRUPO.md).
- **Identidade de quem age pelo grupo:** D4, com a F2 do lado da
  moderação.
- **O grupo vira vendedor:** D5.
- **Anunciar pelo grupo e aprovar o anúncio:** D6.
- **Vendas e entregas do grupo:** D7 e D11.
- **Repasse:** D8, D9 e D10. É aqui que o grupo paga a cada pessoa o
  que é dela.
- **Revogar a venda de um grupo:** F10.
- **Uma devolução numa venda de grupo,** para ver o repasse diminuir.

### B2. Duas pessoas para mexer com dinheiro

Numa venda de grupo com Pix e comprovante, alguém do grupo confirma
que o dinheiro chegou. Confira que quem **comprou** não consegue
confirmar o próprio pagamento, mesmo sendo do grupo, e que só confirma
quem tem a permissão de ver a conta do grupo.

**Pronto quando:** o teste "membro compra do próprio grupo e tenta
confirmar" é recusado.

### B3. Como o grupo vai entregar

Retirada, delivery próprio, motoboy ou despacho. Percorra a jornada de
cada forma que o grupo for usar antes de ligar.

### B4. Segurança do que é do grupo

Repita o teste ativo do item A6 com três papéis: uma pessoa de fora do
grupo, um membro sem permissão e um membro com permissão. Cada um
tenta ver as vendas, os repasses e os documentos que não são dele.

### B5. Ensaio geral de grupo

Em produção, do convite até o repasse recebido.

---

## Plano de incidente, em uma página

Incidente é qualquer sinal de que alguém viu, alterou ou levou dado
que não devia, ou de que o sistema foi invadido.

**Sinais:** alerta no painel de segurança; alguém dizendo que viu dado
de outra pessoa; conta que mudou sozinha; aviso do provedor; arquivo
estranho no servidor.

**O que fazer, nesta ordem:**

1. **Parar o sangramento.** Na dúvida, tire o site do ar
   (`docker compose stop`, no servidor). Um site pequeno fora do ar por
   um dia não prejudica ninguém; um vazamento continuando, sim.
2. **Não apagar nada.** Os registros (logs) são a prova do que
   aconteceu. Copie para fora antes de mexer.
3. **Trocar todas as chaves e senhas** do arquivo de configuração e
   dos painéis, e derrubar todas as sessões.
4. **Anotar:** dia e hora em que você soube, o que viu e o que fez.
5. **Descobrir o alcance:** que dados, de quantas pessoas.
6. **Avisar as pessoas atingidas,** em palavras simples: o que
   aconteceu, que dados, o que você fez e o que elas devem fazer.
7. **Avisar a ANPD** (a autoridade de proteção de dados), se o
   incidente puder causar risco ou dano relevante. Documento de
   identidade e dado financeiro contam. O prazo é curto, em dias úteis
   contados de quando você soube. **Confirme o prazo e o formulário no
   site da ANPD ou com quem te assessora, antes de entrar a primeira
   pessoa**, e escreva aqui.
8. **Só voltar ao ar** depois de corrigir a causa e, se preciso,
   restaurar de um backup anterior ao incidente.

---

## Depois que a primeira pessoa entrar

Com gente de verdade, mudar o sistema passa a ter regra:

- **Toda mudança passa primeiro pelo seu computador,** com os testes
  automáticos rodando.
- **Saber o que está no servidor, sem depender da memória.** Depois de
  cada deploy conferido, rode `scripts/marcar-producao.sh marcar`. Ele
  anota no git qual versão está no ar. Antes da atualização seguinte,
  `scripts/marcar-producao.sh ver` mostra o que mudou desde então e
  quais migrações de banco faltam aplicar.
- **Backup manual antes de cada atualização** do servidor (seção 10 do
  guia de deploy).
- **Atualizar em horário calmo** e rodar as conferências da seção 14.
- **Mudança de banco só por migração,** nunca reconstruindo o banco.
- **Uma vez por semana:** olhar o painel de segurança e os avisos.
- **Uma vez por mês:** `npm audit` e atualizações.
- **A cada três meses:** ensaio de restauração do backup e conferência
  de quem tem permissão de moderação.
- **Antes de abrir ao público:** todas as jornadas percorridas e um
  scan completo, com o código parado daí em diante.
