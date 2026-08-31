"use strict";
/**
 * Threat Detection Service
 *
 * Coordinates multiple threat detection strategies and aggregates results.
 * This is the main entry point for threat detection across the application.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ThreatDetectionService = void 0;
const deviceSecurityService_1 = require("../deviceSecurityService");
const suspiciousActivityAutoActionService_1 = require("../suspiciousActivityAutoActionService");
const AutoActionStrategy_1 = require("./AutoActionStrategy");
class ThreatDetectionService {
    /**
     * Run all applicable threat detectors and aggregate results
     */
    static async detectThreats(context) {
        const threats = [];
        let maxRiskScore = 0;
        let mostSevereReason = '';
        let recommendedAction = 'none';
        // Import detectors dynamically to avoid circular dependencies
        const [{ NetworkThreatDetector }, { BehaviorThreatDetector }, { GeographicThreatDetector }, { AttackPatternDetector }, { SessionThreatDetector },] = await Promise.all([
            Promise.resolve().then(() => __importStar(require('./detectors/NetworkThreatDetector'))),
            Promise.resolve().then(() => __importStar(require('./detectors/BehaviorThreatDetector'))),
            Promise.resolve().then(() => __importStar(require('./detectors/GeographicThreatDetector'))),
            Promise.resolve().then(() => __importStar(require('./detectors/AttackPatternDetector'))),
            Promise.resolve().then(() => __importStar(require('./detectors/SessionThreatDetector'))),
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
                const threat = result.value;
                if (threat.riskScore > maxRiskScore) {
                    maxRiskScore = threat.riskScore;
                    mostSevereReason = threat.reason || '';
                    recommendedAction = threat.recommendedAction || 'none';
                }
                threats.push({
                    type: threat.reason,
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
    static async recordAndRespondToThreat(threat, context) {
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
        let action = AutoActionStrategy_1.AutoActionStrategy.decideAction(threat.reason || 'unknown', threat.riskScore, actionContext);
        // Validate that we have the required context for this action
        const validation = AutoActionStrategy_1.AutoActionStrategy.validateActionContext(action, actionContext);
        if (!validation.valid) {
            console.warn(`[ThreatDetection] Cannot execute ${action}, missing: ${validation.missingContext?.join(', ')}`);
            // Get a fallback action that we can execute
            action = AutoActionStrategy_1.AutoActionStrategy.getFallbackAction(action, actionContext);
            console.log(`[ThreatDetection] Using fallback action: ${action}`);
        }
        // Record suspicious activity and execute the action
        const activity = await deviceSecurityService_1.DeviceSecurityService.recordSuspiciousActivity({
            deviceDetailId: context.deviceDetailId,
            sessaoId: context.sessionId,
            loginAttemptId: context.loginAttemptId,
            twoFactorAttemptId: context.twoFactorAttemptId,
            passwordResetAttemptId: context.passwordResetAttemptId,
            riskScore: threat.riskScore,
            reason: threat.reason,
            autoActionTaken: action,
            details: threat.details ?? null,
        }, {
            executeAction: true,
            ipAddress: context.ipAddress || undefined,
            usuarioId: context.usuarioId || undefined,
        });
        console.log(`[ThreatDetection] Recorded threat: ${threat.reason} (risk: ${threat.riskScore}, action: ${action}, priority: ${AutoActionStrategy_1.AutoActionStrategy.getActionPriority(action)})`);
    }
    /**
     * Check if user/device combination should be blocked
     */
    static async shouldBlockAccess(context) {
        const { deviceDetailId, ipAddress, usuarioId } = context;
        // Check IP block
        if (ipAddress) {
            const ipBlocked = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.isIPBlocked(ipAddress);
            if (ipBlocked) {
                return { blocked: true, reason: 'IP temporariamente bloqueado' };
            }
        }
        // Check device rate limit
        if (deviceDetailId) {
            const rateLimited = await suspiciousActivityAutoActionService_1.SuspiciousActivityAutoActionService.isDeviceRateLimited(deviceDetailId);
            if (rateLimited) {
                return { blocked: true, reason: 'Dispositivo temporariamente bloqueado' };
            }
            // Check if device is forbidden
            if (usuarioId) {
                const isForbidden = await deviceSecurityService_1.DeviceSecurityService.isDeviceForbidden(usuarioId, deviceDetailId);
                if (isForbidden) {
                    return { blocked: true, reason: 'Dispositivo proibido para este usuário' };
                }
            }
            // Check if device is globally forbidden
            const isGloballyForbidden = await deviceSecurityService_1.DeviceSecurityService.isDeviceGloballyForbidden(deviceDetailId);
            if (isGloballyForbidden) {
                return { blocked: true, reason: 'Dispositivo globalmente proibido' };
            }
        }
        return { blocked: false };
    }
}
exports.ThreatDetectionService = ThreatDetectionService;
//# sourceMappingURL=ThreatDetectionService.js.map