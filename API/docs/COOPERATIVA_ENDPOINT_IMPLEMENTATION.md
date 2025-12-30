# Cooperativa Endpoint Implementation

## Summary
Created a new admin-only endpoint for creating cooperativas with nome, descricao, and optional imagem.

## Changes Made

### 1. Prisma Schema Updates (`prisma/schema.prisma`)
- Added `role` field to `Usuario` model (VARCHAR(20), default 'user')
- Added `created_by` and `created_at` fields to `Cooperativa` model
- Created three new temporal models:
  - `CooperativaNome` - stores cooperativa name history
  - `CooperativaDescricao` - stores cooperativa description history
  - `CooperativaImagem` - links images to cooperativas with temporal tracking

### 2. New Middleware (`src/middleware/adminAuth.ts`)
- `requireAdmin` middleware - checks if authenticated user has admin role
- Returns 403 if user is not admin
- Returns 401 if user is not authenticated

### 3. New Service (`src/services/cooperativaService.ts`)
- `createCooperativa()` - Creates cooperativa with temporal attributes in a transaction:
  - Creates cooperativa record with auto-generated username_slug
  - Adds nome to cooperativa_nome temporal table
  - Adds descricao to cooperativa_descricao temporal table (if provided)
  - Uploads image using existing ImageService (if provided)
  - Links image to cooperativa_imagem temporal table
- `getCooperativaById()` - Retrieves cooperativa with latest nome, descricao, and imagem

### 4. New Controller (`src/controllers/cooperativa.controllers.ts`)
- `createCooperativa` - Handles POST /cooperativas
  - Accepts: cooperativa_nome (required), cooperativa_descricao (optional), cooperativa_imagem (optional file)
  - Uses multer for file upload handling
  - Returns created cooperativa with all attributes
- `getCooperativaById` - Handles GET /cooperativas/:id

### 5. Validation Schema Updates (`src/middleware/validation.ts`)
- Added `cooperativaSchema` for validating cooperativa creation:
  - cooperativa_nome: 2-200 characters, letters, numbers, spaces, and common punctuation
  - cooperativa_descricao: optional, max 1000 characters

### 6. Route Configuration (`src/index.ts`)
- Added imports for cooperativa controllers and admin middleware
- Added `createCooperativaLimiter` (5 cooperativas per hour per user)
- Registered routes:
  - `POST /cooperativas` - Admin only, with authentication, rate limiting, file upload, and validation
  - `GET /cooperativas/:id` - Public, with ID validation

### 7. Session Auth Updates (`src/middleware/sessionAuth.ts`, `src/services/sessionServiceSecure.ts`)
- Added `role` field to user object in session
- Updated session validation to include role in user data

## API Endpoints

### Create Cooperativa (Admin Only)
```
POST /cooperativas
Authorization: Required (Admin role)
Content-Type: multipart/form-data

Body:
- cooperativa_nome: string (required, 2-200 chars)
- cooperativa_descricao: string (optional, max 1000 chars)
- cooperativa_imagem: file (optional, image file, max 3MB)

Response 201:
{
  "message": "Cooperativa criada com sucesso",
  "cooperativa": {
    "id": 1,
    "username_slug": "minha-cooperativa",
    "created_by": 1,
    "created_at": "2025-12-16T20:00:00.000Z",
    "nome": "Minha Cooperativa",
    "descricao": "Descrição da cooperativa",
    "imagem": {
      "id": 1,
      "imagem_url": "https://...",
      ...
    }
  }
}

Errors:
- 401: User not authenticated
- 403: User is not admin
- 400: Validation errors (missing nome, invalid format, etc.)
- 429: Rate limit exceeded (5 per hour)
```

### Get Cooperativa
```
GET /cooperativas/:id

Response 200:
{
  "cooperativa": {
    "id": 1,
    "username_slug": "minha-cooperativa",
    "created_by": 1,
    "created_at": "2025-12-16T20:00:00.000Z",
    "nome": "Minha Cooperativa",
    "descricao": "Descrição da cooperativa",
    "imagem": {
      "id": 1,
      "imagem_url": "https://...",
      ...
    }
  }
}

Errors:
- 400: Invalid ID
- 404: Cooperativa not found
```

## Database Migration Required

After deploying these changes, run the Prisma migration:

```bash
cd API
npx prisma migrate dev --name add_cooperativa_temporal_tables_and_role
```

Or in production:
```bash
npx prisma migrate deploy
```

## Testing

### 1. Create an admin user (if not exists):
```sql
UPDATE usuario SET role = 'admin' WHERE email = 'your-admin@example.com';
```

### 2. Test the endpoint:
```bash
# Login as admin
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "yourpassword"}'

# Create cooperativa (use session cookie from login)
curl -X POST http://localhost:3000/cooperativas \
  -H "Cookie: session=YOUR_SESSION_TOKEN" \
  -F "cooperativa_nome=Cooperativa Teste" \
  -F "cooperativa_descricao=Uma descrição de teste" \
  -F "cooperativa_imagem=@/path/to/image.jpg"

# Get cooperativa
curl http://localhost:3000/cooperativas/1
```

## Security Features
- ✅ Admin-only access via `requireAdmin` middleware
- ✅ Session authentication required
- ✅ Rate limiting (5 cooperativas per hour per user)
- ✅ Input validation and sanitization
- ✅ File upload validation (image types only, max 3MB)
- ✅ SQL injection protection via Prisma ORM
- ✅ Transaction support for data consistency

## Notes
- Username slug is auto-generated from cooperativa_nome
- Duplicate username_slug will return error
- Image upload uses existing ImageService with security validations
- Temporal tables support full history tracking
- The `modification_type` field is set to 'create' for initial values
