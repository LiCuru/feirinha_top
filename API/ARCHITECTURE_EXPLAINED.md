# API Architecture: Middleware, Services, and Controllers

## Overview

The API follows a layered architecture pattern that separates concerns into three main layers:
- **Middleware** - Request preprocessing and validation
- **Controllers** - HTTP request/response handling
- **Services** - Business logic and data access

This architecture provides clear separation of concerns, making the code more maintainable, testable, and scalable.

---

## 1. Middleware Layer

### Concept
Middleware functions are executed **before** the controller receives the request. They act as gatekeepers and preprocessors that can:
- Authenticate and authorize users
- Validate request data
- Log activities
- Transform request data
- Block or redirect requests

### Execution Flow
```
HTTP Request → Middleware 1 → Middleware 2 → ... → Controller → Response
```

### Files in `/src/middleware/`

#### `sessionAuth.ts`
**Purpose:** Authenticates users via session tokens

**What it does:**
1. Extracts session token from cookies or Authorization header
2. Validates the session token against the database
3. Checks if the session is expired or invalidated
4. Loads user data and attaches it to `req.user`
5. Rejects unauthorized requests

**Usage:**
```typescript
// Protect routes that require authentication
router.get('/profile', authenticateSession, getProfile);
```

**Key Features:**
- Validates both cookie and Bearer token
- Ensures tokens match if both are provided
- Checks for banned/deleted users
- Updates session activity timestamp
- Extends Express Request type to include `req.user`

#### `adminAuth.ts`
**Purpose:** Authorizes admin-level operations

**What it does:**
1. Assumes `authenticateSession` has already run
2. Checks if `req.user.role === 'ADMIN'`
3. Rejects non-admin users with 403 Forbidden

**Usage:**
```typescript
// Require admin role
router.delete('/users/:id', authenticateSession, requireAdmin, deleteUser);
```

#### `apiKeyAuth.ts`
**Purpose:** Authenticates requests via API keys (for external integrations)

**What it does:**
1. Extracts API key from `X-API-Key` header
2. Validates against stored API keys
3. Attaches API key info to request

**Usage:**
```typescript
// For external services
router.post('/webhook', authenticateApiKey, handleWebhook);
```

#### `validation.ts`
**Purpose:** Validates request body, params, and query strings

**What it does:**
1. Validates data against predefined schemas (e.g., Zod, Joi)
2. Sanitizes input data
3. Returns 400 Bad Request with validation errors

**Usage:**
```typescript
router.post('/users', validateRequest(userSchema), createUser);
```

#### `activityLogger.ts`
**Purpose:** Logs user activities for auditing

**What it does:**
1. Records user actions (login, post creation, etc.)
2. Stores IP address, user agent, timestamps
3. Creates entries in `activity_log` table

**Usage:**
```typescript
// Log specific actions
router.post('/posts', authenticateSession, logActivity('create_post'), createPost);
```

---

## 2. Services Layer

### Concept
Services contain the **business logic** of the application. They:
- Interact with the database (via Prisma)
- Implement business rules and validations
- Handle complex operations
- Are reusable across different controllers
- Return data or throw errors (no HTTP concerns)

### Characteristics
- **Pure business logic** - No HTTP request/response handling
- **Database operations** - All Prisma queries live here
- **Reusability** - Can be called from controllers, tests, or other services
- **Error handling** - Throws custom errors (NotFoundError, ValidationError, etc.)

### Files in `/src/services/`

#### `userService.ts`
**Purpose:** User management operations

**Key Methods:**
- `createUser()` - Creates new user with hashed password
- `getUserById()` - Retrieves user by ID
- `getUserByEmail()` - Retrieves user by email
- `updateUser()` - Updates user profile
- `updatePassword()` - Changes user password with verification
- `deleteUser()` - Soft deletes user account
- `banUser()` - Bans user account
- `validateCredentials()` - Verifies email/password for login

**Example:**
```typescript
// Business logic: Create user and hash password
async createUser(data: CreateUserData) {
    // Check if email exists
    const existing = await prisma.usuario.findUnique({
        where: { email: data.email }
    });
    if (existing) {
        throw new ValidationError('Email já cadastrado');
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(data.senha, 10);
    
    // Create user
    const user = await prisma.usuario.create({
        data: { ...data, senha: hashedPassword }
    });
    
    return user;
}
```

#### `sessionService.ts` & `sessionServiceSecure.ts`
**Purpose:** Session management and authentication

**Key Methods:**
- `createSession()` - Creates new session with secure token
- `validateSession()` - Validates session token and returns user
- `invalidateSession()` - Logs out user
- `cleanupExpiredSessions()` - Removes old sessions
- `getUserSessions()` - Lists all active sessions for a user

**Security Features:**
- Generates cryptographically secure tokens
- Stores hashed tokens in database
- Tracks IP addresses and user agents
- Implements session expiration
- Supports device management

#### `postService.ts`
**Purpose:** Post/content management

**Key Methods:**
- `createPost()` - Creates new post with images
- `getPostById()` - Retrieves single post
- `listPosts()` - Lists posts with filters/pagination
- `updatePost()` - Updates post content
- `deletePost()` - Soft deletes post
- `publishPost()` - Changes post status to published

**Business Logic:**
- Validates ownership before updates
- Handles image associations
- Manages post visibility (draft, published, archived)
- Enforces content policies

#### `imageService.ts`
**Purpose:** Image upload and management

**Key Methods:**
- `uploadImage()` - Uploads to DigitalOcean Spaces (S3-compatible)
- `deleteImage()` - Removes image from storage
- `getImageUrl()` - Generates public URL
- `validateImage()` - Checks file type, size, dimensions

**Integration:**
- Uses `spacesService.ts` for S3 operations
- Stores metadata in database
- Generates thumbnails
- Optimizes images

#### `emailService.ts`
**Purpose:** Email sending (verification, password reset, notifications)

**Key Methods:**
- `sendVerificationEmail()` - Sends email verification link
- `sendPasswordResetEmail()` - Sends password reset link
- `sendNotificationEmail()` - Sends generic notifications

#### Cleanup Services
- `sessionCleanupService.ts` - Removes expired sessions
- `activityLogCleanupService.ts` - Archives old activity logs
- `passwordResetTokenCleanupService.ts` - Removes expired tokens

#### Other Services
- `twoFactorService.ts` - 2FA setup and verification
- `contentModerationService.ts` - Content moderation and filtering
- `moderationService.ts` - User content review
- `passwordHistoryService.ts` - Password history tracking
- `activityLogService.ts` - Activity logging operations
- `sessionDetailService.ts` - Detailed session analytics

---

## 3. Controllers Layer

### Concept
Controllers handle **HTTP request/response** logic. They:
- Receive HTTP requests
- Extract data from request (body, params, query, headers)
- Call appropriate service methods
- Format responses (JSON, status codes)
- Handle errors and send appropriate HTTP responses

### Characteristics
- **HTTP-focused** - Deals with req/res objects
- **Thin layer** - Delegates business logic to services
- **Response formatting** - Transforms service data to JSON
- **Status codes** - Returns appropriate HTTP status codes
- **Error handling** - Catches service errors and returns HTTP errors

### Files in `/src/controllers/`

#### `auth.controllers.ts`
**Purpose:** Authentication endpoints

**Endpoints:**
- `POST /register` - Register new user
- `POST /login` - Login with credentials
- `POST /logout` - Logout and invalidate session
- `POST /verify-email` - Verify email with token
- `POST /forgot-password` - Request password reset
- `POST /reset-password` - Reset password with token
- `GET /me` - Get current user info (requires auth)

**Example:**
```typescript
export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        // 1. Extract data from request
        const { email, senha } = req.body;
        
        // 2. Validate input
        if (!email || !senha) {
            res.status(400).json({ error: 'Email e senha obrigatórios' });
            return;
        }
        
        // 3. Call service (business logic)
        const user = await UserService.validateCredentials(email, senha);
        
        // 4. Create session
        const session = await SecureSessionService.createSession(
            user.id,
            req.ip,
            req.headers['user-agent']
        );
        
        // 5. Set cookie and return response
        res.cookie('session', session.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });
        
        res.status(200).json({
            message: 'Login realizado com sucesso',
            user: { id: user.id, email: user.email }
        });
    } catch (error) {
        // 6. Handle errors
        handleServiceError(error, res);
    }
};
```

#### `usuarios.controllers.ts`
**Purpose:** User management endpoints

**Endpoints:**
- `GET /usuarios/:id` - Get user profile
- `PUT /usuarios/:id` - Update user profile
- `DELETE /usuarios/:id` - Delete user account
- `PATCH /usuarios/:id/password` - Change password
- `GET /usuarios/:id/posts` - Get user's posts

#### `posts.controllers.ts`
**Purpose:** Post CRUD operations

**Endpoints:**
- `POST /posts` - Create new post
- `GET /posts` - List posts (with filters)
- `GET /posts/:id` - Get single post
- `PUT /posts/:id` - Update post
- `DELETE /posts/:id` - Delete post
- `PATCH /posts/:id/publish` - Publish draft

#### `postTemporal.controllers.ts`
**Purpose:** Temporal/scheduled posts

**Endpoints:**
- Posts with publication schedules
- Draft management
- Post scheduling

#### `imagens.controllers.ts`
**Purpose:** Image upload/management

**Endpoints:**
- `POST /imagens` - Upload image
- `DELETE /imagens/:id` - Delete image
- `GET /imagens/:id` - Get image metadata

#### `twoFactor.controllers.ts`
**Purpose:** Two-factor authentication

**Endpoints:**
- `POST /2fa/setup` - Setup 2FA
- `POST /2fa/verify` - Verify 2FA code
- `POST /2fa/disable` - Disable 2FA

---

## Request Flow Example

Let's trace a complete request: **User creates a post**

```
1. HTTP Request
   POST /posts
   Headers: { Authorization: "Bearer abc123..." }
   Body: { titulo: "My Post", conteudo: "..." }

2. Middleware Pipeline
   ↓
   sessionAuth.ts
   - Extracts token "abc123..."
   - Validates session in database
   - Loads user data
   - Sets req.user = { id: "uuid", email: "user@example.com", ... }
   ↓
   activityLogger.ts
   - Logs "create_post" action
   ↓
   validation.ts (if configured)
   - Validates post schema
   - Ensures titulo is string, not empty, etc.

3. Controller (posts.controllers.ts)
   ↓
   export const createPost = async (req, res) => {
       // Extract data
       const { titulo, conteudo } = req.body;
       const userId = req.user.id; // From sessionAuth middleware
       
       // Call service
       const post = await PostService.createPost({
           usuario_id: userId,
           titulo,
           conteudo
       });
       
       // Return response
       res.status(201).json({ post });
   }

4. Service (postService.ts)
   ↓
   async createPost(data) {
       // Business logic
       // - Validate content
       // - Check user permissions
       // - Create post in database
       
       const post = await prisma.post.create({
           data: {
               ...data,
               status: 'draft',
               created_at: new Date()
           }
       });
       
       return post;
   }

5. HTTP Response
   ↓
   201 Created
   { "post": { "id": "uuid", "titulo": "My Post", ... } }
```

---

## Key Design Principles

### 1. Separation of Concerns
- **Middleware** - Authentication, validation, logging
- **Controllers** - HTTP handling
- **Services** - Business logic

### 2. Single Responsibility
Each file/class has one clear purpose:
- `userService.ts` - Only user operations
- `sessionAuth.ts` - Only session validation
- `auth.controllers.ts` - Only auth endpoints

### 3. Dependency Direction
```
Controllers → Services → Database (Prisma)
     ↑
Middleware
```
Controllers depend on services, but services don't know about HTTP.

### 4. Error Handling
- Services throw custom errors (`NotFoundError`, `ValidationError`)
- Controllers catch and convert to HTTP responses
- Middleware can intercept and format errors

### 5. Testability
- Services can be tested without HTTP mocking
- Controllers can be tested with mocked services
- Middleware can be tested with mocked req/res

---

## Code Organization Benefits

### ✅ Maintainability
- Easy to find where logic lives
- Changes isolated to specific layers

### ✅ Reusability
- Services can be called from multiple controllers
- Middleware can be applied to multiple routes

### ✅ Testability
- Each layer can be tested independently
- Services don't need HTTP mocking

### ✅ Scalability
- Easy to add new endpoints (controllers)
- Easy to add new business logic (services)
- Easy to add new preprocessing (middleware)

### ✅ Security
- Authentication/authorization centralized in middleware
- Business rules enforced in services
- Input validation standardized

---

## Common Patterns in This Codebase

### Pattern 1: Authenticated Endpoint
```typescript
// Router
router.get('/profile', authenticateSession, getProfile);

// Controller
export const getProfile = async (req: Request, res: Response) => {
    const userId = req.user.id; // Set by authenticateSession
    const user = await UserService.getUserById(userId);
    res.json({ user });
};
```

### Pattern 2: Admin-Only Endpoint
```typescript
router.delete('/users/:id', authenticateSession, requireAdmin, deleteUser);
```

### Pattern 3: Public Endpoint
```typescript
router.post('/register', register); // No middleware
```

### Pattern 4: Error Handling
```typescript
// Service throws error
throw new NotFoundError('User not found');

// Controller catches and formats
catch (error) {
    handleServiceError(error, res);
    // Returns: 404 { error: 'User not found' }
}
```

---

## Summary

| Layer | Responsibility | Concerns | Returns |
|-------|---------------|----------|---------|
| **Middleware** | Pre-process requests | Auth, validation, logging | `next()` or HTTP error |
| **Services** | Business logic | Data operations, rules | Data or throws error |
| **Controllers** | HTTP handling | Request/response formatting | HTTP response (JSON + status) |

This architecture ensures that:
- Authentication logic isn't duplicated across endpoints
- Business rules are centralized and reusable
- HTTP concerns don't leak into business logic
- Code is testable and maintainable
