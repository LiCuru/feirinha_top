# Username Slug URL-Safe Implementation

## Overview
Implemented URL-safe username slugs for the `usuario.username_slug` field to ensure usernames can be safely used in URLs.

## Changes Made

### 1. Slug Sanitization Function
Added `sanitizeSlug()` function in `src/middleware/validation.ts`:
- Converts to lowercase
- Removes accents/diacritics (e.g., João → joao)
- Replaces spaces and underscores with hyphens
- Allows only: `a-z`, `0-9`, and `-`
- Removes consecutive hyphens
- Trims leading/trailing hyphens

**Examples:**
- `"Test User"` → `"test-user"`
- `"João da Silva"` → `"joao-da-silva"`
- `"User@123"` → `"user123"`
- `"  Spaced  Out  "` → `"spaced-out"`

### 2. Controller Updates
Updated `src/controllers/usuarios.controllers.ts`:
- Imports `sanitizeSlug` function
- Converts `nome` input to URL-safe slug before creating user
- Validates minimum length (2 characters) after sanitization
- Returns error if slug is empty or too short

### 3. Database Constraints
Updated SQL files with CHECK constraints:
- **File:** `banco_de_dados/criacao_das_tabelas.sql`
- **File:** `banco_de_dados/tabelas_para_diagramas.sql`
- **Constraint:** `username_slug ~ '^[a-z0-9-]+$'` (regex pattern)
- **Minimum length:** 2 characters
- **Documentation:** Added column comment explaining format

### 4. Test Updates
Updated test files to expect slugified usernames:
- `tests/setup.ts`: Test users created with slugs `"test-user"` and `"test-user-2"`
- `tests/users.test.ts`: Tests expect slugified versions of usernames

## Validation Rules

### Allowed Characters
- Lowercase letters: `a-z`
- Numbers: `0-9`
- Hyphens: `-`

### Constraints
- Minimum length: 2 characters
- Cannot start or end with hyphen
- No consecutive hyphens
- No uppercase letters
- No spaces or special characters

## API Behavior

### Creating Users
```javascript
// Request
POST /usuarios
{
  "nome": "Test User",
  "email": "test@example.com",
  "senha": "Password123@"
}

// Response
{
  "message": "Usuario criado com sucesso",
  "usuario": {
    "id": "...",
    "nome": "test-user",  // Slugified
    "email": "test@example.com"
  }
}
```

### Invalid Slugs
Names that produce invalid slugs are rejected:
```javascript
// Request with special characters only
POST /usuarios
{
  "nome": "!@#$%",  // Would produce empty slug
  "email": "test@example.com",
  "senha": "Password123@"
}

// Response: 400 Bad Request
{
  "error": "Nome inválido para criar username",
  "details": ["Nome deve conter pelo menos 2 caracteres alfanuméricos"]
}
```

## Test Results
All 14 tests passing (100%):
- ✅ User creation with slug conversion
- ✅ URL-safe character validation
- ✅ Minimum length enforcement
- ✅ Special character handling
- ✅ All existing user management tests

## Migration Notes
If applying to existing database with non-URL-safe slugs:
1. Backup existing `username_slug` values
2. Run slug sanitization on existing data
3. Update records before applying constraint
4. Apply new CHECK constraint

Example migration query:
```sql
-- Backup
CREATE TABLE usuario_slug_backup AS 
SELECT id, username_slug FROM usuario WHERE username_slug IS NOT NULL;

-- Update existing slugs (would need custom function)
-- Then apply constraint from criacao_das_tabelas.sql
```

## Related Files
- `src/middleware/validation.ts` - Slug sanitization function
- `src/controllers/usuarios.controllers.ts` - Controller logic
- `banco_de_dados/criacao_das_tabelas.sql` - Table definition with constraint
- `banco_de_dados/tabelas_para_diagramas.sql` - Diagram documentation
- `tests/setup.ts` - Test data setup
- `tests/users.test.ts` - User endpoint tests
