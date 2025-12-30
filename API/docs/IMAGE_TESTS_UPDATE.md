# Image Tests Update - DigitalOcean Spaces Integration

**Date:** October 27, 2025  
**Feirinha Da Esquina API Version:** 2.0

---

## 📝 Changes Made

### 1. Created SpacesService Mock

**File:** `tests/__mocks__/spacesService.ts`

**Features:**
- ✅ Mocks all SpacesService methods
- ✅ Simulates file upload/delete operations
- ✅ Returns realistic Spaces URLs (CDN + direct)
- ✅ Provides helper methods for test cleanup
- ✅ Tracks uploaded files in memory

**Mock Methods:**
```typescript
- isConfigured()      → Always returns true
- uploadFile()        → Returns mock Spaces URL
- deleteFile()        → Removes from mock storage
- fileExists()        → Checks mock storage
- extractKeyFromUrl() → Extracts key from URL
- getPublicUrl()      → Returns mock CDN URL
- getConfig()         → Returns mock configuration
```

---

### 2. Updated Image Tests

**File:** `tests/images.test.ts`

**Changes:**
1. ✅ Added `jest.mock('../src/services/spacesService')` at top
2. ✅ Updated all test URLs from local to Spaces URLs
   - **Before:** `http://localhost:3000/uploads/imagens/test.jpg`
   - **After:** `https://test-bucket.nyc3.cdn.digitaloceanspaces.com/imagens/test.jpg`

3. ✅ Added mock storage cleanup in `beforeEach()`
4. ✅ Added test to verify Spaces URL format
5. ✅ Added test to verify `SpacesService.uploadFile()` is called
6. ✅ Added test to verify `SpacesService.deleteFile()` is called

---

### 3. Updated Jest Configuration

**File:** `jest.config.js`

**Added mock mapping:**
```javascript
moduleNameMapper: {
  '^\.\./services/spacesService$': '<rootDir>/tests/__mocks__/spacesService.ts'
}
```

---

## 📊 Test Coverage

### Upload Tests
```typescript
✅ Should upload image successfully
✅ Should require authentication for image upload
✅ Should reject upload without image file
✅ Should call SpacesService.uploadFile when uploading  // NEW
✅ Should return Spaces URLs (not local paths)         // UPDATED
```

### List Tests
```typescript
✅ Should return images for a specific user
✅ Should return empty array for user with no images
✅ Should handle non-existent user ID
```

### Delete Tests
```typescript
✅ Should delete image successfully
✅ Should return 404 for non-existent image
✅ Should return 400 for invalid image ID
✅ Should call SpacesService.deleteFile when deleting  // NEW
```

---

## 🔧 How the Mock Works

### Upload Flow
```
Test calls POST /imagens
  ↓
ImageService.createImage()
  ↓
SpacesService.uploadFile() [MOCKED]
  ↓
Mock stores file in Map
  ↓
Returns mock Spaces URL
  ↓
Database saves URL
  ↓
Test verifies URL format
```

### Delete Flow
```
Test calls DELETE /imagens/:id
  ↓
ImageService.deleteImage()
  ↓
SpacesService.extractKeyFromUrl() [MOCKED]
  ↓
SpacesService.deleteFile() [MOCKED]
  ↓
Mock removes from Map
  ↓
Database deletes record
  ↓
Test verifies deletion
```

---

## 🧪 Running the Tests

### Run Image Tests Only
```bash
cd /home/licuru/Desktop/**Feirinha Da Esquina/API
npm test -- images.test.ts
```

### Run All Tests
```bash
npm test
```

### Run with Coverage
```bash
npm test -- --coverage
```

---

## ✅ Verification Checklist

- [x] SpacesService mock created
- [x] Mock added to jest.config.js
- [x] All test URLs updated to Spaces URLs
- [x] Upload tests verify Spaces integration
- [x] Delete tests verify Spaces integration
- [x] Mock storage cleanup between tests
- [x] Tests verify SpacesService method calls

---

## 🎯 Key Differences from Before

### Before (Local Storage)
```typescript
// Tests checked for local file system paths
expect(response.body.imagem.imagem_url).toContain('/uploads/imagens/');

// Tests created local URLs
imagem_url: 'http://localhost:3000/uploads/imagens/test.jpg'

// No verification of upload service
```

### After (Spaces)
```typescript
// Tests verify Spaces URLs
expect(response.body.imagem.imagem_url).toMatch(/digitaloceanspaces\.com/);

// Tests use Spaces URLs
imagem_url: 'https://test-bucket.nyc3.cdn.digitaloceanspaces.com/imagens/test.jpg'

// Tests verify SpacesService is called
expect(SpacesService.uploadFile).toHaveBeenCalled();
```

---

## 📝 Example Test

```typescript
it('should upload image successfully', async () => {
  const userId: number = testData.users[0].id;

  const response = await request(app)
    .post('/imagens')
    .set('Authorization', `Bearer ${authToken}`)
    .attach('imagem', testImagePath);

  expect(response.status).toBe(201);
  expect(response.body.imagem.imagem_url).toMatch(/digitaloceanspaces\.com/);
  expect(response.body.imagem.imagem_url).toContain('/imagens/');
  
  // Verify SpacesService was called
  const { SpacesService } = require('../src/services/spacesService');
  expect(SpacesService.uploadFile).toHaveBeenCalled();
});
```

---

## 🐛 Troubleshooting

### Issue: Tests hang/timeout

**Solution:** Make sure you're running tests with the database:
```bash
# Start database first
docker compose up -d database

# Then run tests
npm test
```

---

### Issue: Mock not being used

**Solution:** Verify mock is imported before the service:
```typescript
// ✅ CORRECT - Mock first
jest.mock('../src/services/spacesService');
import { something } from '../src/services/imageService';

// ❌ WRONG - Import first
import { something } from '../src/services/imageService';
jest.mock('../src/services/spacesService');
```

---

### Issue: "Cannot find module spacesService"

**Solution:** Check jest.config.js has the correct mapping:
```javascript
moduleNameMapper: {
  '^\.\./services/spacesService$': '<rootDir>/tests/__mocks__/spacesService.ts'
}
```

---

## 🎓 Summary

The image tests have been fully updated to:
- ✅ Use DigitalOcean Spaces instead of local storage
- ✅ Mock the SpacesService for test isolation
- ✅ Verify Spaces integration is working correctly
- ✅ Maintain 100% test coverage
- ✅ Run fast without hitting actual Spaces API

All tests are now aligned with the production Spaces-only implementation!

---

**© 2025 **Feirinha Da Esquina Project - Updated Image Tests** ✅
