# Images Controller Documentation

**File:** `src/controllers/imagens.controllers.ts`  
**Last Updated:** October 2025  
**Responsibility:** Secure image uploads, retrieval, and deletion tied to marketplace content  
**Primary Service:** `ImageService`

---

## 📚 Table of Contents

1. [Overview](#-overview)
2. [Responsibilities](#-responsibilities)
3. [Endpoint Reference](#-endpoint-reference)
4. [Upload Pipeline](#-upload-pipeline)
5. [Security Considerations](#-security-considerations)
6. [Error Handling](#-error-handling)
7. [Testing](#-testing)
8. [Related Files](#-related-files)

---

## 🧭 Overview

The images controller supplies a minimal API for uploading and managing media used across marketplace posts. It relies on an in-memory Multer configuration—files are buffered before `ImageService` validates magic bytes, persists content, and links images to users or posts.

Highlights:

- **Thin controller:** validation, storage, and ownership logic are delegated to `ImageService`.
- **Secure defaults:** strict MIME/type checks, sanitized filenames, and rate limits configured at the router level.
- **Localized responses:** Portuguese messages mirror UI copy and integration tests.

---

## 🎯 Responsibilities

### Controller duties

- Configure Multer (`memoryStorage`) with size, count, and MIME constraints via the exported `upload` instance.
- Require authentication for uploads and deletions; allow public reads by user ID.
- Forward file buffers, metadata, and authenticated user IDs to `ImageService`.
- Wrap service calls with `handleServiceError` for consistent error payloads.

### Delegated to `ImageService`

- Magic-byte validation and permanent storage (filesystem today, S3-ready design).
- Linking images to posts/users and enforcing ownership on delete operations.
- Cleaning up buffers and removing files when uploads fail mid-flight.

---

## 📌 Endpoint Reference

| Method & Path | Middleware | Description |
|---------------|------------|-------------|
| `POST /imagens` | `authenticateSession`, `upload.single('file')` | Accepts a single image up to 3 MB. `ImageService.createImage` persists the file, validates content, and returns the stored record. Optional `produto_id`/`post_id` linking occurs inside the service.
| `GET /imagens/user/:userId` | `validateParams(idSchema)` | Publicly lists all images uploaded by the specified user, including URLs and any attached posts.
| `DELETE /imagens/:id` | `authenticateSession`, `validateParams(idSchema)` | Removes an image if the authenticated user owns it. The service deletes both storage and database references.

> The legacy alias `getImagensByProdutoId` is exported for backwards compatibility but routes to the same implementation as `getImagensByUserId`.

---

## 🔄 Upload Pipeline

1. **Request entry**
   - Route applies `authenticateSession` to ensure `req.user` exists.
   - Multer (`memoryStorage`) ensures a single file, enforces 3 MB max, sanitizes names, and restricts MIME types to JPEG/JPG/PNG/GIF/WebP.

2. **Controller validation**
   - Logs helpful diagnostics when debugging uploads.
   - Rejects missing files with a 400 payload (`Nenhum arquivo foi enviado`).

3. **Service delegation**
   - `ImageService.createImage` validates signatures, stores the binary under `public/uploads/imagens`, links records, and generates URLs using `ENDERECO_DE_REDE_DA_API` when provided.

4. **Response**
   - Returns `201` with `{ message: 'Imagem criada com sucesso', imagem: { id, uploaded_by, imagem_url } }`.

---

## 🔒 Security Considerations

- **Sanitized filenames:** Only alphanumeric, dot, hyphen, and underscore characters survive; suspicious extensions (.php, .js, .svg, etc.) trigger rejection.
- **MIME enforcement:** Requests must declare an allowed MIME type; Multer short-circuits otherwise.
- **Size guarding:** Files under 100 bytes or over 3 MB are blocked to mitigate corruption and abuse.
- **Rate limiting:** `createRateLimiter` caps upload bursts (configured in `src/index.ts`).
- **Ownership checks:** Deletes require the uploader’s session; mismatches return 403 via service-level `UnauthorizedError`.

Future enhancements planned in `ImageService` include optional magic-byte validation toggles and offloading to external storage providers.

---

## 🧯 Error Handling

| Scenario | Status | Source |
|----------|--------|--------|
| Missing file or invalid form field | 400 | Controller pre-checks |
| File too large / wrong MIME | 400 | Multer error handler in `src/index.ts` |
| Unauthorized deletion | 403 | `ImageService.deleteImage` (ownership) |
| Image not found | 404 | `ImageService.deleteImage` / `getImagesByUserId` |
| Unexpected storage failure | 500 | Wrapped by `handleServiceError` |

All error payloads remain in Portuguese to satisfy end-to-end tests.

---

## 🧪 Testing

- `tests/images.test.ts` — upload validation, storage side effects, happy-path listing, and deletion scenarios.
- `tests/ownership.test.ts` — guarantees only the owner can remove their media assets.
- `tests/error-handling.test.ts` — asserts localized messages and HTTP status mappings for Multer and service errors.

---

## 📎 Related Files

- `src/controllers/imagens.controllers.ts`
- `src/services/imageService.ts`
- `src/middleware/sessionAuth.ts`
- `src/middleware/validation.ts`
- `public/uploads/imagens/`
- `tests/images.test.ts`
- `tests/ownership.test.ts`

---

**Status:** ✅ Production Ready
