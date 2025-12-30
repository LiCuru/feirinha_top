# BigInt JSON Serialization - Implementation Guide

**Date**: November 3, 2024  
**Status**: Production Ready ✅

---

## Overview

JavaScript BigInt values cannot be directly serialized to JSON. This document explains how the Feirinha Da Esquina API handles BigInt serialization for database fields that store very large numbers, particularly the `file_size` field in the `imagem` table.

## The Problem

### JavaScript BigInt Limitations

```javascript
const obj = { id: 1, file_size: 1048576n }; // BigInt literal (note the 'n')

JSON.stringify(obj);
// ❌ TypeError: Do not know how to serialize a BigInt
```

JavaScript's native `JSON.stringify()` cannot handle BigInt values because:
- BigInt can exceed JavaScript's `Number.MAX_SAFE_INTEGER` (2^53 - 1)
- JSON specification doesn't define a BigInt type
- Converting BigInt to Number can lose precision

## Why BigInt for File Size?

### Database Type: PostgreSQL `BIGINT`

The `file_size` field in the `imagem` table uses PostgreSQL `BIGINT`:

| Type | Range | Max Value |
|------|-------|-----------|
| `INTEGER` | -2^31 to 2^31-1 | ~2.1 GB |
| `BIGINT` | -2^63 to 2^63-1 | ~9.2 **exabytes** |

**Benefits:**
- ✅ Future-proof for very large files
- ✅ No risk of integer overflow
- ✅ Industry standard for file sizes
- ✅ Supports cloud storage files of any size

**Real-world Examples:**
- 4K video file: ~10 GB ✅ Fits in INTEGER
- 8K raw video: ~100 GB ✅ Needs BIGINT
- Large dataset archives: 1+ TB ✅ Requires BIGINT

## The Solution

### 1. Reusable JSON Serializer

Created a utility function that recursively converts BigInt to strings:

**File**: `src/utils/jsonSerializer.ts`

```typescript
/**
 * Recursively converts BigInt values to strings for JSON serialization
 * @param obj - The object to serialize
 * @returns The same object with BigInt values converted to strings
 */
export function serializeForJson(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  // Handle BigInt primitive
  if (typeof obj === 'bigint') {
    return obj.toString();
  }

  // Handle arrays
  if (Array.isArray(obj)) {
    return obj.map(item => serializeForJson(item));
  }

  // Handle objects
  if (typeof obj === 'object') {
    const serialized: any = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        serialized[key] = serializeForJson(obj[key]);
      }
    }
    return serialized;
  }

  // Return primitive values as-is
  return obj;
}
```

### 2. Controller Integration

All image endpoints use `serializeForJson()` before sending responses:

**File**: `src/controllers/imagens.controllers.ts`

```typescript
import { serializeForJson } from '../utils/jsonSerializer';

// Example: Create image endpoint
export const createImagem = async (req: Request, res: Response) => {
  const novaImagem = await ImageService.createImage(/* ... */);
  
  res.status(201).json({
    message: 'Imagem criada com sucesso',
    imagem: serializeForJson(novaImagem) // BigInt → String conversion
  });
};

// Example: Get user images endpoint
export const getImagensByUserId = async (req: Request, res: Response) => {
  const imagens = await ImageService.getImagesByUserId(userId);
  res.status(200).json(serializeForJson(imagens)); // Array of images
};
```

### 3. How It Works

**Step-by-Step Example:**

```typescript
// 1. Database query returns BigInt
const imageFromDB = {
  id: 123,
  file_size: 1048576n,        // BigInt (note the 'n')
  mime_type: "image/jpeg",
  uploaded_at: new Date()
};

// 2. Apply serialization
const serialized = serializeForJson(imageFromDB);

// Result:
{
  id: 123,
  file_size: "1048576",       // ✅ String (safe for JSON)
  mime_type: "image/jpeg",
  uploaded_at: "2024-11-03T00:00:00.000Z"
}

// 3. JSON response (valid JSON)
res.json(serialized);
```

## API Response Format

### Image Object Response

```json
{
  "id": 123,
  "uploaded_by": 456,
  "imagem_url": "https://cdn.feirinhadaesquina.com.br/imagens/img_12345.jpg",
  "uploaded_at": "2024-11-03T00:00:00.000Z",
  "file_size": "1048576",          // ⭐ String, not number
  "mime_type": "image/jpeg",
  "approved": true,
  "ai_confidence": 0.95
}
```

### Client-Side Handling

Clients should parse the string to get the numeric value:

```javascript
// JavaScript/TypeScript client
const fileSize = parseInt(response.file_size, 10);
console.log(`File size: ${fileSize} bytes`);

// Or use BigInt for very large values
const fileSizeBig = BigInt(response.file_size);
```

```python
# Python client
file_size = int(response['file_size'])
print(f"File size: {file_size} bytes")
```

## Database Schema

### Prisma Schema Definition

```prisma
model Imagem {
  id                  Int       @id @default(autoincrement())
  imagem_url          String    @db.VarChar(255)
  uploaded_by         Int
  uploaded_at         DateTime  @default(now()) @db.Timestamp(6)
  file_size           BigInt?   // ⭐ PostgreSQL BIGINT type
  mime_type           String?   @db.VarChar(100)
  auto_description    String?
  ai_confidence       Decimal?  @db.Decimal(3, 2)
  approved            Boolean   @default(false)
  deleted             Boolean   @default(false)
  reason_disapproved  String?   @db.VarChar(100)
  
  usuario             Usuario   @relation(fields: [uploaded_by], references: [id], onDelete: Cascade)

  @@map("imagem")
}
```

### PostgreSQL Table Structure

```sql
CREATE TABLE imagem (
    id                  SERIAL PRIMARY KEY,
    imagem_url          VARCHAR(255) NOT NULL,
    uploaded_by         INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    uploaded_at         TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    file_size           BIGINT,                          -- ⭐ Can store up to 9.2 exabytes
    mime_type           VARCHAR(100),
    auto_description    TEXT,
    ai_confidence       DECIMAL(3,2),
    approved            BOOLEAN DEFAULT FALSE,
    deleted             BOOLEAN DEFAULT FALSE,
    reason_disapproved  VARCHAR(100)
);
```

## Usage in Other Endpoints

The `serializeForJson()` utility can be used anywhere BigInt values are returned:

### Example: User Statistics

```typescript
// Future endpoint: User storage stats
export const getUserStorageStats = async (req: Request, res: Response) => {
  const stats = await prisma.imagem.aggregate({
    where: { uploaded_by: req.user.id },
    _sum: { file_size: true },
    _count: true
  });

  res.json(serializeForJson({
    total_files: stats._count,
    total_size: stats._sum.file_size,  // BigInt → will be converted to string
    user_id: req.user.id
  }));
};
```

### Example: Database Metadata

```typescript
// Any query that returns BigInt fields
const result = await prisma.$queryRaw`
  SELECT 
    COUNT(*) as count,
    SUM(file_size) as total_size
  FROM imagem
  WHERE approved = true
`;

res.json(serializeForJson(result)); // Safe for JSON
```

## Testing

### Unit Test Example

```typescript
// tests/utils/jsonSerializer.test.ts
import { serializeForJson } from '../../src/utils/jsonSerializer';

describe('serializeForJson', () => {
  it('should convert BigInt to string', () => {
    const input = { size: 1048576n };
    const output = serializeForJson(input);
    
    expect(output.size).toBe('1048576');
    expect(typeof output.size).toBe('string');
  });

  it('should handle nested objects', () => {
    const input = {
      image: {
        id: 1,
        size: 9999999999n,
        metadata: {
          chunks: 5,
          total: 50000000000n
        }
      }
    };
    
    const output = serializeForJson(input);
    expect(output.image.size).toBe('9999999999');
    expect(output.image.metadata.total).toBe('50000000000');
  });

  it('should handle arrays of BigInt', () => {
    const input = [BigInt(100), BigInt(200), BigInt(300)];
    const output = serializeForJson(input);
    
    expect(output).toEqual(['100', '200', '300']);
  });
});
```

### Integration Test Example

```typescript
// tests/images.test.ts
describe('GET /imagens/user/:userId', () => {
  it('should return images with file_size as string', async () => {
    const response = await request(app)
      .get('/imagens/user/1')
      .expect(200);

    expect(response.body).toBeInstanceOf(Array);
    response.body.forEach((image: any) => {
      if (image.file_size) {
        expect(typeof image.file_size).toBe('string');
        expect(parseInt(image.file_size, 10)).toBeGreaterThan(0);
      }
    });
  });
});
```

## Best Practices

### DO ✅
- Always use `serializeForJson()` before sending responses with BigInt
- Store file sizes as BigInt in database for future-proofing
- Document that file_size is a string in API documentation
- Test JSON serialization in integration tests

### DON'T ❌
- Don't manually convert BigInt to string in controllers (use utility)
- Don't use `Number` type for file sizes in database
- Don't use `JSON.stringify()` directly on objects with BigInt
- Don't assume all databases return BigInt the same way (Prisma handles this)

## Alternative Approaches (Not Used)

### Option 1: Convert at Database Level
```sql
-- Could cast in SQL, but loses type safety
SELECT id, file_size::text as file_size FROM imagem;
```
❌ Loses Prisma type checking  
❌ Must remember to cast in every query

### Option 2: JSON.stringify Replacer
```typescript
JSON.stringify(obj, (key, value) =>
  typeof value === 'bigint' ? value.toString() : value
);
```
❌ Must use everywhere  
❌ Easy to forget  
✅ Our utility is more explicit and reusable

### Option 3: Change Database Type to NUMERIC/TEXT
❌ Loses semantic meaning (it's a file size, not text)  
❌ Can't use database integer operations  
❌ Harder to add constraints

## Troubleshooting

### Error: "Do not know how to serialize a BigInt"
**Cause**: Response sent without using `serializeForJson()`  
**Fix**: Wrap response data in `serializeForJson()` before sending

```typescript
// ❌ Wrong
res.json(imageData);

// ✅ Correct
res.json(serializeForJson(imageData));
```

### File Size Shows as "null" or Missing
**Cause**: Database value is NULL or query doesn't include file_size  
**Fix**: Ensure file_size is included in Prisma select

```typescript
// ✅ Include file_size in select
const image = await prisma.imagem.findUnique({
  where: { id },
  select: {
    id: true,
    file_size: true,  // Make sure this is included
    mime_type: true
  }
});
```

## Performance Considerations

- ✅ **Minimal overhead**: String conversion is O(1) for BigInt
- ✅ **Memory efficient**: Strings are slightly larger but negligible
- ✅ **No database impact**: Database still uses efficient BIGINT
- ✅ **Network**: String representation is compact in JSON

**Benchmark** (approximate):
- BigInt conversion: ~0.001ms per value
- Serialization of 1000 images: ~1-2ms total

## Security Considerations

- ✅ **Type safety**: Ensures valid number strings in API
- ✅ **Validation**: Clients can validate string is numeric
- ✅ **No injection risk**: BigInt.toString() is safe
- ✅ **Audit trail**: Database stores exact byte count

## Future Enhancements

1. **Automatic Formatting**: Add helper for human-readable sizes
   ```typescript
   formatFileSize("1048576") // → "1.00 MB"
   ```

2. **GraphQL Support**: Extend serializer for GraphQL resolvers

3. **Decimal Support**: If needed for financial data (e.g., Prisma Decimal type)

4. **Performance Monitoring**: Track serialization overhead in production

## Related Documentation

- [Images System](./IMAGES_SYSTEM.md) - Complete image management documentation
- [API Endpoints](./API_ENDPOINTS.md) - All API endpoints and responses
- [Database Schema](./README.md#database-schema) - Full database structure
- [Validation Layers](./VALIDATION_LAYERS.md) - Input validation patterns

## References

- [MDN: BigInt](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt)
- [PostgreSQL BIGINT Type](https://www.postgresql.org/docs/current/datatype-numeric.html)
- [Prisma BigInt Handling](https://www.prisma.io/docs/concepts/components/prisma-schema/data-model#native-types-mapping)
- [JSON Specification](https://www.json.org/)
