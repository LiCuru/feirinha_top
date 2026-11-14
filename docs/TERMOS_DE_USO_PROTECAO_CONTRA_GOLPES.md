# Termos de Uso — o que precisa estar escrito para me proteger de golpes em TODOS os pagamentos

> HISTÓRICO (revisado 2026-09-11): este documento descreve o inventário de cláusulas anti-golpe para a revisão com advogado (2027) e o mecanismo de sistema atrás de cada uma; já feito: recusa de comprovante (D37), contestação de reembolso com E2E único (`REEMBOLSO_CONFIRMACAO_DIAS`), lotes de repasse com comprovante e rejeição, cadastro fiscal com histórico e snapshot no pedido, nota fiscal anexada pelo vendedor, documento de identidade aprovado pela moderação (lente de grupo), denúncia com motivo `golpe` + suspensão registrada (`usuario.banned` + `admin_action_log`), assinatura por Pix manual ao CNPJ da plataforma com comprovante (atrás de `COBRANCA_ATIVA`), rascunho de Termos/Política de fase de teste em `docs/TERMOS_E_PRIVACIDADE.md`; pendente: as cláusulas deste inventário ainda NÃO estão no rascunho (ele cobre só a fase de teste sem vendas reais), declaração do entregador, canal de atendimento com registro, prazo de retenção de comprovantes/E2E (não há poda; logs de segurança podam em 90 dias), reunião com advogado.

Notas de trabalho (2026-08-21) para a lista ToS/LGPD de 2027 (D17: consulta
com advogado antes do piloto). Não é texto final de contrato — é o inventário
do que o contrato **tem que dizer**, por que, e em qual mecanismo do sistema
cada cláusula se apoia. Escrever cláusula sem mecanismo por trás é convite a
briga; construir mecanismo sem cláusula é assumir responsabilidade de graça.

Tese central, em uma frase, que tem que aparecer logo no começo dos Termos:

> **A plataforma é um mural e um caderno, não um caixa.** Ela conecta, registra
> e organiza. O dinheiro anda entre comprador e vendedor (ou pelo PSP deles),
> nunca pela conta da plataforma — e a plataforma não verifica, não garante e
> não arbitra nenhum pagamento.

Tudo abaixo é desdobramento disso.

---

## 0. Premissas jurídicas que mudam o texto (confirmar com o advogado)

- **Marketplace × intermediário de pagamento.** Enquanto o Pix vai direto do
  comprador para o vendedor (modo manual, permanente por decisão — D-monetização),
  a plataforma não é instituição de pagamento e não deve se comportar como
  uma (não custodia, não garante, não estorna). Os Termos precisam dizer isso
  com todas as letras para não criar expectativa de "garantia do
  marketplace" que o CDC possa ler como promessa.
- **Responsabilidade solidária do CDC (art. 7º e 25).** Marketplaces grandes
  respondem solidariamente por vício/fraude do vendedor. A defesa que existe é
  mostrar que a plataforma: (a) não participa do pagamento, (b) não escolhe o
  vendedor, (c) dá ao consumidor meios efetivos de reclamar e identificar o
  vendedor. Os Termos sozinhos não afastam o CDC — mas **transparência +
  registro + canal de reclamação** é o que o Judiciário tem olhado. Por isso
  as cláusulas abaixo sempre vêm com "e o sistema registra/mostra X".
- **Marco Civil (art. 19).** Remoção de conteúdo/conta só por ordem judicial
  ou pelos Termos. Logo: os Termos têm que prever suspensão por indício de
  fraude **como cláusula contratual**, senão não posso suspender ninguém.
- **LGPD.** Comprovantes, extratos, E2E, nome do favorecido são dados
  pessoais (e financeiros). Base legal: execução de contrato + legítimo
  interesse para prevenção à fraude (art. 7º, IX e art. 10). Tem que estar na
  política de privacidade, com prazo de retenção.
- **Pessoa física × jurídica.** Vendedor pode ser PF (agricultor, artesão).
  Os Termos de vendedor precisam de cláusula "você é responsável pelos seus
  tributos" (D30: tax honesty), porque golpe fiscal contra o vendedor vira
  problema meu quando o vendedor diz "a plataforma disse que podia".
- **Cadastro fiscal e seu histórico (LGPD).** Desde 2026-08-22 (D38) o
  vendedor declara CNPJ / MEI / inscrição estadual e o sistema guarda cada
  versão em `cadastro_fiscal_historico` (append-only: o que ele declarou e
  quando). O pedido guarda um **snapshot** do perfil fiscal do vendedor e do
  documento do comprador (CPF/CNPJ) para saber se a nota era exigida. Base
  legal: cumprimento de obrigação legal (LC 214/2025 art. 22 —
  responsabilidade da plataforma quando o contribuinte não emite) + execução
  de contrato. Retenção: enquanto a conta existir + prazo fiscal (5 anos,
  CTN art. 173/174) — **[advogado]** confirmar prazo e redação na política de
  privacidade. O CSV fiscal do operador (CPF/CNPJ de todos) é tratamento em
  massa: cada download fica registrado (quem, quando).

---

## 1. Pagamento da compra (Pix manual — comprador → vendedor)

**Golpes a cobrir:** comprovante editado; comprovante de outro pedido; Pix
agendado e cancelado; Pix para chave parecida; "paguei, manda logo" por
pressão; comprador que some depois da recusa e prende o estoque.

**Cláusulas (vendedor):**
- O comprovante enviado pelo comprador é **declaração do comprador**, não
  confirmação da plataforma. Só o **extrato bancário do vendedor** confirma o
  recebimento. Despachar sem conferir o extrato é risco exclusivo do vendedor.
- O vendedor confirma o recebimento ("dar baixa") sob sua responsabilidade; a
  plataforma não tem como verificar e não verifica.
- O vendedor pode recusar um comprovante que não corresponda ao extrato
  (mecanismo D37). A recusa é registrada e visível ao comprador.
- Pedido com comprovante recusado e sem novo comprovante em N horas é
  cancelado automaticamente e o estoque liberado (D37, mecanismo 3). Não gera
  direito a indenização para nenhuma das partes.

**Cláusulas (comprador):**
- Enviar comprovante falso, alterado ou de outra transação é violação dos
  Termos e pode resultar em suspensão imediata, além das consequências
  legais (estelionato, art. 171 CP — citar sem ameaçar, só constar).
- Fornecer o identificador E2E do Pix é opcional, mas um E2E já usado em
  outro pedido é recusado automaticamente.
- A plataforma não intermedeia o dinheiro. Disputas sobre o pagamento em si
  (Pix enviado para chave errada, valor errado) são resolvidas **no banco do
  comprador (MED — Mecanismo Especial de Devolução)**, não na plataforma.

**Apoio no sistema:** histórico append-only de comprovantes; recusa com
motivo; E2E único; evento no histórico do pedido; aba no painel de
segurança. Texto das notificações em tom neutro ("confira o extrato"), nunca
"pagamento confirmado" antes da baixa.

**Retenção (LGPD):** comprovantes e E2E ficam pelo prazo prescricional de
consumo (5 anos, CDC art. 27) ou o que o advogado disser; depois, descarte.

---

## 2. Pagamento da compra (Pix manual direto ao vendedor — sem PSP)

> 2026-10-12 (D61): a integração com a Efí saiu do código. Esta seção
> cobria o pagamento por PSP (webhook, split); hoje não existe. O que vale
> está na §1 (comprovante e baixa pelo vendedor).

**Golpes a cobrir:** "paguei mas o site não atualizou" (engenharia social
sobre o vendedor); estorno via MED (Pix não tem chargeback, mas tem MED).

**Cláusulas:**
- A confirmação do pagamento é a **baixa do vendedor**, feita por quem vê o
  dinheiro na própria conta. Nenhum print, e-mail ou mensagem substitui o
  status no sistema; a plataforma não verifica comprovantes.
- MED/devolução iniciada pelo banco do comprador **depois** da entrega é
  disputa entre comprador e vendedor; a plataforma fornece os registros
  (pedido, entrega, fotos de conferência) a quem de direito mediante pedido.
- A plataforma não recebe, não retém e não repassa o dinheiro da venda.

**Apoio no sistema:** baixa com ator na auditoria (`compra_status_evento`),
histórico append-only dos comprovantes, recusa "não confere" com cancelamento
automático.

---

## 3. Repasse ao produtor (admin do grupo → produtor, lote manual)

**Golpes a cobrir:** admin que anexa comprovante falso do repasse; produtor
que diz que não recebeu depois de receber; admin que "confirma" no lugar do
produtor.

**Cláusulas (membros de grupo):**
- O rateio interno de uma venda em grupo é **acordo entre os membros**, fora
  da plataforma. A plataforma só registra quem repassou quanto a quem, com
  comprovante, e quem confirmou.
- O repasse conta como pago quando o grupo anexa o comprovante (D90,
  2026-11-10); o produtor favorecido não precisa confirmar. Só ele pode
  contestar: marcar o comprovante como inválido ou dizer que não recebeu
  (já construído) — aí o repasse deixa de contar como pago. A contestação
  do comprovante tem prazo de 15 dias (D91), já no item 9.6 dos Termos
  (versão de 10/11/2026, ainda não publicada).
- A plataforma não garante repasses, não adianta valores e não responde por
  inadimplência entre membros.
- Ao entrar num grupo, o membro aceita que o grupo (pela lente de grupo)
  enxerga seus lotes, contestações e recusas — isso é o que substitui
  arbitragem (D36/D37: visibilidade, não tribunal).

**Apoio no sistema:** `grupo_repasse_comprovante` append-only com rejeição,
permissões de grupo (PERMISSOES_DE_GRUPO.md), lente de grupo.

---

## 4. Reembolso (vendedor → comprador, por fora)

**Golpes a cobrir:** vendedor que anexa comprovante de reembolso que nunca
foi; comprador que recebe e diz que não; comprador que contesta para ganhar
o produto e o dinheiro.

**Cláusulas:**
- Reembolso é transferência direta do vendedor ao comprador; a plataforma
  não executa, não garante e não verifica.
- O comprador tem N dias (env, 7) para contestar "não recebi"; silêncio vale
  como recebido (D36). A contestação não devolve o pedido a nenhum estado
  anterior — é registro.
- Vendedor informa o E2E do Pix de reembolso; E2E reutilizado é recusado.
- Contestação persistente vai para banco (MED), consumidor.gov.br ou Procon.
  A plataforma entrega os registros a pedido das partes ou de autoridade.

**Apoio no sistema:** REEMBOLSO_CONTESTACAO.md inteiro.

---

## 5. Direito de arrependimento e devolução (CDC art. 49)

**Golpes a cobrir:** "arrependimento" depois de consumir perecível;
devolução de item trocado/danificado; pedir devolução e ficar com o
produto.

**Cláusulas (comprador):**
- Perecíveis não têm direito de arrependimento (o art. 49 não alcança
  produtos que se deterioram — confirmar redação com o advogado; há
  jurisprudência, mas não é letra de lei). O sistema libera o repasse
  imediatamente em pedido só de perecíveis **porque** não há prazo de
  arrependimento.
- Itens não perecíveis: 7 dias corridos da entrega; o reembolso depende da
  devolução do item no estado em que foi entregue.
- A foto de conferência tirada pelo vendedor antes do despacho é prova do
  estado do item. O comprador aceita que ela seja usada em disputa.
- `nao_entregue` reportado pelo comprador é registro, não decisão; o
  vendedor é notificado e pode contestar com comprovante de postagem/rastreio.
- Desistência **antes de receber** (pedido pago/separado/conferido) também
  vale dentro dos 7 dias, para item não perecível — o sistema cancela e o
  vendedor reembolsa (implementado 2026-08-22).
- **Compra em nome de grupo (CNPJ) não tem direito de arrependimento.** O
  art. 49 protege o consumidor (destinatário final, pessoa física); compra
  empresarial com nota em nome do CNPJ é relação B2B. A tela do checkout
  avisa antes de fechar; o pedido mostra "sem arrependimento"; devolução por
  vício/defeito continua. **[advogado]** redação da cláusula de compra
  empresarial e se o texto do modal "Você está comprando em nome do grupo"
  vale como declaração de representação (mandato) — ver
  `PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md` §E.

**Apoio no sistema:** `liberacao_prevista`, `devolucao_solicitada` +
auto-aceite, foto de conferência, `nao_entregue`, comprovante de postagem,
`produto_venda.perecivel`, `compra.grupo_comprador_id` (desliga o
arrependimento).

---

## 6. Frete e entrega

**Golpes a cobrir:** vendedor que cobra frete "estimado" e não posta; comprador
que diz que não recebeu entrega local; entregador do grupo que some com a
mercadoria.

**Cláusulas:**
- Frete exibido é o cobrado (nunca mais, FRETE_E_POSTAGEM.md); frete
  Correios por **estimativa** é assumido como estimativa e diferença é do
  vendedor, não do comprador.
- O comprovante de postagem (recibo dos Correios) é anexado pelo vendedor e
  fica disponível ao comprador; código de rastreio é a prova de envio.
- Entrega local pelo grupo (D31): quem entrega age por conta do grupo; o
  grupo responde pela entrega perante o comprador; a plataforma não é
  transportadora.
- Confirmação de entrega pelo comprador (ou pelo entregador com aceite do
  comprador) encerra a etapa; reportar não-entrega é possível por N dias
  depois.

### 6a. Entregador do grupo — risco de ação contra a plataforma (2026-08-23)

**Pergunta de origem:** "posso ser processada por um entregador contratado
por um grupo, sendo a dona do site?" Resposta honesta: posso ser
**acionada**; se prospera depende de quem parece ser o patrão (trabalhista)
e o fornecedor (consumidor/civil). Não sou advogada — isto é o mapa para a
reunião de 2027, não a resposta.

**Dois caminhos de ação:**

1. **Entregador → plataforma (trabalhista).** Tese: vínculo (CLT arts. 2º e
   3º) ou responsabilidade solidária/subsidiária por intermediar e organizar
   o trabalho. O que o juiz olha, pela jurisprudência dos apps: quem
   **escolhe** o entregador, quem **fixa o preço** da entrega, quem
   **dirige** (atribui pedidos, cobra prazo, pune), quem **paga**.
2. **Comprador ou terceiro (atropelado) → plataforma (CDC arts. 7º e 14;
   CC arts. 932/933).** A cadeia de fornecimento responde solidariamente;
   marketplaces já foram condenados quando aparecem como parte da venda. O
   que protege é ser **visivelmente intermediária**, com direito de regresso
   contra o grupo.

**Como o desenho atual já ajuda (manter assim):**
- O grupo decide quem tem o grant `entregar` (PERMISSOES_DE_GRUPO.md); a
  plataforma não escala ninguém, não há exclusividade, meta, nem penalidade.
- O frete `local` vai ao **grupo**, nunca ao entregador
  (FRETE_E_POSTAGEM.md §3); o "a receber por entregador" do Histórico é
  **informativo** — quem acerta com o entregador é o grupo. **Não mudar
  isso**: a plataforma pagar o entregador direto é o que mais a aproxima de
  "quem paga".
- O valor da entrega local é campo do vendedor/grupo, não tarifa da
  plataforma.
- O registro de "quem entregou" (evento `entregar` com ator) é a prova do
  papel de cada um.

**Cláusulas a redigir:**
- O entregador é **escolhido, dirigido e pago pelo grupo**; a plataforma só
  registra a entrega e quem a fez. A plataforma não é transportadora nem
  intermediária de trabalho.
- A plataforma **não fixa** valor de entrega; o grupo define e o grupo recebe.
- No termo de adesão do grupo: o grupo declara que o entregador é **membro do
  grupo** ou está **formalizado** (MEI de entregas, CNAE 5320-2/02 ou
  53.20-2/01) e que responde por ele perante comprador e terceiros; recomenda
  seguro de acidentes pessoais quando formal.
- Nunca prometer "entrega garantida" / "entregadores verificados" (§9).

**Como "exigir formalização do entregador" funcionaria na prática** — a
plataforma **não consegue fiscalizar** vínculo de ninguém, então a exigência
é contratual e declaratória, com um mínimo de registro:
- *Termo de adesão do grupo* (assinado por quem tem `perfil / gerenciar`):
  cláusula de que todo entregador é membro ou MEI, e que o grupo responde.
- *Declaração por entregador* na concessão do grant `entregar`: um aceite
  ("entrego por conta do grupo X; não há vínculo com a plataforma") e,
  opcional, o CNPJ do MEI — guardado como dado do grupo, não validado pela
  plataforma (só formato). Produto pequeno: uma tela de aceite + um campo.
- *O que NÃO fazer*: validar o MEI na Receita, pedir documento do veículo,
  checar habilitação — cada conferência vira "a plataforma verificou", isto
  é, responsabilidade. Registrar a declaração basta; verificar é do grupo.
- *Limite honesto*: um MEI que entrega todo dia só para um grupo, com
  horário e ordem do grupo, é empregado do grupo de qualquer jeito — a
  formalização protege a plataforma (mostra quem contrata), não o grupo.
  Dizer isso ao grupo é parte do trabalho relacional, não do ToS.

**Decisão em aberto (levar ao advogado):** o "a receber por entregador" deve
continuar no Histórico de entregas (informativo) ou sair, para nem parecer
folha de pagamento? Hoje fica, porque é o grupo quem lê.

---

## 7. Assinatura da plataforma (grupo/artesão → plataforma) — único dinheiro que chega a mim

**Golpes a cobrir:** estorno de assinatura depois de usar o mês;
"não autorizei"; pedido de reembolso retroativo; uso gratuito prolongado com
conta nova a cada mês.

**Cláusulas:**
- Mensalidade pré-paga, sem reembolso proporcional por cancelamento no meio
  do ciclo (permitido para PJ; para PF assinante, o art. 49 se aplica aos 7
  primeiros dias **da primeira contratação** — prever reembolso só nesse caso).
- Aviso de reajuste com 3 meses (D35) — está nos Termos, não só no site.
- Inadimplência: N dias de carência, depois conta de vendedor passa a
  somente-leitura (nunca apaga dados; LGPD e boa-fé). Nunca bloqueia o
  **comprador** por dívida do vendedor.
- Piloto gratuito com preço anunciado: os Termos dizem explicitamente que a
  gratuidade é temporária e a data/condição de fim é comunicada com 3 meses.
- Faturamento por CNPJ da plataforma com NF (D30 — honestidade fiscal); sem
  CNPJ, não há assinatura paga. Ponto.

---

## 8. Cláusulas transversais (valem para todos os itens acima)

- **Sem garantia de pagamento, sem custódia, sem arbitragem.** Repetir nas
  seções, não só no preâmbulo.
- **Registro como serviço.** A plataforma se compromete a guardar e
  disponibilizar às partes os registros de cada pedido (eventos, comprovantes,
  recusas, contestações, fotos) pelo prazo X. Isso é o que eu **ofereço** no
  lugar de garantia — e é o que protege o usuário honesto.
- [Revisão 2026-09-11: existe hoje: denúncia (`denuncia`, motivo `golpe`) → fila da moderação → `UsuarioSuspensaoService` (suspensão manual com motivo, reversível; bloqueia login e esconde anúncios). Sem gatilho automático.]
- [Revisão 2026-10-07 (D56): agora existe o gatilho automático reversível — **quarentena de compra** (2+ vendedores distintos recusam comprovantes em 30 dias → não fecha pedido novo, pedidos presos cancelados, alerta no painel de segurança, moderação libera ou suspende); **terceira recusa cancela** o pedido; o teto de pedidos pendentes conta também os com comprovante; **suspensão cancela os pedidos pendentes**; o **vendedor bloqueia o comprador** na recusa (cancela só pendentes do par, abre denúncia); a denúncia leva o `compra_id` e a moderação abre os comprovantes com registro em `admin_action_log`. Cláusula 3.10 entrou em `termos_de_uso.md` (falta publicar em /admin/termos).]
- **Suspensão por indício.** A plataforma pode suspender (não excluir) conta
  com padrão de comprovantes recusados, contestações ou denúncias, mediante
  aviso e com direito a resposta. Critérios gerais nos Termos; números
  (quantos, em quanto tempo) ficam **fora** dos Termos para não virar manual
  do golpista.
- **Dever de conferência.** Cada parte confere o que só ela consegue
  conferir: vendedor confere extrato; comprador confere E2E/extrato e
  produto na entrega; produtor confere repasse. Quem não confere assume o
  risco.
- **Canal de reclamação.** E-mail/formulário com prazo de resposta (CDC exige
  meio efetivo). Marcar que a plataforma **encaminha**, não **decide**.
- **Cooperação com autoridades.** Dados são fornecidos mediante ordem
  judicial ou requisição legal; entre as partes, mediante pedido fundamentado
  (privacidade do outro lado).
- **Reputação é ganha, não comprada (D-monetização).** Deixar claro que
  badges/teto de preço derivam de histórico e não são vendidos — fecha a
  porta a "pagar para parecer confiável".
- [Revisão 2026-09-11: identificação hoje = cadastro fiscal obrigatório para vender (`FiscalService.exigirCadastro`: CPF/CNPJ/IE com dígito verificador) + documento de identidade aprovado para a lente de grupo. Titularidade da chave Pix continua não conferida.]
- **Conta única por pessoa; identificação do vendedor.** Vendedor fornece
  nome, CPF/CNPJ e chave Pix própria (favorecido = vendedor). Chave Pix de
  terceiro é violação — corta o golpe do "laranja".
- **Idioma e foro.** Português, foro da comarca da plataforma para PJ; para
  consumidor, foro do domicílio dele (CDC, não dá para afastar).

---

## 9. Coisas que os Termos NÃO devem prometer (porque eu não consigo cumprir)

- "Verificamos todos os vendedores" / "pagamento 100% seguro" / "garantia de
  entrega" — qualquer uma dessas vira responsabilidade solidária automática.
- Prazos de resposta a disputa que dependam de mim julgar mérito.
- Que o comprovante/E2E "comprova" algo — ele **registra**.
- Que dados são apagados imediatamente a pedido — há prazo de guarda por
  obrigação legal; a política de privacidade explica.

---

## 10. Pendências para a reunião com o advogado (Q4 2026, D17)

1. Redação da cláusula "não é intermediário de pagamento" que não pareça
   fuga de responsabilidade — e se, mesmo assim, a solidariedade do CDC
   alcança uma plataforma de assinatura sem comissão.
2. Perecíveis e art. 49: citar jurisprudência ou redigir como política
   própria de devolução?
3. Base legal LGPD para guardar E2E/comprovantes após o pedido encerrar, e
   por quanto tempo.
4. Suspensão por indício: o que o Marco Civil exige de aviso/contraditório.
5. Assinatura PF (artesão) e o art. 49 na renovação.
6. Se vale incluir cláusula de **mediação** (consumidor.gov.br como etapa
   prévia) — não pode impedir ação, mas pode organizar.
7. Chave Pix de terceiro: proibir nos Termos basta, ou precisa conferir
   titularidade (o que hoje não existe)?
8. Entregador do grupo (§6a): a cláusula "escolhido, dirigido e pago pelo
   grupo" + declaração de MEI/membro afasta a solidariedade trabalhista? O
   "a receber por entregador" informativo atrapalha? Seguro obrigatório ou
   recomendado?

Documentos-fonte: PAGAMENTO_MANUAL.md · REEMBOLSO_CONTESTACAO.md ·
COMPROVANTE_PIX_RECUSA.md · FRETE_E_POSTAGEM.md · MONETIZACAO.md ·
PERMISSOES_DE_GRUPO.md · NOTA_FISCAL.md · DECISION_LOG (D17, D30, D31,
D35, D36, D37).
