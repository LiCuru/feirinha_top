# Feirinha Da Esquina - API

**Modern marketplace platform backend** with advanced security, AI-powered moderation, and social features.

## 📚 Documentation

**Complete documentation is available in the [`/docs`](./docs) directory:**

- **[README.md](./docs/README.md)** - Start here! Complete documentation index
- **[API_ENDPOINTS.md](./docs/API_ENDPOINTS.md)** - All API endpoints with examples
- **[IMAGES_SYSTEM.md](./docs/IMAGES_SYSTEM.md)** - Image upload and AI moderation
- **[SESSION_SECURITY_UPGRADE.md](./docs/SESSION_SECURITY_UPGRADE.md)** - Security features
- **[BIGINT_JSON_SERIALIZATION.md](./docs/BIGINT_JSON_SERIALIZATION.md)** - BigInt handling

## 🚀 Quick Start

### Prerequisites
- Docker and Docker Compose
- Node.js 18+ (for local development)
- PostgreSQL 18 (handled by Docker)

### Project Structure

```
ECDE/
├── compose.yaml              # Docker Compose configuration
├── API/                      # This repository - Backend API
│   ├── src/
│   ├── tests/
│   ├── prisma/
│   └── docs/
└── frontend/                 # Frontend application
```

### Setup Instructions

#### 1. Environment Configuration

Create `.env` file in the `API/` directory:

```bash
# Database
DATABASE_URL="postgresql://ecde_user:your_password@database:5432/ecde_db?schema=public"

# Server
PORT=3000
NODE_ENV=development
ENDERECO_DE_REDE_DA_API=http://localhost:3000

# DigitalOcean Spaces (Image Storage)
SPACES_ACCESS_KEY=your_access_key
SPACES_SECRET_KEY=your_secret_key
SPACES_BUCKET=ecde-images
SPACES_ENDPOINT=nyc3.digitaloceanspaces.com
SPACES_REGION=nyc3
SPACES_CDN_URL=https://cdn.feirinhadaesquina.com.br  # Optional

# SightEngine (AI Moderation) - Optional
SIGHTENGINE_API_USER=your_api_user
SIGHTENGINE_API_SECRET=your_api_secret

# Security
SESSION_SECRET=your_random_session_secret
ARGON2_PEPPER=your_64_character_hex_string  # Optional

# CORS
PERMISSIVE_DEV_CORS=true
DEV_CORS_ALLOW_ORIGINS=http://localhost:5173
```

#### 2. Start Services

From the root `ECDE/` directory:

```bash
docker compose up -d
```

This will start:
- PostgreSQL database (port 5432)
- API server (port 3000)
- Frontend (port 5173)

#### 3. Initialize Database

The database schema is automatically applied via Prisma migrations on startup.

If you need to reset the database:

```bash
docker exec -it api npm run prisma:reset
```

#### 4. Access the Application

- **Frontend**: http://localhost:5173
- **API**: http://localhost:3000
- **API Health**: http://localhost:3000/health

## 🛠️ Development

### Running Tests

```bash
# Inside the API container
docker exec -it api npm test

# Run specific test file
docker exec -it api npm test -- images.test.ts

# Run tests with coverage
docker exec -it api npm run test:coverage
```

### Database Management

```bash
# Generate Prisma Client
docker exec -it api npm run prisma:generate

# Create a new migration
docker exec -it api npm run prisma:migrate:dev

# View database in Prisma Studio
docker exec -it api npm run prisma:studio
```

### Build TypeScript

```bash
docker exec -it api npm run build
```

## 🔐 Security Features

- ✅ **Argon2id** password and token hashing
- ✅ Session-based authentication with secure cookies
- ✅ Two-factor authentication (TOTP)
- ✅ Email verification
- ✅ Rate limiting (IP + User-based)
- ✅ AI-powered image moderation
- ✅ CSRF, XSS, and injection protection
- ✅ HSTS and CSP headers

## 🧪 Testing

- **283 passing tests** covering all major functionality
- Integration tests for all API endpoints
- Security feature tests
- Image upload and moderation tests
- Session management tests

## 📊 Tech Stack

- **Runtime**: Node.js 18+ with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL 18 with Prisma ORM
- **Authentication**: Session-based with Argon2id
- **Storage**: DigitalOcean Spaces (S3-compatible)
- **AI Moderation**: SightEngine API
- **Testing**: Jest with Supertest

## 🌟 Key Features

### User Management
- Registration with email verification
- Login with optional 2FA
- Password reset workflow
- Profile management
- Activity logging

### Social Features
- Follow/unfollow users
- Block/unblock users
- Mute/unmute users

### Content Management
- Create, read, update, delete posts
- Image upload with AI moderation
- Temporal tracking of changes
- Content moderation tools

### Security & Privacy
- Database-backed sessions
- Device and IP tracking
- Suspicious activity detection
- GDPR-compliant data handling

## 📝 API Documentation

See [API_ENDPOINTS.md](./docs/API_ENDPOINTS.md) for complete endpoint documentation.

### Quick Examples

#### Register User
```bash
POST /register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "nome": "User Name"
}
```

#### Upload Image
```bash
POST /imagens
Content-Type: multipart/form-data
Authorization: Bearer {session_token}

file: (image file)
```

## 🤝 Contributing

1. Follow TypeScript and ESLint conventions
2. Write tests for new features
3. Update documentation
4. Keep commits atomic and descriptive

## 📄 License

[Add your license here]

## 🔗 Related Repositories

- **Frontend**: [feirinha-da-esquina-frontend](https://github.com/LiCuru/esquerda_compra_frontend)

## 📞 Support

For issues and questions, please check the [documentation](./docs) first or open an issue on GitHub.

---

**Built with ❤️ for local communities**
