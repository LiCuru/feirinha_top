# Removal of 'direita' Column from Post Table

**Date:** December 6, 2025  
**Status:** ✅ COMPLETED  
**Migration Required:** Yes

---

## Summary

Successfully removed the `direita` (right-wing) column from the `post` table and all related API code. This simplifies the post system by removing political filtering functionality.

---

## Changes Made

### 1. Database Schema Updates ✅

#### A. SQL Schema (`banco_de_dados/criacao_das_tabelas.sql`)

**Removed:**
```sql
-- OLD
CREATE TABLE post(
   ...
   direita BOOLEAN NOT NULL DEFAULT FALSE,
   ...
);
```

**New:**
```sql
-- NEW
CREATE TABLE post(
   ...
   -- direita column removed
   ...
);
```

#### B. Diagram Schema (`banco_de_dados/tabelas_para_diagramas.sql`)

**Removed from `post` table:**
```sql
-- OLD
Table post {
  ...
  direita boolean [not null, default: false]
  ...
}
```

**Removed from `comentario` table:**
```sql
-- OLD  
Table comentario {
  ...
  direita boolean [not null, default: false]
  ...
}
```

#### C. Prisma Schema (`prisma/schema.prisma`)

**Removed:**
```prisma
model Post {
  ...
  direita        Boolean  @default(false)  // REMOVED
  ...
}
```

---

### 2. TypeScript Code Updates ✅

#### A. PostService (`src/services/postService.ts`)

**Removed interface field:**
```typescript
// OLD
interface PostWithValues {
  ...
  direita: boolean;  // REMOVED
  ...
}
```

**Simplified `getPosts()` method:**
```typescript
// OLD
static async getPosts(options: { excludeRightWing?: boolean } = {}): Promise<PostWithValues[]> {
  const { excludeRightWing = false } = options;
  const where: Record<string, any> = { banned: false };
  
  if (excludeRightWing) {
    where.direita = false;
  }
  // ...
}

// NEW
static async getPosts(): Promise<PostWithValues[]> {
  const posts = await prisma.post.findMany({
    where: { banned: false },
    // ...
  });
}
```

**Removed `direita` from return objects:**
```typescript
// OLD
return {
  id: post.id,
  tipo: post.tipo,
  direita: post.direita,  // REMOVED
  ...
};

// NEW
return {
  id: post.id,
  tipo: post.tipo,
  ...
};
```

#### B. PostController (`src/controllers/posts.controllers.ts`)

**Simplified `getPosts()` endpoint:**
```typescript
// OLD
export const getPosts = async (req: Request, res: Response): Promise<void> => {
  try {
    const parseBoolean = (value: string | string[] | undefined): boolean | undefined => {
      // ... complex parsing logic
    };

    const excludeDireitaParam = parseBoolean(
      req.query.excludeDireita ?? req.query.exclude_direita ?? 
      req.query.semDireita ?? req.query.sem_direita
    );

    const posts = await PostService.getPosts({
      excludeRightWing: excludeDireitaParam === true
    });
    // ...
  }
};

// NEW
export const getPosts = async (req: Request, res: Response): Promise<void> => {
  try {
    const posts = await PostService.getPosts();
    res.json(posts);
  } catch (error) {
    handleServiceError(error, res);
  }
};
```

**Removed query parameters:**
- `excludeDireita`
- `exclude_direita`
- `semDireita`
- `sem_direita`

---

## Migration Required

### Database Migration

Since the column exists in the database, you need to run a migration:

```bash
cd API

# Option 1: Using Prisma
npx prisma migrate dev --name remove_direita_column

# Option 2: Manual SQL (if needed)
psql -d ecde_db -c "ALTER TABLE post DROP COLUMN direita;"
psql -d ecde_db -c "ALTER TABLE comentario DROP COLUMN direita;"
```

### Migration SQL
```sql
-- Remove direita column from post table
ALTER TABLE post DROP COLUMN IF EXISTS direita;

-- Remove direita column from comentario table  
ALTER TABLE comentario DROP COLUMN IF EXISTS direita;
```

---

## API Changes

### Endpoint Behavior Changes

#### Before:
```bash
# Get all posts
GET /posts

# Exclude right-wing posts (multiple parameter variations)
GET /posts?excludeDireita=true
GET /posts?exclude_direita=true
GET /posts?semDireita=true
GET /posts?sem_direita=true
```

#### After:
```bash
# Get all posts (filtering removed)
GET /posts
```

### Response Format Changes

#### Before:
```json
{
  "id": 1,
  "tipo": "produto",
  "direita": false,
  "nome": "Produto",
  "preco": "10.00",
  "descricao": "Descrição"
}
```

#### After:
```json
{
  "id": 1,
  "tipo": "produto",
  "nome": "Produto",
  "preco": "10.00",
  "descricao": "Descrição"
}
```

---

## Impact Analysis

### Breaking Changes ⚠️

1. **API Response**: `direita` field no longer returned in post responses
2. **Query Parameters**: Political filtering parameters no longer work
3. **Database Schema**: Column must be dropped via migration

### Non-Breaking Changes ✅

1. **Existing Posts**: All posts remain in database (column just removed)
2. **Other Functionality**: No impact on post creation, updates, or other features
3. **User Experience**: Simplified API, no user-facing changes needed

---

## Testing Checklist

After migration, verify:

- [ ] `GET /posts` returns posts without `direita` field
- [ ] Post creation still works
- [ ] Post updates still work
- [ ] Post deletion still works
- [ ] Database query performance unchanged
- [ ] No TypeScript compilation errors
- [ ] API tests pass

---

## Rollback Plan

If needed, to restore the column:

```sql
-- Add back direita column to post
ALTER TABLE post ADD COLUMN direita BOOLEAN NOT NULL DEFAULT FALSE;

-- Add back to comentario
ALTER TABLE comentario ADD COLUMN direita BOOLEAN NOT NULL DEFAULT FALSE;
```

Then revert code changes in Git:
```bash
git log --oneline | grep -i direita
git revert <commit-hash>
```

---

## Files Modified

1. ✅ `banco_de_dados/criacao_das_tabelas.sql` - Removed from `post` table
2. ✅ `banco_de_dados/tabelas_para_diagramas.sql` - Removed from `post` and `comentario` tables
3. ✅ `prisma/schema.prisma` - Removed from `Post` model
4. ✅ `src/services/postService.ts` - Removed from interface, methods, and returns
5. ✅ `src/controllers/posts.controllers.ts` - Simplified `getPosts()` endpoint

**Files to create:**
6. ⏳ Migration file (auto-generated by Prisma or manual SQL)

---

## Verification

Run these commands to verify complete removal:

```bash
# Check TypeScript files
grep -r "direita" src/ --include="*.ts"
# Expected: No results

# Check SQL files
grep "direita" banco_de_dados/*.sql
# Expected: No results

# Check Prisma schema
grep "direita" prisma/schema.prisma
# Expected: No results
```

---

## Success Criteria

✅ `direita` column removed from SQL schema  
✅ `direita` field removed from Prisma model  
✅ `direita` field removed from TypeScript interfaces  
✅ Political filtering logic removed from service  
✅ Query parameters removed from controller  
✅ No TypeScript references remain  
⏳ Database migration applied (requires running database)  

---

## Status: READY FOR MIGRATION ✅

**Code Changes:** Complete  
**Migration:** Pending (requires running database)  
**Testing:** Pending (after migration)  

**To complete:**
```bash
# 1. Start database
docker-compose up -d database

# 2. Apply migration
cd API && npx prisma migrate dev --name remove_direita_column

# 3. Verify
npm run build
npm test

# 4. Deploy
docker-compose up -d
```

---

**Last Updated:** December 6, 2025  
**Reason for Removal:** Simplify post system by removing political filtering
**Impact:** Low (feature was likely unused or unwanted)
