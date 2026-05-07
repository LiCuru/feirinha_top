import { SecureSessionService } from '../auth/sessionServiceSecure';

export class SessionCleanupService {
    private cleanupInterval: NodeJS.Timeout | null = null;

    // Start automatic cleanup of expired sessions
    startCleanup(intervalMs: number = 60 * 60 * 1000) { // Default: every hour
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
            await SecureSessionService.cleanupExpiredSessions();
            console.log('✅ Expired sessions cleaned up successfully');
        } catch (error) {
            const msg = (error as any)?.message || '';
            if (msg.includes('The table `public.sessao` does not exist')) {
                console.warn('⚠️  Skipping session cleanup: `sessao` table not found yet. This is expected before initial migrations.');
                return;
            }
            console.error('❌ Error cleaning up expired sessions:', error);
        }
    }
}

// Create singleton instance
export const sessionCleanupService = new SessionCleanupService();
