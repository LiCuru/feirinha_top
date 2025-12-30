"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModerationService = void 0;
// src/services/moderationService.ts
const sightengine_1 = __importDefault(require("sightengine"));
/**
 * Service for moderating image content using SightEngine API
 */
class ModerationService {
    /**
     * Initialize the SightEngine client
     */
    static initialize() {
        const apiUser = process.env.SIGHTENGINE_API_USER;
        const apiSecret = process.env.SIGHTENGINE_API_SECRET;
        if (!apiUser || !apiSecret) {
            console.warn('[ModerationService] SightEngine credentials not configured. Moderation disabled.');
            this.enabled = false;
            return;
        }
        if (!this.client) {
            this.client = (0, sightengine_1.default)(apiUser, apiSecret);
            this.enabled = true;
            console.log('[ModerationService] SightEngine client initialized successfully');
        }
    }
    /**
     * Check if moderation service is configured and enabled
     */
    static isEnabled() {
        if (!this.client) {
            this.initialize();
        }
        return this.enabled;
    }
    /**
     * Moderate an image buffer using SightEngine
     * @param imageBuffer - The image file buffer
     * @param mimetype - The MIME type of the image
     * @returns ModerationResult with approval status and details
     */
    static async moderateImage(imageBuffer, mimetype) {
        if (!this.isEnabled()) {
            console.warn('[ModerationService] Moderation disabled, auto-approving image');
            return {
                approved: true,
                reason: 'Moderation service not configured',
            };
        }
        try {
            console.log('[ModerationService] Starting image moderation...');
            // Use set_bytes for buffer data (works better than data URI)
            const result = await this.client.check(['nudity', 'wad', 'offensive', 'gore'])
                .set_bytes(imageBuffer, mimetype);
            console.log('[ModerationService] Raw result:', JSON.stringify(result, null, 2));
            // Parse results
            const nudityScore = result.nudity?.raw || 0;
            const violenceScore = result.weapon || 0;
            const alcoholScore = result.alcohol || 0;
            const drugsScore = result.drugs || 0;
            const goreScore = result.gore?.prob || 0;
            const offensiveScore = result.offensive?.prob || 0;
            // Define thresholds (adjustable based on your needs)
            const NUDITY_THRESHOLD = 0.5;
            const VIOLENCE_THRESHOLD = 0.7;
            const GORE_THRESHOLD = 0.6;
            const OFFENSIVE_THRESHOLD = 0.7;
            const DRUGS_THRESHOLD = 0.7;
            const ALCOHOL_THRESHOLD = 0.8;
            // Determine if image should be rejected
            let approved = true;
            let reason;
            let maxConfidence = 0;
            if (nudityScore > NUDITY_THRESHOLD) {
                approved = false;
                reason = 'NSFW content detected';
                maxConfidence = nudityScore;
            }
            else if (goreScore > GORE_THRESHOLD) {
                approved = false;
                reason = 'Gore/graphic content detected';
                maxConfidence = goreScore;
            }
            else if (violenceScore > VIOLENCE_THRESHOLD) {
                approved = false;
                reason = 'Violence/weapons detected';
                maxConfidence = violenceScore;
            }
            else if (offensiveScore > OFFENSIVE_THRESHOLD) {
                approved = false;
                reason = 'Offensive content detected';
                maxConfidence = offensiveScore;
            }
            else if (drugsScore > DRUGS_THRESHOLD) {
                approved = false;
                reason = 'Drug-related content detected';
                maxConfidence = drugsScore;
            }
            else if (alcoholScore > ALCOHOL_THRESHOLD) {
                approved = false;
                reason = 'Inappropriate alcohol content';
                maxConfidence = alcoholScore;
            }
            const moderationResult = {
                approved,
                reason,
                confidence: maxConfidence > 0 ? Number(maxConfidence.toFixed(2)) : undefined,
                details: {
                    nudity: Number(nudityScore.toFixed(2)),
                    violence: Number(violenceScore.toFixed(2)),
                    weapons: Number(violenceScore.toFixed(2)),
                    alcohol: Number(alcoholScore.toFixed(2)),
                    drugs: Number(drugsScore.toFixed(2)),
                    gore: Number(goreScore.toFixed(2)),
                    offensive: Number(offensiveScore.toFixed(2)),
                },
            };
            console.log(`[ModerationService] Result: ${approved ? 'APPROVED' : 'REJECTED'} ${reason || ''} (confidence: ${maxConfidence.toFixed(2)})`);
            return moderationResult;
        }
        catch (error) {
            console.error('[ModerationService] Error during moderation:', error);
            // On error, log but don't block upload (fail open for better UX)
            // You can change this to fail closed (reject) for stricter moderation
            return {
                approved: true, // Fail open - allow image on API error
                reason: 'Moderation service error - auto-approved',
                confidence: 0,
            };
        }
    }
    /**
     * Get service configuration status
     */
    static getConfig() {
        return {
            enabled: this.isEnabled(),
            service: 'SightEngine',
            apiUser: process.env.SIGHTENGINE_API_USER ? '***configured***' : 'not configured',
        };
    }
}
exports.ModerationService = ModerationService;
ModerationService.client = null;
ModerationService.enabled = false;
//# sourceMappingURL=moderationService.js.map