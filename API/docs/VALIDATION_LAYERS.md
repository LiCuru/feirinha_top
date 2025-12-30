# Feirinha Da Esquina API - Validation Strategy Across All Layers

**Last Updated:** October 2025  
**Feirinha Da Esquina API Version:** 2.0 (Refactored)

---

## 📚 Table of Contents

1. [Overview](#-overview)
2. [Why Multi-Layer Validation?](#-why-multi-layer-validation)
3. [Layer 1: Middleware Validation](#-layer-1-middleware-validation)
4. [Layer 2: Controller Validation](#-layer-2-controller-validation)
5. [Layer 3: Service Layer Validation](#-layer-3-service-layer-validation)
6. [Layer 4: Database Constraints](#-layer-4-database-constraints)
7. [Validation Flow Examples](#-validation-flow-examples)
8. [Best Practices](#-best-practices)
9. [Common Validation Patterns](#-common-validation-patterns)

---

## 🎯 Overview

The Feirinha Da Esquina API implements a **defense-in-depth** validation strategy with validation checks at four distinct layers:

```
┌─────────────────────────────────────────────────┐
│              HTTP Request (Client)               │
└─────────────────┬───────────────────────────────┘
                  ↓
         ┌────────────────────┐
         │  LAYER 1: MIDDLEWARE  │
         │  • Joi Schema Validation │
         │  • Input Sanitization    │
         │  • XSS Prevention        │
         │  • Rate Limiting         │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │  LAYER 2: CONTROLLER │
         │  • Basic Checks         │
         │  • Required Fields      │
         │  • Type Validation      │
         │  • Authentication Check │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │  LAYER 3: SERVICE    │
         │  • Business Rules      │
         │  • Data Sanitization   │
         │  • Ownership Checks    │
         │  • Complex Validation  │
         │  • Transaction Logic   │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │  LAYER 4: DATABASE   │
         │  • Unique Constraints  │
         │  • Foreign Keys        │
         │  • NOT NULL Rules      │
         │  • Data Types          │
         └────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────┐
│              HTTP Response (Client)              │
└─────────────────────────────────────────────────┘
```

---

## 🛡️ Why Multi-Layer Validation?

This is **NOT an architectural flaw** - it's a security and reliability best practice called **Defense in Depth**.

### Benefits

1. **Security**: Multiple checkpoints prevent malicious data from reaching critical systems
2. **Early Rejection**: Invalid requests fail fast at middleware, saving resources
3. **Clear Separation**: Each layer has distinct responsibilities
4. **Maintainability**: Validation logic is organized and testable
5. **Resilience**: If one layer fails, others provide backup protection
6. **Type Safety**: Different validation methods catch different error types

### Layer Responsibilities

| Layer | Purpose | Example |
|-------|---------|---------|
| **Middleware** | HTTP-level validation, format checking | Email format, password strength regex |
| **Controller** | Request context, authentication | User logged in? Required fields present? |
| **Service** | Business rules, domain logic | Email already registered? Password in history? |
| **Database** | Data integrity, constraints | Unique emails, foreign key relations |

---

## 🔧 Layer 1: Middleware Validation

**Location:** `src/middleware/validation.ts`

### Responsibilities

- Input format validation using **Joi schemas**
- String sanitization (XSS prevention)
- Data type coercion and normalization
- Rate limiting
- Early request rejection

### Joi Schema Examples

#### User Registration Schema
```typescript
export const usuarioSchema = Joi.object({
    nome: Joi.string()
        .trim()
        .min(2)
        .max(100)
        .pattern(NOME_WHITELIST)  // Only letters, spaces, hyphens, apostrophes
        .required()
        .messages({
            'string.empty': 'Nome é obrigatório',
            'string.min': 'Nome deve ter pelo menos 2 caracteres',
            'string.max': 'Nome deve ter no máximo 100 caracteres',
            'string.pattern.base': 'Nome deve conter apenas letras, espaços, hífens e apostrofes'
        }),
    email: Joi.string()
        .email({ minDomainSegments: 2 })
        .trim()
        .lowercase()
        .max(255)
        .required(),
    senha: Joi.string()
        .min(8)
        .max(128)
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        .required()
        .messages({
            'string.pattern.base': 'Senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial'
        })
});
```

#### Post Creation Schema
```typescript
export const postSchema = Joi.object({
    nome: Joi.string()
        .trim()
        .min(2)
        .max(200)
        .pattern(PRODUTO_NOME_WHITELIST)  // Letters, numbers, spaces, common punctuation
        .required(),
    preco: Joi.alternatives()
        .try(
            Joi.number().positive().precision(2).max(999999.99),
            Joi.string().pattern(PRECO_WHITELIST)  // Numbers with decimal separator
        )
        .optional(),
    descricao: Joi.string()
        .trim()
        .max(1000)
        .optional(),
    tipo: Joi.string()
        .trim()
        .min(2)
        .max(100)
        .required()
});
```

### Sanitization Functions

```typescript
// HTML/XSS sanitization
const sanitizeHtml = (input: string): string => {
    return input
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')  // Remove script tags
        .replace(/<[^>]*>/g, '')  // Remove HTML tags
        .replace(/javascript:/gi, '')  // Remove javascript: protocol
        .replace(/on\w+\s*=/gi, '');  // Remove event handlers
};

// General string sanitization
export const sanitizeString = (input: string): string => {
    const cleaned = sanitizeHtml(input);
    const whitelisted = cleaned.replace(/[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-.()&]/g, '');
    return validator.trim(whitelisted);
};

// Name-specific sanitization
export const sanitizeName = (input: string): string => {
    const cleaned = sanitizeHtml(input);
    const whitelisted = cleaned.replace(/[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ\s'-]/g, '');
    return validator.trim(whitelisted);
};

// Email sanitization
export const sanitizeEmail = (email: string): string => {
    const trimmed = validator.trim(email.toLowerCase());
    return sanitizeHtml(trimmed);
};

// Price sanitization
export const sanitizePrice = (input: string): string => {
    const whitelisted = input.replace(/[^0-9,.]/g, '');
    const parts = whitelisted.split(/[,.]/);
    if (parts.length > 2) {
        return parts[0] + ',' + parts[1];
    }
    return whitelisted;
};

// Numeric conversion
export const sanitizeNumeric = (input: any): number | null => {
    if (typeof input === 'number') return input;
    if (typeof input === 'string') {
        const normalized = input.replace(/,/, '.');
        const parsed = parseFloat(normalized);
        return isNaN(parsed) ? null : parsed;
    }
    return null;
};
```

### File Upload Validation

```typescript
export const validateImageFile = (file: any): { isValid: boolean; errors: string[] } => {
    const errors: string[] = [];
    
    if (!file) {
        errors.push('Nenhum arquivo foi enviado');
        return { isValid: false, errors };
    }
    
    // Size validation
    if (file.size > 3 * 1024 * 1024) {
        errors.push('Arquivo muito grande. Tamanho máximo: 3MB');
    }
    
    if (file.size < 100) {
        errors.push('Arquivo muito pequeno ou corrompido');
    }
    
    // MIME type validation
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedMimeTypes.includes(file.mimetype?.toLowerCase())) {
        errors.push('Tipo de arquivo inválido. Use apenas: JPEG, PNG, GIF, WebP');
    }
    
    // Dangerous extensions check
    const dangerousExtensions = ['.php', '.asp', '.jsp', '.js', '.html', '.htm', '.exe', '.bat', '.cmd', '.svg'];
    const filename = (file.originalname || '').toLowerCase();
    if (dangerousExtensions.some(ext => filename.includes(ext))) {
        errors.push('Tipo de arquivo não permitido por motivos de segurança');
    }
    
    return { isValid: errors.length === 0, errors };
};
```

### Rate Limiting

Feirinha Da Esquina API implements **three types of rate limiting** based on endpoint requirements:

#### 1. IP-Based Rate Limiting (Public Endpoints)
```typescript
export const createIPRateLimiter = (windowMs: number, max: number, message: string) => {
    const requests = new Map<string, { count: number; resetTime: number }>();
    
    return (req: Request, res: Response, next: NextFunction): void => {
        const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
        // ... tracks by IP address
    };
};
```

**Use for:** Login, registration, password reset (prevents brute force)

#### 2. User-Based Rate Limiting (Authenticated Endpoints)
```typescript
export const createUserRateLimiter = (windowMs: number, max: number, message: string) => {
    const requests = new Map<string, { count: number; resetTime: number }>();
    
    return (req: Request, res: Response, next: NextFunction): void => {
        const userKey = `user:${req.user.id}`;
        // ... tracks by user ID (fair per-user limits)
    };
};
```

**Use for:** Creating posts, uploading images (fair resource allocation)

#### 3. Hybrid Rate Limiting (Sensitive Operations)
```typescript
export const createHybridRateLimiter = (
    windowMs: number, 
    maxPerUser: number, 
    maxPerIP: number,
    messageUser: string,
    messageIP: string
) => {
    // ... checks BOTH IP and user limits
};
```

**Use for:** 2FA operations, account deletion (maximum security)

**See:** [RATE_LIMITING.md](./RATE_LIMITING.md) for complete documentation

### Usage in Routes

```typescript
// In src/index.ts
taskRouter.post('/register',
    sanitizeBody,                    // Sanitize input
    validateBody(registerSchema),    // Validate with Joi
    register                         // Controller function
);

taskRouter.post('/posts',
    authenticateSession,             // Auth check
    sanitizeBody,                    // Sanitize
    validateBody(postSchema),        // Validate
    createPost                       // Controller
);
```

---

## 🎮 Layer 2: Controller Validation

**Location:** `src/controllers/*.controllers.ts`

### Responsibilities

- Extract and validate request context (user, params, body)
- Check authentication status
- Verify required fields are present
- Basic type checking
- Format HTTP responses
- Delegate to service layer

### Authentication Validation Example

```typescript
// src/controllers/posts.controllers.ts
export const createPost = async (req: Request, res: Response): Promise<void> => {
  try {
    const { nome, preco, descricao, tipo } = req.body;

    // CONTROLLER VALIDATION: Check authentication
    if (!req.user) {
      res.status(401).json({ 
        error: 'Usuário não autenticado',
        details: ['É necessário estar logado para criar um post']
      });
      return;
    }

    // Delegate to service layer
    const post = await PostService.createPost({
      nome,
      preco,
      descricao,
      tipo,
      userId: req.user.id
    });

    res.status(201).json({
      message: 'Post criado com sucesso',
      post
    });
  } catch (error) {
    handleServiceError(error, res);
  }
};
```

### Required Field Validation Example

```typescript
// src/controllers/auth.controllers.ts
export const register = async (req: Request, res: Response): Promise<void> => {
    try {
        const { nome, email, senha } = req.body;

        // CONTROLLER VALIDATION: Required fields check
        if (!nome || !email || !senha) {
            res.status(400).json({
                error: 'Dados obrigatórios ausentes',
                details: ['Nome, email e senha são obrigatórios']
            });
            return;
        }

        // Delegate to service
        const user = await UserService.createUser({ nome, email, senha });

        res.status(201).json({
            message: 'Usuário registrado com sucesso',
            user
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};
```

### Parameter Validation Example

```typescript
export const getPostById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    // CONTROLLER VALIDATION: Parse and validate ID
    const postId = parseInt(id, 10);
    
    if (isNaN(postId) || postId <= 0) {
      res.status(400).json({
        error: 'ID inválido',
        details: ['O ID do post deve ser um número positivo']
      });
      return;
    }

    const post = await PostService.getPostById(postId);
    res.json(post);
  } catch (error) {
    handleServiceError(error, res);
  }
};
```

---

## ⚙️ Layer 3: Service Layer Validation

**Location:** `src/services/*.ts`

### Responsibilities

- **Business rule validation**
- Data sanitization (defense in depth)
- Complex validation logic
- Ownership verification
- Database existence checks
- Cross-entity validation
- Password history checking
- Email uniqueness
- Account status verification

### Business Rule Validation

```typescript
// src/services/userService.ts
static async createUser(userData: CreateUserData) {
    const { nome, email, senha, whatsapp, instagram, facebook } = userData;

    // SERVICE VALIDATION: Sanitize inputs (defense in depth)
    const sanitizedNome = sanitizeString(nome);
    const sanitizedEmail = sanitizeEmail(email);
    const sanitizedWhatsapp = whatsapp ? sanitizeString(whatsapp) : null;
    const sanitizedInstagram = instagram ? sanitizeString(instagram) : null;
    const sanitizedFacebook = facebook ? sanitizeString(facebook) : null;

    // SERVICE VALIDATION: Business rules
    if (sanitizedNome.length < 2 || sanitizedNome.length > 100) {
        throw new ValidationError('Nome deve ter entre 2 e 100 caracteres');
    }

    if (sanitizedWhatsapp && sanitizedWhatsapp.length > 20) {
        throw new ValidationError('WhatsApp deve ter no máximo 20 caracteres');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(sanitizedEmail)) {
        throw new ValidationError('Formato de email inválido');
    }

    if (senha.length < 8) {
        throw new ValidationError('Senha deve ter pelo menos 8 caracteres');
    }

    // SERVICE VALIDATION: Strong password check
    const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/;
    if (!strongPasswordRegex.test(senha)) {
        throw new ValidationError('Senha deve conter pelo menos: 1 minúscula, 1 maiúscula, 1 número e 1 caractere especial');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(senha, 12);

    // SERVICE VALIDATION: Email uniqueness check
    const existingUser = await prisma.usuario.findUnique({
        where: { email: sanitizedEmail }
    });
    if (existingUser) {
        throw new ConflictError('Email já está em uso.');
    }

    // Create user...
}
```

### Ownership Verification

```typescript
// src/services/postService.ts
static async updatePost(postId: number, userId: number, updateData: UpdatePostData): Promise<any> {
    // SERVICE VALIDATION: Check post exists
    const existingPost = await prisma.post.findUnique({
        where: { id: postId }
    });

    if (!existingPost) {
        throw new NotFoundError('Post');
    }

    // SERVICE VALIDATION: Verify ownership
    if (existingPost.usuario_id !== userId) {
        throw new ForbiddenError('Você não tem permissão para editar este post');
    }

    // SERVICE VALIDATION: Check user account status
    const user = await prisma.usuario.findUnique({
        where: { id: userId },
        select: { id: true, deletado: true, banned: true }
    });

    if (!user || user.deletado) {
        throw new NotFoundError('Usuário');
    }

    if (user.banned) {
        throw new UnauthorizedError('Este usuário foi banido');
    }

    // Proceed with update...
}
```

### Password History Validation

```typescript
// src/services/passwordHistoryService.ts
static async checkPasswordHistory(userId: number, plainPassword: string): Promise<boolean> {
    const historyLimit = 5;
    
    const recentPasswords = await prisma.passwordHistory.findMany({
        where: { usuario_id: userId },
        orderBy: { created_at: 'desc' },
        take: historyLimit
    });

    // SERVICE VALIDATION: Check against password history
    for (const record of recentPasswords) {
        const matches = await bcrypt.compare(plainPassword, record.hashed_password);
        if (matches) {
            return true; // Password was used before
        }
    }

    return false; // Password is new
}
```

### Complex Business Logic

```typescript
// src/services/postService.ts
static async createPost(data: CreatePostData): Promise<any> {
    const { nome, preco, descricao, tipo, userId } = data;

    // SERVICE VALIDATION: Required fields
    if (!nome || !tipo) {
        throw new ValidationError('Nome e tipo são obrigatórios');
    }

    // SERVICE VALIDATION: Sanitize (defense in depth)
    const sanitizedNome = sanitizeString(nome);
    const sanitizedDescricao = descricao ? sanitizeString(descricao) : '';
    const sanitizedTipo = sanitizeString(tipo);

    let sanitizedPreco = null;
    if (preco !== undefined && preco !== null) {
        sanitizedPreco = sanitizeNumeric(preco);
    }

    // SERVICE VALIDATION: Create in transaction (ensures data consistency)
    const result = await prisma.$transaction(async (tx) => {
        // Create main post record
        const novoPost = await tx.post.create({
            data: {
                usuario_id: userId,
                created_by: userId,
                tipo: sanitizedTipo
            }
        });

        // Create temporal records
        await tx.postNome.create({
            data: {
                post_id: novoPost.id,
                nome: sanitizedNome,
                modified_by: userId
            }
        });

        if (sanitizedPreco !== null) {
            await tx.postPreco.create({
                data: {
                    post_id: novoPost.id,
                    preco: sanitizedPreco,
                    modified_by: userId
                }
            });
        }

        if (sanitizedDescricao) {
            await tx.postDescricao.create({
                data: {
                    post_id: novoPost.id,
                    descricao: sanitizedDescricao,
                    modified_by: userId
                }
            });
        }

        return novoPost;
    });

    return result;
}
```

### File Signature Validation

```typescript
// src/services/imageService.ts
private static validateFileSignature(buffer: Buffer, mimeType: string): boolean {
    const signatures = imageSignatures[mimeType];
    if (!signatures) return false;
    
    return signatures.some(signature => {
        if (buffer.length < signature.length) return false;
        return signature.every((byte, index) => buffer[index] === byte);
    });
}

static async createImage(data: CreateImageData): Promise<ImageData> {
    const { file, userId } = data;

    // SERVICE VALIDATION: File exists
    if (!file) {
        throw new ValidationError('Nenhum arquivo foi enviado');
    }

    // SERVICE VALIDATION: File buffer exists
    if (!file.buffer || file.buffer.length === 0) {
        throw new ValidationError('Arquivo inválido ou vazio');
    }

    // SERVICE VALIDATION: Magic number check
    if (!this.validateFileSignature(file.buffer, file.mimetype)) {
        throw new ValidationError('Arquivo não corresponde ao tipo declarado (verificação de assinatura falhou)');
    }

    // Save file...
}
```

---

## 🗄️ Layer 4: Database Constraints

**Location:** `prisma/schema.prisma`

### Responsibilities

- Enforce data integrity at the database level
- Unique constraints
- Foreign key relationships
- NOT NULL requirements
- Data type enforcement
- Cascade operations

### Schema Examples

```prisma
model Usuario {
  id                      Int      @id @default(autoincrement())
  username_slug           String?  @unique @db.VarChar(100)        // UNIQUE constraint
  email                   String   @unique @db.VarChar(100)        // UNIQUE constraint
  email_validado          Boolean  @default(false)                 // NOT NULL with default
  senha                   String   @db.VarChar(255)                // NOT NULL (required)
  whatsapp                String?  @db.VarChar(255)                // NULLABLE
  banned                  Boolean  @default(false)
  deletado                Boolean  @default(false)
  two_factor_enabled      Boolean? @default(false)
  created_at              DateTime @default(now()) @db.Timestamp(3)

  // Relations with CASCADE
  sessao                   Sessao[]
  imagens                  Imagem[]
  posts_usuario            Post[]   @relation("PostUsuario")
  
  @@map("usuario")
}

model Sessao {
  id                  String    @id @default(cuid())
  usuario_id          Int                                          // Foreign key
  token               String    @unique @db.VarChar(255)           // UNIQUE constraint
  expires_at          DateTime                                     // NOT NULL
  created_at          DateTime  @default(now())
  two_factor_verified Boolean?  @default(false)

  // Foreign key with CASCADE delete
  usuario Usuario @relation(fields: [usuario_id], references: [id], onDelete: Cascade, onUpdate: Cascade)

  @@map("sessao")
}

model Post {
  id          Int      @id @default(autoincrement())
  usuario_id  Int?                                                 // NULLABLE (can be orphaned)
  created_by  Int                                                  // NOT NULL (always tracked)
  tipo        String   @db.VarChar(100)                            // NOT NULL
  timestamp   DateTime @default(now()) @db.Timestamp(3)
  direita     Boolean  @default(false)

  // Foreign keys
  usuario        Usuario?      @relation("PostUsuario", fields: [usuario_id], references: [id], onDelete: SetNull)
  created_by_rel Usuario       @relation("PostCreatedBy", fields: [created_by], references: [id], onDelete: Restrict)
  
  // Temporal relations
  nomes      PostNome[]
  precos     PostPreco[]
  descricoes PostDescricao[]
  
  @@map("post")
}

model UsuarioNome {
  usuario_id Int      @db.Integer
  timestamp  DateTime @default(now()) @db.Timestamp(3)
  nome       String   @db.VarChar(255)                             // NOT NULL

  // Composite primary key (ensures temporal uniqueness)
  @@id([usuario_id, timestamp])
  
  // Foreign key with CASCADE
  usuario Usuario @relation(fields: [usuario_id], references: [id], onDelete: Cascade)

  @@map("usuario_nome")
}
```

### Constraint Types

| Constraint | Purpose | Example |
|------------|---------|---------|
| **@unique** | Prevents duplicate values | `email String @unique` |
| **@id** | Primary key | `id Int @id @default(autoincrement())` |
| **@@id([...])** | Composite primary key | `@@id([usuario_id, timestamp])` |
| **Foreign Key** | Relational integrity | `usuario Usuario @relation(...)` |
| **onDelete: Cascade** | Automatic cleanup | Delete user → delete sessions |
| **onDelete: SetNull** | Orphan records | Delete user → set post.usuario_id = NULL |
| **onDelete: Restrict** | Prevent deletion | Can't delete if referenced |
| **@default(...)** | Default values | `created_at DateTime @default(now())` |
| **NOT NULL** | Required fields | `senha String` (no `?` = required) |
| **NULLABLE** | Optional fields | `whatsapp String?` |

---

## 🔄 Validation Flow Examples

### Example 1: User Registration

```
┌─────────────────────────────────────────────────┐
│ POST /register                                   │
│ { nome: "João", email: "joao@test.com", ... }  │
└─────────────────┬───────────────────────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 1: MIDDLEWARE │
         ├────────────────────┤
         │ ✓ sanitizeBody()    │ → Remove HTML, XSS attempts
         │ ✓ validateBody(registerSchema) │
         │   - nome: min 2, max 100 chars │
         │   - email: valid email format  │
         │   - senha: regex pattern match │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 2: CONTROLLER │
         ├────────────────────┤
         │ ✓ Check required fields │
         │   - nome present?       │
         │   - email present?      │
         │   - senha present?      │
         │ ✓ Extract request data  │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 3: SERVICE    │
         ├────────────────────┤
         │ ✓ Re-sanitize inputs     │
         │ ✓ Length validation      │
         │ ✓ Email format check     │
         │ ✓ Strong password check  │
         │ ✓ Email uniqueness check │
         │ ✓ Hash password          │
         │ ✓ Create user in DB      │
         │ ✓ Create password history│
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 4: DATABASE   │
         ├────────────────────┤
         │ ✓ email UNIQUE constraint    │
         │ ✓ nome NOT NULL              │
         │ ✓ VarChar length limits      │
         │ ✓ Foreign key constraints    │
         │ ✓ Timestamp auto-generation  │
         └────────────────────────┘
                  ↓
         ✅ User Created Successfully
```

### Example 2: Create Post

```
┌─────────────────────────────────────────────────┐
│ POST /posts                                      │
│ Headers: { Authorization: "Bearer <token>" }    │
│ { nome: "Item", preco: "50.00", tipo: "venda" }│
└─────────────────┬───────────────────────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 1: MIDDLEWARE │
         ├────────────────────┤
         │ ✓ authenticateSession() │ → Validate session token
         │ ✓ sanitizeBody()        │ → Sanitize inputs
         │ ✓ validateBody(postSchema) │
         │   - nome: 2-200 chars      │
         │   - preco: numeric/string  │
         │   - tipo: required         │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 2: CONTROLLER │
         ├────────────────────┤
         │ ✓ Check req.user exists │ → Authentication check
         │ ✓ Extract body fields   │
         │ ✓ Extract user ID       │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 3: SERVICE    │
         ├────────────────────┤
         │ ✓ Required fields check │
         │ ✓ Sanitize nome, tipo   │
         │ ✓ Sanitize numeric preco│
         │ ✓ Transaction:          │
         │   - Create post         │
         │   - Create temporal nome│
         │   - Create temporal preco│
         │   - Create temporal desc│
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 4: DATABASE   │
         ├────────────────────┤
         │ ✓ Foreign key: usuario_id exists │
         │ ✓ NOT NULL: tipo                 │
         │ ✓ VarChar limits                 │
         │ ✓ Composite PK on temporal tables│
         │ ✓ CASCADE on user delete         │
         └────────────────────────┘
                  ↓
         ✅ Post Created Successfully
```

### Example 3: Image Upload

```
┌─────────────────────────────────────────────────┐
│ POST /imagens/upload                            │
│ Headers: { Authorization: "Bearer <token>" }    │
│ FormData: { file: <image>, produto_id: 123 }   │
└─────────────────┬───────────────────────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 1: MIDDLEWARE │
         ├────────────────────┤
         │ ✓ authenticateSession()   │
         │ ✓ Multer file upload      │
         │ ✓ validateImageFile()     │
         │   - File size: < 3MB      │
         │   - MIME type allowed     │
         │   - No dangerous extensions│
         │   - Filename length check │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 2: CONTROLLER │
         ├────────────────────┤
         │ ✓ Check file exists      │
         │ ✓ Check req.user exists  │
         │ ✓ Extract produto_id     │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 3: SERVICE    │
         ├────────────────────┤
         │ ✓ File buffer exists    │
         │ ✓ File signature check  │ → Magic number validation
         │   - JPEG: 0xFF 0xD8 0xFF│
         │   - PNG: 0x89 0x50...   │
         │ ✓ Generate secure filename│
         │ ✓ Save to filesystem    │
         │ ✓ Create DB record      │
         └────────┬───────────────┘
                  ↓
         ┌────────────────────┐
         │ LAYER 4: DATABASE   │
         ├────────────────────┤
         │ ✓ Foreign key: uploaded_by exists │
         │ ✓ NOT NULL: imagem_url            │
         │ ✓ VarChar limits                  │
         │ ✓ Timestamp auto-generation       │
         └────────────────────────┘
                  ↓
         ✅ Image Uploaded Successfully
```

---

## ✅ Best Practices

### 1. Never Skip Middleware Validation

```typescript
// ❌ BAD - No validation
taskRouter.post('/posts', createPost);

// ✅ GOOD - Full validation chain
taskRouter.post('/posts',
    authenticateSession,
    sanitizeBody,
    validateBody(postSchema),
    createPost
);
```

### 2. Always Sanitize in Service Layer

```typescript
// Service layer sanitization is defense-in-depth
static async createUser(userData: CreateUserData) {
    // Even though middleware sanitized, do it again
    const sanitizedNome = sanitizeString(nome);
    const sanitizedEmail = sanitizeEmail(email);
    // ...
}
```

### 3. Use Custom Error Types

```typescript
// src/utils/errorHandler.ts
export class ValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ValidationError';
    }
}

export class NotFoundError extends Error {
    constructor(resource: string) {
        super(`${resource} não encontrado`);
        this.name = 'NotFoundError';
    }
}

export class UnauthorizedError extends Error {
    constructor(message: string = 'Não autorizado') {
        super(message);
        this.name = 'UnauthorizedError';
    }
}
```

### 4. Centralized Error Handling

```typescript
export const handleServiceError = (error: any, res: Response): void => {
    if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
    } else if (error instanceof NotFoundError) {
        res.status(404).json({ error: error.message });
    } else if (error instanceof UnauthorizedError) {
        res.status(401).json({ error: error.message });
    } else if (error instanceof ForbiddenError) {
        res.status(403).json({ error: error.message });
    } else {
        console.error('Unexpected error:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
```

### 5. Transaction-Safe Operations

```typescript
// Always use transactions for multi-step operations
const result = await prisma.$transaction(async (tx) => {
    const post = await tx.post.create({ /* ... */ });
    await tx.postNome.create({ /* ... */ });
    await tx.postPreco.create({ /* ... */ });
    return post;
});
```

---

## 📋 Common Validation Patterns

### Email Validation

```typescript
// Middleware: Format check
email: Joi.string()
    .email({ minDomainSegments: 2 })
    .trim()
    .lowercase()
    .max(255)
    .required()

// Service: Uniqueness check
const existingUser = await prisma.usuario.findUnique({
    where: { email: sanitizedEmail }
});
if (existingUser) {
    throw new ConflictError('Email já está em uso');
}

// Database: UNIQUE constraint
email String @unique @db.VarChar(100)
```

### Password Validation

```typescript
// Middleware: Strength check
senha: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
    .required()

// Service: History check
const usedBefore = await PasswordHistoryService.checkPasswordHistory(userId, senha);
if (usedBefore) {
    throw new ValidationError('Senha já foi utilizada recentemente');
}

// Service: Hash before storage
const hashedPassword = await bcrypt.hash(senha, 12);
```

### Ownership Validation

```typescript
// Service layer
const post = await prisma.post.findUnique({ where: { id: postId } });

if (!post) {
    throw new NotFoundError('Post');
}

if (post.usuario_id !== userId) {
    throw new ForbiddenError('Você não tem permissão para editar este post');
}
```

### Account Status Validation

```typescript
// Service layer
private static async ensureActiveUser(userId: number) {
    const user = await prisma.usuario.findUnique({
        where: { id: userId },
        select: { id: true, deletado: true, banned: true }
    });

    if (!user || user.deletado) {
        throw new NotFoundError('Usuário');
    }

    if (user.banned) {
        throw new UnauthorizedError('Este usuário foi banido');
    }

    return user;
}
```

---

## 🎓 Summary

### Validation Layer Checklist

**Before deploying new endpoints:**

- [ ] **Middleware**: Joi schema defined and applied
- [ ] **Middleware**: Sanitization middleware applied
- [ ] **Middleware**: Authentication middleware (if needed)
- [ ] **Middleware**: Rate limiting (if needed)
- [ ] **Controller**: Required field checks
- [ ] **Controller**: Basic type validation
- [ ] **Controller**: Authentication status check
- [ ] **Service**: Input sanitization
- [ ] **Service**: Business rule validation
- [ ] **Service**: Ownership verification (if needed)
- [ ] **Service**: Database existence checks
- [ ] **Service**: Transaction usage (if multi-step)
- [ ] **Database**: Constraints defined in schema
- [ ] **Database**: Foreign keys configured
- [ ] **Database**: Cascade operations defined
- [ ] **Tests**: All validation layers tested
- [ ] **Tests**: Error scenarios covered

### Key Takeaways

1. ✅ **Multi-layer validation is a security best practice**, not a flaw
2. ✅ **Each layer has distinct responsibilities** and catches different error types
3. ✅ **Middleware validates format**, controllers validate context, services validate business rules, database validates integrity
4. ✅ **Defense in depth** means if one layer fails, others provide backup
5. ✅ **Sanitization at multiple layers** prevents injection attacks
6. ✅ **Custom error types** enable precise error handling
7. ✅ **Transactions** ensure data consistency across temporal tables

---

**© 2025 **Feirinha Da Esquina Project - Complete Validation Documentation** ✅
