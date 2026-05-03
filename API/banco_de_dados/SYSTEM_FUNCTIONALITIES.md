# Feirinha da Esquina - System Functionalities

## Overview

Feirinha da Esquina is a comprehensive platform that combines a **collaborative botanical knowledge base** with a **local marketplace for agricultural products**. The system enables crowdsourced botanical data collection while facilitating commerce between local producers and consumers.

---

## Core Functionalities

### 1. User Management System

#### 1.1 User Registration & Authentication
- **User Accounts** (`usuario`)
  - Email-based registration with validation
  - URL-safe username slugs for profiles
  - CPF, gender, birth date tracking
  - Profile website links
  - Soft deletion with audit trail

- **Authentication & Security**
  - Session management with device tracking
  - Two-factor authentication (2FA) via mobile app and email
  - Backup codes and recovery tokens
  - Password reset with security tracking
  - Login attempt monitoring
  - Account lockout mechanisms
  - Trusted and forbidden device management

#### 1.2 User Profiles
- **Contact Information**
  - Multiple WhatsApp numbers per user
  - Multiple social media profiles
  - Address management
  - Profile images

- **User Roles**
  - Buyer/consumer role (default)
  - Seller/vendor role (tracked historically)
  - Expert contributor status for botanical data

- **Financial Information**
  - PIX payment keys (multiple types)
  - Commission rates (for platform transactions)

### 2. Group/Organization Management

#### 2.1 Group Structure (`grupo`)
- Organization profiles (cooperatives, CSAs, producer groups)
- CNPJ (business registration) tracking
- Group username slugs for public profiles
- Group PIX payment information
- Seller status for groups

#### 2.2 Group Features
- Group names and descriptions (version history)
- Group addresses
- Group images
- WhatsApp numbers for groups
- Social media profiles for groups
- Commission rates for group transactions
- User permissions within groups (fine-grained access control)
- Supplier relationships (groups can supply to other groups)

### 3. Botanical Knowledge Base (Crowdsourced)

#### 3.1 Species Information (`especie`)
- **Basic Botanical Data**
  - Scientific name (genus, family, variety)
  - Native/heirloom species marking
  - Optional link to species in database

- **Crowdsourced Properties** (with voting system)
  - Natural habitats
  - Pollination types and methods
  - Soil preferences
  - Light requirements
  - Water needs
  - Economic uses
  - Propagation methods
  - Medicinal properties
  - Agroecological properties

#### 3.2 Geographic Context
All crowdsourced data includes:
- City, state, country
- GPS coordinates (latitude/longitude)
- Climate information
- Soil type
- Community voting (upvotes/downvotes)
- Expert voting (weighted differently)

#### 3.3 Phenological Calendar
- **Event Tracking** (`especie_mes_evento`)
  - Planting months
  - Flowering months
  - Fruiting months
  - Geographic context for each observation

- **Growing Periods** (`especie_dias_plantio_colheita`)
  - Days from planting to harvest (min/max ranges)
  - Specific to plant parts
  - Geographic variations

#### 3.4 References & Citations
- Academic references support
- Links to external sources
- Citation tracking for botanical data

#### 3.5 Activity Logging & Gamification
- Complete audit trail of botanical data changes
- User contribution tracking
- Badge system for contributors
  - First contribution badges
  - Expert reviewer badges
  - Milestone badges (bronze, silver, gold, platinum)
- Badge requirements defined in JSON

### 4. Marketplace System

#### 4.1 Product Listings (`produto`)
- **Product Information** (versioned)
  - Title history
  - Description history
  - Unit price history
  - Created by tracking for each version

- **Product Attributes**
  - Quantity available
  - Unit of measurement (kg, unit, bunch, etc.)
  - Optional species linkage
  - Multiple product images with ordering
  - Primary image selection
  - Active/inactive status
  - Featured product marking

- **Seller Information**
  - Can be sold by individuals or groups
  - Origin tracking (producer may differ from seller)
  - Seller location/address

#### 4.2 Shopping & Orders (`compra`)
- **Order Management**
  - Buyer information (user or group)
  - Seller information (user or group)
  - Delivery address
  - Order status workflow (pending → confirmed → paid → preparing → shipped → delivered)
  - Payment method tracking
  - Total amount calculation

- **Order Workflow Tracking**
  - Who separated/picked the order
  - Who verified/checked the order
  - Who delivered the order
  - Timestamps for each stage

- **Order Items** (`compra_produto`)
  - Product snapshots at purchase time:
    - Price snapshot
    - Title snapshot
    - Description snapshot
    - Unit snapshot
    - Images snapshot
  - Quantity ordered
  - Non-delivery tracking:
    - Flag for undelivered items
    - Who reported non-delivery
    - When reported
    - Notes explaining why

#### 4.3 Payment System
- **PIX Integration** (`pagamento_pix`)
  - QR code generation
  - Transaction IDs (txid)
  - End-to-end IDs
  - Payment status tracking
  - Expiration handling
  - Webhook integration for real-time updates
  - Payment splits (marketplace commission)
  - Seller and platform amounts

#### 4.4 Reviews & Ratings
- **Product Reviews** (`avaliacao_produto`)
  - 1-5 star ratings
  - Comments on reviews (threaded discussions)
  - Created by tracking
  - Update tracking

- **Seller Reviews** (`avaliacao_vendedor`)
  - 1-5 star ratings for sellers
  - Linked to specific purchases
  - One review per buyer-seller-purchase combination

### 5. Image Management System

#### 5.1 Image Infrastructure (`imagem`)
- Upload tracking (who, when)
- File size and MIME type
- AI-powered auto-description
- AI confidence scores
- Approval workflow
- Soft deletion
- Disapproval reasons

#### 5.2 Image Associations
- User profile images
- Group images
- Product images (with ordering and primary selection)
- Creation and deletion tracking

### 6. Address Management System

#### 6.1 Address Data (`endereco`)
- CEP (Brazilian postal code)
- Full address components (street, complement, neighborhood, city)
- State and region
- IBGE codes
- Custom location names
- GPS coordinates
- Who created the address

#### 6.2 Address Associations
- User addresses
- Group addresses
- Product locations
- Order delivery addresses

### 7. Security & Monitoring System

#### 7.1 Device Tracking (`device_detail`)
- Device fingerprinting (hash)
- MAC addresses
- User agents
- Device types
- Screen resolution and color depth
- Pixel ratio

#### 7.2 Session Security
- Session tokens with expiration
- IP address tracking
- IP change monitoring
- Device type tracking
- Session revocation
- Last used timestamps
- Trusted device marking

#### 7.3 Suspicious Activity Detection
- Risk scoring (1-10)
- Activity reasons (brute force, credential stuffing, etc.)
- Automated actions taken
- Admin review workflow
- Activity patterns:
  - Failed login attempts
  - 2FA failures
  - Password reset attempts
  - Device blacklisting

#### 7.4 Automated Security Actions
- Session revocation
- Device blacklisting
- Account lockout
- IP blocking with expiration
- Rate limiting
- Execution tracking and results

#### 7.5 Activity Logging
- All user activities logged
- HTTP method and endpoint tracking
- Status codes
- Modified tables tracking
- Session details
- Device information
- Terms of use and privacy policy acceptance tracking

### 8. Legal Compliance

#### 8.1 Terms & Policies
- **Terms of Use** (`termos_de_uso`)
  - Full text storage
  - Signature tracking
  - Signature timestamps
  - Revocation capability
  - Per-user tracking

- **Privacy Policy** (`politica_de_privacidade`)
  - Full text storage
  - Signature tracking
  - Signature timestamps
  - Revocation capability
  - Per-user tracking

#### 8.2 Activity Linking
- Terms and policy acceptances logged in user activity
- Security audit trail

### 9. Access Control System

#### 9.1 Permission Model
- Functionality-based permissions
- Access levels: read, write, edit, delete, manage
- User-level permissions
- Group-level permissions (user permissions within groups)

#### 9.2 Supported Functionalities
- Admin panel access
- User management
- Group management
- Image management
- Address management
- Moderation tools
- Session management
- Security tools
- Species data management

### 10. Moderation & Content Management

#### 10.1 Ban System
- User banning with reason tracking
- Who banned and when
- Species data banning
- Tags banning
- Medicinal properties banning
- Agroecological properties banning
- Plant parts banning

#### 10.2 Soft Deletion
- Users can be soft deleted
- Images can be soft deleted
- Product images can be soft deleted
- Audit trail maintained

---

## Minimal Viable Product (MVP) - Botanical Data Focus

### MVP Concept: "Seed Library & Knowledge Exchange"

Instead of a commerce platform, the MVP focuses on **collaborative botanical knowledge building** with a "0 reais" listing system that serves as a **seed/plant exchange and education platform**.

### Core MVP Features

#### 1. Simplified User System
**Essential Only:**
- Email registration
- Basic profile (name, location)
- Single WhatsApp contact
- Profile photo
- Email validation
- Simple password authentication (no 2FA initially)

**Removed:**
- PIX payment information
- Commission tracking
- Complex device tracking
- Lockout mechanisms

#### 2. Species Knowledge Base (Full Feature)
**Keep Entire System:**
- Species information
- Crowdsourced properties with voting
- Geographic context
- Phenological calendars
- Growing period data
- References and citations
- Activity logging
- Badge system (gamification encourages participation)

**Why:** This is the heart of the platform - building collective agricultural knowledge.

#### 3. "Zero Cost" Listings System

**Purpose:** Share availability of seeds, seedlings, and plants for exchange or gifting.

**Simplified Product Structure:**
```
- Title (versioned - e.g., "Tomato Seedlings Available")
- Description (versioned - e.g., "30 organic tomato seedlings ready for transplant")
- Species linkage (connects to botanical data)
- Quantity available
- Unit (seedlings, seeds packets, cuttings, etc.)
- Location (city/neighborhood level only)
- Images
- Status: Available / Reserved / Given Away
- Posted by: Individual or community group
```

**Key Differences from Commerce:**
- Price is always 0 reais
- No payment system
- No shopping cart
- No order management
- Simple "I'm Interested" button that shows contact info
- Direct WhatsApp contact between parties

#### 4. Interest/Request System (Replaces Orders)

**Simple Flow:**
```
User sees listing → Clicks "I'm Interested" → 
Sees poster's WhatsApp → Direct contact → 
Poster marks as Reserved/Given Away
```

**Basic Tracking:**
- Who showed interest (for analytics only)
- When listing was marked given away
- Simple status updates

#### 5. Community Groups (Simplified)
**Purpose:** Support seed libraries, community gardens, cooperatives

**Features:**
- Group name and description
- Group location
- Group image
- Group contact (WhatsApp)
- Members can post on behalf of group
- Simple member list (no complex permissions)

#### 6. Essential Image Management
**Keep:**
- Upload and storage
- Basic approval (manual review)
- Association with species and listings

**Remove:**
- AI auto-description
- Complex confidence scoring

#### 7. Basic Reviews System
**Purpose:** Build trust in the community

**Simplified:**
- Star ratings for givers (1-5)
- Optional text comment
- Linked to specific exchanges
- No separate product reviews (only people reviews)

#### 8. Location/Address (Simplified)
**Public Info Only:**
- City and neighborhood
- No exact addresses
- GPS coordinates optional (for mapping community gardens)
- No CEP requirement initially

#### 9. Basic Moderation
**Essential Only:**
- Admin users can ban users
- Admin users can ban species/content
- Flag inappropriate content
- Simple activity log

**Remove:**
- Complex security monitoring
- Automated threat detection
- IP blocking
- Device fingerprinting

#### 10. Terms & Privacy
**Simplified:**
- Simple acceptance checkbox on signup
- Latest version stored
- Basic acceptance tracking

---

## MVP User Flows

### Flow 1: New User Discovers Platform
1. Lands on homepage showing featured plants/seeds available
2. Sees botanical information about local species
3. Signs up to access contact information
4. Completes basic profile
5. Can now see WhatsApp contacts for listings

### Flow 2: Contributing Botanical Knowledge
1. User views a species page
2. Notices missing information (e.g., "When does this flower in my region?")
3. Clicks "Add Information"
4. Enters data with geographic context
5. Other users vote on accuracy
6. User earns badge for contribution
7. Community builds comprehensive local knowledge

### Flow 3: Offering Seeds/Plants
1. User has extra tomato seedlings
2. Creates listing:
   - Links to tomato species
   - Adds photos
   - Describes variety and growing conditions
   - Sets quantity (e.g., "20 seedlings")
   - Marks as available
3. Other users browse/search
4. Interested users see poster's WhatsApp
5. Direct communication and arrangement
6. Poster marks seedlings as "Given Away"

### Flow 4: Community Garden Coordination
1. Community garden creates group profile
2. Posts available plots or shared resources
3. Members post seed exchanges
4. Group coordinates planting schedules based on phenological data
5. Members contribute observations to species database
6. Knowledge feeds back into community practices

---

## MVP Technology Stack Implications

### Database Schema Adjustments

**Tables to Keep (Core MVP):**
- usuario (simplified)
- usuario_social_profile
- usuario_whatsapp
- usuario_imagem
- grupo (simplified)
- grupo_nome
- grupo_imagem
- grupo_whatsapp
- especie (full)
- especie_* (all botanical data tables - full)
- propriedade_medicinal, propriedade_agroecologica (full)
- parte_da_planta, referencia (full)
- dado_botanico, dado_botanico_voto, dado_botanico_referencia (full)
- especie_activity_log (full)
- contributor_badge, usuario_badge (full)
- produto (simplified to "listing")
- produto_titulo, produto_descricao
- produto_imagem (simplified)
- imagem (simplified)
- endereco (simplified)
- avaliacao_vendedor (renamed to "user reviews")
- funcionalidade, acesso (simplified permissions)
- tabela, tabela_modificada, user_activity_log (basic logging)

**Tables to Remove/Defer:**
- produto_preco_unitario (no pricing)
- compra, compra_produto (no transactions)
- compra_produto_imagem_snapshot (no transactions)
- pagamento_pix (no payments)
- avaliacao_produto (reviews only for people, not listings)
- avaliacao_produto_comentario
- usuario_commission, grupo_commission (no commissions)
- sessao (simplified auth)
- device_detail, suspicious_activity_log, auto_action_log, ip_block (defer complex security)
- usuario_lockout, forbidden_device (defer complex security)
- two_factor_* tables (no 2FA initially)
- password_reset_* (basic reset only)
- termos_de_uso, politica_de_privacidade (simplified to checkbox)

### Key Metrics for MVP Success

1. **Botanical Data Richness**
   - Number of species documented
   - Data completeness per species
   - Number of regional observations
   - Vote participation rates

2. **Community Engagement**
   - Active contributors
   - Listings posted per week
   - Interest clicks per listing
   - Badge achievements
   - User retention rate

3. **Knowledge Quality**
   - Upvote/downvote ratios
   - Expert participation
   - Reference citations added
   - Data accuracy improvements

4. **Exchange Activity**
   - Listings created
   - Listings marked "given away"
   - Average time to exchange
   - Regional coverage

---

## Growth Path: MVP → Full Platform

### Phase 1: MVP (Months 1-3)
- Launch with 0 reais listings
- Focus on botanical knowledge base
- Build core community
- Establish trust and quality standards

### Phase 2: Validation (Months 3-6)
- Analyze exchange patterns
- Identify commercial potential
- Survey users about paid commerce
- Test monetization models

### Phase 3: Commerce Introduction (Months 6-12)
- Add pricing to listings (optional)
- Implement simple payment system
- Keep free listings alongside paid
- Add order management
- Introduce platform commission

### Phase 4: Full Platform (Year 2+)
- Advanced security features
- Payment splits and automation
- Complex group permissions
- Professional seller tools
- Advanced analytics
- API for third-party integrations

---

## Why This MVP Approach Works

### 1. Value Proposition Clear
**"Build our collective agricultural knowledge while sharing plants and seeds"**
- Immediate utility without payment friction
- Educational mission attracts early adopters
- Community-building before commerce

### 2. Network Effects
- More contributors → better data → more users
- More listings → more exchanges → more trust
- Geographic density → local community formation

### 3. Quality Foundation
- Botanical database becomes platform moat
- Trust and reputation system established early
- Community moderation culture developed
- Content moderation practices refined

### 4. Monetization Options Later
- Premium features for commercial growers
- Subscription for professional sellers
- Transaction fees when commerce added
- Sponsored species pages
- API access for agricultural apps

### 5. Social Impact
- Preserves heirloom varieties
- Supports biodiversity
- Builds local food security
- Educates about native plants
- Reduces agricultural input costs
- Strengthens community bonds

---

## Success Stories Vision

### Example 1: Urban Gardener
Maria discovers the platform looking for native pollinators. She contributes observation data about when plants flower in her São Paulo neighborhood. In exchange, she receives heirloom tomato seeds from João. She documents the growing cycle, earns badges, and becomes a local expert. When commerce launches, she's already a trusted community member.

### Example 2: Community Garden
A community garden in Porto Alegre uses the platform to coordinate their collective seed library. They document local growing conditions, share seasonal advice, and distribute surplus seedlings. The botanical knowledge they build becomes a resource for the entire neighborhood. The platform facilitates their organization better than WhatsApp groups.

### Example 3: Heirloom Preservation
An elderly farmer has maintained a crioula corn variety for 40 years. He documents its characteristics, growing requirements, and cultural significance in the database. He offers seeds to interested growers. The variety spreads to new regions, with each grower adding location-specific observations. The knowledge prevents the variety from being lost.

---

## Conclusion

The MVP strategy transforms "Feirinha da Esquina" from a marketplace into a **knowledge-sharing and community-building platform**. By removing payment friction and focusing on the unique botanical database, the platform can establish itself as an essential resource for Brazilian gardeners and small-scale farmers.

The crowdsourced botanical knowledge base is the platform's true innovation - no competitor has a comparable resource. Building this first, with community engagement through free exchanges, creates a defensible position before introducing commerce.

The "0 reais" approach attracts users motivated by community, sustainability, and learning - exactly the demographic most likely to become engaged platform contributors and, eventually, commercial participants when that feature is introduced.
