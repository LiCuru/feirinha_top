# SightEngine Image Moderation Integration

## Overview

**Feirinha Da Esquina uses **SightEngine** to automatically moderate uploaded images for inappropriate content. This ensures a safe platform for all users.

## Features

- ✅ **NSFW Content Detection** - Nudity, sexual content
- ✅ **Violence Detection** - Weapons, violence, gore
- ✅ **Drug Detection** - Drug-related content
- ✅ **Offensive Content** - Hate symbols, offensive gestures
- ✅ **Automatic Rejection** - Images failing moderation are rejected
- ✅ **Confidence Scores** - AI confidence levels stored in database

## Configuration

### 1. Get SightEngine Credentials

1. Visit [SightEngine](https://sightengine.com/)
2. Sign up for an account (Free tier: 2,000 images/month)
3. Go to Dashboard → API Credentials
4. Copy your **API User** and **API Secret**

### 2. Configure Environment Variables

Add to your `docker.env` or `.env`:

```bash
SIGHTENGINE_API_USER=your_api_user_here
SIGHTENGINE_API_SECRET=your_api_secret_here
```

### 3. Restart the Server

```bash
docker compose restart server
```

## How It Works

### Upload Flow

```
1. User uploads image
   ↓
2. Multer validates file type/size
   ↓
3. SightEngine moderates content ← NEW!
   ↓
4. If APPROVED:
   - Upload to DigitalOcean Spaces
   - Save to database with moderation metadata
   - Return success message
   
   If REJECTED:
   - Reject upload
   - Return error with reason
   - Image NOT uploaded
```

### Moderation Categories Checked

| Category | Threshold | Examples |
|----------|-----------|----------|
| **Nudity** | 0.5 | Explicit nudity, sexual content |
| **Gore** | 0.6 | Graphic violence, blood, wounds |
| **Violence** | 0.7 | Weapons, fighting |
| **Offensive** | 0.7 | Hate symbols, offensive gestures |
| **Drugs** | 0.7 | Drug paraphernalia, consumption |
| **Alcohol** | 0.8 | Excessive alcohol consumption |

**Note:** Thresholds are configurable in `src/services/moderationService.ts`

## Database Schema

Images store moderation metadata:

```sql
CREATE TABLE imagem (
  id INT PRIMARY KEY,
  imagem_url VARCHAR(255),
  uploaded_by INT,
  uploaded_at TIMESTAMP,
  file_size BIGINT,
  mime_type VARCHAR(100),
  
  -- Moderation fields
  approved BOOLEAN DEFAULT FALSE,
  ai_confidence DECIMAL(3,2),           -- 0.00 to 1.00
  reason_disapproved VARCHAR(100),       -- "NSFW content detected"
  auto_description TEXT,
  deleted BOOLEAN DEFAULT FALSE
);
```

## API Response

### Success (Image Approved)

```json
{
  "message": "Imagem criada com sucesso"
}
```

### Failure (Image Rejected)

```json
{
  "error": "Imagem rejeitada: NSFW content detected"
}
```

## Fail-Safe Behavior

If SightEngine API is **unavailable** or **not configured**:

- ⚠️ **Images are AUTO-APPROVED** (fail-open strategy)
- Warning logged to console
- Upload proceeds normally
- `approved: true`, `reason: "Moderation service not configured"`

This ensures user experience isn't disrupted by API issues.

### Change to Fail-Closed (Stricter)

To **reject** images when moderation fails, edit `moderationService.ts`:

```typescript
// Change this line in catch block:
return {
  approved: false,  // Change to false for fail-closed
  reason: 'Moderation service error - rejected for safety',
};
```

## Testing

### Unit Tests

Moderation is mocked in tests:

```typescript
// src/services/__mocks__/moderationService.ts
export class ModerationService {
  static moderateImage = jest.fn(async () => ({
    approved: true,  // All images approved in tests
    confidence: 0.95,
  }));
}
```

### Manual Testing

Test with real SightEngine API:

```bash
# 1. Configure credentials in docker.env
SIGHTENGINE_API_USER=your_real_user
SIGHTENGINE_API_SECRET=your_real_secret

# 2. Restart server
docker compose restart server

# 3. Upload test images via API/frontend
# Check console logs for moderation results
```

## Monitoring

### Console Logs

```bash
[ModerationService] Starting image moderation...
[ModerationService] Result: APPROVED (confidence: 0.95)
[ImageService] Successfully uploaded to Spaces: https://...
```

### Database Queries

```sql
-- Images rejected by moderation
SELECT id, uploaded_at, reason_disapproved, ai_confidence
FROM imagem
WHERE approved = FALSE;

-- Images with high AI confidence
SELECT id, uploaded_at, reason_disapproved, ai_confidence
FROM imagem
WHERE ai_confidence > 0.9;
```

## Cost Estimation

### SightEngine Pricing (2025)

| Plan | Monthly Images | Cost |
|------|----------------|------|
| **Free** | 2,000 | $0 |
| **Starter** | 100,000 | $99 |
| **Growth** | 500,000 | $299 |
| **Enterprise** | Custom | Custom |

### Estimated Usage

- Average upload: 100 images/day
- Monthly: ~3,000 images
- **Recommended Plan:** Starter ($99/month)

## Customization

### Adjust Thresholds

Edit `src/services/moderationService.ts`:

```typescript
// Make more strict (fewer rejections)
const NUDITY_THRESHOLD = 0.7;  // Was 0.5

// Make more lenient (more rejections)
const GORE_THRESHOLD = 0.4;    // Was 0.6
```

### Add Custom Categories

```typescript
// Check for celebrities
const result = await this.client
  .check(['nudity', 'wad', 'offensive', 'gore', 'celebrity'])
  .set_file(dataUri);

if (result.celebrity?.matches?.length > 0) {
  approved = false;
  reason = 'Celebrity image detected';
}
```

### Webhook Integration

SightEngine supports webhooks for async moderation:

```typescript
// Configure webhook callback URL
const result = await this.client
  .check(['nudity'])
  .set_file(imageUrl)
  .set_callback('https://yourdomain.com/api/moderation-callback');
```

## Troubleshooting

### Issue: "Moderation service not configured"

**Solution:** Add SightEngine credentials to `docker.env`

### Issue: All images rejected

**Solution:** Check thresholds are not too strict

### Issue: API quota exceeded

**Solution:** Upgrade SightEngine plan or implement caching

### Issue: Slow uploads

**Solution:** 
- SightEngine adds ~500-1000ms latency
- Consider async moderation with webhooks
- Or implement queue system for large volumes

## Security Notes

- ✅ API credentials stored in environment variables (not code)
- ✅ Moderation happens BEFORE upload (no inappropriate content stored)
- ✅ Confidence scores logged for audit trail
- ✅ Fail-open by default (configurable to fail-closed)

## Alternative Services

If you need to switch moderation providers:

1. **Google Cloud Vision** - Enterprise-grade, $1.50/1K images
2. **AWS Rekognition** - AWS ecosystem, $1.00/1K images
3. **NSFWJS** - Free, self-hosted (less accurate)

Implementation is in `src/services/moderationService.ts`

## Support

- SightEngine Docs: https://sightengine.com/docs
- SightEngine Support: support@sightengine.com
- **Feirinha Da Esquina Issues: Create GitHub issue

---

**Last Updated:** 2025-10-28  
**Version:** 1.0.0  
**Status:** ✅ Production Ready
