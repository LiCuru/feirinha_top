# Como raciocinar para encontrar falhas de segurança

Guia de estudo escrito a partir dos 57 achados de
[REVISAO_SEGURANCA_2026-10-06.md](REVISAO_SEGURANCA_2026-10-06.md). O objetivo
aqui é diferente do da revisão: lá está **o que** estava errado; aqui está
**como se chega** a cada achado, para você conseguir repetir o raciocínio
por conta própria em código novo.

- Os códigos (`URG-`, `ALT-`, `MED-`, `BAI-`, `SUS-`) são os mesmos da revisão.
- O que foi feito para corrigir cada um está em
  [CORRECOES_SEGURANCA_2026-10-06.md](CORRECOES_SEGURANCA_2026-10-06.md).

## Sumário

1. [Dá para aprender isso?](#1-dá-para-aprender-isso)
2. [A ideia central: toda falha é uma suposição que ninguém conferiu](#2-a-ideia-central-toda-falha-é-uma-suposição-que-ninguém-conferiu)
3. [Antes de procurar: o mapa](#3-antes-de-procurar-o-mapa)
4. [As oito famílias de falhas](#4-as-oito-famílias-de-falhas)
5. [O roteiro de uma revisão](#5-o-roteiro-de-uma-revisão)
6. [Perguntas de bolso](#6-perguntas-de-bolso)
7. [O que a própria correção ensinou](#7-o-que-a-própria-correção-ensinou)
8. [O que estava certo](#8-o-que-estava-certo)
9. [Teoria para estudar](#9-teoria-para-estudar)
10. [Exercícios no seu sistema](#10-exercícios-no-seu-sistema)
11. [Índice dos achados por família](#11-índice-dos-achados-por-família)

---

## 1. Dá para aprender isso?

Sim. Encontrar falhas parece talento, mas é um conjunto pequeno de perguntas
feitas com disciplina. Três coisas se aprendem, nesta ordem:

1. **Princípios.** São poucos, antigos e estáveis (os mais citados são de
   1975). Eles dizem como um sistema seguro se comporta.
2. **Catálogos.** Listas públicas de falhas conhecidas, com nome e exemplo.
   Servem para você reconhecer um padrão quando o vê e para saber o que
   pesquisar.
3. **Prática.** Ler um sistema de verdade fazendo as perguntas. O seu próprio
   sistema é o melhor material, porque você conhece as regras do negócio.

Dois fatos desta revisão mostram por que o raciocínio importa mais que a
ferramenta:

- **Os 57 achados são repetições de oito ideias.** Quem entende as oito
  reconhece os 57.
- **Nenhum dos achados graves foi "técnico".** Não houve injeção de SQL nem
  XSS. As falhas graves foram regras que o código supunha e não conferia:
  "quem chegou à segunda etapa do login já passou pela senha", "pedido pago
  não é cancelado". Um scanner automático não conhece essas regras; só quem
  entende o negócio as encontra. Essa pessoa é você.

A seção 9 lista o que estudar.

---

## 2. A ideia central: toda falha é uma suposição que ninguém conferiu

Quem escreve código pensa no caminho feliz: a usuária honesta, usando a tela,
na ordem prevista. Quem procura falhas faz o contrário: pega cada coisa que o
código **supõe** e pergunta "e se não for verdade?".

| O código supunha | A realidade | Achado |
|---|---|---|
| Quem chama a 2ª etapa do login passou pela 1ª | A rota é pública; qualquer pessoa a chama direto | ALT-1 |
| Quem se cadastra com um e-mail é dono dele | Qualquer pessoa digita qualquer e-mail | ALT-2 |
| As etapas do pedido acontecem na ordem da tela | A API aceita as chamadas em qualquer ordem | ALT-4 |
| Quem confirma o pagamento é quem vendeu | Num grupo, quem vende também pode comprar | ALT-5 |
| O cabeçalho com o IP veio da Cloudflare | Quem fala direto com o servidor escreve o cabeçalho | ALT-6 |
| A chave do captcha sempre está configurada | Sem a chave, a função aprovava tudo | ALT-7 |
| Só a tela chama a busca de pessoas | Um script chama a busca mil vezes | ALT-3 |
| O ambiente de desenvolvimento não é público | Havia um túnel aberto para a internet | URG-1 |

O método inteiro cabe em três passos:

1. **Achar a suposição.** Ler o código e escrever, com palavras, o que ele
   presume sobre quem chama, sobre os dados e sobre a ordem dos passos.
2. **Negar a suposição.** Imaginar a pessoa que faz exatamente o contrário.
3. **Seguir a consequência.** O que essa pessoa ganha? Dinheiro, uma conta,
   um dado, ou derrubar alguém? Se não ganha nada, não é falha. Se ganha,
   escreva a história do abuso.

A história do abuso tem sempre a mesma forma, e a revisão usa essa forma em
todo achado: **quem** faz, **o que** envia, **o que** obtém.

---

## 3. Antes de procurar: o mapa

Procurar falhas sem mapa é ler código ao acaso. O mapa tem três listas.

### 3.1 O que vale alguma coisa (os ativos)

Uma falha só importa se alcança algo de valor. No seu sistema:

- **Dinheiro:** pagamentos Pix, repasses, frete, reembolsos.
- **Contas:** sessão, senha, 2FA, papel de administradora.
- **Dados pessoais:** e-mail, CPF/CNPJ, chave Pix, documento de identidade,
  comprovantes, localização da roça.
- **Estoque e reputação:** unidades reservadas, avaliações.
- **Disponibilidade:** a vendedora conseguir trabalhar em dia de feira.
- **Segredos do servidor:** senha do banco, chaves de provedores.

### 3.2 Quem age no sistema (os atores)

Para cada ator, a pergunta é "o que ele consegue fazer que não deveria?".

- Visitante sem login.
- Usuária logada qualquer (criar conta é grátis, então trate como pública).
- Comprador e vendedora de um mesmo pedido.
- Integrante de grupo, com cada permissão separada.
- **Ex-integrante** (perdeu a permissão; o código lembrou de conferir?).
- Administradora.
- Quem lê o que fica fora do aplicativo: logs, repositório, backups.

O ator mais esquecido é o segundo. Uma checagem que diz "precisa estar
logada" protege muito pouco, porque qualquer pessoa cria uma conta.

### 3.3 Por onde os dados passam (as fronteiras de confiança)

```
navegador → Cloudflare → Caddy → API → banco
                                   ├→ bucket de arquivos
                                   └→ provedores (Efí, moderação, push, e-mail)
```

Cada seta é uma fronteira. Regra: **o que vem do outro lado de uma fronteira
não é confiável até ser conferido deste lado.** O navegador pode mentir sobre
tudo. Um cabeçalho pode ser forjado. A resposta de um provedor pode atrasar
ou repetir. Boa parte dos achados é uma seta onde ninguém conferiu.

---

## 4. As oito famílias de falhas

Cada família tem: a ideia, a pergunta que encontra a falha, um exemplo
comentado passo a passo, os achados da família, o caminho para procurar e o
padrão da correção.

### Família 1 — Identidade: provar quem é

**A ideia.** Um fluxo de login é uma corrente. Cada etapa precisa provar que
a etapa anterior aconteceu, e tudo o que foi emitido com uma credencial
precisa morrer quando a credencial muda.

**A pergunta.** "O que, nesta requisição, prova que esta pessoa é quem diz
ser? Só o que ela mesma digitou?"

**Exemplo comentado (ALT-1).**

1. Abro a rota da segunda etapa do login com 2FA e leio o que ela recebe:
   e-mail, código e método.
2. Pergunto: o que aqui prova que a senha foi conferida? Procuro um token,
   um cookie, um registro no banco. Não há nada.
3. Nego a suposição: e se alguém chamar esta rota sem passar pela primeira?
   Funciona. Basta saber o e-mail e ter o código.
4. Sigo a consequência: para contas com 2FA, a senha virou dispensável. O
   segundo fator tinha virado fator único.
5. Olho em volta do mesmo fluxo e acho os vizinhos: o pedido de código por
   e-mail também era público, e os códigos saíam de `Math.random`, que é
   previsível.

**Achados da família.**

| Achado | O que acontecia | A suposição falsa |
|---|---|---|
| ALT-1 | 2ª etapa do login não exigia prova da 1ª | "Quem chega aqui já passou pela senha" |
| ALT-2 | Cadastro com e-mail alheio virava conta válida com a senha do atacante | "Quem cadastra o e-mail é dono dele" |
| MED-1 | Sessões abertas sobreviviam à troca de senha | "Trocar a senha expulsa o invasor" |
| BAI-3 | Troca forçada de senha aceitava qualquer senha, sem limite de tentativas | "Esta rota é rara, não precisa das mesmas regras" |
| BAI-4 | Senha temporária não expirava e a troca não era forçada no servidor | "A tela obriga a trocar" |
| BAI-5 | O token de redefinição era consumido antes de validar a senha nova | "A senha nova sempre é válida" |
| BAI-12 | O stream de eventos continuava aberto depois do logout | "Sair encerra tudo" |
| BAI-20 | Sessões antigas forçavam uma conferência cara a cada token desconhecido | "Todas as sessões têm o formato novo" |
| ID-1 (13/10) | Redefinir a senha pelo link do e-mail ignorava o 2FA da conta | "Quem lê o e-mail é a dona da conta" |
| ID-2 (13/10) | Desativar o 2FA pedia só a senha | "Quem tem a senha tem o aparelho" |
| ID-3 (13/10) | A senha mudava e ninguém era avisado | "A dona da conta vai perceber" |

**Exemplo comentado (ID-1 a ID-3, 2026-10-13).** A pergunta que levou aos
três foi "o 2FA devia ser pedido antes de trocar a senha?". A resposta
honesta foi *não ali*: a troca com login feito já exige a senha atual, e
quem está logado já passou pelo 2FA. Mas seguir a pergunta pelas outras
portas de identidade mostrou onde o 2FA faltava de verdade:

1. O link "esqueci a senha" trocava a senha sem código. Para uma conta com
   2FA, o e-mail tinha virado chave-mestra: quem controla a caixa toma a
   conta. Correção: o servidor confere os mesmos métodos do login antes de
   gravar a senha nova, e código errado alimenta o mesmo bloqueio por conta.
2. Desativar o 2FA pedia só a senha. Uma sessão roubada com a senha em mãos
   removia o 2FA antes de qualquer outra coisa. Correção: senha **e** código
   (do aplicativo, de backup, ou o que chegou ao e-mail).
3. A senha mudava em silêncio. Correção: um e-mail "sua senha foi alterada"
   em toda troca, com o caminho para retomar a conta.

A lição: uma pergunta de segurança raramente tem a resposta onde foi feita.
Olhe as portas vizinhas do mesmo fluxo.

**Caminho para procurar.**

1. Liste todas as portas de entrada de identidade: cadastro, login, Google,
   2FA, verificação de e-mail, redefinição de senha, senha temporária.
2. Em cada uma, escreva a corrente de etapas e, em cada elo, o que prova o
   elo anterior.
3. Liste tudo o que o sistema emite (sessão, token, link) e pergunte quando
   cada um morre: ao trocar a senha? ao sair? ao expirar?
4. Procure segredos gerados com `Math.random`. Segredo usa o gerador
   criptográfico.
5. Pergunte "a regra está no servidor ou só na tela?". Regra só na tela não
   existe.

**Padrão da correção.** Amarrar cada etapa à anterior com algo que só o
servidor emite (um token assinado, de vida curta e uso único). Revogar
sessões e links quando a credencial muda.

---

### Família 2 — Autorização: pode esta pessoa fazer isto com este objeto?

**A ideia.** Saber quem é a pessoa não basta. Toda ação precisa responder a
três perguntas ao mesmo tempo: **esta pessoa** (não "alguém logado"), **esta
ação** (não "alguma permissão") e **este objeto** (não "um objeto do tipo
certo").

**A pergunta.** "Se eu trocar o id na requisição pelo id de outra pessoa, o
que acontece? E se eu perdi a permissão ontem?"

**Exemplo comentado (MED-5).**

1. Leio a função que anexa uma foto ao anúncio. Ela recebe um `imagem_id`.
2. Confiro o que ela checa: que quem chama pode gerenciar **o anúncio**.
   Certo. Mas não checa de quem é **a imagem**.
3. Nego a suposição "a vendedora só usa as próprias imagens": que outros
   `imagem_id` uma vendedora conhece? O do comprovante de Pix que o comprador
   enviou a ela.
4. Consequência: ela anexa o comprovante ao próprio anúncio e a vitrine
   pública passa a exibir o arquivo.
5. Lição: uma ação com **dois objetos** (anúncio e imagem) precisa de **duas**
   checagens. É comum conferir só o primeiro.

**Achados da família.**

| Achado | O que acontecia | Qual das três perguntas faltou |
|---|---|---|
| MED-5 | Anúncio aceitava imagem de outra pessoa | Este objeto (o segundo) |
| MED-3 | O aceite dos termos não valia para quase nenhuma rota | Esta ação: a isenção era um prefixo largo demais |
| MED-20 | `POST /usuarios` só estava fechada porque um limitador respondia 401 | Esta pessoa: não havia checagem, só um acidente |
| MED-15 | Avaliar sem ter comprado | Esta pessoa: faltava a relação com a compra |
| MED-16 | Comprador apagava o comprovante depois da baixa | Esta ação: "é meu arquivo" não basta quando ele virou prova |
| MED-11 | Ex-integrante tirava do grupo a produção inteira | Esta pessoa, **hoje** |
| BAI-8 | Autora de gasto editava depois de perder a permissão | Esta pessoa, hoje |
| ALT-5 | Comprador confirmava o próprio pagamento em venda de grupo | Esta pessoa: a mesma pessoa nos dois lados |
| BAI-11 | Administradora raiz concede poderes a si mesma | Separação de funções |
| BAI-7 | Bloquear e denunciar não estavam ligados a rota nenhuma | A proteção existia no código e não rodava |
| BAI-16 | Rotas de repasse pulavam a checagem de identidade | A checagem morava num lugar por onde essas rotas não passavam |
| BAI-10 | Vínculos atravessavam a fronteira entre conta pessoal e grupo | Este objeto: os dois lados no mesmo dono |
| SUS-1 | Gestora vinculava qualquer conta a uma pessoa do grupo | Consentimento do outro lado |
| SUS-2 | Visualizador de registros mostrava colunas sensíveis | Este objeto: a lista de colunas ocultas era incompleta |

**Caminho para procurar.**

1. Abra a lista de rotas. Para cada rota que recebe um id, siga o id até a
   consulta no banco e veja se a consulta filtra pelo dono.
2. Conte os objetos da ação. Dois ids pedem duas checagens.
3. Procure checagens feitas por **criação** ("foi ela quem criou") onde
   deveria ser por **permissão atual**. É assim que ex-integrantes mantêm
   poder.
4. Procure isenções largas: prefixos, `startsWith`, listas de exceção. Veja
   o que mais cabe nelas além do que quem escreveu imaginou.
5. Procure a mesma pessoa nos dois lados de uma operação que deveria ter
   duas partes (quem paga e quem confirma).
6. Confira se a proteção roda de fato: um handler importado e nunca montado
   não protege nada.

**Padrão da correção.** Checar no servidor, perto do dado, o trio
pessoa–ação–objeto, com a permissão de agora. Na dúvida, negar.

---

### Família 3 — Regras de negócio e estados

**A ideia.** Um pedido é uma máquina de estados: `pendente → pago → separado
→ conferido → entregue`. A tela mostra só os botões válidos. A API, se não
tiver a tabela de transições escrita, aceita qualquer salto.

**A pergunta.** "Em que estado isto precisa estar para esta ação fazer
sentido? O código confere, ou confia na ordem da tela?"

**Exemplo comentado (ALT-4).**

1. Leio a função que muda a etapa do pedido. Ela recusa três estados
   (`cancelado`, `reembolsado`, `devolução solicitada`) e aceita o resto.
2. Isso é uma lista de **proibidos**. Pergunto o que ficou de fora dela.
3. Desenho os estados no papel e tento os saltos estranhos, um por um:
   - pago → separado → **cancelar**? Aceito. A vendedora fica com o Pix e o
     comprador perde todos os caminhos de reembolso.
   - reembolsado → **confirmar pagamento**? Aceito. A venda volta para a
     fila de repasse sem o dinheiro existir.
   - entregue → **entregar de novo**? Aceito. O frete vai para quem clicou
     por último.
4. Lição: lista de proibidos esquece casos. Lista de **permitidos** (de qual
   estado para qual estado) não esquece, porque o que não está nela é
   recusado.

**Achados da família.**

| Achado | O que acontecia | A regra que faltava escrever |
|---|---|---|
| ALT-4 | Qualquer salto de etapa era aceito | Tabela de transições permitidas |
| SUS-3 | Webhook repetido podia reabrir pedido reembolsado | Só vira "pago" o que estava aguardando pagamento |
| MED-7 | "Perecível" era lido do anúncio de hoje, não do momento da venda | O que valia na hora da venda não pode mudar depois |
| BAI-15 | O repasse podia sair duas vezes | Gravar antes de enviar, com identificador fixo |

**Caminho para procurar.**

1. Para cada coisa com "status" no banco, desenhe os estados e as setas.
2. Para cada ação, anote de quais estados ela pode partir. Compare com o
   código.
3. Tente cada ação em cada estado errado. Em especial depois do fim
   (entregue, cancelado, reembolsado).
4. Procure condições que mudam depois do fato: preço, marca de perecível,
   permissões. O pedido deve guardar o que valia na hora.
5. Em tudo que envolve dinheiro, pergunte "e se isto rodar duas vezes?".
   Cliques duplos, webhooks reenviados e falhas no meio acontecem.

**Padrão da correção.** Tabela explícita de transições, conferida dentro da
transação do banco. Operações de dinheiro idempotentes: repetir não paga de
novo.

---

### Família 4 — Exposição de dados

**A ideia.** O sistema entrega mais do que a pessoa deveria ver. Quase nunca
por uma rota "secreta"; quase sempre por uma rota legítima que devolve
campos demais ou filtra de menos.

**A pergunta.** "Olhando só a resposta desta rota, o que eu aprendo que não
é meu? E se eu chamar mil vezes?"

**Exemplo comentado (ALT-3).**

1. Leio a busca de pessoas para convidar ao grupo. Ela procura por **pedaço**
   de e-mail e devolve id, e-mail e nome.
2. Quem pode chamar? Quem gerencia um grupo. E quem pode criar um grupo?
   Qualquer usuária. Logo: qualquer usuária.
3. Nego a suposição "a busca é usada para achar uma pessoa": e se eu buscar
   `@g`, depois `a@`, depois `.com`?
4. Consequência: em algumas dezenas de chamadas, a base inteira de e-mails,
   inclusive de perfis privados.
5. Lição: uma função útil vira extrator quando aceita busca parcial, devolve
   o dado sensível e não tem limite de chamadas. Qualquer uma das três
   travas já reduz o dano; a correção aplicou as três.

**Achados da família.**

| Achado | O que vazava | Por onde |
|---|---|---|
| ALT-3 | Todos os e-mails da base | Busca parcial sem limite |
| MED-8 | Atividades privadas | Embutidas dentro de plantas públicas |
| MED-9 | Registros que a dona apagou | A leitura pública não olhava o "apagado" |
| MED-10 | Coordenadas exatas da roça | Leitura por id sem conferir dono |
| BAI-9 | CNPJ e chave Pix inteiros | A listagem não mascarava; o detalhe mascarava |
| BAI-13 | Comprovante no aparelho depois do logout | Cache do navegador |
| BAI-17 | Documentos de identidade enviados a um terceiro | Moderação automática de imagens |
| BAI-18 | E-mail e URLs com token | Ferramenta de análise de uso |

**Caminho para procurar.**

1. Chame cada rota de leitura e leia a resposta **crua**, não a tela. A tela
   esconde campos que a resposta traz.
2. Procure objetos embutidos: o registro pai é público, mas e os filhos que
   vêm junto? (MED-8)
3. Compare rotas irmãs: se o detalhe mascara um campo, a listagem também
   mascara? (BAI-9)
4. Confira os estados especiais: apagado, privado, denunciado, banido.
5. Em toda busca, teste: aceita pedaço? devolve o dado sensível? tem limite?
6. Siga o dado para fora do sistema: para onde vai cada arquivo e cada
   evento (moderação, análise, e-mail, cache do aparelho)?

**Padrão da correção.** Devolver o mínimo. Filtrar visibilidade em todos os
caminhos que chegam ao dado, inclusive os embutidos. Mascarar igual em todo
lugar.

---

### Família 5 — Segredos e registros

**A ideia.** Um segredo só é secreto enquanto fica em poucos lugares. Cada
cópia (log, arquivo no repositório, mensagem de chat) é um lugar a mais para
vazar, e o histórico do git nunca esquece.

**A pergunta.** "Onde este segredo nasce, por onde passa e onde fica
guardado? Quem lê cada um desses lugares?"

**Exemplo comentado (URG-3 e URG-2, que são a mesma história).**

1. Procuro no código por `console.log` perto de `process.env`, de `body` e de
   `senha`. Acho uma linha que imprime todas as variáveis de ambiente a cada
   boot e outra que imprime o começo do corpo de cada login.
2. Pergunto para onde o log vai: fica no Docker, lido por quem tem acesso à
   máquina, e de vez em quando alguém copia um trecho para depurar.
3. Procuro então no repositório por arquivos de log. Acho um, já enviado aos
   dois remotos, com o dump das variáveis do servidor de staging.
4. Lição: o vazamento no repositório (URG-2) foi **consequência** do log
   (URG-3). Ao achar um sintoma, procure a origem; ao achar a origem, procure
   os outros sintomas.

**Achados da família.**

| Achado | O que acontecia |
|---|---|
| URG-3 | Senhas de login e todos os segredos gravados no log da API |
| URG-2 | Segredos reais de staging no histórico do git |

**Caminho para procurar.**

1. `grep` por `console.log`, `process.env`, `senha`, `token`, `secret` e leia
   o que cada linha imprime.
2. `git ls-files` procurando `.env`, `.log`, dumps e arquivos de saída de
   teste.
3. Leia os documentos `.md` do projeto: instruções de configuração costumam
   trazer a chave de exemplo que era a de verdade.
4. Para cada segredo achado fora do lugar: considere-o comprometido.

**Padrão da correção.** Nunca registrar corpo de requisição nem ambiente.
Segredo vazado se **troca**; apagar o arquivo não desfaz o vazamento.

---

### Família 6 — Configuração e modo de falha

**A ideia.** O código pode estar certo e o sistema inseguro, porque a
segurança dependia de uma variável, de um arquivo de deploy ou de um modo de
execução. E quando falta uma configuração, o sistema pode **falhar aberto**
(deixa passar) ou **falhar fechado** (recusa). Seguro é falhar fechado.

**A pergunta.** "O que acontece se esta variável estiver vazia? E se este
modo de desenvolvimento estiver ligado onde não devia?"

**Exemplo comentado (ALT-7).**

1. Leio a verificação do captcha. Há uma linha: se a chave secreta não
   existe, devolve "aprovado".
2. A intenção é boa: não travar quem desenvolve sem a chave.
3. Nego a suposição "em produção a chave sempre existe": abro o roteiro de
   deploy e a variável não está na lista.
4. Consequência: o servidor sobe normalmente, sem captcha, e ninguém percebe,
   porque nada falha.
5. Lição: a pior falha de configuração é a silenciosa. A correção fez duas
   coisas: sem chave o captcha **reprova**, e em produção a API **se recusa a
   subir**. Erro barulhento é erro que alguém corrige.

**Achados da família.**

| Achado | O que acontecia | Tipo |
|---|---|---|
| URG-1 | Instância em modo desenvolvimento publicada na internet | Modo errado no lugar errado |
| ALT-7 | Captcha aprovava tudo sem a chave | Falha aberta |
| MED-4 | Arquivos "privados" iam para o bucket público sem a variável | Falha aberta |
| MED-21 | Pagamento simulado podia ser ligado em staging | Atalho de teste alcançável |
| BAI-6 | Sem a variável, o link de e-mail apontava para o domínio antigo | Valor padrão perigoso |
| BAI-1 | Banco, API e depurador abertos em todas as interfaces de rede | Exposição de porta |
| BAI-2 | Respostas de erro aceitavam qualquer origem com credenciais | CORS permissivo |
| MED-19 | Política de conteúdo (CSP) incompleta e em conflito com o app | Cabeçalho de proteção |
| MED-18 | Backups sem criptografia | Dado em repouso |
| BAI-19 | Container como root, actions sem versão fixa, chave de deploy com sudo | Higiene de deploy |

**Caminho para procurar.**

1. `grep` por `NODE_ENV`, `development`, `FAKE`, `DISABLE`, `SKIP`, `DEBUG`.
   Cada resultado é um atalho. Para cada um: o que ele desliga, e o que
   impede que esteja ligado em produção?
2. `grep` por `|| ` e `??` perto de variáveis de ambiente. O valor padrão é
   seguro?
3. Leia os arquivos de deploy como código: compose, Caddyfile, workflows.
   Quais portas abrem, para quem, com qual usuário?
4. Compare a lista de variáveis que o código lê com a lista do roteiro de
   deploy. O que falta em uma falta na outra.
5. Confira o ambiente de verdade, não só os arquivos. URG-1 só apareceu
   olhando o container em execução e os túneis ativos.

**Padrão da correção.** Falhar fechado. Recusar o boot quando falta algo
essencial. Atalhos de teste só funcionam em ambiente de teste.

---

### Família 7 — Entrada que o servidor aceita sem conferir

**A ideia.** Tudo o que vem de fora é texto que alguém escolheu: campos,
cabeçalhos, arquivos, endereços. O perigo aparece quando esse texto é usado
como **outra coisa**: como identidade, como endereço para o servidor
visitar, como fórmula, como tipo de arquivo.

**A pergunta.** "Este valor veio de fora. Em que momento ele deixa de ser
texto e passa a ser tratado como algo com poder?"

**Exemplo comentado (ALT-6).**

1. Os limites de tentativas e os bloqueios são por IP. Pergunto: de onde vem
   o IP?
2. Leio a função: se existe um cabeçalho da Cloudflare, ela acredita no IP
   que está em outro cabeçalho.
3. Quem escreve cabeçalhos? Quem envia a requisição. Se alguém falar direto
   com o servidor, sem passar pela Cloudflare, escreve os dois.
4. Confiro se dá para falar direto: o servidor aceita conexões de qualquer
   origem nas portas 80 e 443. Dá.
5. Consequência: cada requisição ganha um IP novo. Os limites de tentativa
   deixam de existir, e ainda dá para fazer o IP de uma vítima ser bloqueado.
6. Lição: um valor de segurança (o IP) estava sendo lido de um lugar que o
   atacante controla. A pergunta "de onde vem?" precisa ser seguida até a
   origem.

**Achados da família.**

| Achado | O texto de fora | Era tratado como |
|---|---|---|
| ALT-6 | Cabeçalho com IP | Identidade do cliente |
| MED-12 | Endereço de notificação push | Destino que o servidor visita |
| MED-13 | Nome começando por `=`, `+`, `-`, `@` | Fórmula na planilha da moderadora |
| MED-17 | Tipo de arquivo declarado pelo navegador | Tipo verdadeiro do arquivo |
| BAI-14 | Link de vídeo | Endereço clicável sem validar o esquema |

**Caminho para procurar.**

1. Liste o que o servidor lê além do corpo: cabeçalhos, nomes de arquivo,
   tipos declarados, parâmetros de URL.
2. Procure onde o servidor **faz requisições** para endereços que vieram da
   usuária (push, webhooks, prévia de link). O servidor alcança lugares que a
   usuária não alcança.
3. Siga cada dado até a **saída**: vira HTML? CSV? URL? comando? Em cada
   saída o texto precisa ser neutralizado para aquele formato.
4. Em uploads, confira o conteúdo do arquivo, não o que o navegador declara.

**Padrão da correção.** Validar pelo formato esperado (lista do que é
aceito). Neutralizar na saída, conforme o destino. Ler valores de segurança
só de fontes que o atacante não escreve.

---

### Família 8 — Abuso de recursos e disponibilidade

**A ideia.** Não é preciso invadir para causar dano: basta usar uma função
legítima em quantidade, ou usá-la contra outra pessoa. O alvo é o custo
(CPU, memória, estoque) ou o trabalho de alguém.

**A pergunta.** "Quanto custa para mim chamar isto, e quanto custa para o
sistema atender? Posso usar isto para atrapalhar outra pessoa?"

**Exemplo comentado (MED-2).**

1. Leio a proteção contra adivinhação de senha: 5 erros em 15 minutos
   bloqueiam a conta por 15 minutos. Parece correto.
2. Pergunto quem é atingido pelo bloqueio. Leio a validação de sessão: uma
   sessão válida também é recusada enquanto houver bloqueio.
3. Nego a suposição "quem erra a senha é o atacante tentando entrar": e se o
   objetivo for justamente bloquear?
4. Consequência: quem sabe o e-mail de uma vendedora erra a senha 5 vezes a
   cada 15 minutos e a mantém fora do sistema o dia de feira inteiro.
5. Lição: toda defesa automática é também uma arma. Ao revisar uma proteção,
   pergunte quem mais ela pode atingir.

**Achados da família.**

| Achado | O recurso | O abuso |
|---|---|---|
| MED-2 | Acesso da própria usuária | Bloquear a conta de outra pessoa de propósito |
| MED-6 | Estoque | Reservar tudo sem pagar; a reserva nunca expirava |
| MED-14 | Memória e CPU | Cada tentativa de redefinição custava 64 MB por token válido |
| BAI-21 | Memória | Corpo de requisição de até 10 MB em qualquer rota |
| SUS-4 | Memória | Imagem pequena no arquivo e gigante ao decodificar |
| SUS-5 | CPU | Variações de maiúsculas furavam o cache e forçavam recomposição |

**Caminho para procurar.**

1. Liste o que é grátis para quem pede e caro para quem atende: hash de
   senha, processamento de imagem, envio de e-mail, chamadas a provedores.
2. Para cada rota pública ou barata de alcançar: tem limite de chamadas?
3. Procure tudo que **reserva** algo (estoque, nome, vaga) sem custo. Tem
   prazo? Tem teto por conta?
4. Para cada bloqueio ou limite automático: dá para dispará-lo contra outra
   pessoa?
5. Procure tamanhos sem teto: quantidade, tamanho de corpo, dimensão de
   imagem, itens por lista.

**Padrão da correção.** Limite por quem chama, teto por conta, prazo em tudo
que reserva, e operação barata antes da cara (conferir o token antes de
calcular o hash).

---

## 5. O roteiro de uma revisão

É o caminho que a revisão de outubro seguiu. Serve para o sistema inteiro ou
para uma funcionalidade nova.

1. **Faça o mapa** (seção 3): ativos, atores, fronteiras.
2. **Percorra a lista de rotas.** Para cada rota, anote: precisa de login?
   quem pode chamar? quais ids recebe? Rotas sem resposta clara vão para a
   lista de suspeitas.
3. **Siga cada id até o banco.** A leitura só termina na consulta. Uma
   checagem no controller que não chega à consulta não protege.
4. **Percorra os fluxos de identidade** como correntes (Família 1).
5. **Percorra os fluxos de dinheiro** como máquinas de estado (Família 3).
6. **Leia as respostas cruas** das rotas de leitura (Família 4).
7. **Leia a configuração e o deploy como código**, e confira o ambiente em
   execução (Famílias 5 e 6).
8. **Escreva cada achado como história de abuso:** quem, o que envia, o que
   obtém. Se não consegue escrever a história, ainda é suspeita, não achado.
   A revisão separou as suspeitas com o código `SUS-`.
9. **Classifique pelo dano**, não pela elegância: o que dá acesso a contas e
   dinheiro vem antes.
10. **Corrija com teste.** Para cada achado, um teste que reproduz o abuso e
    falha antes da correção.

Dois hábitos da revisão que valem copiar:

- **Registrar o grau de certeza.** Cada achado diz se o trecho foi relido
  pessoalmente ou se veio de uma leitura delegada. Achado não conferido é
  hipótese.
- **Registrar o que estava certo.** A seção "Verificado e correto" evita
  revisar de novo o mesmo ponto e mostra os padrões bons do próprio código.

---

## 6. Perguntas de bolso

Para ter à mão ao escrever ou revisar qualquer rota nova.

**Sobre quem chama**
- O que prova quem é? Só o que a própria pessoa digitou?
- "Logada" é suficiente aqui, sabendo que qualquer pessoa cria uma conta?
- A permissão é a de agora ou a de quando o registro foi criado?
- A mesma pessoa pode estar nos dois lados desta operação?

**Sobre o objeto**
- Se eu trocar o id pelo de outra pessoa, o que acontece?
- Quantos objetos esta ação toca? Há uma checagem para cada um?
- E se o objeto estiver apagado, privado, cancelado ou reembolsado?

**Sobre a ordem**
- Em que estado isto precisa estar? O servidor confere?
- E se esta chamada vier duas vezes? E fora de ordem?
- A regra está no servidor ou só na tela?

**Sobre os dados**
- De onde vem este valor? Quem pode escrevê-lo?
- A resposta traz algo além do que a tela mostra?
- Para onde este dado vai depois (log, e-mail, terceiro, cache)?

**Sobre o ambiente**
- O que acontece se esta variável estiver vazia?
- Este atalho de desenvolvimento pode estar ligado em produção?
- Quanto custa chamar isto mil vezes? Posso usar contra outra pessoa?

---

## 7. O que a própria correção ensinou

Corrigir também é escrever código, e código novo traz suposições novas. Na
verificação das correções apareceram dois defeitos **nas próprias correções**:

- **O token do 2FA era corrompido antes de chegar ao controller.** A correção
  do ALT-1 criou um token assinado. Um filtro de entrada antigo, que limpa
  caracteres de todos os campos de texto, removia o `_` do token, e a
  assinatura deixava de conferir. A maioria dos logins com 2FA falharia. A
  suposição falsa: "o que o cliente envia chega igual ao controller". Quem
  achou foi um teste que falhava só às vezes; falha intermitente merece
  investigação, não repetição até passar.
- **A conferência de dono da imagem travava.** A correção do MED-5 fazia uma
  consulta ao banco dentro de uma transação, usando outra conexão. Com poucas
  conexões disponíveis, uma esperava a outra.

Mais três lições do mesmo processo:

- **Testes antigos descreviam o comportamento inseguro.** Dezenas de testes
  falharam depois das correções porque afirmavam, por exemplo, que avaliar
  sem pagar funcionava. Teste que passa não prova segurança; prova só o que
  alguém decidiu afirmar.
- **Uma correção pode ter efeito imediato sobre dados reais.** A varredura de
  pedidos não pagos cancelou 12 pedidos antigos assim que entrou. Antes de
  ligar uma regra nova, pergunte o que ela fará com o que já existe.
- **Nem tudo se corrige no código.** Dos 57 achados, 15 dependem de trocar
  segredos, configurar servidor ou decidir uma regra de negócio.

---

## 8. O que estava certo

Reconhecer o padrão bom é tão útil quanto reconhecer o ruim. Estes pontos
foram conferidos e estavam corretos:

- **O preço é recalculado no servidor.** O checkout não confia no total que
  o navegador envia. É a Família 7 aplicada do jeito certo.
- **O estoque é reservado com trava no banco**, dentro da transação. Dois
  compradores disputando a última unidade: só um leva. É a Família 3.
- **As consultas ao banco usam parâmetros**, nunca texto montado. Por isso
  não houve injeção de SQL.
- **Senhas guardadas com Argon2** e token de sessão guardado só como hash.
  Quem ler o banco não lê senhas nem sessões.
- **O frontend não usa `v-html`** e só aceita links `http(s)`. Por isso não
  houve XSS.
- **Leitura de pedidos e de arquivos privados** confere comprador ou
  vendedora, com o arquivo amarrado ao pedido. É a Família 2.

Quando escrever código novo, copie destes.

---

## 9. Teoria para estudar

Em ordem de retorno para o seu caso.

### 9.1 Princípios de projeto (Saltzer e Schroeder, 1975)

O artigo *The Protection of Information in Computer Systems* lista oito
princípios. Cinco deles explicam quase toda a revisão:

| Princípio | Em uma frase | Onde foi violado aqui |
|---|---|---|
| Padrão seguro (*fail-safe defaults*) | Na dúvida, negar | ALT-7, MED-4, ALT-4 (lista de proibidos) |
| Mediação completa (*complete mediation*) | Conferir toda vez, em todo caminho | MED-5, MED-8, BAI-16, ALT-1 |
| Menor privilégio (*least privilege*) | Cada um só com o que precisa | ALT-3, BAI-19, SUS-2 |
| Separação de privilégios | Ações críticas pedem duas partes | ALT-5, BAI-11 |
| Economia de mecanismo | Simples o bastante para ser conferido | MED-3 (isenção por prefixo), ALT-6 |

### 9.2 Modelagem de ameaças

É o nome formal do "mapa" da seção 3. Duas ferramentas simples:

- **As quatro perguntas** (Adam Shostack): em que estamos trabalhando? o que
  pode dar errado? o que vamos fazer a respeito? fizemos um bom trabalho?
- **STRIDE**, uma lista para responder "o que pode dar errado" sem esquecer
  nenhum tipo:

| Letra | Ameaça | Família deste guia |
|---|---|---|
| **S**poofing | Passar-se por outra pessoa | 1 |
| **T**ampering | Alterar o que não devia | 2, 3, 7 |
| **R**epudiation | Negar o que fez; apagar a prova | MED-16 |
| **I**nformation disclosure | Ver o que não devia | 4, 5 |
| **D**enial of service | Derrubar ou atrapalhar | 8 |
| **E**levation of privilege | Ganhar poder que não tem | 2 |

### 9.3 Catálogos

- **OWASP Top 10** e **OWASP API Security Top 10**: as listas das falhas mais
  comuns em aplicações web e em APIs. O segundo é o mais próximo do seu
  sistema. As Famílias 2 e 4 correspondem aos primeiros itens dele
  (autorização por objeto, por propriedade e por função); a Família 8, ao
  consumo de recursos sem limite; a Família 3, ao abuso de fluxos de negócio.
- **OWASP ASVS**: uma lista de requisitos verificáveis. Serve de checklist
  para uma funcionalidade nova.
- **OWASP Cheat Sheet Series**: uma página por assunto (autenticação,
  redefinição de senha, upload de arquivo), com o que fazer.
- **CWE**: o dicionário de tipos de fraqueza. Útil para pesquisar pelo nome
  certo.

| Achado | Nome para pesquisar |
|---|---|
| MED-5, MED-10 | IDOR / *Broken Object Level Authorization* (CWE-639) |
| ALT-4 | *Improper Enforcement of Behavioral Workflow* (CWE-841) |
| ALT-7 | *Not Failing Securely* / *fail open* (CWE-636) |
| URG-3 | *Sensitive Information in Log File* (CWE-532) |
| ALT-1 (`Math.random`) | *Cryptographically Weak PRNG* (CWE-338) |
| MED-1 | *Insufficient Session Expiration* (CWE-613) |
| MED-2 | *Overly Restrictive Account Lockout* (CWE-645) |
| MED-12 | *Server-Side Request Forgery*, SSRF (CWE-918) |
| MED-13 | *CSV Injection* / *Formula Injection* (CWE-1236) |
| MED-6, MED-14 | *Resource Allocation Without Limits* (CWE-770) |

### 9.4 Prática guiada

- **PortSwigger Web Security Academy**: gratuita, com laboratórios para
  explorar cada tipo de falha num ambiente preparado. As trilhas de *access
  control*, *authentication* e *business logic* são as três famílias mais
  graves desta revisão.
- **OWASP Web Security Testing Guide (WSTG)**: o roteiro de teste, item por
  item.

### 9.5 Livros

- *Security Engineering*, de Ross Anderson: o livro de fundamentos; há
  edições disponíveis gratuitamente no site do autor.
- *Threat Modeling: Designing for Security*, de Adam Shostack.
- *The Web Application Hacker's Handbook*, de Stuttard e Pinto: antigo nas
  ferramentas, atual no raciocínio.

Sugestão de ordem: a seção 9.1, depois o OWASP API Security Top 10, depois a
trilha de *access control* da Web Security Academy, sempre voltando ao seu
código para procurar o que acabou de aprender.

---

## 10. Exercícios no seu sistema

O seu método de QA é percorrer a jornada de uma usuária de verdade (a lista
completa, com o estado de cada uma, está em `JORNADAS_A_PERCORRER.md`). A
revisão de segurança é o mesmo método com outra personagem: alguém que quer
levar vantagem. Três jornadas ainda não percorridas servem de exercício.

**Exercício 1 — Vendedora desde o zero, mal-intencionada.**
Percorra cadastro → endereço e WhatsApp → anúncio com foto → cartão na
feirinha. Em cada passo, uma pergunta:

- Cadastro: posso usar o e-mail de outra pessoa? (Família 1)
- Endereço: posso ler ou alterar o endereço de outra conta trocando o id?
  (Família 2)
- Foto: posso anexar um arquivo que não é meu, ou que não é imagem?
  (Famílias 2 e 7)
- Anúncio: o que a resposta da API traz sobre mim que a vitrine não mostra?
  (Família 4)

**Exercício 2 — Comprador no celular, mal-intencionado.**
Percorra carrinho → endereço → frete → Pix → chat do pedido.

- Carrinho: e se a quantidade for negativa, zero, enorme? (Família 8)
- Frete: o valor vem do servidor ou posso enviá-lo? (Família 7)
- Pix: desenhe os estados do pedido e tente cada ação no estado errado.
  (Família 3)
- Chat: consigo abrir o chat de um pedido que não é meu? (Família 2)

**Exercício 3 — Conta apagada há mais de 30 dias que quer os dados de volta
antes de refazer a conta com o mesmo CPF (D57), mal-intencionada.**
Percorra apagar a conta → e-mail com a data → esperar ou forçar a carência
(no banco: `exclusao_solicitada_em` 31 dias atrás, depois
`ContaExclusaoService.executarPendentes()`) → conta nova → cadastro fiscal
com o mesmo CPF → documento de identidade → moderação aprova e "Vincular
histórico" → "Conta anterior" no perfil e o bloco em "Baixar meus dados" →
"Histórico de exclusão e recuperação" na moderação. Ramo curto: voltar
dentro dos 30 dias e "Manter minha conta".

- Carência: com a conta marcada para apagar, que rotas ainda respondem além
  de ver, cancelar, baixar os dados e sair? A vitrine esconde os anúncios na
  hora? (Famílias 2 e 3)
- CPF: sei o CPF de outra pessoa e crio uma conta com ele. Vejo alguma coisa
  da conta apagada sem passar pela moderação? A fila mostra o aviso só para
  quem tem o grant? (Famílias 2 e 4)
- Vínculo: consigo chamar `vincular-conta-anterior` com identidade pendente
  ou rejeitada? Duas contas novas podem recuperar a mesma conta apagada?
  (Família 3)
- Trilha: o número do CPF aparece em algum lugar da trilha ou da resposta da
  rota de histórico? Quem vinculou e de que IP está lá? (Família 4)
- Suspensão: uma conta invadida e suspensa ainda entra por senha ou por
  Google, ou mantém uma sessão aberta? (Família 1)

**Exercício 4 — Reencontrar um achado.**
Escolha um achado já corrigido, abra o teste dele em
`API/tests/services/revisaoSeguranca.test.ts` e leia o abuso reproduzido.
Depois procure no código outro lugar com a mesma forma. Bons pontos de
partida: outras ações com dois ids (MED-5) e outras coisas com "status" além
do pedido (ALT-4).

**Exercício 5 — Os itens em aberto.**
Os 15 achados ainda abertos na revisão são decisões e configurações. Para
cada um, escreva a história do abuso com as suas palavras antes de decidir.
Se a história não assusta, a prioridade é baixa.

---

## 11. Índice dos achados por família

| Família | Achados |
|---|---|
| 1 — Identidade | ALT-1, ALT-2, MED-1, BAI-3, BAI-4, BAI-5, BAI-12, BAI-20, ID-1, ID-2, ID-3 |
| 2 — Autorização | ALT-5, MED-3, MED-5, MED-11, MED-15, MED-16, MED-20, BAI-7, BAI-8, BAI-10, BAI-11, BAI-16, SUS-1, SUS-2 |
| 3 — Regras de negócio e estados | ALT-4, MED-7, BAI-15, SUS-3 |
| 4 — Exposição de dados | ALT-3, MED-8, MED-9, MED-10, BAI-9, BAI-13, BAI-17, BAI-18 |
| 5 — Segredos e registros | URG-2, URG-3 |
| 6 — Configuração e modo de falha | URG-1, ALT-7, MED-4, MED-18, MED-19, MED-21, BAI-1, BAI-2, BAI-6, BAI-19 |
| 7 — Entrada sem conferência | ALT-6, MED-12, MED-13, MED-17, BAI-14 |
| 8 — Abuso de recursos | MED-2, MED-6, MED-14, BAI-21, SUS-4, SUS-5 |

Vários achados caberiam em mais de uma família (ALT-3 é exposição de dados
**e** falta de limite; MED-21 é configuração **e** entrada sem conferência).
Cada um está na família cuja pergunta o encontra mais depressa.
