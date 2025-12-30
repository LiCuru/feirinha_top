# Images System Documentation

## Overview

The Feirinha Da Esquina platform implements a comprehensive image upload and management system with advanced security features, AI-powered content moderation, and cloud storage integration. Images are stored in DigitalOcean Spaces (S3-compatible storage) and can optionally be served through a CDN for better performance.

## Database Schema

### Table: `imagem`

The images are stored in the `imagem` table with the following structure:

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | Integer | Primary Key, Auto-increment | Unique identifier for the image |
| `imagem_url` | String (255) | Required | Full URL to the image in DigitalOcean Spaces (or CDN URL if configured) |
| `uploaded_by` | Integer | Foreign Key → `usuario.id`, Cascade Delete | ID of the user who uploaded the image |
| `uploaded_at` | Timestamp | Default: now() | Timestamp when the image was uploaded |
| `file_size` | BigInt | Nullable | Size of the file in bytes (stored as BigInt to support files up to ~9.2 exabytes) |
| `mime_type` | String (100) | Nullable | MIME type of the image (e.g., 'image/jpeg', 'image/png') |
| `auto_description` | Text | Nullable | AI-generated description of the image content (reserved for future use) |
| `ai_confidence` | Decimal(3,2) | Nullable | Confidence score from AI moderation (0.00 to 1.00) |
| `approved` | Boolean | Default: false | Whether the image passed AI moderation checks |
| `deleted` | Boolean | Default: false | Soft delete flag |
| `reason_disapproved` | String (100) | Nullable | Reason why the image was rejected by moderation |

**Important Notes on `file_size`**:
- Stored as PostgreSQL `BigInt` type for maximum file size support
- Can handle values from -9,223,372,036,854,775,808 to 9,223,372,036,854,775,807 bytes (~9.2 exabytes)
- JavaScript BigInt values are automatically converted to strings in JSON responses using the `serializeForJson()` utility
- Example: Database value `1048576n` → API response `"1048576"` (string)

### Relationships

- **uploaded_by**: Each image belongs to a user (Usuario model)
  - Relation: `Usuario.imagens[]` ↔ `Imagem.usuario`
  - On Delete: CASCADE (if user is deleted, their images are deleted)

### Database Indexes

The table currently has default indexing on:
- Primary key (`id`)
- Foreign key (`uploaded_by`)

**Recommended Additional Indexes** (for production):
```sql
CREATE INDEX idx_imagem_uploaded_at ON imagem(uploaded_at DESC);
CREATE INDEX idx_imagem_approved ON imagem(approved);
CREATE INDEX idx_imagem_deleted ON imagem(deleted);
CREATE INDEX idx_imagem_user_uploaded ON imagem(uploaded_by, uploaded_at DESC);
```

## How It Works

### 1. Upload Process

The image upload process follows these steps:

#### Step 1: Client Upload
- Client sends multipart/form-data POST request to `/imagens`
- Must include authentication token (session-based)
- Image file in request field (typically named 'imagem')

#### Step 2: Multer Validation
**File Filter** (`imagens.controllers.ts`):
- **Size Limit**: 3MB maximum
- **Allowed MIME Types**: 
  - `image/jpeg`
  - `image/jpg`
  - `image/png`
  - `image/gif`
  - `image/webp`
- **Filename Sanitization**: Removes special characters
- **Extension Validation**: Checks file extension matches MIME type
- **Security Filtering**: Blocks suspicious file types (PHP, ASP, JS, SVG, executables)

#### Step 3: File Signature Validation (Optional)
**Magic Number Validation** (`imageService.ts`):
- Currently disabled for backward compatibility
- Validates file headers match declared MIME type
- Detects file type spoofing attempts
- Supported signatures:
  - JPEG: `FF D8 FF`
  - PNG: `89 50 4E 47 0D 0A 1A 0A`
  - GIF: `47 49 46 38`
  - WebP: `52 49 46 46`

#### Step 4: AI Content Moderation
**SightEngine API Integration** (`moderationService.ts`):

The system uses SightEngine's AI to analyze images for inappropriate content:

- **Checked Categories**:
  - Nudity (threshold: 0.5)
  - Gore/graphic content (threshold: 0.6)
  - Weapons/violence (threshold: 0.7)
  - Offensive content (threshold: 0.7)
  - Drugs (threshold: 0.7)
  - Alcohol (threshold: 0.8)

- **Moderation Result**:
  ```typescript
  {
    approved: boolean,
    reason?: string,           // e.g., "NSFW content detected"
    confidence?: number,        // 0.00 to 1.00
    details: {
      nudity: number,
      violence: number,
      weapons: number,
      alcohol: number,
      drugs: number,
      gore: number,
      offensive: number
    }
  }
  ```

- **Fail-Open Policy**: If SightEngine API is unavailable, images are auto-approved to maintain service availability
- **Configuration**: Requires `SIGHTENGINE_API_USER` and `SIGHTENGINE_API_SECRET` environment variables

#### Step 5: Secure Filename Generation
**Format**: `img_{timestamp}_{random5digits}_{random6chars}.{extension}`

Example: `img_1699123456789_42857_x7k2m9.jpg`

This prevents:
- Filename collisions
- Path traversal attacks
- Predictable URLs

#### Step 6: Upload to DigitalOcean Spaces
**SpacesService** (`spacesService.ts`):

- Uses AWS SDK v3 S3 client (S3-compatible)
- Configuration via environment variables:
  - `SPACES_ENDPOINT` (default: nyc3.digitaloceanspaces.com)
  - `SPACES_REGION` (default: nyc3)
  - `SPACES_BUCKET` (default: ecde-images)
  - `SPACES_ACCESS_KEY` (required)
  - `SPACES_SECRET_KEY` (required)
  - `SPACES_CDN_URL` (optional)

- Upload parameters:
  - ACL: `public-read` (images are publicly accessible)
  - Folder: `imagens/` prefix
  - Metadata: Upload timestamp

- Returns:
  ```typescript
  {
    url: string,        // Direct Spaces URL
    cdnUrl?: string,    // CDN URL if configured
    key: string,        // S3 object key (imagens/filename.jpg)
    bucket: string,     // Bucket name
    size: number        // File size in bytes
  }
  ```

#### Step 7: Database Record Creation
- Creates record in `imagem` table
- Stores CDN URL (preferred) or direct Spaces URL
- Includes moderation metadata:
  - `approved`: moderation result
  - `ai_confidence`: highest confidence score
  - `reason_disapproved`: rejection reason if not approved
- File size is stored as BigInt in the database

#### Step 8: JSON Response Serialization
**BigInt Handling** (`jsonSerializer.ts`):

Since JavaScript BigInt values cannot be directly serialized to JSON, all API responses use the `serializeForJson()` utility:

- Recursively converts BigInt values to strings
- Preserves all other data types unchanged
- Works with nested objects and arrays
- Example transformation:
  ```typescript
  // Database record
  { id: 123, file_size: 1048576n, mime_type: "image/jpeg" }
  
  // JSON response (file_size converted to string)
  { id: 123, file_size: "1048576", mime_type: "image/jpeg" }
  ```

This ensures:
- Database can store very large file sizes (up to ~9.2 exabytes)
- API responses are properly formatted JSON
- Client applications receive file sizes as strings that can be parsed as needed

### 2. Retrieval Process

#### Get User Images
**Endpoint**: `GET /imagens/user/:userId`

- Returns all images uploaded by a specific user
- Ordered by upload date (newest first)
- Returns only non-deleted images
- Fields returned: `id`, `uploaded_by`, `imagem_url`, `uploaded_at`, `file_size`, `mime_type`

#### Get Single Image
**Endpoint**: `GET /imagens/:id`

- Retrieves single image by ID
- Validates ID is a positive integer
- Returns 404 if not found

### 3. Deletion Process

**Endpoint**: `DELETE /imagens/:id`

The deletion process:

1. **Validate Image ID**: Must be positive integer
2. **Fetch Image Record**: Get image URL and ownership info
3. **Authorization Check**: If userId provided, verify ownership
4. **Extract Spaces Key**: Parse the S3 key from the URL
5. **Delete from Spaces**: Remove file from DigitalOcean Spaces
6. **Delete from Database**: Remove record from `imagem` table

**Note**: This is a hard delete, not using the `deleted` flag. Consider implementing soft deletes for data retention.

## API Endpoints

### Upload Image
```
POST /imagens
Content-Type: multipart/form-data
Authorization: Bearer {session_token}

Body:
  imagem: (file) - Image file
```

**Success Response** (201):
```json
{
  "message": "Imagem criada com sucesso"
}
```

**Error Responses**:
- 400: File validation failed
- 401: Not authenticated
- 413: File too large (> 3MB)

### Get User Images
```
GET /imagens/user/:userId
```

**Success Response** (200):
```json
[
  {
    "id": 123,
    "uploaded_by": 456,
    "imagem_url": "https://cdn.feirinhadaesquina.com.br/imagens/img_1699123456789_42857_x7k2m9.jpg",
    "uploaded_at": "2024-11-02T18:15:30.000Z",
    "file_size": "245678",
    "mime_type": "image/jpeg"
  }
]
```

### Get Single Image
```
GET /imagens/:id
```

**Success Response** (200):
```json
{
  "id": 123,
  "uploaded_by": 456,
  "imagem_url": "https://cdn.feirinhadaesquina.com.br/imagens/img_1699123456789_42857_x7k2m9.jpg",
  "uploaded_at": "2024-11-02T18:15:30.000Z",
  "file_size": "245678",
  "mime_type": "image/jpeg"
}
```

### Delete Image
```
DELETE /imagens/:id
Authorization: Bearer {session_token}
```

**Success Response** (200):
```json
{
  "message": "Imagem deletada com sucesso"
}
```

## Security Features

### 1. File Validation
- **MIME Type Checking**: Server-side validation
- **File Extension Validation**: Whitelist approach
- **Magic Number Validation**: Detects file type spoofing (optional)
- **Size Limits**: 3MB maximum
- **Malicious File Blocking**: Blocks executables, scripts, SVG

### 2. AI Content Moderation
- **Automated Screening**: Every image analyzed before storage
- **Multiple Categories**: Checks for NSFW, violence, gore, drugs, offensive content
- **Configurable Thresholds**: Adjustable sensitivity per category
- **Metadata Storage**: Moderation results stored for auditing

### 3. Authentication & Authorization
- **Session-based Auth**: Requires valid session token
- **Ownership Validation**: Users can only delete their own images
- **User Tracking**: Each image linked to uploader

### 4. Storage Security
- **Secure Filenames**: Random, unpredictable naming
- **No Path Traversal**: Filename sanitization
- **S3 ACLs**: Controlled access permissions
- **CDN Support**: Optional CDN for DDoS protection

## Environment Variables

Required for full functionality:

```bash
# DigitalOcean Spaces (Required)
SPACES_ACCESS_KEY=your_access_key
SPACES_SECRET_KEY=your_secret_key
SPACES_BUCKET=ecde-images
SPACES_ENDPOINT=nyc3.digitaloceanspaces.com
SPACES_REGION=nyc3
SPACES_CDN_URL=https://cdn.feirinhadaesquina.com.br  # Optional

# SightEngine Moderation (Optional)
SIGHTENGINE_API_USER=your_api_user
SIGHTENGINE_API_SECRET=your_api_secret

# API Base URL
ENDERECO_DE_REDE_DA_API=https://api.feirinhadaesquina.com.br
```

## Future Enhancements

### Planned Features
1. **Image Resizing**: Automatic thumbnail generation
2. **Format Conversion**: Convert to WebP for better compression
3. **Auto-tagging**: AI-powered image description and tagging
4. **Usage Analytics**: Track image views and downloads
5. **Soft Deletes**: Implement `deleted` flag properly
6. **Image Collections**: Group images into albums/galleries
7. **Rate Limiting**: Prevent upload spam
8. **Virus Scanning**: ClamAV integration for malware detection

### Database Schema Evolution
Consider adding:
- `width` and `height` fields for dimensions
- `thumbnail_url` for generated thumbnails
- `tags` relation for searchable tags
- `view_count` for analytics
- `post_id` foreign key to link images to posts

## Testing

Test files located at:
- `/API/tests/images.test.ts` - Main image service tests
- `/API/src/services/__mocks__/spacesService.ts` - Spaces service mock
- `/API/src/services/__mocks__/moderationService.ts` - Moderation service mock

Run tests:
```bash
npm test -- images.test.ts
```

## Migration Scripts

- `/API/scripts/migrate-images-to-spaces.js` - Script for migrating existing images to Spaces

## Troubleshooting

### Images Not Uploading
1. Check Spaces credentials are set
2. Verify bucket permissions (must allow PutObject)
3. Check file size < 3MB
4. Verify MIME type is allowed
5. Check SightEngine API (if moderation enabled)

### Images Not Accessible
1. Verify ACL is `public-read`
2. Check CDN configuration
3. Verify URL format in database
4. Check CORS settings on Spaces bucket

### Moderation Always Rejecting
1. Check SightEngine API quota
2. Review threshold settings in `moderationService.ts`
3. Check image quality/content
4. Verify API credentials

## Related Documentation
- [Security User Endpoints](./SECURITY_USER_ENDPOINTS.md) - Best practices for securing user-facing API endpoints
- [Product Temporal Tables](./PRODUCT_TEMPORAL_TABLES.md) - Temporal database design for tracking changes
- [RBAC Setup](./RBAC_SETUP.md) - Role-based access control implementation
- [Spaces Storage](./SPACES_STORAGE.md) - DigitalOcean Spaces integration details
- [SightEngine Moderation](./SIGHTENGINE_MODERATION.md) - AI content moderation service
