# 06 — Segurança da sessão em profundidade

> Parte I do currículo. Ver `00_GUIA_GERAL.md`. Pré: `01` e, de preferência, já ter visto
> os fluxos 02–05. É onde o curso de segurança encontra o seu próprio código.

## Objetivo
Entender o que o sistema faz, a cada requisição, para decidir se confia naquela sessão.
Agora com olhos de quem já conhece os fluxos.

## O que é
Toda requisição autenticada passa por uma validação rica: não basta o token existir; o
sistema checa expiração, revogação, dispositivo, bloqueios e padrões de ameaça, e pode
revogar a sessão na hora.

## Modelo de dados
- `sessao`, `sessao_detail`, `device_detail` (ver doc 01).
- `usuario_lockout` — bloqueio de conta.
- `forbidden_device` / `usuario_forbidden_device` — dispositivos banidos (global e por usuário).
- `suspicious_activity_log`, `auto_action_log` — trilha de ameaças e ações automáticas.
- `sessao_ip_log` — histórico de IP da sessão.

## Caminho no código
- `src/middleware/sessionAuth.ts` (`authenticateSession`) → `SecureSessionService.validateSession`
  em `src/services/auth/sessionServiceSecure.ts`.
- Dentro de `validateSession`: lockout → dispositivo proibido → **fingerprint de dispositivo**
  (revoga em mismatch) → dispositivo confiável → troca de IP → `last_used_at`.
- `monitorThreats` (`src/middleware/threatDetection.ts`) alimenta o dashboard (doc 10).

## Experiência do usuário e jornada
Invisível quando tudo está certo: a pessoa só usa o app. Aparece quando algo foge do padrão:
- Login num aparelho muito diferente → a sessão antiga cai (impressão digital divergente).
- Muitas tentativas erradas → lockout temporário.
- Dispositivo banido → acesso negado.
O que ela sente: no dia a dia, nada (a segurança é silenciosa); num incidente, "fui
deslogada por segurança", o que é proteção, não bug.

## Regras que não são óbvias
- Fingerprint de dispositivo é um SINAL forjável, não uma barreira — protege contra replay
  ingênuo de token vazado, não contra XSS (ver `docs/ACHADOS_DE_SEGURANCA.md`).
- Senhas: Argon2id com pepper (prefixo a2p$), bcrypt legado migra no login.
- O device suspeito de um mismatch fica em `sessao_detail.suspicious_device_id` (não no
  suspicious_activity_log — esse é do caminho de rotação de IP). Ver o dashboard (doc 10).

## Autoavaliação
- Liste, na ordem, as checagens que `validateSession` faz a cada requisição.
- Por que o fingerprint de dispositivo é sinal e não barreira? Contra o que ele realmente protege?
- Onde fica registrado o dispositivo suspeito quando uma sessão cai por troca de device?
