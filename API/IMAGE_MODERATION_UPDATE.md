# Image Moderation with post_imagem.on_display Integration
## Date: 2026-01-03

## 🎯 Overview
Integrated the image moderation system with `post_imagem.on_display` field to automatically hide disapproved images from all posts where they appear.

## ✅ Changes Made

### 1. ModerationService (`services/moderationService.ts`)

#### Added Import:
```typescript
import { prisma } from '../prismaClient';
```

#### New Method: `disapproveImage()`
```typescript
static async disapproveImage(
  imagemId: number,
  userId: number,
  reason?: string
): Promise<{ hiddenFromPosts: number }>
```

**Functionality**:
1. Marks image as disapproved in `imagem` table
2. Sets `disapproved_by`, `disapproved_at`, and `reason_disapproved`
3. Finds all posts currently displaying the image
4. Creates new `post_imagem` records with `on_display: false` for each post
5. Returns count of posts where image was hidden

**Example Usage**:
```typescript
const result = await ModerationService.disapproveImage(imageId, adminUserId, 'NSFW content');
// Result: { hiddenFromPosts: 5 } - Image hidden from 5 posts
```

#### New Method: `approveImage()`
```typescript
static async approveImage(
  imagemId: number,
  userId: number
): Promise<void>
```

**Functionality**:
1. Marks image as approved in `imagem` table
2. Sets `approved_by` and `approved_at`
3. Clears disapproval fields
4. **Note**: Does NOT automatically restore `on_display: true` - posts must re-link

### 2. ImageService (`services/imageService.ts`)

#### New Method: `disapproveImage()`
```typescript
static async disapproveImage(
  imageId: number,
  userId: number,
  reason?: string
): Promise<{ hiddenFromPosts: number }>
```

Validates image ID and delegates to `ModerationService.disapproveImage()`.

#### New Method: `approveImage()`
```typescript
static async approveImage(
  imageId: number,
  userId: number
): Promise<void>
```

Validates image ID and delegates to `ModerationService.approveImage()`.

### 3. ImagesController (`controllers/imagens.controllers.ts`)

#### New Endpoint: POST /imagens/:id/disapprove
```typescript
export const disapproveImagem = async (req: Request, res: Response): Promise<void>
```

**Request**:
```http
POST /imagens/123/disapprove
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "reason": "NSFW content detected"
}
```

**Response**:
```json
{
  "message": "Imagem reprovada com sucesso",
  "imagem_id": 123,
  "hidden_from_posts": 5,
  "reason": "NSFW content detected"
}
```

#### New Endpoint: POST /imagens/:id/approve
```typescript
export const approveImagem = async (req: Request, res: Response): Promise<void>
```

**Request**:
```http
POST /imagens/123/approve
Authorization: Bearer <admin_token>
```

**Response**:
```json
{
  "message": "Imagem aprovada com sucesso",
  "imagem_id": 123,
  "note": "Posts must re-link the image to display it again"
}
```

## 🔄 Workflow

### Scenario 1: Admin Disapproves an Image

```
1. Admin calls POST /imagens/123/disapprove
   ↓
2. ImageService.disapproveImage(123, adminId, reason)
   ↓
3. ModerationService.disapproveImage(123, adminId, reason)
   ↓
4. Update imagem table:
   - approved = false
   - disapproved_by = adminId
   - disapproved_at = NOW()
   - reason_disapproved = reason
   ↓
5. Query all posts using this image:
   SELECT DISTINCT ON (post_id) post_id, imagem_id
   FROM post_imagem
   WHERE imagem_id = 123
   ORDER BY post_id, timestamp DESC
   ↓
6. For each post where latest on_display = true:
   INSERT INTO post_imagem (post_id, imagem_id, modified_by, on_display, timestamp)
   VALUES (post_id, 123, adminId, FALSE, NOW())
   ↓
7. Return count of posts where image was hidden
```

### Scenario 2: Automatic Moderation During Upload

```
1. User uploads image
   ↓
2. ImageService.createImage()
   ↓
3. ModerationService.moderateImage(buffer, mimetype)
   ↓
4. IF content policy violation:
   - Return approved: false
   - ImageService throws ValidationError
   - Upload rejected
   ↓
5. ELSE:
   - Return approved: true
   - Image saved with approved: true
   - No post_imagem records yet
```

### Scenario 3: Re-approve Previously Disapproved Image

```
1. Admin calls POST /imagens/123/approve
   ↓
2. ModerationService.approveImage(123, adminId)
   ↓
3. Update imagem table:
   - approved = true
   - approved_by = adminId
   - approved_at = NOW()
   - disapproved_by = NULL
   - disapproved_at = NULL
   - reason_disapproved = NULL
   ↓
4. Image is now approved
   ↓
5. Posts remain with on_display: false
   (Post owners must re-link to show again)
```

## 📊 Database Changes

### Imagem Table Updates:
```sql
UPDATE imagem
SET 
  approved = FALSE,
  disapproved_by = <admin_user_id>,
  disapproved_at = CURRENT_TIMESTAMP,
  reason_disapproved = 'Content policy violation'
WHERE id = <image_id>;
```

### Post_Imagem Temporal Records:
```sql
-- For each post using the disapproved image
INSERT INTO post_imagem (post_id, imagem_id, modified_by, timestamp, on_display)
VALUES (<post_id>, <image_id>, <admin_user_id>, CURRENT_TIMESTAMP, FALSE);
```

## 🎯 Key Features

1. **Automatic Hiding**: When image is disapproved, it's automatically hidden from all posts
2. **Temporal History**: Each hide action creates a new temporal record
3. **Audit Trail**: Complete history of who disapproved and when
4. **Non-Destructive**: Original image and post_imagem records preserved
5. **Reversible**: Can approve image, but posts must manually re-link

## ⚠️ Important Behaviors

### On Disapproval:
- ✅ Image marked as disapproved in `imagem` table
- ✅ New `post_imagem` records with `on_display: false` created
- ✅ Image hidden from ALL posts automatically
- ✅ Count of affected posts returned
- ❌ Does NOT delete image or post_imagem records

### On Approval:
- ✅ Image marked as approved in `imagem` table
- ✅ Disapproval fields cleared
- ❌ Does NOT automatically restore `on_display: true`
- ❌ Posts remain hidden until manually re-linked

### Why Not Auto-Restore?
When re-approving an image:
1. Some posts may have intentionally hidden it (user choice)
2. Post owners should decide if they want to re-display
3. Prevents showing controversial images without consent
4. Maintains user control over their posts

## 🔧 Integration Points

### Current Integrations:
1. ✅ **Upload Flow**: `imageService.ts` - Moderation during upload
2. ✅ **Admin Disapproval**: New endpoint for manual disapproval
3. ✅ **Admin Approval**: New endpoint for reversing disapproval

### Future Integrations:
1. [ ] **Scheduled Scan**: Batch moderation of existing images
2. [ ] **User Reports**: Trigger moderation on user-reported images
3. [ ] **AI Detection**: Proactive scanning with AI models
4. [ ] **Notification**: Alert post owners when image is disapproved

## 📝 API Examples

### Disapprove an Image:
```bash
curl -X POST http://localhost:3000/imagens/123/disapprove \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "Violates community guidelines - inappropriate content"
  }'
```

**Response**:
```json
{
  "message": "Imagem reprovada com sucesso",
  "imagem_id": 123,
  "hidden_from_posts": 3,
  "reason": "Violates community guidelines - inappropriate content"
}
```

### Approve an Image:
```bash
curl -X POST http://localhost:3000/imagens/123/approve \
  -H "Authorization: Bearer <admin_token>"
```

**Response**:
```json
{
  "message": "Imagem aprovada com sucesso",
  "imagem_id": 123,
  "note": "Posts must re-link the image to display it again"
}
```

## 🧪 Testing Recommendations

### Unit Tests:
1. Test `ModerationService.disapproveImage()` creates correct records
2. Test `ModerationService.approveImage()` clears disapproval fields
3. Test count of hidden posts is accurate
4. Test handling of non-existent images
5. Test handling of images already disapproved

### Integration Tests:
1. Test full disapproval workflow
2. Test image hidden from multiple posts
3. Test temporal history is preserved
4. Test approval doesn't restore visibility
5. Test admin permissions required

### Manual Testing:
1. Upload image, link to multiple posts
2. Disapprove image via API
3. Verify image hidden from all posts
4. Verify temporal records created
5. Approve image
6. Verify posts still show hidden
7. Re-link image to post
8. Verify image now visible

## 🚀 Deployment Checklist

- [ ] Update database schema (already correct)
- [ ] Deploy updated services
- [ ] Add routes for new endpoints
- [ ] Add admin middleware for protection
- [ ] Test in staging environment
- [ ] Update API documentation
- [ ] Create admin interface for moderation
- [ ] Set up monitoring/alerts for disapprovals
- [ ] Train moderators on new workflow

## 📚 Related Documentation

- `POST_IMAGEM_ON_DISPLAY_UPDATE.md` - on_display field details
- `POST_IMAGEM_SOFT_DELETE.md` - Soft delete implementation
- `criacao_das_tabelas.sql` - Database schema

## 🎬 Next Steps

1. Add routes for new endpoints to router
2. Add admin middleware for authorization
3. Create admin UI for image moderation
4. Add tests for new functionality
5. Document in API specification
6. Create moderation guidelines
7. Set up monitoring dashboard

