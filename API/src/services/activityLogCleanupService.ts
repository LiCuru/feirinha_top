import ActivityLogService from './activityLogService';

/**
 * Activity Log Cleanup Service
 * Periodically removes old activity logs to manage database size
 * Similar to sessionCleanupService pattern
 */

export class ActivityLogCleanupService {
  private intervalId: NodeJS.Timeout | null = null;
  private readonly CLEANUP_INTERVAL_MS: number;
  private readonly DAYS_TO_KEEP: number;

  constructor(
    cleanupIntervalMs: number = 24 * 60 * 60 * 1000, // Default: 24 hours
    daysToKeep: number = 90 // Default: keep logs for 90 days
  ) {
    this.CLEANUP_INTERVAL_MS = cleanupIntervalMs;
    this.DAYS_TO_KEEP = daysToKeep;
  }

  /**
   * Start the cleanup service
   */
  start(): void {
    if (this.intervalId) {
      console.log('[ActivityLogCleanup] Service is already running');
      return;
    }

    console.log(
      `[ActivityLogCleanup] Starting service - will run every ${this.CLEANUP_INTERVAL_MS / 1000 / 60} minutes, keeping ${this.DAYS_TO_KEEP} days of logs`
    );

    // Run cleanup immediately on start
    this.cleanup();

    // Then schedule periodic cleanups
    this.intervalId = setInterval(() => {
      this.cleanup();
    }, this.CLEANUP_INTERVAL_MS);
  }

  /**
   * Stop the cleanup service
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('[ActivityLogCleanup] Service stopped');
    }
  }

  /**
   * Perform the cleanup operation
   */
  private async cleanup(): Promise<void> {
    try {
      console.log(`[ActivityLogCleanup] Starting cleanup of logs older than ${this.DAYS_TO_KEEP} days`);
      
      const deletedCount = await ActivityLogService.cleanupOldLogs(this.DAYS_TO_KEEP);
      
      console.log(`[ActivityLogCleanup] Cleanup completed - deleted ${deletedCount} old activity logs`);
    } catch (error) {
      console.error('[ActivityLogCleanup] Error during cleanup:', error);
    }
  }

  /**
   * Manually trigger a cleanup
   */
  async manualCleanup(): Promise<number> {
    try {
      console.log('[ActivityLogCleanup] Manual cleanup triggered');
      const deletedCount = await ActivityLogService.cleanupOldLogs(this.DAYS_TO_KEEP);
      console.log(`[ActivityLogCleanup] Manual cleanup completed - deleted ${deletedCount} logs`);
      return deletedCount;
    } catch (error) {
      console.error('[ActivityLogCleanup] Error during manual cleanup:', error);
      throw error;
    }
  }
}

// Singleton instance
export const activityLogCleanupService = new ActivityLogCleanupService(
  parseInt(process.env.ACTIVITY_LOG_CLEANUP_INTERVAL_MS || '86400000'), // Default: 24 hours
  parseInt(process.env.ACTIVITY_LOG_DAYS_TO_KEEP || '90') // Default: 90 days
);

export default activityLogCleanupService;
