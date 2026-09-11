# IP Spoofing Detection - Testing Guide

> Revisado em 2026-09-11: risco 8 (escala 0–10), IPs privados (LAN/Docker/túnel) são proxies confiáveis e não disparam a detecção — teste sempre a partir de um IP público —, e no painel a aba é "Logs de Atividades Suspeitas".

## Overview

The IP spoofing detection system logs attempts by clients to fake their IP address using proxy headers (`X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP`) when those requests don't come from trusted proxy servers (Cloudflare).

## Automated Unit Tests

Unit tests verify the detection logic without requiring actual HTTP requests:

```bash
cd API
npm test -- ipSpoofingDetection.test.ts
```

**Test Coverage:**
- ✅ CIDR range matching for Cloudflare IPs
- ✅ Localhost IP trust validation
- ✅ Detection of spoofed headers from untrusted IPs
- ✅ Database logging of spoofing attempts
- ✅ Error handling

## Manual Testing

### Limitation

Automated integration tests using `supertest` cannot simulate IP spoofing because all requests originate from `localhost` (127.0.0.1), which is trusted by design.

To test IP spoofing detection, you must make **real HTTP requests** from a non-localhost IP.

### Test Scenarios

#### Scenario 1: Detect X-Forwarded-For Spoofing

**From a remote machine or VPS:**

```bash
# Try to spoof IP using X-Forwarded-For
curl -H "X-Forwarded-For: 8.8.8.8" \
     -H "User-Agent: SpoofingBot/1.0" \
     http://your-server.com:3000/usuarios
```

**Expected Result:**
1. Request succeeds (returns 200)
2. Entry created in `suspicious_activity_log` table:
   ```sql
   SELECT * FROM suspicious_activity_log 
   WHERE reason LIKE '%IP spoofing%' 
   ORDER BY created_at DESC LIMIT 1;
   ```
3. Log shows:
   - `risk_score`: 8
   - `reason`: Contains "X-Forwarded-For" and "8.8.8.8"
   - `device_detail_id`: NULL (if device not registered) or device ID
   - `created_at`: Recent timestamp

#### Scenario 2: Detect X-Real-IP Spoofing

```bash
curl -H "X-Real-IP: 1.1.1.1" \
     -H "User-Agent: MaliciousClient/1.0" \
     http://your-server.com:3000/usuarios
```

**Expected:** Similar to Scenario 1, but reason contains "X-Real-IP"

#### Scenario 3: Detect CF-Connecting-IP Spoofing (Without CF-Ray)

```bash
curl -H "CF-Connecting-IP: 9.9.9.9" \
     -H "User-Agent: FakeCloudflare/1.0" \
     http://your-server.com:3000/usuarios
```

**Expected:** Reason contains "CF-Connecting-IP"

#### Scenario 4: Multiple Spoofed Headers

```bash
curl -H "X-Forwarded-For: 8.8.8.8" \
     -H "X-Real-IP: 1.1.1.1" \
     -H "CF-Connecting-IP: 9.9.9.9" \
     http://your-server.com:3000/usuarios
```

**Expected:** Reason contains all three header names

#### Scenario 5: Legitimate Request (No Spoofing)

```bash
# Normal request without proxy headers
curl -H "User-Agent: LegitClient/1.0" \
     http://your-server.com:3000/usuarios
```

**Expected:** No entry in `suspicious_activity_log` for IP spoofing

#### Scenario 6: Request Through Cloudflare (Production)

When your API is behind Cloudflare:

```bash
# Access via domain (Cloudflare proxy)
curl https://yourdomain.com/usuarios
```

**Expected:**
- No spoofing detected (Cloudflare is trusted)
- `CF-Connecting-IP` header is trusted and used for real IP

### Verification Queries

#### Check Recent Spoofing Attempts

```sql
SELECT 
  id,
  device_detail_id,
  risk_score,
  reason,
  created_at
FROM suspicious_activity_log
WHERE reason LIKE '%IP spoofing%'
ORDER BY created_at DESC
LIMIT 10;
```

#### Get Spoofing Statistics

```sql
SELECT 
  DATE(created_at) as date,
  COUNT(*) as attempts,
  COUNT(DISTINCT device_detail_id) as unique_devices
FROM suspicious_activity_log
WHERE reason LIKE '%IP spoofing%'
  AND created_at > NOW() - INTERVAL '7 days'
GROUP BY DATE(created_at)
ORDER BY date DESC;
```

#### Find Most Common Spoofed IPs

```sql
SELECT 
  reason,
  COUNT(*) as count
FROM suspicious_activity_log
WHERE reason LIKE '%IP spoofing%'
GROUP BY reason
ORDER BY count DESC
LIMIT 10;
```

## Testing in Development

### Using Docker

If your API runs in Docker, you can test from host machine:

```bash
# From host machine
curl -H "X-Forwarded-For: 8.8.8.8" \
     http://localhost:3000/usuarios
```

**Note:** This will NOT trigger detection: localhost and private ranges (Docker bridge, LAN, tunnel peers — `PRIVATE_IP_RANGES` in `getClientIP.ts`) are trusted proxies. You need a request whose socket peer is a public, non-Cloudflare IP.

### Using ngrok or Localtunnel

Expose your local server to the internet:

```bash
# Terminal 1: Start your API
npm run dev

# Terminal 2: Expose with ngrok
ngrok http 3000
```

Then make requests from a different machine/network using the ngrok URL.

## Monitoring in Production

### Real-time Log Monitoring

```bash
# Watch for spoofing attempts
docker compose logs -f api | grep "IPSpoofing"
```

### Dashboard Query (Admin Only)

Open the Security Dashboard (frontend, grant `seguranca/visualizar` or `gerenciar`), tab **⚠️ Logs de Atividades Suspeitas**; the API behind it is:
```
GET /admin/security/suspicious-activity-logs?reason=IP%20spoofing
```

Filter by:
- Reason: "IP spoofing"
- Risk Score: >= 8
- Date Range: Last 7 days

## Expected Behavior

### What IS Detected

✅ Direct requests with proxy headers from non-Cloudflare IPs  
✅ Attempts to fake `CF-Connecting-IP` without `CF-Ray`  
✅ Multiple spoofed headers in single request  
✅ Spoofing from known malicious IPs

### What is NOT Detected

❌ Requests from localhost (trusted)  
❌ Requests from private/LAN/Docker IPs (trusted)  
❌ Requests from Cloudflare servers (trusted)  
❌ Legitimate proxy headers from trusted sources  
❌ Requests without any proxy headers

## Security Considerations

1. **Non-blocking**: Spoofing detection logs but doesn't block requests
2. **Privacy**: No sensitive data is logged (only IP and headers)
3. **Performance**: Detection adds <5ms to request processing
4. **False Positives**: Rare, but can occur with legitimate corporate proxies

## Troubleshooting

### No Logs Created

**Check:**
1. Is middleware registered? (`grep detectAndLogIPSpoofing API/src/index.ts`)
2. Is Prisma client up-to-date? (`npx prisma generate`)
3. Is request coming from non-localhost IP?
4. Are Docker containers rebuilt? (`docker compose up --build`)

### Logs Not Visible in Dashboard

**Check:**
1. Database schema updated? (run migration if needed)
2. Security Dashboard service includes new fields?
3. Admin user has proper permissions?

### Too Many False Positives

**Adjust Trust Proxy:**
```typescript
// The detector uses isTrustedProxy() in src/utils/getClientIP.ts
// (localhost + PRIVATE_IP_RANGES + CLOUDFLARE_IP_RANGES), not app.set('trust proxy').
// Private ranges are already trusted; add a public corporate proxy range there if needed.
```

## Further Reading

- [IP_DETECTION_AND_TRUST_PROXY.md](./IP_DETECTION_AND_TRUST_PROXY.md) - Comprehensive security documentation
- [Express Behind Proxies](https://expressjs.com/en/guide/behind-proxies.html)
- [OWASP IP Spoofing](https://owasp.org/www-community/attacks/IP_Spoofing)
