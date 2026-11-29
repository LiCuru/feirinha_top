# Como contribuir

A Feirinha Top é mantida por uma pessoa, fora do horário de trabalho, no
ritmo de quem faz com cuidado. Contribuição é bem-vinda; pressa, não.

## Antes de mexer no código

1. Rode o sistema em casa: `docs/README.md` explica, passo a passo.
2. Leia `docs/EXPLICADOR_GERAL_DO_SISTEMA.md` para entender o que existe e
   por quê, e `docs/DECISION_LOG.md` antes de propor mudar uma regra: quase
   toda regra tem uma decisão numerada com a razão.
3. Abra uma issue dizendo o que quer fazer. Uma conversa de cinco linhas
   evita uma semana de trabalho que não vai entrar.

## O que uma mudança traz junto

- **Teste.** API em `API/tests/services/` (Jest; o `pretest` recria o banco
  de teste, então nunca duas execuções em paralelo); app em
  `frontend/src/**/__tests__/` (Vitest).
- **Esquema do banco.** Toda mudança vem como `API/banco_de_dados/migracao_*.sql`
  aditiva **e** a edição de `criacao_das_tabelas.sql`; depois
  `API/scripts/check-schema-sql.sh` e, para provar, `API/scripts/rebuild-db-from-schema.sh`.
  Regenere o diagrama com `API/scripts/gerar-tabelas-para-diagramas.py`.
  Nunca `prisma db push` nem `prisma migrate`.
- **Prisma.** Mudou o `schema.prisma`: `docker exec -w /repo/API api npx prisma generate`
  e `docker restart api`.
- **Registro.** Regra nova ou mudada vai para `docs/DECISION_LOG.md` com
  número, data e razão; o que foi entregue vai para `DIARIO_DE_BORDO.md`.
- **Idioma.** Textos de tela, comentários e documentos em português do Brasil,
  em linguagem simples: quem usa não é programadora.

## O que não entra

- Qualquer forma de cobrança, comissão, destaque pago ou anúncio de terceiros
  (decisão D78). O serviço é gratuito.
- Venda ou repasse de dados de quem usa, mesmo agregados.
- Nome, e-mail, telefone ou documento de pessoa real em teste, seed, doc ou
  captura de tela. Use `@example.com` e nomes inventados.
- Segredo em arquivo versionado. Os modelos são `API/exemplo.env.docker` e
  `frontend/exemplo.env.docker`; os reais ficam no `.gitignore`.

## Licença

O código do projeto não é público (decisão D108, 2026-11-28) e só
contribui quem a responsável convidou. Ao contribuir, você autoriza a
responsável a usar, modificar e licenciar a sua contribuição junto com o
resto do projeto, inclusive se um dia o código for aberto. O git registra
a autoria de cada linha.

> Redação provisória, a conferir com advogada antes de alguém de fora
> contribuir.
