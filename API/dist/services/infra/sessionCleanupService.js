"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessionCleanupService = exports.SessionCleanupService = void 0;
const sessionServiceSecure_1 = require("../auth/sessionServiceSecure");
class SessionCleanupService {
    constructor() {
        this.cleanupInterval = null;
    }
    // Start automatic cleanup of expired sessions
    startCleanup(intervalMs = 60 * 60 * 1000) {
        console.log('🧹 Starting session cleanup service...');
        // Clean up immediately
        this.cleanupExpiredSessions();
        // Set up interval for regular cleanup
        this.cleanupInterval = setInterval(() => {
            this.cleanupExpiredSessions();
        }, intervalMs);
    }
    // Stop the cleanup service
    stopCleanup() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
            console.log('🛑 Session cleanup service stopped');
        }
    }
    // Manual cleanup
    async cleanupExpiredSessions() {
        try {
            console.log('🧹 Cleaning up expired sessions...');
            await sessionServiceSecure_1.SecureSessionService.cleanupExpiredSessions();
            console.log('✅ Expired sessions cleaned up successfully');
        }
        catch (error) {
            const msg = error?.message || '';
            if (msg.includes('The table `public.sessao` does not exist')) {
                console.warn('⚠️  Skipping session cleanup: `sessao` table not found yet. This is expected before initial migrations.');
                return;
            }
            console.error('❌ Error cleaning up expired sessions:', error);
        }
    }
}
exports.SessionCleanupService = SessionCleanupService;
// Create singleton instance
exports.sessionCleanupService = new SessionCleanupService();
//# sourceMappingURL=sessionCleanupService.js.map