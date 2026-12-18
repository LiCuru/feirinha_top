import { IpLocalidadeService } from './ipLocalidadeService';
import { prisma } from '../../prismaClient';
import { avisarSeguranca } from './avisoSegurancaService';
import { SessionThreatDetector } from './threatDetection/detectors/SessionThreatDetector';

/** Razão gravada pelo SessionThreatDetector para sessões simultâneas de redes distintas. */
const REASON_SESSOES_SIMULTANEAS = 'concurrent_session_anomaly';

export interface SecurityAlert {
  id: string;
  type: 'critical_unreviewed' | 'failed_action' | 'expiring_block' | 'repeated_threat' | 'high_risk_cluster' | 'comprador_em_quarentena';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  timestamp: Date;
  relatedId?: string;
  relatedTable?: string;
  metadata?: any;
  /**
   * Identidade estável do alerta entre recálculos (tipo + referência). É o que
   * liga o card ao seu episódio em security_alert_historico: mesma chave
   * aparecendo de novo = mesmo episódio; chave que some = episódio encerrado.
   */
  chave: string;
}

/** Uma linha da tabela de origem ligada a um episódio do histórico. */
export interface OcorrenciaDeAlerta {
  tabela: string;
  id: string;
  quando: Date | null;
  resumo: string;
}

/** Linha do histórico de alertas, como a aba "Histórico" recebe. */
export interface SecurityAlertHistoricoItem {
  id: string;
  chave: string;
  type: SecurityAlert['type'];
  severity: SecurityAlert['severity'];
  title: string;
  description: string;
  relatedId: string | null;
  relatedTable: string | null;
  metadata: any;
  primeiraVezEm: Date;
  ultimaVezEm: Date;
  vezesVisto: number;
  encerradoEm: Date | null;
  encerradoMotivo: 'revisado' | 'condicao_passou' | null;
  /** Para critical_unreviewed: a revisão gravada na atividade representante. */
  revisao: { por: string | null; porEmail: string | null; em: Date | null; nota: string | null } | null;
}

export interface AlertSummary {
  critical: number;
  warning: number;
  info: number;
  total: number;
}

/** Campos do usuário que um alerta mostra (id + nome mais recente). */
const SELECT_USUARIO_DO_ALERTA = {
  id: true,
  usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } },
};

export class SecurityAlertService {
  /**
   * Get all security alerts
   */
  static async getSecurityAlerts(): Promise<{
    alerts: SecurityAlert[];
    summary: AlertSummary;
  }> {
    const alerts: SecurityAlert[] = [];

    // 1. Critical Unreviewed Suspicious Activities
    const unreviewedActivities = await this.getCriticalUnreviewedActivities();
    alerts.push(...unreviewedActivities);

    // 2. Failed Auto-Actions
    const failedActions = await this.getFailedAutoActions();
    alerts.push(...failedActions);

    // 3. Expiring IP Blocks
    const expiringBlocks = await this.getExpiringIPBlocks();
    alerts.push(...expiringBlocks);

    // 4. Repeated Threats (same IP, multiple high-risk events in last 24h)
    const repeatedThreats = await this.getRepeatedThreats();
    alerts.push(...repeatedThreats);

    // 5. High-Risk Score Clustering (many high-risk events in last hour)
    const highRiskClusters = await this.getHighRiskClusters();
    alerts.push(...highRiskClusters);

    // 6. D56 — compradores em quarentena de compra (comprovantes recusados por
    //    vendedores distintos): a conta espera decisão humana (liberar/suspender).
    alerts.push(...(await this.getCompradoresEmQuarentena()));

    // Sort by severity and timestamp (most recent first)
    alerts.sort((a, b) => {
      const severityOrder = { critical: 0, warning: 1, info: 2 };
      const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
      if (severityDiff !== 0) return severityDiff;
      return b.timestamp.getTime() - a.timestamp.getTime();
    });

    const summary = this.calculateSummary(alerts);

    // Auditoria: todo cálculo alimenta security_alert_historico. Uma falha
    // aqui não pode derrubar a tela de alertas.
    try {
      await this.registrarHistorico(alerts);
    } catch (e: any) {
      console.error('[SecurityAlerts] Falha ao registrar histórico:', e?.message ?? e);
    }

    return { alerts, summary };
  }

  // ─── Histórico (auditoria) ──────────────────────────────────────────────────

  /**
   * Concilia os alertas calculados agora com os episódios abertos:
   * - chave nova → abre episódio;
   * - chave já aberta → atualiza texto/severidade/metadata, ultima_vez_em, vezes_visto;
   * - episódio aberto cuja chave não voltou → encerra (condicao_passou).
   * Quem revisa uma atividade encerra o episódio na hora, com motivo 'revisado'
   * (markActivityAsReviewed), antes deste recálculo.
   */
  static async registrarHistorico(alerts: SecurityAlert[]): Promise<{ abertos: number; atualizados: number; encerrados: number }> {
    const agora = new Date();
    const abertos = await prisma.securityAlertHistorico.findMany({
      where: { encerrado_em: null },
      select: { id: true, chave: true },
    });
    const abertoPorChave = new Map(abertos.map(a => [a.chave, a.id]));

    // Dois cards com a mesma chave no mesmo cálculo (não deveria acontecer)
    // contam como um: o índice único entre abertos exige isso.
    const atuais = new Map<string, SecurityAlert>();
    for (const a of alerts) if (!atuais.has(a.chave)) atuais.set(a.chave, a);

    let novos = 0, atualizados = 0;
    /** Os alertas que abriram episódio neste cálculo: são eles que geram o aviso. */
    const nascidos: SecurityAlert[] = [];
    await prisma.$transaction(async tx => {
      for (const [chave, a] of atuais) {
        const dados = {
          tipo: a.type,
          severidade: a.severity,
          titulo: a.title.slice(0, 300),
          descricao: a.description,
          related_table: a.relatedTable ?? null,
          related_id: a.relatedId ?? null,
          metadata: a.metadata ?? undefined,
          ultima_vez_em: agora,
        };
        const id = abertoPorChave.get(chave);
        if (id) {
          await tx.securityAlertHistorico.update({ where: { id }, data: { ...dados, vezes_visto: { increment: 1 } } });
          atualizados++;
        } else {
          await tx.securityAlertHistorico.create({ data: { chave, ...dados, primeira_vez_em: agora } });
          novos++;
          nascidos.push(a);
        }
      }
      const sumiram = abertos.filter(a => !atuais.has(a.chave)).map(a => a.id);
      if (sumiram.length) {
        await tx.securityAlertHistorico.updateMany({
          where: { id: { in: sumiram }, encerrado_em: null },
          data: { encerrado_em: agora, encerrado_motivo: 'condicao_passou' },
        });
      }
      return sumiram.length;
    });
    const encerrados = abertos.filter(a => !atuais.has(a.chave)).length;
    // 2026-12-18: alerta crítico ou de aviso que acabou de nascer avisa quem
    // cuida da segurança (sino e celular). Só depois de gravado; nunca lança.
    if (nascidos.length) await avisarSeguranca(nascidos);
    return { abertos: novos, atualizados, encerrados };
  }

  /**
   * As linhas da tabela de origem que sustentaram um episódio do histórico —
   * o que o operador abre ao clicar no nome da tabela. Cada ocorrência leva ao
   * modal de registro (drill-down por FK), então a tabela precisa estar no
   * catálogo `tabela`, que só é preenchido quando a API grava nela.
   *
   * O que conta como "ligado ao alerta", por tipo:
   * - critical_unreviewed: mesma razão + mesmo usuário (ou aparelho, sem
   *   usuário), criadas até a última vez em que o alerta foi visto;
   * - repeated_threat: risco ≥ 6, mesmo IP de sessão + fingerprint, nas 24h
   *   antes do início até a última vez visto;
   * - high_risk_cluster: risco ≥ 8, na hora antes do início até a última vez visto;
   * - failed_action / expiring_block / comprador_em_quarentena: a linha referida.
   */
  static async ocorrenciasDoEpisodio(id: string): Promise<{ tabela: string; ocorrencias: OcorrenciaDeAlerta[] } | null> {
    const ep = await prisma.securityAlertHistorico.findUnique({ where: { id } });
    if (!ep) return null;
    const fim = ep.ultima_vez_em;
    const LIMITE = 200;
    const meta: any = ep.metadata ?? {};

    const resumoAtividade = (r: { risk_score: number | null; reason: string | null; auto_action_taken: string | null; reviewed_at: Date | null; reviewer?: { email: string } | null }) =>
      `risco ${r.risk_score ?? '—'} · ${r.reason ?? 'sem razão'}${r.auto_action_taken ? ` · ação: ${r.auto_action_taken}` : ''}` +
      (r.reviewed_at ? ` · revisada por ${r.reviewer?.email ?? '?'}` : ' · não revisada');
    const selectAtividade = {
      id: true, created_at: true, risk_score: true, reason: true, auto_action_taken: true,
      reviewed_at: true, reviewer: { select: { email: true } },
    } as const;

    let tabela = ep.related_table ?? 'suspicious_activity_log';
    let ocorrencias: OcorrenciaDeAlerta[] = [];

    switch (ep.tipo) {
      case 'critical_unreviewed': {
        // chave = critical_unreviewed|razão|usuário|aparelho (aparelho só sem usuário)
        const [, razao, usuarioId, deviceId] = ep.chave.split('|');
        tabela = 'suspicious_activity_log';
        const where: any = { reason: razao || null, created_at: { lte: fim } };
        if (usuarioId) {
          where.OR = [
            { sessao:                 { usuario_id: usuarioId } },
            { login_attempt:          { usuario_id: usuarioId } },
            { two_factor_attempt:     { usuario_id: usuarioId } },
            { password_reset_attempt: { usuario_id: usuarioId } },
            { forbidden_activity_log: { usuario_id: usuarioId } },
          ];
        } else {
          where.device_detail_id = deviceId || null;
        }
        const rows = await prisma.suspiciousActivityLog.findMany({ where, orderBy: { created_at: 'desc' }, take: LIMITE, select: selectAtividade });
        ocorrencias = rows.map(r => ({ tabela, id: r.id, quando: r.created_at, resumo: resumoAtividade(r) }));
        break;
      }
      case 'repeated_threat': {
        tabela = 'suspicious_activity_log';
        const desde = new Date(ep.primeira_vez_em.getTime() - 24 * 3_600_000);
        const ip: string | null = meta.ipAddress && meta.ipAddress !== 'unknown' ? meta.ipAddress : null;
        const rows = await prisma.suspiciousActivityLog.findMany({
          where: {
            risk_score: { gte: 6 },
            created_at: { gte: desde, lte: fim },
            sessao: ip ? { ip_address: ip } : undefined,
            ...(ip ? {} : { sessao_id: null }),
            device_detail: meta.fingerprint ? { fingerprint_hash: meta.fingerprint } : undefined,
          },
          orderBy: { created_at: 'desc' }, take: LIMITE, select: selectAtividade,
        });
        ocorrencias = rows.map(r => ({ tabela, id: r.id, quando: r.created_at, resumo: resumoAtividade(r) }));
        break;
      }
      case 'high_risk_cluster': {
        tabela = 'suspicious_activity_log';
        const desde = new Date(ep.primeira_vez_em.getTime() - 3_600_000);
        const rows = await prisma.suspiciousActivityLog.findMany({
          where: { risk_score: { gte: 8 }, created_at: { gte: desde, lte: fim } },
          orderBy: { created_at: 'desc' }, take: LIMITE, select: selectAtividade,
        });
        ocorrencias = rows.map(r => ({ tabela, id: r.id, quando: r.created_at, resumo: resumoAtividade(r) }));
        break;
      }
      case 'failed_action': {
        tabela = 'auto_action_log';
        const r = ep.related_id ? await prisma.autoActionLog.findUnique({
          where: { id: ep.related_id },
          select: { id: true, executed_at: true, action_type: true, action_status: true, error_message: true, threat_reason: true },
        }) : null;
        if (r) ocorrencias = [{ tabela, id: r.id, quando: r.executed_at, resumo: `${r.action_type} · ${r.action_status} · ${r.threat_reason}${r.error_message ? ` · ${r.error_message}` : ''}` }];
        break;
      }
      case 'expiring_block': {
        tabela = 'ip_block';
        const r = ep.related_id ? await prisma.ipBlock.findUnique({
          where: { id: ep.related_id },
          select: { id: true, blocked_at: true, expires_at: true, unblocked_at: true, ip_address: true, reason: true },
        }) : null;
        if (r) ocorrencias = [{ tabela, id: r.id, quando: r.blocked_at, resumo: `IP ${r.ip_address} · ${r.reason} · vence ${r.expires_at.toISOString()}${r.unblocked_at ? ' · desbloqueado' : ''}` }];
        break;
      }
      case 'comprador_em_quarentena': {
        tabela = 'usuario';
        const r = ep.related_id ? await prisma.usuario.findUnique({
          where: { id: ep.related_id },
          select: { id: true, email: true, compra_bloqueada_em: true, compra_bloqueada_motivo: true },
        }) : null;
        if (r) ocorrencias = [{ tabela, id: r.id, quando: r.compra_bloqueada_em, resumo: `${r.email} · ${r.compra_bloqueada_motivo ?? 'sem motivo registrado'}${r.compra_bloqueada_em ? '' : ' · quarentena já liberada'}` }];
        break;
      }
    }

    // O modal de registro só abre tabelas do catálogo; ip_block, por exemplo,
    // nunca passa pelo log de atividade e por isso pode não estar lá.
    await prisma.tabela.upsert({ where: { nome: tabela }, create: { nome: tabela }, update: {}, select: { id: true } }).catch(() => {});

    return { tabela, ocorrencias };
  }

  /** Encerra, como 'revisado', o episódio aberto desta chave (se houver). */
  private static async encerrarEpisodioRevisado(chave: string): Promise<void> {
    await prisma.securityAlertHistorico.updateMany({
      where: { chave, encerrado_em: null },
      data: { encerrado_em: new Date(), encerrado_motivo: 'revisado' },
    });
  }

  /**
   * Episódios que estiveram ativos em algum momento do período [desde, ate]
   * (nasceram antes do fim e foram vistos depois do início). Mais recentes
   * primeiro. Para 'critical_unreviewed', traz a revisão gravada na atividade.
   */
  static async listarHistorico(filtro: {
    desde?: Date | null;
    ate?: Date | null;
    tipo?: string | null;
    severidade?: string | null;
    limit?: number;
  } = {}): Promise<SecurityAlertHistoricoItem[]> {
    const where: any = {};
    if (filtro.ate)   where.primeira_vez_em = { lte: filtro.ate };
    if (filtro.desde) where.ultima_vez_em   = { gte: filtro.desde };
    if (filtro.tipo)       where.tipo       = filtro.tipo;
    if (filtro.severidade) where.severidade = filtro.severidade;

    const rows = await prisma.securityAlertHistorico.findMany({
      where,
      orderBy: { primeira_vez_em: 'desc' },
      take: Math.min(Math.max(filtro.limit ?? 500, 1), 2000),
    });

    // Revisão: a atividade representante do card (related_id) guarda quem/quando/nota.
    const idsAtividade = rows
      .filter(r => r.related_table === 'suspicious_activity_log' && r.related_id)
      .map(r => r.related_id as string);
    const revisoes = idsAtividade.length
      ? await prisma.suspiciousActivityLog.findMany({
          where: { id: { in: idsAtividade } },
          select: { id: true, reviewed_by: true, reviewed_at: true, review_note: true, reviewer: { select: { email: true } } },
        })
      : [];
    const revisaoDe = new Map(revisoes.map(r => [r.id, r]));

    return rows.map(r => {
      const rev = r.related_id ? revisaoDe.get(r.related_id) : undefined;
      return {
        id: r.id,
        chave: r.chave,
        type: r.tipo as SecurityAlert['type'],
        severity: r.severidade as SecurityAlert['severity'],
        title: r.titulo,
        description: r.descricao,
        relatedId: r.related_id,
        relatedTable: r.related_table,
        metadata: r.metadata ?? null,
        primeiraVezEm: r.primeira_vez_em,
        ultimaVezEm: r.ultima_vez_em,
        vezesVisto: r.vezes_visto,
        encerradoEm: r.encerrado_em,
        encerradoMotivo: (r.encerrado_motivo as any) ?? null,
        revisao: rev && rev.reviewed_by
          ? { por: rev.reviewed_by, porEmail: rev.reviewer?.email ?? null, em: rev.reviewed_at, nota: rev.review_note }
          : null,
      };
    });
  }

  /**
   * O detalhe da ameaça `reason` dentro do JSON gravado (ou o próprio JSON, no
   * formato antigo), como está no banco — sem consultas. É o que a aba de logs
   * usa para mostrar, numa atividade já revisada, o retrato que o detector
   * tirou na hora (sessões simultâneas etc.).
   */
  static detalheGravado(details: unknown, reason: string | null): any | null {
    const d: any = details;
    if (!d || typeof d !== 'object') return null;
    if (Array.isArray(d.threats)) {
      const t = d.threats.find((x: any) => x?.reason === reason || x?.type === reason) ?? d.threats[0];
      return t?.details ?? null;
    }
    if (d.sessoes || d.detected !== undefined) return d;
    return null;
  }

  /** `detalheGravado` com a localidade das sessões completada (cache/privado). */
  private static async detalheDaAmeaca(details: unknown, reason: string | null): Promise<any | null> {
    let det: any = this.detalheGravado(details, reason);
    if (!det) return null;
    if (Array.isArray(det.sessoes)) {
      const sessoes = await Promise.all(det.sessoes.map(async (sx: any) => ({
        ...sx,
        localidade: sx.localidade ?? await IpLocalidadeService.localidadeDoIP(sx.ip),
      })));
      det = { ...det, sessoes };
    }
    return det;
  }

  /**
   * Descrição legível. Para sessões simultâneas, o IP e a localidade de CADA
   * sessão aberta vão no texto — é o que o operador precisa para julgar sem
   * abrir mais nada.
   */
  private static descreverAtividade(reason: string | null, usuarioNome: string | null, ip: string | null, detalhe: any): string {
    const quem = usuarioNome || 'Usuário desconhecido';
    if (reason === 'concurrent_session_anomaly' && Array.isArray(detalhe?.sessoes) && detalhe.sessoes.length) {
      const partes = detalhe.sessoes.map((sx: any) =>
        `${sx.ip ?? 'IP desconhecido'} (${sx.localidade ?? 'localidade desconhecida'}${sx.dispositivo ? ` · ${sx.dispositivo}` : ''}${sx.atual ? ' · atual' : ''})`);
      return `Sessões simultâneas de ${quem} — ${detalhe.sessoes.length} abertas: ${partes.join('; ')}`;
    }
    return `${reason || 'Atividade suspeita'} de ${quem} (IP: ${ip || 'N/A'})`;
  }

  /**
   * Get critical unreviewed suspicious activities
   */
  private static async getCriticalUnreviewedActivities(): Promise<SecurityAlert[]> {
    const rows = await prisma.suspiciousActivityLog.findMany({
      where:   { reviewed_by: null, risk_score: { gte: 7 } },
      orderBy: [{ risk_score: 'desc' }, { created_at: 'desc' }],
      take: 50,
      select: {
        id: true,
        risk_score: true,
        reason: true,
        details: true,
        created_at: true,
        device_detail_id: true,
        sessao: {
          select: {
            ip_address: true,
            usuario: { select: SELECT_USUARIO_DO_ALERTA },
          },
        },
        // Sessões simultâneas detectadas no login ficam ligadas à tentativa de
        // login (a sessão ainda está nascendo); 2FA/reset/acesso proibido idem.
        login_attempt:          { select: { usuario: { select: SELECT_USUARIO_DO_ALERTA } } },
        two_factor_attempt:     { select: { usuario: { select: SELECT_USUARIO_DO_ALERTA } } },
        password_reset_attempt: { select: { usuario: { select: SELECT_USUARIO_DO_ALERTA } } },
        forbidden_activity_log: { select: { usuario: { select: SELECT_USUARIO_DO_ALERTA } } },
      },
    });

    const usuarioDe = (a: typeof rows[number]) =>
      a.sessao?.usuario
      ?? a.login_attempt?.usuario
      ?? a.two_factor_attempt?.usuario
      ?? a.password_reset_attempt?.usuario
      ?? a.forbidden_activity_log?.usuario
      ?? null;

    // Sessões simultâneas: o card some sozinho quando a condição passou (a
    // pessoa ficou com uma sessão só, ou todas na mesma rede), como os outros
    // cards calculados. A linha continua no log, não revisada; o histórico de
    // alertas encerra o episódio com 'condicao_passou'.
    const resolvidos = await this.usuariosComSessoesSimultaneasResolvidas(
      rows.filter(a => a.reason === REASON_SESSOES_SIMULTANEAS).map(a => usuarioDe(a)?.id ?? null),
    );
    const condicaoPassou = (reason: string | null, usuarioId: string | null) =>
      reason === REASON_SESSOES_SIMULTANEAS && !!usuarioId && resolvidos.has(usuarioId);

    // Alertas IGUAIS (mesma razão + mesmo usuário; sem sessão, mesmo aparelho)
    // viram UM card com a contagem: revisar um revisa o grupo inteiro. Sem isso,
    // revisar um só trazia o próximo idêntico e parecia que nada acontecia.
    const grupos = await this.contarIguaisNaoRevisados();
    const vistos = new Set<string>();
    const unicos = rows.filter(a => {
      if (condicaoPassou(a.reason, usuarioDe(a)?.id ?? null)) return false;
      const k = this.chaveDeIgualdade(a.reason, usuarioDe(a)?.id ?? null, a.device_detail_id);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });

    return Promise.all(unicos.map(async activity => {
      const usuario     = usuarioDe(activity);
      const iguais = grupos.get(this.chaveDeIgualdade(activity.reason, usuario?.id ?? null, activity.device_detail_id)) ?? 1;
      const ip_address  = activity.sessao?.ip_address ?? null;
      const usuario_id  = usuario?.id ?? null;
      const usuario_nome = usuario?.usuario_nomes[0]?.nome ?? null;
      const riskScore   = activity.risk_score ?? 0;
      // `details` no banco é { count, threats: [{ reason, details }] }; o
      // modal lê o detalhe da AMEAÇA (sessoes, locations). Localidade que o
      // detector não resolveu na hora é completada agora (cache/privado).
      const detalhe = await this.detalheDaAmeaca(activity.details, activity.reason);
      const descricao = this.descreverAtividade(activity.reason, usuario_nome, ip_address, detalhe);
      return {
        id: activity.id,
        chave: `critical_unreviewed|${this.chaveDeIgualdade(activity.reason, usuario_id, activity.device_detail_id)}`,
        type: 'critical_unreviewed' as const,
        severity: riskScore >= 9 ? 'critical' as const : 'warning' as const,
        title: iguais > 1
          ? `Atividade suspeita não revisada ×${iguais} (Risco: ${riskScore})`
          : `Atividade suspeita não revisada (Risco: ${riskScore})`,
        description: descricao,
        timestamp: new Date(activity.created_at),
        relatedId: activity.id,
        relatedTable: 'suspicious_activity_log',
        metadata: {
          riskScore,
          reason: activity.reason,
          ipAddress: ip_address,
          usuarioId: usuario_id,
          usuarioNome: usuario_nome,
          /** Quantas atividades iguais (mesma razão + usuário/aparelho) este card representa. */
          iguais,
          // Snapshot do detector (sessões simultâneas etc.) — o modal desenha.
          details: detalhe ?? activity.details ?? null,
        },
      };
    }));
  }

  /** Entre os usuários dados, quais NÃO têm mais sessões simultâneas de redes distintas. */
  private static async usuariosComSessoesSimultaneasResolvidas(usuarioIds: Array<string | null>): Promise<Set<string>> {
    const ids = [...new Set(usuarioIds.filter((x): x is string => !!x))];
    const resolvidos = new Set<string>();
    await Promise.all(ids.map(async (id) => {
      if (!(await SessionThreatDetector.anomaliaDeSessoesPersiste(id))) resolvidos.add(id);
    }));
    return resolvidos;
  }

  /** Chave de "atividade igual": razão + usuário da sessão; sem sessão, o aparelho. */
  private static chaveDeIgualdade(reason: string | null, usuarioId: string | null, deviceDetailId: string | null): string {
    return `${reason ?? ''}|${usuarioId ?? ''}|${usuarioId ? '' : (deviceDetailId ?? '')}`;
  }

  /** Contagem de atividades não revisadas (risco ≥ 7) por chave de igualdade. */
  private static async contarIguaisNaoRevisados(): Promise<Map<string, number>> {
    const rows = await prisma.$queryRaw<Array<{ reason: string | null; usuario_id: string | null; device_detail_id: string | null; n: number }>>`
      SELECT l.reason,
             COALESCE(s.usuario_id, la.usuario_id, tfa.usuario_id, pr.usuario_id, ual.usuario_id) AS usuario_id,
             l.device_detail_id, COUNT(*)::int AS n
      FROM suspicious_activity_log l
      LEFT JOIN sessao                 s   ON s.id   = l.sessao_id
      LEFT JOIN login_attempt          la  ON la.id  = l.login_attempt_id
      LEFT JOIN two_factor_attempt     tfa ON tfa.id = l.two_factor_attempt_id
      LEFT JOIN password_reset_attempt pr  ON pr.id  = l.password_reset_attempt_id
      LEFT JOIN user_activity_log      ual ON ual.id = l.forbidden_user_activity_log_id
      WHERE l.reviewed_by IS NULL AND l.risk_score >= 7
      GROUP BY 1, 2, 3
    `;
    const m = new Map<string, number>();
    for (const r of rows) {
      const k = this.chaveDeIgualdade(r.reason, r.usuario_id, r.device_detail_id);
      m.set(k, (m.get(k) ?? 0) + Number(r.n));
    }
    return m;
  }

  /**
   * Get failed auto-actions
   */
  private static async getFailedAutoActions(): Promise<SecurityAlert[]> {
    const cutoff = new Date(Date.now() - 7 * 24 * 3_600_000);
    const rows = await prisma.autoActionLog.findMany({
      where: {
        AND: [
          { OR: [{ action_status: { not: 'executed' } }, { error_message: { not: null } }] },
          { executed_at: { gt: cutoff } },
        ],
      },
      orderBy: { executed_at: 'desc' },
      take: 30,
      select: {
        id: true,
        action_type: true,
        action_status: true,
        error_message: true,
        risk_score: true,
        threat_reason: true,
        ip_address: true,
        executed_at: true,
        usuario: {
          select: {
            id: true,
            usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
          },
        },
      },
    });

    return rows.map(action => {
      const usuario_id   = action.usuario?.id ?? null;
      const usuario_nome = action.usuario?.usuario_nomes[0]?.nome ?? null;
      return {
        id: action.id,
        chave: `failed_action|${action.id}`,
        type: 'failed_action' as const,
        severity: 'warning' as const,
        title: `Ação automática falhou: ${action.action_type}`,
        description: `${action.error_message || 'Erro na execução'} - ${action.threat_reason} (IP: ${action.ip_address || 'N/A'})`,
        timestamp: new Date(action.executed_at),
        relatedId: action.id,
        relatedTable: 'auto_action_log',
        metadata: {
          actionType: action.action_type,
          actionStatus: action.action_status,
          errorMessage: action.error_message,
          riskScore: action.risk_score,
          threatReason: action.threat_reason,
          ipAddress: action.ip_address,
          usuarioId: usuario_id,
          usuarioNome: usuario_nome,
        },
      };
    });
  }

  /**
   * Get expiring IP blocks (within next 48 hours)
   */
  private static async getExpiringIPBlocks(): Promise<SecurityAlert[]> {
    const now = new Date();
    const in48h = new Date(now.getTime() + 48 * 3_600_000);
    const expiringBlocks = await prisma.ipBlock.findMany({
      where:   { unblocked_at: null, expires_at: { gt: now, lte: in48h } },
      orderBy: { expires_at: 'asc' },
      take: 30,
      select: {
        id: true,
        ip_address: true,
        reason: true,
        risk_score: true,
        blocked_at: true,
        expires_at: true,
        blocked_by_user: {
          select: {
            id: true,
            usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
          },
        },
      },
    });

    return expiringBlocks.map(block => {
      const blocked_by_id   = block.blocked_by_user?.id ?? null;
      const blocked_by_nome = block.blocked_by_user?.usuario_nomes[0]?.nome ?? null;
      const hoursUntilExpiry = Math.round(
        (new Date(block.expires_at).getTime() - Date.now()) / (1000 * 60 * 60)
      );

      return {
        id: block.id,
        chave: `expiring_block|${block.id}`,
        type: 'expiring_block' as const,
        severity: hoursUntilExpiry <= 6 ? 'warning' as const : 'info' as const,
        title: `Bloqueio de IP expirando em ${hoursUntilExpiry}h`,
        description: `IP ${block.ip_address} será desbloqueado em ${hoursUntilExpiry} horas - Razão: ${block.reason}`,
        timestamp: new Date(block.expires_at),
        relatedId: block.id,
        relatedTable: 'ip_block',
        metadata: {
          ipAddress: block.ip_address,
          reason: block.reason,
          riskScore: block.risk_score,
          blockedAt: block.blocked_at,
          expiresAt: block.expires_at,
          hoursUntilExpiry,
          blockedById: blocked_by_id,
          blockedByNome: blocked_by_nome,
        },
      };
    });
  }

  /**
   * Get repeated threats from same IP/device (multiple high-risk events in 24h)
   */
  /** D56: contas em quarentena de compra, mais recentes primeiro. */
  private static async getCompradoresEmQuarentena(): Promise<SecurityAlert[]> {
    const rows = await prisma.usuario.findMany({
      where: { compra_bloqueada_em: { not: null } },
      orderBy: { compra_bloqueada_em: 'desc' },
      take: 20,
      select: { id: true, email: true, compra_bloqueada_em: true, compra_bloqueada_motivo: true, compra_bloqueada_por: true },
    });
    return rows.map((u) => ({
      id: `quarentena_${u.id}`,
      chave: `comprador_em_quarentena|${u.id}|${u.compra_bloqueada_em!.toISOString()}`,
      type: 'comprador_em_quarentena' as const,
      severity: 'warning' as const,
      title: 'Comprador em quarentena de compra',
      description: `${u.email}: ${u.compra_bloqueada_motivo ?? 'sem motivo registrado'} (${u.compra_bloqueada_por ? 'pela moderação' : 'automática'}). Decidir em /moderacao: liberar ou suspender.`,
      timestamp: u.compra_bloqueada_em!,
      relatedId: u.id,
      relatedTable: 'usuario',
      metadata: { automatica: !u.compra_bloqueada_por },
    }));
  }

  private static async getRepeatedThreats(): Promise<SecurityAlert[]> {
    // Kept as raw SQL: groups by columns from JOINed tables and uses
    // STRING_AGG(DISTINCT ...) / AVG / HAVING — none expressible via
    // prisma.groupBy (which only groups by the queried model's own columns
    // and has no string-aggregation).
    const repeatedThreats = await prisma.$queryRaw<Array<{
      ip_address: string;
      fingerprint: string | null;
      threat_count: bigint;
      avg_risk_score: number;
      max_risk_score: number;
      latest_threat: Date;
      reasons: string;
    }>>`
      SELECT 
        COALESCE(s.ip_address, 'unknown') as ip_address,
        dd.fingerprint_hash as fingerprint,
        COUNT(*) as threat_count,
        AVG(sal.risk_score)::INTEGER as avg_risk_score,
        MAX(sal.risk_score) as max_risk_score,
        MAX(sal.created_at) as latest_threat,
        STRING_AGG(DISTINCT sal.reason, ', ') as reasons
      FROM suspicious_activity_log sal
      JOIN device_detail dd ON sal.device_detail_id = dd.id
      LEFT JOIN sessao s ON sal.sessao_id = s.id
      WHERE sal.created_at > NOW() - INTERVAL '24 hours'
        AND sal.risk_score >= 6
      GROUP BY s.ip_address, dd.fingerprint_hash
      HAVING COUNT(*) >= 3
      ORDER BY COUNT(*) DESC, MAX(sal.risk_score) DESC
      LIMIT 20
    `;

    return repeatedThreats.map(threat => {
      const threatCount = Number(threat.threat_count);
      return {
        id: `repeated_${threat.ip_address}_${threat.fingerprint}`,
        chave: `repeated_threat|${threat.ip_address}|${threat.fingerprint ?? ''}`,
        type: 'repeated_threat' as const,
        severity: threatCount >= 5 || threat.max_risk_score >= 9 ? 'critical' as const : 'warning' as const,
        title: `${threatCount} ameaças repetidas detectadas`,
        description: `IP ${threat.ip_address} gerou ${threatCount} eventos suspeitos nas últimas 24h - Razões: ${threat.reasons}`,
        timestamp: new Date(threat.latest_threat),
        relatedId: threat.ip_address,
        relatedTable: 'device_detail',
        metadata: {
          ipAddress: threat.ip_address,
          fingerprint: threat.fingerprint,
          threatCount: threatCount,
          avgRiskScore: threat.avg_risk_score,
          maxRiskScore: threat.max_risk_score,
          reasons: threat.reasons,
        },
      };
    });
  }

  /**
   * Get high-risk score clustering (many high-risk events in last hour)
   */
  private static async getHighRiskClusters(): Promise<SecurityAlert[]> {
    // Kept as raw SQL: STRING_AGG(DISTINCT ...) + AVG + HAVING aggregate have
    // no prisma.groupBy equivalent.
    const clusters = await prisma.$queryRaw<Array<{
      event_count: bigint;
      avg_risk_score: number;
      max_risk_score: number;
      reasons: string;
      latest_event: Date;
    }>>`
      SELECT 
        COUNT(*) as event_count,
        AVG(risk_score)::INTEGER as avg_risk_score,
        MAX(risk_score) as max_risk_score,
        STRING_AGG(DISTINCT reason, ', ') as reasons,
        MAX(created_at) as latest_event
      FROM suspicious_activity_log
      WHERE created_at > NOW() - INTERVAL '1 hour'
        AND risk_score >= 8
      HAVING COUNT(*) >= 5
    `;

    return clusters.map(cluster => {
      const eventCount = Number(cluster.event_count);
      return {
        id: `cluster_${Date.now()}`,
        // Um cluster só existe por vez (janela global de 1h): chave fixa, e o
        // episódio dura enquanto a janela continuar cheia.
        chave: 'high_risk_cluster',
        type: 'high_risk_cluster' as const,
        severity: eventCount >= 10 ? 'critical' as const : 'warning' as const,
        title: `Cluster de alto risco: ${eventCount} eventos na última hora`,
        description: `${eventCount} eventos de alto risco detectados (Risco médio: ${cluster.avg_risk_score}) - Razões: ${cluster.reasons}`,
        timestamp: new Date(cluster.latest_event),
        relatedId: undefined,
        relatedTable: 'suspicious_activity_log',
        metadata: {
          eventCount: eventCount,
          avgRiskScore: cluster.avg_risk_score,
          maxRiskScore: cluster.max_risk_score,
          reasons: cluster.reasons,
        },
      };
    });
  }

  /**
   * Calculate alert summary
   */
  private static calculateSummary(alerts: SecurityAlert[]): AlertSummary {
    return {
      critical: alerts.filter(a => a.severity === 'critical').length,
      warning: alerts.filter(a => a.severity === 'warning').length,
      info: alerts.filter(a => a.severity === 'info').length,
      total: alerts.length,
    };
  }

  /**
   * Mark suspicious activity as reviewed
   */
  static async markActivityAsReviewed(activityId: string, reviewedBy: string): Promise<{ revisadas: number }> {
    const alvo = await prisma.suspiciousActivityLog.findUnique({
      where: { id: activityId },
      select: {
        id: true, reason: true, device_detail_id: true,
        sessao:                 { select: { usuario_id: true } },
        login_attempt:          { select: { usuario_id: true } },
        two_factor_attempt:     { select: { usuario_id: true } },
        password_reset_attempt: { select: { usuario_id: true } },
        forbidden_activity_log: { select: { usuario_id: true } },
      },
    });
    if (!alvo) throw new Error('Atividade suspeita não encontrada');

    const agora = new Date();
    await prisma.suspiciousActivityLog.update({
      where: { id: alvo.id },
      data:  { reviewed_by: reviewedBy, reviewed_at: agora },
    });

    // O usuário vem de qualquer vínculo (sessão, login, 2FA, reset, acesso
    // proibido) — o mesmo critério que agrupa os cards.
    const usuarioId = alvo.sessao?.usuario_id
      ?? alvo.login_attempt?.usuario_id
      ?? alvo.two_factor_attempt?.usuario_id
      ?? alvo.password_reset_attempt?.usuario_id
      ?? alvo.forbidden_activity_log?.usuario_id
      ?? null;
    await this.encerrarEpisodioRevisado(`critical_unreviewed|${this.chaveDeIgualdade(alvo.reason, usuarioId, alvo.device_detail_id)}`);

    // As IGUAIS ainda não revisadas (mesma razão + mesmo usuário; sem usuário,
    // mesmo aparelho) recebem a mesma revisão, com nota apontando a origem.
    if (!alvo.reason) return { revisadas: 1 };
    const irmas = await prisma.suspiciousActivityLog.updateMany({
      where: {
        id: { not: alvo.id },
        reviewed_by: null,
        reason: alvo.reason,
        ...(usuarioId
          ? { OR: [
              { sessao:                 { usuario_id: usuarioId } },
              { login_attempt:          { usuario_id: usuarioId } },
              { two_factor_attempt:     { usuario_id: usuarioId } },
              { password_reset_attempt: { usuario_id: usuarioId } },
              { forbidden_activity_log: { usuario_id: usuarioId } },
            ] }
          : { sessao_id: null, device_detail_id: alvo.device_detail_id }),
      },
      data: { reviewed_by: reviewedBy, reviewed_at: agora, review_note: `Revisada em lote junto com ${alvo.id}` },
    });
    return { revisadas: 1 + irmas.count };
  }

  /**
   * Extend IP block expiration
   */
  static async extendIPBlock(blockId: string, hoursToAdd: number): Promise<void> {
    // `expires_at = expires_at + interval` is column arithmetic Prisma can't
    // express, so read the current value then write the shifted one. This is a
    // rare admin action, so the read-modify-write window is not a concern.
    const block = await prisma.ipBlock.findFirst({
      where:  { id: blockId, unblocked_at: null },
      select: { expires_at: true },
    });
    if (!block?.expires_at) return;
    await prisma.ipBlock.update({
      where: { id: blockId },
      data:  {
        expires_at: new Date(block.expires_at.getTime() + hoursToAdd * 3_600_000),
        updated_at: new Date(),
      },
    });
  }

  /**
   * Get alert statistics for the dashboard
   */
  static async getAlertStatistics(): Promise<{
    unreviewedCount: number;
    failedActionsCount: number;
    expiringBlocksCount: number;
    repeatedThreatsCount: number;
  }> {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3_600_000);
    const in48h = new Date(now.getTime() + 48 * 3_600_000);
    const [unreviewed, failedActions, expiringBlocks, repeatedThreats] = await Promise.all([
      prisma.suspiciousActivityLog.count({
        where: { reviewed_by: null, risk_score: { gte: 7 } },
      }),
      prisma.autoActionLog.count({
        where: {
          AND: [
            { OR: [{ action_status: { not: 'executed' } }, { error_message: { not: null } }] },
            { executed_at: { gt: sevenDaysAgo } },
          ],
        },
      }),
      prisma.ipBlock.count({
        where: { unblocked_at: null, expires_at: { gt: now, lte: in48h } },
      }),
      // Grouping by columns from JOINed tables (sessao.ip_address +
      // device_detail.fingerprint_hash) isn't expressible via prisma.groupBy,
      // so this count of distinct repeat-offender pairs stays raw SQL.
      prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count
        FROM (
          SELECT s.ip_address, dd.fingerprint_hash
          FROM suspicious_activity_log sal
          JOIN device_detail dd ON sal.device_detail_id = dd.id
          LEFT JOIN sessao s ON sal.sessao_id = s.id
          WHERE sal.created_at > NOW() - INTERVAL '24 hours'
            AND sal.risk_score >= 6
          GROUP BY s.ip_address, dd.fingerprint_hash
          HAVING COUNT(*) >= 3
        ) subq
      `,
    ]);

    return {
      unreviewedCount: unreviewed,
      failedActionsCount: failedActions,
      expiringBlocksCount: expiringBlocks,
      repeatedThreatsCount: Number(repeatedThreats[0]?.count || 0),
    };
  }
}
