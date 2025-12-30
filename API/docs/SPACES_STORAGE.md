# DigitalOcean Spaces Storage - Implementation Guide

**Last Updated:** October 2025  
**Feirinha Da Esquina API Version:** 2.0

---

## 📚 Table of Contents

1. [Overview](#-overview)
2. [Setup & Configuration](#-setup--configuration)
3. [How It Works](#-how-it-works)
4. [Migration Guide](#-migration-guide)
5. [Testing](#-testing)
6. [Troubleshooting](#-troubleshooting)
7. [Cost Analysis](#-cost-analysis)
8. [Best Practices](#-best-practices)

---

## 🎯 Overview

Feirinha Da Esquina API now supports **DigitalOcean Spaces** (S3-compatible object storage) as the primary storage method for images, with automatic fallback to local storage.

### **Why Spaces?**

| Feature | Local Volume ❌ | DigitalOcean Spaces ✅ |
|---------|----------------|------------------------|
| Scalability | Limited by disk | Unlimited |
| Availability | Single point of failure | 99.9% SLA |
| CDN | Requires setup | Built-in |
| Cost | $12+/month | $5/month |
| Backup | Manual | Automatic |
| Multi-server | Complex sync | Shared storage |

---

## 🛠️ Setup & Configuration

### Step 1: Create DigitalOcean Spaces Bucket

1. Log in to [DigitalOcean](https://cloud.digitalocean.com/)
2. Navigate to **Spaces** → **Create Space**
3. Choose:
   - **Region**: Select closest to your users (e.g., `nyc3`, `sfo3`, `ams3`)
   - **Name**: `ecde-images` (or your preferred name)
   - **CDN**: Enable (recommended for faster delivery)
   - **File Listing**: Restrict (for security)

4. Click **Create a Space**

---

### Step 2: Generate Access Keys

1. In DigitalOcean, go to **API** → **Spaces Keys**
2. Click **Generate New Key**
3. Name it: `Feirinha Da Esquina API Production`
4. **Save the credentials immediately** (Secret shown only once):
   - **Key** (Access Key ID): e.g., `DO00ABC123XYZ789`
   - **Secret** (Secret Key): e.g., `abc123xyz789...`

⚠️ **Important:** The Secret is displayed only once. Copy it immediately!

---

### Step 3: Configure Environment Variables

Add the following to your `.env` file:

```bash
# DigitalOcean Spaces Configuration
SPACES_ENDPOINT=nyc3.digitaloceanspaces.com  # Change to your region
SPACES_REGION=nyc3                            # Change to your region
SPACES_BUCKET=ecde-images                     # Your bucket name
SPACES_ACCESS_KEY=DO00ABC123XYZ789            # Your "Key" (Access Key ID)
SPACES_SECRET_KEY=abc123xyz789...             # Your "Secret" (Secret Key)

# Optional: CDN URL (if enabled)
SPACES_CDN_URL=https://ecde-images.nyc3.cdn.digitaloceanspaces.com
```

**Mapping:**
- `SPACES_ACCESS_KEY` = The **"Key"** field from DigitalOcean (Access Key ID)
- `SPACES_SECRET_KEY` = The **"Secret"** field from DigitalOcean (Secret Key)

**Available Regions:**
- `nyc3` - New York 3
- `sfo3` - San Francisco 3
- `ams3` - Amsterdam 3
- `sgp1` - Singapore 1
- `fra1` - Frankfurt 1

---

### Step 4: Verify Configuration

```bash
cd /home/licuru/Desktop/**Feirinha Da Esquina/API
npm run build
node -e "const {SpacesService} = require('./dist/services/spacesService'); console.log(SpacesService.getConfig());"
```

Expected output:
```json
{
  "configured": true,
  "endpoint": "nyc3.digitaloceanspaces.com",
  "region": "nyc3",
  "bucket": "ecde-images",
  "cdnEnabled": true,
  "cdnUrl": "https://ecde-images.nyc3.cdn.digitaloceanspaces.com"
}
```

---

## 🔄 How It Works

### **Upload Flow**

```
┌─────────────────────────────────────────────────────┐
│ Client uploads image via POST /imagens/upload       │
└────────────────┬────────────────────────────────────┘
                 ↓
┌─────────────────────────────────────────────────────┐
│ ImageService.createImage()                          │
├─────────────────────────────────────────────────────┤
│ 1. Validate file (size, type, signature)           │
│ 2. Generate secure filename                        │
│ 3. Check if Spaces is configured                   │
└────────────────┬────────────────────────────────────┘
                 ↓
       ┌─────────────────┐
       │ Spaces configured?
       └────┬────────────┘
            │
     ┌──────┴──────┐
     │ YES         │ NO
     ↓             ↓
┌────────────┐  ┌──────────────┐
│ Upload to  │  │ Save to local│
│ Spaces     │  │ storage      │
│            │  │ (fallback)   │
└────┬───────┘  └──────┬───────┘
     │                 │
     ↓                 ↓
┌────────────────────────────────┐
│ Save URL to database           │
│ - Spaces: CDN URL or direct URL│
│ - Local: /uploads/imagens/...  │
└────────────────────────────────┘
```

### **Delete Flow**

```
┌─────────────────────────────────────────────────────┐
│ Client deletes image via DELETE /imagens/:id        │
└────────────────┬────────────────────────────────────┘
                 ↓
┌─────────────────────────────────────────────────────┐
│ ImageService.deleteImage()                          │
├─────────────────────────────────────────────────────┤
│ 1. Validate ownership                               │
│ 2. Get image URL from database                     │
│ 3. Extract Spaces key from URL (if applicable)     │
└────────────────┬────────────────────────────────────┘
                 ↓
       ┌─────────────────┐
       │ URL from Spaces?
       └────┬────────────┘
            │
     ┌──────┴──────┐
     │ YES         │ NO
     ↓             ↓
┌────────────┐  ┌──────────────┐
│ Delete from│  │ Delete local │
│ Spaces     │  │ file         │
└────┬───────┘  └──────┬───────┘
     │                 │
     └────────┬────────┘
              ↓
┌─────────────────────────┐
│ Delete from database    │
└─────────────────────────┘
```

---

## 🚀 Migration Guide

### **Migrate Existing Images to Spaces**

#### Step 1: Build the Project

```bash
cd /home/licuru/Desktop/**Feirinha Da Esquina/API
npm run build
```

#### Step 2: Test Migration (Dry Run)

```bash
node scripts/migrate-images-to-spaces.js --dry-run
```

Output:
```
╔══════════════════════════════════════════════════════════════╗
║     **Feirinha Da Esquina - Migrate Images to DigitalOcean Spaces            ║
╚══════════════════════════════════════════════════════════════╝

Mode: 🔍 DRY RUN (no changes will be made)
Batch size: 10 images at a time

✅ Spaces Configuration:
   Bucket: ecde-images
   Endpoint: nyc3.digitaloceanspaces.com
   Region: nyc3
   CDN: https://ecde-images.nyc3.cdn.digitaloceanspaces.com

📊 Fetching images from database...
Found 42 images in database

📦 Images to migrate: 42
✓ Already on Spaces: 0

🔍 DRY RUN - Would migrate the following images:

1. ID: 1, URL: http://localhost:3000/uploads/imagens/img_1234.jpg
2. ID: 2, URL: http://localhost:3000/uploads/imagens/img_5678.jpg
...
```

#### Step 3: Run Migration

```bash
node scripts/migrate-images-to-spaces.js
```

**Options:**
- `--dry-run` - Simulate without making changes
- `--batch-size=20` - Process 20 images at a time (default: 10)

#### Step 4: Verify Migration

1. Check database for updated URLs:
```sql
SELECT id, imagem_url FROM imagem LIMIT 5;
```

2. Verify images are accessible:
```bash
curl -I https://ecde-images.nyc3.cdn.digitaloceanspaces.com/imagens/img_1234.jpg
```

3. Test upload/delete functionality

---

## 🧪 Testing

### Test Upload to Spaces

```bash
curl -X POST http://localhost:3000/imagens/upload \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \
  -F "file=@test-image.jpg"
```

Expected response:
```json
{
  "message": "Imagem enviada com sucesso",
  "imagem": {
    "id": 123,
    "imagem_url": "https://ecde-images.nyc3.cdn.digitaloceanspaces.com/imagens/img_123.jpg",
    "uploaded_by": 1,
    "uploaded_at": "2025-10-27T...",
    "file_size": 102400,
    "mime_type": "image/jpeg"
  }
}
```

### Test Delete from Spaces

```bash
curl -X DELETE http://localhost:3000/imagens/123 \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```

### Test Fallback to Local Storage

1. Stop Spaces (remove credentials temporarily):
```bash
unset SPACES_ACCESS_KEY
unset SPACES_SECRET_KEY
```

2. Upload an image - should save locally:
```bash
curl -X POST http://localhost:3000/imagens/upload \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \
  -F "file=@test-image.jpg"
```

3. Response should have local URL:
```json
{
  "imagem_url": "http://localhost:3000/uploads/imagens/img_456.jpg"
}
```

---

## 🔍 Troubleshooting

### Issue 1: "Spaces is not configured"

**Symptoms:**
```
[SpacesService] WARNING: SPACES_ACCESS_KEY or SPACES_SECRET_KEY not configured
```

**Solution:**
1. Check `.env` file has correct variables
2. Restart your application
3. Verify with `SpacesService.isConfigured()`

---

### Issue 2: "Access Denied" on Upload

**Symptoms:**
```
403 Forbidden
Access Denied
```

**Solutions:**

1. **Check Access Keys:**
```bash
# Verify keys are correct
echo $SPACES_ACCESS_KEY
echo $SPACES_SECRET_KEY
```

2. **Check Bucket Permissions:**
   - Go to DigitalOcean Spaces
   - Click on your bucket
   - Check **Permissions** tab
   - Ensure ACL allows uploads

3. **Regenerate Access Keys:**
   - Delete old key in DigitalOcean
   - Generate new key
   - Update `.env`

---

### Issue 3: Images Upload but Return 404

**Symptoms:**
- Upload succeeds
- URL returns 404 Not Found

**Solutions:**

1. **Check CDN URL:**
```bash
# Test direct Spaces URL (not CDN)
curl -I https://ecde-images.nyc3.digitaloceanspaces.com/imagens/img_123.jpg
```

2. **Verify File Exists in Bucket:**
   - Go to DigitalOcean Spaces
   - Browse to `imagens/` folder
   - Check if file exists

3. **Check Public Access:**
   - Ensure ACL is set to `public-read`
   - Verify bucket doesn't restrict file listing

---

### Issue 4: Migration Script Fails

**Symptoms:**
```
❌ Migration failed: Cannot read property 'uploadFile' of undefined
```

**Solutions:**

1. **Build TypeScript first:**
```bash
npm run build
```

2. **Check compiled files:**
```bash
ls dist/services/spacesService.js
```

3. **Run with full path:**
```bash
node /home/licuru/Desktop/**Feirinha Da Esquina/API/scripts/migrate-images-to-spaces.js
```

---

### Issue 5: Slow Upload Times

**Symptoms:**
- Uploads take > 5 seconds
- Timeout errors

**Solutions:**

1. **Choose Closer Region:**
   - Change `SPACES_REGION` to nearest datacenter
   - Redeploy application

2. **Enable CDN:**
```bash
SPACES_CDN_URL=https://ecde-images.nyc3.cdn.digitaloceanspaces.com
```

3. **Optimize Image Size:**
   - Compress images before upload
   - Consider image processing service

---

## 💰 Cost Analysis

### DigitalOcean Spaces Pricing

```
Base Plan:
$5/month includes:
  - 250 GB storage
  - 1 TB outbound transfer

Overage:
  - $0.02/GB storage per month (beyond 250 GB)
  - $0.01/GB transfer (beyond 1 TB)
```

### Example Cost Calculations

#### Small App (100 images/month, 5 MB average)
```
Storage: 500 MB total = $0 (within free tier)
Transfer: ~50 GB/month = $0 (within free tier)
Total: $5/month
```

#### Medium App (1000 images/month, 5 MB average)
```
Storage: 5 GB total = $0 (within free tier)
Transfer: ~500 GB/month = $0 (within free tier)
Total: $5/month
```

#### Large App (10,000 images/month, 5 MB average)
```
Storage: 50 GB total = $0 (within free tier)
Transfer: ~5 TB/month = $40 overage ($0.01 × 4000 GB)
Total: $45/month
```

### vs. Local Storage

#### Current Setup (Estimated)
```
Droplet (50GB): $12/month
Backups: $2.40/month (20% of Droplet cost)
CDN (if added): $20-50/month
Total: $34-64/month
```

#### With Spaces (Recommended)
```
Spaces: $5/month
Smaller Droplet (10GB): $6/month
Total: $11/month

Savings: $23-53/month
```

---

## 📋 Best Practices

### 1. ✅ Enable CDN

Always enable CDN for faster image delivery:

```bash
# .env
SPACES_CDN_URL=https://your-bucket.region.cdn.digitaloceanspaces.com
```

**Benefits:**
- 10x faster image loading
- Reduced origin bandwidth
- Better user experience globally

---

### 2. ✅ Set Proper CORS

If serving images to web frontend:

1. Go to DigitalOcean Spaces
2. Click your bucket → **Settings**
3. Add CORS configuration:

```json
[
  {
    "AllowedOrigins": ["https://feirinhadaesquina.com.br"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

---

### 3. ✅ Implement Image Optimization

Consider adding image processing:

```typescript
// Future enhancement
import sharp from 'sharp';

// Resize and compress before upload
const optimizedBuffer = await sharp(file.buffer)
  .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
  .jpeg({ quality: 85 })
  .toBuffer();

await SpacesService.uploadFile({
  buffer: optimizedBuffer,
  filename,
  mimetype: 'image/jpeg',
});
```

---

### 4. ✅ Monitor Usage

Track your Spaces usage:

1. Go to DigitalOcean → **Spaces** → **Usage**
2. Set up billing alerts
3. Monitor bandwidth trends

---

### 5. ✅ Backup Strategy

Even with Spaces' reliability, maintain backups:

1. **Enable Versioning** (if available in your plan)
2. **Regular exports:**
```bash
# Sync to local backup monthly
s3cmd sync s3://ecde-images /backups/spaces-monthly/
```

3. **Database backups** still critical (URLs point to Spaces)

---

### 6. ✅ Security

1. **Rotate Access Keys** annually
2. **Use IAM policies** (if available)
3. **Monitor access logs**
4. **Never commit keys** to Git

```bash
# .gitignore
.env
.env.local
.env.production
```

---

## 🎓 Summary

### Implementation Checklist

- [ ] Create DigitalOcean Spaces bucket
- [ ] Generate access keys
- [ ] Configure environment variables
- [ ] Test upload functionality
- [ ] Run migration (dry-run first)
- [ ] Verify migrated images
- [ ] Test delete functionality
- [ ] Enable CDN (if not already)
- [ ] Set up CORS (for web frontend)
- [ ] Monitor first week of usage
- [ ] Update backup strategy
- [ ] Optional: Clean up local files

### Key Files

- `src/services/spacesService.ts` - Spaces integration
- `src/services/imageService.ts` - Updated to use Spaces
- `scripts/migrate-images-to-spaces.js` - Migration tool
- `.env` - Configuration (never commit!)

### Next Steps

1. **Configure Spaces** following this guide
2. **Test** upload/delete in development
3. **Migrate** existing images
4. **Deploy** to production
5. **Monitor** for 1 week
6. **Optimize** based on usage patterns

---

**© 2025 **Feirinha Da Esquina Project - DigitalOcean Spaces Integration** ✅
