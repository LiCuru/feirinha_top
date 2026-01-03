# Database Schema Migration Issues - Test Failures

## Date: 2026-01-03

## Summary
The database schema has been updated to match `criacao_das_tabelas.sql`. The Prisma schema has been successfully updated, but tests need to be fixed to work with the new schema.

## Major Schema Changes

### 1. Removed Models (No longer exist in database)
- `Cooperativa` - Replaced by `Grupo` model
- `CooperativaUsuario`
- `CooperativaNome`
- `CooperativaDescricao`
- `CooperativaImagem`
- `Cep` - Replaced by `Endereco` model
- `CepUsuario` - Replaced by `UsuarioEndereco`
- `PasswordHistory` - Replaced by `UsuarioPassword`
- `Follow`, `Block`, `Mute` - Social features removed

### 2. Usuario Model Changes
- **REMOVED**: `senha` field (password)
- **ADDED**: `password_id` field (references UsuarioPassword table)
- **ADDED**: `cpf`, `pix_key`, `pix_key_type`, `is_vendedor`
- **REMOVED**: `role` field (may need to add back if used)
- Password is now stored in separate `UsuarioPassword` table with history tracking

### 3. Post Model Changes
- **REMOVED**: `usuario_id`, `cooperativa_id`, `created_by`, `tipo` fields
- **ADDED**: `produto_id` (required) - references Produto
- **ADDED**: `unidade_id` (required) - references PostUnidade
- **ADDED**: `grupo_vendedor_id`, `usuario_vendedor_id` - seller info
- **ADDED**: `grupo_fornecedor_id`, `usuario_fornecedor_id` - supplier info
- **ADDED**: `modified_by`, `modified_at` - audit fields
- **REMOVED**: `PostPreco` - Replaced by `PostPrecoFinal` and `PostPrecoProdutor`

### 4. New Models Added
- `Grupo` - Group entity (replaces Cooperativa)
- `Funcionalidade` & `Acesso` - RBAC system
- `UsuarioCommission` & `GrupoCommission`
- `Endereco` - Address system
- `FlagReason`, `DeviceDetail` - Security features
- `LoginAttempt`, `UserSecurityProfile`, `UsuarioLockoutHistory`
- `ProdutoTipo`, `ProdutoCategoria`, `EspecieCrioula`, `Produto`
- `ProdutoNome`, `ProdutoImagem`
- `PostUnidade`, `PostPrecoFinal`, `PostPrecoProdutor`
- `GrupoNome`, `GrupoDescricao`
- `UsuarioPassword` - Password history
- `UsuarioEndereco`, `GrupoEndereco`
- `UsuarioImagem`, `GrupoImagem`
- `GrupoUsuarioFuncionalidadeAcesso`, `UsuarioFuncionalidadeAcesso`
- `GrupoOuUsuarioFornece`
- `Compra`, `CompraProduto`, `PagamentoPix`

### 5. Compra Model Enhancements
- Added workflow tracking: `separado_por`, `separado_at`, `conferido_por`, `conferido_at`, `entregue_por`

### 6. UserSecurityProfile Changes
- **REMOVED**: `last_password_id` field

## Files That Need Updates

### 1. tests/setup.ts ✅ PARTIALLY FIXED
- [x] Remove cooperativa schema checks
- [x] Update clearDatabase() to remove references to deleted models
- [ ] Update seedTestData() to work with new schema:
  - Create UsuarioPassword entries instead of setting senha field
  - Create Produto and PostUnidade before creating Posts
  - Update Post creation to use new required fields
  - Remove Cooperativa references

### 2. Test Files That Will Fail
Based on the test file list, these will likely need updates:

#### High Priority (Cooperativa-related):
- `cooperativa.test.ts` - Uses deleted Cooperativa model
- `cooperativa-update.test.ts` - Uses deleted Cooperativa model

#### Medium Priority (Post-related):
- `postTemporal.test.ts` - Post model structure changed
- `posts.test.ts` - Post model structure changed
- `posts-basic.test.ts` - Post model structure changed
- `postApproval.test.ts` - Post approval logic may need updates

#### Low Priority (May work with minor fixes):
- `auth.test.ts` - Password storage changed
- `passwordReset.test.ts` - Password storage changed
- `cep.test.ts` - Cep model replaced by Endereco
- `images.test.ts` - May need minor updates
- `ownership.test.ts` - May need updates for new ownership model
- `ownership-enhanced.test.ts` - May need updates

#### Likely OK (Minimal changes needed):
- `activityLog.test.ts`
- `adaptiveIPBinding.test.ts`
- `browserFamily.test.ts`
- `contentModeration.test.ts`
- `error-handling.test.ts`
- `hybridDeviceFingerprinting.test.ts`
- `rateLimiting.test.ts`

## Action Items

### Immediate (Required for tests to run):
1. ✅ Update Prisma schema (COMPLETED)
2. ✅ Fix tests/setup.ts ensureSchema() (COMPLETED)
3. ✅ Fix tests/setup.ts clearDatabase() (COMPLETED)
4. ⚠️  Fix tests/setup.ts seedTestData() (IN PROGRESS)
   - Need to handle UsuarioPassword creation
   - Need to create Produto, ProdutoTipo, PostUnidade before Posts
   - Update Post creation with new required fields

### Short-term (Fix failing tests):
1. Update or remove cooperativa*.test.ts files
2. Update post*.test.ts files for new Post model
3. Update auth.test.ts for UsuarioPassword
4. Update passwordReset.test.ts for new password system
5. Update cep.test.ts for Endereco model

### Medium-term (Code refactoring):
1. Update controllers to work with new models
2. Update services to handle UsuarioPassword
3. Update routes for new Grupo (vs Cooperativa)
4. Add/update routes for new commerce features (Compra, PagamentoPix)

## Test Execution Status

Last run: 2026-01-03
Status: FAILED - Cooperativa table does not exist
Next steps: Fix seedTestData() in tests/setup.ts

## Notes
- The database schema should remain as defined in criacao_das_tabelas.sql
- All fixes should adapt the code to the new schema, not the other way around
- Consider whether Cooperativa tests should be migrated to Grupo or deleted
