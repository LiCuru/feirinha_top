/**
 * Threat Detection Service
 * 
 * Coordinates multiple threat detection strategies and aggregates results.
 * This is the main entry point for threat detection across the application.
 */

import { ThreatDetectionContext, ThreatDetectionResult, ThreatEvent } from './types';
import { DeviceSecurityService } from '../deviceSecurityService';
import { SuspiciousActivityAutoActionService } from '../suspiciousActivityAutoActionService';
import { AutoActionStrategy } from './AutoActionStrategy';

export class ThreatDetectionService {
  /**
   * Run all applicable threat detectors and aggregate results
   */
  static async detectThreats(context: ThreatDetectionContext): Promise<ThreatDetectionResult> {
    const threats: ThreatEvent[] = [];
    let maxRiskScore = 0;
    let mostSevereReason = '';
    let recommendedAction = 'none';

    // Import detectors dynamically to avoid circular dependencies
    const [
      { NetworkThreatDetector },
      { BehaviorThreatDetector },
      { GeographicThreatDetector },
      { AttackPatternDetector },
      { SessionThreatDetector },
    ] = await Promise.all([
      import('./detectors/NetworkThreatDetector'),
      import('./detectors/BehaviorThreatDetector'),
      import('./detectors/GeographicThreatDetector'),
      import('./detectors/AttackPatternDetector'),
      import('./detectors/SessionThreatDetector'),
    ]);

    // Run all detectors in parallel
    const results = await Promise.allSettled([
      NetworkThreatDetector.detect(context),
      BehaviorThreatDetector.detect(context),
      GeographicThreatDetector.detect(context),
      AttackPatternDetector.detect(context),
      SessionThreatDetector.detect(context),
    ]);

    // Collect all detected threats
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value.threatDetected) {
        const threat = result.value as ThreatDetectionResult;
        if (threat.riskScore > maxRiskScore) {
          maxRiskScore = threat.riskScore;
          mostSevereReason = threat.reason || '';
          recommendedAction = threat.recommendedAction || 'none';
        }
        
        threats.push({
          type: threat.reason as any,
          riskScore: threat.riskScore,
          reason: threat.reason || '',
          autoActionTaken: threat.recommendedAction || 'none',
          details: threat.details,
        });
      }
    }

    return {
      threatDetected: threats.length > 0,
      reason: mostSevereReason,
      riskScore: maxRiskScore,
      recommendedAction,
      details: { threats, count: threats.length },
    };
  }

  /**
   * Record a threat and execute auto-action if configured
   */
  static async recordAndRespondToThreat(
    threat: ThreatDetectionResult,
    context: ThreatDetectionContext
  ): Promise<void> {
    if (!threat.threatDetected || !context.deviceDetailId) {
      return;
    }

    // Determine the appropriate action based on threat type and risk score
    const actionContext = {
      hasSession: !!context.sessionId,
      hasUser: !!context.usuarioId,
      hasIP: !!context.ipAddress,
      hasDevice: !!context.deviceDetailId,
    };

    // Use AutoActionStrategy to decide the action
    let action = AutoActionStrategy.decideAction(
      threat.reason || 'unknown',
      threat.riskScore,
      actionContext
    );

    // Validate that we have the required context for this action
    const validation = AutoActionStrategy.validateActionContext(action, actionContext);
    if (!validation.valid) {
      console.warn(
        `[ThreatDetection] Cannot execute ${action}, missing: ${validation.missingContext?.join(', ')}`
      );
      // Get a fallback action that we can execute
      action = AutoActionStrategy.getFallbackAction(action, actionContext);
      console.log(`[ThreatDetection] Using fallback action: ${action}`);
    }

    // Record suspicious activity and execute the action
    const activity = await DeviceSecurityService.recordSuspiciousActivity(
      {
        deviceDetailId: context.deviceDetailId,
        sessaoId: context.sessionId,
        loginAttemptId: context.loginAttemptId,
        twoFactorAttemptId: context.twoFactorAttemptId,
        passwordResetAttemptId: context.passwordResetAttemptId,
        riskScore: threat.riskScore,
        reason: threat.reason,
        autoActionTaken: action,
        details: threat.details ?? null,
      },
      {
        executeAction: true,
        ipAddress: context.ipAddress || undefined,
        usuarioId: context.usuarioId || undefined,
      }
    );

    console.log(
      `[ThreatDetection] Recorded threat: ${threat.reason} (risk: ${threat.riskScore}, action: ${action}, priority: ${AutoActionStrategy.getActionPriority(action)})`
    );
  }

  /**
   * Check if user/device combination should be blocked
   */
  static async shouldBlockAccess(context: ThreatDetectionContext): Promise<{
    blocked: boolean;
    reason?: string;
  }> {
    const { deviceDetailId, ipAddress, usuarioId } = context;

    // Check IP block
    if (ipAddress) {
      const ipBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(ipAddress);
      if (ipBlocked) {
        return { blocked: true, reason: 'IP temporariamente bloqueado' };
      }
    }

    // Check device rate limit
    if (deviceDetailId) {
      const rateLimited = await SuspiciousActivityAutoActionService.isDeviceRateLimited(
        deviceDetailId
      );
      if (rateLimited) {
        return { blocked: true, reason: 'Dispositivo temporariamente bloqueado' };
      }

      // Check if device is forbidden
      if (usuarioId) {
        const isForbidden = await DeviceSecurityService.isDeviceForbidden(
          usuarioId,
          deviceDetailId
        );
        if (isForbidden) {
          return { blocked: true, reason: 'Dispositivo proibido para este usuário' };
        }
      }

      // Check if device is globally forbidden
      const isGloballyForbidden = await DeviceSecurityService.isDeviceGloballyForbidden(
        deviceDetailId
      );
      if (isGloballyForbidden) {
        return { blocked: true, reason: 'Dispositivo globalmente proibido' };
      }
    }

    return { blocked: false };
  }
}
