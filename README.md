# Feirinha Top

Um aplicativo de código aberto para produtores venderem sem atravessador: 

- O consumidor dá de cara com uma vitrine de produtos que vendem na sua cidade com opção de delivery, correios ou retirada na loja.
- Os produtos à venda também podem apresentar, caso tenha sido cadastrado no sistema, a história da produção daquele produto via texto, fotos e vídeos.
- O sistema provê a estrutura para a intermediação dos diferentes tipos de entrega: delivery, correios ou retirada na loja.
- Tem espaço para organizar a produção e finanças, podendo ranquear produtos baseado no gasto, no ganho ou no lucro, visualizando com gráficos, foto do produto, e as vendas discriminadas.
- O sistema não tem comissão, mas sim mensalidade. Caso um preço tenha sido configurado na moderação do site, é cobrada a devida mensalidade dos produtores/grupos que vendem no site.
- O pagamento é por Pix direto a quem vende ou a grupos (associações, coletivos, cooperativas) de produtores. A intermediação financeira é da conta do cliente para a conta do produtor via código Pix direto, não existe conta intermediária. O recebedor do Pix confere o recebimento e a validade do comprovante enviado manualmente.
- Dentro dos grupos, o sistema calcula os repasses devidos aos participantes vendedores. Isso é porque cada grupo configura a sua comissão e, no momento da venda, recebe via código Pix 100% do valor cobrado do cliente que comprou pelo site. 
- Consulta a risco ZARC (Zoneamento Agrícola de Risco Climático) do ministério da agricultura.
- Usuários ou grupos vendedores são aprovados por uma moderação depois de apresentarem documento e se identificar devidamente.


## Para entender melhor o sistema:
- **Guia do repositório e como rodar em casa:** [`docs/README.md`](docs/README.md)
- **O sistema explicado de fora para dentro:** [`docs/EXPLICADOR_GERAL_DO_SISTEMA.md`](docs/EXPLICADOR_GERAL_DO_SISTEMA.md)
- **Por que cada coisa é como é:** [`docs/DECISION_LOG.md`](docs/DECISION_LOG.md)
- **O que foi entregue, dia a dia:** [`DIARIO_DE_BORDO.md`](DIARIO_DE_BORDO.md)

Servidor em Node.js, TypeScript, Express e Prisma sobre PostgreSQL; app em Vue 3, TypeScript, Vite e Naive UI. Tudo sobe com `docker compose up`.

## Licença

[AGPL-3.0](LICENSE). O repositório é público desde 2026-12-05 (decisão D115).

Em palavras simples: você pode usar, estudar, copiar e modificar este código, inclusive para rodar a sua própria feirinha. Em troca, se distribuir o programa ou oferecê-lo a outras pessoas pela internet, modificado ou não, precisa entregar a elas o código-fonte da sua versão, sob a mesma licença, e manter os avisos de autoria.

Este resumo só ajuda a entender. O que vale é o texto da licença, em inglês, no arquivo [`LICENSE`](LICENSE).
