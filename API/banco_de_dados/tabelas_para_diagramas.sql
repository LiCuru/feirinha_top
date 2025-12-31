// Database Schema for dbdiagram.io
// Generated from criacao_das_tabelas.sql - 2025-12-16
// With Cooperativa Temporal Tables and Role-Based Authorization

// ============================================
// CORE USER TABLES
// ============================================

Table usuario [headercolor: #4B82B0] {
  id int [pk, increment]
  username_slug varchar(100) [unique]
  cpf varchar(14)
  email varchar(100) [not null, unique]
  email_validado boolean [default: false]
  password_id int
  whatsapp varchar(255)
  website varchar(255)
  social_profile_1 varchar(255)
  social_profile_2 varchar(255)
  social_profile_3 varchar(255)
  social_profile_4 varchar(255)
  pix_key varchar(255)
  pix_key_type varchar(20)
  is_vendedor boolean [default: false]
  banned boolean [not null, default: false]
  deleted_at timestamp(3)
  two_factor_enabled boolean [default: false]
  two_factor_secret varchar(32)
  two_factor_backup_codes text
  two_factor_required boolean [default: false]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (password_id) [name: 'idx_usuario_password_id']
  }
}

Ref: "usuario"."password_id" > "usuario_password"."id" [color: #4B82B0]

Table sessao [headercolor: #126E7A] {
  id text [not null]
  usuario_id int [not null]
  token varchar(255) [not null]
  expires_at timestamp(3) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (token) [name: 'sessao_token_key', unique]
    (usuario_id) [name: 'idx_sessao_usuario_id']
    (expires_at) [name: 'idx_sessao_expires_at']
  }
}

Ref: sessao.usuario_id > usuario.id

Table tag [headercolor: #4D470F] {
  id int [pk, increment]
  nome varchar(255) [not null]
  banned boolean [default: false]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by int [not null]
  banned_by int
  banned_at timestamp(3)
}

Ref: tag.banned_by > usuario.id
Ref: tag.created_by > usuario.id

Table grupo [headercolor: #440F0B] {
  id int [pk, increment]
  username_slug varchar(100) [unique]
  cnpj varchar(18)
  created_by int
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  pix_key varchar(255)
  pix_key_type varchar(20)
  is_vendedor boolean [default: false]

  indexes {
    (created_by) [name: 'idx_grupo_created_by']
  }
}

Ref: grupo.created_by > usuario.id

Table funcionalidade [headercolor: #6724BB] {
  id int [pk, increment]
  funcionalidade varchar(100) [not null, unique]
}

Table acesso [headercolor: #6724BB] {
  id int [pk, increment]
  acesso varchar(50) [not null, unique]
}

// Temporal commission tracking tables
Table usuario_commission [headercolor: #4B82B0] {
  id int [pk, increment]
  usuario_id int [not null]
  commission_percent decimal(5, 2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by int [not null]

  indexes {
    (usuario_id) [name: 'idx_usuario_commission_usuario_id']
  }
}

Ref: usuario_commission.usuario_id > usuario.id [delete: cascade]
Ref: usuario_commission.created_by > usuario.id



Table grupo_commission [headercolor: #440F0B] {
  id int [pk, increment]
  grupo_id int [not null]
  commission_percent decimal(5, 2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by int [not null]

  indexes {
    (grupo_id) [name: 'idx_grupo_commission_grupo_id']
  }
}

Ref: "grupo_commission"."grupo_id" > "grupo"."id" [delete: cascade, color: #E45147]
Ref: grupo_commission.created_by > usuario.id

Table imagem [headercolor: #000000] {
  id int [pk, increment]
  imagem_url varchar(255) [not null]
  uploaded_by int [not null]
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  file_size int
  mime_type varchar(100)
  auto_description text
  ai_confidence decimal(10, 2)
  approved boolean [not null, default: false]
  deleted boolean [not null, default: false]
  reason_disapproved varchar(100)

  indexes {
    (uploaded_by) [name: 'idx_imagem_uploaded_by']
    (uploaded_at) [name: 'idx_imagem_uploaded_at']
    (mime_type) [name: 'idx_imagem_mime_type']
    (file_size) [name: 'idx_imagem_file_size']
  }
}

Ref: imagem.uploaded_by > usuario.id

Table endereco [headercolor: #011B4E] {
  id int [pk, increment]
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
  created_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (cep) [name: 'idx_endereco_cep']
    (uf) [name: 'idx_endereco_uf']
    (localidade) [name: 'idx_endereco_localidade']
    (created_by) [name: 'idx_endereco_created_by']
    (timestamp) [name: 'idx_endereco_timestamp']
  }
}

Ref: endereco.created_by > usuario.id

Table flag_reason [headercolor: #4D470F] {
  id int [pk, increment]
  reason varchar(255) [not null]
}

Table device_detail [headercolor: #126E7A] {
  id int [pk, increment]
  ip_address varchar(45) [note: 'For tracking/fraud detection - NOT in fingerprint_hash (changes frequently)']
  MAC_address varchar(17) [note: 'Include in fingerprint_hash']
  user_agent text [note: 'Include in fingerprint_hash']
  device_type varchar(50) [note: 'Include in fingerprint_hash']
  timezone varchar(50) [note: 'Include in fingerprint_hash']
  screen_resolution varchar(20) [note: 'Include in fingerprint_hash']
  screen_color_depth int [note: 'Include in fingerprint_hash']
  pixel_ratio decimal(3,2) [note: 'Include in fingerprint_hash']
  fingerprint_hash varchar(64) [note: 'SHA256(user_agent + device_type + timezone + screen_resolution + screen_color_depth + pixel_ratio + MAC_address) - EXCLUDES ip_address']
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]

  indexes {
    (ip_address) [name: 'idx_device_detail_ip_address']
    (MAC_address) [name: 'idx_device_detail_MAC_address']
    (device_type) [name: 'idx_device_detail_device_type']
    (fingerprint_hash) [name: 'idx_device_detail_fingerprint_hash']
    (timezone) [name: 'idx_device_detail_timezone']
    (screen_resolution) [name: 'idx_device_detail_screen_resolution']
    (created_at) [name: 'idx_device_detail_created']
  }
}

Table sessao_detail [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  sessao_id text
  device_detail_id int
  login_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  logout_time timestamp(3)
  last_activity_time timestamp(3)
  last_used_at timestamp(3)
  session_duration_seconds int
  two_factor_verified boolean [default: false]

  indexes {
    (usuario_id) [name: 'idx_sessao_detail_usuario']
    (sessao_id) [name: 'idx_sessao_detail_sessao']
    (device_detail_id) [name: 'idx_sessao_detail_device']
  }
}

Ref: sessao_detail.usuario_id > usuario.id
Ref: "sessao_detail"."sessao_id" > "sessao"."id" [color: #24BAB1]
Ref: "sessao_detail"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table user_activity_log [headercolor: #126E7A] {
  id int [pk, increment]
  sessao_detail_id int
  usuario_id int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  table_name varchar(100)
  table_id int
  description text
  url_path varchar(500)
  http_method varchar(10)
  status_code int

  indexes {
    (usuario_id) [name: 'idx_user_activity_log_usuario_id']
    (sessao_detail_id) [name: 'idx_user_activity_log_sessao_detail_id']
    (timestamp) [name: 'idx_user_activity_log_timestamp']
    (table_name) [name: 'idx_user_activity_log_table_name']
    (table_id) [name: 'idx_user_activity_log_table_id']
    (status_code) [name: 'idx_user_activity_log_status_code']
    (usuario_id, timestamp) [name: 'idx_user_activity_log_usuario_timestamp']
    (table_name, table_id) [name: 'idx_user_activity_log_table_lookup']
  }
}

Ref: "user_activity_log"."sessao_detail_id" > "sessao_detail"."id" [color: #24BAB1]
Ref: user_activity_log.usuario_id > usuario.id

Table post_unidade [headercolor: #4D470F] {
  id int [pk, increment]
  unidade varchar(50) [not null]
}

Table post [headercolor: #4D470F] {
  id int [pk, increment]
  produto_id int [not null]
  grupo_vendedor_id int
  usuario_vendedor_id int
  grupo_fornecedor_id int
  usuario_fornecedor_id int
  quantidade int [default: 0]
  unidade_id int
  a_venda boolean [default: true]
  reprovado boolean [default: false]
  flagged boolean [default: false]
  flag_reason_id int
  modified_by int [not null]
  modification_type varchar(20) [not null]
  modified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_nome [headercolor: #4B82B0] {
  usuario_id int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  nome varchar(255) [not null]

  indexes {
    (usuario_id) [name: 'idx_usuario_nome_usuario_id']
    (timestamp) [name: 'idx_usuario_nome_timestamp']
  }
}

Ref: "post"."produto_id" > "produto"."id" [color: #4CAF50]
Ref: post.usuario_fornecedor_id > usuario.id
Ref: "post"."grupo_vendedor_id" > "grupo"."id" [color: #E45147]
Ref: post.usuario_vendedor_id > usuario.id
Ref: "post"."grupo_fornecedor_id" > "grupo"."id" [color: #E45147]
Ref: "post"."flag_reason_id" > "flag_reason"."id" [color: #E4A62E]
Ref: post.modified_by > usuario.id
Ref: usuario_nome.usuario_id > usuario.id

Table produto_tipo [headercolor: #2E7D32] {
  id int [pk, increment]
  tipo varchar(100) [not null, unique]
  modified_by int [not null]
  modified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  modification_type varchar(20) [not null]

  indexes {
    (modified_by) [name: 'idx_produto_tipo_modified_by']
    (modified_at) [name: 'idx_produto_tipo_modified_at']
  }
}

Ref: produto_tipo.modified_by > usuario.id

Table produto_categoria [headercolor: #2E7D32] {
  id int [pk, increment]
  commodity varchar(100) [not null, unique]
  modified_by int [not null]
  modified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  modification_type varchar(20) [not null]

  indexes {
    (modified_by) [name: 'idx_produto_categoria_modified_by']
    (modified_at) [name: 'idx_produto_categoria_modified_at']
  }
}

Ref: produto_categoria.modified_by > usuario.id

Table especie_crioula [headercolor: #2E7D32] {
  id int [pk, increment]
  nome_cientifico varchar(255)
  genero varchar(100)
  familia varchar(100)

  indexes {
    (nome_cientifico) [name: 'idx_especie_crioula_nome_cientifico']
    (genero) [name: 'idx_especie_crioula_genero']
    (familia) [name: 'idx_especie_crioula_familia']
  }
}

Table produto [headercolor: #2E7D32] {
  id int [pk, increment]
  usuario_produtor_id int
  grupo_produtor_id int
  tipo_id int [not null]
  categoria_id int
  especie_crioula_id int
  certificado boolean
  nao_certificado boolean
  ingrediente_nao_organico boolean
  modified_by int [not null]
  modified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [default: false]

  indexes {
    (usuario_produtor_id) [name: 'idx_produto_usuario_produtor']
    (grupo_produtor_id) [name: 'idx_produto_grupo_produtor']
    (tipo_id) [name: 'idx_produto_tipo']
    (categoria_id) [name: 'idx_produto_categoria']
    (especie_crioula_id) [name: 'idx_produto_especie_crioula']
    (certificado) [name: 'idx_produto_certificado']
    (nao_certificado) [name: 'idx_produto_nao_certificado']
    (ingrediente_nao_organico) [name: 'idx_produto_ingrediente_nao_organico']
    (modified_by) [name: 'idx_produto_modified_by']
    (modified_at) [name: 'idx_produto_modified_at']
    (deleted) [name: 'idx_produto_deleted']
  }
}

Ref: "produto"."usuario_produtor_id" > "usuario"."id" [color: #4B82B0]
Ref: "produto"."grupo_produtor_id" > "grupo"."id" [color: #E45147]
Ref: "produto"."tipo_id" > "produto_tipo"."id" [color: #4CAF50]
Ref: "produto"."categoria_id" > "produto_categoria"."id" [color: #4CAF50]
Ref: "produto"."especie_crioula_id" > "especie_crioula"."id" [color: #4CAF50]
Ref: produto.modified_by > usuario.id

Table produto_nome [headercolor: #2E7D32] {
  id int [pk, increment]
  produto_id int [not null]
  nome varchar(255) [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (produto_id) [name: 'idx_produto_nome_produto_id']
    (modified_by) [name: 'idx_produto_nome_modified_by']
    (timestamp) [name: 'idx_produto_nome_timestamp']
  }
}

Ref: "produto_nome"."produto_id" > "produto"."id" [color: #4CAF50]
Ref: produto_nome.modified_by > usuario.id

Table produto_imagem [headercolor: #2E7D32] {
  id int [pk, increment]
  produto_id int [not null]
  imagem_id int [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: true]

  indexes {
    (produto_id) [name: 'idx_produto_imagem_produto_id']
    (imagem_id) [name: 'idx_produto_imagem_imagem_id']
    (modified_by) [name: 'idx_produto_imagem_modified_by']
    (timestamp) [name: 'idx_produto_imagem_timestamp']
    (on_display) [name: 'idx_produto_imagem_on_display']
  }
}

Ref: "produto_imagem"."produto_id" > "produto"."id" [color: #4CAF50]
Ref: produto_imagem.imagem_id > imagem.id
Ref: produto_imagem.modified_by > usuario.id



Table grupo_nome [headercolor: #440F0B] {
  grupo_id int [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  nome varchar(255) [not null]
  modification_type varchar(20) [not null]

  indexes {
    (grupo_id) [name: 'idx_grupo_nome_grupo_id']
    (timestamp) [name: 'idx_grupo_nome_timestamp']
    (modified_by) [name: 'idx_grupo_nome_modified_by']
  }
}

Ref: "grupo_nome"."grupo_id" > "grupo"."id" [color: #E45147]
Ref: grupo_nome.modified_by > usuario.id

Table grupo_descricao [headercolor: #440F0B] {
  grupo_id int [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  descricao text
  modification_type varchar(20) [not null]

  indexes {
    (grupo_id) [name: 'idx_grupo_descricao_grupo_id']
    (timestamp) [name: 'idx_grupo_descricao_timestamp']
    (modified_by) [name: 'idx_grupo_descricao_modified_by']
  }
}

Ref: "grupo_descricao"."grupo_id" > "grupo"."id" [color: #E45147]
Ref: grupo_descricao.modified_by > usuario.id

Table login_attempt [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  device_detail_id int
  attempt_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  device_name varchar(255)
  success boolean [not null]
  failure_reason varchar(100)
  expires_at timestamp(3)

  indexes {
    (usuario_id) [name: 'idx_login_attempt_usuario_id']
    (device_detail_id) [name: 'idx_login_attempt_device_detail']
    (attempt_time) [name: 'idx_login_attempt_attempt_time']
    (success) [name: 'idx_login_attempt_success']
    (expires_at) [name: 'idx_login_attempt_expires_at']
    (usuario_id, attempt_time) [name: 'idx_login_attempt_usuario_id_time']
  }
}

Ref: login_attempt.usuario_id > usuario.id
Ref: "login_attempt"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table user_security_profile [headercolor: #126E7A] {
  user_id int [pk]
  last_successful_login_id bigint
  last_failed_login_id bigint
  failed_attempts_count int [default: 0]
  lockout_until timestamp(3)
  last_password_id int
  suspicious_activity_detected boolean [default: false]
  updated_at timestamp(3)

  indexes {
    (last_successful_login_id) [name: 'idx_user_security_profile_last_successful_login']
    (last_failed_login_id) [name: 'idx_user_security_profile_last_failed_login']
    (failed_attempts_count) [name: 'idx_user_security_profile_failed_attempts_count']
    (lockout_until) [name: 'idx_user_security_profile_lockout']
    (last_password_id) [name: 'idx_user_security_profile_last_password']
    (suspicious_activity_detected) [name: 'idx_user_security_profile_suspicious_activity']
    (updated_at) [name: 'idx_user_security_profile_updated_at']
  }
}

Ref: user_security_profile.user_id > usuario.id
Ref: "user_security_profile"."last_successful_login_id" > "login_attempt"."id" [color: #24BAB1]
Ref: "user_security_profile"."last_failed_login_id" > "login_attempt"."id" [color: #24BAB1]
Ref: "user_security_profile"."last_password_id" > "usuario_password"."id" [color: #24BAB1]

Table usuario_lockout_history [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  locked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  lockout_until timestamp(3) [not null]
  failed_attempts_count int
  device_detail_id int

  indexes {
    (usuario_id) [name: 'idx_usuario_lockout_history_usuario_id']
    (locked_at) [name: 'idx_usuario_lockout_history_locked_at']
    (lockout_until) [name: 'idx_usuario_lockout_history_lockout_until']
    (device_detail_id) [name: 'idx_usuario_lockout_history_device_detail']
  }
}

Ref: usuario_lockout_history.usuario_id > usuario.id
Ref: "usuario_lockout_history"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table two_factor_attempt [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  device_detail_id int
  attempt_type varchar(20) [not null]
  successful boolean [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_id) [name: 'idx_two_factor_attempt_usuario_id']
    (device_detail_id) [name: 'idx_two_factor_attempt_device_detail']
    (created_at) [name: 'idx_two_factor_attempt_created_at']
    (attempt_type) [name: 'idx_two_factor_attempt_attempt_type']
    (successful) [name: 'idx_two_factor_attempt_successful']
    (usuario_id, created_at) [name: 'idx_two_factor_attempt_usuario_id_created_at']
  }
}

Ref: two_factor_attempt.usuario_id > usuario.id
Ref: "two_factor_attempt"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table password_reset_token [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  device_detail_id int
  token_hash varchar(128) [not null, unique]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_id) [name: 'idx_password_reset_token_usuario_id']
    (device_detail_id) [name: 'idx_password_reset_token_device_detail']
    (expires_at) [name: 'idx_password_reset_token_expires_at']
    (token_hash) [name: 'idx_password_reset_token_token_hash']
  }
}

Ref: password_reset_token.usuario_id > usuario.id
Ref: "password_reset_token"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table password_reset_attempt [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  device_detail_id int
  attempt_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_id) [name: 'idx_password_reset_attempt_usuario_id']
    (device_detail_id) [name: 'idx_password_reset_attempt_device_detail']
    (attempt_time) [name: 'idx_password_reset_attempt_attempt_time']
  }
}

Ref: password_reset_attempt.usuario_id > usuario.id
Ref: "password_reset_attempt"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table usuario_password [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  senha_hash varchar(128) [not null]
  ip_address varchar(45)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_id) [name: 'idx_usuario_password_usuario_id']
    (created_at) [name: 'idx_usuario_password_created_at']
  }
}

Ref: usuario_password.usuario_id > usuario.id

Table post_descricao [headercolor: #4D470F] {
  post_id int [not null]
  descricao text [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (post_id) [name: 'idx_post_descricao_post_id']
    (timestamp) [name: 'idx_post_descricao_timestamp']
    (modified_by) [name: 'idx_post_descricao_modified_by']
  }
}

Ref: "post_descricao"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_descricao.modified_by > usuario.id

Table post_nome [headercolor: #4D470F] {
  post_id int [not null]
  nome varchar(255) [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (post_id) [name: 'idx_post_nome_post_id']
    (timestamp) [name: 'idx_post_nome_timestamp']
    (modified_by) [name: 'idx_post_nome_modified_by']
  }
}

Ref: "post_nome"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_nome.modified_by > usuario.id

Table post_preco_final [headercolor: #4D470F] {
  post_id int [not null]
  preco decimal(10, 2) [not null]
  promocao boolean
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (post_id) [name: 'idx_post_preco_final_post_id']
    (timestamp) [name: 'idx_post_preco_final_timestamp']
    (modified_by) [name: 'idx_post_preco_final_modified_by']
  }
}

Ref: "post_preco_final"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_preco_final.modified_by > usuario.id

Table post_preco_produtor [headercolor: #4D470F] {
  post_id int [not null]
  preco decimal(10, 2) [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (post_id) [name: 'idx_post_preco_produtor_post_id']
    (timestamp) [name: 'idx_post_preco_produtor_timestamp']
    (modified_by) [name: 'idx_post_preco_produtor_modified_by']
  }
}

Ref: "post_preco_produtor"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_preco_produtor.modified_by > usuario.id

Table post_tag [headercolor: #4D470F] {
  tag_id int [not null]
  post_id int [not null]
  tagged_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  modification_type varchar(20) [not null]

  indexes {
    (tag_id) [name: 'idx_post_tag_tag_id']
    (post_id) [name: 'idx_post_tag_post_id']
    (timestamp) [name: 'idx_post_tag_timestamp']
    (tagged_by) [name: 'idx_post_tag_tagged_by']
  }
}

Ref: "post_tag"."tag_id" > "tag"."id" [color: #E4A62E]
Ref: "post_tag"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_tag.tagged_by > usuario.id

Table usuario_endereco [headercolor: #4B82B0] {
  endereco_id int [not null]
  usuario_id int [not null]
  nome varchar(255)
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (endereco_id) [name: 'idx_usuario_endereco_endereco_id']
    (usuario_id) [name: 'idx_usuario_endereco_usuario_id']
    (timestamp) [name: 'idx_usuario_endereco_timestamp']
    (modified_by) [name: 'idx_usuario_endereco_modified_by']
  }
}

Ref: "usuario_endereco"."endereco_id" > "endereco"."id" [color: #011B4E]
Ref: usuario_endereco.usuario_id > usuario.id
Ref: usuario_endereco.modified_by > usuario.id

Table grupo_endereco [headercolor: #440F0B] {
  endereco_id int [not null]
  grupo_id int [not null]
  nome varchar(255)
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (endereco_id) [name: 'idx_grupo_endereco_endereco_id']
    (grupo_id) [name: 'idx_grupo_endereco_grupo_id']
    (timestamp) [name: 'idx_grupo_endereco_timestamp']
    (modified_by) [name: 'idx_grupo_endereco_modified_by']
  }
}

Ref: "grupo_endereco"."endereco_id" > "endereco"."id" [color: #011B4E]
Ref: "grupo_endereco"."grupo_id" > "grupo"."id" [color: #E45147]
Ref: grupo_endereco.modified_by > usuario.id



Table usuario_imagem [headercolor: #4B82B0] {
  usuario_id int [not null]
  imagem_id int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: true]

  indexes {
    (usuario_id) [name: 'idx_usuario_imagem_usuario_id']
    (imagem_id) [name: 'idx_usuario_imagem_imagem_id']
    (timestamp) [name: 'idx_usuario_imagem_timestamp']
    (on_display) [name: 'idx_usuario_imagem_on_display']
  }
}

Ref: usuario_imagem.usuario_id > usuario.id
Ref: "usuario_imagem"."imagem_id" > "imagem"."id" [color: #000000]

Table post_imagem [headercolor: #4D470F] {
  post_id int [not null]
  imagem_id int [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: true]

  indexes {
    (post_id) [name: 'idx_post_imagem_post_id']
    (imagem_id) [name: 'idx_post_imagem_imagem_id']
    (timestamp) [name: 'idx_post_imagem_timestamp']
    (modified_by) [name: 'idx_post_imagem_modified_by']
    (on_display) [name: 'idx_post_imagem_on_display']
  }
}

Ref: "post_imagem"."post_id" > "post"."id" [color: #E4A62E]
Ref: "post_imagem"."imagem_id" > "imagem"."id" [color: #000000]
Ref: post_imagem.modified_by > usuario.id



Table grupo_imagem [headercolor: #440F0B] {
  grupo_id int [not null]
  imagem_id int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  modified_by int [not null]
  modification_type varchar(20) [not null]

  indexes {
    (grupo_id) [name: 'idx_grupo_imagem_grupo_id']
    (imagem_id) [name: 'idx_grupo_imagem_imagem_id']
    (timestamp) [name: 'idx_grupo_imagem_timestamp']
    (modified_by) [name: 'idx_grupo_imagem_modified_by']
  }
}

Ref: "grupo_imagem"."grupo_id" > "grupo"."id" [color: #E45147]
Ref: "grupo_imagem"."imagem_id" > "imagem"."id" [color: #000000]
Ref: grupo_imagem.modified_by > usuario.id




Table grupo_usuario_funcionalidade_acesso [headercolor: #440F0B] {
  id int [pk, increment]
  grupo_id int [not null]
  usuario_id int [not null]
  funcionalidade_id int [not null]
  acesso_id int [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (grupo_id) [name: 'idx_grupo_usuario_func_acesso_grupo']
    (usuario_id) [name: 'idx_grupo_usuario_func_acesso_usuario']
    (funcionalidade_id) [name: 'idx_grupo_usuario_func_acesso_funcionalidade']
    (acesso_id) [name: 'idx_grupo_usuario_func_acesso_acessos']
    (modified_by) [name: 'idx_grupo_usuario_func_acesso_modified_by']
    (timestamp) [name: 'idx_grupo_usuario_func_acesso_timestamp']
  }
}

Ref: "grupo_usuario_funcionalidade_acesso"."grupo_id" > "grupo"."id" [color: #E45147]
Ref: "grupo_usuario_funcionalidade_acesso"."usuario_id" > "usuario"."id" [color: #4B82B0]
Ref: "grupo_usuario_funcionalidade_acesso"."funcionalidade_id" > "funcionalidade"."id" [color: #A15CF5]
Ref: "grupo_usuario_funcionalidade_acesso"."acesso_id" > "acesso"."id" [color: #A15CF5]
Ref: "grupo_usuario_funcionalidade_acesso"."modified_by" > "usuario"."id" [color: #4B82B0]

Table usuario_funcionalidade_acesso [headercolor: #4B82B0] {
  id int [pk, increment]
  usuario_id int [not null]
  funcionalidade_id int [not null]
  acesso_id int [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_id) [name: 'idx_usuario_func_acesso_usuario']
    (funcionalidade_id) [name: 'idx_usuario_func_acesso_funcionalidade']
    (acesso_id) [name: 'idx_usuario_func_acesso_acessos']
    (modified_by) [name: 'idx_usuario_func_acesso_modified_by']
    (timestamp) [name: 'idx_usuario_func_acesso_timestamp']
  }
}

Ref: "usuario_funcionalidade_acesso"."usuario_id" > "usuario"."id" [color: #4B82B0]
Ref: "usuario_funcionalidade_acesso"."funcionalidade_id" > "funcionalidade"."id" [color: #A15CF5]
Ref: "usuario_funcionalidade_acesso"."acesso_id" > "acesso"."id" [color: #A15CF5]
Ref: "usuario_funcionalidade_acesso"."modified_by" > "usuario"."id" [color: #4B82B0]

Table grupo_ou_usuario_fornece [headercolor: #440F0B] {
  grupo_vendedor_id int [not null]
  grupo_fornecedor_id int
  usuario_fornecedor_id int
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (grupo_vendedor_id) [name: 'idx_grupo_ou_usuario_fornece_vendedor']
    (grupo_fornecedor_id) [name: 'idx_grupo_ou_usuario_fornece_grupo_fornecedor']
    (usuario_fornecedor_id) [name: 'idx_grupo_ou_usuario_fornece_usuario_fornecedor']
    (timestamp) [name: 'idx_grupo_ou_usuario_fornece_timestamp']
    (modified_by) [name: 'idx_grupo_ou_usuario_fornece_modified_by']
  }
}

Ref: "grupo_ou_usuario_fornece"."grupo_vendedor_id" > "grupo"."id" [color: #E45147]
Ref: "grupo_ou_usuario_fornece"."grupo_fornecedor_id" > "grupo"."id" [color: #E45147]
Ref: "grupo_ou_usuario_fornece"."usuario_fornecedor_id" > "usuario"."id" [color: #4B82B0]
Ref: grupo_ou_usuario_fornece.modified_by > usuario.id

Table compra [headercolor: #0B4410] {
  id int [pk, increment]
  usuario_id int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  endereco_id int
  status varchar(50) [default: 'pending']
  payment_method varchar(50)
  total_amount decimal(14, 4)
  paid_at timestamp(3)
  cancelled_at timestamp(3)
  cancelled_by int

  indexes {
    (usuario_id) [name: 'idx_compra_usuario_id']
    (timestamp) [name: 'idx_compra_timestamp']
    (status) [name: 'idx_compra_status']
    (payment_method) [name: 'idx_compra_payment_method']
  }
}

Ref: compra.usuario_id > usuario.id
Ref: "compra"."endereco_id" > "endereco"."id" [color: #011B4E]
Ref: compra.cancelled_by > usuario.id

Table compra_produto [headercolor: #0B4410] {
  compra_id int [not null]
  produto_id int [not null]
  quantidade int [not null]
  preco decimal(10, 2) [not null]
  unidade varchar(50)

  indexes {
    (compra_id) [name: 'idx_compra_produto_compra_id']
    (produto_id) [name: 'idx_compra_produto_produto_id']
  }
}

Ref: "compra_produto"."compra_id" > "compra"."id" [color: #79AD51]
Ref: "compra_produto"."produto_id" > "post"."id" [color: #E4A62E]

Table pagamento_pix [headercolor: #0B4410] {
  id int [pk, increment]
  compra_id int [not null, unique]
  
  // PIX payment details
  pix_key varchar(255)
  pix_key_type varchar(20)
  qr_code_text text
  qr_code_image_url varchar(500)
  txid varchar(100) [unique]
  end_to_end_id varchar(100)
  pix_amount decimal(14, 4) [not null]
  pix_status varchar(50) [default: 'pending']
  expires_at timestamp(3)
  paid_at timestamp(3)
  
  // Split tracking (simplified - no separate table needed)
  seller_amount decimal(14, 4)
  platform_amount decimal(14, 4)
  splits jsonb [note: 'Store detailed split info: {"seller": 85.00, "platform": 15.00, "commission_percent": 15.00}']
  
  // Webhook tracking (simplified - no separate table needed)
  last_webhook_type varchar(50)
  last_webhook_payload jsonb
  last_webhook_at timestamp(3)
  webhook_count int [default: 0]
  
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]

  indexes {
    (compra_id) [name: 'idx_pagamento_pix_compra_id']
    (txid) [name: 'idx_pagamento_pix_txid']
    (pix_status) [name: 'idx_pagamento_pix_status']
  }
}

Ref: "pagamento_pix"."compra_id" > "compra"."id" [color: #79AD51]

// ============================================
// RELATIONSHIPS
// ============================================

Ref: "post"."unidade_id" > "post_unidade"."id" [color: #E4A62E]



