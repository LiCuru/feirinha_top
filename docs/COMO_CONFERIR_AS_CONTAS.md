# Como conferir se as contas batem (vendas, repasses e finanças do grupo)

> Escrito em 2026-10-20, depois de uma conferência completa do banco de
> desenvolvimento. Serve para a operadora repetir a prova sozinha, antes de
> um repasse ou quando algum número parecer estranho.
>
> Atualizado em 2026-12-23: a conferência passou a rodar sozinha toda
> madrugada, aprendeu a devolução parcial e a conta passou a ser feita em
> centavos inteiros.

## A regra que vale para tudo

Toda venda paga tem a divisão **congelada no momento do pagamento**
(`pagamento_pix.splits`). É dali que saem:

- o quinhão de cada produtor (Repasses → pendências, lotes, "por pessoa");
- a parte do grupo (Finanças do grupo → visão Comissão);
- a parte de cada pessoa em "Minhas finanças" sob a lente.

Trocar a dona de um anúncio, mudar a porcentagem do grupo ou editar o preço
só muda as **vendas seguintes**. A divisão de uma venda só muda num caso: a
**devolução parcial** (ver abaixo).

A conta de uma venda, em palavras:

1. `subtotal` = soma de (preço unitário × quantidade) dos itens.
2. `parte do grupo` = `subtotal dos anúncios com produtor` × `% do grupo`
   **+** `subtotal dos anúncios "do grupo"` (sem produtor) **+** o frete,
   quando a venda é do grupo.
3. A feirinha não fica com nada da venda (D40: sem comissão). A mensalidade
   de quem vende (D93) é paga por fora, por Pix à plataforma, e não entra na
   divisão de nenhuma venda.
4. `bolo dos produtores` = `total − parte do grupo`, rateado
   entre os produtores na proporção do subtotal de cada um; o último leva o
   resíduo de arredondamento, para fechar o centavo.
5. `total` = `subtotal` + `frete` = o valor do Pix.

Desde 2026-12-23 a conta é feita em **centavos inteiros**
(`API/src/utils/dinheiro.ts`): o valor em reais vira centavos na entrada,
soma e subtrai como número inteiro, e só volta para reais no fim. Só dois
passos arredondam: a porcentagem do grupo e o rateio entre produtores (o
último leva o centavo que sobrar). Por isso as partes de uma venda somam
exatamente o total. A conferência ainda aceita **1 centavo por venda** de
diferença nas somas das telas, por causa das vendas antigas.

## Devolução parcial

Quando a compradora devolve parte do pedido e quem vende reembolsa, o pedido
continua de pé (`entregue`), o Pix pago não muda, e três coisas mudam juntas:

- cada unidade devolvida ganha uma linha em `compra_devolucao_item`;
- `compra.devolvido_valor` soma o que voltou;
- a divisão em `pagamento_pix.splits` **encolhe**: o item sai do subtotal de
  quem o produziu, a parte do grupo é recalculada sobre o que sobrou e o
  frete fica. A divisão original fica guardada dentro dela, em
  `antes_da_devolucao`.

Daí em diante vale `subtotal + frete = Pix pago − devolvido`. As telas
(Finanças, Comissão, Minha parte) mostram só o que ficou; na linha da venda
aparece "1 devolvida" ao lado das unidades.

## Prova automática: toda madrugada, sozinha

O servidor roda a conferência todo dia às 4h (horário de Brasília). Se tudo
fecha, não avisa ninguém e escreve uma linha no log
(`[ConferenciaFinancas] tudo fecha`). Se algum número não fecha, quem modera
recebe um aviso no sino com as três primeiras diferenças; a lista completa
fica no log do servidor. A conferência só lê: não corrige nem move nada.

Para desligar numa instalação: `CONFERENCIA_FINANCAS=false` no arquivo env.

A conta mora em `API/src/services/gasto/conferenciaFinancasService.ts`.

## Prova na hora: `conferir:financas`

É a mesma conferência, chamada do terminal:

```bash
cd API
DATABASE_URL="postgresql://ecde_user:$(cat secrets/db-password.txt)@localhost:5432/ecde_db?schema=public" pnpm conferir:financas
```

(Roda do host, não de dentro do container — a pasta `scripts/` não entra
nele. Em produção, troque a URL pela do banco de lá.)

O script passa por **todas as vendas pagas** e confere três camadas:

- **A. O split fecha sozinho.** Itens = subtotal; subtotal + frete = Pix
  pago menos o que foi devolvido; grupo + produtores = esse mesmo valor;
  parte do grupo = % × produtores + próprios + frete; cada quinhão
  proporcional; a coluna `seller_amount` igual ao split; `devolvido_valor`
  igual à soma das devoluções dos itens.
- **B. Repasses contra o split.** Ninguém recebeu mais que o quinhão
  congelado; quem recebeu, recebeu o quinhão inteiro; só recebe quem está no
  split; o valor de cada lote é a soma das linhas (lotes **substituídos** após
  comprovante recusado ficam sem linhas de propósito — elas migram para o
  lote novo).
- **C. Telas contra o banco.** "Repasses por pessoa" (vendido, quinhão,
  repassado, pendente), a lista de pendências, a visão Comissão e as vendas
  de Finanças do grupo somam o que o banco diz, grupo a grupo. Pendências inclui também o **frete devido a quem
  entregou** (papel "entrega"); "por pessoa" é só quinhão de produtor — o
  script separa os dois.

Saída esperada: `✔ Tudo fecha`. Qualquer linha `✘` diz a venda (8 primeiros
caracteres do id), a regra que falhou e os dois números comparados.

Resultado em 2026-10-20 (dev): 137 vendas pagas, 14 lotes (5 substituídos),
tudo fechou.

## Prova na mão, com uma venda só

Escolha uma venda recente da Feirinha da Esquina e siga os mesmos números
por três telas:

1. **Nossas Vendas** (lente do grupo): anote o total do pedido, os itens
   (preço × quantidade) e o frete. Confira: itens + frete = total.
2. **Finanças do grupo → Comissão**: ache a linha do produto nessa venda.
   `parte do grupo` deve ser `bruto do item × % do grupo` (ou o bruto inteiro,
   se o anúncio for "do grupo"); `quinhão` = `bruto − parte do grupo`.
3. **Repasses do grupo → por pessoa**: o quinhão dessa venda deve estar
   somado no `quinhão` da pessoa que era a dona do anúncio **naquele dia**
   (veja o "Histórico de quem é" no anúncio). Depois de pagar o lote e a
   pessoa confirmar, o mesmo valor sai de `pendente` e entra em `confirmado`.

Se os três lugares mostram o mesmo centavo, a conta está certa. Se não,
rode o script: ele aponta qual regra quebrou e em qual venda.

## O que a conferência NÃO prova

- As vendas de **quem vende em nome próprio** (sem grupo) passam pela camada
  A, mas a tela "Minhas finanças" dessas pessoas não é comparada: as camadas
  B e C são por grupo.
- A **tarifa do banco** mostrada em Finanças é uma estimativa (Pix × o
  percentual informado na instalação). O extrato do banco é que vale.

- Se o **percentual do grupo** era o combinado no dia da venda (ele usa o que
  foi congelado; a decisão humana fica no histórico de `grupo_commission`).
- Se o Pix do comprador **caiu mesmo** na conta do grupo (a baixa é manual ou
  via Open Finance; o script parte de `pix_status = paid`).
- Se o **comprovante do repasse** é verdadeiro (isso é a confirmação do
  favorecido no lote).
