# PostImagem Soft Delete with on_display Field
## Date: 2026-01-03

## 🎯 Concept: Soft Delete vs Hard Delete

### Traditional Approach (OLD):
- **DELETE /posts/:postId/imagem/:imagemId** would:
  - Mark `imagem.deleted = true` in the images table
  - Permanently hide the image from ALL posts
  - Image cannot be used anywhere else

### New Approach (RECOMMENDED):
- **DELETE /posts/:postId/imagem/:imagemId** should:
  - Create a new `post_imagem` temporal record with `on_display = false`
  - Only hide the image from THIS specific post
  - Image remains available for other posts
  - Complete history preserved (show → hide → show)

## ✅ Test Updates Made

### File: `tests/postTemporal.test.ts`

#### 1. Updated: "should remove an image link successfully"
**Before**: Expected image to be deleted from imagem table
```typescript
expect(response.body.imagem).toHaveProperty('deleted', true);
```

**After**: Expects new temporal record with on_display: false
```typescript
expect(response.body.postImagem).toHaveProperty('on_display', false);

// Verify the image itself is NOT deleted
const image = await prisma.imagem.findUnique({
  where: { id: testImageId }
});
expect(image?.deleted).toBe(false);
```

#### 2. Updated: "should preserve history after removal"
**Before**: Checked if image was soft deleted
```typescript
expect(deletedImage?.deleted).toBe(true);
```

**After**: Verifies temporal history with on_display changes
```typescript
// Verify all link records exist with different on_display values
expect(historyRecords.length).toBeGreaterThanOrEqual(2);
expect(historyRecords[0].on_display).toBe(false); // Latest
expect(historyRecords[historyRecords.length - 1].on_display).toBe(true); // Original
```

#### 3. NEW: "should allow re-displaying an image after removal"
Tests the ability to hide and then show an image again:
```typescript
// Remove (hide)
DELETE /posts/:postId/imagem/:imagemId
// Result: on_display = false

// Re-add (show)
POST /posts/:postId/imagem
{ imagem_id, on_display: true }
// Result: on_display = true

// Verify 3 temporal records: show → hide → show
```

#### 4. NEW: "should filter out hidden images when getting post images"
Tests that hidden images are not returned in listings:
```typescript
// Link two images
// Hide one image (on_display: false)
// GET /posts/:postId/imagens
// Should only return images with on_display: true
```

## 📊 Temporal History Example

### Scenario: Hide and Re-show an Image

```sql
-- Initial link
INSERT INTO post_imagem (post_id, imagem_id, modified_by, timestamp, on_display)
VALUES (1, 100, 5, '2024-01-01 10:00:00', TRUE);

-- User hides the image (DELETE endpoint)
INSERT INTO post_imagem (post_id, imagem_id, modified_by, timestamp, on_display)
VALUES (1, 100, 5, '2024-01-02 14:30:00', FALSE);

-- User re-adds the image (POST endpoint)
INSERT INTO post_imagem (post_id, imagem_id, modified_by, timestamp, on_display)
VALUES (1, 100, 5, '2024-01-03 09:15:00', TRUE);
```

**Query for current state** (latest record):
```sql
SELECT * FROM post_imagem
WHERE post_id = 1 AND imagem_id = 100
ORDER BY timestamp DESC
LIMIT 1;
-- Result: on_display = TRUE
```

**Query for full history**:
```sql
SELECT timestamp, on_display, modified_by
FROM post_imagem
WHERE post_id = 1 AND imagem_id = 100
ORDER BY timestamp ASC;

-- Results:
-- 2024-01-01 10:00:00 | TRUE  | 5  (initial link)
-- 2024-01-02 14:30:00 | FALSE | 5  (hidden)
-- 2024-01-03 09:15:00 | TRUE  | 5  (re-displayed)
```

## 🔧 API Behavior Changes

### DELETE /posts/:postId/imagem/:imagemId

**Old Response**:
```json
{
  "message": "Imagem removida com sucesso (soft delete)",
  "imagem": {
    "id": 100,
    "deleted": true
  },
  "note": "Image soft deleted from imagem table"
}
```

**New Response** (Recommended):
```json
{
  "message": "Imagem removida do post com sucesso",
  "postImagem": {
    "post_id": 1,
    "imagem_id": 100,
    "modified_by": 5,
    "timestamp": "2024-01-02T14:30:00.000Z",
    "on_display": false
  }
}
```

### GET /posts/:postId/imagens

**Should filter** by `on_display = true`:
```javascript
// Get only visible images (current display state)
const visibleImages = await prisma.postImagem.findMany({
  where: { 
    post_id: postId,
    on_display: true  // Only visible images
  },
  // Get only the latest record for each image
  distinct: ['imagem_id'],
  orderBy: { timestamp: 'desc' }
});
```

Or query for latest state per image:
```javascript
// Get latest state for each image
const latestStates = await prisma.$queryRaw`
  SELECT DISTINCT ON (imagem_id) *
  FROM post_imagem
  WHERE post_id = ${postId}
  ORDER BY imagem_id, timestamp DESC
`;

// Filter only visible ones
const visibleImages = latestStates.filter(img => img.on_display === true);
```

## 🎯 Benefits of This Approach

1. **Non-destructive**: Image can be used in other posts
2. **Reversible**: Can re-display an image without re-uploading
3. **Audit Trail**: Complete history of show/hide actions
4. **Flexible**: Same image can be hidden in one post, visible in another
5. **Temporal Consistency**: Follows the temporal pattern used for other attributes

## 📋 Implementation Checklist

### Backend (API Service):

- [ ] **POST /posts/:postId/imagem** endpoint
  - Accept `on_display` field (default: true)
  - Create temporal record with specified `on_display` value

- [ ] **DELETE /posts/:postId/imagem/:imagemId** endpoint
  - Create new temporal record with `on_display: false`
  - Return the new record (not the image)
  - Do NOT modify `imagem.deleted` field

- [ ] **GET /posts/:postId/imagens** endpoint
  - Filter by latest `on_display: true` per image
  - Return only currently visible images
  - Use DISTINCT ON or subquery for latest state

- [ ] **GET /posts/:postId/imagens/history** endpoint (optional)
  - Return all temporal records including hidden ones
  - Show complete show/hide history

### Frontend:

- [ ] Hide image UI
  - Call DELETE endpoint to set `on_display: false`
  - Update UI to show image as hidden

- [ ] Show image UI
  - Call POST endpoint with `on_display: true`
  - Update UI to show image as visible

- [ ] Image gallery
  - Only display images with latest `on_display: true`
  - Add "Show hidden images" toggle for post owners

- [ ] Image history viewer (optional)
  - Show timeline of show/hide actions
  - Allow reverting to previous states

## ⚠️ Important Notes

### Composite Primary Key
```sql
PRIMARY KEY (post_id, imagem_id, modified_by, timestamp)
```
Allows multiple records for the same image with different states.

### Querying Current State
Always use the **most recent** record:
```sql
ORDER BY timestamp DESC LIMIT 1
```

### Migration from Old System
If you have existing data with `imagem.deleted = true`:
1. Keep the deleted flag for actual image deletions
2. Use `on_display` for post-specific visibility
3. These are two different concepts:
   - `imagem.deleted`: Image is deleted from system
   - `post_imagem.on_display`: Image is hidden from specific post

## 🧪 Test Coverage

### Tests Implemented:
1. ✅ Remove image sets `on_display: false`
2. ✅ Image is NOT deleted from imagem table
3. ✅ Temporal history is preserved
4. ✅ Can re-display image after hiding
5. ✅ Multiple show/hide cycles create correct history
6. ✅ GET endpoint filters by `on_display: true`

### Tests Needed (in controller/service):
1. [ ] DELETE endpoint creates new temporal record
2. [ ] GET endpoint returns only visible images
3. [ ] Multiple users can hide/show same image
4. [ ] History endpoint returns all records
5. [ ] Admin can see hidden images

## 📝 Usage Examples

### Hide an image from a post:
```javascript
// Frontend
await fetch(`/posts/${postId}/imagem/${imagemId}`, {
  method: 'DELETE',
  headers: { 'Authorization': `Bearer ${token}` }
});
```

### Show an image on a post:
```javascript
// Frontend
await fetch(`/posts/${postId}/imagem`, {
  method: 'POST',
  headers: { 
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ 
    imagem_id: imagemId,
    on_display: true 
  })
});
```

### Get visible images:
```javascript
// Frontend
const response = await fetch(`/posts/${postId}/imagens`);
const { imagens } = await response.json();
// Returns only images with on_display: true
```

## 🎬 Next Steps

1. Update POST /posts/:postId/imagem controller to handle `on_display`
2. Update DELETE /posts/:postId/imagem/:imagemId to create temporal record
3. Update GET /posts/:postId/imagens to filter by `on_display: true`
4. Run updated tests to verify functionality
5. Update API documentation
6. Update frontend to use new soft delete approach

