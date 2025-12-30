# Activity Log Service

## Overview

The Activity Log Service provides comprehensive activity tracking, audit trails, and security monitoring for the Feirinha Da Esquina API. It captures user actions, HTTP requests, and business events for compliance, debugging, and analytics purposes.

## Architecture

### Components

1. **ActivityLogService** (`src/services/activityLogService.ts`)
   - Core service for logging and querying activity data
   - Handles CRUD operations on `user_activity_log` table
   - Provides analytics and reporting methods

2. **Activity Logger Middleware** (`src/middleware/activityLogger.ts`)
   - Express middleware for automatic HTTP request logging
   - Captures request/response data without blocking
   - Supports selective logging for high-traffic endpoints

3. **Activity Log Cleanup Service** (`src/services/activityLogCleanupService.ts`)
   - Periodic cleanup of old activity logs
   - Configurable retention period
   - Prevents database bloat

### Database Schema

```sql
CREATE TABLE user_activity_log (
    id BIGSERIAL PRIMARY KEY,
    sessao_detail_id BIGINT,
    usuario_id INTEGER NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    action_type VARCHAR(100),         -- CREATE, UPDATE, DELETE, VIEW, LOGIN_SUCCESS, etc.
    resource_type VARCHAR(100),       -- post, usuario, imagem, etc.
    resource_id INTEGER,              -- ID of the affected resource
    description TEXT,                 -- Human-readable description
    url_path VARCHAR(500),            -- HTTP request path
    http_method VARCHAR(10),          -- GET, POST, PUT, DELETE, etc.
    status_code INTEGER,              -- HTTP status code
    
    CONSTRAINT fk_activity_log_sessao_detail
        FOREIGN KEY (sessao_detail_id)
        REFERENCES sessao_detail(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_activity_log_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);
```

## Usage

### 1. Automatic HTTP Request Logging

Add the middleware to your Express app after authentication:

```typescript
import activityLogger from './middleware/activityLogger';
import { sessionAuth } from './middleware/sessionAuth';

// Apply to all authenticated routes
app.use(sessionAuth);
app.use(activityLogger);

// Or apply selectively to specific routes
app.use('/api/posts', sessionAuth, activityLogger);
```

### 2. Selective Logging (High Traffic Apps)

```typescript
import { selectiveActivityLogger } from './middleware/activityLogger';

// Only log specific endpoints
app.use(selectiveActivityLogger([
  '/api/posts',
  '/api/usuarios',
  /\/admin\//,  // All admin routes
]));
```

### 3. Manual Business Event Logging

For important business logic events:

```typescript
import { logBusinessActivity } from './middleware/activityLogger';

// In your controller
async function banPost(req, res) {
  const postId = parseInt(req.params.id);
  
  // ... ban the post ...
  
  // Log the action
  await logBusinessActivity(
    req.user.id,
    'BAN_POST',
    'post',
    postId,
    `User banned post #${postId} for violating community guidelines`,
    req.sessionDetailId
  );
  
  res.json({ message: 'Post banned successfully' });
}
```

### 4. Querying Activity Logs

```typescript
import ActivityLogService from './services/activityLogService';

// Get user's recent activities
const activities = await ActivityLogService.getActivitiesByUser(userId, 100, 0);

// Get activities for a specific session
const sessionActivities = await ActivityLogService.getActivitiesBySession(sessionDetailId);

// Get activities for a specific resource
const postActivities = await ActivityLogService.getResourceActivities('post', 123);

// Advanced filtering
const filtered = await ActivityLogService.getActivitiesWithFilters({
  usuarioId: 123,
  actionType: 'CREATE',
  resourceType: 'post',
  startDate: new Date('2025-01-01'),
  endDate: new Date('2025-12-31'),
  limit: 50
});

// Get suspicious activities (errors, failed attempts)
const suspicious = await ActivityLogService.getSuspiciousActivities(userId, 24);

// Get user activity statistics
const stats = await ActivityLogService.getUserActivityStats(userId, 30);
```

### 5. Activity Timeline & Analytics

```typescript
// Get activity counts by day
const timeline = await ActivityLogService.getActivityTimeline(userId, 7);
// Returns: [{ date: '2025-10-15', count: 42, actions: { CREATE: 10, VIEW: 30, UPDATE: 2 } }, ...]
```

## Configuration

### Environment Variables

Add to your `.env` file:

```bash
# Activity Log Cleanup Settings
ACTIVITY_LOG_CLEANUP_INTERVAL_MS=86400000  # 24 hours in milliseconds
ACTIVITY_LOG_DAYS_TO_KEEP=90               # Keep logs for 90 days
```

### Start Cleanup Service

In your `index.ts` or main application file:

```typescript
import activityLogCleanupService from './services/activityLogCleanupService';

// Start the cleanup service
activityLogCleanupService.start();

// Graceful shutdown
process.on('SIGTERM', () => {
  activityLogCleanupService.stop();
});
```

## Action Types

Common action types used in the system:

| Action Type | Description |
|------------|-------------|
| `VIEW` | User viewed a resource (GET) |
| `CREATE` | User created a resource (POST) |
| `UPDATE` | User updated a resource (PUT/PATCH) |
| `DELETE` | User deleted a resource (DELETE) |
| `LOGIN_SUCCESS` | Successful login |
| `LOGIN_FAILED` | Failed login attempt |
| `LOGOUT` | User logged out |
| `REGISTER` | User registration |
| `BAN_POST` | Admin banned a post |
| `BAN_USER` | Admin banned a user |
| `CLIENT_ERROR` | 4xx HTTP errors |
| `SERVER_ERROR` | 5xx HTTP errors |

## Use Cases

### 1. Security Monitoring

```typescript
// Detect suspicious login attempts
const suspiciousLogins = await ActivityLogService.getActivitiesWithFilters({
  actionType: 'LOGIN_FAILED',
  startDate: new Date(Date.now() - 60 * 60 * 1000), // Last hour
  limit: 100
});

if (suspiciousLogins.length > 10) {
  // Alert admin of potential brute force attack
}
```

### 2. Audit Trails

```typescript
// Get all actions on a specific post
const postAudit = await ActivityLogService.getResourceActivities('post', 123);

console.log('Post Audit Trail:');
postAudit.forEach(log => {
  console.log(`${log.timestamp}: ${log.usuario.nomes[0].nome} ${log.action_type}`);
});
```

### 3. User Behavior Analytics

```typescript
// Analyze user engagement
const stats = await ActivityLogService.getUserActivityStats(userId, 30);

console.log(`User Activity (Last 30 days):`);
console.log(`Total Actions: ${stats.totalActivities}`);
console.log(`Success Rate: ${stats.successRate.toFixed(2)}%`);
console.log(`Most Common Actions:`, stats.actionTypes);
```

### 4. Compliance Reporting

```typescript
// Generate compliance report
const complianceData = await ActivityLogService.getActivitiesWithFilters({
  startDate: new Date('2025-01-01'),
  endDate: new Date('2025-12-31'),
  actionType: 'DELETE',
  limit: 10000
});

// Export to CSV or PDF for auditors
```

## Performance Considerations

### Indexes

The following indexes are created for optimal query performance:

```sql
CREATE INDEX idx_user_activity_log_usuario_id ON user_activity_log(usuario_id);
CREATE INDEX idx_user_activity_log_timestamp ON user_activity_log(timestamp);
CREATE INDEX idx_user_activity_log_resource_lookup ON user_activity_log(resource_type, resource_id);
CREATE INDEX idx_user_activity_log_usuario_timestamp ON user_activity_log(usuario_id, timestamp);
```

### Async Logging

The middleware logs activities asynchronously using `setImmediate()` to avoid blocking HTTP responses:

```typescript
res.end = function() {
  const result = originalEnd.call(this, ...);
  
  setImmediate(() => {
    // Log activity without blocking response
    ActivityLogService.logActivity(...);
  });
  
  return result;
};
```

### Selective Logging

For high-traffic endpoints, use selective logging:

```typescript
// Only log important actions, not every GET request
app.use('/api', selectiveActivityLogger([
  '/api/posts',  // Log POST/PUT/DELETE on posts
  '/api/admin'   // Log all admin actions
]));

// Don't log public read-only endpoints
app.get('/api/public/posts', handler); // No logging
```

## Best Practices

1. **Use Business Event Logging for Critical Actions**
   - Always log admin actions (bans, role changes)
   - Log financial transactions
   - Log security-sensitive operations

2. **Configure Appropriate Retention**
   - Compliance requirements may mandate longer retention
   - Balance storage costs with audit needs
   - Default: 90 days is reasonable for most apps

3. **Monitor Log Volume**
   - High log volume can indicate issues
   - Set up alerts for unusual activity spikes

4. **Privacy Considerations**
   - Don't log sensitive data (passwords, tokens)
   - Consider GDPR implications
   - Allow users to request their activity logs

5. **Use for Debugging**
   - Activity logs help reproduce user issues
   - Trace request flows through the system
   - Identify error patterns

## Integration with Session Management

Activity logs link to `sessao_detail` for complete user journey tracking:

```typescript
// When creating a session detail
const sessionDetail = await sessionDetailService.createSessionDetail({
  usuarioId: user.id,
  ipCountry: 'Brazil',
  deviceType: 'Mobile',
  browserFamily: 'Chrome'
});

// Pass sessionDetailId to subsequent requests
req.sessionDetailId = sessionDetail.id;

// Activity logs will automatically link to this session
```

## Troubleshooting

### Logs Not Being Created

1. Check that middleware is applied after authentication
2. Verify `req.user` is populated
3. Check database permissions
4. Review error logs for exceptions

### High Database Load

1. Reduce logging frequency with selective logging
2. Increase cleanup frequency
3. Add more indexes for common queries
4. Consider archiving old logs to separate storage

### Missing Activity Data

1. Ensure all critical controllers use manual logging
2. Check that middleware is applied to all protected routes
3. Verify network issues aren't preventing log writes

## Future Enhancements

- [ ] Export logs to external services (Elasticsearch, CloudWatch)
- [ ] Real-time activity streaming via WebSockets
- [ ] Machine learning anomaly detection
- [ ] Automated threat response
- [ ] Activity log visualization dashboard
- [ ] Bulk export functionality
- [ ] Data anonymization for GDPR compliance

## Related Services

- **SessionDetailService**: Tracks session metadata (device, location)
- **UserService**: User management and authentication
- **SessionCleanupService**: Manages session lifecycle

## License

MIT
