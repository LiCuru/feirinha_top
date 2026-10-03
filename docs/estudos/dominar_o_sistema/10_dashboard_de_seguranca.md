# 10 — Dashboard de segurança

> Parte III do currículo. Ver `00_GUIA_GERAL.md`. Pré: `06` (segurança da sessão), `11` (controle de acesso).

## Objetivo
Entender a ferramenta de operador de segurança: o que ela mostra (ameaças, dispositivos,
IPs, lockouts, atividades suspeitas) e de onde vêm esses dados. É ferramenta de ops
intencional, não scope creep.

## O que é
Um painel só para quem tem grant de leitura de segurança (`requireSecurityRead`), que reúne
num lugar o que o sistema registra sobre ameaças e acessos: para um operador investigar e
reagir a incidentes.

## Modelo de dados
- `suspicious_activity_log`, `auto_action_log` — ameaças detectadas e ações automáticas.
- `device_detail`, `sessao_detail` (incl. `suspicious_device_id`) — dispositivos e sessões.
- `usuario_lockout`, `forbidden_device` / `usuario_forbidden_device` — bloqueios.
- IP blocks e histórico; `usuario_username_slug` (auditoria de @).

## Caminho no código
- Rotas: `/admin/security/...` (`API/src/index.ts:1422+`) — alerts, lockouts, blacklisted-devices,
  **device-swaps** (a comparação de troca de device), device-detail-view, suspicious-activities,
  activity-logs, auto-action-logs, ip-blocks.
- Serviço: `src/services/security/securityDashboardService.ts` (ex.: `getDeviceSwaps`).
- Controllers: `src/controllers/securityDashboard.controllers.ts` e `deviceDetailView.controllers.ts`.
- Frontend: `frontend/src/views/SecurityDashboard.vue` + `stores/SecurityDashboardStore.ts`.

## Experiência do usuário e jornada
1. A operadora (você) entra no dashboard com grant de segurança.
2. Vê alertas e filas: lockouts ativos, dispositivos banidos, atividades suspeitas, IPs.
3. Numa troca de dispositivo (fingerprint mismatch), abre a aba "Trocas de dispositivo" e vê
   o device legítimo e o suspeito lado a lado, com as diferenças campo a campo.
4. Investiga um dispositivo ou usuário específico, bloqueia/desbloqueia um IP, revê um alerta.
O que você sente: "vejo o que está acontecendo com a segurança do sistema e consigo agir,
sem abrir o banco na mão".

## Regras que não são óbvias
- O painel é leitura para `requireSecurityRead`; ações (rever, bloquear) exigem admin.
- "Trocas de dispositivo" cruza `sessao_detail.device_detail_id` × `suspicious_device_id`
  (construído 2026-09-20) — a troca NÃO está no suspicious_activity_log (esse é de rotação de IP).
- Os dados vêm da detecção que roda em `monitorThreats`/`validateSession` (doc 06).
- É a sua bancada de resposta a incidente e, de quebra, portfólio de segurança.

## Autoavaliação
- Quais filas o dashboard reúne, e de onde cada dado vem?
- O que a aba "Trocas de dispositivo" cruza para mostrar legítimo vs suspeito?
- Qual a diferença entre quem pode LER o painel e quem pode AGIR nele?
