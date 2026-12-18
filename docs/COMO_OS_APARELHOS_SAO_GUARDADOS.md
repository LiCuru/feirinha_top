# Como os aparelhos são guardados no sistema

Documento de estudo. Explica, em linguagem simples, como a Feirinha Top
reconhece o aparelho de quem entra, o que essa identificação consegue e o
que ela não consegue. Vale a partir de 2026-11-28 (decisões D108, D109 e D110).

Para os outros textos de estudo de segurança, veja
[GUIA_RACIOCINIO_SEGURANCA.md](GUIA_RACIOCINIO_SEGURANCA.md) e
[GUIA_ALERTAS_SEGURANCA.md](GUIA_ALERTAS_SEGURANCA.md).

## 1. A ideia em uma frase

O sistema não enxerga o aparelho. Ele enxerga o que o **navegador conta**
sobre o aparelho, junta alguns desses dados e calcula um código: o
**identificador do aparelho**. Dois acessos com o mesmo código são tratados
como "o mesmo aparelho".

## 2. O que entra no identificador e o que fica de fora

| Entra no cálculo | Fica de fora, de propósito |
|---|---|
| Tipo do navegador (Chrome, Firefox, Samsung, Safari, Edge, Opera) | Número da versão do navegador |
| Sistema (Android, iOS, Windows, macOS, Linux) | Versão do sistema |
| Tipo de aparelho (celular, tablet, computador) | Orientação da tela (deitado ou em pé) |
| Tamanho da tela | Zoom e tamanho da janela |
| Profundidade de cor da tela | Endereço IP |

O que fica de fora são coisas que mudam sozinhas no dia a dia. O navegador
atualiza mais ou menos todo mês; o celular é virado de lado; o IP de uma
conexão de casa ou de celular muda quase todo dia. Se esses dados entrassem
na conta, o mesmo celular viraria um "aparelho novo" a cada mudança.

Foi exatamente o que aconteceu até 2026-11-28: a versão do navegador
entrava no cálculo, e uma única conta, usada em poucos aparelhos, aparecia
com 20 aparelhos em três meses.

O IP não é ignorado pelo sistema. Ele é guardado e avaliado à parte, com
regras próprias (seção 6). Só não faz parte do identificador.

## 3. Como o código é calculado

Os quatro dados são escritos em sequência, por exemplo:

```
Chrome/Android | mobile | 360x800 | 24
```

O tamanho da tela é sempre escrito com o lado menor primeiro, para que o
celular deitado e em pé deem o mesmo texto. Sobre esse texto é aplicado um
resumo matemático (SHA-256), que devolve 64 letras e números. É esse resumo
que fica guardado, na tabela `device_detail`, coluna `fingerprint_hash`.

O resumo aqui serve para comparar rápido e ter um código de tamanho fixo.
Ele **não é um segredo**: os quatro dados também ficam guardados na mesma
linha, em colunas próprias, e são poucos e fáceis de adivinhar. É diferente
do que se faz com senha (veja
[SEGURANCA_HASH_SALT_PEPPER.md](SEGURANCA_HASH_SALT_PEPPER.md)).

No código: `generateDeviceFingerprint`, em
`API/src/services/auth/sessionServiceSecure.ts`.

## 4. O que fica guardado para cada aparelho

Uma linha na tabela `device_detail`, com:

- o identificador (o resumo da seção 3);
- o texto de identificação do navegador, como ele se apresentou **na última
  vez** (a versão aparece aqui, só como informação);
- o tipo de aparelho, o tamanho da tela, a profundidade de cor e a
  proporção de pixels;
- a data em que o aparelho foi visto pela primeira vez.

A linha do aparelho não diz de quem ele é. Quem liga o aparelho a uma conta
são os outros registros, que apontam para ela:

| Registro | Para que serve |
|---|---|
| Sessões | Saber em que aparelho cada conta está aberta |
| Tentativas de login, de código de verificação e de redefinição de senha | Enxergar ataques vindos de um mesmo aparelho |
| Registro de atividade | Ver o que foi feito e de onde |
| Aparelhos confiáveis da conta | A pessoa marcou "confio neste aparelho" |
| Aparelhos proibidos da conta | Este aparelho não entra mais nesta conta |
| Aparelhos proibidos para todo mundo | Este identificador não entra em conta nenhuma |
| Atividade suspeita e ações automáticas | O que o sistema detectou e o que fez |

## 5. Os limites: o que o identificador não consegue

Estes limites não são defeitos a consertar. São consequência de o sistema
rodar dentro de um navegador.

**5.1. Ele identifica o tipo de aparelho, não o exemplar.**
Dois celulares do mesmo modelo, com o mesmo navegador, têm o mesmo
identificador, mesmo sendo de pessoas diferentes. O navegador não entrega
nada exclusivo daquele aparelho: número de série e identificadores de
hardware são escondidos dos sites de propósito, para proteger a privacidade
de quem navega.

**5.2. Tudo é informado pelo próprio navegador, e pode ser forjado.**
Os quatro dados chegam num cabeçalho que o navegador envia. Quem escreve o
próprio programa para acessar o site manda o que quiser nesse cabeçalho.
Por isso o identificador serve para **reconhecer** quem age de boa-fé e
para **dar trabalho** a quem ataca. Ele não **prova** nada.

**5.3. A mesma pessoa pode aparecer como mais de um aparelho.**
Dois navegadores no mesmo celular são dois aparelhos. O aplicativo
instalado pode contar separado do navegador. No computador, ligar um
monitor externo muda o tamanho da tela e cria outro.

**Mas a sessão não cai mais por causa do monitor (desde 18/12/2026).** Antes,
ligar ou desligar o monitor externo de um notebook (1920x1080 num momento,
2560x1080 no outro) derrubava a sessão e mandava à Segurança um alerta de
"outro aparelho" a cada troca. Agora, **no computador, a conferência que
mantém a sessão viva não olha o tamanho da tela**; continua olhando
navegador, sistema, tipo de aparelho e cor. Em celular e tablet, onde a tela
é fixa, a tela continua valendo. O que se perde é pouco: o tamanho da tela é
informado pelo próprio navegador, e quem copiasse uma sessão copiaria esse
valor junto. O identificador do aparelho (a lista de aparelhos, a proibição)
não mudou: ali a tela continua contando, senão todos os computadores com o
mesmo navegador e sistema virariam um aparelho só.

**5.4. Quem quer escapar, escapa do identificador.**
Trocar de navegador já muda o código. A proibição de aparelho segura quem
não sabe disso; contra quem sabe, valem as outras camadas (seção 6).

## 6. Como o sistema usa o identificador, dados esses limites

**Sempre junto com a conta.** Quase tudo é avaliado como "esta conta, neste
tipo de aparelho". Dentro de uma conta, o limite 5.1 quase não pesa: é raro
duas pessoas com celulares iguais disputarem a mesma conta.

**Amarra da sessão.** Uma sessão aberta só vale se o navegador que a
apresenta tiver o mesmo identificador de quando ela foi criada. Um código
de sessão roubado e usado de outro tipo de aparelho ou de outro navegador é
recusado, e a sessão é encerrada. Um código roubado e usado de um aparelho
igual passa por esta checagem; aí entram o IP e as outras regras.

**IP, à parte.** No celular, a troca de IP é normal e só é anotada. No
computador e no tablet, muitas trocas em pouco tempo contam como sinal de
risco e podem encerrar a sessão.

**Aparelho confiável.** Marcar um aparelho como confiável afrouxa os
limites de troca de IP para aquela conta naquele identificador. Como o
identificador é do tipo de aparelho (5.1), "confiável" quer dizer "confio
em aparelhos como este, nesta conta". A senha e o código de verificação
continuam sendo exigidos de quem entra.

**Proibição dentro de uma conta.** Barra aquele identificador naquela
conta. Com a regra antiga, bastava o navegador atualizar para a proibição
deixar de valer. Agora ela sobrevive à atualização.

**Proibição para todo mundo.** É a que exige mais cuidado, por causa do
limite 5.1: proibir um identificador barra todas as pessoas com aquele
modelo de celular e aquele navegador. Por isso:

- o sistema **não proíbe sozinho** um identificador que outra conta usa.
  Diante de um ataque, ele encerra só as sessões da conta envolvida e deixa
  a decisão para uma pessoa. O bloqueio de IP e o bloqueio de conta
  continuam automáticos;
- quando uma pessoa pede a proibição no painel de Segurança, a tela mostra
  **quantas contas** usaram aquele identificador nos últimos 90 dias e pede
  confirmação antes de barrar todas.

**Senha errada numa conta só.** Aqui o aparelho não é segurado. Quem
segura é o bloqueio da própria conta: 5 senhas erradas em 15 minutos, e a
conta fica 15 minutos sem aceitar login de navegador desconhecido (seção 8).
Segurar também o aparelho não acrescentava proteção e fazia uma pessoa que
errou a senha atrapalhar outra com um aparelho igual.

**Ataques que passam por muitas contas.** São três padrões: sondagem de
contas (muitos e-mails que não existem), teste de senhas vazadas e a mesma
senha tentada em várias contas. Quem faz isso tenta uma ou duas vezes por
conta, justamente para nunca chegar aos 5 erros de nenhuma. Não há "a conta"
para bloquear; o que as tentativas têm em comum é de onde vêm. Por isso o
sistema conta as falhas pela origem, e a pergunta é a mesma do item acima:
quantas contas usam este identificador?

- **Uma conta, ou nenhuma.** O identificador aponta para um aparelho de
  fato. As falhas são contadas só por ele, venha de que rede vier. É o caso
  de quem ataca com um programa próprio, que costuma se apresentar com um
  identificador que nenhuma conta usa.
- **Várias contas.** O identificador é um tipo de aparelho que muita gente
  tem. Somar as falhas de todas pareceria um ataque. Aí o sistema conta
  **por aparelho e por rede**: só entram as falhas que vieram da mesma faixa
  estreita de rede de quem está pedindo agora.

A mesma regra vale para a espera de 15 minutos que o sistema impõe a um
aparelho depois de certos sinais (por exemplo, tentativas de burlar a
verificação em duas etapas): de uma conta só, espera o aparelho; de várias,
espera só quem vem da faixa de rede de onde partiu o sinal.

**A faixa estreita de rede.** Cada tentativa de login guarda o IP de onde
veio e a faixa desse IP: os três primeiros números de um endereço IPv4
(256 endereços), os três primeiros grupos de um IPv6, ou "local" para rede
interna. É perto de "a mesma conexão", e não "a mesma operadora". A escolha
veio de olhar registros reais: o endereço de casa ou do celular muda de um
dia para o outro, mas fica parado durante um uso contínuo, e as contagens
olham janelas de 30 a 60 minutos.

O custo, que vale conhecer: quem ataca e troca de conexão no meio escapa da
contagem por rede. Contra isso ficam o bloqueio da conta atacada e os
limites por IP.

## 7. O que mudou em 2026-11-28, e por quê

| | Antes | Agora |
|---|---|---|
| Navegador atualiza | Aparelho novo | Mesmo aparelho |
| Celular deitado | Aparelho novo | Mesmo aparelho |
| Outro navegador no mesmo celular | Aparelho novo | Aparelho novo (continua) |
| Aparelho proibido atualiza o navegador | Escapa da proibição | Continua proibido |
| Dois celulares iguais, mesmo navegador | Quase sempre o mesmo código | O mesmo código |
| Proibição automática para todo mundo | Sempre que o ataque era grave | Só se nenhuma outra conta usa o identificador |
| Limite de 15 minutos por aparelho | Não funcionava (a busca do aparelho falhava) | Funciona: por aparelho se uma conta só o usa; por aparelho e rede estreita se várias usam |
| 5 senhas erradas numa conta | Bloqueava a conta para todo mundo | Bloqueia a conta para navegadores desconhecidos; o aparelho não espera |
| Tentativa de login | Guardava o aparelho | Guarda o aparelho, o IP, a faixa de rede, a porta (IPv4) e o aparelho conhecido |
| Registro de atividade | Guardava o IP | Guarda o IP e a porta de origem (IPv4) |

A sessão já usava a regra nova desde antes, para ninguém ser deslogado a
cada atualização do navegador. O que mudou foi o identificador gravado, que
agora concorda com a sessão.

**O histórico antigo.** As linhas gravadas pela regra antiga podem ser
unificadas: para cada uma, o identificador é recalculado com os dados que
ela mesma guarda; as que chegam ao mesmo código viram uma só, e sessões,
tentativas, registro de atividade, aparelhos confiáveis e proibidos passam
a apontar para a que fica. Isso é feito uma vez por banco, pelo script
`API/scripts/unificar-aparelhos.js`, que roda primeiro em modo de simulação
e só grava quando mandado.

## 8. O aparelho conhecido: um segredo, e não uma descrição

Tudo o que está acima descreve o aparelho com dados que o navegador conta.
Serve para reconhecer, mas qualquer pessoa pode se apresentar com os mesmos
dados. Para uma regra em especial isso não basta.

**O problema.** O bloqueio por senhas erradas é da conta. Quem sabe o
e-mail de uma vendedora pode errar a senha dela 5 vezes a cada 15 minutos e
mantê-la sem conseguir entrar. A saída é deixar entrar "o navegador em que
ela já entrou". Só que aqui um erro de identificação abre a porta, em vez de
fechar: quem for tomado por conhecido escapa do bloqueio. O identificador do
aparelho, com ou sem a versão do navegador, não serve: os dados são comuns e
fáceis de adivinhar.

**A solução.** Depois de um login certo, o servidor sorteia um código longo
e o entrega ao navegador num cookie que as páginas não conseguem ler
(httpOnly). "Aparelho conhecido" passa a ser "quem apresenta esse código".
Ninguém adivinha um código sorteado, e dois celulares idênticos têm códigos
diferentes.

| | Identificador do aparelho | Código do aparelho conhecido |
|---|---|---|
| É feito de | Dados que o navegador informa | Um sorteio do servidor |
| Quem ataca consegue adivinhar | Sim | Não |
| Dois aparelhos iguais se confundem | Sim | Não |
| Some se a pessoa limpar os dados do navegador | Não | Sim |
| Serve para | Reconhecer e registrar | Decidir quem escapa do bloqueio por senhas erradas |

**Como o bloqueio ficou.** São dois contadores de erros por conta:

- **Navegadores desconhecidos.** 5 erros em 15 minutos bloqueiam a conta
  para todo navegador desconhecido, por 15 minutos. Quem apresenta um código
  conhecido da conta continua entrando, com a senha certa.
- **Cada código conhecido.** Os erros vindos de um código contam só para
  ele. 5 erros travam aquele código por 15 minutos; a conta e os outros
  navegadores conhecidos não são afetados.

Os erros de um contador não enchem o outro. É isso que impede as duas
coisas ao mesmo tempo: quem só sabe o e-mail não tranca a dona, e quem
roubou um código não ganha tentativas sem limite.

**O que o código não faz.** Não dispensa a senha nem a verificação em duas
etapas. Não vale contra bloqueio aplicado por uma administradora ou pela
detecção de ameaças, que são para todo mundo. Não identifica a pessoa para
nenhum outro fim.

**Como ele deixa de valer.** Trocar ou redefinir a senha revoga todos os
códigos da conta (quem trocou a própria senha, logada, recebe um novo na
hora). O código vence em 180 dias sem uso. Cada conta guarda no máximo 20;
o mais antigo sai. Apagar a conta apaga todos.

**O que fica no banco.** Só o resumo (hash) do código, por conta, com as
datas. Quem lê o banco não consegue usar o código. Aqui, ao contrário da
seção 3, o resumo protege de verdade, porque o que entra nele é um segredo
longo e sorteado.

**Limites.** Limpar os dados do navegador ou usar aba anônima faz a pessoa
voltar a ser "desconhecida", o que é seguro, mas tira a proteção dela
durante um ataque. Um código copiado de um aparelho roubado ou infectado
vale até a senha ser trocada. E o código não atravessa navegadores: quem
entra por dois precisa ter entrado certo nos dois.

**Uma armadilha vizinha, corrigida junto.** O sistema somava as senhas
erradas de uma conta contra qualquer pedido de quem estivesse logada nela.
A dona, navegando durante o ataque, podia ter o próprio IP bloqueado. Agora
as senhas erradas só são julgadas no próprio pedido de login, e as recusas
por "conta já bloqueada" não entram na soma.

## 9. A porta de origem do IPv4

Muitas operadoras, principalmente as de celular, fazem centenas de clientes
saírem para a internet pelo mesmo endereço IPv4 (a técnica se chama CGNAT).
Nesse caso o IP sozinho não aponta para ninguém. O que distingue um cliente
do outro, naquele instante, é a **porta de origem** da conexão. Com IP,
porta e hora, a operadora consegue dizer de quem era a conexão; sem a porta,
muitas vezes não consegue.

Por isso o registro de atividade e as tentativas de login guardam a porta
de origem quando o endereço é IPv4. No IPv6 cada cliente tem endereço
próprio, e a porta não é guardada.

**De onde vem a porta.** Se o navegador fala direto com o servidor, é a
porta da própria conexão. Se há um intermediário na frente (Cloudflare,
nginx), a conexão que o servidor enxerga é a do intermediário, e a porta
dela não diz nada. O intermediário precisa ser configurado para repassar a
porta do cliente num cabeçalho (`x-client-port`, ou o nome que estiver em
`CLIENT_PORT_HEADER`), sobrescrevendo qualquer valor que o cliente tenha
mandado. Sem essa configuração, a porta fica vazia. O cabeçalho só é lido
quando o pedido chegou por um intermediário em que o servidor confia.

**Para que serve e para que não serve.** É um dado de registro. Nenhuma
regra de bloqueio ou de limite usa a porta: ela muda a cada conexão.

## 10. Todo bloqueio guarda o porquê

Um bloqueio sem o motivo gravado não pode ser conferido, contestado nem
corrigido, e quem administra não consegue responder a "por que não consigo
entrar?". Por isso todo bloqueio guarda quatro coisas:

1. **A regra que disparou**, com nome fixo (por exemplo, senhas erradas).
2. **Os números do momento**: quantas tentativas, em quanto tempo, de
   quantos endereços e aparelhos.
3. **Quem decidiu**: o sistema sozinho, ou uma pessoa.
4. **As provas**: quais tentativas ou registros serviram de base.

| Bloqueio | Onde fica o motivo |
|---|---|
| IP bloqueado | `ip_block` (já guardava) |
| Ação automática | `auto_action_log` (já guardava) |
| Conta bloqueada | `usuario_lockout.reason` e `detalhes` |
| Aparelho proibido numa conta | `usuario_forbidden_device.reason` e `detalhes` |
| Aparelho proibido para todos | `forbidden_device.reason` e `detalhes` |
| Navegador conhecido travado | `usuario_aparelho_conhecido.bloqueado_em`, `bloqueado_motivo` e `bloqueado_detalhes` |

Quando é uma pessoa que bloqueia, pelo painel de Segurança, o motivo
escrito é obrigatório: a tela abre uma janela pedindo o texto, e o servidor
recusa o bloqueio sem ele. Vale para bloquear uma conta, proibir um aparelho
numa conta e proibir um aparelho para todos. E o campo nunca fica em branco:
se outra parte do sistema criar um bloqueio sem dizer por quê, fica gravado
exatamente isso, porque "ninguém disse por quê" também é uma informação.

**Dois cuidados.** O registro interno é completo, mas a mensagem mostrada a
quem foi bloqueado continua genérica ("muitas tentativas, tente mais
tarde"): dizer a quem ataca qual regra ele acionou ensina a contorná-la. E
o motivo é dado pessoal. A própria pessoa recebe, na exportação dos dados
da conta, a frase do motivo de cada bloqueio; os números e as provas ficam
com a administração, porque trazem endereços de quem tentou entrar.

No painel de Segurança, as tabelas de contas bloqueadas e de aparelhos
proibidos têm a coluna "Motivo"; tocar nela abre a regra, quem decidiu, os
números e as provas. Bloqueios anteriores a 28/11/2026 mostram só o que
havia.

## 11. O que ficou de fora, e por quê

**Técnicas mais invasivas de identificação** (desenhar numa área escondida
da tela para medir a placa de vídeo, listar fontes instaladas e outras).
Aumentam a precisão, mas coletam muito mais sobre a pessoa do que um site
de feira precisa, e os navegadores vêm bloqueando essas técnicas.

## 12. Perguntas para estudar

1. Por que o IP não entra no identificador, se ele é guardado? E por que,
   mesmo assim, ele entra na contagem quando o identificador é de várias
   contas?
2. Uma pessoa foi proibida num aparelho e voltou a entrar. Quais caminhos
   ela pode ter usado? Qual camada deveria pegá-la?
3. O sistema detecta um ataque vindo de "Chrome, Android, tela 360x800".
   Por que proibir esse identificador para todo mundo pode ser pior do que
   o ataque?
4. O que muda na resposta da pergunta 3 se o ataque vem de um identificador
   que nenhuma conta usa?
5. Uma checagem de segurança ficou meses sem funcionar e nenhum teste
   acusou, porque os testes trocavam as funções de verdade por dublês. Que
   tipo de teste teria pego o erro?
6. Guardar um resumo (SHA-256) do identificador protege a privacidade de
   quem usa o site? Por quê?
7. Por que o código do aparelho conhecido precisa ser sorteado, e não
   calculado a partir dos dados do aparelho? O que aconteceria se ele fosse
   o identificador da seção 3?
8. Por que os erros de senha vindos de um aparelho conhecido são contados
   à parte? O que quem rouba um código ganharia se não fossem?
9. O servidor está atrás de um intermediário. Por que gravar a porta da
   conexão que ele enxerga seria pior do que não gravar nada?
10. Por que gravar o motivo completo de um bloqueio, mas mostrar a quem foi
    bloqueado só uma mensagem genérica?
11. Que dado novo deixaria a identificação mais precisa? O que ele custaria
   em privacidade, e a quem?

## 13. Onde está no código

| O quê | Onde |
|---|---|
| Cálculo do identificador | `API/src/services/auth/sessionServiceSecure.ts` (`generateDeviceFingerprint`, `generateBindingFingerprint`, `normalizeUserAgent`, `normalizeScreenResolution`) |
| Gravação da linha do aparelho | `API/src/services/security/deviceDetailService.ts` |
| Proibições e a contagem de contas | `API/src/services/security/deviceSecurityService.ts` (`contasQueUsam`) |
| Proibição automática | `API/src/services/security/suspiciousActivityAutoActionService.ts` |
| Limite por aparelho nas rotas de entrada | `API/src/middleware/securityCheck.ts` |
| Padrões de ataque por aparelho | `API/src/services/security/threatDetection/detectors/AttackPatternDetector.ts` (`filtroDeRede`) |
| Faixa de rede de um IP | `API/src/utils/faixaDeRede.ts` (`faixaEstreita`) |
| Aparelho conhecido | `API/src/services/auth/aparelhoConhecidoService.ts` (tabela `usuario_aparelho_conhecido`) |
| Os dois contadores do bloqueio | `API/src/services/auth/loginAttemptService.ts` (`checkLockoutStatus`, `lockIfThresholdReached`) |
| Porta de origem | `API/src/utils/getClientIP.ts` (`getClientPort`) |
| Motivo dos bloqueios | `API/src/services/security/motivoBloqueio.ts`; no painel, `frontend/src/utils/motivoBloqueio.ts` |
| IP e faixa na tentativa de login | `API/src/services/auth/loginAttemptService.ts` (tabela `login_attempt`) |
| Proibição pelo painel | `API/src/controllers/accessGrant.controllers.ts` (`globalBlacklistDevice`) |
| Unificação do histórico | `API/src/services/security/deviceUnificacaoService.ts` |
| Testes | `API/tests/services/identificadorAparelho.test.ts`, `API/tests/services/aparelhoConhecido.test.ts` |
| O que o navegador envia | `frontend/src/utils/api.ts` (cabeçalho `x-device-info`) |
