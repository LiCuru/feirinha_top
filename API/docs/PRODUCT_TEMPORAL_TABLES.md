# Product Attribute Tables - Temporal Design

## Overview
The product data model uses separate temporal tables to track changes over time. Instead of storing product attributes directly in the `produtos` table, each attribute (nome, preco, descricao) has its own table with timestamps, creating a complete history.

## Database Schema

### Core Table
```sql
CREATE TABLE Produtos(
   id INT GENERATED ALWAYS AS IDENTITY,
   usuario_id INT NOT NULL,
   PRIMARY KEY(id)
);
```
The `produtos` table now only contains the product ID and owner reference. All attributes are stored in separate temporal tables.

### Attribute Tables (One-to-Many)

#### `descricao` Table
Stores all descriptions for a product over time.
```sql
CREATE TABLE descricao(
    id INT GENERATED ALWAYS AS IDENTITY,
    produto_id INT NOT NULL,
    descricao TEXT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
);
```

#### `nome` Table
Stores all names for a product over time.
```sql
CREATE TABLE nome(
    id INT GENERATED ALWAYS AS IDENTITY,
    produto_id INT NOT NULL,
    nome VARCHAR(255) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
);
```

#### `preco` Table
Stores all prices for a product over time.
```sql
CREATE TABLE preco(
    id INT GENERATED ALWAYS AS IDENTITY,
    produto_id INT NOT NULL,
    preco DECIMAL NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
);
```

## Design Benefits

### 1. **Complete History**
Every change is preserved with a timestamp, allowing:
- Full audit trail
- Time-travel queries
- Undo/rollback capabilities
- Trend analysis

### 2. **Flexible Queries**
- Get current values (latest by timestamp)
- Get values at any point in time
- Track changes over time
- Compare different time periods

### 3. **Data Integrity**
- Foreign keys ensure referential integrity
- ON DELETE CASCADE automatically cleans up history
- Indexed for performance

## Common Query Patterns

### 1. Get Current Product Data
```sql
-- Get latest values for all attributes
SELECT 
    p.id,
    p.usuario_id,
    n.nome,
    pr.preco,
    d.descricao
FROM produtos p
LEFT JOIN LATERAL (
    SELECT nome 
    FROM nome 
    WHERE produto_id = p.id 
    ORDER BY timestamp DESC 
    LIMIT 1
) n ON true
LEFT JOIN LATERAL (
    SELECT preco 
    FROM preco 
    WHERE produto_id = p.id 
    ORDER BY timestamp DESC 
    LIMIT 1
) pr ON true
LEFT JOIN LATERAL (
    SELECT descricao 
    FROM descricao 
    WHERE produto_id = p.id 
    ORDER BY timestamp DESC 
    LIMIT 1
) d ON true
WHERE p.id = 1;
```

### 2. Get Product at Specific Point in Time
```sql
-- Get product as it was on 2025-01-01
SELECT 
    p.id,
    n.nome,
    pr.preco,
    d.descricao
FROM produtos p
LEFT JOIN LATERAL (
    SELECT nome 
    FROM nome 
    WHERE produto_id = p.id 
    AND timestamp <= '2025-01-01 23:59:59'
    ORDER BY timestamp DESC 
    LIMIT 1
) n ON true
LEFT JOIN LATERAL (
    SELECT preco 
    FROM preco 
    WHERE produto_id = p.id 
    AND timestamp <= '2025-01-01 23:59:59'
    ORDER BY timestamp DESC 
    LIMIT 1
) pr ON true
LEFT JOIN LATERAL (
    SELECT descricao 
    FROM descricao 
    WHERE produto_id = p.id 
    AND timestamp <= '2025-01-01 23:59:59'
    ORDER BY timestamp DESC 
    LIMIT 1
) d ON true
WHERE p.id = 1;
```

### 3. Get Complete History
```sql
-- Get all changes for a product
SELECT 
    'nome' as attribute,
    nome as value,
    timestamp
FROM nome
WHERE produto_id = 1

UNION ALL

SELECT 
    'preco',
    preco::TEXT,
    timestamp
FROM preco
WHERE produto_id = 1

UNION ALL

SELECT 
    'descricao',
    LEFT(descricao, 50) || '...',
    timestamp
FROM descricao
WHERE produto_id = 1

ORDER BY timestamp DESC;
```

### 4. Price History Analysis
```sql
-- Get all price changes with differences
SELECT 
    preco,
    timestamp,
    preco - LAG(preco) OVER (ORDER BY timestamp) AS price_change,
    ROUND(((preco - LAG(preco) OVER (ORDER BY timestamp)) / 
           LAG(preco) OVER (ORDER BY timestamp) * 100), 2) AS percent_change
FROM preco
WHERE produto_id = 1
ORDER BY timestamp DESC;
```

### 5. Find Products with Recent Changes
```sql
-- Products with name changes in last 7 days
SELECT DISTINCT p.id, u.nome as owner
FROM produtos p
JOIN nome n ON n.produto_id = p.id
JOIN usuarios u ON u.id = p.usuario_id
WHERE n.timestamp > NOW() - INTERVAL '7 days'
ORDER BY p.id;
```

## Application Usage Examples

### Creating a Product (TypeScript/Prisma)
```typescript
async function createProduct(userId: number, nome: string, preco: number, descricao: string) {
    return await prisma.$transaction(async (tx) => {
        // Create product
        const product = await tx.produto.create({
            data: { usuario_id: userId }
        });
        
        // Insert initial values
        await tx.$executeRaw`
            INSERT INTO nome (produto_id, nome) VALUES (${product.id}, ${nome})
        `;
        await tx.$executeRaw`
            INSERT INTO preco (produto_id, preco) VALUES (${product.id}, ${preco})
        `;
        await tx.$executeRaw`
            INSERT INTO descricao (produto_id, descricao) VALUES (${product.id}, ${descricao})
        `;
        
        return product;
    });
}
```

### Updating Product Name
```typescript
async function updateProductName(productId: number, newName: string) {
    // Simply insert new value - history is automatic
    await prisma.$executeRaw`
        INSERT INTO nome (produto_id, nome) 
        VALUES (${productId}, ${newName})
    `;
}
```

### Getting Current Product
```typescript
async function getCurrentProduct(productId: number) {
    const result = await prisma.$queryRaw`
        SELECT 
            p.id,
            p.usuario_id,
            (SELECT nome FROM nome WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as nome,
            (SELECT preco FROM preco WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as preco,
            (SELECT descricao FROM descricao WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as descricao
        FROM produtos p
        WHERE p.id = ${productId}
    `;
    
    return result[0];
}
```

### Creating a View for Current Product State
```sql
-- Create a view for easier queries
CREATE OR REPLACE VIEW produtos_current AS
SELECT 
    p.id,
    p.usuario_id,
    (SELECT nome FROM nome WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as nome,
    (SELECT preco FROM preco WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as preco,
    (SELECT descricao FROM descricao WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as descricao,
    (SELECT timestamp FROM nome WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as nome_updated_at,
    (SELECT timestamp FROM preco WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as preco_updated_at,
    (SELECT timestamp FROM descricao WHERE produto_id = p.id ORDER BY timestamp DESC LIMIT 1) as descricao_updated_at
FROM produtos p;

-- Now queries become simple
SELECT * FROM produtos_current WHERE id = 1;
```

## Performance Considerations

### Indexes
All tables have indexes on:
- `produto_id` - For joining with produtos
- `timestamp` - For ordering and time-based queries

### Optimization Tips

1. **Use the View**: Create `produtos_current` view for common queries
2. **Limit History**: Consider archiving very old records
3. **Batch Inserts**: When creating products, use transactions
4. **Denormalize if Needed**: For high-traffic scenarios, consider:
   ```sql
   -- Add current values cache to produtos table
   ALTER TABLE produtos ADD COLUMN nome_atual VARCHAR(255);
   ALTER TABLE produtos ADD COLUMN preco_atual DECIMAL;
   ALTER TABLE produtos ADD COLUMN descricao_atual TEXT;
   
   -- Update with triggers when temporal tables change
   ```

## Data Migration

### If Migrating from Old Schema
```sql
-- Assuming old produtos table had nome, preco, descricao columns
INSERT INTO nome (produto_id, nome, timestamp)
SELECT id, nome, CURRENT_TIMESTAMP
FROM produtos_old;

INSERT INTO preco (produto_id, preco, timestamp)
SELECT id, preco, CURRENT_TIMESTAMP
FROM produtos_old;

INSERT INTO descricao (produto_id, descricao, timestamp)
SELECT id, descricao, CURRENT_TIMESTAMP
FROM produtos_old
WHERE descricao IS NOT NULL;
```

## Cleanup and Maintenance

### Archive Old History
```sql
-- Archive entries older than 1 year
CREATE TABLE descricao_archive AS
SELECT * FROM descricao WHERE timestamp < NOW() - INTERVAL '1 year';

DELETE FROM descricao WHERE timestamp < NOW() - INTERVAL '1 year';

-- Same for nome and preco tables
```

### Count History Entries
```sql
SELECT 
    p.id,
    COUNT(DISTINCT n.id) as nome_count,
    COUNT(DISTINCT pr.id) as preco_count,
    COUNT(DISTINCT d.id) as descricao_count
FROM produtos p
LEFT JOIN nome n ON n.produto_id = p.id
LEFT JOIN preco pr ON pr.produto_id = p.id
LEFT JOIN descricao d ON d.produto_id = p.id
GROUP BY p.id;
```

## Advanced Features

### Temporal Validity Queries
```sql
-- Get all products that had a price between $10 and $20 at any point
SELECT DISTINCT p.id
FROM produtos p
JOIN preco pr ON pr.produto_id = p.id
WHERE pr.preco BETWEEN 10 AND 20;
```

### Audit Trail
```sql
-- Complete change log for a product
SELECT 
    'Product Created' as event,
    MIN(timestamp) as event_time
FROM nome
WHERE produto_id = 1

UNION ALL

SELECT 
    'Name Changed: ' || nome,
    timestamp
FROM nome
WHERE produto_id = 1

UNION ALL

SELECT 
    'Price Changed: ' || preco,
    timestamp
FROM preco
WHERE produto_id = 1

ORDER BY event_time;
```

## Best Practices

1. **Always Insert, Never Update**: Preserve history by inserting new rows
2. **Use Transactions**: Keep related changes atomic
3. **Index Wisely**: produto_id and timestamp are critical
4. **Consider Retention**: Define data retention policies
5. **Create Views**: Simplify common queries with views
6. **Monitor Growth**: Track table sizes and plan archiving
