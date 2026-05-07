/**
 * Activity Log Service - Integration Example
 * 
 * This file demonstrates how to integrate the Activity Log Service
 * into your Express application.
 */

import express from 'express';
import { sessionAuth } from './middleware/sessionAuth';
import activityLogger, { 
  selectiveActivityLogger, 
  logBusinessActivity 
} from './middleware/activityLogger';
import activityLogCleanupService from './services/activityLogCleanupService';
import ActivityLogService from './services/security/activityLogService';

const app = express();

// ============================================================================
// 1. START CLEANUP SERVICE (in your main index.ts)
// ============================================================================

// Start the cleanup service when your app starts
activityLogCleanupService.start();

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('Shutting down gracefully...');
  activityLogCleanupService.stop();
  process.exit(0);
});

// ============================================================================
// 2. APPLY MIDDLEWARE (Choose one strategy)
// ============================================================================

// STRATEGY A: Log all authenticated requests (recommended for most apps)
app.use(sessionAuth);  // Authentication first
app.use(activityLogger); // Then activity logging

// STRATEGY B: Selective logging (for high-traffic apps)
app.use(sessionAuth);
app.use(selectiveActivityLogger([
  '/api/posts',
  '/api/usuarios',
  '/api/admin',
  /\/secure\//  // All routes matching regex
]));

// STRATEGY C: Per-route logging
app.post('/api/posts', sessionAuth, activityLogger, async (req, res) => {
  // Your handler
});

// ============================================================================
// 3. MANUAL BUSINESS EVENT LOGGING (in your controllers)
// ============================================================================

// Example: Ban a post
app.delete('/api/posts/:id/ban', sessionAuth, async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const userId = req.user!.id;

    // Perform the ban operation
    // await postService.banPost(postId);

    // Log this important business event
    await logBusinessActivity(
      userId,
      'BAN_POST',
      'post',
      postId,
      `User ${req.user!.nome} banned post #${postId}`,
      req.sessionDetailId
    );

    res.json({ message: 'Post banned successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to ban post' });
  }
});

// ============================================================================
// 4. QUERY ACTIVITY LOGS (Admin dashboard, user profile, etc.)
// ============================================================================

// Get user's activity history
app.get('/api/users/:id/activity', sessionAuth, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const activities = await ActivityLogService.getActivitiesByUser(
      userId,
      limit,
      offset
    );

    res.json({ activities });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get activities' });
  }
});

// Get activity statistics for a user
app.get('/api/users/:id/activity/stats', sessionAuth, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const days = parseInt(req.query.days as string) || 30;

    const stats = await ActivityLogService.getUserActivityStats(userId, days);

    res.json({ stats });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// Get activity timeline
app.get('/api/users/:id/activity/timeline', sessionAuth, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const days = parseInt(req.query.days as string) || 7;

    const timeline = await ActivityLogService.getActivityTimeline(userId, days);

    res.json({ timeline });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get timeline' });
  }
});

// Admin: Get suspicious activities
app.get('/api/admin/activity/suspicious', sessionAuth, async (req, res) => {
  try {
    // Check if user is admin
    if (req.user!.role !== 1) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const hours = parseInt(req.query.hours as string) || 24;
    const suspicious = await ActivityLogService.getSuspiciousActivities(
      undefined, 
      hours
    );

    res.json({ suspicious });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get suspicious activities' });
  }
});

// Admin: Get activities for a specific resource
app.get('/api/admin/resources/:type/:id/activity', sessionAuth, async (req, res) => {
  try {
    // Check if user is admin
    if (req.user!.role !== 1) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const resourceType = req.params.type;
    const resourceId = parseInt(req.params.id);
    const limit = parseInt(req.query.limit as string) || 50;

    const activities = await ActivityLogService.getResourceActivities(
      resourceType,
      resourceId,
      limit
    );

    res.json({ activities });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get resource activities' });
  }
});

// Admin: Advanced filtering
app.post('/api/admin/activity/search', sessionAuth, async (req, res) => {
  try {
    // Check if user is admin
    if (req.user!.role !== 1) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const filters = {
      usuarioId: req.body.usuarioId,
      actionType: req.body.actionType,
      resourceType: req.body.resourceType,
      resourceId: req.body.resourceId,
      startDate: req.body.startDate ? new Date(req.body.startDate) : undefined,
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
      httpMethod: req.body.httpMethod,
      statusCode: req.body.statusCode,
      limit: req.body.limit || 100,
      offset: req.body.offset || 0
    };

    const activities = await ActivityLogService.getActivitiesWithFilters(filters);

    res.json({ 
      activities,
      count: activities.length,
      filters 
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to search activities' });
  }
});

// Admin: Manual cleanup trigger
app.post('/api/admin/activity/cleanup', sessionAuth, async (req, res) => {
  try {
    // Check if user is admin
    if (req.user!.role !== 1) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const deletedCount = await activityLogCleanupService.manualCleanup();

    res.json({ 
      message: 'Cleanup completed',
      deletedCount 
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to cleanup' });
  }
});

// ============================================================================
// 5. MONITORING & ALERTS
// ============================================================================

// Example: Monitor for suspicious patterns
setInterval(async () => {
  try {
    // Check for excessive failed login attempts
    const failedLogins = await ActivityLogService.getActivitiesWithFilters({
      actionType: 'LOGIN_FAILED',
      startDate: new Date(Date.now() - 60 * 60 * 1000), // Last hour
      limit: 100
    });

    if (failedLogins.length > 50) {
      console.warn('[SECURITY ALERT] High number of failed logins:', failedLogins.length);
      // Send alert to admin, trigger rate limiting, etc.
    }

    // Check for unusual error rates
    const errors = await ActivityLogService.getSuspiciousActivities(undefined, 1);
    if (errors.length > 100) {
      console.warn('[SYSTEM ALERT] High error rate detected:', errors.length);
      // Alert DevOps team
    }
  } catch (error) {
    console.error('Error in monitoring:', error);
  }
}, 5 * 60 * 1000); // Every 5 minutes

export default app;
