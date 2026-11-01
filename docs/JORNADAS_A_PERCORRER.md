# Jornadas a percorrer — o QA andando pelo sistema

> Criado em 2026-10-10. Esta é a lista de referência do QA por jornadas: cada
> item é um caminho que uma pessoa de verdade faz no app, do começo ao fim,
> no aparelho de verdade. O método (D-QA, 2026-10-05): escolher uma jornada,
> andar por ela como a persona, e corrigir tudo que confunde ou quebra, na
> ordem em que aparece. O que está construído é "rascunho a lápis"; percorrer
> é "passar a limpo".
>
> A versão adversária das mesmas jornadas (a mesma pessoa querendo levar
> vantagem) está em `GUIA_RACIOCINIO_SEGURANCA.md`, seção 10. O estudo de
> cada fluxo está em `estudos/dominar_o_sistema/`.

## Como usar

- **Estado**: `[ ]` não percorrida · `[~]` parcial (diga até onde) · `[x]`
  percorrida, com a data. Atualize aqui no dia; o `DIARIO_DE_BORDO.md` conta
  o que mudou por causa dela.
- **Aparelho**: celular real e navegador do app (o do Instagram/WhatsApp
  também), não só o desktop. Os achados de 05/10 só apareceram no celular.
- **Duas contas**: quase toda jornada tem dois lados (quem vende e quem
  compra; gestora e produtora; pessoa e moderação). Use dois logins e
  alterne; anote o que cada lado vê do outro.
- **Dados de teste**: use o banco de desenvolvimento com o seed. Para pular
  esperas (carência de 30 dias, vencimento de repasse, prazo de contestação),
  recue a data no banco e dispare a varredura correspondente, como os testes
  automatizados fazem.

## Resumo

| # | Jornada | Persona | Estado |
|---|---|---|---|
| A1 | Entrar pela primeira vez | qualquer pessoa | `[~]` 2026-10-05, do link ao login |
| A2 | Entrar com Google | qualquer pessoa | `[ ]` (falta o ID do cliente no Google Cloud) |
| A3 | Editar o perfil pessoal | qualquer pessoa | `[ ]` |
| A4 | Procurar o próprio perfil e compartilhar | vendedora | `[ ]` |
| A5 | Apagar a conta e voltar dentro de 30 dias | qualquer pessoa | `[ ]` |
| A6 | Conta apagada há mais de 30 dias quer os dados de volta (mesmo CPF) | pessoa + moderação | `[ ]` |
| B1 | Comprar | comprador | `[~]` 2026-10-05/07, até o comprovante; celular pendente |
| B2 | Enviar o comprovante e acompanhar o pedido | comprador | `[ ]` |
| B3 | Devolver, pedir reembolso, contestar | comprador + vendedora | `[ ]` |
| C1 | Virar vendedora | vendedora avulsa | `[ ]` |
| C2 | Cadastrar produto | vendedora | `[ ]` |
| C3 | Receber o comprovante de pagamento | vendedora | `[ ]` |
| C4 | Separar o produto | vendedora | `[ ]` |
| C5 | Entregar o produto | vendedora | `[ ]` |
| C6 | Verificar as próprias vendas | vendedora | `[ ]` |
| C7 | ~~Fazer a assinatura~~ — saiu em D78 (2026-11-01): o serviço é gratuito | — | `—` |
| D1 | Criar o grupo e atualizar o perfil do grupo | gestora | `[ ]` |
| D2 | Adicionar membros e pessoas do grupo | gestora | `[ ]` |
| D3 | Verificar membros e permissões | gestora e membro | `[ ]` |
| D4 | Enviar a identidade para agir pelo grupo | membro | `[ ]` |
| D5 | O grupo vira vendedor | gestora + moderação | `[ ]` |
| D6 | Anunciar pelo grupo e aprovar o anúncio | membro + aprovadora | `[~]` estoque de grupo (teste manual) |
| D7 | Verificar vendas do grupo e vendas próprias | gestora e produtora | `[ ]` |
| D8 | Fazer o repasse | financeiro do grupo | `[~]` `TESTE_MANUAL_REPASSES_DE_GRUPO.md` |
| D9 | Mandar o repasse depois de um alerta | financeiro do grupo | `[ ]` |
| D10 | Verificar o repasse recebido | produtora | `[ ]` |
| D11 | Entregar pelo grupo | entregador do grupo | `[ ]` |
| D12 | Começar como pessoa e migrar para o grupo depois de meses | representante + membro + moderação | `[ ]` roteiro e seed prontos (2026-10-24) |
| E1 | Adicionar plantio, colheita ou fabricação | produtora | `[ ]` |
| E2 | Verificar as próprias finanças | produtora | `[ ]` |
| E3 | Verificar as finanças do grupo | financeiro do grupo | `[ ]` |
| E4 | Compartilhar uma planta com o grupo e devolver | produtora | `[ ]` |
| E5 | Olhar o risco ZARC | produtora | `[ ]` |
| E6 | ~~Cadastrar dicas de cultivo~~ | — | removida em 2026-10-12 (D63) |
| F1 | Aceitar que um perfil vire vendedor | moderação | `[x]` 2026-10-08 |
| F2 | Aceitar a identidade (e vincular a conta anterior) | moderação | `[~]` 2026-10-08, sem o vínculo (novo em 10/10) |
| F3 | As outras moderações | moderação | `[x]` 2026-10-08 |
| F4 | ~~Receber a assinatura do grupo ou da pessoa~~ — saiu em D78 (2026-11-01) | — | `—` |
| F5 | Publicar termos e política e viver o reaceite | compliance + qualquer pessoa | `[ ]` |
| F6 | Painel de segurança e unificação de espécies | operadora | `[x]` 2026-10-08 (painel); `[ ]` espécies |
| F7 | Avisos: sino, push e e-mail | qualquer pessoa | `[ ]` |

---

## A. Entrada e conta

### A1 — Entrar pela primeira vez
**Quem:** alguém que chegou por um link (Instagram, WhatsApp) sem conta.
**Caminho:** link de um anúncio ou vitrine (`/produto/:id`, `/u/:slug`,
`/g/:slug`) → "Entrar para comprar" → cadastro com e-mail e senha → e-mail de
confirmação → login → captcha → aceite dos Termos e da Política em um clique
(`/termos`) → volta ao destino que a trouxe.
**Conferir:** o destino sobrevive ao login; o e-mail de confirmação chega e o
link funciona no celular; a tela de aceite mostra os dois textos; o rodapé
do login leva às páginas públicas; a senha temporária força a troca.
**Estado:** `[~]` 2026-10-05, do link ao login (achados: logo morta, redirect
perdido, produtos fora da área). Falta repetir com a tela de aceite e o
cadastro novo depois dos textos publicados.

### A2 — Entrar com Google
**Quem:** pessoa que prefere não criar senha.
**Caminho:** `/login` → "Entrar com o Google" → popup → conta nova criada já
validada, ou conta existente reconhecida pelo e-mail → 2FA se ligado → aceite
dos termos → destino.
**Conferir:** o botão só aparece com `VITE_GOOGLE_CLIENT_ID`; e-mail não
verificado no Google é recusado; conta suspensa é recusada; a pessoa cria
senha depois em Segurança se quiser.
**Estado:** `[ ]` (depende de criar o ID do cliente no Google Cloud; ver
`LOGIN_COM_GOOGLE.md`).

### A3 — Editar o perfil pessoal
**Quem:** qualquer pessoa logada.
**Caminho:** `/perfil` → nome de exibição e @ → foto → bio, site, gênero,
nascimento → WhatsApp e redes (cada um com público/privado) → endereços e
localização → horários de atendimento → segurança (senha, 2FA, aparelhos,
sessões).
**Conferir:** o padrão de contato é privado; marcar WhatsApp como público
muda a vitrine (pré-venda vai para o WhatsApp); o histórico de @ e de nome
fica; trocar o @ não quebra links antigos; a troca de senha derruba as
outras sessões.
**Estado:** `[ ]`

### A4 — Procurar o próprio perfil e compartilhar
**Quem:** vendedora que quer mandar o link para clientes.
**Caminho:** `/perfil` → "Meu perfil" (exige @) → `/u/:slug` → "Compartilhar"
→ folha nativa do celular ou copiar → abrir o link no WhatsApp e ver a prévia
(foto com a logo, título, preço) → abrir deslogada.
**Conferir:** perfil privado gera prévia só com o @; produto excluído,
pausado ou de vendedora suspensa dá 404; o link abre no app e no navegador.
**Estado:** `[ ]`

### A5 — Apagar a conta e voltar dentro de 30 dias
**Quem:** qualquer pessoa.
**Caminho:** `/perfil` → "Apagar minha conta" → digitar APAGAR → desconectada
→ e-mail com a data → anúncios somem da vitrine → entrar de novo → tela
`/conta-em-exclusao` → "Manter minha conta" → tudo volta.
**Conferir:** nada além de ver, cancelar, baixar dados e sair responde na
carência (API devolve `ACCOUNT_DELETION_PENDING`); pedidos em andamento
seguem; "Baixar meus dados" funciona antes de apagar.
**Estado:** `[ ]`

### A6 — Conta apagada há mais de 30 dias quer os dados de volta
**Quem:** a mesma pessoa, refazendo a conta com o mesmo CPF (D57).
**Caminho:** A5 sem cancelar → forçar a carência (no banco,
`exclusao_solicitada_em` 31 dias atrás, depois
`ContaExclusaoService.executarPendentes()`) → conta nova → cadastro fiscal
com o mesmo CPF (passa, sem vínculo) → enviar documento de identidade →
**moderação**: fila de identidades mostra "bate com conta apagada", aprova,
"Vincular histórico" → **pessoa**: "Conta anterior" em `/perfil` e o bloco
`conta_anterior` em "Baixar meus dados" → **moderação**: "Histórico de
exclusão e recuperação" mostra a trilha.
**Conferir:** antes do vínculo a conta nova não vê nada da antiga; sem
identidade aprovada o vínculo é recusado; duas contas não recuperam a mesma;
o número do CPF não aparece na trilha.
**Estado:** `[ ]`

## B. Comprar

### B1 — Comprar
**Quem:** comprador da região.
**Caminho:** `/mercado` → escolher a cidade → prateleira → produto → carrinho
(vários vendedores) → endereço de entrega → frete (na cidade, retirada,
Correios) → "Finalizar com PIX" → um Pix por vendedor → QR e cópia-e-cola.
**Conferir:** perecível de quem não entrega na cidade sai do carrinho; o
pedido fica no carrinho até o comprovante (D55); reabrir e finalizar devolve
o mesmo Pix; compra em nome de grupo com CNPJ avisa "sem arrependimento".
**Estado:** `[~]` 2026-10-05 e 07, até o comprovante. Falta o celular inteiro
(carrinho → endereço → frete → Pix).

### B2 — Enviar o comprovante e acompanhar o pedido
**Quem:** comprador.
**Caminho:** pedido no `/mercado` (aba de compras) → anexar comprovante (foto,
PDF, ou compartilhado do app do banco em `/comprovante-compartilhado`) → sino
e push "comprovante recebido" → vendedora confirma ou marca "Não confere" →
reenviar → 48 h sem novo comprovante cancela → chat do pedido → linha do
tempo até "entregue".
**Conferir:** o comprovante só é visível às partes; a recusa mostra o motivo;
a terceira recusa cancela; o texto dos avisos manda conferir o extrato e
nunca diz "pagamento confirmado"; a nota fiscal aparece quando exigida.
**Estado:** `[ ]`

### B3 — Devolver, pedir reembolso, contestar
**Quem:** comprador, com a vendedora do outro lado.
**Caminho:** pedido entregue com item não perecível → "Pedir devolução"
dentro de 7 dias → vendedora aceita (ou 3 dias de silêncio aceitam) →
vendedora anexa o comprovante do reembolso → comprador confirma ou "Não
recebi" → 7 dias sem contestação encerra.
**Conferir:** perecível não oferece devolução; o reembolso inclui o frete;
"Não recebi" avisa a vendedora e não muda o estado; compra por grupo com
CNPJ não oferece arrependimento.
**Estado:** `[ ]`

## C. Vender como pessoa

### C1 — Virar vendedora
**Quem:** produtora avulsa com conta.
**Caminho:** `/mercado` (aba de vendas) → "Quero vender" → cadastro fiscal
(CPF/CNPJ, IE, MEI) e perfil fiscal derivado → chave Pix → área de entrega e
taxa → documentos para a moderação → espera → aprovação (sino, e-mail) →
anunciar liberado.
**Conferir:** a tela diz exatamente o que falta; o perfil fiscal explica o
que exige nota; a chave Pix é a própria; a cobrança de assinatura só aparece
com `COBRANCA_ATIVA`.
**Estado:** `[ ]` (é a "vendedora do zero" anotada em 2026-10-08).

### C2 — Cadastrar produto
**Quem:** vendedora aprovada.
**Caminho:** `/mercado` → "Novo anúncio" → título, descrição, preço, unidade e
estoque por variante → fotos → perecível, Correios → proveniência (ligar a
plantio/colheita/fabricação, E1) → semente crioula pede autorização →
publicar → ver o próprio cartão na feirinha → pausar, ajustar estoque,
excluir e recuperar da lixeira.
**Conferir:** a imagem passa pela análise automática; cada ajuste vira
evento no histórico do anúncio; o anúncio aparece só na área de entrega.
**Estado:** `[ ]`

### C3 — Receber o comprovante de pagamento
**Quem:** vendedora.
**Caminho:** push/sino "comprovante chegou" → pedido → ver o comprovante →
conferir o extrato do banco → "Confirmar pagamento recebido" (reversível) ou
"Não confere" com motivo → opcionalmente bloquear o comprador (D56).
**Conferir:** o aviso não afirma pagamento; a recusa registra e avisa; o
bloqueio cancela só os pendentes daquele par e abre denúncia.
**Estado:** `[ ]`

### C4 — Separar o produto
**Quem:** vendedora.
**Caminho:** pedido pago → "Separado" → foto de conferência → "Conferido" →
cada passo com autor e data; reverter com motivo.
**Conferir:** estados fora de ordem são recusados; a foto fica no pedido para
as duas partes.
**Estado:** `[ ]`

### C5 — Entregar o produto
**Quem:** vendedora (ou entregador do grupo, D11).
**Caminho:** na cidade: "Entregue" → data de liberação (perecível: na hora;
senão 7 dias). Retirada: comprador busca → "Entregue". Correios: rastreio,
valor pago, recibo de postagem → "Postado". Nota fiscal quando exigida:
chave de 44 dígitos ou arquivo; o aviso não trava (D51).
**Conferir:** o frete mostrado é o cobrado; o recibo fica visível ao
comprador; `entregue_sem_nota` fica registrado; a página `/ajuda/nota-fiscal`
explica.
**Estado:** `[ ]`

### C6 — Verificar as próprias vendas
**Quem:** vendedora.
**Caminho:** `/mercado` (aba de vendas) → lista por estado → totais → filtro
por período → CSV de operações (quando for o caso).
**Conferir:** vendas pela lente pessoal nunca mostram as do grupo (D7).
**Estado:** `[ ]`

### C7 — Fazer a assinatura (SAIU em D78, 2026-11-01 — histórico)
**Quem:** vendedora avulsa ou gestora de grupo, com `COBRANCA_ATIVA=true`.
**Caminho:** aviso de vencimento → tela de assinatura → plano por tamanho →
Pix manual à chave da plataforma → anexar comprovante → espera a conferência
(F4) → anunciar liberado.
**Conferir:** anúncio no ar nunca cai por vencimento; o piloto é cortesia e
diz isso.
**Estado:** `[ ]`

## D. Grupo

### D1 — Criar o grupo e atualizar o perfil do grupo
**Quem:** quem vai gerir o coletivo.
**Caminho:** `/grupos` → "Novo grupo" → nome, @ do grupo, foto, bio →
`/grupos/:id` → contatos e endereço → cadastro fiscal do grupo e chave Pix →
dia do repasse (semanal/mensal) → área de entrega e taxa → `/g/:slug` como o
público vê.
**Conferir:** sem dia do repasse o grupo não anuncia; o histórico de nome e @
fica; quem criou não sai do grupo.
**Estado:** `[ ]`

### D2 — Adicionar membros e pessoas do grupo
**Quem:** gestora (`perfil / gerenciar`).
**Caminho:** `/grupos/:id` (membros) → convidar por @ ou e-mail → escolher
grants (produção, produtos, financeiro, entregas, compras) → a pessoa aceita
→ "pessoas do grupo" sem conta (nome e Pix) → vincular uma pessoa a uma
conta depois.
**Conferir:** convite pendente não dá acesso; o convite com
`financeiro / gerenciar` diz o que a pessoa assume; remover uma pessoa exclui
os anúncios em nome dela com auditoria.
**Estado:** `[ ]`

### D3 — Verificar membros e permissões
**Quem:** gestora e um membro comum.
**Caminho:** quadro de membros → o que cada um pode → revogar e conceder →
como membro: abrir uma tela sem grant → painel "quem gerencia" → "Pedir
acesso" → a gestora recebe o aviso.
**Conferir:** nenhum botão aparece sem a permissão; `aprovar` não vem junto
com `gerenciar`; só quem criou concede `perfil / gerenciar`.
**Estado:** `[ ]`

### D4 — Enviar a identidade para agir pelo grupo
**Quem:** membro com algum grant.
**Caminho:** trocar para a lente do grupo → porta fechada (`IdentidadeGate`)
→ enviar foto ou PDF do documento → espera → aprovado (sino) → lente abre.
**Conferir:** o arquivo vai para o cofre privado; rejeição vem com motivo e
permite reenviar.
**Estado:** `[ ]`

### D5 — O grupo vira vendedor
**Quem:** gestora, com a moderação do outro lado (F1).
**Caminho:** pedir autorização de venda do grupo → documentos → moderação
aprova → cadastro fiscal do grupo completo → anunciar pelo grupo liberado.
**Estado:** `[ ]`

### D6 — Anunciar pelo grupo e aprovar o anúncio
**Quem:** membro com `produtos / gerenciar` e outra pessoa com `aprovar`.
**Caminho:** lente do grupo → novo anúncio com "de quem é" (pessoa do grupo)
→ fila de aprovação interna → aprovadora vê e aprova → cartão do grupo na
feirinha → estoque por unidade.
**Conferir:** quem gerencia não aprova o próprio anúncio; grupo com repasse
atrasado não anuncia nem aprova.
**Estado:** `[~]` `TESTE_MANUAL_ESTOQUE_DE_GRUPO.md`.

### D7 — Verificar vendas do grupo e vendas próprias
**Quem:** gestora e uma produtora do grupo.
**Caminho:** lente do grupo → vendas do grupo e "Repasses por pessoa"
(vendido, quinhão, confirmado, aguardando, pendente) → trocar para a lente
pessoal → só as vendas próprias.
**Conferir:** a partição é estrita; o quinhão nunca aparece em "Minhas
finanças".
**Estado:** `[ ]`

### D8 — Fazer o repasse
**Quem:** `financeiro / gerenciar`.
**Caminho:** `/repasses` → pendências por pessoa → fechar lote → QR Pix da
pessoa → pagar no banco → anexar comprovante → aguardar confirmação da
produtora (D10) → lote selado.
**Estado:** `[~]` `TESTE_MANUAL_REPASSES_DE_GRUPO.md`.

### D9 — Mandar o repasse depois de um alerta
**Quem:** `financeiro / gerenciar`.
**Caminho:** forçar o vencimento no banco → escada de avisos (2 dias antes,
no dia, 7 depois, 3 antes do bloqueio) por sino, push e e-mail → clicar no
e-mail abre o lote certo → pagar → aos 15 dias sem pagamento: grupo suspenso
como vendedor, anúncios somem, checkout recusa → pagar a parcela vencida →
desbloqueio.
**Conferir:** o "i" da tela de Repasses descreve exatamente os avisos que
saem; o link de descadastro desliga só aquela categoria.
**Estado:** `[ ]`

### D10 — Verificar o repasse recebido
**Quem:** produtora com conta.
**Caminho:** aviso "repasse a confirmar" → lote → ver comprovante → conferir
o extrato → confirmar ou "comprovante inválido" (lote contestado, valor
volta a dever) → lembretes aos 2 e 7 dias.
**Conferir:** pessoa sem conta não confirma (vale o comprovante); o grupo vê
a recusa pela lente.
**Estado:** `[ ]`

### D11 — Entregar pelo grupo
**Quem:** membro com `entrega_local`, `entrega_correios` ou
`entrega_retirada`.
**Caminho:** lente do grupo → pedidos a entregar do tipo que ela pode →
marcar entregue/postado → `gerenciar` vê o histórico com totais.
**Estado:** `[ ]`

### D12 — Começar como pessoa e migrar para o grupo depois de meses
**Quem:** a pessoa que representa um grupo e vendeu em nome próprio por
meses (Rosa), um futuro membro (Tião), o cliente de sempre (Pedro) e a
moderação.
**Caminho:** um ano de vendas, produção e horas como pessoa → criar o grupo
(D1), Pix, fiscal, dia do repasse, autorização de venda (D5) → convidar o
membro (D2) e ele enviar a identidade (D4) → na lente do grupo, "Trazer
minha produção e meus anúncios para o grupo" → ler o plano → migrar →
aprovar os anúncios (D6) → "De quem é" em cada card → vender pelo grupo e
fazer o repasse (D8, D10).
**Conferir:** o plano bate com o que existia; a avulsa não vai; os links
antigos `/u/:slug` e do anúncio que os clientes têm; os dois pedidos em
andamento no dia da migração; o que sobra em Minhas finanças da pessoa
(gastos, horas, R$/h); a avaliação do produto sobrevive; quem gerencia não
aprova o próprio anúncio migrado.
**Estado:** `[ ]` roteiro e dados prontos em
`ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md` (seed `seed-migracao-grupo.ts`,
2026-10-24).

## E. Produção e finanças

### E1 — Adicionar plantio, colheita ou fabricação
**Quem:** produtora (lente pessoal ou do grupo).
**Caminho:** `/plantas` → planta cultivada (espécie do autocomplete, nova ou
anônima; variedade; crioula) ou produto artesanal → atividade (plantio,
colheita, fabricação) com data, quantidade, fotos, origem → filtro de
período → `/atividades/:id`.
**Conferir:** atividade fora do período muda o filtro para "Tudo" com aviso;
ligar a um anúncio a torna pública; horas trabalhadas ficam fora da lente do
grupo.
**Estado:** `[ ]`

### E2 — Verificar as próprias finanças
**Quem:** produtora.
**Caminho:** `/gastos` → gasto preso a uma atividade ou planta → lançamento
manual (espécie, produto, atividade avulsa) → horas e valor-hora → resumo
por período e por espécie → frete dos Correios como card próprio.
**Estado:** `[ ]`

### E3 — Verificar as finanças do grupo
**Quem:** `financeiro / visualizar` e `gerenciar`.
**Caminho:** lente do grupo → "Nossas finanças" → ledger coletivo → quem
gerencia edita qualquer linha; quem visualiza só lê.
**Conferir:** nunca mistura com a lente pessoal.
**Estado:** `[ ]`

### E4 — Compartilhar uma planta com o grupo e devolver
**Quem:** quem cadastrou a planta.
**Caminho:** `/plantas` → "Compartilhar com grupo" → some da lente pessoal e
aparece na do grupo com o histórico → "Devolver".
**Estado:** `[ ]`

### E5 — Olhar o risco ZARC
**Quem:** produtora.
**Caminho:** `/zarc` → `/o-que-plantar` (lugar e data → culturas na janela)
→ `/risco-zarc-especie` (uma cultura ao longo do ano) → banner no detalhe da
atividade.
**Conferir:** sem chave do LocationIQ tudo degrada para "sem município"; o
app ainda não anexa localização à atividade, então o banner mostra isso.
**Estado:** `[ ]`

### E6 — ~~Cadastrar dicas de cultivo~~
Funcionalidade removida em 2026-10-12 (D63): dicas, revisor botânico,
discussão e o perfil da espécie saíram do sistema.

## F. Operadora

### F1 — Aceitar que um perfil vire vendedor
**Quem:** `moderacao / gerenciar`.
**Caminho:** `/moderacao` → vendedores → documentos → aprovar ou rejeitar com
motivo → a pessoa é avisada → histórico e CSV.
**Estado:** `[x]` 2026-10-08.

### F2 — Aceitar a identidade (e vincular a conta anterior)
**Quem:** moderação.
**Caminho:** `/moderacao` → identidades → ver o documento → aprovar ou
rejeitar com motivo → quando houver aviso "bate com conta apagada":
"Vincular histórico" só depois de aprovar → "Histórico de exclusão e
recuperação".
**Estado:** `[~]` 2026-10-08 sem o vínculo, que é de 2026-10-10 (A6).

### F3 — As outras moderações
**Quem:** moderação.
**Caminho:** grupos (autorização de venda) → sementes crioulas → denúncias
(procedente com suspensão, quarentena de compra ou aviso; improcedente) →
usuários (suspender com motivo, reverter) → repasses atrasados.
**Conferir:** conta suspensa não entra por senha nem por Google e perde as
sessões na hora; a quarentena libera.
**Estado:** `[x]` 2026-10-08 (modais de confirmação, CSV). Repetir a
suspensão depois de 2026-10-10.

### F4 — Receber a assinatura do grupo ou da pessoa (SAIU em D78, 2026-11-01 — histórico)
**Quem:** financeiro da plataforma.
**Caminho:** `/financeiro` → comprovantes de assinatura → conferir →
registrar pagamento (ou cortesia) → a pessoa vê a assinatura ativa.
**Estado:** `[ ]`

### F5 — Publicar termos e política e viver o reaceite
**Quem:** `compliance / gerenciar`, depois qualquer pessoa.
**Caminho:** `/admin/termos` → "Carregar texto redigido" → preencher os
colchetes → publicar → outra conta entra e cai em `/termos` → um clique
aceita os dois → `/privacidade` e `/termos-de-uso` mostram a versão
publicada → publicar de novo e ver os 30 dias de tolerância.
**Estado:** `[ ]`

### F6 — Painel de segurança e unificação de espécies
**Quem:** `seguranca`, `planta_admin`.
**Caminho:** `/seguranca` (alertas, histórico, logs, dispositivos, IPs,
contestações) → `/admin/plantas` (unificar duplicatas e desfazer).
**Estado:** `[x]` 2026-10-08 para o painel; `[ ]` para espécies.

### F7 — Avisos: sino, push e e-mail
**Quem:** qualquer pessoa, nas duas lentes.
**Caminho:** "Ativar avisos" → push chega com o app fechado (silêncio 21h às
7h) → toque abre a tela certa na lente certa → e-mail de aviso com link de
descadastro (`/avisos/descadastrar`) → sino continua.
**Estado:** `[ ]`
