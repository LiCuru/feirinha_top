# Atividade — plantio, colheita e fabricação numa entidade só

> **2026-10-16 (D67): o card padrão de Produção e de Finanças é o ANÚNCIO.** `GET /auth/produtos/producao` devolve todo anúncio da lente com as produções vinculadas (substitui `/sem-producao`); o produto artesanal só tem card próprio quando não abastece anúncio nenhum (`anuncio_ids` na lista). Em Finanças, gastos, vendas, horas e lançamentos caem na linha do anúncio que a produção abastece (`produto_row_id` = o anúncio); o lançamento manual feito no card do anúncio grava `produto_venda_id` em `atividade_financeira` (`migracao_2026-10-16_financas_por_anuncio.sql`). A linha de espécie só sobrevive para dado antigo sem anúncio que tenha item no período.

> **2026-10-16 (D66): saiu o encadeamento origem → derivada.** `origem_id`, as rotas `/origem` e `/derivadas` e as seções "Origem" / "Derivadas" do detalhe foram removidos — era overengineering (`migracao_2026-10-16_remocao_origem_atividade.sql`). A produção se agrupa pela planta / pelo produto artesanal, que é o que a tela mostra. As menções a `origem_id` abaixo são históricas.

> **2026-10-11 (D60): o tipo virou ÚNICO — `producao`.** O seletor plantio / colheita / fabricação saiu da tela e todas as linhas foram migradas (`migracao_2026-10-11_producao_tipo_unico.sql`). O que segue abaixo descreve o modelo com os três rótulos como era até então; `subtipo` continua como rótulo livre opcional, e o ZARC saiu do detalhe da atividade (fica em "O que plantar").

> Revisado em 2026-09-11: horas passaram a ser só da lente pessoal (D42), proveniência do anúncio é N:N (D44), filtro de período de Minhas plantas seleciona cards pela última atividade (2026-09-08), a tabela `gasto` não existe mais e não há staging.

**Decisão D41 (2026-08-30).** As tabelas `plantio`, `colheita` e `processamento`
viraram **uma** tabela `atividade`. Para quem usa, é tudo "atividade" com um
rótulo; para o código, saem 12 modelos Prisma, 3 controllers e três blocos
gêmeos de tela.

## O modelo

| coluna | uso |
|---|---|
| `tipo` | `plantio` \| `colheita` \| `fabricacao` (obrigatório) |
| `subtipo` | rótulo livre da fabricação (secagem, extracao, fermentacao…) — ex-`processamento.tipo` |
| `especie_id`, `variedade_id`, `grupo_id` | como antes; espécie é opcional (fabricação de produto artesanal não tem) |
| `planta_ou_semente_id` | qualquer tipo pode pendurar numa planta |
| `produto_artesanal_id` | fabricação de produto artesanal |
| `localizacao_id` | contexto ZARC (plantio) |
| ~~`origem_id`~~ | removido em 2026-10-16 (D66) |
| `data` | ex `data_plantio` / `data_colheita` / `data_processamento` |
| `quantidade`, `unidade_id` | colheita |
| `lote`, `taxa_germinacao` | fabricação |
| `realizado_por` | ex `colhido_por` |
| `descricao`, `visibility`, soft-delete, `created_by/at` | como antes |

Filhas: `atividade_imagem`, `atividade_comentario`, `atividade_public`.

FKs que apontavam para as três (`plantio_id/colheita_id/processamento_id`)
viraram **uma** coluna `atividade_id`: `denuncia`, `atividade_financeira` e,
novo, `trabalho_registro` (a tabela `gasto` também ganhou a coluna, mas no
mesmo dia foi consolidada em `atividade_financeira` — ver
`API/banco_de_dados/MIGRACAO_LEDGER_UNIFICADO.md`). A proveniência do
anúncio começou assim (`produto_venda.atividade_id`, um vínculo só) e virou
N:N em 2026-09-06 (D44): tabela `produto_venda_atividade`, um anúncio pode
apontar plantio + colheita + fabricação; dado antigo migra por
`migracao_produto_venda_atividades.sql` antes do rebuild.

Rótulos: `rotuloAtividade(tipo, subtipo)` em
`API/src/services/atividade/atividadeRotulo.ts` → "Plantio", "Colheita",
"Fabricação", "Fabricação (secagem)".

## Horas trabalhadas: no card de Finanças, não na produção

Não existe coluna `horas` em `atividade`. A fonte única é `trabalho_registro`
(o R$/h de Minhas finanças é derivado dela), pendurado no **card**: anúncio
(`produto_venda_id`, D67), espécie ou produto artesanal.

> **2026-10-31 (D77): hora não se liga a produção.** Como o gasto em D75, o
> vínculo `trabalho_registro.atividade_id` era overengineering. Saíram
> `GET/POST /auth/atividades/:id/horas`, o `horas` na criação da atividade,
> o `atividade_id` em `POST/PUT /auth/gastos/horas`, o `atividade` dentro de
> `registros_horas[]` e os campos `horas` / `registros_horas` do detalhe e
> da lista. O card de produção não lista nem registra horas. A coluna
> `atividade_id` FICA (nula; `migracao_2026-10-31_sem_hora_por_producao.sql`
> desfez os vínculos). Compartilhar/migrar uma planta não leva horas (não há
> coluna de planta nem de espécie partilhável); as do produto artesanal
> acompanham o produto.

- Desde D42 (2026-09-03) horas são **da pessoa**; desde 2026-10-23 a lente do
  grupo também registra as horas DA PESSOA (`created_by`) no card do grupo e
  a face "Minhas finanças" deriva o R$/h do quinhão dela.
- CHECK em `trabalho_registro`: espécie OU produto (nunca os dois).

## API (resumo)

```
POST   /auth/atividades                     { tipo*, subtipo?, planta_ou_semente_id?, produto_artesanal_id?,
                                              especie_id?|especie_nome_cientifico?, grupo_id?, localizacao_id?, data?,
                                              quantidade?, unidade_id?, lote?, taxa_germinacao?, descricao?, imagem_ids?,
                                              produto_venda_id? }
       produto_venda_id (D65, 2026-10-16): produção a partir do anúncio sem produção. A API acha/cria o
       produto artesanal do anúncio (título, lente, dona), pendura a produção nele e vincula pelo caminho
       do "Vincular produção" (pública + evento + reaprovação em anúncio do grupo). Resposta:
       { atividade, produto_artesanal_id, produto_artesanal_criado }. Exige gerenciar o anúncio e a lente
       igual à do anúncio. → producaoDoAnuncioService.ts
GET    /auth/produtos/producao              D67: TODO anúncio da lente com as produções vinculadas (cards da tela de Produção: titulo, descricao, imagens[], especie, ativo, responsavel, atividades[])
GET    /auth/atividades[?tipo=]             lente via x-grupo-contexto
GET    /auth/atividades/public
GET    /auth/atividades/:id                 detalhe (+ is_owner, pode_gerenciar; sem horas desde D77)
PUT    /auth/atividades/:id                 patch: subtipo, data, quantidade, unidade_id, lote, taxa_germinacao, descricao, localizacao_id
PUT    …/public | …/visibility
PUT    …/produto-artesanal { produto_artesanal_id }  DELETE …/produto-artesanal
DELETE /auth/atividades/:id   PUT …/restore
GET/POST …/imagens  PUT …/imagens/:imgId/principal  DELETE …/imagens/:imgId
GET/POST …/comentarios  DELETE …/comentarios/:cId
GET/POST …/horas
(…/gastos[/:gastoId] saiu em 2026-10-31, D75: gasto não pendura em produção)
GET    /auth/plantas/:plantaId/atividades[?tipo=]  …/deleted
GET    /auth/produtos-artesanais/:id/atividades  …/deleted
GET    /auth/unidades
Público: GET /atividades/:id | /imagens | /comentarios
Finanças: GET /auth/gastos/alvos → [{ tipo:'atividade', id, atividade_tipo, rotulo, data }]
          POST /auth/gastos/alvos/atividades { titulo, tipo?='fabricacao', especie_id|produto_artesanal_id }
Denúncia: tipo de alvo 'atividade'.
```

Rotas removidas: tudo em `/auth/plantios*`, `/auth/colheitas*`,
`/auth/processamentos*`, `/plantios/*`, `/colheitas/*`, `/processamentos/*`.

## Front

- `/atividades/:atividadeId` (`AtividadeDetail.vue` + `AtividadeDetailView.vue`);
  `/plantios/:id`, `/colheitas/:id`, `/processamentos/:id` redirecionam (os IDs
  foram preservados).
- Minhas plantas: uma lista "Atividades" por planta/produto (`AtividadesLista.vue`),
  um modal "+ atividade" com seletor de tipo e campos só do tipo, horas
  opcionais (só sem lente). 8.288 → 4.411 linhas. Desde
  2026-09-08 o filtro de período seleciona os **cards** pela última data de
  atividade de cada planta/produto (card sem atividade fica sempre visível);
  dentro do card a história inteira aparece.
- Minhas finanças: horas mostram a atividade e o formulário tem seletor de
  atividade. (Os "processos" — gastos por produção no card — saíram em
  2026-10-31, D75.)
- Mercado/produto: seletor múltiplo de atividades para a proveniência
  (`atividade_ids[]`, N:N desde D44 2026-09-06); o anúncio expõe
  `produto.atividades[]` e o detalhe público linka cada uma em `/atividades/:id`.
- Tipos/rótulos compartilhados em `frontend/src/utils/atividade.ts`.

## Migração de um banco existente (uma vez, nesta ordem)

```bash
cd API
docker exec -i database psql -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 < banco_de_dados/migracao_atividade_unificada.sql
docker exec -i database psql -U ecde_user -d ecde_db -v ON_ERROR_STOP=1 < banco_de_dados/migracao_limpeza_deriva_schema.sql
bash scripts/rebuild-db-from-schema.sh
docker restart api   # o container regenera o prisma client no boot
```

(`migracao_limpeza_deriva_schema.sql` — limpeza da deriva schema.prisma ↔ SQL
canônico feita em 2026-08-30: derruba tabelas mortas e colunas de
funcionalidades descontinuadas que o arquivo canônico deixou de descrever;
mesma regra do rebuild: o que o arquivo esqueceu precisa sair do banco antes.)

O primeiro passo funde as três tabelas em `atividade` **preservando os IDs**,
re-aponta as FKs e apaga as antigas (idempotente: não faz nada se `atividade`
já existe). O rebuild recria o schema pelo `criacao_das_tabelas.sql` (que só
conhece `atividade`) e confere as contagens. Feito no banco de dev em
2026-08-30 (58 atividades). **Não existe staging/produção em 2026-09-11**: a
liturgia acima vale para o primeiro ambiente remoto (e o D44 acrescenta
`migracao_produto_venda_atividades.sql` antes do rebuild).

O `rebuild-db-from-schema.sh` sozinho NÃO serve para esta mudança: ele restaura
os dados por nome de tabela, e `plantio`/`colheita`/`processamento` deixaram de
existir — por isso a migração de dados vem antes.
