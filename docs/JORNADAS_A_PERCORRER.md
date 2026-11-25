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
>
> Revisado em 2026-11-19: entrou a lista "O que falta percorrer"; C7 e F4
> voltaram (a mensalidade voltou, manual, na D93); os caminhos de B2, C1,
> C2, C4, C5, D7, D8, D10, D11 e F1 foram acertados com o que mudou desde
> outubro (D59, D90, D91, D92, D95); D1, D5, D6, E2 e E3 foram marcadas
> como parciais pelo que o diário registra. No mesmo dia, mais tarde: B3
> ganhou o registro do produto devolvido (quem vende registra, com foto, que
> o produto voltou).
>
> Revisado em 2026-11-25: entrou a F8 (convidar para o teste fechado, D100);
> C1, D5 e F1 ganharam o caminho com o teste fechado ligado; B3 já trazia o
> roteiro da devolução por item (D99) e B1 a exigência do nome (D96), os
> dois de 24/11 e ainda não percorridos no celular.
> No mesmo dia, mais tarde: entraram as **fases** (jornadas gerais, de 0 a
> 8), que costuram os trechos na ordem da vida real e passam a ser a ordem
> de trabalho.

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

## O que falta percorrer (em 2026-11-25)

Das 41 jornadas vivas, 12 estão percorridas e aprovadas (A1, A2, B1, B2,
C3, C4, C5, C6, D7, D11, F1, F3), 8 estão pela metade e 21 não foram
começadas. O teste fechado, só de convidados, começa em 11/04/2027
(D100). A ordem de trabalho agora é a das **fases** (seção seguinte); a
lista abaixo agrupa as mesmas jornadas por assunto:

1. **Pessoa comprando e vendendo (primeira onda).**
   - Aprovadas em 2026-11-24: A1, A2, B1, B2, C3, C4, C5, C6.
   - Não começadas: A3, C1, C2, C7 (mensalidade), F4 (conferir a
     mensalidade), F5, F7, F8 (convidar para o teste fechado; anda junto
     com C1).
   - Aprovadas, mas com trecho novo sem conferir no celular: B1 (o nome
     passou a ser exigido na compra, 24/11) e F1 (o "Pedir documento", de
     18/11).
2. **Repasse do grupo.**
   - Aprovadas em 2026-11-24: D7, D11.
   - Pela metade: D8 (o teste manual é anterior à regra nova, D90).
   - Não começadas: D9, D10.
3. **O resto do grupo.**
   - Pela metade: D1, D5, D6, E3 (andadas em outubro, com achados
     corrigidos; falta fechar do começo ao fim).
   - Não começadas: D2, D3, D4, D12, E4.
4. **Conta e pós-venda.** Não começadas: A4, A5, A6, B3 (inclui a
   devolução por item, de 24/11).
5. **Produção e finanças pessoais.** Pela metade: E2. Não começadas: E1,
   E5.
6. **Operadora.** Pela metade: F2 (falta o vínculo com a conta anterior),
   F6 (falta a unificação de espécies). Repetir a suspensão de F3.

As marcas "pela metade" de D1, D5, D6, E2 e E3 vêm do diário de bordo, não
de uma conferência com quem percorreu: confirmar até onde cada uma foi.

## Fases — as jornadas gerais (definidas em 2026-11-25)

As jornadas de A1 a F8 são trechos. Uma **fase** é um caminho inteiro que
uma pessoa faz de ponta a ponta, costurando vários trechos na ordem em que
acontecem na vida real. As fases são a ordem de trabalho: cada uma só
fecha quando todos os trechos dela estão `[x]` e a fase foi percorrida de
uma vez, no celular, sem pular etapa.

Uma jornada pode aparecer em mais de uma fase. Trecho já aprovado não
precisa ser refeito com o mesmo cuidado, mas é percorrido de novo dentro
da fase, porque é na emenda entre dois trechos que as coisas quebram.

| Fase | Jornada geral | Trechos | Estado |
|---|---|---|---|
| 0 | Quem usa: entrar e comprar | A1, A2, B1, B2 | `[x]` 2026-11-24 |
| 1 | Quem vende: de conta sem autorização, no teste fechado, até vender online | F8, C1, F1, A3, D1, D2, D3, D4, F2, D5, C2, D6, C7, A4 | `[ ]` próxima |
| 2 | Quem compra: comprar e depois se arrepender ou cancelar | B1, B2, B3 (com C3, C4, C5 do outro lado) | `[ ]` |
| 3 | Registrar uma produção | E1 (com E4 e E5) | `[ ]` |
| 4 | Administrar as finanças | E2, E3 | `[ ]` |
| 5 | Adicionar uma despesa | E2 (trecho dos gastos) | `[ ]` |
| 6 | Adicionar um ganho | E2 (trecho dos ganhos) | `[ ]` |
| 7 | Fazer os repasses | D7, D8, D9 | `[ ]` |
| 8 | Receber os repasses | D10 | `[ ]` |

### Fase 0 — Quem usa: entrar e comprar
**Estado:** `[x]` concluída em 2026-11-24.
**Roteiro:** chegar por um link e criar a conta (A1) ou entrar com o Google
(A2) → comprar (B1) → pagar, enviar o comprovante e acompanhar o pedido até
a entrega (B2).
**Ficou por conferir depois da aprovação:** o nome completo exigido no modal
de dados da primeira compra (B1, de 24/11). Entra na Fase 2.

### Fase 1 — Quem vende: do zero, no teste fechado, até vender online
**Quem:** uma conta nova, sem autorização para vender; a operadora do outro
lado, como moderação.
**Preparar:** ligar `MODO_TESTE_FECHADO=true` no `API/.env.docker` e recriar
o container (`docker compose up -d server`). Duas contas: a nova e a de
moderação. Uma terceira para ser a pessoa convidada ao grupo.
**Roteiro:**
1. **Porta fechada.** Com a conta nova, abrir "Quero vender" e as
   Configurações do perfil: aparece o aviso de fase de teste, sem
   formulário (F8).
2. **Convite.** Na moderação, aba Convites, convidar o e-mail da conta. A
   conta recarrega e o formulário aparece (F8).
3. **Pedir autorização para vender.** Preencher o que falta, enviar o
   documento e pedir (C1). Do outro lado, a moderação aprova; vale também
   pedir um documento que faltou e responder (F1).
4. **Arrumar o perfil.** Nome, @, foto, contatos e endereço (A3).
5. **Criar o grupo.** Nome, @, foto, contatos, endereço, cadastro fiscal,
   chave Pix, dia do repasse, área de entrega (D1). Criar grupo continua
   aberto mesmo sem convite.
6. **Convidar pessoas.** Chamar membros por @ ou e-mail, escolher as
   permissões, e cadastrar as pessoas sem conta (D2). Conferir o quadro de
   permissões e o "Pedir acesso" de quem não tem (D3).
7. **Identidade para agir pelo grupo.** Enviar o documento e esperar a
   aprovação (D4); a moderação aprova (F2).
8. **O grupo vira vendedor.** Nas Configurações do grupo aparece o aviso de
   fase de teste; a moderação convida o grupo pelo endereço dele (F8); a
   gestora pede a autorização de venda e a moderação aprova (D5).
9. **Cadastrar produtos.** Um anúncio em nome próprio (C2) e um pelo grupo,
   com a aprovação do anúncio (D6). O primeiro anúncio começa o mês de
   teste da mensalidade: conferir a caixa da Mensalidade (C7, só o começo;
   o pagamento em si fica com F4).
10. **Compartilhar para vender online.** Compartilhar o perfil da pessoa
    (A4) e a página do grupo (`/g/:slug`, fim da D1), abrir o link no
    WhatsApp, ver a prévia e abrir deslogada.
**Fecha quando:** uma pessoa de fora consegue abrir o link compartilhado e
ver os produtos à venda, e nenhum passo precisou de ajuda fora da tela.

### Fase 2 — Quem compra: comprar e depois se arrepender ou cancelar
**Quem:** compradora, com quem vende do outro lado (pessoa e grupo da
Fase 1).
**Roteiro:**
1. **Comprar de novo.** Com conta sem nome cadastrado, conferir que o modal
   pede o nome completo antes de pagar (B1).
2. **Cancelar antes de pagar.** Fazer um pedido e cancelar sem enviar
   comprovante (B2).
3. **Desistir antes da entrega.** Pedido pago, "Desistir da compra": é do
   pedido inteiro; quem vende devolve o dinheiro com comprovante (B3, com
   C3 do outro lado).
4. **Devolver depois da entrega, por item.** Pedido com vários itens,
   entregue (C4, C5): "Quero devolver" → marcar itens e quantidades → quem
   vende aceita com o comprovante. Os três casos da B3: 1 unidade de um
   item com 3; um item inteiro de um pedido com dois; tudo.
5. **Fechar o reembolso.** Confirmar o recebimento, ou "Não recebi"; quem
   vende registra o produto de volta, com foto (B3).
6. **Repetir numa venda de grupo**, para ver o repasse da produtora do item
   devolvido diminuir (B3, e prepara a Fase 7).
**Fecha quando:** os dois lados entendem, só pela tela, quanto volta, para
quem, e o que aconteceu com o frete.

### Fase 3 — Registrar uma produção
**Quem:** produtora, na lente pessoal e na do grupo.
**Roteiro:** cadastrar uma planta cultivada e um produto artesanal →
registrar plantio, colheita e fabricação, com data, quantidade e fotos
(E1) → ligar a produção a um anúncio da Fase 1 e ver a proveniência no
anúncio (E1 com C2) → olhar o risco ZARC da planta (E5) → compartilhar uma
planta com o grupo e devolver (E4).
**Fecha quando:** a produção registrada aparece no anúncio certo e nada da
lente pessoal vaza para a do grupo.

### Fase 4 — Administrar as finanças
**Quem:** produtora (as próprias) e quem cuida do financeiro do grupo.
**Roteiro:** abrir "Minhas finanças" depois das vendas das fases 1 e 2 →
ver um card por produto com vendas, gastos e saldo → resumo por período e
por espécie → horas e valor-hora → frete dos Correios como card próprio
(E2) → trocar para a lente do grupo, "Nossas finanças": ledger coletivo,
"De quem é" em cada anúncio, prestação de contas só com dinheiro; repetir
com quem só visualiza (E3).
**Fecha quando:** os números batem com os pedidos das fases 1 e 2,
incluindo a devolução parcial, e as duas lentes nunca se misturam.
As fases 5 e 6 são dois trechos desta, percorridos com mais cuidado.

### Fase 5 — Adicionar uma despesa
**Quem:** produtora; depois, quem gerencia o financeiro do grupo.
**Roteiro:** em "Minhas finanças", "+ gasto" no card de um produto → gasto
preso a uma atividade ou planta → lançamento manual (espécie, produto,
atividade avulsa) → editar e apagar → ver o saldo do card e o resumo do
período mudarem (E2). Repetir em "Nossas finanças" (E3).
**Conferir:** todo campo digitado tem botão "Salvar"; o gasto aparece no
card certo e no período certo; quem só visualiza não edita.
**Estado do trecho:** os gastos pessoais foram percorridos em 2026-10-29;
falta refazer junto com a fase e no grupo.

### Fase 6 — Adicionar um ganho
**Quem:** produtora; depois, quem gerencia o financeiro do grupo.
**Roteiro:** "+ ganho" no card de um produto (uma venda feita fora da
plataforma, por exemplo) → editar e apagar → ver ganho, gasto e saldo do
card e do resumo mudarem (E2). Conferir que as vendas feitas pela
plataforma entram sozinhas, sem lançar à mão, e que o quinhão recebido do
grupo não aparece como ganho pessoal (D7). Repetir em "Nossas finanças"
(E3).
**Conferir:** ganho manual e venda da plataforma não se somam em dobro; a
devolução parcial da Fase 2 diminui o ganho do produto.

### Fase 7 — Fazer os repasses
**Quem:** quem tem `financeiro / gerenciar` no grupo.
**Roteiro:** depois das vendas de grupo das fases 1 e 2, conferir em
Nossas Vendas quanto cabe a cada pessoa (D7) → `/repasses` → pendências
por pessoa → fechar o lote → QR Pix da pessoa → pagar e anexar o
comprovante: o lote já conta como pago (D8) → forçar um vencimento no
banco e viver a escada de avisos, a suspensão aos 15 dias e o desbloqueio
ao pagar (D9).
**Conferir:** o item devolvido na Fase 2 não entra no repasse; o repasse só
libera depois dos 7 dias do arrependimento.

### Fase 8 — Receber os repasses
**Quem:** produtora com conta, do outro lado da Fase 7.
**Roteiro:** aviso do repasse → Meus repasses → lote → ver o comprovante →
conferir no extrato → "Não recebi / comprovante inválido" num dos lotes
(volta a dever) → deixar outro lote encerrar no prazo de 15 dias (D10).
**Fecha quando:** a produtora sabe, só pela tela, quanto recebeu, de quais
vendas, e até quando pode reclamar.

### Jornadas fora das fases
Continuam valendo, sem fase por enquanto: A5 e A6 (apagar a conta e
voltar), C6 e D11 (já aprovadas), D12 (migrar de pessoa para grupo), F3
(outras moderações), F4 (conferir a mensalidade, junto com o resto da C7),
F5 (publicar termos e viver o reaceite), F6 (segurança e espécies) e F7
(avisos). Das necessárias para o teste de 11/04/2027, ficam de fora das
fases: F4, F5 e F7.

## Resumo

| # | Jornada | Persona | Estado |
|---|---|---|---|
| A1 | Entrar pela primeira vez | qualquer pessoa | `[x]` 2026-11-24: refeita do zero com conta nova, aprovada |
| A2 | Entrar com Google | qualquer pessoa | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| A3 | Editar o perfil pessoal | qualquer pessoa | `[ ]` |
| A4 | Procurar o próprio perfil e compartilhar | vendedora | `[ ]` |
| A5 | Apagar a conta e voltar dentro de 30 dias | qualquer pessoa | `[ ]` |
| A6 | Conta apagada há mais de 30 dias quer os dados de volta (mesmo CPF) | pessoa + moderação | `[ ]` |
| B1 | Comprar | comprador | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| B2 | Enviar o comprovante e acompanhar o pedido | comprador | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| B3 | Devolver, pedir reembolso, contestar, receber o produto de volta | comprador + vendedora | `[ ]` |
| C1 | Virar vendedora | vendedora avulsa | `[ ]` |
| C2 | Cadastrar produto | vendedora | `[ ]` |
| C3 | Receber o comprovante de pagamento | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C4 | Separar o produto | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C5 | Entregar o produto | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C6 | Verificar as próprias vendas | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C7 | Pagar a mensalidade (voltou na D93, 2026-11-18) | vendedora ou quem administra o grupo | `[ ]` |
| D1 | Criar o grupo e atualizar o perfil do grupo | gestora | `[~]` 2026-10-25, até o cadastro fiscal do grupo |
| D2 | Adicionar membros e pessoas do grupo | gestora | `[ ]` |
| D3 | Verificar membros e permissões | gestora e membro | `[ ]` |
| D4 | Enviar a identidade para agir pelo grupo | membro | `[ ]` |
| D5 | O grupo vira vendedor | gestora + moderação | `[~]` 2026-10-25/26, pedido de autorização |
| D6 | Anunciar pelo grupo e aprovar o anúncio | membro + aprovadora | `[~]` 2026-10-26, anunciar pelo grupo; estoque no teste manual |
| D7 | Verificar vendas do grupo e vendas próprias | gestora e produtora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| D8 | Fazer o repasse | financeiro do grupo | `[~]` teste manual anterior à D90; refazer |
| D9 | Mandar o repasse depois de um alerta | financeiro do grupo | `[ ]` |
| D10 | Verificar o repasse recebido | produtora | `[ ]` |
| D11 | Entregar pelo grupo | entregador do grupo | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| D12 | Começar como pessoa e migrar para o grupo depois de meses | representante + membro + moderação | `[ ]` roteiro e seed prontos (2026-10-24) |
| E1 | Adicionar plantio, colheita ou fabricação | produtora | `[ ]` |
| E2 | Verificar as próprias finanças | produtora | `[~]` 2026-10-29, gastos |
| E3 | Verificar as finanças do grupo | financeiro do grupo | `[~]` 2026-10-14 a 20 |
| E4 | Compartilhar uma planta com o grupo e devolver | produtora | `[ ]` |
| E5 | Olhar o risco ZARC | produtora | `[ ]` |
| E6 | ~~Cadastrar dicas de cultivo~~ | — | removida em 2026-10-12 (D63) |
| F1 | Aceitar que um perfil vire vendedor | moderação | `[x]` 2026-10-08 |
| F2 | Aceitar a identidade (e vincular a conta anterior) | moderação | `[~]` 2026-10-08, sem o vínculo (novo em 10/10) |
| F3 | As outras moderações | moderação | `[x]` 2026-10-08 |
| F4 | Conferir a mensalidade e dar cortesia (voltou na D93, 2026-11-18) | operadora | `[ ]` |
| F5 | Publicar termos e política e viver o reaceite | compliance + qualquer pessoa | `[ ]` |
| F6 | Painel de segurança e unificação de espécies | operadora | `[x]` 2026-10-08 (painel); `[ ]` espécies |
| F7 | Avisos: sino, push e e-mail | qualquer pessoa | `[ ]` |
| F8 | Convidar para o teste fechado (nova na D100, 2026-11-25) | moderação + pessoa e grupo convidados | `[ ]` |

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
**Estado:** `[x]` 2026-11-24: refeita do zero com uma conta nova (a de teste
foi apagada do banco antes) e aprovada. Primeira passada em 2026-10-05, do
link ao login (achados: logo morta, redirect perdido, produtos fora da
área), já corrigidos.

### A2 — Entrar com Google
**Quem:** pessoa que prefere não criar senha.
**Caminho:** `/login` → "Entrar com o Google" → popup → conta nova criada já
validada, ou conta existente reconhecida pelo e-mail → 2FA se ligado → aceite
dos termos → destino.
**Conferir:** o botão só aparece com `VITE_GOOGLE_CLIENT_ID`; e-mail não
verificado no Google é recusado; conta suspensa é recusada; a pessoa cria
senha depois em Segurança se quiser.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada. O ID do cliente no Google Cloud já existe (ver
`LOGIN_COM_GOOGLE.md`).

### A3 — Editar o perfil pessoal
**Quem:** qualquer pessoa logada.
**Caminho:** `/perfil` → subaba Configurações (a edição mora só ali; "Meu
perfil" é leitura) → nome de exibição e @ → foto → bio, site, gênero,
nascimento → WhatsApp e redes (cada um com público/privado) → endereços e
localização → horários de atendimento → segurança (senha, 2FA, aparelhos,
sessões).
**Conferir:** o padrão de contato é privado; marcar WhatsApp como público
muda a vitrine (pré-venda vai para o WhatsApp); o histórico de @ e de nome
fica; trocar o @ não quebra links antigos; a troca de senha derruba as
outras sessões; todo campo digitado tem botão "Salvar".
**Estado:** `[ ]`

### A4 — Procurar o próprio perfil e compartilhar
**Quem:** vendedora que quer mandar o link para clientes.
**Caminho:** subaba "Meu perfil" (exige @) → "Compartilhar"
→ folha nativa do celular ou copiar → abrir o link no WhatsApp e ver a prévia
(foto com a logo, título, preço) → abrir deslogada.
**Conferir:** o link compartilhado é sempre o público (`/u/@`), nunca o
endereço da aba (corrigido em 2026-11-18); perfil privado gera prévia só
com o @; produto excluído,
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
Desde 2026-11-22 a porta do carrinho pede também o nome de quem ainda não
tem (conta criada por e-mail); o servidor recusa o pedido sem nome.

Desde 2026-11-22 (D96) a porta do carrinho pede também o CPF de quem ainda
não informou, e o pedido mostra "CPF no pedido": conferir no repasse da
jornada.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### B2 — Enviar o comprovante e acompanhar o pedido
**Quem:** comprador.
**Caminho:** pedido no `/mercado` (aba de compras) → anexar comprovante (foto,
PDF, ou compartilhado do app do banco em `/comprovante-compartilhado`) → sino
e push "comprovante recebido" → vendedora confirma ou marca "Não confere" →
reenviar → 48 h sem novo comprovante cancela → conversa com quem vende pelo
WhatsApp (o chat interno saiu na D59) → linha do tempo até "entregue".
**Conferir:** o comprovante só é visível às partes; a recusa mostra o motivo;
a terceira recusa cancela; o texto dos avisos manda conferir o extrato e
nunca diz "pagamento confirmado"; o código Pix e o QR usados ficam num
bloco fechado acima do comprovante; a nota fiscal, quando anexada, aparece
(a plataforma não exige nota, só avisa, D51).
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### B3 — Devolver, pedir reembolso, contestar, receber o produto de volta
**Quem:** comprador, com a vendedora do outro lado.
**Caminho:** pedido entregue com item não perecível → "Pedir devolução"
dentro de 7 dias → vendedora aceita (ou 3 dias de silêncio aceitam) →
vendedora anexa o comprovante do reembolso → comprador confirma ou "Não
recebi" → 7 dias sem contestação encerra.
O produto de volta (2026-11-19): a vendedora (ou alguém do grupo) busca o
produto na casa de quem desistiu, ou a pessoa traz/posta de volta → no card
da venda, "Registrar que recebi o produto de volta" → foto do produto como
voltou, "volta à venda / não volta" e uma observação → aparece o bloco
"Produto devolvido" no card da venda e no da compra, e uma linha na linha
do tempo → comprador recebe o aviso no sino. Percorrer nas duas ordens:
registrar o produto antes do reembolso e depois dele.
Devolução por item (2026-11-24, D99): em pedido já entregue, "Quero
devolver" abre a lista dos itens → marcar o que volta e, em item com mais
de uma unidade, quantas → o modal mostra o valor a receber de volta →
vendedora vê no card o que volta e quanto reembolsar → aceita com o
comprovante. Percorrer três casos: devolver 1 unidade de um item com 3;
devolver um item inteiro de um pedido com dois itens; devolver tudo.
Conferir da devolução por item: perecível e item "não recebido" aparecem
desligados com o motivo; devolvendo parte, o pedido continua "entregue",
o item ganha a etiqueta "devolvido" nos dois cards, o frete fica com quem
vendeu e "Para onde vai o dinheiro" passa a somar só o que ficou;
devolvendo tudo (de uma vez ou em duas rodadas) o pedido fecha em
"reembolsado" e o frete volta; em venda de grupo, o repasse da produtora
do item devolvido diminui; o resumo do ano mostra o valor em "Devolvido";
antes da entrega não há lista, a desistência é do pedido inteiro.
**Conferir:** perecível não oferece devolução; o reembolso inclui o frete;
"Não recebi" avisa a vendedora e não muda o estado; compra por grupo com
CNPJ não oferece arrependimento.
Do produto de volta: o botão só aparece em pedido que chegou a ser entregue
(quem desistiu antes de receber não tem o que devolver); sem foto não
registra; registra uma vez só e some o botão; o estado do pedido não muda e
o reembolso não fica preso ao registro (o aceite automático de 3 dias
continua valendo); o estoque não volta sozinho, mesmo com "volta à venda":
é preciso repor no anúncio; na lente do grupo, quem gerencia os anúncios ou
a produtora do item consegue registrar, e a linha do tempo diz quem foi.
Ainda não existe na plataforma (fica para depois do lançamento): a coleta
como item de Entregas pendentes, as tentativas de coleta, o repasse de quem
foi buscar e o rastreio da devolução pelos Correios; por enquanto a busca é
combinada pelo WhatsApp.
**Estado:** `[ ]`

## C. Vender como pessoa

### C1 — Virar vendedora
**Quem:** produtora avulsa com conta.
**Caminho:** `/mercado` (aba de vendas) → "Quero vender" → cadastro fiscal
(CPF/CNPJ, IE, MEI) e perfil fiscal derivado → chave Pix → área de entrega e
taxa → documentos para a moderação → espera → aprovação (sino, e-mail) →
anunciar liberado.
Se a moderação pedir um documento que faltou (D95): aviso → "Quero vender"
mostra a mensagem → enviar a foto, com prévia → a solicitação volta à fila.
Com o teste fechado ligado (D100, `MODO_TESTE_FECHADO=true`): quem não foi
convidada vê o aviso de fase de teste no lugar do formulário; a moderação
convida pelo e-mail na aba Convites e o formulário volta a aparecer.
**Conferir:** a tela diz exatamente o que falta; o perfil fiscal explica
quando a lei pede nota (a plataforma não exige, só avisa); a chave Pix é a
própria; o texto "Quanto custa vender" fala da mensalidade e do mês de
teste, sem dizer que é gratuito.
**Estado:** `[ ]` (é a "vendedora do zero" anotada em 2026-10-08).

### C2 — Cadastrar produto
**Quem:** vendedora aprovada.
**Caminho:** `/mercado` → "Novo anúncio" → título, descrição, preço, unidade e
estoque por variante → fotos → perecível, Correios → proveniência (ligar a
plantio/colheita/fabricação, E1) → semente crioula pede autorização →
publicar → ver o próprio cartão na feirinha → pausar, ajustar estoque,
excluir e recuperar da lixeira.
**Conferir:** a imagem passa pela análise automática; cada ajuste vira
evento no histórico do anúncio; o anúncio aparece só na área de entrega; o
primeiro anúncio publicado começa o mês de teste da mensalidade (C7).
**Estado:** `[ ]`

### C3 — Receber o comprovante de pagamento
**Quem:** vendedora.
**Caminho:** push/sino "comprovante chegou" → pedido → ver o comprovante →
conferir o extrato do banco → "Confirmar pagamento recebido" (reversível) ou
"Não confere" com motivo → opcionalmente bloquear o comprador (D56).
**Conferir:** o aviso não afirma pagamento; a recusa registra e avisa; o
bloqueio cancela só os pendentes daquele par e abre denúncia.
Desde 2026-11-22 (D96) o card da venda mostra "CPF de quem comprou".
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C4 — Separar o produto
**Quem:** vendedora.
**Caminho:** Minhas Vendas → lista "Para colher e separar" no topo (soma os
itens dos pedidos pagos, por produto e unidade) → pedido pago → "Separado"
→ foto de conferência → "Conferido" → cada passo com autor e data; reverter
com motivo.
**Conferir:** estados fora de ordem são recusados; a foto fica no pedido para
as duas partes; pedido com comprovante sem baixa aparece à parte, como
"aguardando baixa — ainda não colher"; ao marcar "Separado" os itens saem
da lista; os filtros da tela não mudam a lista; o nome do produto abre o
anúncio. Em 2026-11-17 a lista só foi vista nos testes: falta vê-la na tela
com um pedido pago de verdade.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C5 — Entregar o produto
**Quem:** vendedora (ou entregador do grupo, D11).
**Caminho:** na cidade: "Entregue" → data de liberação (perecível: na hora;
senão 7 dias). Retirada: comprador busca → "Entregue". Correios: rastreio,
valor pago, recibo de postagem → "Postado". Nota fiscal quando exigida:
chave de 44 dígitos ou arquivo; o aviso não trava (D51). Quando a entrega
não acontece (D92): "Não consegui entregar" com o motivo → o pedido segue
na fila → quem comprou é avisada.
**Conferir:** o frete mostrado é o cobrado; o recibo fica visível ao
comprador; `entregue_sem_nota` fica registrado; a página `/ajuda/nota-fiscal`
explica; o card mostra quantas tentativas de entrega houve e lista todas,
e cada tentativa entra na história do pedido dos dois lados.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C6 — Verificar as próprias vendas
**Quem:** vendedora.
**Caminho:** `/mercado` (aba de vendas) → lista por estado → totais → filtro
por período → CSV de operações (quando for o caso).
**Conferir:** vendas pela lente pessoal nunca mostram as do grupo (D7); o
card mostra a data e a hora do pedido; com a mensalidade vencida ou
suspensa aparece o aviso com "Pagar agora" (C7).
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C7 — Pagar a mensalidade
A assinatura saiu em 2026-11-01 (D78) e a mensalidade voltou em 2026-11-18
(D93), manual: Pix e comprovante, sem provedor de pagamento.
**Quem:** vendedora em nome próprio, ou quem administra um grupo que vende.
Quem só compra não paga; o grupo da própria plataforma é isento.
**Caminho:** publicar o primeiro anúncio → começa o mês de teste → aviso 7
dias antes do vencimento (sino; tocar leva à caixa da Mensalidade) →
Configurações → Mensalidade (da pessoa ou do grupo) → QR e código Pix →
pagar no banco → anexar o comprovante (abre a prévia antes de enviar) →
espera a conferência (F4) → "pagamento confirmado" e mais um mês, contado
do fim do período atual. Recusado: ler o motivo e enviar de novo.
**Conferir:** em dia, o Pix fica escondido e a caixa diz quando volta a
aparecer; vencido, nada muda por 7 dias; depois os anúncios saem da
vitrine e não entram pedidos nem anúncios novos, mas pedidos feitos,
repasses, finanças e dados continuam; comprovante aguardando conferência
segura a suspensão; cada período abre mostrando o comprovante que o pagou;
no grupo, só quem administra vê o aviso e paga.
**Depende de:** os dois valores definidos e a chave Pix do grupo da
plataforma cadastrada (F4). Sem isso ninguém consegue pagar.
**Estado:** `[ ]` (em 2026-11-18 testada pela API e por testes de tela; as
telas não foram abertas no navegador).

## D. Grupo

### D1 — Criar o grupo e atualizar o perfil do grupo
**Quem:** quem vai gerir o coletivo.
**Caminho:** `/grupos` → "Novo grupo" → nome, @ do grupo, foto, bio →
`/grupos/:id` → contatos e endereço → cadastro fiscal do grupo e chave Pix →
dia do repasse (semanal/mensal) → área de entrega e taxa → `/g/:slug` como o
público vê.
**Conferir:** sem dia do repasse o grupo não anuncia; o histórico de nome e @
fica; quem criou não sai do grupo.
**Estado:** `[~]` 2026-10-25: andada até o cadastro fiscal do grupo, que não
salvava (corrigido). Falta fechar do começo ao fim, com `/g/:slug`.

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
Com o teste fechado ligado (D100): grupo não convidado vê o aviso de fase
de teste no lugar do botão de solicitar, nas Configurações do grupo; a
moderação convida o grupo pelo endereço dele (F8) e o botão volta.
**Conferir:** quem pede precisa estar identificada; a moderação vê os dados
antes de aprovar; com o teste fechado, o grupo sem convite continua
funcionando para todo o resto.
**Estado:** `[~]` 2026-10-25 e 26: pedido de autorização feito na jornada
"vender no grupo". Falta a volta inteira com a moderação do outro lado.

### D6 — Anunciar pelo grupo e aprovar o anúncio
**Quem:** membro com `produtos / gerenciar` e outra pessoa com `aprovar`.
**Caminho:** lente do grupo → novo anúncio com "de quem é" (pessoa do grupo)
→ fila de aprovação interna → aprovadora vê e aprova → cartão do grupo na
feirinha → estoque por unidade.
**Conferir:** quem gerencia não aprova o próprio anúncio; grupo com repasse
atrasado não anuncia nem aprova.
**Estado:** `[~]` 2026-10-20 e 26: anunciar pelo grupo com outra pessoa como
produtora (achados: o card mostrava quem publicou; "+ Anunciar produto"
não abria). Falta a aprovação por uma segunda pessoa. O estoque está em
`TESTE_MANUAL_ESTOQUE_DE_GRUPO.md`.

### D7 — Verificar vendas do grupo e vendas próprias
**Quem:** gestora e uma produtora do grupo.
**Caminho:** lente do grupo → Nossas Vendas → "Para colher e separar" com o
dropdown da produtora ("você", cada pessoa, "Todo o grupo") → "Por pessoa"
em Repasses (vendido, quinhão, pago, pendente; o "i" explica as colunas) →
trocar para a lente pessoal → só as vendas próprias.
**Conferir:** a partição é estrita; o quinhão nunca aparece em "Minhas
finanças".
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### D8 — Fazer o repasse
**Quem:** `financeiro / gerenciar`.
**Caminho:** `/repasses` → pendências por pessoa → fechar lote → QR Pix da
pessoa → pagar no banco → anexar comprovante → o lote já conta como pago
(D90, 2026-11-10: a produtora não precisa mais confirmar).
**Conferir:** registrar o pagamento e enviar o comprovante são um passo só;
o lote mostra "pago — comprovante anexado" ou "falta anexar o comprovante";
o código Pix e o QR usados ficam guardados no lote.
**Estado:** `[~]` `TESTE_MANUAL_REPASSES_DE_GRUPO.md`, feito antes da D90:
refazer com a regra nova.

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
**Caminho:** aviso do repasse → Meus repasses → lote → ver o comprovante →
conferir o extrato → se o dinheiro não chegou, "Não recebi / comprovante
inválido" (lote contestado, valor volta a dever). Não é preciso confirmar:
comprovante anexado já é pago (D90).
**Conferir:** o prazo para contestar é de 15 dias a partir do comprovante,
com a data-limite no lote e um aviso 5 dias antes (D91); encerrado, o lote
mostra "prazo para contestar encerrado" e nenhum botão; cada compra mostra
só os itens de quem recebe, com link para a venda; pessoa sem conta não
contesta pelo app; o grupo vê a contestação pela lente.
**Estado:** `[ ]`

### D11 — Entregar pelo grupo
**Quem:** membro com `entrega_local`, `entrega_correios` ou
`entrega_retirada`.
**Caminho:** lente do grupo → pedidos a entregar do tipo que ela pode →
marcar entregue/postado, ou "Não consegui entregar" com o motivo (D92) →
`gerenciar` vê o histórico com totais.
**Conferir:** quando quem tentou entregar não é quem vende, as duas recebem
o aviso da tentativa.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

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
**Estado:** `[~]` 2026-10-29: a parte de gastos foi percorrida (saiu o
vínculo de gasto com produção). Falta horas, resumo e frete.

### E3 — Verificar as finanças do grupo
**Quem:** `financeiro / visualizar` e `gerenciar`.
**Caminho:** lente do grupo → "Nossas finanças" → ledger coletivo → quem
gerencia edita qualquer linha; quem visualiza só lê.
**Conferir:** nunca mistura com a lente pessoal; cada anúncio do grupo
aparece com a dona certa ("De quem é"); a prestação de contas mostra só
dinheiro, sem horas (D89).
**Estado:** `[~]` 2026-10-14 a 20: percorrida com achados ("De quem é", um
card por produto, drawer por venda e por gasto). Falta repetir depois da
D89 e com quem só visualiza.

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
**Caminho:** `/moderacao` → vendedores → documentos → aprovar, rejeitar com
motivo ou "Pedir documento" (D95) → a pessoa é avisada → histórico e CSV.
**Estado:** `[x]` 2026-10-08. O "Pedir documento" é de 2026-11-18 e ainda
não foi percorrido (anda junto com C1). Com o teste fechado ligado (D100),
só chegam à fila os pedidos de quem foi convidado (F8).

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

### F4 — Conferir a mensalidade e dar cortesia
Voltou em 2026-11-18 (D93). O painel `/financeiro` não existe mais (D86).
**Quem:** quem tem a permissão de plataforma `mensalidades / gerenciar`
(desde 2026-11-23, D97; antes era `financeiro / gerenciar` no grupo da
plataforma).
**Caminho:** lente pessoal → aba Mensalidades, no topo, ao lado de Moderação
(a aba some sob a lente de qualquer grupo) →
definir os dois valores (pessoa e grupo), com Salvar → fila "para conferir"
→ abrir o comprovante → conferir o extrato → confirmar, ou recusar com o
motivo → o cliente é avisado → "Ver pagamentos" de um cliente (períodos e
comprovantes) → dar cortesia de 1 a 12 meses → as contas: quanto entrou,
quanto foi dispensado, quanto entraria por mês.
**Conferir:** conta comum não enxerga a aba nem as rotas; cada confirmação
vira um ganho no card "Mensalidades" das Finanças do grupo; teste e
cortesia não entram como ganho; a lista de clientes está em ordem
alfabética e tem busca; as filas vêm de 5 em 5.
**Antes de começar:** cadastrar a chave Pix do grupo da plataforma e os
dois valores.
**Estado:** `[ ]`

### F5 — Publicar termos e política e viver o reaceite
**Quem:** `compliance / gerenciar`, depois qualquer pessoa.
**Caminho:** `/admin/termos` → "Carregar texto redigido" → preencher os
colchetes → publicar → outra conta entra e cai em `/termos` → um clique
aceita os dois → `/privacidade` e `/termos-de-uso` mostram a versão
publicada → publicar de novo e ver os 30 dias de tolerância.
**Estado:** `[ ]`

### F6 — Painel de segurança e unificação de espécies
**Quem:** `seguranca`.
**Caminho:** `/seguranca` (alertas, histórico, logs, dispositivos, IPs,
contestações) → `/admin/plantas` (unificar duplicatas e desfazer).
**Estado:** `[x]` 2026-10-08 para o painel; `[ ]` para espécies.

### F7 — Avisos: sino, push e e-mail
**Quem:** qualquer pessoa, nas duas lentes.
**Caminho:** "Ativar avisos" → push chega com o app fechado (silêncio 21h às
7h) → toque abre a tela certa na lente certa → e-mail de aviso com link de
descadastro (`/avisos/descadastrar`) → sino continua.
**Estado:** `[ ]`

### F8 — Convidar para o teste fechado
**Quem:** `moderacao / gerenciar`, com uma pessoa e um grupo do outro lado.
Nova na D100 (2026-11-25).
**Preparar:** ligar `MODO_TESTE_FECHADO=true` no `API/.env.docker` e recriar
o container (`docker compose up -d server`).
**Caminho:** conta sem convite → "Quero vender" mostra o aviso de fase de
teste; em Configurações do perfil o interruptor de vendedor fica travado,
com o mesmo aviso → `/moderacao` → aba Convites → convidar a pessoa pelo
e-mail → a conta recarrega e o formulário aparece → segue a C1 até a
aprovação. Para o grupo: Configurações do grupo mostram o aviso → convidar
o grupo pelo endereço (o que vem depois de `/g/`) → o botão de solicitar
aparece → segue a D5. Por fim, tirar um convite e ver a porta fechar.
**Conferir:** a aba diz se o modo está ligado ou desligado no servidor; dá
para convidar um e-mail que ainda não tem conta ("ainda não criou a
conta") e ele passa a "já tem conta" depois do cadastro; e-mail com
maiúsculas casa com a conta; grupo que não existe é recusado com mensagem
clara; quem não foi convidado compra e cria grupo normalmente; quem já
estava aprovado ou com pedido em análise não é afetado; tirar o convite
não revoga uma aprovação; quem anuncia por um grupo convidado precisa do
próprio convite de pessoa; com a variável desligada, tudo volta a aparecer
para todo mundo.
**Estado:** `[ ]`
