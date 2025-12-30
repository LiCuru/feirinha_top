# Session Detail and Activity Logging System

## Overview
This document describes the refactored session tracking system that separates lightweight session management from detailed tracking and activity logging.

## Architecture Changes

### Previous Design
- All device and browser information stored directly in `sessao` table
- Limited tracking capabilities
- Heavier session table with unused fields for many sessions

### New Design
- **`sessao`**: Lightweight session management (authentication token, expiration)
- **`sessao_detail`**: Detailed session information (device, location, timing)
- **`user_activity_log`**: Granular activity tracking per user action

---

## Table Structures

### 1. `sessao` (Session - Core)
Lightweight table for authentication and session management.

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT | Primary key (CUID) |
| `usuario_id` | INTEGER | Foreign key to usuario |
| `token` | VARCHAR(255) | Unique session token |
| `expires_at` | TIMESTAMP(3) | Session expiration time |
| `created_at` | TIMESTAMP(3) | Session creation time |
| `last_used_at` | TIMESTAMP(3) | Last activity timestamp |
| `marked_for_deletion` | BOOLEAN | Soft delete flag |

**Purpose**: Fast session validation and token management

**Indexes**:
- Primary key on `id`
- Unique index on `token`
- Index on `usuario_id`
- Index on `expires_at`

---

### 2. `sessao_detail` (Session Detail - Extended)
Detailed session information with device and location data.

| Column | Type | Description |
|--------|------|-------------|
| `id` | BIGSERIAL | Primary key |
| `sessao_id` | TEXT | Foreign key to sessao |
| `usuario_id` | INTEGER | Foreign key to usuario |
| `ip_country` | VARCHAR(100) | User's country from IP |
| `ip_region` | VARCHAR(100) | User's region/state |
| `ip_city` | VARCHAR(100) | User's city |
| `device_type` | VARCHAR(100) | mobile, tablet, desktop |
| `browser_family` | VARCHAR(100) | Chromium, Gecko, WebKit, etc. |
| `operating_system` | VARCHAR(100) | iOS, Android, Windows, macOS, Linux |
| `login_time` | TIMESTAMP(3) | When session started |
| `logout_time` | TIMESTAMP(3) | When user logged out |
| `last_activity_time` | TIMESTAMP(3) | Last user action |
| `session_duration_seconds` | INTEGER | Total session duration |

**Purpose**: Analytics, security monitoring, user behavior analysis

**Indexes**:
- Primary key on `id`
- Index on `sessao_id`
- Index on `usuario_id`
- Index on `login_time`

**Cascade Behavior**:
- Deleted when `sessao` is deleted
- Deleted when `usuario` is deleted

---

### 3. `user_activity_log` (Activity Log)
Granular tracking of every user action.

| Column | Type | Description |
|--------|------|-------------|
| `id` | BIGSERIAL | Primary key |
| `sessao_detail_id` | BIGINT | Optional FK to sessao_detail |
| `usuario_id` | INTEGER | Foreign key to usuario |
| `timestamp` | TIMESTAMP(3) | When action occurred |
| `action_type` | VARCHAR(100) | CREATE, READ, UPDATE, DELETE, LOGIN, LOGOUT |
| `resource_type` | VARCHAR(100) | post, usuario, imagem, cep, etc. |
| `resource_id` | INTEGER | ID of affected resource |
| `description` | TEXT | Human-readable description |
| `url_path` | VARCHAR(500) | Request path |
| `http_method` | VARCHAR(10) | GET, POST, PUT, DELETE |
| `status_code` | INTEGER | HTTP response code |

**Purpose**: Audit trail, security investigations, compliance, debugging

**Indexes**:
- Primary key on `id`
- Index on `sessao_detail_id`
- Index on `usuario_id`
- Index on `timestamp`
- Index on `action_type`
- Composite index on `(resource_type, resource_id)`

**Cascade Behavior**:
- `sessao_detail_id` set to NULL when session detail is deleted
- Deleted when `usuario` is deleted

---

## Use Cases

### 1. Session Management (sessao)
```typescript
// Fast session validation
const session = await prisma.sessao.findUnique({
  where: { token: sessionToken }
});

if (!session || session.expires_at < new Date()) {
  return null; // Invalid or expired
}
```

### 2. Security Analytics (sessao_detail)
```typescript
// Detect suspicious login patterns
const recentLogins = await prisma.sessaoDetail.findMany({
  where: {
    usuario_id: userId,
    login_time: {
      gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
    }
  },
  select: {
    ip_country: true,
    ip_city: true,
    device_type: true,
    browser_family: true,
    login_time: true
  }
});

// Alert if login from new country
const countries = new Set(recentLogins.map(l => l.ip_country));
if (countries.size > 1) {
  // Send security alert
}
```

### 3. User Behavior Analytics
```typescript
// Analyze session patterns
const sessionStats = await prisma.sessaoDetail.aggregate({
  where: { usuario_id: userId },
  _avg: { session_duration_seconds: true },
  _count: { id: true }
});

console.log(`Average session: ${sessionStats._avg.session_duration_seconds}s`);
console.log(`Total sessions: ${sessionStats._count.id}`);
```

### 4. Activity Auditing (user_activity_log)
```typescript
// Track all post modifications
await prisma.userActivityLog.create({
  data: {
    sessao_detail_id: sessionDetailId,
    usuario_id: userId,
    action_type: 'UPDATE',
    resource_type: 'post',
    resource_id: postId,
    description: `Updated post "${postName}"`,
    url_path: `/posts/${postId}`,
    http_method: 'PUT',
    status_code: 200
  }
});
```

### 5. Compliance & GDPR
```typescript
// Export all user activity for GDPR request
const userActivity = await prisma.userActivityLog.findMany({
  where: { usuario_id: userId },
  orderBy: { timestamp: 'desc' },
  select: {
    timestamp: true,
    action_type: true,
    resource_type: true,
    description: true,
    url_path: true
  }
});

// Generate user data export
return {
  sessions: await prisma.sessaoDetail.findMany({ where: { usuario_id: userId }}),
  activities: userActivity
};
```

---

## Implementation Examples

### Creating Session with Detail
```typescript
// 1. Create base session (SessionService)
const sessionToken = crypto.randomBytes(32).toString('hex');
const session = await prisma.sessao.create({
  data: {
    usuario_id: userId,
    token: sessionToken,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
    created_at: new Date(),
    last_used_at: new Date()
  }
});

// 2. Create session detail (new service)
const deviceInfo = getDeviceInfo(req);
const locationInfo = await getLocationFromIP(req.ip);

await prisma.sessaoDetail.create({
  data: {
    sessao_id: session.id,
    usuario_id: userId,
    ip_country: locationInfo.country,
    ip_region: locationInfo.region,
    ip_city: locationInfo.city,
    device_type: deviceInfo.deviceType,
    browser_family: deviceInfo.browserFamily,
    operating_system: deviceInfo.operatingSystem,
    login_time: new Date()
  }
});

// 3. Log the login activity
await prisma.userActivityLog.create({
  data: {
    usuario_id: userId,
    action_type: 'LOGIN',
    description: `User logged in from ${locationInfo.city}, ${locationInfo.country}`,
    url_path: '/auth/login',
    http_method: 'POST',
    status_code: 200
  }
});
```

### Activity Logging Middleware
```typescript
// Middleware to log all user actions
export const activityLogger = async (req, res, next) => {
  const originalSend = res.send;
  
  res.send = function(data) {
    // Log after response
    if (req.user) {
      prisma.userActivityLog.create({
        data: {
          sessao_detail_id: req.sessionDetailId,
          usuario_id: req.user.id,
          timestamp: new Date(),
          action_type: getActionType(req.method),
          resource_type: getResourceType(req.path),
          resource_id: req.params.id ? parseInt(req.params.id) : null,
          url_path: req.path,
          http_method: req.method,
          status_code: res.statusCode
        }
      }).catch(err => console.error('Activity log error:', err));
    }
    
    return originalSend.call(this, data);
  };
  
  next();
};
```

---

## Migration Guide

### Step 1: Run Migration
```bash
psql -U your_user -d your_database -f migrations/refactor_session_tracking.sql
```

### Step 2: Update Code

**Before** (old code):
```typescript
await prisma.sessao.create({
  data: {
    usuario_id: userId,
    token: sessionToken,
    device_type: 'mobile',
    browser_name: 'Chrome',
    // ...
  }
});
```

**After** (new code):
```typescript
// Create session
const session = await prisma.sessao.create({
  data: {
    usuario_id: userId,
    token: sessionToken,
    expires_at: expiresAt
  }
});

// Create session detail (optional - only if needed)
await prisma.sessaoDetail.create({
  data: {
    sessao_id: session.id,
    usuario_id: userId,
    device_type: deviceInfo.deviceType,
    browser_family: deviceInfo.browserFamily,
    operating_system: deviceInfo.operatingSystem
  }
});
```

### Step 3: Update Tests
Tests need to be updated to not expect device fields on `sessao` table.

---

## Performance Considerations

### Benefits
✅ **Faster session validation** - Lighter `sessao` table  
✅ **Optional detail tracking** - Only create `sessao_detail` when needed  
✅ **Scalable activity logging** - Partitionable `user_activity_log` table  
✅ **Better indexing** - Targeted indexes for specific queries

### Best Practices
- Don't create `sessao_detail` for every session (only important ones)
- Use batch inserts for activity logs
- Implement log rotation/archival for `user_activity_log`
- Consider partitioning activity log by date

---

## Security & Privacy

### Data Retention
- **Sessions**: Auto-deleted on expiration
- **Session Details**: Kept for 90 days after logout
- **Activity Logs**: Kept for 1 year, then archived

### GDPR Compliance
- User can request all session and activity data
- User deletion cascades to all related records
- IP geolocation is anonymized (city-level, not exact coordinates)

---

## Monitoring Queries

### Active Sessions by Device Type
```sql
SELECT 
  sd.device_type,
  COUNT(*) as active_sessions
FROM sessao s
JOIN sessao_detail sd ON s.id = sd.sessao_id
WHERE s.expires_at > NOW()
  AND sd.logout_time IS NULL
GROUP BY sd.device_type;
```

### Most Active Users (Last 7 Days)
```sql
SELECT 
  u.id,
  u.email,
  COUNT(ual.id) as action_count
FROM user_activity_log ual
JOIN usuario u ON ual.usuario_id = u.id
WHERE ual.timestamp > NOW() - INTERVAL '7 days'
GROUP BY u.id, u.email
ORDER BY action_count DESC
LIMIT 10;
```

### Failed Login Attempts
```sql
SELECT 
  usuario_id,
  COUNT(*) as failed_attempts,
  MAX(timestamp) as last_attempt
FROM user_activity_log
WHERE action_type = 'LOGIN'
  AND status_code >= 400
  AND timestamp > NOW() - INTERVAL '1 hour'
GROUP BY usuario_id
HAVING COUNT(*) > 5;
```

---

## Related Files
- `banco_de_dados/criacao_das_tabelas.sql` - Table definitions
- `banco_de_dados/tabelas_para_diagramas.sql` - DBML diagram
- `prisma/schema.prisma` - Prisma models
- `migrations/refactor_session_tracking.sql` - Migration script
- `src/services/sessionService.ts` - Session management
- `src/services/sessionDetailService.ts` - NEW - Detail tracking
- `src/middleware/activityLogger.ts` - NEW - Activity logging
