# Post Approval System Documentation

**Last Updated**: November 16, 2025  
**Version**: 1.0  
**Status**: ✅ Production Ready

---

## Overview

The Feirinha Da Esquina API includes a comprehensive post approval system that verifies posts have all required attributes (name, description, price, and image) and that all content has passed moderation checks before being considered "approved" for public display.

---

## Architecture

### Function-Based Design ✅

The approval system is implemented as **reusable functions** that can be:
- Called internally by the application
- Exposed via public API endpoints
- Used in batch processes
- Integrated into automated workflows

### Key Components

1. **`checkPostApprovalStatus()`** - Service function that evaluates post completeness
2. **`autoApprovePost()`** - Service function for automated approval checking
3. **`GET /posts/:postId/approval-status`** - Public endpoint for checking status

---

## Approval Criteria

A post is considered **approved** when ALL of the following conditions are met:

### Required Attributes ✅

| Attribute | Table | Field | Required | Moderated |
|-----------|-------|-------|----------|-----------|
| **Name** | `post_nome` | `nome` | ✅ Yes | ✅ Yes |
| **Description** | `post_descricao` | `descricao` | ✅ Yes | ✅ Yes |
| **Image** | `post_imagem` → `imagem` | `imagem_id` | ✅ Yes | ✅ Yes |
| **Price** | `post_preco` | `preco` | ❌ Optional | ❌ No |

**Note**: Price (`post_preco`) is **optional**. Posts can be approved without a price (e.g., for free items, giveaways, or items where price is negotiable).

### Moderation Requirements ✅

1. **Name** (`post_nome.aprovado`) - Must be `true`
   - Checked for forbidden words/patterns
   - Set automatically on creation

2. **Description** (`post_descricao.aprovado`) - Must be `true`
   - Checked for forbidden words/patterns
   - Set automatically on creation

3. **Image** (`imagem.approved`) - Must be `true`
   - Checked by AI moderation (SightEngine)
   - Set after AI analysis completes

4. **Price** - Optional, not required for approval
   - Can be omitted for free items
   - No moderation required

---

## API Endpoint

### Check Post Approval Status

**GET** `/posts/:postId/approval-status`

Check if a post meets all approval criteria.

#### Authentication
**Required**: No (public endpoint)

#### Parameters
- **Path**: `postId` (integer) - Post ID

#### Response Success (200)

```json
{
  "post_id": 1,
  "isApproved": true,
  "hasAllAttributes": true,
  "allAttributesApproved": true,
  "details": {
    "hasNome": true,
    "nomeAprovado": true,
    "hasDescricao": true,
    "descricaoAprovado": true,
    "hasPreco": true,
    "hasImagem": true,
    "imagemAprovada": true
  },
  "missing": [],
  "rejected": []
}
```

#### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `post_id` | integer | The post ID |
| `isApproved` | boolean | **Overall approval status** - true if ready for public display |
| `hasAllAttributes` | boolean | True if all 3 required attributes exist (nome, descricao, imagem) |
| `allAttributesApproved` | boolean | True if all moderated content is approved |
| `details` | object | Breakdown of each attribute's status (includes optional `hasPreco`) |
| `missing` | string[] | List of missing **required** attributes (e.g., `["imagem", "descricao"]`). Never includes "preco". |
| `rejected` | string[] | List of rejected attributes (e.g., `["nome", "descricao"]`) |

#### Example: Incomplete Post

```json
{
  "post_id": 5,
  "isApproved": false,
  "hasAllAttributes": false,
  "allAttributesApproved": true,
  "details": {
    "hasNome": true,
    "nomeAprovado": true,
    "hasDescricao": true,
    "descricaoAprovado": true,
    "hasPreco": false,
    "hasImagem": false,
    "imagemAprovada": false
  },
  "missing": ["imagem"],
  "rejected": []
}
```

**Note**: `preco` is not included in `missing` array even when absent, as it's optional.

#### Example: Post Without Price (Approved) ✅

```json
{
  "post_id": 7,
  "isApproved": true,
  "hasAllAttributes": true,
  "allAttributesApproved": true,
  "details": {
    "hasNome": true,
    "nomeAprovado": true,
    "hasDescricao": true,
    "descricaoAprovado": true,
    "hasPreco": false,
    "hasImagem": true,
    "imagemAprovada": true
  },
  "missing": [],
  "rejected": []
}
```

#### Example: Content Rejected

```json
{
  "post_id": 8,
  "isApproved": false,
  "hasAllAttributes": true,
  "allAttributesApproved": false,
  "details": {
    "hasNome": true,
    "nomeAprovado": false,
    "hasDescricao": true,
    "descricaoAprovado": true,
    "hasPreco": true,
    "hasImagem": true,
    "imagemAprovada": true
  },
  "missing": [],
  "rejected": ["nome"]
}
```

#### Response Errors
- **404** - Post not found
- **400** - Invalid post ID

---

## Service Functions

### `checkPostApprovalStatus(postId)`

**Purpose**: Evaluate if a post meets all approval criteria

**Parameters**:
- `postId` (number) - The post ID to check

**Returns**: Promise resolving to:
```typescript
{
  isApproved: boolean;
  hasAllAttributes: boolean;
  allAttributesApproved: boolean;
  details: {
    hasNome: boolean;
    nomeAprovado: boolean;
    hasDescricao: boolean;
    descricaoAprovado: boolean;
    hasPreco: boolean;
    hasImagem: boolean;
    imagemAprovada: boolean;
  };
  missing: string[];
  rejected: string[];
}
```

**Usage**:
```typescript
import { PostService } from './services/postService';

const status = await PostService.checkPostApprovalStatus(123);

if (status.isApproved) {
  console.log('Post is ready for public display!');
} else {
  console.log('Missing:', status.missing);
  console.log('Rejected:', status.rejected);
}
```

---

### `autoApprovePost(postId)`

**Purpose**: Quick check if post is approved (returns boolean only)

**Parameters**:
- `postId` (number) - The post ID to check

**Returns**: Promise<boolean> - true if approved, false otherwise

**Usage**:
```typescript
import { PostService } from './services/postService';

const isApproved = await PostService.autoApprovePost(123);

if (isApproved) {
  // Show post publicly
  await displayPost(postId);
}
```

**Use Cases**:
- After temporal attribute updates
- In batch approval processes
- In cron jobs for re-validation
- In admin dashboards

---

## Temporal History Handling

The approval system uses **latest temporal values** for each attribute:

```sql
-- Gets most recent name
SELECT nome, aprovado 
FROM post_nome 
WHERE post_id = 1 
ORDER BY timestamp DESC 
LIMIT 1;

-- Gets most recent description
SELECT descricao, aprovado 
FROM post_descricao 
WHERE post_id = 1 
ORDER BY timestamp DESC 
LIMIT 1;

-- Gets most recent price (optional, not required for approval)
SELECT preco 
FROM post_preco 
WHERE post_id = 1 
ORDER BY timestamp DESC 
LIMIT 1;

-- Gets most recent image link
SELECT imagem_id 
FROM post_imagem 
WHERE post_id = 1 
ORDER BY timestamp DESC 
LIMIT 1;
```

### Dynamic Approval

Post approval status can **change over time**:

```typescript
// Initial state - approved
POST /posts/1/nome → "iPhone 13" (approved: true)
GET /posts/1/approval-status → isApproved: true

// User updates name with forbidden content
POST /posts/1/nome → "R1f4 de iPhone" (approved: false)
GET /posts/1/approval-status → isApproved: false

// User fixes the name
POST /posts/1/nome → "iPhone 13 Pro Max" (approved: true)
GET /posts/1/approval-status → isApproved: true
```

---

## Integration Examples

### Frontend Display Logic

```javascript
async function displayPost(postId) {
  const response = await fetch(`/posts/${postId}/approval-status`);
  const status = await response.json();
  
  if (status.isApproved) {
    // Show post publicly in marketplace
    showInMarketplace(postId);
  } else {
    // Show in user's draft section
    if (status.missing.length > 0) {
      showMessage(`Please add: ${status.missing.join(', ')}`);
    }
    if (status.rejected.length > 0) {
      showMessage(`Content rejected: ${status.rejected.join(', ')}`);
    }
  }
}
```

### Admin Dashboard

```typescript
// Get all pending posts
async function getPendingPosts() {
  const posts = await prisma.post.findMany();
  
  const pending = [];
  for (const post of posts) {
    const status = await PostService.checkPostApprovalStatus(post.id);
    if (!status.isApproved) {
      pending.push({ post, status });
    }
  }
  
  return pending;
}
```

### Batch Approval Check

```typescript
// Daily cron job to update approval status
async function updateAllPostApprovalStatus() {
  const posts = await prisma.post.findMany({ 
    where: { banned: false } 
  });
  
  for (const post of posts) {
    const isApproved = await PostService.autoApprovePost(post.id);
    
    // Could store approval status in cache or separate table
    await redis.set(`post:${post.id}:approved`, isApproved);
  }
}
```

---

## Decision: Function vs Endpoint

### ✅ Why Both?

We implemented **both** a function AND an endpoint because they serve different purposes:

#### Function (`checkPostApprovalStatus`)
- **Internal use** - Called by other services
- **Performance** - No HTTP overhead
- **Flexibility** - Can be used in complex logic
- **Automation** - Perfect for batch processes

#### Endpoint (`GET /posts/:postId/approval-status`)
- **External access** - Frontend can check status
- **Manual verification** - Admins/moderators can check
- **Transparency** - Users see what's missing/rejected
- **API consistency** - Fits REST architecture

### Use Cases

| Scenario | Use Function | Use Endpoint |
|----------|--------------|--------------|
| Frontend needs to check status | | ✅ |
| After updating temporal attribute | ✅ | |
| Admin dashboard displays status | | ✅ |
| Automated approval workflow | ✅ | |
| User profile shows draft posts | | ✅ |
| Background job validates posts | ✅ | |
| Mobile app checks before displaying | | ✅ |
| Service calls service | ✅ | |

---

## Performance Considerations

### Query Optimization

The approval check makes **4 database queries**:
1. Get latest `post_nome` (with index on `post_id, timestamp DESC`)
2. Get latest `post_descricao` (with index on `post_id, timestamp DESC`)
3. Get latest `post_preco` (with index on `post_id, timestamp DESC`) - *optional*
4. Get latest `post_imagem` (with index on `post_id, timestamp DESC`)

**All queries use indexes** and run in parallel via `Promise.all()`.

**Note**: Even though `preco` is optional for approval, it's still queried to populate the `details.hasPreco` field in the response.

### Caching Strategy

For high-traffic scenarios, consider caching:

```typescript
// Cache approval status for 5 minutes
const CACHE_TTL = 300; // 5 minutes

async function getCachedApprovalStatus(postId: number) {
  const cached = await redis.get(`post:${postId}:approval`);
  if (cached) return JSON.parse(cached);
  
  const status = await PostService.checkPostApprovalStatus(postId);
  await redis.setex(
    `post:${postId}:approval`, 
    CACHE_TTL, 
    JSON.stringify(status)
  );
  
  return status;
}

// Invalidate cache when post is updated
async function invalidateApprovalCache(postId: number) {
  await redis.del(`post:${postId}:approval`);
}
```

---

## Testing

The approval system includes comprehensive tests:

```bash
npm test -- postApproval.test.ts
```

**Test Coverage**:
- ✅ Complete approved post (with price)
- ✅ Complete approved post without price (price is optional)
- ✅ Missing image
- ✅ Rejected name (forbidden content)
- ✅ Rejected description (forbidden content)
- ✅ Unapproved image
- ✅ Multiple missing attributes (preco not counted as missing)
- ✅ Latest temporal values used
- ✅ Public endpoint (no auth required)
- ✅ 404 for non-existent post

**10/10 tests passing** ✅

---

## Future Enhancements

### Planned Features

1. **Approval Webhook**
   - Notify external systems when post is approved
   - Trigger marketing campaigns

2. **Approval History**
   - Track when post became approved
   - Track when approval was lost

3. **Partial Approval Badges**
   - Show "80% complete" badges on posts
   - Guide users to complete remaining attributes

4. **Auto-publish**
   - Automatically publish posts when approved
   - Send notification to user

5. **Approval Dashboard**
   - Admin view of all posts by approval status
   - Bulk approval actions

---

## Related Documentation

- **[Post Temporal Tables](./PRODUCT_TEMPORAL_TABLES.md)** - Temporal database design
- **[Post Temporal Endpoints](./POST_TEMPORAL_ENDPOINTS.md)** - Temporal attribute APIs
- **[Content Moderation](./CONTENT_MODERATION.md)** - Moderation system details
- **[Images System](./IMAGES_SYSTEM.md)** - Image approval process

---

**© 2025 Feirinha Da Esquina - Post Approval System v1.0**
