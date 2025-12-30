# Payment System Setup Guide

## Overview

This guide explains how the simplified PIX payment system works in Feirinha da Esquina, including table structures, payment flows, and setup instructions.

## Database Tables

### Core Payment Tables

#### 1. `compra` (Purchase)
The main purchase/order table that tracks all transactions.

```sql
- id: unique identifier
- usuario_id: buyer
- endereco_id: delivery address
- status: order status
- total: total amount
- created_at: timestamp
```

#### 2. `pagamento_pix` (PIX Payment)
Stores PIX payment information for each purchase.

```sql
- id: unique identifier
- compra_id: FK to compra
- txid: transaction ID from PIX provider
- qr_code: PIX QR code string
- qr_code_image: base64 image
- amount: payment amount
- status: pending/paid/expired/cancelled
- expires_at: QR code expiration
- paid_at: when payment was confirmed
- created_at: timestamp
```

#### 3. `pagamento_webhook` (Payment Webhook)
Logs all webhook notifications from PIX provider.

```sql
- id: unique identifier
- pagamento_pix_id: FK to pagamento_pix
- provider: PIX provider name (efi, openpix, etc)
- event_type: type of webhook event
- payload: JSON payload from provider
- processed: whether webhook was processed
- processed_at: when it was processed
- received_at: timestamp
```

#### 4. `pagamento_split` (Payment Split)
Tracks how payments are split between sellers and platform.

```sql
- id: unique identifier
- created_at: timestamp
- recipient_id: FK to usuario (who receives money)
- pagamento_pix_id: FK to pagamento_pix
- amount: amount for this recipient
- commission_percent: platform commission rate at time of sale
- status: pending/completed/failed
- paid_at: when split was paid
- created_by: FK to usuario (who created the split)
```

### Seller Configuration Tables

#### 5. `cooperativa`, `grupo`, `usuario`
Each has:
```sql
- pix_key: PIX key for receiving payments
- pix_key_type: cpf/cnpj/email/phone/random
- is_vendedor: boolean (can sell/receive payments)
```

#### 6. `cooperativa_commission`, `grupo_commission`, `usuario_commission`
Temporal tables that track commission rate changes over time:
```sql
- id: unique identifier
- cooperativa_id/grupo_id/usuario_id: FK to respective entity
- commission_percent: platform commission rate (%)
- created_at: when this rate became effective
- created_by: FK to usuario (who set this rate)
```

**Why Temporal Tables?**
- Track commission history (audit trail)
- Support rate changes without affecting past orders
- Query exact commission at any point in time
- Comply with financial regulations

## Payment Flow

### 1. Customer Places Order

```
POST /api/compras
{
  "usuario_id": 123,
  "endereco_id": 456,
  "produtos": [
    {"post_id": 789, "quantidade": 2, "preco": 10.50}
  ]
}
```

**What happens:**
- Create `compra` record with status='pending'
- Calculate total amount
- Calculate splits for each seller involved

### 2. Generate PIX Payment

```
POST /api/pagamentos/pix/generate
{
  "compra_id": 999
}
```

**What happens:**
- For each seller in the order:
  - Get current commission rate from temporal table:
    ```sql
    SELECT commission_percent 
    FROM cooperativa_commission 
    WHERE cooperativa_id = ? 
    ORDER BY created_at DESC 
    LIMIT 1
    ```
  - Calculate seller amount = product_price * (1 - commission_percent/100)
  - Calculate platform amount = product_price * commission_percent/100
- Call PIX provider API (EFI/OpenPIX) to create charge
- Store response in `pagamento_pix`:
  - txid from provider
  - qr_code string
  - qr_code_image (base64)
  - expires_at (usually 15-30 minutes)
  - status='pending'
- Create `pagamento_split` records for each seller:
  - Store splits with commission_percent **from the temporal table**
  - status='pending'

### 3. Customer Scans QR Code & Pays

Customer uses their bank app to scan QR code and complete payment.

### 4. Webhook Notification

PIX provider sends webhook to your endpoint:

```
POST /api/webhooks/pix
{
  "txid": "abc123",
  "status": "paid",
  "paidAt": "2025-01-15T10:30:00Z",
  "amount": 100.00
}
```

**What happens:**
- Create `pagamento_webhook` record with full payload
- Find `pagamento_pix` by txid
- Update `pagamento_pix`:
  - status='paid'
  - paid_at=now
- Update `compra`:
  - status='paid'
- Mark webhook as processed:
  - processed=true
  - processed_at=now

### 5. Process Payment Splits

After payment is confirmed, process splits:

```javascript
// For each pagamento_split record
for (const split of splits) {
  // Call PIX provider API to transfer money to seller
  await pixProvider.transfer({
    recipient_pix_key: seller.pix_key,
    amount: split.amount,
    description: `Venda #${compra.id}`
  });
  
  // Update split status
  split.status = 'completed';
  split.paid_at = now;
}
```

## Setup Instructions

### 1. Choose PIX Provider

**EFI (formerly Gerencianet)**
- Pros: Established, good documentation, split payment support
- Cons: Higher fees, more bureaucracy
- Cost: ~3% per transaction

**OpenPIX**
- Pros: Developer-friendly, lower fees, modern API
- Cons: Newer company, less proven at scale
- Cost: ~1.5-2% per transaction

### 2. Register & Get API Credentials

**For EFI:**
1. Sign up at https://sejaefi.com.br
2. Complete company verification (CNPJ required)
3. Get API credentials from dashboard
4. Download SSL certificates

**For OpenPIX:**
1. Sign up at https://openpix.com.br
2. Verify email
3. Get API key from dashboard (simpler process)

### 3. Configure Environment Variables

```env
# PIX Provider
PIX_PROVIDER=openpix  # or 'efi'

# OpenPIX
OPENPIX_API_KEY=your_api_key
OPENPIX_WEBHOOK_SECRET=your_webhook_secret

# EFI
EFI_CLIENT_ID=your_client_id
EFI_CLIENT_SECRET=your_client_secret
EFI_CERTIFICATE_PATH=/path/to/cert.pem
EFI_SANDBOX=false

# Webhook URL (must be HTTPS in production)
WEBHOOK_URL=https://yourdomain.com/api/webhooks/pix
```

### 4. Implement PIX Provider Wrapper

Create an abstraction layer:

```javascript
// services/pixProvider.js
class PixProvider {
  constructor() {
    this.provider = process.env.PIX_PROVIDER === 'efi' 
      ? new EfiProvider()
      : new OpenPixProvider();
  }

  async createCharge({ amount, txid, expiresIn }) {
    return this.provider.createCharge({ amount, txid, expiresIn });
  }

  async checkPayment(txid) {
    return this.provider.checkPayment(txid);
  }

  async transfer({ recipient_pix_key, amount, description }) {
    return this.provider.transfer({ recipient_pix_key, amount, description });
  }
}
```

### 5. Set Up Webhook Endpoint

```javascript
// routes/webhooks.js
router.post('/webhooks/pix', async (req, res) => {
  try {
    // Verify webhook signature
    const isValid = verifyWebhookSignature(req);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid signature' });
    }

    // Store webhook
    const webhook = await db.pagamento_webhook.create({
      provider: process.env.PIX_PROVIDER,
      event_type: req.body.type || 'payment',
      payload: req.body,
      received_at: new Date()
    });

    // Process async
    processWebhookAsync(webhook.id);

    // Return 200 immediately
    res.status(200).json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ error: 'Internal error' });
  }
});
```

### 6. Configure Seller PIX Keys

Each seller (cooperativa/grupo/usuario) must configure:

```javascript
// Update seller profile
await db.cooperativa.update({
  pix_key: '12345678901',  // CPF
  pix_key_type: 'cpf',
  is_vendedor: true
}, { where: { id: cooperativaId } });

// Set initial commission rate
await db.cooperativa_commission.create({
  cooperativa_id: cooperativaId,
  commission_percent: 10,   // 10% platform fee
  created_at: new Date(),
  created_by: adminUserId
});
```

## Commission Management

Platform commission rates can vary per seller and change over time. The temporal tables (`cooperativa_commission`, `grupo_commission`, `usuario_commission`) track all changes with full audit history.

### Example Commission Calculation

```
Product Price: R$ 100.00
Commission: 10% (from temporal table at time of purchase)

Platform receives: R$ 10.00
Seller receives: R$ 90.00
```

### Updating Commission Rates

```javascript
// Change commission for a specific seller
await db.cooperativa_commission.create({
  cooperativa_id: cooperativaId,
  commission_percent: 15,  // New rate: 15%
  created_at: new Date(),
  created_by: adminUserId
});
```

**Important:** 
- Each rate change creates a NEW row (temporal pattern)
- Old orders keep their original commission rates (stored in `pagamento_split.commission_percent`)
- New orders use the latest commission rate
- Full history is preserved for auditing

### Querying Commission History

```javascript
// Get current commission
const currentRate = await db.cooperativa_commission.findOne({
  where: { cooperativa_id: 123 },
  order: [['created_at', 'DESC']],
  limit: 1
});

// Get all commission changes
const history = await db.cooperativa_commission.findAll({
  where: { cooperativa_id: 123 },
  order: [['created_at', 'DESC']]
});

// Get commission at specific date
const rateAtDate = await db.cooperativa_commission.findOne({
  where: { 
    cooperativa_id: 123,
    created_at: { [Op.lte]: specificDate }
  },
  order: [['created_at', 'DESC']],
  limit: 1
});
```

## Testing

### Test Flow (Sandbox)

1. Create test purchase
2. Generate PIX QR code
3. Use provider's test payment simulator
4. Verify webhook received
5. Check splits processed correctly

### Important Test Cases

- Payment timeout/expiration
- Partial payments (should reject)
- Duplicate webhooks (idempotency)
- Failed splits
- Invalid PIX keys
- Commission calculation accuracy
- Commission rate changes between quote and payment

## Security Considerations

1. **Webhook Verification**: Always verify webhook signatures
2. **HTTPS Only**: Never use HTTP for webhooks in production
3. **Idempotency**: Handle duplicate webhooks gracefully
4. **Rate Limiting**: Protect webhook endpoint from abuse
5. **Sensitive Data**: Never log full PIX keys or credentials
6. **Database Transactions**: Use transactions for payment updates
7. **Commission Integrity**: Lock commission rate at order creation

## Monitoring

Track these metrics:

- Payment success rate
- Average payment time
- Webhook processing latency
- Failed splits
- Commission accuracy
- Provider downtime
- Commission rate changes

## Troubleshooting

### Payment stuck in "pending"
- Check webhook endpoint is reachable
- Verify webhook signature validation
- Check provider dashboard for payment status

### Split failed
- Verify seller PIX key is valid
- Check seller has pix_key configured
- Review provider transfer logs

### Webhook not received
- Verify webhook URL in provider dashboard
- Check firewall/security groups
- Test with provider's webhook simulator

### Wrong commission applied
- Check temporal table has current rate
- Verify split was created with correct commission_percent
- Review commission history for rate changes

## Future Enhancements

- Automatic refunds
- Partial refunds
- Payment disputes
- Multiple payment methods
- Recurring payments
- Payment scheduling
- Commission tiers based on volume
- Automatic commission adjustments
