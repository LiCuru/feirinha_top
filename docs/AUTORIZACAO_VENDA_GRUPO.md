# Autorização de venda por grupo

> Revisado em 2026-09-11: a solicitação exige o cadastro fiscal do grupo respondido; existe a rota de reativar; a migração avulsa não se aplica (banco de dev é reconstruído do schema, não há staging); depois da autorização cada anúncio do grupo ainda passa pela fila de aprovação interna do grupo e pelos gates de assinatura e de repasse atrasado.

Espelho, no nível do **grupo**, da fila de autorização de vendedor pessoal:
para um grupo vender na feirinha, **quem criou o grupo** solicita a
autorização e um **admin da plataforma** (grant `moderacao / gerenciar`)
aprova. Sem isso, ninguém consegue publicar produto sob a lente do grupo.

## O fluxo

1. **Dono solicita** — na página do grupo (`AtualizarGrupo.vue`), a seção
   "Autorização de venda do grupo" mostra o status atual e, só para quem
   criou o grupo (`grupo.created_by`), o botão **Solicitar autorização de
   venda**. Solicitação duplicada (já pendente ou aprovada) é bloqueada, e
   o grupo precisa ter o **cadastro fiscal** respondido
   (`FiscalService.exigirCadastro({ grupoId })`, ver `NOTA_FISCAL.md`).
2. **Admin aprova** — a Moderação ganhou a aba **Grupos**: lista as
   solicitações com nome do grupo, solicitante e observação, com botões
   **Aprovar / Rejeitar** (rejeição pede motivo) e **Revogar** no histórico.
   Mesmo padrão da aba Vendedores.
3. **Notificação** — na aprovação/rejeição/revogação o solicitante recebe
   notificação (`tipo: grupo_vendedor_autorizado`).
4. **Status** — vale a regra "última linha aprovada = autorizado":
   `pendente → aprovada | rejeitada`, e `aprovada → revogada` desfaz.

## Onde o gate morde

- **Backend (autoritativo)** — `produtoVendaService.create()` recusa criar
  produto sob um grupo não autorizado, com mensagem orientando que quem
  criou o grupo solicite a autorização na página do grupo. Depois dele vêm,
  na mesma chamada, os gates de cadastro fiscal, assinatura
  (`COBRANCA_ATIVA`) e repasse atrasado do grupo; e o anúncio criado ainda
  passa pela **fila de aprovação interna do grupo** (`aprovado_em`, grant
  `produtos / aprovar`) antes de aparecer na prateleira.
- **Frontend (aviso antecipado)** — `Mercado.vue` checa o status ao abrir
  "Novo produto" com lente de grupo e avisa antes do formulário
  ("em análise" ou "ainda não tem autorização").
- **Kill-switch** — `MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=false` desliga
  este gate junto com o de vendedor pessoal (mesmo `aprovacaoExigida()`).

## Rotas

```
POST /auth/grupos/:grupoId/vendedor-autorizacao          # dono solicita
GET  /auth/grupos/:grupoId/vendedor-autorizacao/status   # status p/ a UI
GET  /auth/grupo-vendedor/autorizacao                    # fila (moderação)
POST /auth/grupo-vendedor/autorizacao/:id/aprovar        # moderação
POST /auth/grupo-vendedor/autorizacao/:id/rejeitar       # moderação, motivo
POST /auth/grupo-vendedor/autorizacao/:id/revogar        # moderação, motivo
POST /auth/grupo-vendedor/autorizacao/:id/reativar       # moderação, motivo
```

Serviço: `API/src/services/marketplace/grupoVendedorAutorizacaoService.ts`
(espelha `vendedorAutorizacaoService`).

## Dados

Tabela `grupo_vendedor_autorizacao` (append-only): `grupo_id`,
`requested_by`, `status` (`pendente | aprovada | rejeitada | revogada`),
`observacao`, `submitted_at`, `reviewed_by`, `reviewed_at`,
`rejection_reason`. FKs para `grupo` (cascade) e `usuario`; índices em
`(grupo_id, status)` e `(status, submitted_at)`.

- Migração: `API/banco_de_dados/migracao_grupo_vendedor_autorizacao.sql`
  (idempotente; ficou como registro — o dev é reconstruído do schema
  canônico e não existe staging/produção hoje).
- Também em `criacao_das_tabelas.sql` e no `schema.prisma`
  (model `GrupoVendedorAutorizacao`).

## Seed

O `seed-marketplace.ts` insere uma linha `aprovada` para cada grupo que ele
cria — os fluxos seedados continuam vendendo sem passar pela fila. Grupos
criados **fora** do seed nascem sem autorização (foi assim que o fluxo
request → approve foi testado E2E em 2026-08-04: Maria solicitou pela
Associação, José aprovou na aba Grupos, notificação emitida).
