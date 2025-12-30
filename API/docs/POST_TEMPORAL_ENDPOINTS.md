# Post Temporal Attributes API - Documentation

**Last Updated**: November 16, 2025  
**Version**: 1.0  
**Status**: ✅ Production Ready

---

## Overview

The Feirinha Da Esquina API provides dedicated endpoints for managing post temporal attributes individually. This allows for fine-grained control over post names, descriptions, prices, and linked images while maintaining complete history tracking.

---

## Endpoints

### 1. Add Post Name (Temporal)
**POST** `/posts/:postId/nome`

Add a new name to a post, creating a temporal record.

#### Authentication
**Required**: Yes (Bearer token)

#### Parameters
- **Path**: `postId` (integer) - Post ID

#### Request Body
```json
{
  "nome": "iPhone 13 Pro Max 256GB"
}
```

#### Response Success (201)
```json
{
  "message": "Nome do post atualizado com sucesso",
  "postNome": {
    "post_id": 1,
    "nome": "iPhone 13 Pro Max 256GB",
    "modified_by": 5,
    "timestamp": "2025-11-16T13:30:00.000Z",
    "aprovado": true
  },
  "aprovado": true
}
```

#### Response Errors
- **400** - Nome inválido ou vazio
- **401** - Não autenticado
- **403** - Sem permissão (não é dono do post)
- **404** - Post não encontrado

#### Content Moderation
The name is automatically checked for forbidden content. If inappropriate content is detected, `aprovado` will be `false`.

```json
{
  "message": "Nome do post atualizado com sucesso",
  "postNome": {
    "post_id": 1,
    "nome": "R1f4 de iPhone",
    "modified_by": 5,
    "timestamp": "2025-11-16T13:30:00.000Z",
    "aprovado": false
  },
  "aprovado": false
}
```

---

### 2. Add Post Description (Temporal)
**POST** `/posts/:postId/descricao`

Add a new description to a post, creating a temporal record.

#### Authentication
**Required**: Yes (Bearer token)

#### Parameters
- **Path**: `postId` (integer) - Post ID

#### Request Body
```json
{
  "descricao": "Celular em perfeito estado, sem arranhões, bateria 100%, acompanha carregador original e caixa."
}
```

#### Response Success (201)
```json
{
  "message": "Descrição do post atualizada com sucesso",
  "postDescricao": {
    "post_id": 1,
    "descricao": "Celular em perfeito estado...",
    "modified_by": 5,
    "timestamp": "2025-11-16T13:35:00.000Z",
    "aprovado": true
  },
  "aprovado": true
}
```

#### Response Errors
- **400** - Descrição inválida ou vazia
- **401** - Não autenticado
- **403** - Sem permissão (não é dono do post)
- **404** - Post não encontrado

#### Content Moderation
The description is automatically checked for forbidden content.

---

### 3. Add Post Price (Temporal)
**POST** `/posts/:postId/preco`

Add a new price to a post, creating a temporal record.

#### Authentication
**Required**: Yes (Bearer token)

#### Parameters
- **Path**: `postId` (integer) - Post ID

#### Request Body
```json
{
  "preco": 3500.00
}
```

#### Response Success (201)
```json
{
  "message": "Preço do post atualizado com sucesso",
  "postPreco": {
    "post_id": 1,
    "preco": "3500.00",
    "modified_by": 5,
    "timestamp": "2025-11-16T13:40:00.000Z"
  }
}
```

#### Response Errors
- **400** - Preço inválido ou não numérico
- **401** - Não autenticado
- **403** - Sem permissão (não é dono do post)
- **404** - Post não encontrado

---

### 4. Link Image to Post (Temporal)
**POST** `/posts/:postId/imagem`

Link an existing image to a post, creating a temporal record.

#### Authentication
**Required**: Yes (Bearer token)

#### Parameters
- **Path**: `postId` (integer) - Post ID

#### Request Body
```json
{
  "imagem_id": 42
}
```

#### Response Success (201)
```json
{
  "message": "Imagem vinculada ao post com sucesso",
  "postImagem": {
    "post_id": 1,
    "imagem_id": 42,
    "modified_by": 5,
    "timestamp": "2025-11-16T13:45:00.000Z",
    "imagem": {
      "id": 42,
      "imagem_url": "https://cdn.example.com/images/abc123.jpg",
      "uploaded_at": "2025-11-16T10:00:00.000Z",
      "approved": true
    }
  }
}
```

#### Response Errors
- **400** - ID da imagem inválido
- **401** - Não autenticado
- **403** - Sem permissão (não é dono do post ou da imagem)
- **404** - Post ou imagem não encontrados

#### Restrictions
- You can only link images that you uploaded
- The image must exist and be approved
- The same image can be linked multiple times (creates temporal history)

---

### 5. Remove Image from Post (Soft Delete)
**DELETE** `/posts/:postId/imagem/:imagemId`

Remove an image from a post by soft deleting it in the Imagem table.

#### Authentication
**Required**: Yes (Bearer token)

#### Parameters
- **Path**: 
  - `postId` (integer) - Post ID
  - `imagemId` (integer) - Image ID

#### Response Success (200)
```json
{
  "message": "Imagem removida com sucesso (soft delete)",
  "imagem": {
    "id": 42,
    "deleted": true
  },
  "note": "O histórico do vínculo e a imagem são mantidos para auditoria"
}
```

#### Response Errors
- **401** - Não autenticado
- **403** - Sem permissão (não é dono do post)
- **404** - Post, imagem ou vínculo não encontrados

#### Behavior
This endpoint performs a **soft delete** on the image:
- Sets `imagem.deleted = true` in the database
- Preserves the image record for audit purposes
- Maintains all `post_imagem` temporal history records
- The image URL and metadata remain accessible for historical queries

#### Important Notes
- The image is **not physically deleted** from storage
- All temporal link records in `post_imagem` are preserved
- Queries can still access the image for historical/audit purposes
- To permanently remove an image, use `DELETE /imagens/:id`

---

### 6. Get Post Images (Temporal History)
**GET** `/posts/:postId/imagens`

Get all images linked to a post throughout its history.

#### Authentication
**Required**: No (public endpoint)

#### Parameters
- **Path**: `postId` (integer) - Post ID

#### Response Success (200)
```json
{
  "post_id": 1,
  "imagens": [
    {
      "imagem_id": 42,
      "imagem_url": "https://cdn.example.com/images/abc123.jpg",
      "approved": true,
      "mime_type": "image/jpeg",
      "file_size": "2456789",
      "linked_at": "2025-11-16T13:45:00.000Z",
      "linked_by": {
        "id": 5,
        "nome": "João Silva",
        "email": "joao@example.com"
      }
    },
    {
      "imagem_id": 38,
      "imagem_url": "https://cdn.example.com/images/def456.jpg",
      "approved": true,
      "mime_type": "image/png",
      "file_size": "1823456",
      "linked_at": "2025-11-16T12:00:00.000Z",
      "linked_by": {
        "id": 5,
        "nome": "João Silva",
        "email": "joao@example.com"
      }
    }
  ]
}
```

#### Response Errors
- **404** - Post não encontrado

#### Ordering
Images are returned in descending order by `linked_at` (most recent first).

---

## Usage Examples

### Complete Post Update Workflow

```bash
# 1. Create a post
POST /posts
{
  "nome": "iPhone 13",
  "descricao": "Celular usado",
  "preco": 3000,
  "tipo": "venda"
}
# Returns post with id: 1

# 2. Update the name
POST /posts/1/nome
{
  "nome": "iPhone 13 Pro Max 256GB"
}

# 3. Update the description
POST /posts/1/descricao
{
  "descricao": "iPhone 13 Pro Max, 256GB, cor azul, em perfeito estado com todos os acessórios originais."
}

# 4. Update the price
POST /posts/1/preco
{
  "preco": 3500
}

# 5. Upload and link images
POST /imagens
# (Upload image, returns imagem_id: 42)

POST /posts/1/imagem
{
  "imagem_id": 42
}

# 6. Link another image
POST /posts/1/imagem
{
  "imagem_id": 43
}

# 7. View all linked images
GET /posts/1/imagens

# 8. Remove an image (soft delete)
DELETE /posts/1/imagem/42
# Soft deletes the image, preserving history
```

---

## Temporal Table Benefits

### History Tracking
Every change is recorded with:
- **Who** made the change (`modified_by`)
- **When** it was changed (`timestamp`)
- **What** was changed (the new value)

### Audit Trail
Query the complete history:

```sql
-- Get all name changes for a post
SELECT nome, modified_by, timestamp
FROM post_nome
WHERE post_id = 1
ORDER BY timestamp DESC;

-- Get all price changes for a post
SELECT preco, modified_by, timestamp
FROM post_preco
WHERE post_id = 1
ORDER BY timestamp DESC;
```

### Rollback Capability
You can see what a post looked like at any point in time by querying records with `timestamp <= target_time`.

---

## Database Schema

### post_imagem Table
```sql
CREATE TABLE "post_imagem" (
    "post_id" INTEGER NOT NULL,
    "imagem_id" INTEGER NOT NULL,
    "modified_by" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_imagem_pkey" 
    PRIMARY KEY ("post_id","imagem_id","modified_by","timestamp")
);

CREATE INDEX "post_imagem_post_id_timestamp_idx" 
ON "post_imagem"("post_id", "timestamp" DESC);
```

### Relationships
- `post_id` → `post.id` (CASCADE on delete)
- `imagem_id` → `imagem.id` (CASCADE on delete)
- `modified_by` → `usuario.id` (CASCADE on delete)

---

## Rate Limiting

These endpoints do not currently have rate limiting applied. Consider adding if abuse is detected:

```typescript
// Example rate limiters
const updatePostNameLimiter = createUserRateLimiter(
    60 * 1000,  // 1 minute
    5,          // 5 updates max
    'Máximo 5 atualizações de nome por minuto'
);

const linkImageLimiter = createUserRateLimiter(
    60 * 1000,  // 1 minute
    10,         // 10 links max
    'Máximo 10 vínculos de imagem por minuto'
);
```

---

## Security Considerations

### Ownership Checks
All mutation endpoints verify that the authenticated user is either:
- The post creator (`created_by`)
- The post owner (`usuario_id`)

### Image Ownership
When linking images, the system verifies:
- The image exists
- The user owns the image (`uploaded_by`)
- The image is approved (optional check)

### Content Moderation
Names and descriptions are automatically moderated for inappropriate content. The `aprovado` field indicates approval status.

---

## Best Practices

### 1. Incremental Updates
Instead of updating the entire post, update only what changed:

```bash
# Good: Update only the price
POST /posts/1/preco
{
  "preco": 3200
}

# Avoid: Updating entire post when only price changed
PUT /posts/1
{
  "nome": "same name",
  "descricao": "same description",
  "preco": 3200  # Only this changed!
}
```

### 2. Image Management
Upload images first, then link them to posts:

```bash
# 1. Upload
POST /imagens
(multipart/form-data with file)
# Returns imagem_id

# 2. Link to post
POST /posts/:id/imagem
{
  "imagem_id": <returned_id>
}
```

### 3. Validation
Always validate user input:
- Names: not empty, max 255 characters
- Descriptions: not empty, reasonable length
- Prices: positive numbers
- Image IDs: valid integers

---

## Migration Guide

### Adding to Existing Posts

If you have existing posts and want to use the new temporal endpoints:

1. **Existing data is preserved** - Old posts continue to work
2. **Use new endpoints** - For new updates, use the temporal endpoints
3. **Gradual migration** - No need to migrate all at once

### From Combined Updates to Individual Updates

**Before** (single endpoint):
```bash
PUT /posts/1
{
  "nome": "New name",
  "preco": 3500,
  "descricao": "New description"
}
```

**After** (individual endpoints):
```bash
POST /posts/1/nome
{ "nome": "New name" }

POST /posts/1/preco
{ "preco": 3500 }

POST /posts/1/descricao
{ "descricao": "New description" }
```

---

## Troubleshooting

### Image Link Fails
**Problem**: Cannot link image to post  
**Solutions**:
- Verify image exists: `GET /imagens/:id`
- Check image ownership: Must be uploaded by you
- Verify post exists: `GET /posts/:id`
- Check post ownership: Must be your post

### Approval Status False
**Problem**: `aprovado: false` after creating name/description  
**Solutions**:
- Check content for forbidden words
- Review content moderation rules
- Update content to remove inappropriate words
- Contact admin if false positive

### Temporal History Too Large
**Problem**: Too many historical records  
**Solutions**:
- Implement data archival (move old records)
- Add pagination to history queries
- Consider retention policies
- Optimize queries with proper indexes

---

## Future Enhancements

### Planned Features
1. **Batch Operations** - Update multiple attributes in one request
2. **History API** - Dedicated endpoints for querying history
3. **Rollback API** - Revert to previous versions
4. **Diff API** - Compare versions
5. **Image Ordering** - Specify display order for images
6. **Image Captions** - Add captions to linked images

---

## Related Documentation

- **[Post Temporal Tables](./PRODUCT_TEMPORAL_TABLES.md)** - Database design
- **[Content Moderation](./CONTENT_MODERATION.md)** - Moderation system
- **[Images System](./IMAGES_SYSTEM.md)** - Image upload and management
- **[API Endpoints](./API_ENDPOINTS.md)** - Complete API reference

---

**© 2025 Feirinha Da Esquina - Post Temporal Attributes API v1.0**
