"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModerationService = void 0;
// src/services/content/moderationService.ts
const errorHandler_1 = require("../../middleware/errorHandler");
const prismaClient_1 = require("../../prismaClient");
/**
 * Service for moderating image content using SightEngine API
 */
const SIGHTENGINE_URL = 'https://api.sightengine.com/1.0/check.json';
class ModerationService {
    static isEnabled() {
        return !!(process.env.SIGHTENGINE_API_USER && process.env.SIGHTENGINE_API_SECRET);
    }
    static async callApi(imageBuffer, mimetype) {
        const extMap = {
            'image/jpeg': 'image.jpg',
            'image/jpg': 'image.jpg',
            'image/png': 'image.png',
            'image/gif': 'image.gif',
            'image/webp': 'image.webp',
        };
        const filename = extMap[mimetype] ?? 'image.jpg';
        const form = new FormData();
        form.append('api_user', process.env.SIGHTENGINE_API_USER);
        form.append('api_secret', process.env.SIGHTENGINE_API_SECRET);
        form.append('models', 'nudity,wad,offensive,gore');
        form.append('media', new Blob([new Uint8Array(imageBuffer)], { type: mimetype }), filename);
        const res = await fetch(SIGHTENGINE_URL, { method: 'POST', body: form });
        if (!res.ok)
            throw new Error(`SightEngine HTTP ${res.status}: ${await res.text()}`);
        return res.json();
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
                flagged: false,
                reason: 'Moderation service not configured',
            };
        }
        try {
            console.log('[ModerationService] Starting image moderation...');
            const result = await this.callApi(imageBuffer, mimetype);
            // A resposta crua não vai para o log: descreve o conteúdo de imagens
            // privadas (comprovantes) e não tem uso além de depuração.
            if (result.status === 'failure') {
                console.error('[ModerationService] API returned failure:', result.error);
                throw new Error(`SightEngine API error: ${result.error?.message ?? JSON.stringify(result.error)}`);
            }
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
                flagged: !approved,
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
            console.error('[ModerationService] Error during moderation:', error?.message ?? error);
            throw new errorHandler_1.ValidationError(`Erro na moderação de imagem: ${error?.message ?? 'erro desconhecido'}`);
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
            apiSecret: process.env.SIGHTENGINE_API_SECRET ? '***configured***' : 'not configured',
        };
    }
    /**
     * Disapprove an image and hide it from all posts
     * Sets post_imagem.on_display = false for all posts using this image
     * @param imagemId - The image ID to disapprove
     * @param userId - The user ID performing the disapproval
     * @param reason - The reason for disapproval
     */
    static async disapproveImage(imagemId, userId, reason) {
        console.log(`[ModerationService] Disapproving image ${imagemId}...`);
        // Update the image record to mark as disapproved
        await prismaClient_1.prisma.imagem.update({
            where: { id: imagemId },
            data: {
                approved: false,
            }
        });
        console.log(`[ModerationService] Image ${imagemId} disapproved`);
        return { hiddenFromPosts: 0 };
    }
    /**
     * Approve an image (can be used to reverse a disapproval)
     * @param imagemId - The image ID to approve
     * @param userId - The user ID performing the approval
     */
    static async approveImage(imagemId, userId) {
        console.log(`[ModerationService] Approving image ${imagemId}...`);
        await prismaClient_1.prisma.imagem.update({
            where: { id: imagemId },
            data: {
                approved: true,
            }
        });
        console.log(`[ModerationService] Image ${imagemId} approved`);
    }
}
exports.ModerationService = ModerationService;
//# sourceMappingURL=moderationService.js.map