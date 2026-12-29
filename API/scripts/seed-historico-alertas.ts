#!/usr/bin/env ts-node
/**
 * seed-historico-alertas.ts
 *
 * Povoa security_alert_historico com um episódio de CADA tipo de alerta,
 * apontando para linhas REAIS das tabelas de origem, para testar a sub-aba
 * "Histórico de alertas" (filtro de período, revisão, "Tabela de origem" →
 * ocorrências → registro com drill-down).
 *
 * O que cria:
 *   - 1 ip_block num IP de documentação (203.0.113.10, nunca roteável),
 *     vencendo em ~30 h → sustenta "Bloqueio expirando" (vira alerta real);
 *   - 1 auto_action_log com status 'failed', ligado a uma atividade suspeita
 *     existente → sustenta "Ação falhou" (vira alerta real por 7 dias);
 *   - 7 episódios no histórico, com estados variados (ativo, encerrado por
 *     revisão, encerrado porque a condição passou) e datas nos últimos 30 dias.
 * Não altera nenhum usuário (a quarentena é um episódio já encerrado).
 *
 * Uso (de API/), apontando para o banco de DEV:
 *   DATABASE_URL="postgresql://ecde_user:SENHA@127.0.0.1:5432/ecde_db" npx ts-node scripts/seed-historico-alertas.ts
 *   ... --limpar   → só remove o que este script criou
 *
 * Idempotente: tudo que cria leva a marca `seed = 'historico-alertas'`
 * (metadata do episódio, reason do bloqueio, error_message da ação) e é
 * removido no início de cada execução.
 */
import { PrismaClient } from '@prisma/client';

if (!process.env.DATABASE_URL) {
  console.error('Defina DATABASE_URL apontando para o banco de dev (veja o cabeçalho do script).');
  process.exit(1);
}
const prisma = new PrismaClient();
const MARCA = 'historico-alertas';
const IP_SEED = '203.0.113.10';
const h = (n: number) => n * 3_600_000;
const d = (n: number) => n * 24 * h(1);

async function limpar() {
  const eps = await prisma.securityAlertHistorico.deleteMany({ where: { metadata: { path: ['seed'], equals: MARCA } } });
  const blocos = await prisma.ipBlock.deleteMany({ where: { ip_address: IP_SEED, reason: { startsWith: `seed:${MARCA}` } } });
  const acoes = await prisma.autoActionLog.deleteMany({ where: { error_message: { startsWith: `seed:${MARCA}` } } });
  console.log(`limpo: ${eps.count} episódios, ${blocos.count} ip_block, ${acoes.count} auto_action_log`);
}

async function main() {
  await limpar();
  if (process.argv.includes('--limpar')) return;

  const agora = Date.now();

  // ── Linhas reais que os episódios vão referenciar ─────────────────────────
  const sessoes = await prisma.suspiciousActivityLog.findFirst({
    where: { reason: 'concurrent_session_anomaly' },
    orderBy: { created_at: 'desc' },
    select: {
      id: true, device_detail_id: true, risk_score: true, reviewed_at: true, details: true,
      sessao: { select: { usuario_id: true, ip_address: true } },
      login_attempt: { select: { usuario_id: true } },
    },
  });
  if (!sessoes) throw new Error('Nenhuma atividade concurrent_session_anomaly no banco; rode o app/seeds de segurança antes.');
  const usuarioId = sessoes.sessao?.usuario_id ?? sessoes.login_attempt?.usuario_id ?? null;
  const usuario = usuarioId ? await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
  }) : null;
  const nome = usuario?.usuario_nomes[0]?.nome ?? usuario?.email ?? 'usuário';

  // Outra razão não revisada ou qualquer outra, para um 2º "Não revisado" encerrado por condição
  const outra = await prisma.suspiciousActivityLog.findFirst({
    where: { reason: { not: 'concurrent_session_anomaly' }, risk_score: { gte: 7 } },
    orderBy: { created_at: 'desc' },
    select: { id: true, reason: true, risk_score: true, device_detail_id: true, created_at: true },
  });

  // Hora real com mais atividades de risco ≥ 8 → cluster
  const [horaCluster] = await prisma.$queryRaw<{ h: Date; n: number }[]>`
    SELECT date_trunc('hour', created_at) AS h, COUNT(*)::int AS n
    FROM suspicious_activity_log WHERE risk_score >= 8
    GROUP BY 1 ORDER BY 2 DESC LIMIT 1`;

  // Par IP + fingerprint mais frequente (risco ≥ 6) → ameaças repetidas
  const [par] = await prisma.$queryRaw<{ ip: string; fp: string | null; n: number; ultimo: Date }[]>`
    SELECT COALESCE(s.ip_address, 'unknown') AS ip, dd.fingerprint_hash AS fp, COUNT(*)::int AS n, MAX(sal.created_at) AS ultimo
    FROM suspicious_activity_log sal
    JOIN device_detail dd ON dd.id = sal.device_detail_id
    LEFT JOIN sessao s ON s.id = sal.sessao_id
    WHERE sal.risk_score >= 6
    GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 1`;

  // ── Linhas de origem que não existem no dev: bloqueio e ação falha ───────
  const bloqueio = await prisma.ipBlock.create({
    data: {
      ip_address: IP_SEED,
      reason: `seed:${MARCA} — bloqueio de teste para o histórico de alertas (IP de documentação, nunca roteável)`,
      risk_score: 7,
      blocked_at: new Date(agora - h(18)),
      expires_at: new Date(agora + h(30)),
    },
  });
  const acaoFalha = await prisma.autoActionLog.create({
    data: {
      suspicious_activity_log_id: sessoes.id,
      action_type: 'session_revoked',
      action_status: 'failed',
      device_detail_id: sessoes.device_detail_id,
      usuario_id: usuarioId,
      ip_address: sessoes.sessao?.ip_address ?? null,
      risk_score: sessoes.risk_score ?? 7,
      threat_reason: 'concurrent_session_anomaly',
      action_result: { seed: MARCA },
      executed_at: new Date(agora - d(2)),
      error_message: `seed:${MARCA} — sessão já revogada por outro processo (simulado)`,
    },
  });

  // ── Episódios ─────────────────────────────────────────────────────────────
  const detalhe = (() => {
    const dd: any = sessoes.details;
    const t = Array.isArray(dd?.threats) ? dd.threats[0] : null;
    return t?.details ?? dd ?? null;
  })();
  const base = { seed: MARCA };
  const episodios = [
    // 1. Não revisado: as sessões simultâneas de verdade, revisadas hoje
    {
      chave: `critical_unreviewed|concurrent_session_anomaly|${usuarioId ?? ''}|${usuarioId ? '' : sessoes.device_detail_id ?? ''}`,
      tipo: 'critical_unreviewed', severidade: 'warning',
      titulo: 'Atividade suspeita não revisada ×4 (Risco: 7)',
      descricao: `Sessões simultâneas de ${nome} — 4 abertas (seed)`,
      related_table: 'suspicious_activity_log', related_id: sessoes.id,
      metadata: { ...base, riskScore: 7, reason: 'concurrent_session_anomaly', usuarioId, usuarioNome: nome, iguais: 4, details: detalhe },
      primeira_vez_em: new Date(agora - d(5)), ultima_vez_em: new Date(agora - h(2)), vezes_visto: 460,
      encerrado_em: sessoes.reviewed_at ?? new Date(agora - h(1)), encerrado_motivo: 'revisado',
    },
    // 2. Não revisado de outra razão, que sumiu sem revisão (limpeza/retenção)
    ...(outra ? [{
      chave: `critical_unreviewed|${outra.reason}||${outra.device_detail_id ?? ''}`,
      tipo: 'critical_unreviewed', severidade: outra.risk_score! >= 9 ? 'critical' : 'warning',
      titulo: `Atividade suspeita não revisada (Risco: ${outra.risk_score})`,
      descricao: `${outra.reason} de Usuário desconhecido (seed)`,
      related_table: 'suspicious_activity_log', related_id: outra.id,
      metadata: { ...base, riskScore: outra.risk_score, reason: outra.reason, usuarioId: null, iguais: 1 },
      primeira_vez_em: new Date(agora - d(20)), ultima_vez_em: new Date(agora - d(12)), vezes_visto: 770,
      encerrado_em: new Date(agora - d(12)), encerrado_motivo: 'condicao_passou',
    }] : []),
    // 3. Cluster de alto risco na hora real mais cheia
    ...(horaCluster ? [{
      chave: 'high_risk_cluster', tipo: 'high_risk_cluster', severidade: horaCluster.n >= 10 ? 'critical' : 'warning',
      titulo: `Cluster de alto risco: ${horaCluster.n} eventos na última hora`,
      descricao: `${horaCluster.n} eventos de alto risco detectados (seed, hora real ${horaCluster.h.toISOString()})`,
      related_table: 'suspicious_activity_log', related_id: null,
      metadata: { ...base, eventCount: horaCluster.n, maxRiskScore: 8 },
      primeira_vez_em: new Date(horaCluster.h.getTime() + h(1)), ultima_vez_em: new Date(horaCluster.h.getTime() + h(1) + 45 * 60_000), vezes_visto: 4,
      encerrado_em: new Date(horaCluster.h.getTime() + h(2)), encerrado_motivo: 'condicao_passou',
    }] : []),
    // 4. Ameaças repetidas do par IP + fingerprint real
    ...(par ? [{
      chave: `repeated_threat|${par.ip}|${par.fp ?? ''}`, tipo: 'repeated_threat', severidade: par.n >= 5 ? 'critical' : 'warning',
      titulo: `${Math.min(par.n, 50)} ameaças repetidas detectadas`,
      descricao: `IP ${par.ip} gerou ${par.n} eventos suspeitos (seed)`,
      related_table: 'device_detail', related_id: par.ip,
      metadata: { ...base, ipAddress: par.ip, fingerprint: par.fp, threatCount: par.n, maxRiskScore: 9 },
      primeira_vez_em: new Date(par.ultimo.getTime() - h(20)), ultima_vez_em: new Date(par.ultimo.getTime() + h(3)), vezes_visto: 92,
      encerrado_em: new Date(par.ultimo.getTime() + h(24)), encerrado_motivo: 'condicao_passou',
    }] : []),
    // 5. Ação falhou (ativo: o motor vai adotar este episódio, mesma chave)
    {
      chave: `failed_action|${acaoFalha.id}`, tipo: 'failed_action', severidade: 'warning',
      titulo: 'Ação automática falhou: session_revoked',
      descricao: `${acaoFalha.error_message} - concurrent_session_anomaly (IP: ${acaoFalha.ip_address ?? 'N/A'})`,
      related_table: 'auto_action_log', related_id: acaoFalha.id,
      metadata: { ...base, actionType: 'session_revoked', actionStatus: 'failed', riskScore: 7, threatReason: 'concurrent_session_anomaly', ipAddress: acaoFalha.ip_address, usuarioId, usuarioNome: nome },
      primeira_vez_em: new Date(agora - d(2)), ultima_vez_em: new Date(agora), vezes_visto: 190,
      encerrado_em: null, encerrado_motivo: null,
    },
    // 6. Bloqueio expirando (ativo, idem)
    {
      chave: `expiring_block|${bloqueio.id}`, tipo: 'expiring_block', severidade: 'info',
      titulo: 'Bloqueio de IP expirando em 30h',
      descricao: `IP ${IP_SEED} será desbloqueado em 30 horas - Razão: ${bloqueio.reason}`,
      related_table: 'ip_block', related_id: bloqueio.id,
      metadata: { ...base, ipAddress: IP_SEED, reason: bloqueio.reason, riskScore: 7, hoursUntilExpiry: 30 },
      primeira_vez_em: new Date(agora - h(1)), ultima_vez_em: new Date(agora), vezes_visto: 5,
      encerrado_em: null, encerrado_motivo: null,
    },
    // 7. Comprador em quarentena: a medida saiu em D178, mas o episódio
    // antigo continua no histórico e a tela precisa saber mostrá-lo.
    ...(usuario ? [{
      chave: `comprador_em_quarentena|${usuario.id}|${new Date(agora - d(9)).toISOString()}`,
      tipo: 'comprador_em_quarentena', severidade: 'warning',
      titulo: 'Comprador em quarentena de compra',
      descricao: `${usuario.email}: dois vendedores recusaram comprovantes em 30 dias (seed). Decidir em /moderacao: liberar ou suspender.`,
      related_table: 'usuario', related_id: usuario.id,
      metadata: { ...base, automatica: true, usuarioId: usuario.id, usuarioNome: nome },
      primeira_vez_em: new Date(agora - d(9)), ultima_vez_em: new Date(agora - d(7)), vezes_visto: 200,
      encerrado_em: new Date(agora - d(7)), encerrado_motivo: 'condicao_passou',
    }] : []),
  ];

  for (const e of episodios) {
    await prisma.securityAlertHistorico.create({ data: e as any });
    console.log(`+ ${e.tipo.padEnd(24)} ${e.encerrado_em ? `encerrado (${e.encerrado_motivo})` : 'ativo'.padEnd(26)}  → ${e.related_table}`);
  }
  console.log(`\n${episodios.length} episódios criados. Abra Alertas de segurança → Histórico de alertas → "Tudo" e clique na tabela de origem.`);
  console.log(`Para remover: DATABASE_URL=... npx ts-node scripts/seed-historico-alertas.ts --limpar`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
