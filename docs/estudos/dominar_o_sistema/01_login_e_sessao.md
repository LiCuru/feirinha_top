# 01 — Login e sessão

> Parte I do currículo. Ver `00_GUIA_GERAL.md`.

## Objetivo
Entender como o sistema sabe quem está pedindo e como barra quem não tem sessão válida.
É a base: toda rota autenticada depende disto.

## Pré-requisitos
Nenhum. Comece por aqui.

## O que é
Login troca email+senha por uma **sessão**: o servidor cria uma linha em `sessao`, devolve
um token e grava um cookie `session` httpOnly. A cada requisição seguinte, o middleware
confere esse token/cookie e decide se confia.

## Modelo de dados
- `sessao` — token (hash Argon2id), `token_lookup` (SHA-256 para achar a linha rápido),
  expiração, revogação, `device_detail_id`.
- `sessao_detail` — trilha por sessão: login/logout, `revoked_reason`, `suspicious_device_id`.
- `device_detail` — o dispositivo (fingerprint, user-agent, tela).
- `usuario`, `usuario_password` (hash a2p$ com pepper — ver senhas Argon2id).

## Caminho no código
- Tela: `frontend/src/views/Login.vue` → `stores/AuthStore.ts` (`autenticar`, `checkAuth`).
- Rota: `POST /auth/login` (`API/src/index.ts:611`) → controller `login` → `UserService.login`
  → `SecureSessionService.createSession`.
- Validação contínua: `GET /auth/me` (`index.ts:657`) e o middleware `authenticateSession`
  (`src/middleware/sessionAuth.ts`) → `SecureSessionService.validateSession`.
- O array `A` em `index.ts` (`authenticateSession, monitorThreats`) é o que protege as rotas.

## Experiência do usuário e jornada
1. Abre o app → tela de login (ou cadastro).
2. Digita email e senha. O app manda também o `x-device-info` (perfil do aparelho).
3. Acerta → entra; o cookie fica no navegador e ela não precisa logar de novo por 30 dias.
4. Nas visitas seguintes, o app chama `/auth/me` no boot: se a sessão vale, entra direto.
5. Se logar de outro aparelho muito diferente, a sessão antiga pode ser revogada por
   segurança (impressão digital de dispositivo).
O que ela sente: "entrei uma vez e continua logado", com a segurança acontecendo invisível.

## Regras que não são óbvias
- O cookie é httpOnly (JS não lê). Em produção a auth é por cookie; na dev, por token no
  localStorage (túneis cross-site) — ver `docs/ACHADOS_DE_SEGURANCA.md`.
- `token_lookup` existe para não rodar Argon2 contra todas as sessões a cada requisição.
- Device fingerprint divergente → sessão revogada (`fingerprint_mismatch`).

## Autoavaliação
- Do clique em "entrar" até estar logada, o que o servidor cria e o que volta para o navegador?
- A cada requisição autenticada, quem decide se a sessão é válida, e onde isso está no código?
- Por que existe o `token_lookup`? O que ele evita?
