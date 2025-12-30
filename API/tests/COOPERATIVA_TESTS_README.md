# Cooperativa Endpoint Tests

## Overview
Comprehensive test suite for the cooperativa creation and retrieval endpoints with admin-only authorization.

## Test File
- **Location**: `tests/cooperativa.test.ts`
- **Endpoints Tested**: 
  - `POST /cooperativas` (admin only)
  - `GET /cooperativas/:id` (public)

## Test Coverage

### 1. Authorization Tests (POST /cooperativas)
- ✅ Rejects unauthenticated requests (401)
- ✅ Rejects non-admin users (403)
- ✅ Allows admin users to create cooperativas (201)

### 2. Validation Tests
- ✅ Rejects missing `cooperativa_nome` (400)
- ✅ Rejects nome too short (< 2 characters)
- ✅ Rejects nome too long (> 200 characters)
- ✅ Rejects descricao too long (> 1000 characters)
- ✅ Accepts valid nome only (no description)
- ✅ Accepts valid nome and descricao

### 3. Username Slug Generation
- ✅ Generates slug from nome correctly
- ✅ Handles accents and special characters
- ✅ Rejects duplicate username_slug

### 4. Temporal Tables
- ✅ Creates entry in `cooperativa_nome` table
- ✅ Creates entry in `cooperativa_descricao` table (when provided)
- ✅ Skips `cooperativa_descricao` entry (when not provided)
- ✅ Sets `modification_type` to 'create'
- ✅ Tracks `modified_by` correctly

### 5. Ownership Tracking
- ✅ Sets `created_by` to admin user ID
- ✅ Sets `created_at` timestamp

### 6. Rate Limiting
- ✅ Enforces 5 cooperativas per hour limit (429)

### 7. GET Endpoint Tests (GET /cooperativas/:id)
- ✅ Returns cooperativa by ID (public access)
- ✅ Returns 404 for non-existent cooperativa
- ✅ Returns 400 for invalid ID format
- ✅ Includes all fields (created_by, created_at, nome, descricao)
- ✅ Works without authentication

### 8. Transaction Safety
- ✅ Rollbacks all changes on validation failure
- ✅ Ensures data consistency

## Running the Tests

### Run All Tests
```bash
npm test
```

### Run Only Cooperativa Tests
```bash
npm test cooperativa.test.ts
```

### Run with Watch Mode
```bash
npm test -- --watch cooperativa.test.ts
```

### Run with Coverage
```bash
npm test -- --coverage cooperativa.test.ts
```

## Test Setup

### Prerequisites
1. Database must have the cooperativa temporal tables
2. `usuario.role` field must exist
3. Test database must be accessible

### Admin User Creation
The test suite automatically:
1. Creates an admin user with `role = 'admin'`
2. Creates a regular user with default role
3. Generates authentication tokens for both

### Database Cleanup
- **Before each test**: Database is cleared and seeded with fresh data
- **After each test**: All cooperativa-related tables are cleaned up

## Test Data Structure

### Admin User
```typescript
{
  email: 'admin@test.com',
  senha: 'AdminPassword123!',
  role: 'admin',
  email_validado: true
}
```

### Sample Cooperativa
```typescript
{
  cooperativa_nome: 'Test Cooperativa',
  cooperativa_descricao: 'Test description'
}
```

## Expected Test Results

All tests should pass with:
- **Total Tests**: ~25 tests
- **Duration**: < 10 seconds
- **Coverage**: > 90% for cooperativa files

## Troubleshooting

### Error: "relation cooperativa_nome does not exist"
**Solution**: Run the migration
```bash
psql -U postgres -d test_db -f API/banco_de_dados/MIGRATION_add_cooperativa_and_role.sql
```

### Error: "column role does not exist"
**Solution**: The test setup includes automatic schema updates via `ensureSchema()`
If this fails, manually run:
```sql
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'user';
```

### Error: "403 Forbidden" when creating cooperativa
**Solution**: Check that the admin user has `role = 'admin'` in the database

### Rate Limiting Failures
**Solution**: Rate limits are per-user. If tests are flaky, check that:
1. Database is cleared between tests
2. New sessions are created for each test

## Integration with CI/CD

### GitHub Actions Example
```yaml
- name: Run Cooperativa Tests
  run: |
    npm run test:cooperativa
  env:
    DATABASE_URL: ${{ secrets.TEST_DATABASE_URL }}
    NODE_ENV: test
```

### Required Environment Variables
- `DATABASE_URL`: Test database connection string
- `NODE_ENV`: Should be set to `'test'`

## Related Files

### Source Files
- `src/controllers/cooperativa.controllers.ts`
- `src/services/cooperativaService.ts`
- `src/middleware/adminAuth.ts`

### Migration Files
- `banco_de_dados/MIGRATION_add_cooperativa_and_role.sql`

### Documentation
- `COOPERATIVA_ENDPOINT_IMPLEMENTATION.md`
- `COOPERATIVA_ENDPOINT_EXAMPLES.md`

## Test Maintenance

### Adding New Tests
1. Add test case to appropriate `describe` block
2. Follow existing test structure
3. Use `authTokenAdmin` for admin requests
4. Use `authTokenUser` for regular user requests
5. Clean up any created data in `afterEach`

### Updating Tests After Schema Changes
1. Update `ensureSchema()` in `tests/setup.ts`
2. Update `clearDatabase()` to include new tables
3. Regenerate Prisma client: `npx prisma generate`
4. Run tests to verify

## Notes

- Tests use in-memory or separate test database
- Admin authorization is enforced at middleware level
- Rate limiting is user-based (not IP-based in tests)
- Temporal tables maintain full audit trail
- All tests are idempotent and can run in any order
