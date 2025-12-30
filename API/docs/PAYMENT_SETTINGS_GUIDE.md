# Payment Settings Implementation Guide

## Overview

This guide explains how to implement different PIX payment configurations for different sellers (usuarios, cooperativas, grupos) in the FeirinhaDaEsquina marketplace.

## Database Schema

### Payment Settings Tables

Each seller type has its own payment settings table:

- `usuario_payment_settings` - For individual users
- `cooperativa_payment_settings` - For cooperatives
- `grupo_payment_settings` - For farmer groups

### Payment Split Tracking

- `pagamento_split` - Records actual payment splits for each transaction

## Payment Settings Fields

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `platform_commission_percent` | DECIMAL(5,2) | Platform fee percentage | 10-15% |
| `tax_withholding_percent` | DECIMAL(5,2) | Tax retention percentage | 0% |
| `auto_transfer` | BOOLEAN | Enable automatic transfers | true |
| `payout_schedule` | VARCHAR(20) | When to pay out | 'instant' |
| `minimum_payout_amount` | DECIMAL(14,4) | Minimum payout amount | 10-50 |
| `active` | BOOLEAN | Settings active/inactive | true |

### Payout Schedules

- `instant` - Transfer immediately after payment
- `daily` - Accumulate and transfer daily
- `weekly` - Transfer once per week
- `monthly` - Transfer once per month
- `manual` - Admin triggers transfers

## Setup Examples

### 1. Setup Payment Settings for New Seller

```sql
-- When a cooperativa becomes a seller (is_vendedor = true)
INSERT INTO cooperativa_payment_settings (
    cooperativa_id,
    platform_commission_percent,
    tax_withholding_percent,
    auto_transfer,
    payout_schedule,
    minimum_payout_amount
) VALUES (
    123,        -- cooperativa.id
    10.00,      -- 10% platform commission
    0.00,       -- No tax withholding
    true,       -- Auto transfer enabled
    'instant',  -- Immediate payout
    50.00       -- Minimum R$50 for payout
);
```

### 2. Different Settings for Different Sellers

```sql
-- Large Cooperativa (negotiated lower commission)
INSERT INTO cooperativa_payment_settings (cooperativa_id, platform_commission_percent)
VALUES (1, 8.00);  -- Only 8% commission

-- Medium Cooperativa (standard rate)
INSERT INTO cooperativa_payment_settings (cooperativa_id, platform_commission_percent)
VALUES (2, 10.00);  -- Standard 10%

-- Small Group (higher rate, weekly payout)
INSERT INTO grupo_payment_settings (
    grupo_id, 
    platform_commission_percent,
    payout_schedule,
    minimum_payout_amount
) VALUES (5, 15.00, 'weekly', 100.00);

-- Individual User (highest rate, daily payout)
INSERT INTO usuario_payment_settings (
    usuario_id,
    platform_commission_percent,
    payout_schedule
) VALUES (789, 20.00, 'daily');
```

## Implementation: Creating Payment with Splits

### Step 1: Get Seller's Payment Settings

```javascript
async function getPaymentSettings(sellerType, sellerId) {
  const tables = {
    cooperativa: 'cooperativa_payment_settings',
    grupo: 'grupo_payment_settings',
    usuario: 'usuario_payment_settings'
  };
  
  const table = tables[sellerType];
  const idColumn = `${sellerType}_id`;
  
  const result = await db.query(`
    SELECT * FROM ${table}
    WHERE ${idColumn} = $1 AND active = true
  `, [sellerId]);
  
  if (result.rows.length === 0) {
    // Create default settings
    return createDefaultSettings(sellerType, sellerId);
  }
  
  return result.rows[0];
}
```

### Step 2: Calculate Split Amounts

```javascript
async function calculatePaymentSplit(totalAmount, sellerType, sellerId) {
  const settings = await getPaymentSettings(sellerType, sellerId);
  
  // Calculate platform commission
  const platformAmount = totalAmount * (settings.platform_commission_percent / 100);
  
  // Calculate tax withholding
  const taxAmount = totalAmount * (settings.tax_withholding_percent / 100);
  
  // Seller receives the rest
  const sellerAmount = totalAmount - platformAmount - taxAmount;
  
  return {
    total: totalAmount,
    seller: {
      amount: sellerAmount,
      percent: ((sellerAmount / totalAmount) * 100).toFixed(2)
    },
    platform: {
      amount: platformAmount,
      percent: settings.platform_commission_percent
    },
    tax: {
      amount: taxAmount,
      percent: settings.tax_withholding_percent
    },
    settings
  };
}
```

### Step 3: Create PIX Payment with OpenPix Split

```javascript
async function createPixPaymentWithSplit(compra_id) {
  // Get order details
  const order = await db.query(`
    SELECT 
      c.*,
      p.coop_vendedora_id,
      p.grupo_fornecedor_id,
      p.usuario_fornecedor_id,
      coop.pix_key as coop_pix_key,
      g.pix_key as grupo_pix_key,
      u.pix_key as usuario_pix_key
    FROM compra c
    JOIN post p ON p.id = c.post_id
    LEFT JOIN cooperativa coop ON coop.id = p.coop_vendedora_id
    LEFT JOIN grupo g ON g.id = p.grupo_fornecedor_id
    LEFT JOIN usuario u ON u.id = p.usuario_fornecedor_id
    WHERE c.id = $1
  `, [compra_id]);
  
  const orderData = order.rows[0];
  
  // Determine seller type and ID
  let sellerType, sellerId, sellerPixKey;
  if (orderData.coop_vendedora_id) {
    sellerType = 'cooperativa';
    sellerId = orderData.coop_vendedora_id;
    sellerPixKey = orderData.coop_pix_key;
  } else if (orderData.grupo_fornecedor_id) {
    sellerType = 'grupo';
    sellerId = orderData.grupo_fornecedor_id;
    sellerPixKey = orderData.grupo_pix_key;
  } else {
    sellerType = 'usuario';
    sellerId = orderData.usuario_fornecedor_id;
    sellerPixKey = orderData.usuario_pix_key;
  }
  
  // Calculate split
  const split = await calculatePaymentSplit(
    orderData.total_amount,
    sellerType,
    sellerId
  );
  
  // Create OpenPix charge with split
  const charge = await openpix.charge.create({
    value: Math.round(orderData.total_amount * 100), // cents
    correlationID: `compra-${compra_id}`,
    
    customer: {
      name: orderData.customer_name,
      email: orderData.customer_email
    },
    
    // Split configuration
    additionalInfo: [
      {
        key: 'split',
        value: JSON.stringify([
          {
            pixKey: sellerPixKey,
            value: Math.round(split.seller.amount * 100),
            description: `Venda ${sellerType} #${sellerId}`
          },
          {
            pixKey: process.env.PLATFORM_PIX_KEY,
            value: Math.round(split.platform.amount * 100),
            description: 'Comissão FeirinhaDaEsquina'
          }
          // Add tax split if applicable
          ...(split.tax.amount > 0 ? [{
            pixKey: process.env.TAX_PIX_KEY,
            value: Math.round(split.tax.amount * 100),
            description: 'Retenção de impostos'
          }] : [])
        ])
      }
    ]
  });
  
  // Save payment
  const payment = await db.query(`
    INSERT INTO pagamento_pix (
      compra_id,
      qr_code_text,
      qr_code_image_url,
      txid,
      pix_amount,
      pix_status
    ) VALUES ($1, $2, $3, $4, $5, 'pending')
    RETURNING id
  `, [
    compra_id,
    charge.charge.brcode,
    charge.charge.qrCodeImage,
    charge.charge.correlationID,
    orderData.total_amount
  ]);
  
  const pagamento_pix_id = payment.rows[0].id;
  
  // Record split details
  await recordPaymentSplit(pagamento_pix_id, split, sellerType, sellerId, sellerPixKey);
  
  return charge;
}
```

### Step 4: Record Payment Split Details

```javascript
async function recordPaymentSplit(pagamento_pix_id, split, sellerType, sellerId, sellerPixKey) {
  // Seller split
  await db.query(`
    INSERT INTO pagamento_split (
      pagamento_pix_id,
      recipient_type,
      recipient_id,
      split_amount,
      split_percent,
      pix_key,
      description
    ) VALUES ($1, 'seller', $2, $3, $4, $5, $6)
  `, [
    pagamento_pix_id,
    sellerId,
    split.seller.amount,
    split.seller.percent,
    sellerPixKey,
    `Venda ${sellerType}`
  ]);
  
  // Platform split
  await db.query(`
    INSERT INTO pagamento_split (
      pagamento_pix_id,
      recipient_type,
      recipient_id,
      split_amount,
      split_percent,
      pix_key,
      description
    ) VALUES ($1, 'platform', NULL, $2, $3, $4, 'Comissão plataforma')
  `, [
    pagamento_pix_id,
    split.platform.amount,
    split.platform.percent,
    process.env.PLATFORM_PIX_KEY
  ]);
  
  // Tax split (if applicable)
  if (split.tax.amount > 0) {
    await db.query(`
      INSERT INTO pagamento_split (
        pagamento_pix_id,
        recipient_type,
        recipient_id,
        split_amount,
        split_percent,
        pix_key,
        description
      ) VALUES ($1, 'tax', NULL, $2, $3, $4, 'Retenção impostos')
    `, [
      pagamento_pix_id,
      split.tax.amount,
      split.tax.percent,
      process.env.TAX_PIX_KEY
    ]);
  }
}
```

## Updating Payment Settings

### Admin Updates Commission

```javascript
app.put('/admin/payment-settings/:type/:id', async (req, res) => {
  const { type, id } = req.params; // type: cooperativa, grupo, usuario
  const { platform_commission_percent } = req.body;
  
  const table = `${type}_payment_settings`;
  const idColumn = `${type}_id`;
  
  await db.query(`
    UPDATE ${table}
    SET 
      platform_commission_percent = $1,
      updated_at = NOW()
    WHERE ${idColumn} = $2
  `, [platform_commission_percent, id]);
  
  res.json({ message: 'Payment settings updated' });
});
```

## Querying Payment Data

### Get Seller's Earnings Report

```sql
-- Get total earnings for a cooperativa
SELECT 
  c.username_slug,
  COUNT(ps.id) as total_sales,
  SUM(ps.split_amount) as total_earnings,
  AVG(ps.split_percent) as avg_commission_kept
FROM cooperativa c
JOIN cooperativa_payment_settings cps ON cps.cooperativa_id = c.id
JOIN pagamento_split ps ON ps.recipient_id = c.id AND ps.recipient_type = 'seller'
JOIN pagamento_pix pp ON pp.id = ps.pagamento_pix_id
WHERE pp.pix_status = 'paid'
  AND c.id = 123
GROUP BY c.id, c.username_slug;
```

### Platform Revenue Report

```sql
-- Platform's commission revenue
SELECT 
  DATE(ps.created_at) as date,
  COUNT(*) as transactions,
  SUM(ps.split_amount) as platform_revenue,
  AVG(ps.split_percent) as avg_commission_rate
FROM pagamento_split ps
WHERE ps.recipient_type = 'platform'
  AND ps.created_at > NOW() - INTERVAL '30 days'
GROUP BY DATE(ps.created_at)
ORDER BY date DESC;
```

### Compare Seller Performance

```sql
-- Compare commission rates across sellers
SELECT 
  'cooperativa' as seller_type,
  c.username_slug as seller_name,
  cps.platform_commission_percent as commission_rate,
  COUNT(ps.id) as sales_count,
  SUM(ps.split_amount) as total_earned
FROM cooperativa c
JOIN cooperativa_payment_settings cps ON cps.cooperativa_id = c.id
LEFT JOIN pagamento_split ps ON ps.recipient_id = c.id AND ps.recipient_type = 'seller'
WHERE c.is_vendedor = true
GROUP BY c.id, c.username_slug, cps.platform_commission_percent

UNION ALL

SELECT 
  'grupo' as seller_type,
  g.username_slug,
  gps.platform_commission_percent,
  COUNT(ps.id),
  SUM(ps.split_amount)
FROM grupo g
JOIN grupo_payment_settings gps ON gps.grupo_id = g.id
LEFT JOIN pagamento_split ps ON ps.recipient_id = g.id AND ps.recipient_type = 'seller'
WHERE g.is_vendedor = true
GROUP BY g.id, g.username_slug, gps.platform_commission_percent

ORDER BY total_earned DESC;
```

## Best Practices

### 1. Default Settings on Seller Activation

When setting `is_vendedor = true`, automatically create payment settings:

```javascript
async function activateSeller(sellerType, sellerId) {
  // Set as seller
  await db.query(`
    UPDATE ${sellerType}
    SET is_vendedor = true
    WHERE id = $1
  `, [sellerId]);
  
  // Create default payment settings
  const defaults = {
    cooperativa: { commission: 10, minPayout: 50 },
    grupo: { commission: 12, minPayout: 25 },
    usuario: { commission: 15, minPayout: 10 }
  };
  
  const config = defaults[sellerType];
  
  await db.query(`
    INSERT INTO ${sellerType}_payment_settings (
      ${sellerType}_id,
      platform_commission_percent,
      minimum_payout_amount
    ) VALUES ($1, $2, $3)
    ON CONFLICT (${sellerType}_id) DO NOTHING
  `, [sellerId, config.commission, config.minPayout]);
}
```

### 2. Validate PIX Key Before Payment

```javascript
async function validateSellerForPayment(sellerType, sellerId) {
  const result = await db.query(`
    SELECT 
      e.is_vendedor,
      e.pix_key,
      ps.active as settings_active,
      ps.platform_commission_percent
    FROM ${sellerType} e
    LEFT JOIN ${sellerType}_payment_settings ps 
      ON ps.${sellerType}_id = e.id
    WHERE e.id = $1
  `, [sellerId]);
  
  const seller = result.rows[0];
  
  if (!seller.is_vendedor) {
    throw new Error('Seller not activated');
  }
  
  if (!seller.pix_key) {
    throw new Error('PIX key not configured');
  }
  
  if (!seller.settings_active) {
    throw new Error('Payment settings not active');
  }
  
  return seller;
}
```

### 3. Handle Settings Not Found

```javascript
async function getOrCreatePaymentSettings(sellerType, sellerId) {
  let settings = await getPaymentSettings(sellerType, sellerId);
  
  if (!settings) {
    // Create with defaults
    settings = await createDefaultSettings(sellerType, sellerId);
  }
  
  return settings;
}
```

## Migration Strategy

### For Existing Sellers

```sql
-- Create payment settings for all existing sellers
INSERT INTO cooperativa_payment_settings (cooperativa_id, platform_commission_percent)
SELECT id, 10.00
FROM cooperativa
WHERE is_vendedor = true
ON CONFLICT (cooperativa_id) DO NOTHING;

INSERT INTO grupo_payment_settings (grupo_id, platform_commission_percent)
SELECT id, 12.00
FROM grupo
WHERE is_vendedor = true
ON CONFLICT (grupo_id) DO NOTHING;

INSERT INTO usuario_payment_settings (usuario_id, platform_commission_percent)
SELECT id, 15.00
FROM usuario
WHERE is_vendedor = true
ON CONFLICT (usuario_id) DO NOTHING;
```

## Summary

This flexible payment settings system allows you to:

✅ Configure different commission rates per seller
✅ Support different payout schedules
✅ Track tax withholding
✅ Record detailed split information
✅ Generate revenue reports
✅ Negotiate custom rates with large sellers
✅ Maintain full audit trail

The system scales from MVP (default rates for everyone) to enterprise (custom contracts per seller).
