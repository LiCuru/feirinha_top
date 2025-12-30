# Database Enhancement: Aprovado (Approval) Fields

## Date: October 17, 2025

## Summary

Added `aprovado` (approval) boolean fields to post-related tables to implement a content moderation/approval workflow. This allows posts and their attributes (name, description, images) to be reviewed and approved before being displayed to users.

## Changes Made

### 1. Post Table - Main Approval Flag

**Added field:**
```sql
CREATE TABLE post(
   id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
   usuario_id UUID,
   cooperativa_id UUID,
   grupo_id UUID,
   created_by UUID NOT NULL,
   tipo VARCHAR(255) NOT NULL,
   banned BOOLEAN NOT NULL DEFAULT FALSE,
   direita BOOLEAN NOT NULL DEFAULT FALSE,
   aprovado BOOLEAN DEFAULT FALSE,  -- NEW FIELD
   timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   ...
);
```

**Purpose:** 
- Main approval flag for the entire post
- Defaults to `FALSE` - posts must be explicitly approved
- Moderators can approve/reject posts before they appear publicly

### 2. Post Nome Table - Name Change Approval

**Added field:**
```sql
CREATE TABLE post_nome(
    post_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    modified_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    aprovado BOOLEAN,  -- NEW FIELD
    
    PRIMARY KEY (post_id, modified_by, timestamp),
    ...
);
```

**Purpose:**
- Track approval status for each post name change
- Allows moderating product/post name updates
- `NULL` = pending review, `TRUE` = approved, `FALSE` = rejected

### 3. Post Descricao Table - Description Change Approval

**Added field:**
```sql
CREATE TABLE post_descricao(
    post_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    modified_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    aprovado BOOLEAN,  -- NEW FIELD
    
    PRIMARY KEY (post_id, modified_by, timestamp),
    ...
);
```

**Purpose:**
- Track approval status for each description update
- Prevents spam/inappropriate content in descriptions
- Supports temporal versioning with approval workflow

### 4. Post Imagem Table - Image Upload Approval

**Added field:**
```sql
CREATE TABLE post_imagem(
    post_id UUID NOT NULL,
    imagem_id INT NOT NULL,
    modified_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT TRUE,
    aprovado BOOLEAN,  -- NEW FIELD
    
    PRIMARY KEY (post_id, imagem_id, modified_by, timestamp),
    ...
);
```

**Purpose:**
- Moderate images before they're shown publicly
- Works in conjunction with `on_display` flag
- Can hide images while pending approval

## Approval Workflow

### State Transitions

```
Post Creation Flow:
1. User creates post → post.aprovado = FALSE
2. User adds name → post_nome.aprovado = NULL (pending)
3. User adds description → post_descricao.aprovado = NULL (pending)
4. User uploads images → post_imagem.aprovado = NULL (pending)
5. Moderator reviews → Sets aprovado = TRUE/FALSE for each component
6. If all approved → Post becomes visible to users
```

### Approval States

| Value | Meaning | Display Status |
|-------|---------|----------------|
| `NULL` | Pending review | Hidden from public |
| `FALSE` | Rejected | Hidden from public |
| `TRUE` | Approved | Visible to public |

## Usage Examples

### Backend Logic

```typescript
// Check if post and all its components are approved
async function isPostFullyApproved(postId: string): Promise<boolean> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      post_nome: {
        orderBy: { timestamp: 'desc' },
        take: 1
      },
      post_descricao: {
        orderBy: { timestamp: 'desc' },
        take: 1
      },
      post_imagem: {
        where: { on_display: true },
        orderBy: { timestamp: 'desc' }
      }
    }
  });

  if (!post?.aprovado) return false;
  
  const latestName = post.post_nome[0];
  const latestDesc = post.post_descricao[0];
  
  // Check if latest name and description are approved
  if (latestName?.aprovado !== true) return false;
  if (latestDesc?.aprovado !== true) return false;
  
  // Check if all displayed images are approved
  const unapprovedImages = post.post_imagem.filter(img => 
    img.on_display && img.aprovado !== true
  );
  
  return unapprovedImages.length === 0;
}

// Get posts for public display (only fully approved)
async function getPublicPosts() {
  return await prisma.post.findMany({
    where: {
      aprovado: true,
      banned: false,
      post_nome: {
        some: {
          aprovado: true
        }
      },
      post_descricao: {
        some: {
          aprovado: true
        }
      }
    },
    include: {
      post_nome: {
        where: { aprovado: true },
        orderBy: { timestamp: 'desc' },
        take: 1
      },
      post_descricao: {
        where: { aprovado: true },
        orderBy: { timestamp: 'desc' },
        take: 1
      },
      post_imagem: {
        where: { 
          aprovado: true,
          on_display: true 
        }
      }
    }
  });
}

// Moderator dashboard - get pending posts
async function getPendingApprovalPosts() {
  return await prisma.post.findMany({
    where: {
      OR: [
        { aprovado: false },
        { aprovado: null },
        {
          post_nome: {
            some: {
              OR: [
                { aprovado: null },
                { aprovado: false }
              ]
            }
          }
        },
        {
          post_descricao: {
            some: {
              OR: [
                { aprovado: null },
                { aprovado: false }
              ]
            }
          }
        },
        {
          post_imagem: {
            some: {
              OR: [
                { aprovado: null },
                { aprovado: false }
              ]
            }
          }
        }
      ]
    }
  });
}

// Approve a post and its latest components
async function approvePost(postId: string, moderatorId: string) {
  // Approve main post
  await prisma.post.update({
    where: { id: postId },
    data: { aprovado: true }
  });

  // Get and approve latest name
  const latestName = await prisma.post_nome.findFirst({
    where: { post_id: postId },
    orderBy: { timestamp: 'desc' }
  });
  
  if (latestName) {
    await prisma.$executeRaw`
      UPDATE post_nome 
      SET aprovado = true 
      WHERE post_id = ${postId}
        AND modified_by = ${latestName.modified_by}
        AND timestamp = ${latestName.timestamp}
    `;
  }

  // Similar for description and images...
}
```

### SQL Queries

```sql
-- Get all posts pending approval
SELECT 
    p.id,
    p.tipo,
    p.created_at,
    u.email as creator_email
FROM post p
JOIN usuario u ON p.created_by = u.id
WHERE p.aprovado = FALSE OR p.aprovado IS NULL;

-- Get latest name for each post with approval status
SELECT DISTINCT ON (pn.post_id)
    pn.post_id,
    pn.nome,
    pn.aprovado,
    pn.timestamp,
    u.email as modified_by_email
FROM post_nome pn
JOIN usuario u ON pn.modified_by = u.id
ORDER BY pn.post_id, pn.timestamp DESC;

-- Find posts with approved main post but unapproved components
SELECT 
    p.id as post_id,
    p.aprovado as post_approved,
    COALESCE(latest_nome.aprovado, false) as name_approved,
    COALESCE(latest_desc.aprovado, false) as desc_approved,
    COUNT(CASE WHEN pi.aprovado = true THEN 1 END) as approved_images,
    COUNT(pi.imagem_id) as total_images
FROM post p
LEFT JOIN LATERAL (
    SELECT aprovado 
    FROM post_nome 
    WHERE post_id = p.id 
    ORDER BY timestamp DESC 
    LIMIT 1
) latest_nome ON true
LEFT JOIN LATERAL (
    SELECT aprovado 
    FROM post_descricao 
    WHERE post_id = p.id 
    ORDER BY timestamp DESC 
    LIMIT 1
) latest_desc ON true
LEFT JOIN post_imagem pi ON pi.post_id = p.id AND pi.on_display = true
WHERE p.aprovado = true
GROUP BY p.id, latest_nome.aprovado, latest_desc.aprovado
HAVING 
    COALESCE(latest_nome.aprovado, false) = false OR
    COALESCE(latest_desc.aprovado, false) = false OR
    COUNT(CASE WHEN pi.aprovado = true THEN 1 END) < COUNT(pi.imagem_id);
```

## Permission Integration

Update your permissions system to include approval-related permissions:

```sql
-- Add to insert_permissions.sql
INSERT INTO permission (name, description, resource, action) VALUES
('post:approve:any', 'Approve any post', 'post', 'approve'),
('post:reject:any', 'Reject any post', 'post', 'reject'),
('post:approve:own', 'Approve own posts (auto-approve)', 'post', 'approve'),
('post_content:approve:any', 'Approve post content changes', 'post', 'approve'),
('post_content:reject:any', 'Reject post content changes', 'post', 'reject');
```

## Migration Script

If you have existing data:

```sql
-- Set all existing posts as approved (grandfather existing content)
UPDATE post SET aprovado = TRUE WHERE aprovado IS NULL;

-- Set all existing post names as approved
UPDATE post_nome SET aprovado = TRUE WHERE aprovado IS NULL;

-- Set all existing post descriptions as approved
UPDATE post_descricao SET aprovado = TRUE WHERE aprovado IS NULL;

-- Set all existing post images as approved
UPDATE post_imagem SET aprovado = TRUE WHERE aprovado IS NULL;
```

Or if you want to review all existing content:

```sql
-- Set all existing posts as pending review
UPDATE post SET aprovado = FALSE WHERE aprovado IS NULL;

-- Set all existing content as pending
UPDATE post_nome SET aprovado = NULL;
UPDATE post_descricao SET aprovado = NULL;
UPDATE post_imagem SET aprovado = NULL;
```

## Frontend Integration

```typescript
// TypeScript interfaces
interface Post {
  id: string;
  tipo: string;
  aprovado: boolean | null;
  banned: boolean;
  timestamp: Date;
  currentName?: PostNome;
  currentDescription?: PostDescricao;
  images?: PostImagem[];
}

interface PostNome {
  post_id: string;
  nome: string;
  aprovado: boolean | null;
  timestamp: Date;
}

interface PostDescricao {
  post_id: string;
  descricao: string;
  aprovado: boolean | null;
  timestamp: Date;
}

interface PostImagem {
  post_id: string;
  imagem_id: number;
  on_display: boolean;
  aprovado: boolean | null;
  timestamp: Date;
}

// React component for moderator dashboard
function ModerationQueue() {
  const [pendingPosts, setPendingPosts] = useState<Post[]>([]);

  async function approvePost(postId: string) {
    await fetch(`/api/moderation/posts/${postId}/approve`, {
      method: 'POST'
    });
    // Refresh list
  }

  async function rejectPost(postId: string, reason: string) {
    await fetch(`/api/moderation/posts/${postId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
    // Refresh list
  }

  return (
    <div>
      <h2>Pending Approval</h2>
      {pendingPosts.map(post => (
        <PostCard key={post.id} post={post}>
          <ApprovalBadge status={post.aprovado} />
          <button onClick={() => approvePost(post.id)}>Approve</button>
          <button onClick={() => rejectPost(post.id, 'inappropriate')}>
            Reject
          </button>
        </PostCard>
      ))}
    </div>
  );
}
```

## Benefits

1. **Content Quality Control**: Review all user-generated content before public display
2. **Spam Prevention**: Block inappropriate or spam content
3. **Temporal Tracking**: Track approval status for each version of content
4. **Granular Control**: Approve/reject individual components (name, description, images)
5. **Audit Trail**: Know who created what and when it was approved
6. **Flexible Workflow**: Can implement auto-approval for trusted users

## Testing Checklist

- [ ] Create post with aprovado = FALSE by default
- [ ] Add post name, description, images with aprovado = NULL
- [ ] Test moderator approval workflow
- [ ] Verify public API only returns approved content
- [ ] Test rejection workflow
- [ ] Verify temporal queries return latest approved version
- [ ] Test permission system integration
- [ ] Verify indexes work efficiently for approval queries

## Files Modified

1. ✅ `criacao_das_tabelas.sql` - Added aprovado fields to 4 tables
2. ✅ `tabelas_para_diagramas.sql` - Updated diagram schema

## Related Features

- Combines with `banned` flag for complete content moderation
- Works with `flag` table for user reports
- Integrates with permission system for role-based approval
- Supports temporal tracking with timestamp-based versioning

## Future Enhancements

Consider adding:
- `approved_by UUID` - Track which moderator approved the content
- `approved_at TIMESTAMP` - When the content was approved
- `rejection_reason TEXT` - Why content was rejected
- `auto_approved BOOLEAN` - Flag auto-approved content for trusted users
