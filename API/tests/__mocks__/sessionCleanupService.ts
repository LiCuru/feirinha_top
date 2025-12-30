// tests/__mocks__/sessionCleanupService.ts
export class SessionCleanupService {
    private cleanupInterval: NodeJS.Timeout | null = null;

    startCleanup(intervalMs?: number) {
        // Mock implementation - don't actually start intervals during tests
        console.log('Mock: Session cleanup service started');
    }

    stopCleanup() {
        // Mock implementation
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
        console.log('Mock: Session cleanup service stopped');
    }

    async cleanupExpiredSessions() {
        // Mock implementation - do nothing during tests
        console.log('Mock: Cleaned up expired sessions');
        return 0;
    }
}

export const sessionCleanupService = new SessionCleanupService();
