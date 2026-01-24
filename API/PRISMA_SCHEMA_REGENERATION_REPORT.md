# Prisma Schema Regeneration Report
**Date:** 2026-01-24  
**Task:** Complete regeneration of Prisma schema from SQL file

---

## ✅ TASK COMPLETED

The Prisma schema has been completely regenerated from `banco_de_dados/criacao_das_tabelas.sql` with all 50 tables properly mapped and organized by themes.

---

## 📊 SUMMARY

- **Total Models:** 50
- **Schema Lines:** 916
- **Backup Created:** `prisma/schema.prisma.backup-20260124-XXXXXX`
- **Status:** ✅ Valid and Formatted

---

## 🗂️ MODELS BY THEME

### 1. CORE USER & AUTHENTICATION (5 models)
- `Usuario` - Main user table with all profile information
- `UsuarioPassword` - Password history and current password
- `UsuarioNome` - Temporal user names
- `Sessao` - User sessions with security tracking
- `SessaoDetail` - Session details with device information

### 2. SECURITY & AUTHENTICATION (8 models)
- `DeviceDetail` - Device fingerprinting and identification
- `LoginAttempt` - Login attempt tracking
- `UsuarioLockout` - Account lockout management
- `UsuarioBlacklistedDevice` - Blacklisted devices per user
- `TwoFactorAttempt` - 2FA attempt logging
- `PasswordResetToken` - Password reset tokens
- `PasswordResetAttempt` - Password reset attempt tracking
- `UserActivityLog` - User activity logging
- `WeeklyUserSecurityProfile` - Weekly security behavior profiles
- `SuspiciousDeviceActivity` - Suspicious device activity detection

### 3. GROUP & ORGANIZATION (4 models)
- `Grupo` - Organization/group entities
- `GrupoNome` - Temporal group names
- `GrupoDescricao` - Temporal group descriptions
- `GrupoCommission` - Group commission rates

### 4. PRODUCT TABLES (7 models)
- `Produto` - Main product table
- `ProdutoTipo` - Product types (e.g., vegetable, fruit)
- `ProdutoCategoria` - Product categories
- `Especie` - Species/varieties of products
- `ProdutoNome` - Temporal product names
- `ProdutoDescricao` - Temporal product descriptions (✨ NOW INCLUDED)
- `ProdutoImagem` - Product images linking

### 5. POST TABLES (9 models)
- `Post` - Main post/listing table
- `PostUnidade` - Units of measurement (kg, unit, etc.)
- `PostNome` - Temporal post names
- `PostDescricao` - Temporal post descriptions
- `PostPreco` - Temporal post prices
- `PostImagem` - Post images
- `PostTag` - Post tags/categories
- `Tag` - Available tags
- `FlagReason` - Reasons for flagging content

### 6. COMMERCE & TRANSACTION (3 models)
- `Compra` - Purchase/order table
- `CompraProduto` - Products in a purchase
- `PagamentoPix` - PIX payment tracking

### 7. MEDIA & IMAGE (3 models)
- `Imagem` - Image storage (URL and S3 key)
- `UsuarioImagem` - User images (profile, etc.)
- `GrupoImagem` - Group images

### 8. ADDRESS & LOCATION (3 models)
- `Endereco` - Address with lat/long
- `UsuarioEndereco` - User addresses
- `GrupoEndereco` - Group addresses

### 9. PERMISSIONS & ACCESS CONTROL (4 models)
- `Funcionalidade` - Available functionalities
- `Acesso` - Access levels (read, write, admin, etc.)
- `UsuarioFuncionalidadeAcesso` - User permissions
- `GrupoUsuarioFuncionalidadeAcesso` - Group member permissions

### 10. COMMISSION & SUPPLY (2 models)
- `UsuarioCommission` - User commission rates
- `GrupoOuUsuarioFornece` - Supplier relationships (who supplies what)

---

## 🔧 KEY IMPROVEMENTS

### ✅ Added Missing Model
- **ProdutoDescricao** - Was missing from previous schema, now included

### ✅ Proper Organization
- All models grouped by functional theme
- Clear comments separating each section
- Consistent naming conventions

### ✅ Complete Relations
- All foreign keys properly mapped
- Bi-directional relations configured
- Cascade and SetNull behaviors specified

### ✅ Temporal Table Support
- Post temporal tables: `post_nome`, `post_descricao`, `post_preco`
- Product temporal tables: `produto_nome`, `produto_descricao`
- Group temporal tables: `grupo_nome`, `grupo_descricao`
- User temporal tables: `usuario_nome`

---

## 📋 MODEL MAPPING

All 50 SQL tables have been mapped to Prisma models:

| SQL Table | Prisma Model | Status |
|-----------|--------------|--------|
| `usuario` | `Usuario` | ✅ |
| `usuario_password` | `UsuarioPassword` | ✅ |
| `usuario_nome` | `UsuarioNome` | ✅ |
| `sessao` | `Sessao` | ✅ |
| `sessao_detail` | `SessaoDetail` | ✅ |
| `device_detail` | `DeviceDetail` | ✅ |
| `login_attempt` | `LoginAttempt` | ✅ |
| `usuario_lockout` | `UsuarioLockout` | ✅ |
| `usuario_blacklisted_device` | `UsuarioBlacklistedDevice` | ✅ |
| `two_factor_attempt` | `TwoFactorAttempt` | ✅ |
| `password_reset_token` | `PasswordResetToken` | ✅ |
| `password_reset_attempt` | `PasswordResetAttempt` | ✅ |
| `user_activity_log` | `UserActivityLog` | ✅ |
| `weekly_user_security_profile` | `WeeklyUserSecurityProfile` | ✅ |
| `suspicious_device_activity` | `SuspiciousDeviceActivity` | ✅ |
| `grupo` | `Grupo` | ✅ |
| `grupo_nome` | `GrupoNome` | ✅ |
| `grupo_descricao` | `GrupoDescricao` | ✅ |
| `grupo_commission` | `GrupoCommission` | ✅ |
| `produto` | `Produto` | ✅ |
| `produto_tipo` | `ProdutoTipo` | ✅ |
| `produto_categoria` | `ProdutoCategoria` | ✅ |
| `especie` | `Especie` | ✅ |
| `produto_nome` | `ProdutoNome` | ✅ |
| `produto_descricao` | `ProdutoDescricao` | ✅ NEW |
| `produto_imagem` | `ProdutoImagem` | ✅ |
| `post` | `Post` | ✅ |
| `post_unidade` | `PostUnidade` | ✅ |
| `post_nome` | `PostNome` | ✅ |
| `post_descricao` | `PostDescricao` | ✅ |
| `post_preco` | `PostPreco` | ✅ |
| `post_imagem` | `PostImagem` | ✅ |
| `post_tag` | `PostTag` | ✅ |
| `tag` | `Tag` | ✅ |
| `flag_reason` | `FlagReason` | ✅ |
| `compra` | `Compra` | ✅ |
| `compra_produto` | `CompraProduto` | ✅ |
| `pagamento_pix` | `PagamentoPix` | ✅ |
| `imagem` | `Imagem` | ✅ |
| `usuario_imagem` | `UsuarioImagem` | ✅ |
| `grupo_imagem` | `GrupoImagem` | ✅ |
| `endereco` | `Endereco` | ✅ |
| `usuario_endereco` | `UsuarioEndereco` | ✅ |
| `grupo_endereco` | `GrupoEndereco` | ✅ |
| `funcionalidade` | `Funcionalidade` | ✅ |
| `acesso` | `Acesso` | ✅ |
| `usuario_funcionalidade_acesso` | `UsuarioFuncionalidadeAcesso` | ✅ |
| `grupo_usuario_funcionalidade_acesso` | `GrupoUsuarioFuncionalidadeAcesso` | ✅ |
| `usuario_commission` | `UsuarioCommission` | ✅ |
| `grupo_ou_usuario_fornece` | `GrupoOuUsuarioFornece` | ✅ |

---

## 🎯 NEXT STEPS

1. **Generate Prisma Client:**
   ```bash
   npx prisma generate
   ```

2. **Verify Database Sync (if needed):**
   ```bash
   npx prisma db push
   ```

3. **Run Tests:**
   ```bash
   npm test
   ```

4. **Update Services:**
   - Review services that use `ProdutoDescricao` model (now available)
   - Update any hardcoded table/field names if needed

---

## 📝 NOTES

### Removed from Old Schema
- `UsuarioLockoutHistory` - Not present in SQL file, removed from schema

### Schema Features
- All UUID fields properly typed as `@db.Uuid`
- All timestamps use `@db.Timestamp(3)` for millisecond precision
- All `@map()` directives set to snake_case table names
- Proper cascade delete behaviors
- Bi-directional relations for easy navigation

### Temporal Tables Pattern
The schema properly supports temporal data patterns where attributes change over time:

```prisma
model Post {
  post_nomes PostNome[]  // Multiple names over time
  // Get latest: orderBy: { named_at: 'desc' }, take: 1
}

model PostNome {
  post_id  String
  nome     String
  named_by String
  named_at DateTime  // Timestamp for this version
}
```

---

## ✅ VALIDATION

Schema validated successfully:
```
✓ Prisma schema loaded from prisma/schema.prisma
✓ Formatted prisma/schema.prisma in 40ms 🚀
```

All 50 models properly defined with complete relations!

---

**Report Generated:** 2026-01-24  
**Schema File:** `prisma/schema.prisma` (916 lines)  
**Backup:** `prisma/schema.prisma.backup-*`

