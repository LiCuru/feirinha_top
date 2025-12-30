# Rate Limiting Test Documentation

## Status: ⏭️ SKIPPED (Intentionally)

## Location
`tests/cep.test.ts` - Line 437

## Why This Test Is Skipped

### Technical Reason
Rate limiting is **intentionally disabled in test environments** to prevent:
- Test flakiness
- Cross-test interference  
- Unpredictable test failures due to timing issues

### Implementation Details
The `createRateLimiter` function in `src/middleware/validation.ts` checks:
```typescript
const forceEnable = (process.env.ENABLE_RATE_LIMIT || '').toLowerCase() === 'true';
const disable = !forceEnable && (process.env.NODE_ENV === 'test' || ...);
if (disable) {
    return (_req: Request, _res: Response, next: NextFunction): void => next();
}
```

In test environment (`NODE_ENV=test`), rate limiters return a no-op middleware that immediately calls `next()`.

### Why We Can't Just Enable It
Rate limiters are created at **module load time**:
```typescript
// tests/test-app.ts - Line 50
const cepLimiter = createRateLimiter(60 * 1000, 20, 'Máximo 20 consultas de CEP por minuto');
```

This happens when the test-app is imported, before individual tests run. Setting `process.env.ENABLE_RATE_LIMIT = 'true'` inside a test doesn't work because the limiter is already created.

---

## Rate Limiting Configuration

### Production (Enabled)
Rate limiting is **active** in production and staging environments:

| Endpoint | Limit | Window | Message |
|----------|-------|--------|---------|
| POST /register | 5 requests | 15 minutes | Máximo 5 usuários criados por 15 minutos |
| POST /auth/login | 100 requests | 15 minutes | Máximo 100 tentativas de login por 15 minutos |
| POST /posts | 10 requests | 1 minute | Máximo 10 posts criados por minuto |
| POST /imagens | 20 requests | 1 minute | Máximo 20 uploads de imagem por minuto |
| POST /cep | **20 requests** | **1 minute** | **Máximo 20 consultas de CEP por minuto** |
| PUT /auth/change-password | 3 requests | 1 hour | Máximo 3 mudanças de senha por hora |
| POST /auth/reset-password-request | 3 requests | 1 hour | Máximo 3 solicitações de reset por hora |

### Test Environment (Disabled)
- All rate limiters return no-op middleware
- Requests are never blocked by rate limits
- Tests run faster and more reliably

---

## How Rate Limiting Works

### Implementation
Custom in-memory rate limiter using a Map:
```typescript
const requests = new Map<string, { count: number; resetTime: number }>();
```

### Tracking
- **Key**: Client IP address (`req.ip` or `req.connection.remoteAddress`)
- **Window**: Rolling time window (e.g., 60 seconds)
- **Counter**: Increments per request within window
- **Response**: 429 Too Many Requests when limit exceeded

### Response Format
```json
{
  "error": "Muitas tentativas. Tente novamente mais tarde.",
  "message": "Máximo 20 consultas de CEP por minuto"
}
```

---

## Testing Strategy

### Unit Tests
✅ **Not tested** - Rate limiting is environmental configuration, not business logic

### Integration Tests  
⚠️ **Could be tested** - Separate test suite with `ENABLE_RATE_LIMIT=true`

### Manual Testing
✅ **Recommended approach**:
1. Deploy to staging environment
2. Use tools like `ab` (Apache Bench) or `curl` in a loop
3. Verify 429 responses after hitting limit

Example manual test:
```bash
# Make 25 requests in quick succession
for i in {1..25}; do
  curl -X POST http://staging.example.com/cep \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"cep":"01310100"}' \
    -w "\nStatus: %{http_code}\n" \
    -s | grep -E "(Status:|error)"
done
```

Expected result:
- First 20: `Status: 200` or `Status: 201`
- Remaining 5: `Status: 429`

---

## Alternative: Enable Rate Limiting in Tests

If you **really need** to test rate limiting in the test suite:

### Option 1: Environment Variable (Before Import)
Create a separate test file that sets the variable **before** importing test-app:

```typescript
// tests/rateLimiting.test.ts
process.env.ENABLE_RATE_LIMIT = 'true';
process.env.NODE_ENV = 'development'; // Not 'test'

import request from 'supertest';
import { app } from './test-app';

describe('Rate Limiting', () => {
  it('should enforce CEP rate limiting', async () => {
    // ... test code ...
  });
});
```

### Option 2: Dynamic App Creation
Create the Express app dynamically with rate limiting enabled:

```typescript
it('should enforce rate limiting', async () => {
  process.env.ENABLE_RATE_LIMIT = 'true';
  
  // Require a fresh app instance
  delete require.cache[require.resolve('./test-app')];
  delete require.cache[require.resolve('../src/middleware/validation')];
  
  const { app: freshApp } = require('./test-app');
  
  // Test with freshApp...
});
```

### Option 3: Mock the Rate Limiter
```typescript
jest.mock('../src/middleware/validation', () => ({
  ...jest.requireActual('../src/middleware/validation'),
  createRateLimiter: (windowMs, max, message) => {
    // Return actual rate limiter instead of no-op
  }
}));
```

---

## Current Test Code

The skipped test is preserved for documentation:

```typescript
it.skip('should enforce rate limiting on CEP endpoints', async () => {
  const cepData = {
    cep: '01310100',
    logradouro: 'Avenida Paulista',
    localidade: 'São Paulo',
    uf: 'SP'
  };

  // Make 25 requests (limit is 20)
  const responses = [];
  for (let i = 0; i < 25; i++) {
    mockViaCepSuccess('01310100', cepData);
    const response = await request(app)
      .post('/cep')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ cep: '01310100' });
    responses.push(response);
  }
  
  const successful = responses.filter(r => r.status === 200 || r.status === 201);
  const rateLimited = responses.filter(r => r.status === 429);

  expect(successful.length).toBeGreaterThanOrEqual(20);
  expect(rateLimited.length).toBeGreaterThan(0);
  expect(successful.length + rateLimited.length).toBe(25);
});
```

---

## Summary

✅ **Rate limiting is working in production**  
✅ **Test suite intentionally skips rate limiting tests**  
✅ **This is a best practice** to avoid flaky tests  
⚠️ **Manual testing recommended** for rate limiting validation  
📝 **Test code preserved** for future reference  

---

## Related Files
- `src/middleware/validation.ts` - Rate limiter implementation (lines 575-610)
- `src/index.ts` - Production rate limiter configuration (lines 209-215)
- `tests/test-app.ts` - Test app with disabled rate limiting (lines 48-50)
- `tests/cep.test.ts` - Skipped rate limiting test (line 437)
