/**
 * Auto Action Strategy
 * 
 * Determines the appropriate security action based on threat type and risk score.
 * This centralizes the decision logic for automated responses to security threats.
 */

import { AutoActionType } from '../suspiciousActivityAutoActionService';
import { ThreatType } from './types';

export interface ActionDecision {
  action: AutoActionType;
  priority: number; // 1-10, higher = more severe
  requiresSession: boolean; // Whether action requires a session ID
  requiresUser: boolean; // Whether action requires a user ID
}

/**
 * Determines the appropriate auto-action based on threat and risk
 */
export class AutoActionStrategy {
  /**
   * Main decision function - maps threat + risk score to action
   */
  static decideAction(
    threatType: string,
    riskScore: number,
    context: {
      hasSession?: boolean;
      hasUser?: boolean;
      hasIP?: boolean;
    } = {}
  ): AutoActionType {
    // Critical threats (9-10): Immediate blocking
    if (riskScore >= 9) {
      return this.getCriticalAction(threatType, context);
    }

    // High risk (7-8): Strong mitigation
    if (riskScore >= 7) {
      return this.getHighRiskAction(threatType, context);
    }

    // Medium risk (5-6): Moderate mitigation
    if (riskScore >= 5) {
      return this.getMediumRiskAction(threatType, context);
    }

    // Low risk (3-4): Light mitigation
    if (riskScore >= 3) {
      return this.getLowRiskAction(threatType);
    }

    // Minimal risk (1-2): Just flag it
    return 'none';
  }

  /**
   * Critical threat actions (risk 9-10)
   */
  private static getCriticalAction(
    threatType: string,
    context: { hasSession?: boolean; hasUser?: boolean; hasIP?: boolean }
  ): AutoActionType {
    switch (threatType) {
      case 'brute_force_critical':
      case '2fa_backup_code_brute_force':
      case '2fa_recovery_abuse':
        return 'account_locked';

      case 'account_takeover_indicator':
        return context.hasSession ? 'session_revoked' : 'account_locked';

      case 'credential_stuffing':
        return 'device_blacklisted';

      case 'malicious_ip':
        return 'device_blacklisted';

      case 'concurrent_session_anomaly':
        return context.hasSession ? 'session_revoked' : 'account_locked';

      default:
        // Default for critical: block the device
        return 'device_blacklisted';
    }
  }

  /**
   * High risk threat actions (risk 7-8)
   */
  private static getHighRiskAction(
    threatType: string,
    context: { hasSession?: boolean; hasUser?: boolean; hasIP?: boolean }
  ): AutoActionType {
    switch (threatType) {
      case 'brute_force_attack':
      case 'password_spray_attack':
        return 'temporary_ip_block';

      case 'impossible_travel':
        return context.hasSession ? 'session_revoked' : 'additional_verification_required';

      case 'tor_network_access':
      case 'vpn_proxy_access':
        return 'additional_verification_required';

      // Sessões simultâneas em risco 7: alerta para o operador julgar, sem
      // punir o aparelho (antes caía no default rate_limited por 15 min).
      case 'concurrent_session_anomaly':
        return 'additional_verification_required';

      case '2fa_bypass_attempt':
        return 'rate_limited';

      case 'bot_detected':
        return 'captcha_required';

      default:
        return 'rate_limited';
    }
  }

  /**
   * Medium risk threat actions (risk 5-6)
   */
  private static getMediumRiskAction(
    threatType: string,
    context: { hasSession?: boolean; hasUser?: boolean }
  ): AutoActionType {
    switch (threatType) {
      // Senha errada numa conta só: o bloqueio da conta já cobre; o aparelho
      // não espera (2026-11-28). Fica o registro, sem punir a origem.
      case 'brute_force_pattern_detected':
        return 'additional_verification_required';

      case 'geolocation_anomaly':
      case 'unusual_access_time':
        return 'additional_verification_required';

      case 'bot_detected':
        return 'captcha_required';

      default:
        return 'additional_verification_required';
    }
  }

  /**
   * Low risk threat actions (risk 3-4)
   */
  private static getLowRiskAction(threatType: string): AutoActionType {
    switch (threatType) {
      case 'account_enumeration':
        return 'captcha_required';

      case 'unusual_access_time':
        return 'additional_verification_required';

      default:
        return 'captcha_required';
    }
  }

  /**
   * Get action priority (for logging/monitoring)
   */
  static getActionPriority(action: AutoActionType): number {
    const priorities: Record<AutoActionType, number> = {
      account_locked: 10,
      device_blacklisted: 9,
      session_revoked: 8,
      temporary_ip_block: 7,
      account_enumeration_blocked: 6,
      rate_limited: 5,
      additional_verification_required: 4,
      captcha_required: 3,
      request_blocked: 2,
      none: 0,
    };

    return priorities[action] || 0;
  }

  /**
   * Check if action requires specific context
   */
  static validateActionContext(
    action: AutoActionType,
    context: {
      hasSession?: boolean;
      hasUser?: boolean;
      hasIP?: boolean;
      hasDevice?: boolean;
    }
  ): { valid: boolean; missingContext?: string[] } {
    const missing: string[] = [];

    switch (action) {
      case 'session_revoked':
        if (!context.hasSession) missing.push('session');
        break;

      case 'account_locked':
        if (!context.hasUser) missing.push('user');
        break;

      case 'temporary_ip_block':
        if (!context.hasIP) missing.push('ipAddress');
        break;

      case 'device_blacklisted':
        if (!context.hasDevice) missing.push('device');
        break;

      case 'rate_limited':
        if (!context.hasDevice && !context.hasIP) {
          missing.push('device or ipAddress');
        }
        break;
    }

    return {
      valid: missing.length === 0,
      missingContext: missing.length > 0 ? missing : undefined,
    };
  }

  /**
   * Get a fallback action if the primary action can't be executed
   */
  static getFallbackAction(
    primaryAction: AutoActionType,
    context: {
      hasSession?: boolean;
      hasUser?: boolean;
      hasIP?: boolean;
      hasDevice?: boolean;
    }
  ): AutoActionType {
    // If we can't execute the primary action, fall back to something we can do
    switch (primaryAction) {
      case 'session_revoked':
        if (context.hasUser) return 'additional_verification_required';
        return 'request_blocked';

      case 'account_locked':
        if (context.hasSession) return 'session_revoked';
        return 'request_blocked';

      case 'device_blacklisted':
        if (context.hasSession) return 'session_revoked';
        if (context.hasIP) return 'temporary_ip_block';
        return 'request_blocked';

      case 'temporary_ip_block':
        if (context.hasDevice) return 'rate_limited';
        return 'request_blocked';

      default:
        return 'request_blocked';
    }
  }
}
