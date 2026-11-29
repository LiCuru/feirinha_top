/**
 * Attack Pattern Detector
 * 
 * Detects common attack patterns:
 * - Credential stuffing
 * - Password spray attacks
 * - Brute force attacks
 * - Account enumeration
 */

import { ThreatDetectionContext, ThreatDetectionResult } from '../types';
import { prisma } from '../../../../prismaClient';
import { DeviceSecurityService } from '../../deviceSecurityService';
import { faixaEstreita } from '../../../../utils/faixaDeRede';

export class AttackPatternDetector {
  /**
   * Detect attack patterns
   */
  static async detect(context: ThreatDetectionContext): Promise<ThreatDetectionResult> {
    if (!context.deviceDetailId && !context.ipAddress) {
      return { threatDetected: false, riskScore: 0 };
    }

    // Check for brute force pattern
    if (context.usuarioId) {
      const bruteForce = await this.detectBruteForce(context);
      if (bruteForce.detected) {
        return {
          threatDetected: true,
          reason: bruteForce.severity || 'brute_force_pattern_detected',
          riskScore: bruteForce.riskScore || 7,
          recommendedAction: bruteForce.action || 'rate_limited',
          details: bruteForce,
        };
      }
    }

    // Check for credential stuffing
    const credentialStuffing = await this.detectCredentialStuffing(context);
    if (credentialStuffing.detected) {
      return {
        threatDetected: true,
        reason: 'credential_stuffing',
        riskScore: 9,
        recommendedAction: 'account_enumeration_blocked',
        details: credentialStuffing,
      };
    }

    // Check for password spray
    const passwordSpray = await this.detectPasswordSpray(context);
    if (passwordSpray.detected) {
      return {
        threatDetected: true,
        reason: 'password_spray_attack',
        riskScore: 8,
        recommendedAction: 'temporary_ip_block',
        details: passwordSpray,
      };
    }

    // Check for account enumeration
    const accountEnum = await this.detectAccountEnumeration(context);
    if (accountEnum.detected) {
      return {
        threatDetected: true,
        reason: 'account_enumeration',
        riskScore: 4,
        recommendedAction: 'captcha_required',
        details: accountEnum,
      };
    }

    return { threatDetected: false, riskScore: 0 };
  }

  /**
   * Por onde contar as falhas "deste aparelho" (2026-11-28).
   *
   * O identificador descreve o tipo de aparelho, não o exemplar. Usado por
   * uma conta só (ou nenhuma), ele aponta para um aparelho de fato, e a
   * contagem é só por ele: `{}`. Usado por várias contas, somar as falhas de
   * todas pareceria um ataque — aí só contam as que vieram da MESMA faixa de
   * rede de quem está pedindo agora: `{ ip_faixa }`. Compartilhado e sem IP
   * conhecido, não há como contar com segurança: `null` (não detecta).
   * Tentativas anteriores a esta data não têm faixa gravada e ficam de fora
   * da contagem por rede.
   */
  private static async filtroDeRede(context: ThreatDetectionContext): Promise<{ ip_faixa?: string } | null> {
    if (!(await DeviceSecurityService.identificadorCompartilhado(context.deviceDetailId))) return {};
    if (!context.ipAddress) return null;
    return { ip_faixa: faixaEstreita(context.ipAddress) };
  }

  /**
   * Detect brute force attack (repeated failed attempts on same account)
   */
  private static async detectBruteForce(context: ThreatDetectionContext): Promise<{
    detected: boolean;
    severity?: string;
    riskScore?: number;
    action?: string;
    failedAttempts?: number;
  }> {
    if (!context.usuarioId) {
      return { detected: false };
    }
    // Só se julga quando o pedido É uma tentativa de login (2026-11-28, D109).
    // Antes, qualquer requisição de quem estava LOGADA na conta somava as
    // senhas erradas que outra pessoa tinha digitado: a dona, navegando,
    // tinha o próprio IP bloqueado por causa do ataque à conta dela.
    if (!context.loginAttemptId) {
      return { detected: false };
    }

    // Count failed attempts in last 15 minutes. As recusadas porque a conta já
    // estava bloqueada não contam: quem insiste contra uma porta fechada não
    // está testando senhas, e somá-las fazia o bloqueio escalar sozinho.
    const recentFailed = await prisma.loginAttempt.count({
      where: {
        usuario_id: context.usuarioId,
        success: false,
        OR: [{ failure_reason: null }, { failure_reason: { not: 'account_locked' } }],
        attempt_time: {
          gte: new Date(Date.now() - 15 * 60 * 1000),
        },
      },
    });

    // Escalating severity
    if (recentFailed >= 15) {
      return {
        detected: true,
        severity: 'brute_force_critical',
        riskScore: 10,
        action: 'device_blacklisted',
        failedAttempts: recentFailed,
      };
    } else if (recentFailed >= 10) {
      return {
        detected: true,
        severity: 'brute_force_attack',
        riskScore: 8,
        action: 'temporary_ip_block',
        failedAttempts: recentFailed,
      };
    } else if (recentFailed >= 5) {
      return {
        detected: true,
        severity: 'brute_force_pattern_detected',
        riskScore: 6,
        // Senha errada numa conta só: quem segura é o bloqueio da própria
        // conta (LoginAttemptService, 5 falhas em 15 min). A espera do
        // APARELHO não acrescentava proteção e segurava quem só tinha um
        // aparelho igual; desde 2026-11-28 isto só fica registrado.
        action: 'additional_verification_required',
        failedAttempts: recentFailed,
      };
    }

    return { detected: false };
  }

  /**
   * Detect credential stuffing (many failed attempts with unknown emails from same source)
   */
  private static async detectCredentialStuffing(context: ThreatDetectionContext): Promise<{
    detected: boolean;
    attempts?: number;
    uniqueEmails?: number;
  }> {
    if (!context.deviceDetailId) {
      return { detected: false };
    }
    const daRede = await this.filtroDeRede(context);
    if (daRede === null) {
      return { detected: false };
    }

    // Count failed attempts with "user_not_found" from this device in last hour
    const whereClause: any = {
      success: false,
      failure_reason: 'user_not_found',
      attempt_time: {
        gte: new Date(Date.now() - 60 * 60 * 1000),
      },
      device_detail_id: context.deviceDetailId,
      ...daRede,
    };

    const attempts = await prisma.loginAttempt.findMany({
      where: whereClause,
      select: { email: true },
    });

    const uniqueEmails = new Set(attempts.map((a) => a.email)).size;

    // Credential stuffing: many attempts with different unknown emails
    if (attempts.length >= 10 && uniqueEmails >= 5) {
      return {
        detected: true,
        attempts: attempts.length,
        uniqueEmails,
      };
    }

    return { detected: false };
  }

  /**
   * Detect password spray (attempting same password across multiple accounts)
   */
  private static async detectPasswordSpray(context: ThreatDetectionContext): Promise<{
    detected: boolean;
    targetAccounts?: number;
    attempts?: number;
  }> {
    if (!context.deviceDetailId) {
      return { detected: false };
    }
    const daRede = await this.filtroDeRede(context);
    if (daRede === null) {
      return { detected: false };
    }

    // Count failed attempts from this device across different users in last hour
    const whereClause: any = {
      success: false,
      usuario_id: { not: null },
      attempt_time: {
        gte: new Date(Date.now() - 60 * 60 * 1000),
      },
      device_detail_id: context.deviceDetailId,
      ...daRede,
    };

    const attempts = await prisma.loginAttempt.findMany({
      where: whereClause,
      select: { usuario_id: true },
    });

    const uniqueUsers = new Set(attempts.map((a) => a.usuario_id).filter(Boolean)).size;

    // Password spray: targeting multiple accounts with low frequency per account
    if (uniqueUsers >= 5 && attempts.length >= 10) {
      return {
        detected: true,
        targetAccounts: uniqueUsers,
        attempts: attempts.length,
      };
    }

    return { detected: false };
  }

  /**
   * Detect account enumeration (probing for valid accounts)
   */
  private static async detectAccountEnumeration(context: ThreatDetectionContext): Promise<{
    detected: boolean;
    probeAttempts?: number;
  }> {
    if (!context.deviceDetailId) {
      return { detected: false };
    }
    const daRede = await this.filtroDeRede(context);
    if (daRede === null) {
      return { detected: false };
    }

    // Count "user_not_found" attempts from this device in last 30 minutes
    const whereClause: any = {
      success: false,
      failure_reason: 'user_not_found',
      attempt_time: {
        gte: new Date(Date.now() - 30 * 60 * 1000),
      },
      device_detail_id: context.deviceDetailId,
      ...daRede,
    };

    const probeAttempts = await prisma.loginAttempt.count({ where: whereClause });

    // Account enumeration: multiple "user_not_found" responses
    if (probeAttempts >= 5) {
      return {
        detected: true,
        probeAttempts,
      };
    }

    return { detected: false };
  }
}
