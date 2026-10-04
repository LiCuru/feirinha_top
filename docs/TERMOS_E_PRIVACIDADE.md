# Termos de Uso e Política de Privacidade — rascunho para leitura

> Revisado em 2026-10-03: Termos 7.4 a 7.8 — repasse grupo→produtor é obrigação do grupo; a plataforma não recebe, não guarda, não garante; dia do repasse escolhido pelo grupo, 15 dias de tolerância, avisos por e-mail com descadastro (D53).
>
> Revisado em 2026-09-11: acrescentados login com Google, documento de identidade exigido para a lente de grupo, histórico de @username/@grupo, consulta de localidade de IP (ip-api.com) e o que sobrevive ao apagamento (registros de contrapartes e de grupo); aviso de que o seed ainda publica os textos antigos.

Este arquivo tem **três partes**:

1. Estas instruções (não fazem parte dos documentos — não cole no site).
2. TERMOS DE USO — o texto entre as linhas `>>> INÍCIO` e `<<< FIM`.
3. POLÍTICA DE PRIVACIDADE — idem.

**Como usar:** no site, os termos são exibidos como texto puro (a caixa preserva
quebras de linha, mas não interpreta markdown). Por isso o corpo dos documentos
está em texto simples, com títulos em MAIÚSCULAS e itens numerados — cole o
trecho entre `>>> INÍCIO` e `<<< FIM` no campo correspondente do AdminTermos,
sem os marcadores.

**Antes de publicar, preencha os campos entre colchetes** `[assim]`:
- `[seu nome completo]` — quem responde como controladora dos dados (você, pessoa
  física, já que ainda não há CNPJ).
- `[seu e-mail de contato]` — um canal real onde a pessoa fala com você sobre
  dados (pode ser o e-mail que você já usa; considere um dedicado depois).
- `[sua cidade]` / `[seu estado]` — para o foro/jurisdição.
- A data da versão está como 1º de setembro de 2026 — ajuste se publicar noutro dia.
- Atenção: `API/scripts/seed-security-data.ts` ainda popula as tabelas de termos e
  política com os textos ANTIGOS de `API/banco_de_dados/*.md`; publique este texto
  pelo AdminTermos (ou troque o seed) antes de abrir para gente de fora.

**Aviso honesto:** este é um rascunho que escrevi a partir do que o código faz de
verdade, não um parecer jurídico. Ele foi feito para o momento atual — um teste
gratuito, operado por você como pessoa física, focado no controle de finanças.
Quando a formalização de 2027 acontecer (CNPJ, revisão de um advogado), estes
documentos devem ser revisados por profissional. Dois pontos que decidi deixar
explícitos no texto porque são a verdade do sistema hoje, e você deve saber:

- Encerrar a conta agora **apaga de fato** os dados pessoais (nome, e-mail,
  contatos, documentos, chave Pix, dados fiscais), anonimizando a conta;
  registros de segurança/acesso são mantidos por tempo limitado, por legítimo
  interesse e exigência legal. A política reflete exatamente isso.
- Vários serviços externos recebem dados (armazenamento de imagens, e-mail,
  Cloudflare na frente, e — só se você usar venda/Pix/frete de verdade — Efí,
  Correios, etc.). Estão todos listados na política. No teste só-finanças, a
  maioria não chega a ser acionada, e o texto diz isso.

===============================================================================
TERMOS DE USO
===============================================================================

>>> INÍCIO — TERMOS DE USO

TERMOS DE USO — FEIRINHA DA ESQUINA
Versão de 1º de setembro de 2026.

Bem-vinda. A Feirinha da Esquina é um aplicativo em desenvolvimento. Leia estes
termos com calma: ao aceitar, você concorda com as regras abaixo. Se algo não
estiver claro, fale com a gente antes de aceitar (contato no item 12).

1. O QUE É ESTE APLICATIVO, E EM QUE FASE ELE ESTÁ
1.1. A Feirinha da Esquina é uma plataforma que reúne duas coisas: um gerenciador
     de finanças e produção para quem planta ou produz, e um espaço de anúncios
     que aproxima quem vende de quem compra na vizinhança.
1.2. NESTE MOMENTO o aplicativo está em FASE DE TESTE, gratuita, oferecida a um
     grupo pequeno de pessoas convidadas, com o objetivo principal de testar o
     controle de finanças e ouvir a opinião de quem usa. Não é um serviço
     comercial acabado.
1.3. Por estar em teste, o aplicativo pode apresentar erros, ficar fora do ar,
     mudar de funcionamento ou ter dados corrigidos ou reiniciados. Guardamos
     cópias de segurança, mas você não deve tratar o aplicativo como o único
     lugar onde suas informações importantes estão guardadas.

2. QUEM OPERA
2.1. O aplicativo é operado por [seu nome completo], pessoa física, ainda sem
     empresa constituída (sem CNPJ). Quando houver formalização, estes termos
     serão atualizados e você será avisada.
2.2. Contato: [seu e-mail de contato].

3. SUA CONTA
3.1. Para usar, você cria uma conta com um e-mail válido e uma senha, ou entra
     com a sua conta Google.
3.2. Você é responsável por manter sua senha em segredo e pelo que acontece na
     sua conta. Avise a gente se desconfiar de acesso indevido.
3.3. Você deve ter 18 anos ou mais para usar o aplicativo.
3.4. As informações que você cadastra devem ser verdadeiras e suas (ou que você
     tenha permissão de usar).

4. COMO VOCÊ DEVE USAR
4.1. Use o aplicativo de forma honesta e respeitosa com as outras pessoas.
4.2. É proibido: publicar conteúdo ilegal, ofensivo ou que não seja seu; anunciar
     o que você não pode vender; tentar invadir, sobrecarregar ou burlar o
     sistema; usar os dados de outras pessoas fora do propósito do aplicativo.
4.3. Se você anunciar produtos para venda, é responsável por cumprir a lei —
     inclusive as obrigações fiscais que se apliquem a você. O aplicativo oferece
     ferramentas (como registrar nota fiscal), mas a responsabilidade tributária
     sobre o que você vende é sua.

5. ANÚNCIOS, VENDAS E PAGAMENTOS
5.1. A Feirinha da Esquina APROXIMA quem vende de quem compra. Ela não é a
     vendedora dos produtos anunciados nem parte do negócio entre as pessoas.
5.2. No modo de pagamento manual por Pix, o dinheiro vai DIRETO de quem compra
     para quem vende. O aplicativo não recebe nem repassa o seu dinheiro nesse
     modo — ele apenas ajuda a organizar o combinado e a registrar o comprovante.
5.3. A qualidade, a entrega e o cumprimento do que foi combinado são
     responsabilidade de quem vende e de quem compra. Faça combinações claras.
5.4. DURANTE A FASE DE TESTE não há vendas reais nem cobrança de mensalidade: o
     uso é gratuito e voltado ao gerenciador de finanças. Qualquer função de
     venda serve apenas para experimentação, sem transação de dinheiro de verdade.

6. SEUS CONTEÚDOS E DADOS
6.1. O que você cadastra (suas finanças, seus anúncios, suas fotos, seus textos)
     continua sendo seu.
6.2. Você nos autoriza a armazenar e a exibir esse conteúdo dentro do aplicativo
     na medida necessária para ele funcionar (por exemplo, mostrar seu anúncio a
     quem procura, ou seu contato no seu perfil, quando você marca como público).
6.3. O tratamento dos seus dados pessoais é explicado na Política de Privacidade,
     que faz parte destes termos.

7. GRUPOS
7.1. O aplicativo permite agir "em nome de um grupo" (por exemplo, uma
     associação ou cooperativa), conforme permissões concedidas dentro do grupo.
7.2. Quem opera em nome de um grupo deve respeitar as regras internas do grupo e
     usar essa condição apenas para o que foi autorizado.
7.3. Para agir em nome de um grupo, o aplicativo exige que você envie um documento
     de identidade, que é conferido pela moderação (ver Política, item 3.5).
7.4. Nas vendas feitas em nome de um grupo, o dinheiro de quem compra vai DIRETO
     para a conta do grupo (ver item 5.2). A Feirinha da Esquina não recebe, não
     guarda e não repassa esses valores.
7.5. A divisão do que foi vendido entre o grupo e as pessoas que produziram (o
     "repasse") é um acordo interno do grupo, regido pelo estatuto e pelas regras
     do próprio grupo. O aplicativo apenas calcula o quinhão de cada pessoa a
     partir do que o grupo informou, registra o que foi pago e avisa quando há
     atraso. Quem deve o repasse é o grupo. A Feirinha da Esquina não garante,
     não adianta e não responde por esse pagamento.
7.6. O grupo escolhe, no aplicativo, o DIA DO REPASSE (toda semana ou todo mês).
     Cada venda do grupo vence no primeiro dia de repasse depois de liberada.
     Para dar transparência a quem produz, o aplicativo mostra a cada pessoa o
     que ela tem a receber e quando vence, pede que ela confirme quando o
     dinheiro chegar, avisa quem gere o grupo antes e depois do vencimento e,
     se um repasse ficar sem pagamento registrado por mais de 15 dias depois do
     vencimento, avisa a pessoa, quem gere o grupo e a moderação, e SUSPENDE as
     vendas do grupo no aplicativo até que a parcela vencida seja paga. Um
     comprovante que a pessoa marcar como inválido faz o valor voltar a contar
     como devido. Essas medidas são de organização e transparência: elas não
     transferem para a Feirinha da Esquina a obrigação de pagar nem a de cobrar.
7.7. Os avisos de repasse chegam pelo aplicativo, por notificação no aparelho (se
     você ativar) e por E-MAIL no endereço da sua conta. Cada e-mail traz um link
     para parar de receber e-mails dessa categoria; os avisos no aplicativo
     continuam. A tela de Repasses de cada grupo mostra, no "i", o dia do
     repasse, quem responde por ele e quando cada aviso é enviado.
7.8. Ao aceitar fazer parte de um grupo que vende pelo aplicativo, você declara
     que leu e entendeu os itens 7.4 a 7.7. Quem recebe acesso de gerenciar o
     financeiro de um grupo assume, perante o grupo, registrar o repasse no dia
     definido e anexar o comprovante.

8. DISPONIBILIDADE E "COMO ESTÁ"
8.1. O aplicativo é oferecido "como está", sem garantia de que estará sempre
     disponível, livre de erros ou adequado a um fim específico.
8.2. Por ser um teste gratuito operado por uma pessoa física, não há garantia de
     continuidade do serviço. Avisaremos com antecedência razoável se o teste for
     encerrado, e você poderá pedir uma cópia ou o apagamento dos seus dados.

9. LIMITE DE RESPONSABILIDADE
9.1. Na medida permitida por lei, a operadora não se responsabiliza por perdas
     decorrentes de indisponibilidade, erros do aplicativo, ou de negócios
     combinados entre usuárias e usuários.
9.2. Nada nestes termos afasta direitos que a lei garante a você como
     consumidora ou como titular de dados.

10. ENCERRAMENTO
10.1. Você pode parar de usar e encerrar sua conta quando quiser (item 5 da
      Política explica o que acontece com seus dados).
10.2. Podemos suspender ou encerrar o acesso de quem descumprir estes termos ou
      colocar em risco outras pessoas ou o sistema.

11. MUDANÇAS NOS TERMOS
11.1. Estes termos podem mudar conforme o aplicativo evolui. Quando a versão
      mudar de forma relevante, pediremos seu aceite novamente antes de continuar.

12. CONTATO E LEI APLICÁVEL
12.1. Dúvidas sobre estes termos: [seu e-mail de contato].
12.2. Aplica-se a lei brasileira. Fica eleito o foro de [sua cidade]/[seu estado],
      sem prejuízo de você poder recorrer ao foro do seu domicílio quando a lei
      assim permitir.

<<< FIM — TERMOS DE USO

===============================================================================
POLÍTICA DE PRIVACIDADE
===============================================================================

>>> INÍCIO — POLÍTICA DE PRIVACIDADE

POLÍTICA DE PRIVACIDADE — FEIRINHA DA ESQUINA
Versão de 1º de setembro de 2026.

Esta política explica, em linguagem simples, quais dados pessoais o aplicativo
coleta, por quê, com quem eles são compartilhados e quais são os seus direitos.
Ela segue a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).

1. QUEM É A CONTROLADORA DOS DADOS
1.1. Os dados são tratados por [seu nome completo], pessoa física, ainda sem
     empresa constituída (sem CNPJ), responsável por decidir como e por que seus
     dados são usados neste teste.
1.2. Para falar sobre seus dados (dúvidas, pedidos, reclamações): [seu e-mail de
     contato]. Responderemos no menor prazo possível.

2. EM QUE FASE ESTAMOS (IMPORTANTE)
2.1. O aplicativo está em teste gratuito, com um grupo pequeno de pessoas
     convidadas, focado no gerenciador de finanças. Muitas funções de venda,
     pagamento e entrega existem no aplicativo, mas SÓ tratam dados quando você
     de fato as usa — e, no teste, não há transações reais. Esta política
     descreve tanto o que é coletado agora quanto o que seria coletado se você
     usasse essas outras funções.

3. QUAIS DADOS COLETAMOS E POR QUÊ

3.1. DADOS DE CONTA (quando você se cadastra)
     - E-mail, senha (guardada como hash com segredo do servidor, nunca em texto
       legível), nome de usuário (@) e nome de exibição.
     - Se você entrar com o Google, recebemos do Google o seu e-mail, um
       identificador da sua conta Google e o seu nome; não recebemos senha.
     - Opcionais que você pode preencher: bio, site, gênero, data de nascimento,
       foto de perfil, horários de atendimento.
     Para quê: criar e manter sua conta, identificar você, permitir o login.
     Base legal: execução dos termos que você aceitou (o "contrato" de uso).

3.2. CONTATO E ENDEREÇO (se você preencher)
     - Telefone/WhatsApp, links de redes sociais, endereços (CEP, logradouro,
       cidade, estado e coordenadas de localização).
     - Cada um desses tem um controle "público/privado". O padrão é PRIVADO:
       nada aparece no seu perfil público a menos que VOCÊ marque como público.
     Para quê: montar seu perfil e, se você vender, permitir contato e entrega.
     Base legal: seu consentimento ao tornar público; execução dos termos.

3.3. DADOS DE SEGURANÇA E DO SEU DISPOSITIVO (coletados automaticamente)
     - Endereço IP e histórico de IPs da sua sessão; tipo de dispositivo,
       navegador e sistema; características técnicas (resolução de tela etc.);
       quando informado pelo navegador, um identificador do aparelho.
     - Registros de acesso: quais páginas/rotas você acessou, data, hora e
       resultado; tentativas de login; e sinais usados para detectar acessos
       suspeitos e proteger as contas.
     - Para avaliar um alerta de segurança, a operadora pode consultar a
       localidade aproximada (cidade/região) de um IP num serviço externo
       (ip-api.com); esse dado é visto só pela operadora.
     - Ao aceitar estes documentos, guardamos a data, o seu IP, o seu navegador e
       um "resumo" (hash) do texto que você aceitou — prova de que e o quê foi
       aceito.
     Para quê: segurança das contas, prevenção a fraude e abuso, e cumprimento de
     obrigações de registro.
     Base legal: legítimo interesse em manter o serviço seguro, e cumprimento de
     obrigação legal quanto a registros de acesso.

3.4. DADOS DO GERENCIADOR DE FINANÇAS E PRODUÇÃO (o que você lança)
     - Lançamentos de gastos e ganhos, quantidades e valores, descrições, datas,
       horas de trabalho, atividades de plantio/colheita/produção e fotos que
       você anexar. Podem incluir a localização de uma atividade, se você informar.
     Para quê: oferecer a você o controle das suas finanças e da sua produção.
     Base legal: execução dos termos; seu consentimento para dados de localização.

3.5. DADOS FISCAIS E DOCUMENTOS (somente se você usar as funções de venda)
     - CPF ou CNPJ, razão social, inscrição estadual, condição de MEI, perfil
       fiscal, chave Pix.
     - Documento de identidade, exigido para agir em nome de um grupo (e outros
       comprovantes que você envie para se habilitar como vendedora) — guardados
       em área de armazenamento privada, acessível apenas por pessoa autorizada;
       a moderação aprova ou rejeita, e o documento fica enquanto a conta existir.
     Para quê: saber quem age em nome de um grupo, permitir vender de forma
     regular e emitir/registrar nota fiscal.
     Base legal: execução dos termos e cumprimento de obrigações legais/fiscais.

3.6. DADOS DE COMPRA, VENDA E ENTREGA (somente se houver pedidos)
     - Itens, valores, endereço de entrega, método e valor do frete, código de
       rastreio, comprovantes de Pix, comprovantes de reembolso e de repasse,
       nota fiscal e mensagens trocadas no chat de um pedido.
     Para quê: organizar o pedido, a entrega e o registro do combinado.
     Base legal: execução dos termos.

4. COM QUEM COMPARTILHAMOS (SERVIÇOS QUE NOS APOIAM)
Não vendemos seus dados. Para funcionar, o aplicativo usa alguns serviços
externos, que recebem apenas o dado necessário para a tarefa deles. Alguns ficam
fora do Brasil (transferência internacional, permitida pela LGPD com as devidas
salvaguardas). São eles:
   - Armazenamento de imagens e arquivos (DigitalOcean Spaces ou Cloudflare R2):
     guarda suas fotos e documentos; os documentos e comprovantes ficam em área
     privada.
   - Cloudflare: fica "na frente" do aplicativo como camada de rede e segurança;
     recebe o seu IP e dados técnicos da conexão.
   - Envio de e-mail (Resend ou servidor de e-mail configurado): recebe o seu
     e-mail para enviar verificação, redefinição de senha e códigos de acesso.
   - Avisos no navegador (notificações push), se você ativar: o serviço de push
     do seu navegador recebe o endereço técnico para entregar o aviso.
Somente SE você usar as funções de venda/pagamento/entrega:
   - Efí (instituição de pagamento): para cobranças e repasses via Pix; no
     repasse com divisão, recebe CPF/CNPJ e dados da conta do favorecido.
   - Correios: recebe os CEPs de origem e destino e as dimensões para calcular o
     frete.
   - Consulta de CEP e mapa (ViaCEP, BrasilAPI, LocationIQ e serviços de solo e
     clima): recebem o CEP ou as coordenadas para completar endereço e
     informações da atividade.
Somente para a operadora avaliar alertas de segurança (se ligado na configuração):
   - ip-api.com: recebe um endereço IP e devolve a cidade/região aproximada.
   - Moderação de imagem (SightEngine): a imagem que você envia é analisada
     automaticamente antes de ser publicada, para barrar conteúdo impróprio.
Não usamos serviços de rastreamento publicitário (como pixels de anúncios).

5. POR QUANTO TEMPO GUARDAMOS, E COMO VOCÊ EXCLUI
5.1. Guardamos seus dados enquanto sua conta existir e pelo tempo necessário aos
     fins acima, ou por prazo que a lei exija (por exemplo, registros de acesso e
     de segurança são mantidos por um período para proteção contra fraude).
5.2. Muitas informações são mantidas em histórico (por exemplo, mudanças de nome,
     de nome de usuário (@), de nome de grupo ou de endereço) para manter a
     integridade dos registros.
5.3. Você pode ENCERRAR E APAGAR sua conta a qualquer momento, pelo próprio
     aplicativo (tela de perfil, "Apagar minha conta") ou pedindo pelo contato
     do item 1.2. Ao fazer isso, apagamos os
     seus dados pessoais: nome, e-mail, contatos, endereços, documentos que você
     enviou, chave Pix e dados fiscais são removidos, e a conta deixa de
     identificar você. Todas as sessões são encerradas.
5.4. Duas ressalvas honestas: (a) mantemos por um período limitado alguns
     registros de segurança e de acesso (como IP e data de acessos), para
     proteção contra fraude e por exigência legal — eles não são usados para
     outra finalidade; (b) informações que a lei nos obrigue a guardar (por
     exemplo, ligadas a uma venda com nota fiscal) são mantidas pelo prazo legal.
     Fora isso, seus dados pessoais são apagados. Registros que pertencem a
     outras pessoas ou a um grupo (por exemplo, uma venda de outra pessoa que
     cite você, ou o caixa de um grupo em que você lançou) continuam existindo,
     mostrando "Conta removida" no seu lugar; seus lançamentos pessoais de
     finanças são retirados.

6. SEUS DIREITOS (LGPD)
6.1. Você pode, a qualquer momento: confirmar se tratamos seus dados e acessá-los;
     corrigir dados incompletos ou errados; pedir a exclusão; pedir uma cópia
     (portabilidade); saber com quem compartilhamos; e retirar um consentimento
     que você tenha dado (sem afetar o que já foi feito antes).
6.2. A cópia dos seus dados (acesso e portabilidade) pode ser baixada a qualquer
     momento pelo próprio aplicativo, na tela de perfil ("Baixar meus dados"),
     em formato aberto (JSON). Para exercer qualquer outro direito, ou se
     preferir pedir a cópia por outro meio, fale conosco pelo contato do
     item 1.2.
6.3. Você também pode procurar a Autoridade Nacional de Proteção de Dados (ANPD)
     se entender que seus direitos não foram respeitados.

7. SEGURANÇA
7.1. Adotamos medidas para proteger seus dados: senhas cifradas, comunicação
     protegida, controle de acesso, área privada para documentos e comprovantes,
     e monitoramento contra acessos indevidos.
7.2. Nenhum sistema é 100% seguro. Se ocorrer um incidente que possa gerar risco
     a você, avisaremos e tomaremos as providências que a lei exige.

8. CRIANÇAS E ADOLESCENTES
8.1. O aplicativo é destinado a pessoas com 18 anos ou mais. Não coletamos
     intencionalmente dados de menores de idade.

9. MUDANÇAS NESTA POLÍTICA
9.1. Esta política pode ser atualizada conforme o aplicativo evolui. Quando mudar
     de forma relevante, pediremos seu aceite novamente antes de continuar.

10. CONTATO
10.1. Para qualquer assunto sobre seus dados: [seu e-mail de contato].

<<< FIM — POLÍTICA DE PRIVACIDADE
