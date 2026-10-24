# Roteiro — um grupo que começou como pessoa e migra para o grupo (D12)

> Criado em 2026-10-24. Pergunta da operadora: "dá para servir um grupo que
> começa usando o perfil individual e migra depois para o perfil de grupo?"
> Resposta curta: dá, e a migração de 2026-10-23 existe para isso. Mas ninguém
> andou nela de ponta a ponta ainda — este roteiro é esse percurso. A ponte,
> na prática, vai durar **meses, talvez um ano**: por isso o cenário é de uma
> pessoa com um ano de histórico, não de uma conta recém-criada.
>
> Método: o de `JORNADAS_A_PERCORRER.md` — andar como a persona, no celular,
> anotar o que confunde ou quebra na ordem em que aparece.

## As personas

| Quem | Login | O que é |
|---|---|---|
| **Rosa do Sítio** | `rosa.representante@migracao.example.com` · `Senha123!` · `@rosa-do-sitio` | A pessoa que "representa" o grupo. Vendeu em nome próprio o ano inteiro. Vendedora aprovada, identidade aprovada, Pix, endereço em Londrina. |
| **Tião Membro** | `tiao.membro@migracao.example.com` · `Senha123!` · `@tiao-membro` | Planta com a Rosa. Só a conta: sem grupo, sem identidade enviada. |
| **Pedro Comprador** | `pedro.buyer@example.com` · `Senha123!` | O cliente de sempre (Londrina). Já comprou da Rosa quatro vezes. |
| **Você** | sua conta de operadora | Moderação (`/moderacao`): aprova a autorização de venda do grupo e a identidade do Tião. |

## O que já está no banco (o "antes")

Semeado por `API/scripts/seed-migracao-grupo.ts` — rode de novo quando quiser
voltar ao início (ele não duplica nada; para recomeçar do zero, apague as
contas da Rosa e do Tião pela moderação e rode outra vez):

```
cd API && npx ts-node --transpile-only scripts/seed-migracao-grupo.ts --env docker
```

Na conta da Rosa, tudo **pessoal** (lente própria):

- **Produção:** Alface do Sítio (plantio 12/01, colheita 01/03), Mandioca do
  Sítio (plantio 20/11/25, colheita 10/07), Farinha de mandioca do Sítio
  (produto artesanal, fabricação 02/08). Cada atividade com gastos.
- **Anúncios ligados à produção:** "Alface crespa do sítio — maço" (R$ 6),
  "Mandioca descascada — 1 kg" (R$ 9), "Farinha de mandioca — 500 g" (R$ 14).
- **Vendas ao Pedro, espalhadas pelo ano:** alface em 14/03 e 06/06, mandioca
  em 15/08 (com avaliação 5 estrelas), farinha em 12/09 — todas entregues.
- **Duas vendas EM ANDAMENTO hoje:** 4 maços de alface **pagos e não
  entregues**, e 1 pacote de farinha **aguardando o pagamento**. Um grupo de
  verdade estará assim no dia em que migrar.
- **Horas trabalhadas com horário** (6 registros, de janeiro a ontem) — as
  barras de 24h em Minhas finanças.
- **Atividade avulsa "Feira de sábado"** — não é produção nem anúncio; a
  migração não leva.

## O percurso

Anote o número do passo ao lado de cada achado. "Conferir" é o que olhar
antes de seguir.

### Parte 1 — a vida como pessoa (10 min)

1. Entre como **Rosa**. Vá em **Minhas finanças**: o resumo do ano, os cards
   dos três produtos, o R$/h de cada um, as barras de horas. Anote os números
   (gastos, ganhos, saldo) — é isso que vai ficar para trás.
2. Abra **Vendas feitas**: as quatro entregues, a paga por entregar e a
   pendente. Abra o **perfil público** `/u/rosa-do-sitio` e copie o link: é
   o que os clientes dela têm salvo.
3. Entre como **Pedro** em outra aba ou aparelho. Em **Compras feitas** veja
   os pedidos com a Rosa; abra a avaliação que ele deixou na mandioca.
   **Conferir:** o Pedro consegue abrir `/u/rosa-do-sitio` e o anúncio da
   farinha pela vitrine.

### Parte 2 — nasce o grupo (D1 + D2 + D5, ~20 min)

4. Como Rosa: **Grupos → Novo grupo**. Nome "Sítio Boa Vista", @ do grupo,
   foto. **Conferir:** o aviso de que o Grupos fica à esquerda de Meu perfil;
   o grupo nasce sem ninguém além dela.
5. Configurações do grupo: contatos, endereço (Londrina, o mesmo do sítio),
   área de entrega e taxa, **cadastro fiscal do grupo** ("qual destes você
   tem?"), **chave Pix do grupo**, **dia do repasse**. **Conferir:** sem Pix
   do grupo, o split das vendas futuras não tem para onde ir; sem dia do
   repasse o grupo não anuncia. A tela avisa isso antes ou só na hora?
6. Ainda nas Configurações: **"Solicitar autorização de venda"** do grupo.
7. Como **você** (operadora), `/moderacao`, aba dos grupos: aprove a
   autorização de venda do Sítio Boa Vista.
8. Como Rosa: convide o **Tião** por @ com os grants de **Produção ·
   gerenciar** e **Produtos · gerenciar**. Como **Tião**: aceite o convite
   (sino). **Conferir:** o que o Tião vê antes de aceitar; o convite diz
   o que ele vai poder fazer.
9. Como Tião: troque para a lente do grupo → porta fechada (identidade) →
   envie uma foto qualquer como documento. Como você: `/moderacao`, aba
   Identidades, aprove. Como Tião: a lente abre (D4).

### Parte 3 — a migração (o coração, ~15 min)

10. Como Rosa, na **lente do grupo**, aba **Produção**: abaixo do filtro de
    datas, **"Trazer minha produção e meus anúncios para o grupo"**. Leia o
    **plano** no modal, nome a nome: 2 plantas, 1 produto artesanal, 3
    anúncios, N atividades. **Conferir:** o plano bate com a lista do "antes"
    acima? A "Feira de sábado" NÃO está nele (certo: avulsa fica)? Há algum
    bloqueio listado? Qual o texto?
11. **Migrar.** Depois, ainda na lente do grupo: a produção aparece como "do
    grupo" (sem responsável); os anúncios estão na fila **Aprovar anúncios**
    e **sumiram da vitrine**. Abra o histórico de um anúncio: "Migrado da
    conta pessoal para o grupo".
12. Como **Pedro**, agora: abra o link antigo `/u/rosa-do-sitio` e o link do
    anúncio da farinha que você copiou no passo 2. **Conferir:** o que ele
    vê? Perfil vazio? 404? Alguma dica de que a Rosa virou grupo? *(Este é
    o achado mais importante da jornada para uma ponte de um ano: os
    clientes conhecem o @ da pessoa.)*
13. Como Pedro: **Compras feitas** — os dois pedidos em andamento (alface
    pago, farinha pendente) continuam lá? O pendente ainda deixa anexar
    comprovante? O QR Pix dele ainda aponta para a chave da Rosa (pessoa)?
14. Como Rosa, lente **pessoal**: Vendas feitas ainda mostra as seis vendas?
    Dá para dar baixa no pedido de farinha pendente e marcar entregue o de
    alface? **Conferir:** o dinheiro desses dois cai na Rosa (pessoa), não no
    grupo — a tela deixa isso claro?
15. Como Rosa, lente pessoal, **Minhas finanças**: o que sobrou? Os gastos
    das atividades migradas foram junto (eles pendem da produção) ou
    ficaram? As **horas** (que são da pessoa, não da produção) ficaram — e
    o R$/h da alface agora divide o quê por elas? As barras de 24h ainda
    aparecem? *(Pergunta de desenho aberta: horas de antes da migração
    pertencem ao histórico da pessoa, mas a produção delas agora é do
    grupo.)*

### Parte 4 — a vida como grupo (D6 + D7 + D8, ~20 min)

16. Como **Tião** (Produtos · gerenciar não aprova o próprio; quem aprova é
    outra pessoa): como **Rosa**, dê ao Tião **Produtos · aprovar** OU aprove
    você mesma com a conta da Rosa se ela tiver o grant. **Conferir:** quem
    gerencia não aprova o que ela mesma mandou — a regra vale para anúncios
    migrados?
17. Aprove os três anúncios. Volte à vitrine do grupo `/g/sitio-boa-vista`:
    os três estão lá, com a cara do grupo. **Conferir:** a avaliação do Pedro
    na mandioca sobreviveu? As fotos vieram?
18. Na aba Produção, card da alface: lápis **"De quem é"** → **Tião**. O
    card da farinha: **Rosa**. Mandioca: fica "do grupo".
19. Cadastre as **pessoas do grupo** com Pix (Configurações → pessoas): sem
    Pix da pessoa, o repasse não fecha.
20. Como **Pedro**: compre 2 maços de alface pelo anúncio do grupo. Pague
    pelo Banco de Mentira ou anexe comprovante; como Rosa, dê a baixa.
    **Conferir:** no card da venda, o split: parte do grupo, parte do Tião.
21. Como Rosa, lente do grupo: **Finanças do grupo** começa com essa venda
    só — o ano anterior não está aqui (certo). **Repasses**: o Tião tem um
    quinhão pendente. Feche o lote, "pague", anexe comprovante. Como Tião:
    confirme o recebimento (D10).
22. Como Tião, lente do grupo, **Minhas finanças**: a parte dele da alface
    e o R$/h dela se ele registrar horas. Lente pessoal dele: vazia (certo).

### Parte 5 — fechar (5 min)

23. Volte a cada "Conferir" marcado e escreva os achados no
    `DIARIO_DE_BORDO.md` do dia. Separe em três pilhas: **quebra** (conserta
    antes de prometer a alguém), **confunde** (texto ou ordem de tela) e
    **decisão** (o que o sistema faz é discutível — vai para o
    `DECISION_LOG.md`).

## O que já se sabe antes de andar

Vale ler antes para não se surpreender com o que é comportamento, não bug:

- **Histórico financeiro não migra.** As vendas de pessoa ficam em Minhas
  finanças da pessoa; Finanças do grupo começa no dia da migração. Os splits
  antigos são congelados.
- **Anúncios migrados voltam à fila de aprovação** e saem da vitrine até
  alguém aprovar. Num grupo que vende todo dia, migrar e aprovar têm de ser
  na mesma sentada.
- **O que migra fica "do grupo"**, sem repasse a ninguém, até alguém apontar
  o membro pelo "De quem é". Só as vendas seguintes seguem a pessoa.
- **Só o que é da Rosa migra.** Produção ou anúncio ligado a outra pessoa ou
  a outro grupo aparece como bloqueio no plano.
- **A ponte longa muda o peso de dois riscos:** (1) quem segura a conta
  segura tudo — um ano de dinheiro na conta Pix de uma pessoa só; (2) se mais
  de uma pessoa precisar entrar, vão dividir a senha. Isso não tem resposta
  no sistema; é combinado entre elas e orientação sua na hora de aceitar o
  grupo nesse formato.

## Depois da jornada — perguntas para decidir

Deixo registradas porque a resposta muda o que se promete a um grupo que vai
viver um ano como pessoa:

1. **O @ da pessoa deveria "encaminhar" para o grupo depois da migração?**
   (Um aviso no perfil antigo: "a Rosa agora vende pelo Sítio Boa Vista".)
2. **Vendas em andamento no dia da migração:** ficam com a pessoa até
   acabar (hoje) ou têm de ser fechadas antes de migrar?
3. **Horas trabalhadas de antes:** ficam na pessoa, ou acompanham a produção?
4. **Avaliações do produto** sobrevivem ao anúncio mudar de dono? (Se não,
   um ano de reputação some.)
