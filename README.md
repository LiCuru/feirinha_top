# Feirinha Top

Um aplicativo de código aberto para produtores venderem sem atravessador: 

- Tem espaço para organizar a produção e finanças, podendo ranquear produtos baseado no gasto, no ganho ou no lucro.
- Tem vitrine de produtos que vendem na sua cidade com opção de delivery, correios ou retirada na loja. O sistema faz a intermediação desses tipos de entrega
- O produto na vitrine pode exibir o histórico da produção via fotos, vídeos e descrição. 
- O pagamento é por Pix direto a quem vende ou a grupos (associações, coletivos, cooperativas) de produtores. A intermediação financeira é da conta do cliente para a conta do produtor via código Pix direto, não existe conta intermediária. O recebedor do Pix confere o recebimento e a validade do comprovante enviado manualmente.
- Dentro dos grupos, o sistema calcula os repasses devidos aos participantes vendedores. 
- O sistema não tem comissão, mas sim mensalidade. Cada grupo define a sua comissão e, no momento da venda, recebe via código Pix 100% do valor cobrado do cliente que comprou pelo site. Caso um preço tenha sido configurado na moderação do site, é cobrada a devida mensalidade dos produtores/grupos
- Consulta a risco ZARC (Zoneamento Agrícola de Risco Climático) do ministério da agricultura.


## Para entender melhor o sistema:
- **Guia do repositório e como rodar em casa:** [`docs/README.md`](docs/README.md)
- **O sistema explicado de fora para dentro:** [`docs/EXPLICADOR_GERAL_DO_SISTEMA.md`](docs/EXPLICADOR_GERAL_DO_SISTEMA.md)
- **Por que cada coisa é como é:** [`docs/DECISION_LOG.md`](docs/DECISION_LOG.md)
- **O que foi entregue, dia a dia:** [`DIARIO_DE_BORDO.md`](DIARIO_DE_BORDO.md)

Servidor em Node.js, TypeScript, Express e Prisma sobre PostgreSQL; app em Vue 3, TypeScript, Vite e Naive UI. Tudo sobe com `docker compose up`.

Licença: [AGPL-3.0](LICENSE).
