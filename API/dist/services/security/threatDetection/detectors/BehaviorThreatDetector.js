"use strict";
/**
 * Behavior Threat Detector
 *
 * Detects threats based on user behavior patterns:
 * - Bot/automation detection
 * - Unusual access times
 * - Suspicious user agents
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BehaviorThreatDetector = void 0;
// Known bot/automation user agent patterns
const BOT_PATTERNS = [
    /headless/i,
    /phantomjs/i,
    /selenium/i,
    /puppeteer/i,
    /playwright/i,
    /curl/i,
    /wget/i,
    /python-requests/i,
    /scrapy/i,
    /bot/i,
];
// Suspicious user agent patterns
const SUSPICIOUS_UA_PATTERNS = [
    /^Mozilla\/5\.0$/,
    /^$/,
    /unknown/i,
];
class BehaviorThreatDetector {
    /**
     * Detect behavior-based threats
     */
    static async detect(context) {
        // Check for bot/automation (including empty strings)
        if (context.userAgent !== undefined && context.userAgent !== null) {
            const botDetection = this.detectBot(context.userAgent);
            if (botDetection.detected) {
                return {
                    threatDetected: true,
                    reason: 'bot_detected',
                    riskScore: 6,
                    recommendedAction: 'captcha_required',
                    details: botDetection,
                };
            }
            const suspiciousUA = this.detectSuspiciousUserAgent(context.userAgent);
            if (suspiciousUA.detected) {
                return {
                    threatDetected: true,
                    reason: 'bot_detected',
                    riskScore: 5,
                    recommendedAction: 'captcha_required',
                    details: suspiciousUA,
                };
            }
        }
        // Check for unusual access time
        if (context.userProfile) {
            const timeAnomaly = this.detectUnusualAccessTime(context.userProfile);
            if (timeAnomaly.detected) {
                return {
                    threatDetected: true,
                    reason: 'unusual_access_time',
                    riskScore: 4,
                    recommendedAction: 'additional_verification_required',
                    details: timeAnomaly,
                };
            }
        }
        return { threatDetected: false, riskScore: 0 };
    }
    /**
     * Detect bot/automation tools
     */
    static detectBot(userAgent) {
        for (const pattern of BOT_PATTERNS) {
            if (pattern.test(userAgent)) {
                return { detected: true, pattern: pattern.toString() };
            }
        }
        return { detected: false };
    }
    /**
     * Detect suspicious user agents
     */
    static detectSuspiciousUserAgent(userAgent) {
        for (const pattern of SUSPICIOUS_UA_PATTERNS) {
            if (pattern.test(userAgent)) {
                return { detected: true, reason: 'suspicious_user_agent' };
            }
        }
        return { detected: false };
    }
    /**
     * Detect unusual access time based on user's typical patterns
     */
    static detectUnusualAccessTime(userProfile) {
        const now = new Date();
        const currentHour = now.getHours();
        // If user typically accesses during specific hours
        if (userProfile.typical_access_hours && userProfile.typical_access_hours.length > 0) {
            const isTypicalHour = userProfile.typical_access_hours.includes(currentHour);
            // Flag if accessing outside typical hours (especially 2-5 AM)
            if (!isTypicalHour && currentHour >= 2 && currentHour <= 5) {
                return {
                    detected: true,
                    currentHour,
                    typicalHours: userProfile.typical_access_hours,
                };
            }
        }
        else {
            // For users without established patterns, flag 2-5 AM as potentially suspicious
            if (currentHour >= 2 && currentHour <= 5) {
                return {
                    detected: true,
                    currentHour,
                };
            }
        }
        return { detected: false };
    }
}
exports.BehaviorThreatDetector = BehaviorThreatDetector;
//# sourceMappingURL=BehaviorThreatDetector.js.map