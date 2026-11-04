# Suspicious Device Activity Catalog

> Revisado em 2026-09-11: acrescentada a seção "Implementation status" com os limiares, razões e ações reais do código (detectors/*.ts, AutoActionStrategy.ts, sessionServiceSecure.ts); o catálogo abaixo continua sendo a referência de desenho e várias categorias ainda não têm detector.

Complete reference of all detectable suspicious activities, their triggers, and mitigation strategies.

## Activity Categories Overview

| ID | Category | Risk Range | Auto-Mitigation | Review Required |
|----|----------|------------|-----------------|-----------------|
| 1 | Brute Force Attack | 4-10 | ✅ Yes | Risk ≥ 8 |
| 2 | Tor Network Access | 6-8 | ✅ Yes | Optional |
| 3 | Credential Stuffing | 5-10 | ✅ Yes | Risk ≥ 8 |
| 4 | 2FA Bypass Attempts | 6-9 | ✅ Yes | Risk ≥ 8 |
| 5 | Password Reset Abuse | 5-7 | ✅ Yes | Optional |
| 6 | Session Hijacking | 7-10 | ✅ Yes | Always |
| 7 | Account Enumeration | 3-5 | ✅ Yes | Optional |
| 8 | API Abuse / Rate Limiting | 5-7 | ✅ Yes | Optional |
| 9 | Geolocation Anomaly | 5-7 | ✅ Yes | Optional |
| 10 | Impossible Travel | 8-9 | ✅ Yes | Always |
| 11 | Bot/Automation Detection | 5-7 | ✅ Yes | Optional |
| 12 | Password Spray Attack | 7-9 | ✅ Yes | Risk ≥ 8 |
| 13 | Unusual Access Time | 4-6 | ⚠️ Monitor | Optional |
| 14 | Concurrent Session Anomaly | 7-8 | ✅ Yes | Always |
| 15 | Account Takeover Indicator | 9-10 | ✅ Yes | Always |
| 16 | VPN/Proxy Detection | 5-6 | ⚠️ Monitor | Optional |
| 17 | Device Fingerprint Mismatch | 8-9 | ✅ Yes | Always |
| 18 | 2FA Recovery Abuse | 9-10 | ✅ Yes | Always |

---

## Implementation status (code, 2026-09-11)

Detectors live in `src/services/security/threatDetection/detectors/`; the auto-action is chosen by `AutoActionStrategy` from risk tier + threat type (see `AUTO_ACTION_IMPLEMENTATION.md`). Scale is 0–10 everywhere. Where the code differs from the catalog below, the code wins:

| # | Category | Detector today | Real trigger / risk / reason |
|---|----------|----------------|------------------------------|
| 1 | Brute force | AttackPatternDetector | failed logins from the device in the last 15 min: 5+ → `brute_force_pattern_detected` (6), 10+ → `brute_force_attack` (8), 15+ → `brute_force_critical` (10) |
| 2 | Tor | NetworkThreatDetector | static `TOR_EXIT_NODES` list → `tor_network_access` (7); static `MALICIOUS_IP_RANGES` → risk 9 (logged under reason `brute_force_attack`) |
| 3 | Credential stuffing | AttackPatternDetector | 10+ failed attempts with 5+ distinct emails → `credential_stuffing` (9) |
| 4 | 2FA bypass | SessionThreatDetector | failed 2FA in 15 min: 5+ → `2fa_bypass_attempt` (7), 10+ → `2fa_backup_code_brute_force` (9) |
| 5 | Password reset abuse | — | reason declared in `types.ts`, no detector |
| 6 | Session hijacking / IP rotation | `SecureSessionService.validateSession()` | not a detector: per-session IP-change log (`sessao_ip_log`; `IP_ROTATION_*` env, defaults warn at 2 / forbid at 4 distinct IPs in 10 min, 30 lifetime) → device auto-forbidden for the user; fingerprint mismatch → session revoked (`revoked_reason = fingerprint_mismatch`) |
| 7 | Account enumeration | AttackPatternDetector | 5+ `user_not_found` probes from the device in 30 min → `account_enumeration` (4) |
| 8 | API abuse / rate limiting | — | declared only; HTTP rate limits are enforced by the express-rate-limit middlewares and are not logged here |
| 9 | Geolocation anomaly | GeographicThreatDetector | country differs from the user's logins of the last 24 h (static `IP_LOCATION_MAP`) → `geolocation_anomaly` (6) |
| 10 | Impossible travel | GeographicThreatDetector | > 1000 km in < 60 min (or > 5000 km in < 6 h) → `impossible_travel` (8) |
| 11 | Bot / automation | BehaviorThreatDetector | `BOT_PATTERNS` in User-Agent → `bot_detected` (6); `SUSPICIOUS_UA_PATTERNS` → 5 |
| 12 | Password spray | AttackPatternDetector | 5+ distinct users and 10+ attempts → `password_spray_attack` (8) |
| 13 | Unusual access time | BehaviorThreatDetector | 02:00–05:00 server time → `unusual_access_time` (4) |
| 14 | Concurrent session anomaly | SessionThreatDetector | at session birth only (login / 2FA done): 3+ active sessions (not revoked, not expired, used within `SESSION_INACTIVITY_DAYS`, default 7 — `whereSessaoAtiva`) from different network ranges (`local` for LAN/Docker, /16 IPv4, /32 IPv6; `CONCURRENT_SESSION_MIN_NETWORKS`) → `concurrent_session_anomaly` (7, action `additional_verification_required`); the dashboard alert lists IP + localidade of each open session, each with an "Atividade" button that filters the activity log by that session (`user_activity_log.sessao_id`, written since 2026-11-03). Since 2026-09-23 — before, it re-fired on every request and rate-limited the device |
| 15 | Account takeover indicator | SessionThreatDetector | 2+ indicators within 5 min of login → `account_takeover_indicator` (9) |
| 16 | VPN/proxy | NetworkThreatDetector | static `VPN_PROXY_RANGES` → `vpn_proxy_detected` (5) |
| 17 | Device fingerprint mismatch | `SecureSessionService.validateSession()` | session revoked with `fingerprint_mismatch`; not written to `suspicious_activity_log` under this reason |
| 18 | 2FA recovery abuse | SessionThreatDetector | 3+ failed recovery attempts → `2fa_recovery_abuse` (9) |

Extra source not in the catalog: the `ipSpoofingDetection` middleware logs forged proxy headers as `suspicious_activity_log` rows with risk 8 (`docs/IP_SPOOFING_DETECTION_IMPLEMENTATION.md`). Rows are pruned by `securityLogCleanupService` after `SECURITY_LOG_RETENTION_DAYS` (default 90).

---

## 1. Brute Force Attack

**Risk Score:** 4-10 (escalating)

**Description:** Multiple failed login attempts from the same device/IP in a short time period.

**Detection Criteria:**
- 5+ failed attempts within 5 minutes = Risk 4-6
- 10+ failed attempts within 10 minutes = Risk 7-8
- 20+ failed attempts within 30 minutes = Risk 9-10

**Linked Events:** `login_attempt`

**Auto-Actions:**
- Risk 4-6: `rate_limited`
- Risk 7-8: `temporary_ip_block`
- Risk 9-10: `device_blacklisted`

**Reason Codes:**
- `brute_force_pattern_detected` (early phase)
- `brute_force_attack` (escalating)
- `brute_force_critical` (final phase)

---

## 2. Tor Network Access

**Risk Score:** 6-8

**Description:** Access from known Tor exit nodes.

**Detection Criteria:**
- IP address matches known Tor exit node list
- User-Agent patterns consistent with Tor Browser

**Linked Events:** `login_attempt`, `sessao`

**Auto-Actions:**
- `additional_verification_required`

**Reason Code:** `tor_network_access`

---

## 3. Credential Stuffing

**Risk Score:** 5-10

**Description:** Attacker uses lists of compromised credentials from other breaches.

**Detection Criteria:**
- Multiple failed login attempts with different usernames
- Attempts with `failure_reason: 'user_not_found'`
- 10+ unknown email attempts = Risk 5-7
- 30+ unknown email attempts = Risk 8-10

**Linked Events:** `login_attempt` (usuario_id = null)

**Auto-Actions:**
- Risk 5-7: `rate_limited`
- Risk 8-10: `account_enumeration_blocked`

**Reason Code:** `credential_stuffing`

---

## 4. 2FA Bypass Attempts

**Risk Score:** 6-9

**Description:** Multiple failed attempts to bypass two-factor authentication.

**Detection Criteria:**
- 3+ failed 2FA attempts within 10 minutes = Risk 6-7
- Backup code brute force attempts = Risk 8-9

**Linked Events:** `two_factor_attempt`

**Auto-Actions:**
- Risk 6-7: `rate_limited`
- Risk 8-9: `account_locked`

**Reason Codes:**
- `2fa_bypass_attempt`
- `2fa_backup_code_brute_force`

---

## 5. Password Reset Abuse

**Risk Score:** 5-7

**Description:** Multiple failed password reset attempts, potential account takeover attempt.

**Detection Criteria:**
- 5+ failed reset attempts with invalid tokens
- Targeting specific user accounts

**Linked Events:** `password_reset_attempt`

**Auto-Actions:**
- `rate_limited`

**Reason Code:** `password_reset_abuse`

---

## 6. Session Hijacking

**Risk Score:** 7-10

**Description:** Valid session token used from unexpected device or location.

**Detection Criteria:**
- IP rotation (8+ different IPs in 1 hour) = Risk 7-8
- Suspicious device fingerprint changes = Risk 9-10

**Linked Events:** `sessao`

**Auto-Actions:**
- `session_revoked`

**Reason Codes:**
- `ip_rotation`
- `session_hijacking_detected`

---

## 7. Account Enumeration

**Risk Score:** 3-5

**Description:** Systematic probing to discover valid user accounts.

**Detection Criteria:**
- Multiple login attempts with sequential or similar usernames
- Pattern of `user_not_found` failures

**Linked Events:** `login_attempt` (usuario_id = null)

**Auto-Actions:**
- `captcha_required`

**Reason Code:** `account_enumeration`

---

## 8. API Abuse / Rate Limiting

**Risk Score:** 5-7

**Description:** Excessive API requests exceeding rate limits.

**Detection Criteria:**
- 403 Forbidden responses from same device
- 429 Too Many Requests responses
- 50+ requests within 1 minute

**Linked Events:** `user_activity_log`

**Auto-Actions:**
- 403: `request_blocked`
- 429: `rate_limited`

**Reason Codes:**
- `rate_limit_exceeded`
- `unauthorized_access_attempt`

---

## 9. Geolocation Anomaly

**Risk Score:** 5-7

**Description:** Access from unusual geographic location for the user.

**Detection Criteria:**
- Login from country different from usual pattern
- IP geolocation database lookup

**Linked Events:** `login_attempt`

**Auto-Actions:**
- `additional_verification_required`

**Reason Code:** `geolocation_anomaly`

---

## 10. Impossible Travel

**Risk Score:** 8-9

**Description:** User appears in two distant locations within physically impossible timeframe.

**Detection Criteria:**
- Login from Location A, then Location B within minutes
- Distance between locations > 500km
- Time between logins < time needed to travel

**Linked Events:** `login_attempt`

**Auto-Actions:**
- `session_revoked`

**Reason Code:** `impossible_travel`

---

## 11. Bot/Automation Detection

**Risk Score:** 5-7

**Description:** Suspicious user agents or automation tools detected.

**Detection Criteria:**
- Headless browser user agents
- Automation tool signatures (Selenium, Puppeteer)
- Rapid sequential requests with identical timing

**Linked Events:** `login_attempt`, `user_activity_log`

**Auto-Actions:**
- `captcha_required`

**Reason Code:** `bot_detected`

---

## 12. Password Spray Attack

**Risk Score:** 7-9

**Description:** Common password tried across multiple different accounts.

**Detection Criteria:**
- Same password attempted for 5+ different users
- Within short time window (< 1 hour)

**Linked Events:** `login_attempt`

**Auto-Actions:**
- `temporary_ip_block`

**Reason Code:** `password_spray_attack`

---

## 13. Unusual Access Time

**Risk Score:** 4-6

**Description:** Access during atypical hours for the user.

**Detection Criteria:**
- Login between 2 AM - 5 AM (user typically active 9 AM - 10 PM)
- Deviation from established patterns

**Linked Events:** `login_attempt`

**Auto-Actions:**
- `additional_verification_required`

**Reason Code:** `unusual_access_time`

---

## 14. Concurrent Session Anomaly

**Risk Score:** 7-8

**Description:** Active sessions from multiple distant locations simultaneously.

**Detection Criteria:**
- 2+ active sessions from different countries
- IP geolocation distance > 1000km
- Sessions overlap in time

**Linked Events:** `sessao`

**Auto-Actions:**
- `additional_verification_required`

**Reason Code:** `concurrent_session_anomaly`

---

## 15. Account Takeover Indicator

**Risk Score:** 9-10

**Description:** Successful login followed by immediate security setting changes.

**Detection Criteria:**
- Login from suspicious device
- Followed within 5 minutes by:
  - Password change
  - 2FA disable
  - Email change
  - Phone number change

**Linked Events:** `login_attempt`, `user_activity_log`

**Auto-Actions:**
- `session_revoked`

**Reason Code:** `account_takeover_indicator`

---

## 16. VPN/Proxy Detection

**Risk Score:** 5-6

**Description:** Access through VPN or proxy services.

**Detection Criteria:**
- IP matches known VPN/proxy provider lists
- Commercial VPN services (NordVPN, ExpressVPN, etc.)
- Data center IPs

**Linked Events:** `login_attempt`

**Auto-Actions:**
- `additional_verification_required`

**Reason Code:** `vpn_proxy_detected`

---

## 17. Device Fingerprint Mismatch

**Risk Score:** 8-9

**Description:** Valid session token used from device with different fingerprint.

**Detection Criteria:**
- Session token valid
- Device fingerprint (userAgent, screenResolution, etc.) doesn't match
- Indicates token theft

**Linked Events:** `sessao`

**Auto-Actions:**
- `session_revoked`

**Reason Code:** `device_fingerprint_mismatch`

---

## 18. 2FA Recovery Abuse

**Risk Score:** 9-10

**Description:** Multiple failed 2FA recovery attempts.

**Detection Criteria:**
- 3+ failed recovery verification attempts
- Invalid password on recovery flow
- Targeting account with 2FA enabled

**Linked Events:** `two_factor_attempt`

**Auto-Actions:**
- `account_locked`

**Reason Code:** `2fa_recovery_abuse`

---

## Risk Score Matrix

### Risk Level Definitions

| Score | Level | Description | Typical Action |
|-------|-------|-------------|----------------|
| 1-3 | Low | Monitoring only | Log event |
| 4-5 | Medium-Low | Minor concern | Rate limit, CAPTCHA |
| 6-7 | Medium | Suspicious behavior | Additional verification |
| 8-9 | High | Likely attack | Block/revoke access |
| 10 | Critical | Confirmed threat | Lock account |

### Auto-Action Hierarchy

1. **Passive Monitoring**
   - Log only (risk 1-3)

2. **User Friction**
   - CAPTCHA required (risk 4-5)
   - Additional verification (risk 6-7)

3. **Access Restriction**
   - Rate limiting (risk 6-7)
   - Temporary IP block (risk 7-8)

4. **Active Defense**
   - Session revoked (risk 8-9)
   - Device blacklisted (risk 8-9)
   - Account locked (risk 9-10)

---

## Admin Review Guidelines

### Always Review
- Risk score ≥ 8
- Account takeover indicators
- Impossible travel
- Session hijacking
- Concurrent session anomalies
- 2FA recovery abuse

### Optional Review
- Risk score 5-7
- Multiple incidents from same user
- Escalating patterns

### Monitor Only
- Risk score < 5
- First-time occurrences
- Low-frequency events

---

## Testing Checklist

For comprehensive testing, verify:

- ✅ All 18 activity types are detectable
- ✅ Risk scores are correctly calculated
- ✅ Auto-actions are applied appropriately
- ✅ Linked events are correctly referenced
- ✅ Activity logs are created
- ✅ Admin can review and mark as reviewed
- ✅ Filtering and searching works
- ✅ Escalation patterns are detected
- ✅ False positives are minimized
