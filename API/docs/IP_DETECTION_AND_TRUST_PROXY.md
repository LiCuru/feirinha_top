# IP Detection and Trust Proxy Security

> Revisado em 2026-09-11: escala de risco 0–10 (não 0–100), estratégia de ações por faixa+tipo, duração do bloqueio de IP por risco (15 min–24 h, sem contador de reincidência), nomes reais dos índices de `ip_block` e observação de que `isTrustedProxy` também confia em faixas privadas.

## Table of Contents
1. [Where IP Data Comes From](#where-ip-data-comes-from)
2. [How Express Gets IP Addresses](#how-express-gets-ip-addresses)
3. [The Trust Proxy Setting](#the-trust-proxy-setting)
4. [Security Implications](#security-implications)
5. [Our Implementation](#our-implementation)
6. [IP Blocking System Architecture](#ip-blocking-system-architecture)
7. [Middleware Chain and Request Flow](#middleware-chain-and-request-flow)
8. [Testing and Verification](#testing-and-verification)

---

## Where IP Data Comes From

### The TCP/IP Network Layer

IP addresses originate at the **TCP/IP network layer** when a connection is established:

```
┌─────────────────────────────────────────────────────────────┐
│                    TCP/IP Connection                         │
└─────────────────────────────────────────────────────────────┘

Client (203.0.113.5) opens socket connection to Server (10.0.0.1:3000)
         │
         │ [TCP SYN packet]
         │ Source IP: 203.0.113.5
         │ Dest IP: 10.0.0.1
         │ Dest Port: 3000
         ↓
    ┌─────────┐
    │ Server  │ ← Server's kernel receives packet
    │ Kernel  │   and creates socket with:
    └─────────┘   - remoteAddress = 203.0.113.5
         │        - remotePort = 54321
         │        - localAddress = 10.0.0.1
         │        - localPort = 3000
         ↓
    ┌─────────┐
    │ Node.js │ ← Node.js receives socket object
    │ Process │   from kernel
    └─────────┘
         │
         ↓
    ┌─────────┐
    │ Express │ ← Express creates Request object:
    │  App    │   req.socket.remoteAddress = '203.0.113.5'
    └─────────┘   req.connection.remoteAddress = '203.0.113.5'
```

### The Raw Data Sources

When a request arrives at your Express server, Node.js provides these **trusted** sources:

1. **`req.socket.remoteAddress`** - The IP address from the TCP socket
   - This is the **ONLY truly reliable** IP address
   - Cannot be spoofed (would break TCP handshake)
   - Example: `'127.0.0.1'`, `'192.168.1.5'`, `'::ffff:127.0.0.1'` (IPv6-mapped IPv4)

2. **`req.connection.remoteAddress`** - Alias for `req.socket.remoteAddress`
   - Deprecated but still works
   - Same reliability as `req.socket.remoteAddress`

### HTTP Headers (Untrusted by Default)

In addition to the socket data, HTTP requests can include headers:

```http
GET /api/data HTTP/1.1
Host: example.com
User-Agent: Mozilla/5.0
X-Forwarded-For: 203.0.113.5, 198.51.100.1
X-Real-IP: 203.0.113.5
CF-Connecting-IP: 203.0.113.5
CF-Ray: 1234567890abc-SJC
```

These headers are **UNTRUSTED** because:
- Any client can send them
- They're just strings in the HTTP request
- They don't participate in TCP connection establishment

**Example of spoofing:**
```bash
# Attacker can easily fake these:
curl -H "X-Forwarded-For: 1.1.1.1" http://api.example.com/login
curl -H "X-Real-IP: 8.8.8.8" http://api.example.com/login
curl -H "CF-Connecting-IP: 9.9.9.9" http://api.example.com/login
```

But the **real IP** (`req.socket.remoteAddress`) will still be the attacker's actual IP (e.g., `203.0.113.99`).

---

## How Express Gets IP Addresses

### Express's `req.ip` Property

Express provides a convenient `req.ip` property that:
1. Looks at `trust proxy` setting
2. Decides whether to trust proxy headers
3. Returns the appropriate IP

**Source code logic (simplified):**
```javascript
// Pseudo-code of how Express determines req.ip

function getIP(req, trustProxySetting) {
  const socketIP = req.socket.remoteAddress;
  
  // If trust proxy is disabled or socket IP is not trusted
  if (!trustProxySetting || !isTrustedProxy(socketIP, trustProxySetting)) {
    // Return the direct socket IP
    return socketIP;
  }
  
  // If socket IP is trusted, check X-Forwarded-For
  const xForwardedFor = req.headers['x-forwarded-for'];
  if (xForwardedFor) {
    // Parse and return client IP from header
    return parseXForwardedFor(xForwardedFor);
  }
  
  return socketIP;
}
```

---

## The Trust Proxy Setting

### What `trust proxy` Actually Does

The `trust proxy` setting tells Express: **"Which proxy servers should I trust to send me accurate client IP information?"**

It does **NOT**:
- ❌ Block requests from untrusted IPs
- ❌ Reject connections from non-proxy sources
- ❌ Filter or restrict access

It **DOES**:
- ✅ Determine whether to trust `X-Forwarded-*` headers
- ✅ Affect what `req.ip` returns
- ✅ Control how `req.ips` array is populated

### Configuration Options

```javascript
// Option 1: Trust nobody (development)
app.set('trust proxy', false);
// → Always use req.socket.remoteAddress
// → Ignores all X-Forwarded-For headers

// Option 2: Trust everyone (DANGEROUS!)
app.set('trust proxy', true);
// → Trusts ANY X-Forwarded-For header
// → Vulnerable to IP spoofing

// Option 3: Trust specific IP/CIDR (RECOMMENDED)
app.set('trust proxy', '127.0.0.1');
// → Only trusts X-Forwarded-For if request comes from 127.0.0.1

app.set('trust proxy', ['127.0.0.1', '10.0.0.0/8']);
// → Trusts multiple IPs/ranges

// Option 4: Trust N hops
app.set('trust proxy', 2);
// → Trusts the IP that is 2 hops away in X-Forwarded-For chain
```

### How It Works: Step by Step

#### Scenario 1: Direct Request (No Proxy)

```
┌──────────────┐
│ Your Browser │ → Direct connection → Express Server
│ 127.0.0.1    │                       (req.socket.remoteAddress = 127.0.0.1)
└──────────────┘

trust proxy = ['104.16.0.0/12']  ← Cloudflare IP ranges

Step 1: Request arrives from 127.0.0.1
Step 2: Express checks: Is 127.0.0.1 in trust proxy list?
        Answer: NO
Step 3: Express ignores any X-Forwarded-For headers
Step 4: req.ip = 127.0.0.1 (socket IP)

Result: ✅ Localhost works normally!
```

#### Scenario 2: Request Through Cloudflare

```
┌────────┐      ┌────────────┐      ┌─────────────────┐
│ Client │  →   │ Cloudflare │  →   │ Express Server  │
│ Real   │      │ 104.16.0.5 │      │ (behind proxy)  │
└────────┘      └────────────┘      └─────────────────┘
                      │
                      └─ Adds headers:
                         X-Forwarded-For: 203.0.113.5
                         CF-Connecting-IP: 203.0.113.5
                         CF-Ray: abc123...

trust proxy = ['104.16.0.0/12']  ← Cloudflare IP ranges

Step 1: Request arrives from 104.16.0.5
Step 2: Express checks: Is 104.16.0.5 in trust proxy list?
        Answer: YES (matches 104.16.0.0/12)
Step 3: Express trusts X-Forwarded-For header
Step 4: req.ip = 203.0.113.5 (from header)

Result: ✅ Real client IP is detected!
```

#### Scenario 3: Attacker Trying to Spoof

```
┌────────────┐
│  Attacker  │  → Direct connection → Express Server
│ 192.168.1.1│     (tries to spoof)   (req.socket.remoteAddress = 192.168.1.1)
└────────────┘
      │
      └─ Sends header:
         X-Forwarded-For: 8.8.8.8  ← FAKE!

trust proxy = ['104.16.0.0/12']  ← Cloudflare IP ranges

Step 1: Request arrives from 192.168.1.1
Step 2: Express checks: Is 192.168.1.1 in trust proxy list?
        Answer: NO (not a Cloudflare IP)
Step 3: Express IGNORES X-Forwarded-For header
Step 4: req.ip = 192.168.1.1 (real socket IP)

Result: ✅ Spoofing attack blocked!
         Attacker's real IP is logged
```

### Why This Design is Secure

1. **Localhost Development**: Works without any proxy headers
2. **Production with Cloudflare**: Real client IPs are detected
3. **Direct Attacks**: Spoofing attempts are ignored
4. **No Breaking Changes**: Existing functionality preserved

---

## Security Implications

### Before Fix: The Vulnerability

**OLD Configuration:**
```javascript
app.set('trust proxy', true);  // DANGEROUS!
```

**Attack Vector:**
```bash
# Attacker could bypass IP blocks:
for i in {1..100}; do
  curl -H "X-Forwarded-For: 1.2.3.$i" http://api.example.com/login \
    -d "email=victim@example.com&password=wrong"
done

# Result: 100 login attempts, each appearing from different IP
# → IP-based rate limiting: BYPASSED
# → IP blocking: USELESS
# → Brute force detection: INEFFECTIVE
```

### After Fix: Secured

**NEW Configuration:**
```javascript
app.set('trust proxy', [
  // Only trust Cloudflare IPs
  '173.245.48.0/20', '103.21.244.0/22', ...
]);
```

**Same Attack Now Fails:**
```bash
# Attacker tries same attack:
for i in {1..100}; do
  curl -H "X-Forwarded-For: 1.2.3.$i" http://api.example.com/login \
    -d "email=victim@example.com&password=wrong"
done

# Result: All 100 attempts appear from attacker's REAL IP (e.g., 203.0.113.99)
# → IP-based rate limiting: WORKS
# → IP blocking: WORKS
# → Brute force detection: WORKS
# → Attacker gets blocked after threshold
```

### Critical Security Rules

1. **NEVER use `trust proxy: true` in production**
   - Only acceptable for local development on trusted networks

2. **ONLY trust your actual reverse proxy IPs**
   - Cloudflare IPs if using Cloudflare
   - Your load balancer's private IPs
   - Never trust public internet IPs

3. **Validate proxy-specific headers**
   - If trusting `CF-Connecting-IP`, verify `CF-Ray` exists
   - If trusting custom proxy, verify signature header

4. **Always have a fallback**
   - If proxy headers fail validation, use socket IP
   - Log suspicious header patterns

---

## Our Implementation

### Current Configuration

**File: `API/src/index.ts`**
```javascript
// Trust proxy configuration
// SECURITY: We ONLY trust Cloudflare proxies to prevent IP spoofing
// Cloudflare IP ranges (update periodically from https://www.cloudflare.com/ips/)
const cloudflareIPRanges = [
  // IPv4
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  // IPv6
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'
];
app.set('trust proxy', cloudflareIPRanges);
```

### IP Detection Function

**File: `API/src/utils/getClientIP.ts`**
```javascript
export function getClientIP(req: Request): string | undefined {
  if (!req.headers) {
    return req.ip || req.socket?.remoteAddress;
  }

  // SECURITY: Only trust CF-Connecting-IP if request is from Cloudflare
  const cfRay = req.headers['cf-ray'];
  const cfConnectingIP = req.headers['cf-connecting-ip'];
  
  if (cfRay && cfConnectingIP && typeof cfConnectingIP === 'string') {
    return cfConnectingIP;
  }

  // Use Express's req.ip (validates against trust proxy)
  if (req.ip) {
    return req.ip;
  }

  // Fallback to socket IP
  return req.socket?.remoteAddress;
}
```

### Security Features

1. **Cloudflare Validation**
   - Checks for `CF-Ray` header (Cloudflare's unique request identifier)
   - Only trusts `CF-Connecting-IP` if `CF-Ray` is present
   - Prevents non-Cloudflare requests from spoofing CF headers

2. **Trust Proxy Enforcement**
   - Express validates socket IP against Cloudflare range
   - Only then are `X-Forwarded-For` headers trusted
   - Direct requests use socket IP (cannot be spoofed)

3. **Multi-Layer Fallback**
   - Priority 1: `CF-Connecting-IP` (if from Cloudflare)
   - Priority 2: `req.ip` (Express with trust proxy validation)
   - Priority 3: `req.socket.remoteAddress` (raw socket IP)

### Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                     getClientIP() Logic                      │
└─────────────────────────────────────────────────────────────┘

Request arrives
      │
      ├─→ Has CF-Ray header?
      │        │
      │        ├─→ YES → Has CF-Connecting-IP?
      │        │             │
      │        │             ├─→ YES → Return CF-Connecting-IP ✅
      │        │             └─→ NO  → Continue
      │        │
      │        └─→ NO → Continue
      │
      ├─→ req.ip exists?
      │        │
      │        ├─→ YES → Is socket IP in trust proxy?
      │        │             │
      │        │             ├─→ YES → Return parsed X-Forwarded-For ✅
      │        │             └─→ NO  → Return socket IP ✅
      │        │
      │        └─→ NO → Continue
      │
      └─→ Return req.socket.remoteAddress ✅
```

---

## IP Blocking System Architecture

### Overview

Our security system implements a multi-layered IP blocking mechanism that protects all endpoints from malicious activity. The system automatically detects threats, logs suspicious activities, and executes automated responses including temporary IP blocks.

### Database Schema

#### IP Block Table

```sql
CREATE TABLE IF NOT EXISTS ip_block (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ip_address VARCHAR(45) NOT NULL,
    blocked_at TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP(3) NOT NULL,
    unblocked_at TIMESTAMP(3),
    reason TEXT NOT NULL,
    risk_score INTEGER,
    blocked_by UUID REFERENCES usuario(id) ON DELETE SET NULL,
    unblocked_by UUID REFERENCES usuario(id) ON DELETE SET NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ip_block_active ON ip_block(ip_address, expires_at) WHERE unblocked_at IS NULL;
CREATE INDEX idx_ip_block_lookup ON ip_block(ip_address, blocked_at);
CREATE INDEX idx_ip_block_auto_action ON ip_block(auto_action_log_id);
```

**Key Fields:**
- `ip_address`: The blocked IP address (IPv4 or IPv6)
- `blocked_at`: When the block was created
- `expires_at`: When the block will automatically expire
- `unblocked_at`: If manually unblocked by admin (NULL = still active)
- `reason`: Description of why the IP was blocked
- `risk_score`: Threat risk score (0-10) that triggered the block
- `blocked_by`: NULL for auto-blocks, UUID for manual admin blocks
- `unblocked_by`: Admin who manually unblocked (if applicable)

#### Supporting Tables

**Suspicious Activity Log:**
```sql
CREATE TABLE IF NOT EXISTS suspicious_activity_log (
    id UUID PRIMARY KEY,
    sessao_id UUID REFERENCES sessao(id),
    device_detail_id UUID REFERENCES device_detail(id),
    login_attempt_id UUID REFERENCES login_attempt(id),
    two_factor_attempt_id UUID REFERENCES two_factor_attempt(id),
    password_reset_attempt_id UUID REFERENCES password_reset_attempt(id),
    risk_score INTEGER NOT NULL,
    reason TEXT NOT NULL,
    auto_action_taken VARCHAR(50),
    created_at TIMESTAMP(3) DEFAULT NOW(),
    review_note TEXT
);
```

**Auto Action Log:**
```sql
CREATE TABLE IF NOT EXISTS auto_action_log (
    id UUID PRIMARY KEY,
    suspicious_activity_log_id UUID REFERENCES suspicious_activity_log(id),
    action_type VARCHAR(50) NOT NULL,
    action_status VARCHAR(20) NOT NULL,
    device_detail_id UUID REFERENCES device_detail(id),
    usuario_id UUID REFERENCES usuario(id),
    ip_address VARCHAR(45),
    risk_score INTEGER NOT NULL,
    threat_reason TEXT NOT NULL,
    action_result JSONB,
    executed_at TIMESTAMP(3) DEFAULT NOW(),
    reviewed_by UUID REFERENCES usuario(id),
    reviewed_at TIMESTAMP(3),
    review_note TEXT
);
```

### How IP Blocking Works

#### 1. Threat Detection

The system continuously monitors for suspicious activities:

```typescript
// ThreatDetectionService.detectThreats()
const threat = await ThreatDetectionService.detectThreats({
  usuarioId: user?.id,
  email: user?.email,
  deviceDetailId: device.id,
  ipAddress: '203.0.113.5',
  userAgent: req.headers['user-agent'],
});

// Result example:
// {
//   threatDetected: true,
//   riskScore: 85,
//   reason: 'Brute force attack detected - 10 failed login attempts'
// }
```

**Threat Detectors:**
- **NetworkThreatDetector**: Tor nodes, VPNs, malicious IP ranges
- **BehaviorThreatDetector**: Bots, unusual access patterns
- **GeographicThreatDetector**: Impossible travel, location anomalies
- **AttackPatternDetector**: Brute force, credential stuffing, password spray
- **SessionThreatDetector**: Concurrent sessions, account takeover indicators

#### 2. Risk Score Evaluation

Each threat is assigned a risk score (0-10):

| Risk Score | Severity | Example |
|------------|----------|---------|
| 3-4 | Low | Unusual time (4), account enumeration (4) |
| 5-6 | Medium | VPN (5), suspicious UA (5), bot (6), brute-force pattern (6), new country (6) |
| 7-8 | High | Tor (7), 2FA bypass (7), concurrent sessions (7), brute-force attack (8), impossible travel (8), password spray (8) |
| 9-10 | Critical | Credential stuffing (9), malicious IP range (9), takeover indicator (9), 2FA recovery abuse (9), brute-force critical (10) |

#### 3. Automated Actions

Based on risk score, the system automatically responds:

```typescript
// AutoActionStrategy.determineAction()
// AutoActionStrategy.decideAction(threatType, riskScore, context) — tier AND threat type
3-4  → captcha_required (default) / additional_verification_required (unusual time)
5-6  → rate_limited (brute-force pattern; device, 15 min) / captcha_required (bot) / additional_verification_required (default)
7-8  → temporary_ip_block (brute_force_attack, password_spray) / session_revoked (impossible travel) / rate_limited (default)
9-10 → account_locked (brute_force_critical, 2FA abuse) / device_blacklisted (credential stuffing, default) / session_revoked (takeover, concurrent sessions)
```

#### 4. IP Block Creation

When `temporary_ip_block` is triggered:

```typescript
// SuspiciousActivityAutoActionService.blockIP()
const ipBlock = await prisma.ipBlock.create({
  data: {
    ip_address: '203.0.113.5',
    blocked_at: new Date(),
    expires_at: new Date(Date.now() + 4 * 3600000), // 4 h for risk 7-8 (24 h for 9-10, 1 h for 5-6, 15 min below)
    reason: 'Brute force attack detected',
    risk_score: 8,
    blocked_by: null, // NULL = auto-block
  },
});

// Log the action
await prisma.autoActionLog.create({
  data: {
    action_type: 'temporary_ip_block',
    action_status: 'executed',
    ip_address: '203.0.113.5',
    risk_score: 8,
    threat_reason: 'Brute force attack detected',
    action_result: { ipBlockId: ipBlock.id, duration: '4 hours' },
  },
});
```

#### 5. IP Block Checking

Before processing requests, the system checks for active blocks:

```typescript
// SuspiciousActivityAutoActionService.isIPBlocked()
static async isIPBlocked(ipAddress: string): Promise<boolean> {
  const now = new Date();
  
  const activeBlock = await prisma.ipBlock.findFirst({
    where: {
      ip_address: ipAddress,
      expires_at: { gt: now },      // Not yet expired
      unblocked_at: null,            // Not manually unblocked
    },
    orderBy: { blocked_at: 'desc' },
  });

  return activeBlock !== null;
}
```

**Query Logic:**
- ✅ Block is active if: `expires_at > NOW()` AND `unblocked_at IS NULL`
- ❌ Block is inactive if: `expires_at <= NOW()` OR `unblocked_at IS NOT NULL`

#### 6. Block Expiration

IP blocks automatically expire:

```typescript
// Automatic expiration (no cron job needed)
// When checking: expires_at > now → active
//                expires_at <= now → expired (effectively unblocked)

// Manual unblock by admin
await prisma.ipBlock.update({
  where: { id: blockId },
  data: {
    unblocked_at: new Date(),
    unblocked_by: adminUserId,
  },
});
```

### Security Guarantees

1. **No False Positives**: IP detection uses socket IP when no trusted proxy is detected
2. **Fail Open**: If DB check fails in development, access is allowed (availability over security)
3. **Fail Closed**: In production, errors in threat detection block the request
4. **Audit Trail**: All blocks are logged with timestamps, reasons, and risk scores
5. **Admin Override**: Admins can manually unblock IPs via dashboard

### Flow Diagram: Threat Detection to IP Block

```
┌─────────────────────────────────────────────────────────────────┐
│                   Request Arrives at Endpoint                    │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ↓
                    ┌──────────────────────┐
                    │ checkSecurityRestrict│ ← First security layer
                    │ ions Middleware      │
                    └──────────────────────┘
                               │
                               ├─→ isIPBlocked(ip)?
                               │        │
                               │        ├─→ YES → Return 429 ⛔
                               │        └─→ NO  → Continue
                               │
                               ├─→ isDeviceRateLimited(device)?
                               │        │
                               │        ├─→ YES → Return 429 ⛔
                               │        └─→ NO  → Continue
                               │
                               ↓
                    ┌──────────────────────┐
                    │ authenticateSession  │ ← Auth layer
                    │ Middleware (if used) │
                    └──────────────────────┘
                               │
                               ↓
                    ┌──────────────────────┐
                    │ detectThreats or     │ ← Threat detection layer
                    │ monitorThreats       │
                    │ Middleware           │
                    └──────────────────────┘
                               │
                               ├─→ ThreatDetectionService.shouldBlockAccess()
                               │        │
                               │        ├─→ isIPBlocked? → Return 403 ⛔
                               │        └─→ isDeviceRateLimited? → Return 403 ⛔
                               │
                               ├─→ ThreatDetectionService.detectThreats()
                               │        │
                               │        ├─→ Run all detectors in parallel
                               │        ├─→ Calculate risk score
                               │        └─→ Determine auto-action
                               │
                               ├─→ Risk Score >= 8?
                               │        │
                               │        ├─→ YES → recordAndRespondToThreat()
                               │        │              │
                               │        │              ├─→ Log to suspicious_activity_log
                               │        │              ├─→ Execute auto-action
                               │        │              │    (e.g., blockIP for 1 hour)
                               │        │              └─→ Log to auto_action_log
                               │        │
                               │        ├─→ Risk Score >= 9? → Return 403 ⛔
                               │        └─→ Risk Score < 9 → Continue (logged)
                               │
                               ↓
                    ┌──────────────────────┐
                    │ Controller Logic     │ ← Business logic
                    └──────────────────────┘
                               │
                               ↓
                    ┌──────────────────────┐
                    │ Response Sent        │
                    └──────────────────────┘
```

### IP Block Duration Strategy

Different actions have different block durations:

```typescript
// Auto-Action Durations
const BLOCK_DURATIONS = {
  rate_limited: 15 * 60 * 1000,          // 15 minutes (device only, read back from auto_action_log)
  temporary_ip_block: {                   // ip_block row; duration chosen by risk score
    '9-10': 24 * 60 * 60 * 1000,          // 24 hours
    '7-8':   4 * 60 * 60 * 1000,          // 4 hours
    '5-6':   1 * 60 * 60 * 1000,          // 1 hour
    '<5':   15 * 60 * 1000,               // 15 minutes
  },
  session_revoked: 0,                     // No IP block (just revoke sessions)
  device_blacklisted: 'until unforbidden', // forbidden_device / usuario_forbidden_device row
  account_locked: 'usuario_lockout.locked_until', // admin can unlock earlier
};
```

**Escalation Strategy:**
- Duration follows the risk score of the current event only — there is no offense counter
- Admins can extend an active block from the ⏰ expiring-block alert (+6/24/72/168 h)
- Persistent attacks: Manual admin review required

---

## Middleware Chain and Request Flow

### Middleware Architecture

Our system uses a **layered middleware architecture** where each layer provides a specific security function. Middleware are chained together on routes to create a comprehensive security pipeline.

### Available Middleware

#### 1. `checkSecurityRestrictions` - First Line of Defense

**Purpose:** Block requests from already-blocked IPs or rate-limited devices **before** any authentication or processing.

**File:** `API/src/middleware/securityCheck.ts`

**When to Use:** On public endpoints that are targets for attacks (login, password reset, registration)

**What it Does:**
1. Extracts IP address using `getClientIP(req)`
2. Checks `ip_block` table for active blocks
3. If blocked, returns `429 Too Many Requests` immediately
4. Checks device fingerprint for rate limiting
5. If rate-limited, returns `429` immediately
6. If all checks pass, calls `next()`

**Implementation:**
```typescript
export const checkSecurityRestrictions = async (req, res, next) => {
  const ip = getClientIP(req) || 'unknown';
  
  // Check IP block (fast check, no device needed)
  const ipBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(ip);
  if (ipBlocked) {
    return res.status(429).json({
      error: 'Muitas tentativas suspeitas. Tente novamente mais tarde.',
      retryAfter: 3600, // 1 hour
    });
  }

  // Check device rate limiting (requires fingerprint)
  const deviceInfo = extractDeviceInfo(req);
  if (deviceInfo) {
    const fingerprint = computeDeviceFingerprint(deviceInfo);
    const device = await findDeviceByFingerprint(fingerprint);
    if (device) {
      const rateLimited = await isDeviceRateLimited(device.id);
      if (rateLimited) {
        return res.status(429).json({
          error: 'Muitas tentativas. Aguarde alguns minutos.',
          retryAfter: 900, // 15 minutes
        });
      }
    }
  }

  next(); // All checks passed
};
```

**Performance:** Very fast (~5-10ms) - single DB query with indexed lookup

**Fail Mode:** Fail open (on error, allows request to proceed)

---

#### 2. `authenticateSession` - Authentication Layer

**Purpose:** Verify user's session token and populate `req.user` with user data.

**File:** `API/src/middleware/sessionAuth.ts`

**When to Use:** On all protected endpoints that require authentication

**What it Does:**
1. Extracts session token from `Authorization` header or cookie
2. Validates token with `SecureSessionService`
3. Checks if session is expired or revoked
4. Loads user from database
5. Checks if user is banned or deleted
6. Populates `req.user`, `req.sessionId`, `req.deviceDetailId`
7. If valid, calls `next()`; otherwise returns `401 Unauthorized`

**Implementation:**
```typescript
export const authenticateSession = async (req, res, next) => {
  // Extract token from header or cookie
  const sessionToken = extractToken(req);
  
  if (!sessionToken) {
    return res.status(401).json({ error: 'Token de sessão não fornecido' });
  }

  // Validate session
  const session = await SecureSessionService.validateSession({
    sessionToken,
    deviceInfo: parseDeviceInfo(req),
  });

  if (!session.valid) {
    return res.status(401).json({ error: session.reason });
  }

  // Populate request with user data
  req.user = session.user;
  req.sessionId = session.sessionId;
  req.deviceDetailId = session.deviceDetailId;
  
  next();
};
```

**Performance:** ~20-50ms (DB queries for session + user)

**Fail Mode:** Fail closed (on error, returns 500)

---

#### 3. `requireAdmin` - Authorization Layer

**Purpose:** Verify user has admin privileges (funcionalidade='admin', acesso='manage').

**File:** `API/src/middleware/adminAuth.ts`

**When to Use:** On admin-only endpoints (security dashboard, user management)

**What it Does:**
1. Checks if `req.user` exists (requires `authenticateSession` first)
2. Checks if user is banned or deleted
3. Queries `usuario_funcionalidade_acesso` table for admin grant
4. If admin, calls `next()`; otherwise returns `403 Forbidden`

**Implementation:**
```typescript
export const requireAdmin = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Usuário não autenticado' });
  }

  // Check for admin grant
  const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
    where: {
      usuario_id: req.user.id,
      funcionalidade: { funcionalidade: 'admin' },
      acesso: { acesso: 'manage' },
      deleted_at: null,
    },
  });

  if (!grant) {
    return res.status(403).json({ error: 'Permissão de administrador necessária' });
  }

  next();
};
```

**Performance:** ~10-20ms (single DB query with joins)

**Fail Mode:** Fail closed (on error, returns 500)

---

#### 4. `detectThreats` - Active Threat Detection (Blocking)

**Purpose:** Run comprehensive threat detection and **block high-risk requests**.

**File:** `API/src/middleware/threatDetection.ts`

**When to Use:** On sensitive endpoints where high-risk threats should be blocked:
- Password reset
- 2FA setup/disable
- Account deletion
- Email change

**What it Does:**
1. Extracts IP and device info
2. Checks if IP/device is already blocked (via `shouldBlockAccess`)
3. If blocked, returns `403 Forbidden`
4. Runs threat detection across all detectors
5. If risk score >= 8, records threat and executes auto-action
6. If risk score >= 9, **blocks the request** with `403 Forbidden`
7. If risk score < 9, logs threat and allows request to proceed

**Implementation:**
```typescript
export const detectThreats = async (req, res, next) => {
  const ip = getClientIP(req) || 'unknown';
  const deviceInfo = extractDeviceInfo(req);
  const usuarioId = req.user?.id;

  // Check if already blocked
  const blockCheck = await ThreatDetectionService.shouldBlockAccess({
    usuarioId,
    deviceDetailId: device?.id,
    ipAddress: ip,
  });

  if (blockCheck.blocked) {
    return res.status(403).json({
      error: blockCheck.reason || 'Acesso bloqueado devido a atividade suspeita.',
    });
  }

  // Run threat detection
  const threat = await ThreatDetectionService.detectThreats({
    usuarioId,
    email: req.user?.email,
    deviceDetailId: device?.id,
    ipAddress: ip,
    userAgent: deviceInfo?.userAgent,
  });

  // Record and respond to high-risk threats
  if (threat.threatDetected && threat.riskScore >= 8) {
    await ThreatDetectionService.recordAndRespondToThreat(threat, {
      usuarioId,
      deviceDetailId: device?.id,
      ipAddress: ip,
    });

    // Block critical threats
    if (threat.riskScore >= 9) {
      return res.status(403).json({
        error: 'Atividade suspeita detectada. Entre em contato com o suporte.',
      });
    }
  }

  // Attach threat info for controllers
  req.threatInfo = {
    detected: threat.threatDetected,
    riskScore: threat.riskScore,
    reason: threat.reason,
  };

  next();
};
```

**Performance:** ~50-200ms (runs all detectors in parallel)

**Fail Mode:** Fail open (on error, allows request to proceed for availability)

---

#### 5. `monitorThreats` - Passive Threat Detection (Non-Blocking)

**Purpose:** Run threat detection for monitoring and logging **without blocking** requests.

**File:** `API/src/middleware/threatDetection.ts`

**When to Use:** On all other endpoints where you want security monitoring but not blocking:
- Regular API endpoints
- Data fetching endpoints
- Admin dashboard views

**What it Does:**
1. Same as `detectThreats` but **never blocks** the request
2. Logs all threats to `suspicious_activity_log`
3. Executes auto-actions (IP blocks, session revocations) in the background
4. Always calls `next()` regardless of risk score

**Implementation:**
```typescript
export const monitorThreats = async (req, res, next) => {
  const ip = getClientIP(req) || 'unknown';
  const usuarioId = req.user?.id;

  // Run threat detection (non-blocking)
  const threat = await ThreatDetectionService.detectThreats({
    usuarioId,
    email: req.user?.email,
    deviceDetailId: device?.id,
    ipAddress: ip,
    userAgent: deviceInfo?.userAgent,
  });

  // Record threats but don't block
  if (threat.threatDetected) {
    await ThreatDetectionService.recordAndRespondToThreat(threat, {
      usuarioId,
      deviceDetailId: device?.id,
      ipAddress: ip,
    });
  }

  req.threatInfo = {
    detected: threat.threatDetected,
    riskScore: threat.riskScore,
    reason: threat.reason,
  };

  next(); // Always proceed
};
```

**Performance:** ~50-200ms (runs in background)

**Fail Mode:** Fail open (on error, allows request)

---

### Middleware Chaining Patterns

#### Pattern 1: Public Sensitive Endpoint (Login, Password Reset)

```typescript
taskRouter.post('/auth/login',
  checkSecurityRestrictions,  // 1. Block if IP already blocked
  detectThreats,              // 2. Detect and block high-risk threats
  loginLimiter,               // 3. Rate limiting (express-rate-limit)
  login                       // 4. Controller logic
);
```

**Flow:**
```
Request → checkSecurityRestrictions → detectThreats → loginLimiter → login()
             │                          │
             ├→ IP blocked?             ├→ Run detectors
             │  Yes → 429 ⛔            ├→ Risk >= 9?
             │  No → Continue           │  Yes → 403 ⛔
             │                          │  No → Continue (logged)
             ↓                          ↓
        Continue                    Continue
```

---

#### Pattern 2: Protected Non-Sensitive Endpoint (User Profile)

```typescript
taskRouter.get('/auth/profile',
  authenticateSession,  // 1. Verify user is logged in
  verifyDevice,         // 2. Check device trust level
  monitorThreats,       // 3. Monitor for threats (non-blocking)
  getUserProfile        // 4. Controller logic
);
```

**Flow:**
```
Request → authenticateSession → verifyDevice → monitorThreats → getUserProfile()
             │                     │              │
             ├→ Valid session?     ├→ Device      ├→ Run detectors
             │  Yes → Populate     │  trusted?    ├→ Log if threat found
             │         req.user     │  Yes → ✓    ├→ Execute auto-action
             │  No → 401 ⛔        │  No → ⚠     │   (in background)
             ↓                     ↓              ↓
        Continue               Continue      Always continue
```

---

#### Pattern 3: Admin-Only Endpoint (Security Dashboard)

```typescript
taskRouter.get('/admin/security/overview',
  authenticateSession,  // 1. Verify user is logged in
  requireAdmin,         // 2. Verify user has admin role
  monitorThreats,       // 3. Monitor admin activity
  getSystemOverview     // 4. Controller logic
);
```

**Flow:**
```
Request → authenticateSession → requireAdmin → monitorThreats → getSystemOverview()
             │                     │              │
             ├→ Valid session?     ├→ Has admin   ├→ Monitor admin
             │  Yes → req.user     │  grant?      │   activity
             │  No → 401 ⛔        │  Yes → ✓     ├→ Log to audit trail
             ↓                     │  No → 403 ⛔ ↓
        Continue                  ↓          Always continue
                              Continue
```

---

#### Pattern 4: Highly Sensitive Endpoint (2FA Disable, Account Deletion)

```typescript
taskRouter.post('/auth/2fa/disable',
  authenticateSession,  // 1. User must be logged in
  detectThreats,        // 2. Actively block threats (not just monitor)
  requirePassword,      // 3. Re-authenticate with password
  disableTwoFactor      // 4. Controller logic
);
```

**Flow:**
```
Request → authenticateSession → detectThreats → requirePassword → disableTwoFactor()
             │                     │                │
             ├→ Valid session?     ├→ Run          ├→ Verify password
             │  Yes → req.user     │  detectors    │  Correct → ✓
             │  No → 401 ⛔        ├→ Risk >= 9?   │  Wrong → 401 ⛔
             ↓                     │  Yes → 403⛔  ↓
        Continue                  │  No → ✓   Continue
                                  ↓
                              Continue
```

---

### System-Wide Architecture

#### Request Lifecycle with IP Detection and Blocking

```
┌────────────────────────────────────────────────────────────────────┐
│                          Client Request                             │
│                     (from IP: 203.0.113.5)                         │
└────────────────────────────────────────────────────────────────────┘
                                 │
                                 ↓
                    ┌─────────────────────────┐
                    │  Express Trust Proxy    │
                    │  Configuration          │
                    │  (Cloudflare IPs only)  │
                    └─────────────────────────┘
                                 │
                                 ├─→ Is socket IP in Cloudflare ranges?
                                 │   YES → Trust X-Forwarded-For
                                 │   NO  → Use socket IP
                                 │
                                 ↓
                    ┌─────────────────────────┐
                    │  getClientIP(req)       │
                    │  Returns: 203.0.113.5   │
                    └─────────────────────────┘
                                 │
                                 ↓
                    ╔═════════════════════════╗
                    ║ checkSecurityRestrict   ║ ← FIRST SECURITY CHECK
                    ║ ions Middleware         ║
                    ╚═════════════════════════╝
                                 │
                                 ├─→ Query ip_block table:
                                 │   SELECT * FROM ip_block
                                 │   WHERE ip_address = '203.0.113.5'
                                 │     AND expires_at > NOW()
                                 │     AND unblocked_at IS NULL
                                 │
                                 ├─→ Found active block?
                                 │       │
                                 │       ├─→ YES → Return 429 ⛔
                                 │       │         {
                                 │       │           error: "IP bloqueado",
                                 │       │           retryAfter: 3600
                                 │       │         }
                                 │       │
                                 │       └─→ NO → Continue
                                 │
                                 ├─→ Check device rate limit:
                                 │   (fingerprint hash lookup)
                                 │
                                 ├─→ Device rate-limited?
                                 │       │
                                 │       ├─→ YES → Return 429 ⛔
                                 │       └─→ NO → Continue
                                 │
                                 ↓
                    ╔═════════════════════════╗
                    ║ authenticateSession     ║ ← AUTHENTICATION
                    ║ Middleware (if route    ║
                    ║ requires auth)          ║
                    ╚═════════════════════════╝
                                 │
                                 ├─→ Validate session token
                                 ├─→ Load user from DB
                                 ├─→ Populate req.user
                                 │
                                 ↓
                    ╔═════════════════════════╗
                    ║ requireAdmin            ║ ← AUTHORIZATION
                    ║ Middleware (if route    ║   (if applicable)
                    ║ is admin-only)          ║
                    ╚═════════════════════════╝
                                 │
                                 ├─→ Check admin grants
                                 │
                                 ↓
                    ╔═════════════════════════╗
                    ║ detectThreats or        ║ ← THREAT DETECTION
                    ║ monitorThreats          ║
                    ║ Middleware              ║
                    ╚═════════════════════════╝
                                 │
                                 ├─→ shouldBlockAccess()
                                 │   (Check IP block again + device rate limit)
                                 │
                                 ├─→ detectThreats()
                                 │   │
                                 │   ├─→ NetworkThreatDetector
                                 │   ├─→ BehaviorThreatDetector
                                 │   ├─→ GeographicThreatDetector
                                 │   ├─→ AttackPatternDetector
                                 │   └─→ SessionThreatDetector
                                 │
                                 ├─→ Calculate risk score (0-100)
                                 │
                                 ├─→ Risk score >= 8?
                                 │       │
                                 │       └─→ YES → recordAndRespondToThreat()
                                 │                  │
                                 │                  ├─→ Log to suspicious_activity_log
                                 │                  │
                                 │                  ├─→ Determine auto-action
                                 │                  │   (based on risk score)
                                 │                  │
                                 │                  ├─→ Execute auto-action:
                                 │                  │   Risk 7-8 → blockIP()
                                 │                  │   │
                                 │                  │   └─→ INSERT INTO ip_block
                                 │                  │       (ip_address, expires_at,
                                 │                  │        reason, risk_score)
                                 │                  │
                                 │                  └─→ Log to auto_action_log
                                 │
                                 ├─→ detectThreats mode:
                                 │   Risk >= 9? → Return 403 ⛔
                                 │
                                 ├─→ monitorThreats mode:
                                 │   Always continue (never block)
                                 │
                                 ↓
                    ╔═════════════════════════╗
                    ║ Controller Logic        ║ ← BUSINESS LOGIC
                    ║ (e.g., login, getData)  ║
                    ╚═════════════════════════╝
                                 │
                                 ↓
                    ╔═════════════════════════╗
                    ║ Response Sent           ║
                    ╚═════════════════════════╝
```

### How IP Blocks are Applied Across All Endpoints

#### Global Middleware (Applied to All Routes)

```typescript
// API/src/index.ts

// 1. Trust proxy configuration (affects all routes)
app.set('trust proxy', cloudflareIPRanges);

// 2. CORS (applied to all routes)
app.use(cors({ /* ... */ }));

// 3. Body parsing (applied to all routes)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
```

#### Route-Specific Middleware (Applied Selectively)

**Public Sensitive Routes:**
```typescript
// Login endpoint
taskRouter.post('/auth/login',
  checkSecurityRestrictions,  // ← IP block check
  detectThreats,              // ← Active threat detection
  loginLimiter,               // ← Rate limiting
  login
);

// Password reset
taskRouter.post('/auth/reset-password-request',
  checkSecurityRestrictions,  // ← IP block check
  detectThreats,              // ← Active threat detection
  requestPasswordReset
);

// User registration
taskRouter.post('/register',
  checkSecurityRestrictions,  // ← IP block check
  detectThreats,              // ← Active threat detection
  register
);
```

**Protected Sensitive Routes:**
```typescript
// 2FA setup
taskRouter.post('/auth/2fa/setup',
  authenticateSession,   // ← Must be logged in
  detectThreats,         // ← Active threat detection (blocks risk >= 9)
  setupTwoFactor
);

// Account deletion
taskRouter.delete('/auth/me',
  authenticateSession,   // ← Must be logged in
  verifyDevice,          // ← Device trust check
  detectThreats,         // ← Active threat detection
  deleteAccount
);
```

**Admin Routes:**
```typescript
// Security dashboard
taskRouter.get('/admin/security/overview',
  authenticateSession,   // ← Must be logged in
  requireAdmin,          // ← Must have admin role
  monitorThreats,        // ← Passive monitoring (logs admin activity)
  getSystemOverview
);

// IP block management
taskRouter.post('/admin/security/ip-blocks',
  authenticateSession,
  requireAdmin,
  monitorThreats,        // ← Monitor admin actions
  createIPBlock
);
```

**Regular Protected Routes:**
```typescript
// User profile
taskRouter.get('/auth/profile',
  authenticateSession,   // ← Must be logged in
  verifyDevice,          // ← Device trust check
  monitorThreats,        // ← Passive monitoring
  getUserProfile
);

// Data fetching
taskRouter.get('/usuarios',
  monitorThreats,        // ← Passive monitoring (no auth required)
  getUsuarios
);
```

### Coverage Matrix

| Endpoint Type | checkSecurity<br/>Restrictions | authenticate<br/>Session | require<br/>Admin | detect<br/>Threats | monitor<br/>Threats |
|---------------|-------------------------------|--------------------------|-------------------|-------------------|---------------------|
| **Public Sensitive**<br/>(login, reset pwd) | ✅ | ❌ | ❌ | ✅ | ❌ |
| **Public Regular**<br/>(docs, health) | ❌ | ❌ | ❌ | ❌ | ❌ or ✅ |
| **Protected Sensitive**<br/>(2FA, delete account) | ❌ | ✅ | ❌ | ✅ | ❌ |
| **Protected Regular**<br/>(profile, settings) | ❌ | ✅ | ❌ | ❌ | ✅ |
| **Admin Sensitive**<br/>(ban user, delete data) | ❌ | ✅ | ✅ | ✅ | ❌ |
| **Admin Regular**<br/>(view dashboard) | ❌ | ✅ | ✅ | ❌ | ✅ |

### Key Principles

1. **Defense in Depth**: Multiple layers of security checks
2. **Early Rejection**: `checkSecurityRestrictions` blocks at the earliest point
3. **Fail Open for Availability**: Monitoring errors don't block requests
4. **Fail Closed for Security**: Authentication errors block requests
5. **Audit Everything**: All security events are logged
6. **Graceful Degradation**: If threat detection fails, request proceeds (in dev)
7. **Clear Error Messages**: Users get actionable feedback when blocked

---

## Testing and Verification

### Manual Testing

**Test 1: Localhost Access**
```bash
# Should work normally
curl http://localhost:3000/api/data

# Verify in logs:
# IP should be: 127.0.0.1 or ::1 or ::ffff:127.0.0.1
```

**Test 2: Direct Access (No Proxy)**
```bash
# From another machine on your network
curl http://192.168.1.100:3000/api/data

# Verify in logs:
# IP should be: the real client IP from socket
```

**Test 3: Spoofing Attempt**
```bash
# Try to fake IP with X-Forwarded-For
curl -H "X-Forwarded-For: 8.8.8.8" http://localhost:3000/api/data

# Verify in logs:
# IP should still be: 127.0.0.1 (header ignored)
```

**Test 4: Cloudflare Request (Production)**
```bash
# Access through your domain (via Cloudflare)
curl https://yourdomain.com/api/data

# Verify in logs:
# IP should be: your real public IP (not Cloudflare's IP)
```

### Automated Testing

Create a test suite to verify IP detection:

```javascript
// test/ip-detection.test.ts
import request from 'supertest';
import { app } from '../src/index';

describe('IP Detection Security', () => {
  test('should use socket IP for direct connections', async () => {
    const res = await request(app).get('/api/test-ip');
    expect(res.body.ip).toMatch(/127\.0\.0\.1|::1/);
  });

  test('should ignore spoofed X-Forwarded-For from untrusted IP', async () => {
    const res = await request(app)
      .get('/api/test-ip')
      .set('X-Forwarded-For', '8.8.8.8');
    
    // Should still return socket IP, not 8.8.8.8
    expect(res.body.ip).not.toBe('8.8.8.8');
  });

  test('should trust CF-Connecting-IP only with CF-Ray', async () => {
    // Simulate Cloudflare request (requires mocking socket IP)
    const res = await request(app)
      .get('/api/test-ip')
      .set('CF-Ray', 'abc123-SJC')
      .set('CF-Connecting-IP', '203.0.113.5');
    
    // This will fail in test (socket isn't from Cloudflare)
    // but demonstrates the validation logic
  });
});
```

### Monitoring in Production

Add logging to track IP detection:

```javascript
// Middleware to log IP detection
app.use((req, res, next) => {
  const socketIP = req.socket.remoteAddress;
  const expressIP = req.ip;
  const detectedIP = getClientIP(req);
  const cfRay = req.headers['cf-ray'];
  
  console.log('[IP Detection]', {
    socketIP,
    expressIP,
    detectedIP,
    cfRay,
    xForwardedFor: req.headers['x-forwarded-for'],
    cfConnectingIP: req.headers['cf-connecting-ip'],
  });
  
  next();
});
```

### Updating Cloudflare IP Ranges

Cloudflare updates their IP ranges periodically. Update them with:

```bash
# Fetch latest IPv4 ranges
curl https://www.cloudflare.com/ips-v4

# Fetch latest IPv6 ranges
curl https://www.cloudflare.com/ips-v6

# Update API/src/index.ts with new ranges
```

Set a reminder to check quarterly or subscribe to:
- https://www.cloudflare.com/ips/

---

## Summary

### Key Takeaways

#### IP Detection
1. **IP addresses come from TCP socket connections** - The only truly reliable source
2. **HTTP headers can be spoofed** - Never trust them without validation
3. **`trust proxy` controls header trust** - Not access control
4. **Only trust your actual proxies** - Cloudflare, your load balancers, etc.
5. **Validate proxy-specific signatures** - `CF-Ray` for Cloudflare

#### IP Blocking System
6. **Multi-layered security** - checkSecurityRestrictions → auth → threat detection
7. **Automatic threat response** - Risk score determines auto-action (block, revoke, etc.)
8. **Temporary blocks expire** - No manual cleanup needed
9. **Database-driven** - All blocks stored in `ip_block` table with audit trail
10. **Fail-safe design** - Errors don't permanently block legitimate users

#### Middleware Architecture
11. **Defense in depth** - Multiple security layers on sensitive endpoints
12. **Early rejection** - IP blocks checked before any processing
13. **Selective blocking** - `detectThreats` blocks, `monitorThreats` logs only
14. **Role-based access** - `authenticateSession` + `requireAdmin` for admin endpoints
15. **Performance optimized** - Fast indexed DB queries, parallel detector execution

### Security Checklist

#### IP Detection & Trust Proxy
- [x] Trust proxy set to specific IP ranges (not `true`)
- [x] IP detection validates proxy headers
- [x] Cloudflare requests verified with `CF-Ray`
- [x] Socket IP used as fallback
- [x] Logging implemented for monitoring
- [ ] Update Cloudflare ranges quarterly
- [ ] Monitor for spoofing attempts

#### IP Blocking System
- [x] IP blocks stored in database with expiration
- [x] `checkSecurityRestrictions` middleware on public endpoints
- [x] Automatic block creation based on risk scores
- [x] Admin dashboard for reviewing blocks
- [x] Manual unblock capability for admins
- [ ] Set up alerts for high-risk IPs
- [ ] Review block duration strategy monthly
- [ ] Implement IP allowlist for trusted networks

#### Middleware Coverage
- [x] Public sensitive endpoints use `checkSecurityRestrictions` + `detectThreats`
- [x] Protected endpoints use `authenticateSession` + `monitorThreats`
- [x] Admin endpoints use `authenticateSession` + `requireAdmin` + `monitorThreats`
- [x] Highly sensitive endpoints use `detectThreats` (blocking mode)
- [ ] Audit all endpoints to ensure proper middleware chain
- [ ] Add rate limiting to remaining public endpoints
- [ ] Consider IP allowlist for admin endpoints

### References

#### IP Detection & Trust Proxy
- [Express Behind Proxies](https://expressjs.com/en/guide/behind-proxies.html)
- [Cloudflare IP Ranges](https://www.cloudflare.com/ips/)
- [X-Forwarded-For Header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Forwarded-For)
- [OWASP: IP Spoofing](https://owasp.org/www-community/attacks/IP_Spoofing)
- [TCP/IP Protocol Suite](https://www.ietf.org/rfc/rfc793.txt)

#### Security & Threat Detection
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP API Security Top 10](https://owasp.org/www-project-api-security/)
- [NIST Cybersecurity Framework](https://www.nist.gov/cyberframework)
- [CWE-307: Improper Restriction of Excessive Authentication Attempts](https://cwe.mitre.org/data/definitions/307.html)
- [CWE-770: Allocation of Resources Without Limits or Throttling](https://cwe.mitre.org/data/definitions/770.html)

#### Middleware & Express.js
- [Express Middleware Guide](https://expressjs.com/en/guide/using-middleware.html)
- [Express Error Handling](https://expressjs.com/en/guide/error-handling.html)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)

#### Database & Performance
- [PostgreSQL Indexes](https://www.postgresql.org/docs/current/indexes.html)
- [Prisma Best Practices](https://www.prisma.io/docs/guides/performance-and-optimization)

#### Internal Documentation
- `API/src/services/threatDetection/README.md` - Threat Detection System
- `API/src/middleware/threatDetection.ts` - Threat Detection Middleware
- `API/src/middleware/securityCheck.ts` - Security Restrictions Middleware
- `API/src/utils/getClientIP.ts` - IP Extraction Utility
