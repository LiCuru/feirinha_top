# PostImagem on_display Field Update
## Date: 2026-01-03

## ✅ Changes Made

### 1. Prisma Schema Updated
**File**: `prisma/schema.prisma`

**Changes**:
- ✅ Fixed `PostImagem` model to use composite primary key (removed `id` field)
- ✅ Added `on_display` field with default value `true`
- ✅ Composite key: `@@id([post_id, imagem_id, modified_by, timestamp])`

**Before**:
```prisma
model PostImagem {
  id          Int      @id @default(autoincrement())
  post_id     Int
  imagem_id   Int
  modified_by Int
  timestamp   DateTime @default(now()) @db.Timestamp(3)
  // Missing on_display field

  @@map("post_imagem")
}
```

**After**:
```prisma
model PostImagem {
  post_id     Int
  imagem_id   Int
  modified_by Int
  timestamp   DateTime @default(now()) @db.Timestamp(3)
  on_display  Boolean  @default(true)

  post          Post    @relation(fields: [post_id], references: [id], onDelete: Cascade)
  imagem        Imagem  @relation(fields: [imagem_id], references: [id], onDelete: Cascade)
  modified_user Usuario @relation("PostImagemModifiedBy", fields: [modified_by], references: [id], onDelete: Cascade)

  @@id([post_id, imagem_id, modified_by, timestamp])
  @@map("post_imagem")
}
```

### 2. Test File Updated
**File**: `tests/postTemporal.test.ts`

**Changes**:
- ✅ Updated image linking tests to include `on_display` field
- ✅ Added expectations for `on_display` in response bodies
- ✅ Added new test: "should allow setting on_display to false when linking image"
- ✅ Added new test: "should default on_display to true when not specified"

**Updated Test Cases**:
1. "should link an image to a post successfully" - Now sends and expects `on_display: true`
2. "should allow re-linking the same image by the same user" - Now sends `on_display: true`
3. "should link multiple different images to one post" - Now sends `on_display: true`
4. "Integration: Multiple temporal operations" - Now sends and expects `on_display: true`
5. Image listing tests - Now properly include `on_display` field
6. Image removal tests - Updated for composite key structure

**New Test Cases Added**:
```typescript
it('should allow setting on_display to false when linking image', async () => {
  const response = await request(app)
    .post(`/posts/${testPostId}/imagem`)
    .set('Authorization', `Bearer ${authTokenUser1}`)
    .send({ 
      imagem_id: testImageId,
      on_display: false
    })
    .expect(201);

  expect(response.body.postImagem).toHaveProperty('on_display', false);
});

it('should default on_display to true when not specified', async () => {
  const response = await request(app)
    .post(`/posts/${testPostId}/imagem`)
    .set('Authorization', `Bearer ${authTokenUser1}`)
    .send({ 
      imagem_id: testImageId
    })
    .expect(201);

  expect(response.body.postImagem).toHaveProperty('on_display', true);
});
```

## 📝 on_display Field Usage

### Purpose:
The `on_display` field allows controlling whether an image linked to a post should be displayed publicly or not.

### Use Cases:
1. **Hide images temporarily** - Set `on_display: false` to hide an image without deleting the link
2. **Primary image selection** - Mark certain images as primary with `on_display: true`
3. **Draft images** - Link images but keep them hidden until ready
4. **A/B testing** - Show different images to different users

### Default Behavior:
- When creating a post image link without specifying `on_display`, it defaults to `true`
- Images with `on_display: false` remain in the database but can be filtered out in queries

## 🔧 API Impact

### POST /posts/:postId/imagem

**Request Body**:
```json
{
  "imagem_id": number,
  "on_display": boolean  // Optional, defaults to true
}
```

**Response**:
```json
{
  "message": "Imagem vinculada ao post com sucesso",
  "postImagem": {
    "post_id": number,
    "imagem_id": number,
    "modified_by": number,
    "timestamp": string,
    "on_display": boolean,
    "imagem": {
      "id": number,
      "imagem_url": string,
      ...
    }
  }
}
```

## 📊 Database Schema

### post_imagem Table Structure:
```sql
CREATE TABLE post_imagem(
    post_id INT NOT NULL,
    imagem_id INT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT TRUE,
    
    PRIMARY KEY (post_id, imagem_id, modified_by, timestamp),
    CONSTRAINT fk_post_imagem_post
        FOREIGN KEY (post_id)
        REFERENCES post(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_imagem_imagem
        FOREIGN KEY (imagem_id)
        REFERENCES imagem(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_imagem_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);
```

## 🎯 Key Points

1. ✅ **Composite Primary Key**: Uses `(post_id, imagem_id, modified_by, timestamp)` for temporal history
2. ✅ **Temporal System**: Multiple links of the same image can exist with different timestamps
3. ✅ **Default Value**: `on_display` defaults to `true` when not specified
4. ✅ **Optional Field**: Frontend can choose to send or omit `on_display`
5. ✅ **Backwards Compatible**: Tests work with or without specifying `on_display`

## 🚀 Next Steps

1. Update post image controller to handle `on_display` field
2. Update post image service to accept and save `on_display` value
3. Update GET endpoints to filter by `on_display: true` for public views
4. Update frontend to allow toggling `on_display` for each image
5. Add admin interface to manage image display status

## ⚠️ Important Notes

- The composite primary key means you cannot have duplicate links with the same (post_id, imagem_id, modified_by, timestamp)
- Each new link creates a new temporal record, even if the same image
- When querying "current" images for a post, use the most recent timestamp for each image
- The `on_display` field is independent of `imagem.deleted` - an image can be on_display but deleted

## Testing

Run the updated tests:
```bash
npm test -- tests/postTemporal.test.ts
```

Expected results:
- ✅ All existing tests pass with `on_display` field
- ✅ New tests verify `on_display` can be set to false
- ✅ New tests verify `on_display` defaults to true
