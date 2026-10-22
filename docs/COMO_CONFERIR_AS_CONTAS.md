# Como conferir se as contas batem (vendas, repasses e finanças do grupo)

> Escrito em 2026-10-20, depois de uma conferência completa do banco de
> desenvolvimento. Serve para a operadora repetir a prova sozinha, antes de
> um repasse ou quando algum número parecer estranho.

## A regra que vale para tudo

Toda venda paga tem a divisão **congelada no momento do pagamento**
(`pagamento_pix.splits`). É dali que saem:

- o quinhão de cada produtor (Repasses → pendências, lotes, "por pessoa");
- a parte do grupo (Finanças do grupo → visão Comissão);
- a parte de cada pessoa em "Minhas finanças" sob a lente.

Nada é recalculado depois. Trocar a dona de um anúncio, mudar a porcentagem
do grupo ou editar o preço só muda as **vendas seguintes**.

A conta de uma venda, em palavras:

1. `subtotal` = soma de (preço unitário × quantidade) dos itens.
2. `parte do grupo` = `subtotal dos anúncios com produtor` × `% do grupo`
   **+** `subtotal dos anúncios "do grupo"` (sem produtor) **+** o frete,
   quando a venda é do grupo.
3. `parte da plataforma` = 0 (D40: não há comissão da plataforma).
4. `bolo dos produtores` = `total − plataforma − parte do grupo`, rateado
   entre os produtores na proporção do subtotal de cada um; o último leva o
   resíduo de arredondamento, para fechar o centavo.
5. `total` = `subtotal` + `frete` = o valor do Pix.

Os números são arredondados a 2 casas em cada passo, então uma soma pode
divergir em **1 centavo por venda** — isso é arredondamento, não erro.

## Prova automática: `conferir:financas`

```bash
cd API
DATABASE_URL="postgresql://ecde_user:$(cat secrets/db-password.txt)@localhost:5432/ecde_db?schema=public" pnpm conferir:financas
```

(Roda do host, não de dentro do container — a pasta `scripts/` não entra
nele. Em produção, troque a URL pela do banco de lá.)

O script passa por **todas as vendas pagas** e confere três camadas:

- **A. O split fecha sozinho.** Itens = subtotal; subtotal + frete = Pix =
  total da compra; plataforma + grupo + produtores = total; parte do grupo =
  % × produtores + próprios + frete; cada quinhão proporcional; as colunas
  `seller_amount` / `platform_amount` iguais ao split.
- **B. Repasses contra o split.** Ninguém recebeu mais que o quinhão
  congelado; quem recebeu, recebeu o quinhão inteiro; só recebe quem está no
  split; o valor de cada lote é a soma das linhas (lotes **substituídos** após
  comprovante recusado ficam sem linhas de propósito — elas migram para o
  lote novo).
- **C. Telas contra o banco.** "Repasses por pessoa" (vendido, quinhão,
  repassado, pendente), a lista de pendências e a visão Comissão somam o que o
  banco diz, grupo a grupo. Pendências inclui também o **frete devido a quem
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

## O que o script NÃO prova

- Se o **percentual do grupo** era o combinado no dia da venda (ele usa o que
  foi congelado; a decisão humana fica no histórico de `grupo_commission`).
- Se o Pix do comprador **caiu mesmo** na conta do grupo (a baixa é manual ou
  via Open Finance; o script parte de `pix_status = paid`).
- Se o **comprovante do repasse** é verdadeiro (isso é a confirmação do
  favorecido no lote).
