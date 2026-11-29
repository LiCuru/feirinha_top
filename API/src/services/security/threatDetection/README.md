# Threat Detection System

> Revisado em 2026-09-11: corrigidos o caminho do módulo (services/security/threatDetection), o limiar do detectThreats (registra risco ≥ 8, bloqueia só ≥ 9), a tabela de ações automáticas (decidida por faixa de risco E tipo de ameaça, com duração do bloqueio de IP por risco), a lista de tipos declarados sem detector e a nota de que o painel administrativo já existe.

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
- **Concurrent Session Anomaly** (Risk: 7) - Multiple active sessions from different networks. "Active" = `whereSessaoAtiva` (not revoked, not expired, used within `SESSION_INACTIVITY_DAYS`, default 7), so an abandoned session on an old browser does not count. Evaluated only when a session is born (`isLoginSuccess` / `isNewSession`), never on ordinary requests. Network = `local` for private/Docker/loopback IPs, /16 for IPv4, /32 for IPv6; threshold `CONCURRENT_SESSION_MIN_NETWORKS` (default 3). At risk 7 the auto action is `additional_verification_required` (log only), not `rate_limited`.
- **Account Takeover Indicators** (Risk: 9) - Password change after suspicious login
- **2FA Abuse** (Risk: 7-9) - Multiple failed 2FA attempts
- **2FA Recovery Abuse** (Risk: 9) - Failed recovery attempts

### Declared but not emitted by a detector
`ThreatType` (`types.ts`) also declares `ip_rotation`, `session_hijacking_detected`, `device_fingerprint_mismatch`, `password_reset_abuse`, `rate_limit_exceeded` and `unauthorized_access_attempt`. None of the five detectors emits them today: IP rotation and fingerprint mismatch are handled directly by `SecureSessionService.validateSession()` (session revoked with `fingerprint_mismatch` / device auto-forbidden after `IP_ROTATION_*` thresholds), and the others are reserved names. The `ipSpoofingDetection` middleware writes its own `suspicious_activity_log` rows (risk 8) outside this pipeline.

## Usage

### Basic Usage

```typescript
import { ThreatDetectionService } from './services/security/threatDetection/ThreatDetectionService';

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

// For sensitive endpoints: records threats with risk >= 8 and blocks (403) only when risk >= 9
router.post('/auth/reset-password', detectThreats, resetPasswordController);

// For monitoring only: never blocks the current request, but still records the threat and runs its auto-action
router.get('/api/data', monitorThreats, dataController);
```

### In Login Flow

The system is automatically integrated into:
- `UserService.login()` - Detects threats during login attempts
- `SecureSessionService.validateSession()` - Monitors ongoing sessions
- `UserService.completeTwoFactorLogin()` - Validates 2FA completions

## Auto-Actions

`AutoActionStrategy.decideAction()` picks the action from the risk **tier** and the **threat type** (see `AutoActionStrategy.ts`; full mapping in `API/AUTO_ACTION_IMPLEMENTATION.md`):

| Risk tier | Typical actions |
|-----------|-----------------|
| 9-10 (critical) | `account_locked` (brute_force_critical, 2FA abuse), `device_blacklisted` (credential_stuffing, default), `session_revoked` or `account_locked` (account_takeover_indicator, concurrent_session_anomaly) |
| 7-8 (high) | `temporary_ip_block` (brute_force_attack, password_spray_attack), `session_revoked` (impossible_travel with session), `additional_verification_required` (tor/vpn), `captcha_required` (bot), `rate_limited` (default) |
| 5-6 (medium) | `rate_limited` (brute_force_pattern_detected), `captcha_required` (bot), `additional_verification_required` (default) |
| 3-4 (low) | `captcha_required` (account_enumeration, default), `additional_verification_required` (unusual_access_time) |
| 0-2 | `none` |

Only `rate_limited` (device, 15 min, looked up in `auto_action_log`) and `temporary_ip_block` (row in `ip_block`; duration by risk: 24 h for 9-10, 4 h for 7-8, 1 h for 5-6, 15 min below) are enforced on later requests, by `checkSecurityRestrictions` on the authentication routes only. `session_revoked`, `device_blacklisted` and `account_locked` take effect immediately (since 2026-11-28 `device_blacklisted` only forbids the device globally when no other account used that device identifier in the last 90 days — the identifier describes a device type, not a unique device; otherwise only the involved account's sessions on it are revoked, see docs/COMO_OS_APARELHOS_SAO_GUARDADOS.md); `captcha_required`, `additional_verification_required` and `request_blocked` are only logged.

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
5. **Rule tuning UI** - the admin dashboard (`frontend/src/views/SecurityDashboard.vue`: tabs Alertas de Segurança, Logs de Atividades Suspeitas, Log de ação automática, Bloqueio de IPs) already reviews threats; tuning thresholds still means editing the detector code
