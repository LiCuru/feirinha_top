# Atividade — plantio, colheita e fabricação numa entidade só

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
| `planta_ou_semente_id` | qualquer tipo pode pendurar numa planta; **herdado da origem** ao criar |
| `produto_artesanal_id` | fabricação de produto artesanal |
| `localizacao_id` | contexto ZARC (plantio) |
| `origem_id` | atividade de que esta deriva: colheita → plantio, fabricação → colheita (SET NULL ao apagar) |
| `data` | ex `data_plantio` / `data_colheita` / `data_processamento` |
| `quantidade`, `unidade_id` | colheita |
| `lote`, `taxa_germinacao` | fabricação |
| `realizado_por` | ex `colhido_por` |
| `descricao`, `visibility`, soft-delete, `created_by/at` | como antes |

Filhas: `atividade_imagem`, `atividade_comentario`, `atividade_public`.

FKs que apontavam para as três (`plantio_id/colheita_id/processamento_id`)
viraram **uma** coluna `atividade_id`: `denuncia`, `gasto`,
`atividade_financeira` e, novo, `trabalho_registro`. A proveniência do
anúncio começou assim (`produto_venda.atividade_id`, um vínculo só) e virou
N:N em 2026-09-06 (D44): tabela `produto_venda_atividade`, um anúncio pode
apontar plantio + colheita + fabricação; dado antigo migra por
`migracao_produto_venda_atividades.sql` antes do rebuild.

Rótulos: `rotuloAtividade(tipo, subtipo)` em
`API/src/services/atividade/atividadeRotulo.ts` → "Plantio", "Colheita",
"Fabricação", "Fabricação (secagem)".

## Horas trabalhadas por atividade

Não existe coluna `horas` em `atividade`. A fonte única continua
`trabalho_registro` (o R$/h de Minhas finanças é derivado dela); ela ganhou
`atividade_id` opcional. Regras:

- `POST /auth/atividades/:id/horas` — espécie/produto e a **lente** (grupo ou
  pessoal) vêm da atividade.
- `POST /auth/gastos/horas` aceita `atividade_id`; com ele, `especie_id` /
  `produto_artesanal_id` são derivados. A lente do registro tem de bater com a
  da atividade (produção de grupo só conta no ledger do grupo).
- `PUT /auth/gastos/horas/:id` aceita `atividade_id` (`null` desvincula).
- `POST /auth/atividades` aceita `horas` — cria a atividade já com o registro.
- Resumo (`registros_horas[]`) traz `atividade: { id, tipo, subtipo, rotulo, data }`.
- CHECK em `trabalho_registro`: espécie OU produto (nunca os dois); com
  `atividade_id` pode não ter nenhum (atividade sem espécie).

## API (resumo)

```
POST   /auth/atividades                     { tipo*, subtipo?, planta_ou_semente_id?, produto_artesanal_id?, origem_id?,
                                              especie_id?|especie_nome_cientifico?, grupo_id?, localizacao_id?, data?,
                                              quantidade?, unidade_id?, lote?, taxa_germinacao?, descricao?, imagem_ids?, horas? }
GET    /auth/atividades[?tipo=]             lente via x-grupo-contexto
GET    /auth/atividades/public
GET    /auth/atividades/:id                 detalhe (+ zarc no plantio, origem, registros_horas, horas, is_owner)
PUT    /auth/atividades/:id                 patch: subtipo, data, quantidade, unidade_id, lote, taxa_germinacao, descricao, localizacao_id
PUT    …/public | …/visibility
PUT    …/origem { origem_id }  DELETE …/origem          (sem ciclos; herda espécie/planta/produto)
PUT    …/produto-artesanal { produto_artesanal_id }  DELETE …/produto-artesanal
DELETE /auth/atividades/:id   PUT …/restore
GET    …/derivadas  …/derivadas/deleted
GET/POST …/imagens  PUT …/imagens/:imgId/principal  DELETE …/imagens/:imgId
GET/POST …/comentarios  DELETE …/comentarios/:cId
GET/POST …/horas
GET/POST/PUT/DELETE …/gastos[/:gastoId]
GET    /auth/plantas/:plantaId/atividades[?tipo=]  …/deleted
GET    /auth/produtos-artesanais/:id/atividades  …/deleted
GET    /auth/unidades
Público: GET /atividades/:id | /imagens | /comentarios | /derivadas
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
  um modal "+ atividade" com seletor de tipo e campos só do tipo, origem
  opcional, horas opcionais. 8.288 → 4.411 linhas.
- Minhas finanças: horas mostram a atividade e o formulário tem seletor de
  atividade; processos com `atividade_tipo`.
- Mercado/produto: um seletor "Atividade" para a proveniência; `produto.atividade`.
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
2026-08-30 (58 atividades). **Pendente no banco vivo (staging).**

O `rebuild-db-from-schema.sh` sozinho NÃO serve para esta mudança: ele restaura
os dados por nome de tabela, e `plantio`/`colheita`/`processamento` deixaram de
existir — por isso a migração de dados vem antes.
