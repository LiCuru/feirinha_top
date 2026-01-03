# Post Controller Migration to New Schema
## Date: 2026-01-03

## ✅ Files Updated

1. **src/controllers/posts.controllers.ts** - Updated controller endpoints
2. **src/services/postService.ts** - Completely rewritten for new schema

## 🔄 Major Schema Changes Applied

### Post Model Changes:

#### REMOVED Fields:
- `tipo` (string) - Replaced by `produto_id`
- `usuario_id` - Replaced by `usuario_vendedor_id`
- `created_by` - Replaced by `modified_by`
- `cooperativa_id` - No longer exists
- `timestamp` - Replaced by `modified_at`
- `banned` - Replaced by `a_venda`, `reprovado`, `flagged`
- `deleted_at` - Hard deletes now

#### ADDED Fields:
- `produto_id` (required) - References Produto table
- `unidade_id` (required) - References PostUnidade table
- `usuario_vendedor_id` - Seller user ID
- `grupo_vendedor_id` - Seller group ID
- `usuario_fornecedor_id` - Supplier user ID
- `grupo_fornecedor_id` - Supplier group ID
- `modified_by` (required) - User who modified
- `modification_type` (required) - Type of modification (CREATE, UPDATE)
- `a_venda` - Boolean for sale status
- `reprovado` - Boolean for rejected status
- `flagged` - Boolean for flagged status
- `flag_reason_id` - References FlagReason

#### Temporal Tables Changes:
- `postPreco` → Split into `postPrecoFinal` and `postPrecoProdutor`
- All temporal tables now use composite primary keys: `(post_id, modified_by, timestamp)`
- Removed `aprovado` field from postNome (moderation handled differently)

## 📝 API Changes

### POST /posts (Create Post)

**Old Request Body:**
```json
{
  "nome": "string",
  "preco": "number",
  "descricao": "string",
  "tipo": "string",
  "cooperativa_id": "number",
  "grupo_id": "number"
}
```

**New Request Body:**
```json
{
  "nome": "string",
  "preco_final": "number",
  "preco_produtor": "number",
  "descricao": "string",
  "produto_id": "number (required)",
  "unidade_id": "number (optional)",
  "grupo_vendedor_id": "number",
  "quantidade": "number"
}
```

### PUT /posts/:postId (Update Post)

**Old Request Body:**
```json
{
  "nome": "string",
  "preco": "number",
  "descricao": "string"
}
```

**New Request Body:**
```json
{
  "nome": "string",
  "preco_final": "number",
  "preco_produtor": "number",
  "descricao": "string",
  "quantidade": "number",
  "a_venda": "boolean"
}
```

## 🔧 Service Logic Updates

### CreatePost:
1. ✅ Validates `produto_id` is required
2. ✅ Validates produto exists in database
3. ✅ Auto-creates/finds default unidade if not provided
4. ✅ Sets `usuario_vendedor_id` instead of `usuario_id`
5. ✅ Sets `modified_by` and `modification_type = 'CREATE'`
6. ✅ Initializes `a_venda = true`, `reprovado = false`, `flagged = false`
7. ✅ Creates separate `postPrecoFinal` and `postPrecoProdutor` entries

### GetPosts:
1. ✅ Filters by `a_venda = true` and `reprovado = false` instead of `banned = false`
2. ✅ Orders by `modified_at` instead of `timestamp`
3. ✅ Uses `usuario_vendedor` relation instead of `usuario`
4. ✅ Gets both `preco_final` and `preco_produtor` from temporal tables

### GetMyPosts:
1. ✅ Filters by `usuario_vendedor_id` instead of `usuario_id`
2. ✅ Also checks `modified_by` for user's posts

### UpdatePost:
1. ✅ Updates temporal tables with composite primary keys
2. ✅ Updates main post record with `modification_type = 'UPDATE'`
3. ✅ Supports updating `quantidade` and `a_venda` fields
4. ✅ Handles both price types separately

### DeletePost:
1. ✅ Hard delete (no soft delete with banned flag)
2. ✅ Cascade deletes temporal tables automatically

### VerifyPostOwnership:
1. ✅ Checks `usuario_vendedor_id` instead of `usuario_id`
2. ✅ Checks `modified_by`
3. ✅ Checks `grupo_vendedor_id` membership (simplified)
4. ✅ Removed cooperativa checks

### CheckPostApprovalStatus:
1. ✅ Returns `isComplete`, `isForSale`, `isRejected` status
2. ✅ Checks for both price types
3. ✅ Uses `a_venda` and `reprovado` fields

## ⚠️ Breaking Changes

1. **API Contract Changed**: All POST/PUT endpoints expect different fields
2. **Produto Required**: Must provide `produto_id` when creating posts
3. **No Cooperativa**: `cooperativa_id` field removed
4. **Two Price Types**: Must specify `preco_final` and/or `preco_produtor`
5. **Response Format Changed**: Returns different field names

## 🔍 Dependencies

### Required Tables:
- ✅ `produto` - Must exist before creating posts
- ✅ `post_unidade` - Auto-created if not provided
- ✅ `post_nome` (temporal, composite key)
- ✅ `post_descricao` (temporal, composite key)
- ✅ `post_preco_final` (temporal, composite key)
- ✅ `post_preco_produtor` (temporal, composite key)

### Optional Relations:
- `grupo` (for grupo_vendedor_id)
- `usuario` (for usuario_fornecedor_id)
- `flag_reason` (for flagged posts)

## 📋 Testing Recommendations

1. Test post creation with new required fields
2. Test update with new price structure
3. Test filtering by `a_venda` status
4. Test ownership verification with new vendor fields
5. Test temporal table inserts with composite keys
6. Test default unidade creation

## 🚀 Next Steps

1. Update frontend to send new request format
2. Update any other services that depend on Post model
3. Update tests for new Post structure
4. Migrate existing data if needed
5. Update API documentation

## Notes

- Old service backed up as `postService.old.ts`
- Controller maintains same endpoint paths
- Temporal tables now use composite keys (no auto-increment id)
- Content moderation logic preserved
