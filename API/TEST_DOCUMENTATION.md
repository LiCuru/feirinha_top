# Image Moderation Tests Documentation
## Date: 2026-01-03

## 📋 Test Files Created/Updated

### 1. New Test File: `tests/imageModeration.test.ts`
Comprehensive test suite for image moderation with `on_display` integration.

### 2. Updated Test File: `tests/postTemporal.test.ts`
Updated to use `on_display` field for soft delete functionality.

## 🧪 Test Coverage

### imageModeration.test.ts

#### Test Suite 1: Image Disapproval and Hiding
Tests the core functionality of disapproving images and automatically hiding them from posts.

**Tests Included:**

1. **"should disapprove an image and hide it from all posts"**
   - Creates 3 posts with the same image (all `on_display: true`)
   - Calls `POST /imagens/:id/disapprove` endpoint
   - Verifies:
     - Response indicates 3 posts hidden
     - Image marked as disapproved in database
     - New temporal records created with `on_display: false`
     - Original records preserved (temporal history)
   - **Validates**: Automated hiding across multiple posts

2. **"should not hide images that are already hidden"**
   - Pre-hides image from one post manually
   - Disapproves image via endpoint
   - Verifies:
     - Only 2 posts hidden (not the already-hidden one)
     - No duplicate hide records created
   - **Validates**: Smart detection of current state

3. **"should require authentication to disapprove"**
   - Calls endpoint without auth token
   - Expects 401 Unauthorized
   - **Validates**: Security/authorization

4. **"should handle non-existent image gracefully"**
   - Calls endpoint with invalid image ID
   - Expects 404 Not Found
   - **Validates**: Error handling

5. **"should allow disapproval without reason (default reason)"**
   - Calls endpoint without providing reason
   - Verifies default reason is used
   - **Validates**: Optional parameters

#### Test Suite 2: Image Approval
Tests the approval functionality and its behavior.

**Tests Included:**

1. **"should approve a previously disapproved image"**
   - Creates disapproved image with hidden posts
   - Calls `POST /imagens/:id/approve` endpoint
   - Verifies:
     - Image marked as approved
     - Disapproval fields cleared
     - Approval metadata set
   - **Validates**: Reversal of disapproval

2. **"should NOT automatically restore on_display after approval"**
   - Approves a disapproved image
   - Verifies `post_imagem.on_display` remains `false`
   - **Validates**: Manual re-linking requirement

3. **"should require authentication to approve"**
   - Calls endpoint without auth token
   - Expects 401 Unauthorized
   - **Validates**: Security/authorization

4. **"should handle non-existent image gracefully"**
   - Calls endpoint with invalid image ID
   - Expects 404 Not Found
   - **Validates**: Error handling

#### Test Suite 3: Complete Moderation Workflow
Tests realistic end-to-end scenarios.

**Tests Included:**

1. **"should handle complete workflow: display → hide → approve → re-display"**
   - Creates image visible in post
   - Disapproves image (verifies hidden)
   - Approves image (verifies still hidden)
   - Post owner manually re-links (verifies visible)
   - Checks complete temporal history (4 records)
   - **Validates**: Full lifecycle management

2. **"should handle multiple disapproval/approval cycles"**
   - Performs two complete cycles:
     - Disapprove → Approve → Re-link
     - Disapprove again
   - Verifies complete history maintained
   - Verifies latest state is correct
   - **Validates**: Repeated operations

#### Test Suite 4: GET Images with on_display Filtering
Tests the retrieval of images with proper filtering.

**Tests Included:**

1. **"should only return images with on_display: true"**
   - Links two images: one visible, one hidden
   - Calls `GET /posts/:id/imagens`
   - Verifies only visible image returned
   - **Validates**: Public API filtering
   - **Note**: Depends on GET endpoint implementation

### postTemporal.test.ts Updates

#### Modified Tests:

1. **"should remove an image link successfully (soft delete with on_display)"**
   - Changed from hard delete to soft delete
   - Now expects `on_display: false` instead of `imagem.deleted: true`
   - Verifies image NOT deleted from system

2. **"should preserve history after removal (temporal system)"**
   - Updated to check temporal records with different `on_display` values
   - Verifies complete history maintained

#### New Tests Added:

3. **"should allow re-displaying an image after removal"**
   - Tests hide → show → hide cycle
   - Verifies temporal history with 3+ records

4. **"should filter out hidden images when getting post images"**
   - Links multiple images with different visibility
   - Verifies hidden images filtered out

5. **"should allow setting on_display to false when linking image"**
   - Tests explicit `on_display: false` parameter
   - Verifies field is saved correctly

6. **"should default on_display to true when not specified"**
   - Tests default behavior
   - Verifies backward compatibility

## 📊 Test Statistics

### imageModeration.test.ts
- **Test Suites**: 4
- **Total Tests**: 11
- **Coverage Areas**:
  - ✅ Disapproval workflow
  - ✅ Approval workflow
  - ✅ Multi-post hiding
  - ✅ Temporal history
  - ✅ Error handling
  - ✅ Authentication
  - ✅ Complete lifecycle

### postTemporal.test.ts Updates
- **Tests Modified**: 2
- **Tests Added**: 4
- **Total New Coverage**: 6 test cases

### Combined Coverage
- **Total Tests Added/Modified**: 17
- **Lines of Test Code**: ~700+
- **Scenarios Covered**: 15+

## 🎯 Test Scenarios Validated

### Security & Authorization
- ✅ Requires authentication for disapproval
- ✅ Requires authentication for approval
- ✅ (TODO: Admin role verification)

### Data Integrity
- ✅ Temporal history preserved
- ✅ Original records not deleted
- ✅ Audit trail complete (who, when, why)
- ✅ Counts accurate

### Business Logic
- ✅ Automatic hiding from all posts
- ✅ Smart detection of already-hidden images
- ✅ No auto-restore on approval
- ✅ Manual re-linking works
- ✅ Multiple cycles supported

### Error Handling
- ✅ Non-existent image (404)
- ✅ Missing authentication (401)
- ✅ Invalid parameters
- ✅ Default values work

### Edge Cases
- ✅ Image already hidden
- ✅ Multiple disapproval cycles
- ✅ Re-approval after disapproval
- ✅ Image linked to many posts

## 🚀 Running the Tests

### Run All Image Moderation Tests:
```bash
npm test -- imageModeration.test.ts
```

### Run All Post Temporal Tests:
```bash
npm test -- postTemporal.test.ts
```

### Run Specific Test Suite:
```bash
npm test -- imageModeration.test.ts -t "Image Disapproval"
```

### Run With Coverage:
```bash
npm test -- --coverage imageModeration.test.ts
```

### Watch Mode:
```bash
npm test -- --watch imageModeration.test.ts
```

## 📝 Test Data Setup

Each test uses the standard `TestSetup.seedTestData()` which creates:
- ✅ 3 test users with passwords
- ✅ Test posts with product and unit data
- ✅ Authentication tokens

Additional setup per test:
- Creates test images (approved/disapproved as needed)
- Links images to posts
- Sets up various `on_display` states

## ⚠️ Known Test Dependencies

### Prerequisites:
1. Database schema must be up to date
2. Prisma client must be regenerated
3. Test database must be accessible
4. Environment variables set

### Test Isolation:
- ✅ Uses `beforeEach` for data setup
- ✅ Uses `afterAll` for cleanup
- ✅ Each test creates its own images/posts
- ✅ No shared state between tests

## 🔍 Debugging Failed Tests

### Common Issues:

1. **"Column does not exist" errors**
   - Run: `npx prisma generate`
   - Verify schema is up to date

2. **"Cannot find module" errors**
   - Check imports
   - Verify file paths
   - Rebuild TypeScript: `npm run build`

3. **"401 Unauthorized" errors**
   - Verify auth token generation
   - Check user creation in seedTestData
   - Verify login endpoints working

4. **"Timeout" errors**
   - Increase Jest timeout: `jest.setTimeout(30000)`
   - Check database connection
   - Verify cleanup not hanging

### Debug Mode:
```bash
# Run with debug output
DEBUG=* npm test -- imageModeration.test.ts

# Run single test
npm test -- imageModeration.test.ts -t "should disapprove an image"
```

## 📋 TODO: Additional Tests Needed

### High Priority:
- [ ] Test admin role verification (not just authentication)
- [ ] Test batch disapproval of multiple images
- [ ] Test disapproval with very large number of posts
- [ ] Test concurrent disapprovals
- [ ] Test webhook/notification on disapproval

### Medium Priority:
- [ ] Test disapproval reason length limits
- [ ] Test disapproval by different admin users
- [ ] Test approval overriding previous disapproval
- [ ] Test metrics/analytics for moderation
- [ ] Test moderation history endpoint

### Low Priority:
- [ ] Performance tests for many posts
- [ ] Load tests for concurrent operations
- [ ] Integration with monitoring/alerting
- [ ] UI integration tests

## 🎯 Success Criteria

All tests should pass with:
- ✅ No database errors
- ✅ Correct temporal records created
- ✅ Accurate counts returned
- ✅ Proper authorization
- ✅ Complete audit trail
- ✅ No data loss

## 📚 Related Files

- `src/services/moderationService.ts` - Service being tested
- `src/services/imageService.ts` - Wrapper service
- `src/controllers/imagens.controllers.ts` - Endpoints being tested
- `banco_de_dados/criacao_das_tabelas.sql` - Database schema
- `IMAGE_MODERATION_UPDATE.md` - Implementation details
- `IMAGE_MODERATION_SUMMARY.md` - Executive summary

