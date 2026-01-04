// Database Schema for dbdiagram.io
// Generated from criacao_das_tabelas.sql - 2026-01-02
// MVP Schema - Production Ready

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
}

Ref: "usuario"."password_id" > "usuario_password"."id"

Table sessao [headercolor: #126E7A] {
  id text [pk]
  usuario_id int [not null]
  token varchar(255) [not null, unique]
  expires_at timestamp(3) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  last_used_at timestamp(3)
  ip_address varchar(45)
  ip_change_count int [default: 0]
  trusted_device boolean [default: false]
  device_fingerprint text
  device_type varchar(20)
  revoked boolean [default: false]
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

Ref: tag.created_by > usuario.id
Ref: tag.banned_by > usuario.id

Table grupo [headercolor: #440F0B] {
  id int [pk, increment]
  username_slug varchar(100) [unique]
  cnpj varchar(18)
  created_by int
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  pix_key varchar(255)
  pix_key_type varchar(20)
  is_vendedor boolean [default: false]
}

Ref: grupo.created_by > usuario.id

Table funcionalidade [headercolor: #6A1B9A] {
  id int [pk, increment]
  funcionalidade varchar(100) [not null, unique]
}

Table acesso [headercolor: #7B1FA2] {
  id int [pk, increment]
  acesso varchar(50) [not null, unique]
}

Table usuario_commission [headercolor: #4B82B0] {
  id int [pk, increment]
  usuario_id int [not null]
  commission_percent decimal(5,2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by int [not null]
}

Ref: usuario_commission.usuario_id > usuario.id
Ref: usuario_commission.created_by > usuario.id

Table grupo_commission [headercolor: #440F0B] {
  id int [pk, increment]
  grupo_id int [not null]
  commission_percent decimal(5,2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by int [not null]
}

Ref: grupo_commission.grupo_id > grupo.id
Ref: grupo_commission.created_by > usuario.id

Table imagem [headercolor: #000000] {
  id int [pk, increment]
  imagem_url varchar(255) [not null]
  uploaded_by int [not null]
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  file_size bigint
  mime_type varchar(100)
  auto_description text
  ai_confidence decimal(3,2)
  approved boolean [not null, default: false]
  deleted boolean [not null, default: false]
  reason_disapproved varchar(100)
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
}

Ref: endereco.created_by > usuario.id

Table flag_reason [headercolor: #4D470F] {
  id int [pk, increment]
  reason varchar(255) [not null]
}

Table device_detail [headercolor: #126E7A] {
  id int [pk, increment]
  fingerprint_hash varchar(128)
  ip_address varchar(45)
  MAC_address varchar(17)
  user_agent text
  device_type varchar(50)
  screen_resolution varchar(20)
  screen_color_depth int
  pixel_ratio decimal(3,2)
  installed_fonts_hash varchar(64)
  webgl_renderer text
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
}

Table sessao_detail [headercolor: #126E7A] {
  id bigint [pk, increment]
  usuario_id int
  sessao_id text
  device_detail_id int
  logout_time timestamp(3)
  two_factor_attempt_id int
  login_attempt_id int
}

Ref: sessao_detail.usuario_id > usuario.id
Ref: "sessao_detail"."device_detail_id" > "device_detail"."id" [color: #24BAB1]
Ref: "sessao_detail"."two_factor_attempt_id" > "two_factor_attempt"."id" [color: #24BAB1]
Ref: "sessao_detail"."login_attempt_id" > "login_attempt"."id" [color: #24BAB1]

Table suspicious_device_activity [headercolor: #126E7A] {
  id int [pk, increment]
  device_detail_id int [not null]
  sessao_id text
  login_attempt_id bigint
  two_factor_attempt_id bigint
  password_reset_attempt_id bigint
  forbidden_user_activity_log_id bigint
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
}

Ref: "suspicious_device_activity"."device_detail_id" > "device_detail"."id" [color: #24BAB1]
Ref: "suspicious_device_activity"."sessao_id" > "sessao"."id" [color: #24BAB1]
Ref: "suspicious_device_activity"."login_attempt_id" > "login_attempt"."id" [color: #24BAB1]
Ref: "suspicious_device_activity"."two_factor_attempt_id" > "two_factor_attempt"."id" [color: #24BAB1]
Ref: "suspicious_device_activity"."password_reset_attempt_id" > "password_reset_attempt"."id" [color: #24BAB1]
Ref: "suspicious_device_activity"."forbidden_user_activity_log_id" > "user_activity_log"."id" [color: #24BAB1]

Table user_activity_log [headercolor: #126E7A] {
  id bigint [pk, increment]
  sessao_detail_id bigint
  usuario_id int
  device_detail_id bigint
  timestamp timestamp(3) [default: `CURRENT_TIMESTAMP`]
  http_method varchar(10)
  endpoint varchar(255)
  status_code int
  table_name varchar(100)
  table_id varchar(50)
}

Ref: "user_activity_log"."sessao_detail_id" > "sessao_detail"."id" [color: #24BAB1]
Ref: user_activity_log.usuario_id > usuario.id
Ref: "user_activity_log"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table produto_tipo [headercolor: #2E7D32] {
  id int [pk, increment]
  tipo varchar(100) [not null, unique]
  modified_by int [not null]
  modified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  modification_type varchar(20) [not null]
}

Ref: produto_tipo.modified_by > usuario.id

Table produto_categoria [headercolor: #2E7D32] {
  id int [pk, increment]
  categoria varchar(100) [not null, unique]
  produto_id int
  modified_by int [not null]
  modified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  modification_type varchar(20) [not null]
}

Ref: produto_categoria.produto_id > produto.id
Ref: produto_categoria.modified_by > usuario.id

Table especie_crioula [headercolor: #808080] {
  id int [pk, increment]
  nome_cientifico varchar(255)
  genero varchar(100)
  familia varchar(100)
}

Table produto [headercolor: #2E7D32] {
  id int [pk, increment]
  usuario_produtor_id int
  grupo_produtor_id int
  tipo_id int [not null]
  especie_crioula_id int
  certificado boolean
  nao_certificado boolean
  ingrediente_nao_organico boolean
  modified_by int [not null]
  modified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [default: false]
}

Ref: produto.usuario_produtor_id > usuario.id
Ref: produto.grupo_produtor_id > grupo.id
Ref: produto.tipo_id > produto_tipo.id
Ref: produto.especie_crioula_id > especie_crioula.id
Ref: produto.modified_by > usuario.id

Table produto_nome [headercolor: #2E7D32] {
  id int [pk, increment]
  produto_id int [not null]
  nome varchar(255) [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: produto_nome.produto_id > produto.id
Ref: produto_nome.modified_by > usuario.id

Table produto_imagem [headercolor: #2E7D32] {
  id int [pk, increment]
  produto_id int [not null]
  imagem_id int [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: false]
}

Ref: produto_imagem.produto_id > produto.id
Ref: produto_imagem.imagem_id > imagem.id
Ref: produto_imagem.modified_by > usuario.id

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

Ref: post.produto_id > produto.id
Ref: post.usuario_fornecedor_id > usuario.id
Ref: post.grupo_vendedor_id > grupo.id
Ref: post.usuario_vendedor_id > usuario.id
Ref: post.grupo_fornecedor_id > grupo.id
Ref: "post"."flag_reason_id" > "flag_reason"."id" [color: #E4A62E]
Ref: post.modified_by > usuario.id
Ref: "post"."unidade_id" > "post_unidade"."id" [color: #E4A62E]

Table usuario_nome [headercolor: #4B82B0] {
  usuario_id int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  nome varchar(255) [not null]
}

Ref: usuario_nome.usuario_id > usuario.id

Table grupo_nome [headercolor: #440F0B] {
  grupo_id int [not null]
  nome varchar(255) [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: grupo_nome.grupo_id > grupo.id
Ref: grupo_nome.modified_by > usuario.id

Table grupo_descricao [headercolor: #440F0B] {
  grupo_id int [not null]
  descricao text [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: grupo_descricao.grupo_id > grupo.id
Ref: grupo_descricao.modified_by > usuario.id

Table login_attempt [headercolor: #126E7A] {
  id bigint [pk, increment]
  usuario_id int [not null]
  device_detail_id int
  success boolean [not null]
  attempt_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  failure_reason varchar(255)
}

Ref: login_attempt.usuario_id > usuario.id
Ref: login_attempt.device_detail_id > device_detail.id

Table weekly_user_security_profile [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  week_start_date date [not null]
  week_end_date date [not null]
  last_successful_login_id bigint
  last_failed_login_id bigint
  failed_login_count int [default: 0]
  last_successful_two_factor_attempt_id bigint
  last_failed_two_factor_attempt_id bigint
  failed_two_factor_attempt_count int [default: 0]
  last_successful_password_reset_attempt_id bigint
  last_failed_password_reset_attempt_id bigint
  failed_password_reset_attempt_count int [default: 0]
  last_forbidden_user_activity_log_id bigint
  forbidden_user_activity_count int [default: 0]
  last_usuario_lockout_id int
  usuario_lockout_count int [default: 0]
  suspicious_activity_detected boolean [default: false]
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (usuario_id, week_start_date) [unique]
  }
}

Ref: weekly_user_security_profile.usuario_id > usuario.id
Ref: "weekly_user_security_profile"."last_successful_login_id" > "login_attempt"."id" [color: #24BAB1]
Ref: "weekly_user_security_profile"."last_failed_login_id" > "login_attempt"."id" [color: #24BAB1]
Ref: "weekly_user_security_profile"."last_successful_two_factor_attempt_id" > "two_factor_attempt"."id" [color: #24BAB1]
Ref: "weekly_user_security_profile"."last_failed_two_factor_attempt_id" > "two_factor_attempt"."id" [color: #24BAB1]
Ref: "weekly_user_security_profile"."last_successful_password_reset_attempt_id" > "password_reset_attempt"."id" [color: #24BAB1]
Ref: "weekly_user_security_profile"."last_failed_password_reset_attempt_id" > "password_reset_attempt"."id" [color: #24BAB1]
Ref: "weekly_user_security_profile"."last_forbidden_user_activity_log_id" > "user_activity_log"."id" [color: #24BAB1]
Ref: "weekly_user_security_profile"."last_usuario_lockout_id" > "usuario_lockout"."id" [color: #24BAB1]

Table usuario_lockout [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  locked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  lockout_until timestamp(3) [not null]
  failed_attempts_count int
  device_detail_id int
}

Ref: usuario_lockout.usuario_id > usuario.id
Ref: "usuario_lockout"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table two_factor_attempt [headercolor: #126E7A] {
  id bigint [pk, increment]
  usuario_id int [not null]
  device_detail_id int
  attempt_type varchar(20) [not null]
  success boolean [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: two_factor_attempt.usuario_id > usuario.id
Ref: "two_factor_attempt"."device_detail_id" > "device_detail"."id" [color: #24BAB1]

Table password_reset_token [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  token_hash varchar(128) [not null, unique]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  revoked boolean [default: false]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: password_reset_token.usuario_id > usuario.id

Table password_reset_attempt [headercolor: #126E7A] {
  id int [pk, increment]
  usuario_id int [not null]
  device_detail_asking_id int
  device_detail_confirmation_id int
  success boolean [not null]
  attempt_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: password_reset_attempt.usuario_id > usuario.id
Ref: "password_reset_attempt"."device_detail_asking_id" > "device_detail"."id" [color: #24BAB1]
Ref: "password_reset_attempt"."device_detail_confirmation_id" > "device_detail"."id" [color: #24BAB1]

Table usuario_password [headercolor: #4B82B0] {
  id int [pk, increment]
  usuario_id int [not null]
  senha_hash varchar(128) [not null]
  ip_address varchar(45)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: usuario_password.usuario_id > usuario.id

Table post_descricao [headercolor: #4D470F] {
  id int [pk, increment]
  post_id int [not null]
  descricao text [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: "post_descricao"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_descricao.modified_by > usuario.id

Table post_nome [headercolor: #4D470F] {
  id int [pk, increment]
  post_id int [not null]
  nome varchar(255) [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: "post_nome"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_nome.modified_by > usuario.id

Table post_preco_final [headercolor: #4D470F] {
  id int [pk, increment]
  post_id int [not null]
  preco_final decimal(14,4) [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: "post_preco_final"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_preco_final.modified_by > usuario.id

Table post_preco_produtor [headercolor: #4D470F] {
  id int [pk, increment]
  post_id int [not null]
  preco_produtor decimal(14,4) [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: "post_preco_produtor"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_preco_produtor.modified_by > usuario.id

Table post_tag [headercolor: #4D470F] {
  id int [pk, increment]
  post_id int [not null]
  tag_id int [not null]
  tagged_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: "post_tag"."post_id" > "post"."id" [color: #E4A62E]
Ref: "post_tag"."tag_id" > "tag"."id" [color: #E4A62E]
Ref: post_tag.tagged_by > usuario.id

Table usuario_endereco [headercolor: #4B82B0] {
  id int [pk, increment]
  usuario_id int [not null]
  endereco_id int [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: usuario_endereco.usuario_id > usuario.id
Ref: usuario_endereco.endereco_id > endereco.id
Ref: usuario_endereco.modified_by > usuario.id

Table grupo_endereco [headercolor: #440F0B] {
  id int [pk, increment]
  grupo_id int [not null]
  endereco_id int [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: grupo_endereco.grupo_id > grupo.id
Ref: grupo_endereco.endereco_id > endereco.id
Ref: grupo_endereco.modified_by > usuario.id

Table usuario_imagem [headercolor: #4B82B0] {
  usuario_id int [not null]
  imagem_id int [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: false]
}

Ref: usuario_imagem.usuario_id > usuario.id
Ref: usuario_imagem.imagem_id > imagem.id
Ref: usuario_imagem.modified_by > usuario.id

Table post_imagem [headercolor: #4D470F] {
  id int [pk, increment]
  post_id int [not null]
  imagem_id int [not null]
  modified_by int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: false]
}

Ref: "post_imagem"."post_id" > "post"."id" [color: #E4A62E]
Ref: post_imagem.imagem_id > imagem.id
Ref: post_imagem.modified_by > usuario.id

Table grupo_imagem [headercolor: #440F0B] {
  grupo_id int [not null]
  imagem_id int [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: grupo_imagem.grupo_id > grupo.id
Ref: grupo_imagem.imagem_id > imagem.id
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
}

Ref: grupo_usuario_funcionalidade_acesso.grupo_id > grupo.id
Ref: grupo_usuario_funcionalidade_acesso.usuario_id > usuario.id
Ref: "grupo_usuario_funcionalidade_acesso"."funcionalidade_id" > "funcionalidade"."id" [color: #DE65C3]
Ref: "grupo_usuario_funcionalidade_acesso"."acesso_id" > "acesso"."id" [color: #DE65C3]
Ref: grupo_usuario_funcionalidade_acesso.modified_by > usuario.id

Table usuario_funcionalidade_acesso [headercolor: #4B82B0] {
  id int [pk, increment]
  usuario_id int [not null]
  funcionalidade_id int [not null]
  acesso_id int [not null]
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: usuario_funcionalidade_acesso.usuario_id > usuario.id
Ref: "usuario_funcionalidade_acesso"."funcionalidade_id" > "funcionalidade"."id" [color: #DE65C3]
Ref: "usuario_funcionalidade_acesso"."acesso_id" > "acesso"."id" [color: #DE65C3]
Ref: usuario_funcionalidade_acesso.modified_by > usuario.id

Table grupo_ou_usuario_fornece [headercolor: #440F0B] {
  grupo_vendedor_id int [not null]
  grupo_fornecedor_id int
  usuario_fornecedor_id int
  modified_by int [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Ref: grupo_ou_usuario_fornece.grupo_vendedor_id > grupo.id
Ref: grupo_ou_usuario_fornece.grupo_fornecedor_id > grupo.id
Ref: grupo_ou_usuario_fornece.usuario_fornecedor_id > usuario.id
Ref: grupo_ou_usuario_fornece.modified_by > usuario.id

Table compra [headercolor: #990D0D] {
  id int [pk, increment]
  usuario_id int [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  endereco_id int
  status varchar(50) [default: 'pending']
  payment_method varchar(50)
  total_amount decimal(14,4)
  paid_at timestamp(3)
  cancelled_at timestamp(3)
  cancelled_by int
  separado_por int
  separado_at timestamp(3)
  conferido_por int
  conferido_at timestamp(3)
  entregue_por int
}

Ref: compra.usuario_id > usuario.id
Ref: compra.endereco_id > endereco.id
Ref: compra.cancelled_by > usuario.id
Ref: compra.separado_por > usuario.id
Ref: compra.conferido_por > usuario.id
Ref: compra.entregue_por > usuario.id

Table compra_produto [headercolor: #990D0D] {
  compra_id int [not null]
  produto_id int [not null]
  quantidade int [not null]
  preco decimal(14,4) [not null]
  unidade varchar(50)
}

Ref: "compra_produto"."compra_id" > "compra"."id" [color: #CA4242]
Ref: "compra_produto"."produto_id" > "post"."id" [color: #E4A62E]

Table pagamento_pix [headercolor: #990D0D] {
  id int [pk, increment]
  compra_id int [not null, unique]
  pix_key varchar(255)
  pix_key_type varchar(20)
  qr_code_text text
  qr_code_image_url varchar(500)
  txid varchar(100) [unique]
  end_to_end_id varchar(100)
  pix_amount decimal(14,4) [not null]
  pix_status varchar(50) [default: 'pending']
  expires_at timestamp(3)
  paid_at timestamp(3)
  seller_amount decimal(14,4)
  platform_amount decimal(14,4)
  splits jsonb
  last_webhook_type varchar(50)
  last_webhook_payload jsonb
  last_webhook_at timestamp(3)
  webhook_count int [default: 0]
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
}

Ref: "pagamento_pix"."compra_id" > "compra"."id" [color: #CA4242]

Note note_1767398945419 {
''
}


