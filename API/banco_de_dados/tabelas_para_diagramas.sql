// Database Schema for dbdiagram.io
// Generated from criacao_das_tabelas.sql
// Full UUID Schema - Auto-generated

Table usuario [headercolor: #4B82B0] {
  id uuid [pk]
  username_slug varchar(100) [unique, note: 'URL-safe: lowercase a-z, 0-9, hyphens only. Min 2 chars']
  cpf varchar(14)
  genero varchar(20)
  data_de_nascimento date
  email varchar(100) [not null, unique]
  email_validado boolean [default: false]
  website varchar(255)
  pix_key varchar(255)
  pix_key_type varchar(20)
  banned boolean [not null, default: false]
  banned_by uuid
  deleted_at timestamp(3)
  two_factor_secret varchar(64)
  two_factor_backup_codes text
  two_factor_used_backup_codes text
  two_factor_recovery_token varchar(64)
  two_factor_recovery_expires timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_social_profile [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  social_profile varchar(255) [not null]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table usuario_whatsapp [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  whatsapp_number varchar(30) [not null]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table usuario_is_vendedor [headercolor: #4B82B0] {
  usuario_id uuid [not null]
  is_vendedor boolean [not null]
  created_by uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table sessao [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  token varchar(255) [not null, unique]
  expires_at timestamp(3) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  last_used_at timestamp(3)
  ip_address varchar(45)
  ip_change_count int [default: 0]
  trusted_device boolean [default: false]
  device_detail_id uuid [ref: > device_detail.id]
  device_type varchar(20)
  revoked boolean [default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  revoked_reason varchar(100)
}

Table funcionalidade [headercolor: #6A1B9A] {
  id uuid [pk]
  funcionalidade varchar(100) [not null, unique]
}

Table acesso [headercolor: #7B1FA2] {
  id uuid [pk]
  acesso varchar(50) [not null, unique]
}

Table usuario_commission [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  commission_percent decimal(5,2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by uuid [not null]
}

Table imagem [headercolor: #000000] {
  id uuid [pk]
  imagem_url varchar(255) [not null]
  uploaded_by uuid [not null]
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  file_size int
  mime_type varchar(100)
  auto_description text
  ai_confidence decimal(3,2)
  approved boolean [not null, default: false]
  deleted boolean [not null, default: false]
  reason_disapproved varchar(100)
}

Table endereco [headercolor: #011B4E] {
  id uuid [pk]
  cep varchar(10) [not null]
  logradouro varchar(255)
  complemento varchar(255)
  bairro varchar(255)
  localidade varchar(255)
  uf varchar(2)
  estado varchar(255)
  regiao varchar(255)
  ibge_code varchar(10)
  nome varchar(255)
  latitude decimal(10,8)
  longitude decimal(11,8)
  created_by uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table especie [headercolor: #808080] {
  id uuid [pk]
  nome_cientifico varchar(255)
  genero varchar(100)
  familia varchar(100)
  variedade varchar(255)
  especie_crioula boolean [default: false]
}

Table parte_da_planta [headercolor: #808080] {
  id uuid [pk]
  parte_da_planta varchar(100) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
}

Table referencia [headercolor: #808080] {
  id uuid [pk]
  nome varchar(255)
  ano int
  link varchar(500)
  editora varchar(255)
  autor varchar(255)
  capitulo varchar(255)
}

Table propriedade_medicinal [headercolor: #808080] {
  id uuid [pk]
  propriedade varchar(255) [not null]
  descricao text
  referencia_id uuid [ref: > referencia.id]
}

Table especie_propriedade_medicinal [headercolor: #808080] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  propriedade_medicinal_id uuid [not null, ref: > propriedade_medicinal.id]
  referencia_id uuid [ref: > referencia.id]
  
  // Crowdsourcing metadata
  created_by uuid [not null, ref: > usuario.id, note: 'User who created this entry']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  // Geographic context
  city varchar(100) [note: 'City where observation was made']
  state varchar(100) [note: 'State/province']
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8) [note: 'Precise coordinates']
  longitude decimal(11,8)
  
  // Community voting
  upvotes int [default: 0, note: 'Community upvotes']
  downvotes int [default: 0, note: 'Community downvotes']
  expert_upvotes int [default: 0, note: 'Expert upvotes (higher weight)']
  expert_downvotes int [default: 0, note: 'Expert downvotes']
}

Table propriedade_agroecologica [headercolor: #808080] {
  id uuid [pk]
  nome varchar(255) [not null]
  descricao text
  referencia_id uuid [ref: > referencia.id]
}

Table especie_propriedade_agroecologica [headercolor: #808080] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  propriedade_agroecologica_id uuid [not null, ref: > propriedade_agroecologica.id]
  referencia_id uuid [ref: > referencia.id]
  
  // Crowdsourcing metadata
  created_by uuid [not null, ref: > usuario.id, note: 'User who created this entry']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  // Geographic context
  city varchar(100) [note: 'City where observation was made']
  state varchar(100) [note: 'State/province']
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8) [note: 'Precise coordinates']
  longitude decimal(11,8)
  
  // Community voting
  upvotes int [default: 0, note: 'Community upvotes']
  downvotes int [default: 0, note: 'Community downvotes']
  expert_upvotes int [default: 0, note: 'Expert upvotes (higher weight)']
  expert_downvotes int [default: 0, note: 'Expert downvotes']
}

Table especie_mes_plantio [headercolor: #808080] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  mes int [not null, note: 'Month number 1-12 (1=January, 12=December)']
  referencia_id uuid [ref: > referencia.id]
  
  // Crowdsourcing metadata
  created_by uuid [not null, ref: > usuario.id, note: 'User who created this entry']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  // Geographic context
  city varchar(100) [note: 'City where observation was made']
  state varchar(100) [note: 'State/province']
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8) [note: 'Precise coordinates']
  longitude decimal(11,8)
  
  // Community voting
  upvotes int [default: 0, note: 'Community upvotes']
  downvotes int [default: 0, note: 'Community downvotes']
  expert_upvotes int [default: 0, note: 'Expert upvotes (higher weight)']
  expert_downvotes int [default: 0, note: 'Expert downvotes']
}

Table especie_mes_floracao [headercolor: #808080] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  mes int [not null, note: 'Month number 1-12 (1=January, 12=December)']
  referencia_id uuid [ref: > referencia.id]
  
  // Crowdsourcing metadata
  created_by uuid [not null, ref: > usuario.id, note: 'User who created this entry']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  // Geographic context
  city varchar(100) [note: 'City where observation was made']
  state varchar(100) [note: 'State/province']
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8) [note: 'Precise coordinates']
  longitude decimal(11,8)
  
  // Community voting
  upvotes int [default: 0, note: 'Community upvotes']
  downvotes int [default: 0, note: 'Community downvotes']
  expert_upvotes int [default: 0, note: 'Expert upvotes (higher weight)']
  expert_downvotes int [default: 0, note: 'Expert downvotes']
}

Table especie_mes_frutificacao [headercolor: #808080] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  mes int [not null, note: 'Month number 1-12 (1=January, 12=December)']
  referencia_id uuid [ref: > referencia.id]
  
  // Crowdsourcing metadata
  created_by uuid [not null, ref: > usuario.id, note: 'User who created this entry']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  // Geographic context
  city varchar(100) [note: 'City where observation was made']
  state varchar(100) [note: 'State/province']
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8) [note: 'Precise coordinates']
  longitude decimal(11,8)
  
  // Community voting
  upvotes int [default: 0, note: 'Community upvotes']
  downvotes int [default: 0, note: 'Community downvotes']
  expert_upvotes int [default: 0, note: 'Expert upvotes (higher weight)']
  expert_downvotes int [default: 0, note: 'Expert downvotes']
}

Table especie_dias_plantio_colheita [headercolor: #808080] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  dias_min int [note: 'Minimum days from planting to harvest']
  dias_max int [note: 'Maximum days from planting to harvest']
  referencia_id uuid [ref: > referencia.id]
  parte_da_planta_id uuid [ref: > parte_da_planta.id]
  
  // Crowdsourcing metadata
  created_by uuid [not null, ref: > usuario.id, note: 'User who created this entry']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  // Geographic context
  city varchar(100) [note: 'City where observation was made']
  state varchar(100) [note: 'State/province']
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8) [note: 'Precise coordinates']
  longitude decimal(11,8)
  
  // Community voting
  upvotes int [default: 0, note: 'Community upvotes']
  downvotes int [default: 0, note: 'Community downvotes']
  expert_upvotes int [default: 0, note: 'Expert upvotes (higher weight)']
  expert_downvotes int [default: 0, note: 'Expert downvotes']
}

// =============================================================================
// DATA QUALITY & CROWDSOURCING SYSTEM
// =============================================================================

Table especie_data_source [headercolor: #4A90E2] {
  id uuid [pk]
  especie_id uuid [ref: > especie.id, note: 'Species ID - nullable to allow submissions when scientific name unknown. NULL = needs identification']
  data_type varchar(50) [not null, note: 'planting_month, flowering_month, fruiting_month, days_to_harvest, medicinal_property, agroecological_property']
  
  // For unknown species identification
  plant_name_provided varchar(255) [note: 'Common/local plant name when especie_id is NULL. Required when especie_id is NULL']
  
  // Contributor information
  submitted_by uuid [not null, ref: > usuario.id, note: 'User who submitted this data']
  referencia_id uuid [ref: > referencia.id, note: 'Optional reference/citation']
  
  // Precise geographic location (for IP-based proximity matching)
  city varchar(100) [note: 'City where observation was made - enables IP-based proximity matching']
  state varchar(100) [note: 'State/province for regional aggregation']
  country varchar(100) [default: 'Brasil', note: 'Country for international data']
  latitude decimal(10,8) [note: 'Precise latitude for distance calculations']
  longitude decimal(11,8) [note: 'Precise longitude for distance calculations']
  
  // Optional botanical climate classification
  climate_zone varchar(50) [note: 'Köppen climate classification (tropical, subtropical, etc.)']
  
  // Temporal context
  observation_year int [note: 'Year of observation/data collection']
  observation_month int [note: 'Month of observation (1-12)']
  
  // The actual data (JSONB for flexibility)
  data_value jsonb [not null, note: 'Flexible field for months array, date ranges, numeric values, etc.']
  
  // Quality metrics
  confidence_level int [default: 1, note: '1-5 scale, higher is more confident']
  verification_status varchar(20) [default: 'pending', note: 'pending, community_validated, expert_verified, rejected']
  verified_by uuid [ref: > usuario.id, note: 'Expert who verified this data']
  verified_at timestamp
  
  // Community feedback counters
  confirmations_count int [default: 0]
  flags_count int [default: 0]
  
  notes text [note: 'Additional context or observations']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (especie_id, data_type, verification_status) [name: 'idx_especie_data_source_especie_type', note: 'Only for identified species']
    especie_id [name: 'idx_especie_data_source_especie_id', note: 'Partial index WHERE NOT NULL']
    data_type [name: 'idx_especie_data_source_data_type']
    verification_status [name: 'idx_especie_data_source_verification_status']
    submitted_by [name: 'idx_especie_data_source_submitted_by']
    (plant_name_provided, created_at) [name: 'idx_especie_data_source_unidentified', note: 'For finding plants needing ID WHERE especie_id IS NULL']
    (city, state) [name: 'idx_especie_data_source_city', note: 'Geographic proximity matching']
    (state, country) [name: 'idx_especie_data_source_state']
    (city, state, country) [name: 'idx_especie_data_source_location']
    (latitude, longitude) [name: 'idx_especie_data_source_coordinates', note: 'For distance calculations']
  }
  
  Note: 'Requires either especie_id OR plant_name_provided (CHECK constraint)'
}

Table usuario_contributor_stats [headercolor: #4A90E2] {
  usuario_id uuid [pk, ref: - usuario.id, note: 'One-to-one with usuario']
  
  // Contribution counts
  total_submissions int [default: 0]
  verified_submissions int [default: 0]
  flagged_submissions int [default: 0]
  expert_reviews_performed int [default: 0]
  
  // Quality score and reputation
  reputation_score int [default: 0, note: '0-50: New, 51-200: Trusted, 201-500: Established, 501+: Expert']
  
  // Specializations and expertise
  expertise_areas text[] [note: 'Array of specializations: climate zones, plant families, regions']
  is_verified_expert bool [default: false]
  expert_verified_by uuid [ref: > usuario.id]
  expert_verified_at timestamp
  expert_credentials text
  
  // Activity tracking
  first_contribution_at timestamp
  last_contribution_at timestamp
  
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    reputation_score [name: 'idx_usuario_contributor_stats_reputation', note: 'DESC order']
    is_verified_expert [name: 'idx_usuario_contributor_stats_expert']
  }
}

Table especie_data_confirmation [headercolor: #4A90E2] {
  id uuid [pk]
  especie_data_source_id uuid [not null, ref: > especie_data_source.id]
  confirmed_by uuid [not null, ref: > usuario.id]
  confirmation_type varchar(30) [not null, note: 'personal_experience, literature_match, expert_review, field_observation']
  notes text
  
  // Geographic context of confirmer
  city varchar(100) [note: 'City where confirmer is located']
  state varchar(100) [note: 'Shows geographic diversity of validation']
  country varchar(100) [default: 'Brasil']
  
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (especie_data_source_id, confirmed_by) [unique, name: 'uq_especie_data_confirmation']
    especie_data_source_id [name: 'idx_especie_data_confirmation_source']
    confirmed_by [name: 'idx_especie_data_confirmation_user']
  }
}

Table especie_data_flag [headercolor: #4A90E2] {
  id uuid [pk]
  especie_data_source_id uuid [not null, ref: > especie_data_source.id]
  flagged_by uuid [not null, ref: > usuario.id]
  flag_reason varchar(50) [not null, note: 'inaccurate, wrong_climate, needs_reference, duplicate, outdated, incomplete, spam, wrong_region']
  description text
  
  // Geographic context of flagger (important for regional disputes)
  city varchar(100) [note: 'City where flagger is located']
  state varchar(100) [note: 'Helps understand regional data disputes']
  country varchar(100) [default: 'Brasil']
  
  resolved bool [default: false]
  resolved_by uuid [ref: > usuario.id]
  resolution_notes text
  resolved_at timestamp
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    especie_data_source_id [name: 'idx_especie_data_flag_source']
    resolved [name: 'idx_especie_data_flag_resolved']
  }
}

Table especie_data_edit_history [headercolor: #4A90E2] {
  id uuid [pk]
  especie_data_source_id uuid [not null, ref: > especie_data_source.id]
  edited_by uuid [not null, ref: > usuario.id]
  field_changed varchar(50) [not null, note: 'Name of field that was edited']
  old_value jsonb [note: 'Previous value']
  new_value jsonb [note: 'New value']
  edit_reason text
  
  // Geographic context of editor
  city varchar(100) [note: 'City where editor is located']
  state varchar(100) [note: 'Provides context for regional data updates']
  country varchar(100) [default: 'Brasil']
  
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (especie_data_source_id, created_at) [name: 'idx_especie_data_edit_history_source', note: 'DESC order on created_at']
  }
}

Table especie_data_discussion [headercolor: #4A90E2] {
  id uuid [pk]
  especie_data_source_id uuid [not null, ref: > especie_data_source.id]
  usuario_id uuid [not null, ref: > usuario.id]
  comment_text text [not null]
  parent_comment_id uuid [ref: > especie_data_discussion.id, note: 'For nested comments/replies']
  helpful_votes int [default: 0]
  
  // Geographic context of commenter
  city varchar(100) [note: 'City where commenter is located']
  state varchar(100) [note: 'Shows diversity of regional perspectives']
  country varchar(100) [default: 'Brasil']
  
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (especie_data_source_id, created_at) [name: 'idx_especie_data_discussion_source', note: 'DESC order on created_at']
    parent_comment_id [name: 'idx_especie_data_discussion_parent']
  }
}

Table contributor_badge [headercolor: #4A90E2] {
  id uuid [pk]
  badge_name varchar(100) [not null, unique, note: 'First Contribution, 10 Confirmations, Expert Reviewer, etc.']
  badge_description text [not null]
  badge_icon varchar(100) [note: 'Icon identifier or emoji']
  badge_level varchar(20) [not null, note: 'bronze, silver, gold, platinum']
  requirements jsonb [not null, note: 'JSON defining what is needed to earn this badge']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_badge [headercolor: #4A90E2] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  badge_id uuid [not null, ref: > contributor_badge.id]
  earned_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (usuario_id, badge_id) [unique, name: 'uq_usuario_badge']
    usuario_id [name: 'idx_usuario_badge_usuario']
  }
}

Table device_detail [headercolor: #126E7A] {
  id uuid [pk]
  fingerprint_hash varchar(128)
  MAC_address varchar(17)
  user_agent text
  device_type varchar(50)
  screen_resolution varchar(20)
  screen_color_depth int
  pixel_ratio decimal(3,2)
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
}

Table forbidden_device [headercolor: #126E7A] {
  id uuid [pk]
  device_detail_id uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  forbidden_by uuid
  unforbidden boolean [not null, default: false]
  unforbidden_at timestamp(3)
  unforbidden_by uuid
}

Table sessao_detail [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid
  sessao_id uuid
  device_detail_id uuid
  logout_time timestamp(3)
  two_factor_attempt_id uuid
  login_attempt_id uuid
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  revoked boolean [default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  revoked_reason varchar(100)
  suspicious_device_id uuid [ref: > device_detail.id]
}

Table sessao_ip_log [headercolor: #126E7A] {
  id uuid [pk]
  sessao_id uuid [not null, ref: > sessao.id]
  ip_address varchar(45) [not null]
  recorded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table suspicious_activity_log [headercolor: #16a085, note: 'Security threat detection log'] {
  id uuid [pk]
  device_detail_id uuid [ref: > device_detail.id, note: 'Made optional to log IP spoofing from unknown devices']
  sessao_id uuid [ref: > sessao.id]
  login_attempt_id uuid [ref: > login_attempt.id]
  two_factor_attempt_id uuid [ref: > two_factor_attempt.id]
  password_reset_attempt_id uuid [ref: > password_reset_attempt.id]
  forbidden_user_activity_log_id uuid [ref: > user_activity_log.id]
  risk_score integer [note: 'Risk severity: 3-10']
  reason varchar(255) [note: 'brute_force_attack, tor_network_access, credential_stuffing, etc.']
  auto_action_taken varchar(100) [note: 'session_revoked, device_blacklisted, account_locked, etc.']
  reviewed_by uuid [ref: > usuario.id, note: 'Admin who reviewed this threat']
  reviewed_at timestamp(3) [note: 'When admin reviewed']
  review_note text [note: 'Admin review notes']
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (created_at) [name: 'idx_suspicious_activity_created']
    (device_detail_id, created_at) [name: 'idx_suspicious_activity_device_created']
    (risk_score) [name: 'idx_suspicious_activity_risk_score']
    (reason) [name: 'idx_suspicious_activity_reason']
    (reviewed_by, reviewed_at) [name: 'idx_suspicious_activity_reviewed']
    (created_at) [name: 'idx_suspicious_activity_unreviewed', note: 'WHERE reviewed_by IS NULL']
  }
}

Table auto_action_log [headercolor: #16a085, note: 'Dedicated audit log for automated security actions'] {
  id uuid [pk]
  suspicious_activity_log_id uuid [not null, ref: > suspicious_activity_log.id, note: 'Threat that triggered this action']
  action_type varchar(50) [not null, note: 'session_revoked, device_blacklisted, account_locked, rate_limited, etc.']
  action_status varchar(20) [not null, default: 'executed', note: 'executed, failed, or skipped']
  device_detail_id uuid [ref: > device_detail.id, note: 'Made optional for IP spoofing from unknown devices']
  usuario_id uuid [ref: > usuario.id]
  ip_address varchar(45)
  risk_score integer [not null, note: 'Risk score: 3-10']
  threat_reason varchar(255) [not null, note: 'brute_force_attack, session_hijacking_detected, etc.']
  action_result jsonb [not null, default: '{}', note: 'JSON with execution details: sessionRevoked, lockoutUntil, etc.']
  sessao_id uuid [ref: > sessao.id]
  login_attempt_id uuid [ref: > login_attempt.id]
  two_factor_attempt_id uuid [ref: > two_factor_attempt.id]
  password_reset_attempt_id uuid [ref: > password_reset_attempt.id]
  reviewed_by uuid [ref: > usuario.id, note: 'Admin who reviewed this action']
  reviewed_at timestamp(3) [note: 'When admin reviewed']
  review_note text [note: 'Admin review notes']
  executed_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  execution_time_ms integer [note: 'How long action took to execute (ms)']
  error_message text [note: 'Error details if action failed']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (suspicious_activity_log_id) [name: 'idx_auto_action_log_suspicious_activity']
    (action_type) [name: 'idx_auto_action_log_action_type']
    (device_detail_id) [name: 'idx_auto_action_log_device']
    (usuario_id) [name: 'idx_auto_action_log_usuario']
    (action_status) [name: 'idx_auto_action_log_action_status']
    (executed_at) [name: 'idx_auto_action_log_executed_at']
    (risk_score) [name: 'idx_auto_action_log_risk_score']
    (action_type, action_status, executed_at) [name: 'idx_auto_action_log_stats']
    (reviewed_by, reviewed_at) [name: 'idx_auto_action_log_reviewed']
    (executed_at) [name: 'idx_auto_action_log_unreviewed', note: 'WHERE reviewed_by IS NULL']
  }
}

Table ip_block [headercolor: #16a085, note: 'Tracks blocked IP addresses with time-based expiry'] {
  id uuid [pk]
  ip_address varchar(45) [not null, note: 'IPv4 or IPv6 address to block']
  blocked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  expires_at timestamp(3) [not null, note: 'When this block expires']
  reason text [not null, note: 'Why this IP was blocked']
  risk_score integer [note: 'Threat severity: 1-10']
  blocked_by uuid [ref: > usuario.id, note: 'Admin who blocked (null = automatic)']
  auto_action_log_id uuid [ref: > auto_action_log.id, note: 'Auto-action that triggered this block']
  unblocked_at timestamp(3) [note: 'When this block was manually removed']
  unblocked_by uuid [ref: > usuario.id, note: 'Admin who unblocked']
  unblock_reason text [note: 'Why this block was removed']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (ip_address, expires_at) [name: 'idx_ip_block_active', note: 'Fast lookup for active blocks']
    (ip_address, blocked_at) [name: 'idx_ip_block_lookup']
    (auto_action_log_id) [name: 'idx_ip_block_auto_action']
  }
}

Table tabela [headercolor: #126E7A] {
  id uuid [pk]
  nome varchar(100) [not null, unique]
}

Table tabela_modificada [headercolor: #126E7A] {
  id uuid [pk]
  tabela_id uuid [not null, ref: > tabela.id]
  id_na_tabela_modificada uuid
}

Table user_activity_log [headercolor: #16a085] {
  id uuid [pk]
  sessao_detail_id uuid
  usuario_id uuid
  device_detail_id uuid
  ip_address varchar(45) [note: 'IP address where action was performed']
  timestamp timestamp(3) [default: `CURRENT_TIMESTAMP`]
  http_method varchar(10)
  endpoint varchar(255)
  status_code int
  tabela_modificada_id uuid [ref: > tabela_modificada.id]
}

Table usuario_nome [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  nome varchar(255) [not null]
}

Table login_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid
  device_detail_id uuid
  email varchar(255)
  success boolean [not null]
  attempt_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  failure_reason varchar(255)
}


Table usuario_lockout [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  locked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  locked_until timestamp(3) [not null]
  reason varchar(255) [note: 'Why the account was locked']
  device_detail_id uuid
  locked_by uuid [ref: > usuario.id]
  unlocked_at timestamp(3)
  unlocked_by uuid [ref: > usuario.id]
}

Table usuario_trusted_device [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  device_detail_id uuid [not null, ref: > device_detail.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  trusted boolean [not null, default: true]
  trusted_by uuid [ref: > usuario.id]
  untrusted_at timestamp(3)
  untrusted_by uuid [ref: > usuario.id]
}

Table usuario_forbidden_device [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  device_detail_id uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  forbidden_by uuid
  unforbidden boolean [not null, default: false]
  unforbidden_at timestamp(3)
  unforbidden_by uuid
}

Table two_factor_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  device_detail_id uuid
  attempt_type varchar(30) [not null]
  method varchar(20)
  success boolean [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  failure_reason varchar(255)
}

Table two_factor_email_otp [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  code_hash varchar(255) [not null]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table two_factor_recovery [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  token_hash varchar(255) [not null]
  status varchar(20) [not null, default: 'pending']
  expires_at timestamp(3) [not null]
  completed_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (usuario_id, status) [name: 'idx_two_factor_recovery_usuario_status']
  }
}

Table usuario_two_factor_mobile_enabled [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  enabled boolean [not null]
  activated_by uuid
  activated_at timestamp(3)
  cancelled_by uuid
  cancelled_at timestamp(3)

  indexes {
    (usuario_id, activated_at) [name: 'idx_utfme_usuario_id']
  }
}

Table usuario_two_factor_mobile_required [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  required boolean [not null]
  activated_by uuid
  activated_at timestamp(3)
  cancelled_by uuid
  cancelled_at timestamp(3)

  indexes {
    (usuario_id, activated_at) [name: 'idx_utfmr_usuario_id']
  }
}

Table usuario_two_factor_email_enabled [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  enabled boolean [not null]
  activated_by uuid
  activated_at timestamp(3)
  cancelled_by uuid
  cancelled_at timestamp(3)

  indexes {
    (usuario_id, activated_at) [name: 'idx_utfee_usuario_id']
  }
}

Table password_reset_token [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  token varchar(128) [not null, unique]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  revoked boolean [default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table password_reset_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid
  email varchar(100) [not null]
  success boolean [not null]
  ip_address varchar(45)
  failure_reason varchar(255)
  attempted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  device_detail_asking_id uuid [ref: > device_detail.id]
  device_detail_confirmation_id uuid [ref: > device_detail.id]
}

Table usuario_password [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  senha_hash varchar(128) [not null]
  device_detail_id uuid
  created_by uuid [not null]
  is_one_time boolean [not null, default: false]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_endereco [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  endereco_id uuid [not null]
  modified_by uuid [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_imagem [headercolor: #4B82B0] {
  usuario_id uuid [not null]
  imagem_id uuid [not null]
  modified_by uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: false]
}

Table usuario_funcionalidade_acesso [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  funcionalidade_id uuid [not null]
  acesso_id uuid [not null]
  granted_by uuid [not null]
  granted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid
  deleted_at timestamp(3)
}

Ref: usuario.banned_by > usuario.id
Ref: usuario_is_vendedor.usuario_id > usuario.id
Ref: usuario_is_vendedor.created_by > usuario.id
Ref: sessao.usuario_id > usuario.id
Ref: usuario_commission.usuario_id > usuario.id
Ref: usuario_commission.created_by > usuario.id
Ref: imagem.uploaded_by > usuario.id
Ref: endereco.created_by > usuario.id
Ref: parte_da_planta.created_by > usuario.id
Ref: parte_da_planta.banned_by > usuario.id
Ref: sessao_detail.usuario_id > usuario.id
Ref: sessao_detail.sessao_id > sessao.id
Ref: sessao_detail.device_detail_id > device_detail.id
Ref: sessao_detail.two_factor_attempt_id > two_factor_attempt.id
Ref: sessao_detail.login_attempt_id > login_attempt.id
Ref: user_activity_log.sessao_detail_id > sessao_detail.id
Ref: user_activity_log.usuario_id > usuario.id
Ref: user_activity_log.device_detail_id > device_detail.id
Ref: usuario_nome.usuario_id > usuario.id
Ref: login_attempt.usuario_id > usuario.id
Ref: login_attempt.device_detail_id > device_detail.id
Ref: usuario_lockout.usuario_id > usuario.id
Ref: usuario_lockout.device_detail_id > device_detail.id
Ref: usuario_forbidden_device.usuario_id > usuario.id
Ref: usuario_forbidden_device.device_detail_id > device_detail.id
Ref: usuario_forbidden_device.forbidden_by > usuario.id
Ref: usuario_forbidden_device.unforbidden_by > usuario.id
Ref: forbidden_device.device_detail_id > device_detail.id
Ref: forbidden_device.forbidden_by > usuario.id
Ref: forbidden_device.unforbidden_by > usuario.id
Ref: two_factor_attempt.usuario_id > usuario.id
Ref: two_factor_attempt.device_detail_id > device_detail.id
Ref: two_factor_email_otp.usuario_id > usuario.id
Ref: two_factor_recovery.usuario_id > usuario.id
Ref: usuario_two_factor_mobile_enabled.usuario_id > usuario.id
Ref: usuario_two_factor_mobile_enabled.activated_by > usuario.id
Ref: usuario_two_factor_mobile_enabled.cancelled_by > usuario.id
Ref: usuario_two_factor_mobile_required.usuario_id > usuario.id
Ref: usuario_two_factor_mobile_required.activated_by > usuario.id
Ref: usuario_two_factor_mobile_required.cancelled_by > usuario.id
Ref: usuario_two_factor_email_enabled.usuario_id > usuario.id
Ref: usuario_two_factor_email_enabled.activated_by > usuario.id
Ref: usuario_two_factor_email_enabled.cancelled_by > usuario.id
Ref: password_reset_token.usuario_id > usuario.id
Ref: password_reset_attempt.usuario_id > usuario.id
Ref: usuario_password.usuario_id > usuario.id
Ref: usuario_password.device_detail_id > device_detail.id
Ref: usuario_password.created_by > usuario.id
Ref: usuario_endereco.usuario_id > usuario.id
Ref: usuario_endereco.endereco_id > endereco.id
Ref: usuario_endereco.modified_by > usuario.id
Ref: usuario_imagem.usuario_id > usuario.id
Ref: usuario_imagem.imagem_id > imagem.id
Ref: usuario_imagem.modified_by > usuario.id
Ref: "usuario_funcionalidade_acesso"."usuario_id" > "usuario"."id"
Ref: "usuario_funcionalidade_acesso"."funcionalidade_id" > "funcionalidade"."id" [color: #e84393]
Ref: "usuario_funcionalidade_acesso"."acesso_id" > "acesso"."id" [color: #e84393]
Ref: "usuario_funcionalidade_acesso"."granted_by" > "usuario"."id"
Ref: "usuario_funcionalidade_acesso"."deleted_by" > "usuario"."id"