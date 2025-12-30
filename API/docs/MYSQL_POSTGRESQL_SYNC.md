# MySQL to PostgreSQL Data Synchronization Guide

## Overview

This guide explains how to sync data from a MySQL database into your PostgreSQL database **without changing to MySQL**. You can keep your PostgreSQL database and integrate MySQL data using various approaches.

---

## Why Keep PostgreSQL?

PostgreSQL is generally superior to MySQL for:
- Complex queries and advanced SQL features
- Data integrity and ACID compliance
- Better support for JSON, arrays, and custom types
- Superior concurrency control
- More powerful extension system

---

## Synchronization Approaches

### 1. **Direct Data Migration (One-time or Periodic)**

Use migration tools to extract data from MySQL and import into PostgreSQL.

#### **Tools:**

##### **pgloader** (Recommended)
Specifically designed for MySQL → PostgreSQL migration with automatic type conversion.

```bash
# Install pgloader
apt-get install pgloader  # Debian/Ubuntu
brew install pgloader      # macOS

# Simple migration
pgloader mysql://user:password@mysql-host/database_name \
         postgresql://user:password@postgres-host/database_name

# With configuration file
pgloader migration.load
```

**Configuration file example (`migration.load`):**
```lisp
LOAD DATABASE
  FROM mysql://mysql_user:password@mysql_host/source_db
  INTO postgresql://pg_user:password@pg_host/target_db

WITH include drop, create tables, create indexes, reset sequences

SET maintenance_work_mem to '128MB',
    work_mem to '12MB',
    search_path to 'public'

CAST type datetime to timestamptz
     drop default drop not null using zero-dates-to-null,
     
     type date drop not null drop default using zero-dates-to-null

BEFORE LOAD DO
  $$ DROP SCHEMA IF EXISTS public CASCADE; $$,
  $$ CREATE SCHEMA public; $$;
```

##### **pg_chameleon**
Real-time replication from MySQL to PostgreSQL.

```bash
# Install
pip install pg_chameleon

# Initialize configuration
chameleon set_configuration_files

# Configure config file (~/.pg_chameleon/configuration/default.yml)
# Then initialize and start replication
chameleon create_replica_schema --config default
chameleon init_replica --config default
chameleon start_replica --config default
```

##### **Other ETL Tools**
- **Apache NiFi** - Visual dataflow programming
- **Airbyte** - Open-source data integration
- **Talend** - Enterprise ETL solution
- **Apache Airflow** - Workflow orchestration

---

### 2. **Foreign Data Wrapper (FDW)**

Query MySQL data directly from PostgreSQL without copying data.

#### **Setup:**

```sql
-- Install mysql_fdw extension in PostgreSQL
CREATE EXTENSION mysql_fdw;

-- Create foreign server pointing to MySQL
CREATE SERVER mysql_server
  FOREIGN DATA WRAPPER mysql_fdw
  OPTIONS (
    host 'mysql-host',
    port '3306'
  );

-- Create user mapping
CREATE USER MAPPING FOR postgres
  SERVER mysql_server
  OPTIONS (
    username 'mysql_user',
    password 'mysql_password'
  );

-- Import foreign schema (auto-create all tables)
IMPORT FOREIGN SCHEMA mysql_database
  FROM SERVER mysql_server
  INTO public;

-- Or manually create foreign tables
CREATE FOREIGN TABLE mysql_products (
  id INT,
  name VARCHAR(255),
  price DECIMAL(10,2),
  created_at TIMESTAMP
)
SERVER mysql_server
OPTIONS (
  dbname 'mysql_database',
  table_name 'products'
);
```

#### **Usage:**

```sql
-- Query MySQL data from PostgreSQL
SELECT * FROM mysql_products WHERE price > 100;

-- Join with local PostgreSQL tables
SELECT 
  p.name,
  pg.stock_quantity
FROM mysql_products p
JOIN postgres_inventory pg ON pg.product_id = p.id;

-- Aggregate MySQL data
SELECT category, COUNT(*), AVG(price)
FROM mysql_products
GROUP BY category;
```

#### **Pros & Cons:**

✅ **Pros:**
- No data duplication
- Real-time access to MySQL data
- No sync lag

❌ **Cons:**
- Network latency for each query
- Limited performance for complex queries
- Depends on MySQL availability

---

### 3. **Application-Level Sync**

Build a sync service in your Node.js application.

#### **Implementation Example:**

```javascript
// sync-service.js
const mysql = require('mysql2/promise');
const { Pool } = require('pg');

class DataSyncService {
  constructor() {
    this.mysqlConn = null;
    this.pgPool = new Pool({
      host: process.env.PG_HOST,
      port: process.env.PG_PORT,
      database: process.env.PG_DATABASE,
      user: process.env.PG_USER,
      password: process.env.PG_PASSWORD,
    });
  }

  async connect() {
    this.mysqlConn = await mysql.createConnection({
      host: process.env.MYSQL_HOST,
      port: process.env.MYSQL_PORT,
      database: process.env.MYSQL_DATABASE,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
    });
  }

  async syncProducts() {
    console.log('Starting product sync...');
    
    // Fetch from MySQL
    const [rows] = await this.mysqlConn.execute(
      'SELECT id, name, price, category, updated_at FROM products WHERE updated_at > ?',
      [this.getLastSyncTime()]
    );

    console.log(`Found ${rows.length} products to sync`);

    // Insert/Update in PostgreSQL
    for (const row of rows) {
      await this.pgPool.query(
        `INSERT INTO products (id, name, price, category, updated_at, synced_from_mysql)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           price = EXCLUDED.price,
           category = EXCLUDED.category,
           updated_at = EXCLUDED.updated_at,
           last_mysql_sync = NOW()`,
        [row.id, row.name, row.price, row.category, row.updated_at]
      );
    }

    this.updateLastSyncTime();
    console.log('Product sync complete');
  }

  getLastSyncTime() {
    // Retrieve from sync_status table or config
    return '2025-01-01 00:00:00';
  }

  updateLastSyncTime() {
    // Store current timestamp for next sync
  }

  async close() {
    await this.mysqlConn.end();
    await this.pgPool.end();
  }
}

// Usage
async function runSync() {
  const syncService = new DataSyncService();
  await syncService.connect();
  await syncService.syncProducts();
  await syncService.close();
}

// Schedule periodic sync
const cron = require('node-cron');
cron.schedule('*/15 * * * *', runSync); // Every 15 minutes
```

#### **Pros & Cons:**

✅ **Pros:**
- Full control over sync logic
- Can transform data during sync
- Easy to debug and maintain
- Can implement complex business logic

❌ **Cons:**
- More code to maintain
- Potential sync lag
- Need to handle errors and retries

---

### 4. **CSV Export/Import**

Simple approach for one-time migrations or small datasets.

#### **Export from MySQL:**

```bash
# Export single table
mysql -u user -p -e "SELECT * FROM products" database_name > products.csv

# Export with custom query
mysql -u user -p -e "
  SELECT id, name, price, created_at
  FROM products
  WHERE active = 1
  ORDER BY id
" database_name > products.csv

# Export multiple tables with mysqldump
mysqldump -u user -p --tab=/tmp/export database_name
```

#### **Import to PostgreSQL:**

```bash
# Using psql COPY command
psql -d database_name -c "\COPY products FROM '/path/to/products.csv' WITH (FORMAT csv, HEADER true)"

# Using SQL COPY
psql -d database_name << EOF
COPY products (id, name, price, created_at)
FROM '/path/to/products.csv'
WITH (FORMAT csv, HEADER true, DELIMITER ',', QUOTE '"');
EOF
```

#### **Data Transformation Script:**

```python
# transform_csv.py
import csv
import sys

def transform_mysql_to_postgres(input_file, output_file):
    with open(input_file, 'r') as infile, open(output_file, 'w') as outfile:
        reader = csv.DictReader(infile)
        fieldnames = reader.fieldnames
        writer = csv.DictWriter(outfile, fieldnames=fieldnames)
        writer.writeheader()
        
        for row in reader:
            # Transform data types
            if row.get('created_at') == '0000-00-00 00:00:00':
                row['created_at'] = None
            if row.get('price') == '':
                row['price'] = '0.00'
            
            writer.writerow(row)

if __name__ == '__main__':
    transform_mysql_to_postgres(sys.argv[1], sys.argv[2])
```

---

## Decision Matrix

| Approach | Use Case | Complexity | Real-time | Performance |
|----------|----------|------------|-----------|-------------|
| **pgloader** | One-time migration | Low | No | Excellent |
| **pg_chameleon** | Continuous replication | Medium | Yes | Good |
| **Foreign Data Wrapper** | Query occasionally | Low | Yes | Fair (network dependent) |
| **Application Sync** | Custom logic needed | Medium-High | Configurable | Good |
| **CSV Export/Import** | Small datasets, one-time | Low | No | Good |

---

## Recommended Strategy

### **For Production:**

1. **Initial Migration**: Use `pgloader` to migrate existing data
2. **Ongoing Sync**: Choose based on requirements:
   - **Real-time critical**: pg_chameleon or Application-level sync
   - **Query occasionally**: Foreign Data Wrapper
   - **Batch updates**: Scheduled application sync (cron)

### **For Development/Testing:**

- Use CSV export/import for quick testing
- Use FDW for prototyping without data duplication

---

## Example: Complete Sync Solution

```javascript
// complete-sync-solution.js
const mysql = require('mysql2/promise');
const { Pool } = require('pg');
const cron = require('node-cron');

class MySQLPostgreSQLSync {
  constructor(config) {
    this.config = config;
    this.mysqlPool = mysql.createPool(config.mysql);
    this.pgPool = new Pool(config.postgres);
  }

  async syncTable(tableName, primaryKey = 'id') {
    console.log(`[${new Date().toISOString()}] Syncing ${tableName}...`);
    
    const client = await this.pgPool.connect();
    
    try {
      await client.query('BEGIN');
      
      // Get last sync timestamp
      const lastSync = await this.getLastSyncTimestamp(client, tableName);
      
      // Fetch updated records from MySQL
      const [rows] = await this.mysqlPool.execute(
        `SELECT * FROM ${tableName} WHERE updated_at > ?`,
        [lastSync]
      );

      if (rows.length === 0) {
        console.log(`No new records to sync for ${tableName}`);
        await client.query('COMMIT');
        return;
      }

      // Bulk upsert to PostgreSQL
      for (const row of rows) {
        const columns = Object.keys(row);
        const values = Object.values(row);
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
        const updates = columns
          .filter(col => col !== primaryKey)
          .map(col => `${col} = EXCLUDED.${col}`)
          .join(', ');

        await client.query(
          `INSERT INTO ${tableName} (${columns.join(', ')})
           VALUES (${placeholders})
           ON CONFLICT (${primaryKey}) DO UPDATE SET ${updates}`,
          values
        );
      }

      // Update sync timestamp
      await this.updateLastSyncTimestamp(client, tableName);
      
      await client.query('COMMIT');
      console.log(`✓ Synced ${rows.length} records from ${tableName}`);
      
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(`✗ Error syncing ${tableName}:`, error);
      throw error;
    } finally {
      client.release();
    }
  }

  async getLastSyncTimestamp(client, tableName) {
    const result = await client.query(
      'SELECT last_sync FROM sync_status WHERE table_name = $1',
      [tableName]
    );
    return result.rows[0]?.last_sync || '1970-01-01 00:00:00';
  }

  async updateLastSyncTimestamp(client, tableName) {
    await client.query(
      `INSERT INTO sync_status (table_name, last_sync)
       VALUES ($1, NOW())
       ON CONFLICT (table_name) DO UPDATE SET last_sync = NOW()`,
      [tableName]
    );
  }

  async close() {
    await this.mysqlPool.end();
    await this.pgPool.end();
  }
}

// Configuration
const config = {
  mysql: {
    host: process.env.MYSQL_HOST,
    port: 3306,
    database: process.env.MYSQL_DB,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    waitForConnections: true,
    connectionLimit: 10,
  },
  postgres: {
    host: process.env.PG_HOST,
    port: 5432,
    database: process.env.PG_DB,
    user: process.env.PG_USER,
    password: process.env.PG_PASSWORD,
    max: 20,
  }
};

// Initialize sync service
const syncService = new MySQLPostgreSQLSync(config);

// Sync tables every 10 minutes
cron.schedule('*/10 * * * *', async () => {
  try {
    await syncService.syncTable('products');
    await syncService.syncTable('orders');
    await syncService.syncTable('customers');
  } catch (error) {
    console.error('Sync failed:', error);
  }
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  await syncService.close();
  process.exit(0);
});
```

---

## Monitoring & Best Practices

### **Create Sync Monitoring Table:**

```sql
CREATE TABLE sync_status (
  table_name VARCHAR(255) PRIMARY KEY,
  last_sync TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_sync_count INT DEFAULT 0,
  last_error TEXT,
  last_error_at TIMESTAMP
);

CREATE INDEX idx_sync_status_last_sync ON sync_status(last_sync);
```

### **Best Practices:**

1. **Use transactions** for data consistency
2. **Log sync operations** for debugging
3. **Monitor sync lag** and set alerts
4. **Handle data type differences** between MySQL and PostgreSQL
5. **Test with small datasets first**
6. **Use connection pooling** for better performance
7. **Implement retry logic** for transient failures
8. **Validate data after sync**

---

## Conclusion

You **do not need to switch to MySQL**. PostgreSQL is the better choice for your application. Use the appropriate sync method based on your requirements:

- **Quick one-time**: pgloader or CSV
- **Real-time**: pg_chameleon or custom sync service
- **Occasional queries**: Foreign Data Wrapper
- **Full control**: Application-level sync with Node.js

Choose the approach that best fits your use case and maintain PostgreSQL as your primary database.
