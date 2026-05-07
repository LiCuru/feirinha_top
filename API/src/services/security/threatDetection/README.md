# Threat Detection System

Comprehensive security threat detection system for detecting and responding to various attack patterns and suspicious behaviors.

## Architecture

The system follows a **modular detector pattern** with a central coordinator:

```
ThreatDetectionService (coordinator)
├── NetworkThreatDetector
├── BehaviorThreatDetector
├── GeographicThreatDetector
├── AttackPatternDetector
└── SessionThreatDetector
```

## Detectors

### 1. NetworkThreatDetector
Detects network-based threats:
- **Tor Network Access** (Risk: 7) - Detects Tor exit nodes
- **VPN/Proxy Detection** (Risk: 5) - Identifies VPN and proxy usage
- **Malicious IP Ranges** (Risk: 9) - Flags known scanner/attacker IPs

### 2. BehaviorThreatDetector
Detects behavioral anomalies:
- **Bot Detection** (Risk: 6) - Identifies automation tools (Selenium, Puppeteer, etc.)
- **Suspicious User Agents** (Risk: 5) - Flags abnormal UA strings
- **Unusual Access Time** (Risk: 4) - Detects access during atypical hours (2-5 AM)

### 3. GeographicThreatDetector
Detects location-based threats:
- **Impossible Travel** (Risk: 8) - Login from distant locations in short time
  - > 1000km in < 60 minutes
  - > 5000km in < 6 hours
- **Geolocation Anomaly** (Risk: 6) - Access from unusual country for user

### 4. AttackPatternDetector
Detects common attack patterns:
- **Brute Force** (Risk: 6-10) - Escalating based on failed attempts
  - 5+ failed attempts: pattern detected (Risk: 6)
  - 10+ failed attempts: active attack (Risk: 8)
  - 15+ failed attempts: critical (Risk: 10)
- **Credential Stuffing** (Risk: 9) - Multiple unknown email attempts
- **Password Spray** (Risk: 8) - Same password across multiple accounts
- **Account Enumeration** (Risk: 4) - Probing for valid accounts

### 5. SessionThreatDetector
Detects session-based threats:
- **Concurrent Session Anomaly** (Risk: 7) - Multiple sessions from different networks
- **Account Takeover Indicators** (Risk: 9) - Password change after suspicious login
- **2FA Abuse** (Risk: 7-9) - Multiple failed 2FA attempts
- **2FA Recovery Abuse** (Risk: 9) - Failed recovery attempts

## Usage

### Basic Usage

```typescript
import { ThreatDetectionService } from './services/threatDetection/ThreatDetectionService';

// Detect threats
const threat = await ThreatDetectionService.detectThreats({
  usuarioId: user.id,
  email: user.email,
  deviceDetailId: device.id,
  ipAddress: req.ip,
  userAgent: req.headers['user-agent'],
});

// Record and respond to threats
if (threat.threatDetected) {
  await ThreatDetectionService.recordAndRespondToThreat(threat, {
    usuarioId: user.id,
    deviceDetailId: device.id,
    ipAddress: req.ip,
  });
}
```

### In Middleware

```typescript
import { detectThreats, monitorThreats } from '../middleware/threatDetection';

// For sensitive endpoints (blocks high-risk threats)
router.post('/auth/reset-password', detectThreats, resetPasswordController);

// For monitoring only (doesn't block)
router.get('/api/data', monitorThreats, dataController);
```

### In Login Flow

The system is automatically integrated into:
- `UserService.login()` - Detects threats during login attempts
- `SecureSessionService.validateSession()` - Monitors ongoing sessions
- `UserService.completeTwoFactorLogin()` - Validates 2FA completions

## Auto-Actions

Based on risk score, the system automatically responds:

| Risk Score | Action | Description |
|------------|--------|-------------|
| 3-4 | `captcha_required` | Present CAPTCHA challenge |
| 5-6 | `rate_limited` | Temporary rate limiting |
| 6-7 | `additional_verification_required` | Request additional verification |
| 7-8 | `temporary_ip_block` | Block IP for 1 hour |
| 8-9 | `session_revoked` | Revoke active sessions |
| 9-10 | `device_blacklisted` / `account_locked` | Full device/account block |

## Integration Points

### 1. Login Flow
- Pre-login: Check if IP/device is blocked
- Failed login: Detect brute force, credential stuffing
- Successful login: Check for takeover indicators

### 2. Session Validation
- Every session check: Monitor for anomalies
- High-risk threats (8+): Flag session as suspicious
- Critical threats (9+): Consider auto-revocation

### 3. Sensitive Endpoints
- Password reset
- 2FA setup/disable
- Email change
- Account deletion

## Configuration

### Network Detection
Edit `detectors/NetworkThreatDetector.ts`:
- Add Tor exit nodes to `TOR_EXIT_NODES`
- Add VPN ranges to `VPN_PROXY_RANGES`
- Add malicious IPs to `MALICIOUS_IP_RANGES`

### Geographic Detection
Edit `detectors/GeographicThreatDetector.ts`:
- Update `IP_LOCATION_MAP` with your IP ranges
- Adjust `CITY_DISTANCES` for distance calculations
- Modify thresholds in `detectImpossibleTravel()`

### Attack Pattern Thresholds
Edit `detectors/AttackPatternDetector.ts`:
- Brute force: Change attempt counts (currently 5/10/15)
- Credential stuffing: Change thresholds (currently 10 attempts, 5 emails)
- Password spray: Change thresholds (currently 5 users, 10 attempts)

## Testing

Each detector can be tested individually:

```typescript
import { AttackPatternDetector } from './detectors/AttackPatternDetector';

const result = await AttackPatternDetector.detect({
  usuarioId: 'test-user-id',
  deviceDetailId: 'test-device-id',
  ipAddress: '1.2.3.4',
});

console.log(result.threatDetected); // true/false
console.log(result.riskScore); // 0-10
```

## Best Practices

1. **Fail Open** - If threat detection errors, allow access (availability over security)
2. **Log Everything** - All detections are logged to `suspicious_activity_log`
3. **Tune Thresholds** - Adjust based on your false positive rate
4. **Monitor Performance** - Detectors run in parallel but add latency
5. **User Communication** - Provide clear feedback when blocking access

## Performance Considerations

- All detectors run in **parallel** for speed
- Database queries are optimized with proper indexes
- Failed detectors don't block successful ones
- Typical execution: 50-200ms depending on database load

## Future Enhancements

1. **Machine Learning** - Train models on historical data
2. **Real-time IP Intelligence** - Integrate with IP reputation APIs
3. **User Behavior Profiling** - Build per-user baseline models
4. **Rate Limiting Service** - Centralized rate limit management
5. **Dashboard** - Admin UI for reviewing threats and tuning rules
