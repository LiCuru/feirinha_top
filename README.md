# Feirinha Top

Um aplicativo de código aberto para produtores venderem sem atravessador: 

- espaço para organizar a produção e finanças
- vitrine de produtos que vendem na sua cidade
- o produto na vitrine pode exibir o histórico da produção via fotos, vídeos e descrição. 
- o pagamento é por Pix direto a quem vende ou a grupos (associações, coletivos, cooperativas) que vendem em nome próprio e dividem o resultado entre os produtores com transparência. O sistema calcula os repasses devidos aos produtores. Não tem comissão. Caso tenha um preço mensal configurado, é cobrado a devida mensalidade dos produtores/grupos


## Para entender melhor o sistema:
- **Guia do repositório e como rodar em casa:** [`docs/README.md`](docs/README.md)
- **O sistema explicado de fora para dentro:** [`docs/EXPLICADOR_GERAL_DO_SISTEMA.md`](docs/EXPLICADOR_GERAL_DO_SISTEMA.md)
- **Por que cada coisa é como é:** [`docs/DECISION_LOG.md`](docs/DECISION_LOG.md)
- **O que foi entregue, dia a dia:** [`DIARIO_DE_BORDO.md`](DIARIO_DE_BORDO.md)

Servidor em Node.js, TypeScript, Express e Prisma sobre PostgreSQL; app em Vue 3, TypeScript, Vite e Naive UI. Tudo sobe com `docker compose up`.

Licença: [AGPL-3.0](LICENSE).
