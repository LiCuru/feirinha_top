// Service to periodically clean up expired password reset tokens
import { prisma } from '../../prismaClient';

export class PasswordResetTokenCleanupService {
    private intervalId: NodeJS.Timeout | null = null;
    private intervalMs: number;

    constructor(intervalMs = 60 * 60 * 1000) { // Default: 1 hour
        this.intervalMs = intervalMs;
    }

    start() {
        if (this.intervalId) {
            console.warn('[PasswordResetTokenCleanup] Service already running');
            return;
        }

        console.log('🧹 Starting password reset token cleanup service...');
        
        // Run immediately on start
        this.cleanup().catch(err => 
            console.error('[PasswordResetTokenCleanup] Initial cleanup failed:', err)
        );

        // Then run periodically
        this.intervalId = setInterval(() => {
            this.cleanup().catch(err => 
                console.error('[PasswordResetTokenCleanup] Periodic cleanup failed:', err)
            );
        }, this.intervalMs);

        console.log(`✅ Password reset token cleanup service running (interval: ${this.intervalMs / 1000 / 60} minutes)`);
    }

    stop() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
            console.log('🛑 Password reset token cleanup service stopped');
        }
    }

    async cleanup(): Promise<void> {
        try {
            console.log('🧹 Cleaning up expired password reset tokens...');
            
            const result = await prisma.passwordResetToken.deleteMany({
                where: {
                    expires_at: {
                        lt: new Date() // Delete tokens that expired before now
                    }
                }
            });

            if (result.count > 0) {
                console.log(`✅ Deleted ${result.count} expired password reset token(s)`);
            } else {
                console.log('✅ No expired password reset tokens to clean up');
            }
        } catch (error) {
            console.error('❌ Error cleaning up password reset tokens:', error);
            throw error;
        }
    }
}

// Singleton instance
export const passwordResetTokenCleanupService = new PasswordResetTokenCleanupService();
