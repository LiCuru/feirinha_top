# Device Verification Implementation Guide

## Overview

The device verification middleware ensures that authenticated sessions are being used from the same device they were created on. This helps prevent session hijacking and unauthorized access.

## How It Works

### 1. Session Creation (Login)
When a user logs in via `sessionServiceSecure.ts`:
- Device info is collected from request headers
- A `device_detail` record is created
- The `sessao` record links to this device via `device_detail_id`

### 2. Request Verification (Every Authenticated Request)
The `verifyDevice` middleware:
- Collects current device info from request headers
- Compares it with the device linked to the session
- Calculates a risk score based on differences
- Takes action based on risk level

### 3. Risk Levels

| Risk Score | Action | Trigger |
|------------|--------|---------|
| 0-2 | Allow (Safe) | Minor changes: timezone, language |
| 3-4 | Allow + Log Warning | Medium changes: browser version, screen resolution |
| 5+ | Revoke Session + Force Re-login | Critical changes: different browser, OS, device type |

## Integration Steps

### Step 1: Update app.ts (Main Application)

Add the middleware globally for all authenticated routes:

```typescript
import { verifyDevice } from './middleware/deviceVerification';
import { authenticateToken } from './middleware/auth'; // Your existing auth middleware

// Apply to all authenticated routes
app.use('/api/protected/*', authenticateToken, verifyDevice);

// Or apply selectively to specific route groups
app.use('/api/users', authenticateToken, verifyDevice, userRoutes);
app.use('/api/posts', authenticateToken, verifyDevice, postRoutes);
app.use('/api/orders', authenticateToken, verifyDevice, orderRoutes);
```

### Step 2: Update Frontend to Send Device Info

The middleware works with standard headers, but you can enhance it by sending additional headers:

```javascript
// In your frontend API client (e.g., axios interceptor)
axios.interceptors.request.use(config => {
  // Add device info headers
  config.headers['X-Screen-Resolution'] = `${screen.width}x${screen.height}`;
  config.headers['X-Timezone'] = Intl.DateTimeFormat().resolvedOptions().timeZone;
  
  return config;
});
```

Most other info (browser, OS, user-agent) is sent automatically by the browser.

### Step 3: Handle Device Mismatch in Frontend

```javascript
// In your API error handler
axios.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401 && 
        error.response?.data?.code === 'DEVICE_MISMATCH') {
      // Session revoked due to device change
      // Clear local session and redirect to login
      localStorage.removeItem('token');
      window.location.href = '/login?reason=device_changed';
    }
    
    // Check for device warning header
    if (error.response?.headers['x-device-warning']) {
      // Show notification to user
      console.warn('Device characteristics changed. This may affect your session.');
    }
    
    return Promise.reject(error);
  }
);
```

## Configuration Options

### Adjust Risk Thresholds

Edit `deviceVerification.ts` to customize:

```typescript
// More strict (revoke on any major change)
if (riskScore >= 3) {
  // Revoke session
}

// More lenient (allow more variations)
if (riskScore >= 7) {
  // Revoke session
}
```

### Disable for Specific Routes

```typescript
// Skip device verification for certain endpoints
const skipVerification = ['/api/auth/refresh', '/api/health'];

app.use((req, res, next) => {
  if (skipVerification.some(path => req.path.startsWith(path))) {
    return next();
  }
  verifyDevice(req, res, next);
});
```

## Security Benefits

1. **Session Hijacking Protection**: If someone steals a session token, they can't use it from a different device
2. **Suspicious Activity Detection**: Logs warnings when device characteristics change unexpectedly
3. **Audit Trail**: All device mismatches are logged in `user_activity_log` for security review
4. **User Awareness**: Users can see which devices have active sessions

## Performance Considerations

- **Database Queries**: One additional query per authenticated request to fetch session + device_detail
- **Optimization**: Use caching for device_detail if needed
- **Async Logging**: Device mismatch logs are async and don't block the request

## Testing

### Test Device Mismatch Detection

```bash
# Create a session
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0" \
  -d '{"email":"user@example.com","password":"password123"}'

# Try to use the token from a "different device"
curl -X GET http://localhost:3000/api/users/me \
  -H "Authorization: Bearer <token>" \
  -H "User-Agent: Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) Safari/16.0"
  
# Should receive 401 with DEVICE_MISMATCH error
```

## Monitoring

Query device mismatch events:

```sql
-- High-risk device mismatches in last 24 hours
SELECT 
  usuario_id,
  tipo_acao,
  detalhes,
  data_hora,
  ip_address
FROM user_activity_log
WHERE tipo_acao IN ('device_mismatch_high_risk', 'device_mismatch_warning')
  AND data_hora >= NOW() - INTERVAL '24 hours'
ORDER BY data_hora DESC;
```

## Optional: User Device Management

Allow users to view and manage their active devices:

```typescript
// GET /api/users/me/sessions
async getUserSessions(req: Request, res: Response) {
  const sessions = await prisma.sessao.findMany({
    where: {
      usuario_id: req.user.id,
      revogada_em: null,
      expira_em: { gt: new Date() }
    },
    include: {
      device_detail: true
    },
    orderBy: { criada_em: 'desc' }
  });
  
  res.json(sessions);
}

// DELETE /api/users/me/sessions/:sessionId
async revokeSession(req: Request, res: Response) {
  await prisma.sessao.update({
    where: {
      sessao_id: req.params.sessionId,
      usuario_id: req.user.id // Ensure user owns the session
    },
    data: { revogada_em: new Date() }
  });
  
  res.json({ message: 'Session revoked successfully' });
}
```

## Summary

✅ **YES, you can and SHOULD** call device verification on all authenticated requests
✅ It verifies against the device linked in the session table
✅ Provides strong security against session hijacking
✅ Minimal performance impact with proper indexing
✅ Includes built-in logging and monitoring
