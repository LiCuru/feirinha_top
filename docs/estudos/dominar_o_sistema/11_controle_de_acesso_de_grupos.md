# 11 — Controle de acesso de grupos

> Parte III do currículo. Ver `00_GUIA_GERAL.md`. Pré: `04` (lente de grupo).

## Objetivo
Entender quem pode fazer o quê dentro de um grupo: os grants (permissões), as pessoas do
grupo, e como o servidor decide autorizar cada ação.

## O que é
Dentro de um grupo, nem todo membro pode tudo. O acesso é dado por **grants**: pares de
funcionalidade (ex.: `financeiro`, `produtos`, `entrega_local`) × nível (ex.: `visualizar`,
`gerenciar`, `entregar`). Quem tem o grant certo pode a ação; os demais tomam 403.

## Modelo de dados
- `funcionalidade` / `acesso` — o vocabulário fechado (as funcionalidades e os níveis).
- `usuario_funcionalidade_acesso` (e as tabelas de grant de grupo) — quem tem qual grant em
  qual grupo; parcial por estado ATIVO (revogações viram histórico).
- `grupo_pessoa` — as pessoas do grupo (doc 13).

## Caminho no código
- Conceder/revogar: `POST /auth/grupos/:grupoId/grants` e `DELETE .../grants/:grantId`
  (`API/src/index.ts:758-759`) → controllers `grantGrupoMemberAccess` / `revokeGrupoMemberAccess`.
- Checagem: `GrupoAuthService.hasGrupoGrant(userId, grupoId, funcionalidade, nivel)` em
  `src/services/grupo/grupoAuthService.ts`; `AccessGrantService` em `src/services/security/accessGrantService.ts`.
- Grants de plataforma (moderacao/financeiro): o middleware `requireGrant(...)` nas rotas.
- Documento de apoio no repo: `docs/PERMISSOES_DE_GRUPO.md`.

## Experiência do usuário e jornada
1. A gestora abre a administração do grupo.
2. Dá a um membro o grant "financeiro/gerenciar" ou "entrega_local/entregar".
3. Esse membro passa a ver e fazer só o que o grant permite; o resto fica invisível/bloqueado.
4. A gestora pode revogar; a revogação vira histórico, não some.
O que ela sente: "delego pedaços do grupo para pessoas de confiança, sem dar as chaves todas".

## Regras que não são óbvias
- A lente de grupo exige identidade aprovada ANTES de qualquer grant valer (ver doc 04).
- Grant é por par funcionalidade×nível; "gerenciar" costuma implicar "visualizar"/"entregar".
- A autorização é SEMPRE no servidor, por `grupo_id` do contexto — nunca confiando no frontend.
- Revogação é append-only (histórico preservado): auditoria de quem pôde o quê e quando.

## Autoavaliação
- O que é um grant, e como `hasGrupoGrant` decide uma ação?
- Por que a checagem tem que estar no servidor e usar o `grupo_id` do contexto?
- O que acontece com um grant revogado — ele some?
