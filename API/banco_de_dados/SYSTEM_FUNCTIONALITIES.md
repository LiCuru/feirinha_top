# Feirinha de Sementes - System Functionalities

> HISTÓRICO (revisado 2026-09-11): este documento descreve o esquema e a proposta de MVP de inícios de 2026 — as tabelas botânicas crowdsourced (`especie_luz`, `especie_mes_evento`, badges, `referencia`…), `plantio`/`colheita`/`gasto`, `produto`, `usuario.expert_verified` e `cooperativa` não existem no DDL atual (hoje: `atividade` + `atividade_financeira` unificadas, `produto_venda`, `especie_dicas_cultivo` + `botanical_discussao` + `variedade`, `grupo_pessoa`); o estado atual está em `API/banco_de_dados/criacao_das_tabelas.sql` e em `docs/ARCHITECTURE.md`.

## Overview

Feirinha de Sementes is a comprehensive platform that combines a **collaborative botanical knowledge base** with a **local marketplace for agricultural products**. The system enables crowdsourced botanical data collection while facilitating the exchange of plants, seeds, and produce between local producers and consumers.

---

## Core Functionalities

### 1. User Management System

#### 1.1 User Registration & Authentication
- **User Accounts** (`usuario`)
  - Email-based registration with validation
  - URL-safe username slugs for profiles
  - CPF, gender, birth date tracking
  - Profile website links
  - Soft deletion with audit trail (`deleted`, `deleted_by`, `deleted_at`)
  - Account banning (`banned`, `banned_by`)

- **Reviewer credentials** (planned — see `API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md` Phase 4)
  - Reviewer status will be granted via the existing `funcionalidade / acesso` machinery
    (`revisor_botanico / gerenciar`), the same grant pattern used for `moderacao` and
    `seguranca`. Replaces the deprecated voting-design *Expert Verification* concept.
  - Confirmed contributions display the reviewer's name as a badge; non-confirmed
    contributions remain visible without one.

- **Authentication & Security**
  - Session management with device tracking (`sessao`, `sessao_detail`)
  - Session IP change log (`sessao_ip_log`)
  - Two-factor authentication (2FA) via mobile app and email
  - Backup codes and recovery tokens
  - Password reset with security tracking
  - Login attempt monitoring (`login_attempt`)
  - Account lockout mechanisms (`usuario_lockout`)
  - Trusted and forbidden device management (`usuario_trusted_device`, `usuario_forbidden_device`, `forbidden_device`)

#### 1.2 User Profiles
- **Contact Information**
  - Multiple WhatsApp numbers per user (`usuario_whatsapp`)
  - Multiple social media profiles (`usuario_social_profile`)
  - Address management (`usuario_endereco`)
  - Profile images (`usuario_imagem`)
  - Name history (`usuario_nome`)

- **User Roles**
  - Buyer/consumer role (default)
  - Seller/vendor role, tracked historically (`usuario_is_vendedor`)
  - Expert contributor status (`usuario.expert_verified`)

- **Financial Information**
  - PIX payment keys (multiple types)
  - Commission rates (`usuario_commission`)

### 2. Group/Organization Management

#### 2.1 Group Structure (`grupo`)
- Organization profiles (cooperatives, CSAs, producer groups)
- CNPJ (business registration) tracking
- Group username slugs for public profiles
- Group PIX payment information
- Seller status for groups

#### 2.2 Group Features
- Group names and descriptions (version history via `grupo_nome`, `grupo_descricao`)
- Group addresses (`grupo_endereco`)
- Group images (`grupo_imagem`)
- WhatsApp numbers for groups (`grupo_whatsapp`)
- Social media profiles for groups (`grupo_social_profile`)
- Commission rates for group transactions (`grupo_commission`)
- Fine-grained per-user permissions within groups (`grupo_usuario_funcionalidade_acesso`)
- Supplier relationships (`grupo_ou_usuario_fornece`)

### 3. Botanical Knowledge Base (Crowdsourced)

#### 3.1 Species Information (`especie`) — **removed 2026-11-05 (D85)**: the species catalog, varieties and popular names left the system
- **Basic Botanical Data**
  - Scientific name, genus, family, variety
  - Native/heirloom species marking (`especie_crioula`)
  - Banning with audit trail (`banned`, `banned_by`, `banned_at`)

- **Crowdsourced Properties** (all carry geographic context + Marco Legal taxonomy)
  - Natural habitats (`especie_habitat_natural`)
  - Pollination types and methods (`especie_polinizacao`)
  - Soil preferences (`especie_preferencia_solo`)
  - Light requirements (`especie_luz`)
  - Water needs (`especie_necessidade_agua`)
  - Economic uses (`especie_uso_economico`)
  - Propagation methods (`especie_propagacao`)
  - Medicinal properties (`especie_propriedade_medicinal`)
  - Agroecological properties (`especie_propriedade_agroecologica`)

#### 3.2 Marco Legal da Biodiversidade
Every crowdsourced contribution carries a knowledge-type tag per the strategy in
`API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md` and the platform's policy in
`API/docs/politica_conhecimento_tradicional.md`:

- `tipo_conhecimento` — `experiencia_pessoal` (default) | `fonte_publicada` | `conhecimento_tradicional`
- `fonte_citacao` — required at app layer for `fonte_publicada` contributions
- `declaracao_marco_legal` + `attestation_at` — contributor attests at submission
- `comunidade_id` / `consentimento_doc_id` — FKs added in Phase 7 when the CTA pipeline is enabled

Validation is **not** by voting. Consensus surfaces through geographic clustering of
independent observations, citation of public sources for `fonte_publicada` entries, and
(when Phase 4 ships) confirmation by credentialed reviewers via the
`revisor_botanico / gerenciar` grant. Geographic context per observation includes city,
state, country, GPS coordinates (where the contributor opts in), and the optional
climate/soil descriptors that live on `observacao_localizacao`.

#### 3.3 Phenological Calendar
- **Event Tracking** (`especie_mes_evento`)
  - Planting, flowering, and fruiting months in a single unified table
  - Enforced unique combination of species + event type + month
  - Full geographic context per observation

- **Growing Periods** (`especie_dias_plantio_colheita`)
  - Days from planting to harvest (min/max ranges)
  - Specific to plant parts (`parte_da_planta`)
  - Geographic variations

#### 3.4 References & Citations
- Academic and external references (`referencia`)
- Citations linked to any botanical data record (`dado_botanico_referencia`)
- Citation tracking per data type (`dado_botanico`)

#### 3.6 Activity Logging & Gamification
- Complete audit trail of botanical data changes (`especie_activity_log`)
  - Activity type (create, update, delete, merge)
  - Modified columns list
  - Before/after data in JSONB
- Badge system for contributors (`contributor_badge`, `usuario_badge`)
  - Bronze, silver, gold, platinum levels
  - Requirements defined in JSON
  - First contribution, expert reviewer, milestone badges

### 4. Planting, Harvest & Expense Management

#### 4.1 Planting Records (`plantio`)
- Records of planting events linked to a species
- Planting date
- Created by and timestamp

#### 4.2 Plant/Seed Instances (`planta_ou_semente`) — **removed 2026-11-05 (D84)**; the only production root is now `produto_artesanal`
- Represents individual physical plants or seed batches
- Linked to a species
- Public/private visibility flag (`public`)
- **Versioned metadata:**
  - Names (`planta_nome`)
  - Descriptions (`planta_descricao`)
  - Images (`planta_imagem`) with primary image flag and soft delete

#### 4.3 Harvest Records (`colheita`)
- Optionally linked to a species and/or a planting event
- Quantity harvested with unit of measurement
- Who logged the harvest (`created_by`) and who physically harvested (`colhido_por`)
- Harvest date

#### 4.4 Expense Tracking (`gasto`)
- Expense records with name, amount (`valor`), description, and optional `data_gasto`
- Each expense is attributed directly to a planting, harvest, and/or plant/seed
  instance via nullable FKs (`plantio_id`, `colheita_id`, `planta_ou_semente_id`);
  a CHECK requires at least one. (Replaces the former `gasto_aplicado` junction.)
- Full audit trail (`created_by`, `created_at`) with soft-delete (`deleted`, `deleted_by`, `deleted_at`)

### 5. Marketplace System

#### 5.1 Product Listings (`produto`)
- **Versioned Content**
  - Title history (`produto_titulo`)
  - Description history (`produto_descricao`)
  - Unit price history (`produto_preco_unitario`)
  - Each version tracks who created it and when

- **Product Attributes**
  - Quantity available, unit of measurement (`unidade`)
  - Optional species linkage
  - Active/inactive and featured flags
  - Origin tracking (`grupo_origem_id`, `usuario_origem_id`)

- **Content Moderation**
  - Denunciation workflow (`denunciado`, `denunciado_by`, `denunciado_at`)
  - Admin approval workflow (`allowed`, `allowed_by`, `allowed_at`)

- **Product Images** (`produto_imagem`)
  - Multiple images with ordering and primary selection
  - Soft deletion with audit trail

#### 5.2 Shopping & Orders (`compra`)
- **Order Management**
  - Buyer: user or group (`usuario_comprador_id`, `grupo_comprador_id`)
  - Seller: user or group (`usuario_vendedor_id`, `grupo_vendedor_id`)
  - Delivery address, payment method, total amount
  - Status workflow: pending → confirmed → paid → preparing → shipped → delivered → cancelled

- **Order Workflow Tracking**
  - Who separated/picked (`separado_por`, `separado_at`)
  - Who verified/checked (`conferido_por`, `conferido_at`)
  - Who delivered (`entregue_por`)

- **Order Items** (`compra_produto`)
  - Product snapshots at purchase time (price, title, description, unit)
  - Image snapshots (`compra_produto_imagem_snapshot`)
  - Non-delivery tracking: flag, reporter, timestamp, and notes

#### 5.3 Payment System
- **PIX Integration** (`pagamento_pix`)
  - QR code generation (text and image URL)
  - Transaction IDs (txid, end-to-end ID)
  - Payment status lifecycle
  - Expiration handling
  - Webhook integration with full payload logging
  - Payment splits (seller amount + platform commission)

#### 5.4 Reviews & Ratings
- **Product Reviews** (`avaliacao_produto`, `avaliacao_produto_comentario`)
  - 1–5 star ratings (one per user per product)
  - Threaded comments on reviews

- **Seller Reviews** (`avaliacao_vendedor`, `avaliacao_vendedor_comentario`)
  - 1–5 star ratings for individual sellers or groups
  - One review per buyer–seller combination
  - Threaded comments on reviews

### 6. Image Management System

#### 6.1 Image Infrastructure (`imagem`)
- Upload tracking (who, when)
- File size and MIME type
- AI-powered auto-description with confidence scores
- Approval workflow and soft deletion
- Disapproval reason tracking

#### 6.2 Image Associations
- User profile images (`usuario_imagem`)
- Group images (`grupo_imagem`)
- Product images (`produto_imagem`)
- Plant/seed images (`planta_imagem`)

### 7. Address Management System

#### 7.1 Address Data (`endereco`)
- CEP (Brazilian postal code)
- Full address components (street, complement, neighborhood, city, state, region)
- IBGE codes
- GPS coordinates
- Custom location names
- Created by and timestamp

#### 7.2 Address Associations
- User addresses (`usuario_endereco`)
- Group addresses (`grupo_endereco`)
- Order delivery addresses (`compra.endereco_id`)

### 8. Security & Monitoring System

#### 8.1 Device Tracking (`device_detail`)
- Device fingerprinting (hash)
- MAC addresses, user agents, device types
- Screen resolution, color depth, pixel ratio

#### 8.2 Session Security
- Session tokens with expiration and revocation (`sessao`)
- IP address tracking with per-change log (`sessao_ip_log`)
- Trusted device marking
- Session detail records linking session, device, and login/2FA attempts (`sessao_detail`)

#### 8.3 Suspicious Activity Detection (`suspicious_activity_log`)
- Risk scoring
- Activity reasons (brute force, credential stuffing, etc.)
- Automated action taken
- Admin review workflow
- Correlates: login attempts, 2FA attempts, password resets, forbidden device activity

#### 8.4 Automated Security Actions (`auto_action_log`)
- Session revocation, device blacklisting, account lockout, IP blocking
- Full JSONB result storage
- Execution time and error message tracking
- Linked back to the suspicious activity that triggered the action

#### 8.5 IP Blocking (`ip_block`)
- IPv4/IPv6 support
- Time-based expiry
- Manual unblock with reason
- Indexed for fast active-block lookups

#### 8.6 Activity Logging (`user_activity_log`)
- All user HTTP activity logged (method, endpoint, status code)
- Session and device information
- Modified table tracking (`tabela_modificada`)
- Legal acceptance event linking (`usuario_termos_de_uso_id`, `usuario_politica_de_privacidade_id`)

### 9. Legal Compliance

#### 9.1 Terms & Policies — Versioned Documents
- **Terms of Use** (`termos_de_uso`)
  - Full text stored per version
  - Created by and timestamp (supports multiple published versions)

- **Privacy Policy** (`politica_de_privacidade`)
  - Same structure as terms of use

#### 9.2 User Acceptance Records
- **`usuario_termos_de_uso`**
  - Links a user to a specific version of the terms
  - Signed flag + timestamp
  - Revocation support

- **`usuario_politica_de_privacidade`**
  - Same structure for privacy policy

#### 9.3 Activity Linking
- Acceptance events are logged in `user_activity_log` via `usuario_termos_de_uso_id` and `usuario_politica_de_privacidade_id`
- Full security audit trail

### 10. Access Control System

#### 10.1 Permission Model
- Functionality-based permissions (`funcionalidade`)
- Access levels: read, write, edit, delete, manage (`acesso`)
- User-level permissions (`usuario_funcionalidade_acesso`)
- Per-user permissions within groups (`grupo_usuario_funcionalidade_acesso`)

#### 10.2 Supported Functionalities
- Admin panel, user management, group management
- Image management, address management
- Moderation tools, session management, security tools
- Species data management

### 11. Moderation & Content Management

#### 11.1 Ban System
- User banning (`usuario.banned_by`)
- Species banning (`especie.banned_by`)
- Medicinal/agroecological properties banning
- Plant parts banning (`parte_da_planta.banned`)
- Tags banning

#### 11.2 Product Moderation
- User denunciation of listings (`produto.denunciado_by`, `denunciado_at`)
- Admin approval/rejection of listings (`produto.allowed_by`, `allowed_at`)

#### 11.3 Soft Deletion
- Users, images, product images, and plant images support soft delete with full audit trail

---

## Minimal Viable Product (MVP)

### MVP Concept: "Seed & Plant Library"

A community platform for **sharing and discovering plants and seeds**, anchored by a lightweight botanical knowledge base that makes each listing meaningfully more useful than a generic classifieds post.

### Core MVP Features

#### 1. User System (Simplified)
**Keep:**
- Email registration + validation
- Basic profile (name, location city)
- Single WhatsApp contact
- Profile photo
- Simple password authentication

**Defer:**
- 2FA, device tracking, lockout mechanisms
- PIX keys and commission tracking
- Expert verification (add in Phase 2)

#### 2. Plant/Seed Listings (`planta_ou_semente`) — **historical**: the table was removed on 2026-11-05 (D84)
This is the central MVP entity — not `produto`.

**Each listing includes:**
- Name (`planta_nome`)
- Description (`planta_descricao`)
- Photos (`planta_imagem`)
- Species linkage (optional but encouraged)
- Public/private flag
- Created by

**Key Differences from a Marketplace:**
- No price, no cart, no checkout
- Interested users see the poster's WhatsApp directly
- Poster manually marks it as given away / no longer available

#### 3. Botanical Knowledge Base (Selective Subset)
See **MVP Botanical Data Question** section below for the full strategic rationale.

**MVP botanical tables to include:**
- `especie` (scientific name, family, heirloom flag)
- `especie_propagacao` (how to grow it)
- `especie_luz` (light requirements)
- `especie_necessidade_agua` (water requirements)
- `especie_mes_evento` (when to plant/harvest in your region)
- `especie_dias_plantio_colheita` (days to harvest)

**Defer to Phase 2:**
- `especie_propriedade_medicinal`
- `especie_propriedade_agroecologica`
- `especie_habitat_natural`
- `especie_polinizacao`
- `especie_preferencia_solo`
- `especie_uso_economico`
- Full voting and expert data flags

#### 4. Community Groups (Simplified)
- Group name, description, location, contact (WhatsApp)
- Members can post listings on behalf of the group
- No complex permissions

#### 5. Basic Image Management
- Upload and association with listings and species
- Manual approval by admins
- No AI auto-description in MVP

#### 6. Seller/Giver Reviews
- Star rating (1–5) for the person who gave the plant
- Optional text comment
- No product reviews (not meaningful without a transaction)

#### 7. Basic Moderation
- Admin banning of users and species
- Listing denunciation by users
- Admin approval of listings
- Simple activity log

#### 8. Legal Compliance (Full, from Day 1)
- Versioned terms of use and privacy policy with user acceptance records
- Required by LGPD regardless of MVP scope

#### 9. Security Logging (Full, from Day 1)
- Session management
- Login attempt tracking
- User activity log
- Required by Marco Civil da Internet regardless of MVP scope

---

## MVP Botanical Data Question

### Should the MVP include only name/description/photo, or also botanical records?

**Answer: Include a focused botanical subset from day one. Here is why.**

#### The problem with name/description/photo only

A listing with just a name, text, and photos is indistinguishable from a post on Facebook Marketplace, Enjoei, or a WhatsApp group. There is no reason for a user to come to Feirinha de Sementes specifically, no reason to come back, and no defensible competitive position. The platform would be competing with free, entrenched, zero-friction alternatives on their home turf — and losing.

#### What botanical data actually does for the exchange

The decisive question a person asks when they see a plant/seed listing is: **"Can I grow this where I live?"**

That question is answered by five data points that are directly tied to the exchange decision:

| Data | Schema table | Why it matters for exchange |
|---|---|---|
| How to propagate | `especie_propagacao` | Tells the receiver what they are actually taking on |
| Light needs | `especie_luz` | Immediately filters out unsuitable homes |
| Water needs | `especie_necessidade_agua` | Same — low maintenance vs. high maintenance |
| When to plant in your region | `especie_mes_evento` | Is it even the right season right now? |
| Days to harvest | `especie_dias_plantio_colheita` | Sets realistic expectations |

A listing that says "Tomate Cereja Crioulo — full sun, low water, plant in September here in SP, ready in 75 days, propagated by seed" generates confident interest. A listing that is just a photo and the word "tomato" generates a WhatsApp message asking everything a potential taker needs to know before deciding — and the exchange stalls or never happens.

#### The data flywheel argument

Every person who takes a plant/seed and successfully grows it becomes a motivated contributor of regional observations. They know exactly when it worked, in what soil, in what climate. That data — georeferenced, community-validated, anchored to a real exchange event — is the product that no competitor can copy.

Launching without that loop means launching a platform that collects no uniquely valuable data. The botanical knowledge base does not just support the exchange; it is the mechanism that makes every completed exchange generate compounding value for the platform.

#### Why the full botanical database would be wrong for the MVP

The 11 specialized `especie_*` tables, the expert voting system, geographic coordinates, medicinal and agroecological properties, and the full citation and badge infrastructure are genuinely research-grade features. They require expert contributors to be useful and have a very high data cold-start cost. Including them in the MVP means showing empty tables to early users, which undermines confidence.

The correct approach is a tiered introduction:
- **Phase 1 (MVP):** Five "grower decision" properties per species, community text fields, no voting weights yet.
- **Phase 2:** Full voting system, expert verification, geographic context, phenological calendar richness.
- **Phase 3:** Medicinal/agroecological properties, citations, research-grade data tools.

#### Conclusion

A platform with name + photo + the five growing properties is a meaningfully differentiated product from day one. It answers the one question that decides whether an exchange happens. It seeds the data flywheel with observations that have real provenance. And it creates a clear upgrade path to deeper botanical knowledge as the community matures.

An MVP with only name/description/photo is a classifieds board. An MVP with selective botanical data is a seed library.

---

## MVP User Flows

### Flow 1: Browsing Listings
1. User lands on homepage with available plants/seeds nearby
2. Each listing card shows: photo, name, species, key growing info (light, water, propagation)
3. User clicks listing to see full description, all photos, and growing calendar for their region
4. User clicks "Tenho Interesse" to see poster's WhatsApp
5. Direct contact is made; poster marks listing as given away

### Flow 2: Creating a Listing
1. User has extra tomato seedlings
2. Creates listing: links to species (or creates a new species entry)
3. Adds photos, name, description
4. System pre-populates growing info from botanical database if species is known
5. User verifies/adjusts for their specific context
6. Listing goes live after moderation check

### Flow 3: Contributing Botanical Knowledge
1. User notices that the tomato species page lacks a water requirement entry for their city
2. Clicks "Add Observation"
3. Enters "low water" with their city and climate pre-filled from their profile
4. Community votes confirm over time
5. All future listings of that species in that region show the validated data

### Flow 4: Community Garden
1. Group creates a profile for their community garden
2. Posts available seedlings, excess seeds from their seasonal harvest
3. Documents planting calendar for their microclimate
4. Members see which species are available locally and when to plant
5. Botanical observations accumulate as a neighborhood-level growing record

---

## Growth Path: MVP → Full Platform

### Phase 1: MVP (Months 1–3)
- Plant/seed listings with five botanical properties
- Basic community, groups, moderation
- Full legal compliance and security logging

### Phase 2: Knowledge Depth (Months 3–6)
- Expert user verification
- Full voting and geographic context on all botanical data
- Phenological calendar with regional density
- Badge system and gamification

### Phase 3: Commerce Introduction (Months 6–12)
- Optional pricing on listings
- PIX payment integration
- Order management and non-delivery tracking
- Platform commission and payment splits
- Product reviews in addition to seller reviews

### Phase 4: Full Platform (Year 2+)
- Advanced security (2FA, device fingerprinting, automated threat detection)
- Research-grade botanical data (medicinal, agroecological, citations)
- Professional seller tools and analytics
- API for third-party agricultural integrations
- Harvest and expense tracking for producers (`plantio`, `colheita`, `gasto`)
