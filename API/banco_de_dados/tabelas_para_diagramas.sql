// Database Schema for dbdiagram.io
// Gerado do banco vivo (ecde_db) por scripts/gerar-tabelas-para-diagramas.py — o banco é conferido
// contra criacao_das_tabelas.sql por scripts/check-schema-sql.sh, então isto é o canônico em DBML.
// Full UUID Schema - Auto-generated — 2026-12-22

Table usuario [headercolor: #4B82B0, note: 'CHECK: (username_slug IS NULL) OR ((username_slug ~ \'^[a-z0-9-]+$\') AND (length(username_slug) >= 2)); perfil_fiscal IN (\'nao_contribuinte\', \'mei_dispensado_pf\', \'produtor_ie\', \'obrigado_sempre\'); (horario_pedidos_inicio IS NULL) OR (horario_pedidos_inicio ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_pedidos_fim IS NULL) OR (horario_pedidos_fim ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_pedidos_dias IS NULL) OR (horario_pedidos_dias ~ \'^[0-6](,[0-6]){0,6}$\'); (horario_entregas_inicio IS NULL) OR (horario_entregas_inicio ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_entregas_fim IS NULL) OR (horario_entregas_fim ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_entregas_dias IS NULL) OR (horario_entregas_dias ~ \'^[0-6](,[0-6]){0,6}$\'); (horario_pedidos_inicio IS NULL) = (horario_pedidos_fim IS NULL); (horario_entregas_inicio IS NULL) = (horario_entregas_fim IS NULL)'] {
  id uuid [pk]
  username_slug varchar(100) [unique, note: 'URL-safe username slug: lowercase letters, numbers, and hyphens only. Min length 2 characters.']
  cpf varchar(14)
  genero varchar(20)
  data_de_nascimento date
  email varchar(100) [not null, unique]
  email_validado boolean [not null, default: false]
  website varchar(255)
  pix_key varchar(255)
  pix_key_type varchar(20)
  cnpj varchar(18) [note: 'Cadastro fiscal ("qual destes você tem?"). Único parcial uq_usuario_cnpj.']
  razao_social varchar(120)
  mei boolean [note: 'CNPJ é MEI → perfil mei_dispensado_pf']
  inscricao_estadual varchar(20) [note: 'IE de produtor rural (sem CNPJ → produtor_ie). Único parcial com a UF.']
  inscricao_estadual_uf char(2)
  perfil_fiscal varchar(24) [not null, default: 'nao_contribuinte', note: 'DERIVADO pelo FiscalService: nao_contribuinte | mei_dispensado_pf | produtor_ie | obrigado_sempre. Decide a trava da nota no pedido.']
  perfil_fiscal_em timestamp(3) [note: 'NULL = ainda não respondeu o cadastro fiscal (grace).']
  entrega_local_valor decimal(14,2) [note: 'Taxa fixa da entrega local feita pelo vendedor (0 = grátis; NULL = não oferece). Sem default: nasce NULL.']
  envio_correios boolean [not null, default: false, note: 'Vendedor aceita despachar pelos Correios (só produtos enviavel_correios).']
  retirada_local boolean [not null, default: false]
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  banned_motivo text
  compra_bloqueada_em timestamp(3) [note: 'D56: quarentena de compra (não fecha pedido novo). NULL = livre. compra_bloqueada_por NULL = sistema.']
  compra_bloqueada_por uuid [ref: > usuario.id]
  compra_bloqueada_motivo text
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  exclusao_solicitada_em timestamp(3)
  conta_anterior_id uuid [ref: > usuario.id]
  conta_anterior_vinculada_em timestamp(3)
  conta_anterior_vinculada_por uuid [ref: > usuario.id]
  two_factor_secret varchar(255)
  two_factor_backup_codes text
  two_factor_used_backup_codes text
  two_factor_recovery_token varchar(64)
  two_factor_recovery_expires timestamp(3)
  perfil_publico boolean [not null, default: false, note: 'Opt-in public storefront. When true, /u/<slug> is viewable by logged-out visitors.']
  perfil_mostra_grupos boolean [not null, default: false, note: 'Opt-in: /u/<slug> lista os anúncios feitos pelo grupo e os grupos da pessoa. Sem ele, só anúncios pessoais e nenhum grupo.']
  horario_pedidos_inicio varchar(5) [note: 'HH:MM. With _fim/_dias, the window in which the seller accepts orders — listings only show in the feirinha inside it. All null = always visible.']
  horario_pedidos_fim varchar(5) [note: 'HH:MM. Set/cleared together with _inicio.']
  horario_pedidos_dias varchar(13) [note: 'CSV of weekday numbers 0-6 (0 = domingo), ascending. Null = every day.']
  horario_entregas_inicio varchar(5) [note: 'HH:MM. Informational delivery window shown on the profile header.']
  horario_entregas_fim varchar(5) [note: 'HH:MM. Set/cleared together with _inicio.']
  horario_entregas_dias varchar(13) [note: 'CSV of weekday numbers 0-6 (0 = domingo), ascending. Null = every day.']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  entrega_local_km_valor decimal(10,2)
  anuncios_viajam boolean [not null, default: true]
  despacho_com_seguro boolean [not null, default: true]
  two_factor_ultimo_passo int
  indexes {
    exclusao_solicitada_em [name: 'idx_usuario_exclusao_pendente', note: 'Parcial: WHERE (exclusao_solicitada_em IS NOT NULL) AND (deleted = false)']
    cnpj [unique, name: 'uq_usuario_cnpj', note: 'Parcial: WHERE cnpj IS NOT NULL']
    conta_anterior_id [unique, name: 'uq_usuario_conta_anterior', note: 'Parcial: WHERE conta_anterior_id IS NOT NULL']
    cpf [unique, name: 'uq_usuario_cpf', note: 'Parcial: WHERE cpf IS NOT NULL']
    (inscricao_estadual_uf, inscricao_estadual) [unique, name: 'uq_usuario_ie', note: 'Parcial: WHERE inscricao_estadual IS NOT NULL']
  }
}

Table usuario_social_profile [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  social_profile varchar(255) [not null]
  on_display boolean [not null, default: true]
  publico boolean [not null, default: false, note: '"Visible on the person\'s public profile when TRUE."']
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    usuario_id [name: 'idx_usuario_social_profile_usuario_id_fk']
  }
}

Table usuario_whatsapp [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  whatsapp_number varchar(30) [not null]
  on_display boolean [not null, default: true]
  publico boolean [not null, default: false]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    usuario_id [name: 'idx_usuario_whatsapp_usuario_id_fk']
  }
}

Table usuario_bio [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  bio text [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (usuario_id, created_at) [name: 'idx_usuario_bio_usuario_id_fk', note: 'ordem: created_at DESC']
  }
}

Table sessao [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  token varchar(255) [not null, unique]
  token_lookup char(64) [note: 'SHA-256 do token apimentado — chave de BUSCA (não o segredo) para achar a sessão candidata sem argon2.verify em todas. NULL = sessão antiga (caminho lento).']
  expires_at timestamp(3) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  last_used_at timestamp(3)
  ip_address varchar(45)
  ip_change_count int [not null, default: 0]
  trusted_device boolean [not null, default: false]
  device_detail_id uuid [ref: > device_detail.id]
  device_type varchar(20)
  revoked boolean [not null, default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  revoked_reason varchar(100)
  indexes {
    expires_at [name: 'idx_sessao_expires', note: 'ordem: expires_at DESC']
    token_lookup [name: 'idx_sessao_token_lookup', note: 'Parcial: WHERE token_lookup IS NOT NULL']
    (usuario_id, revoked) [name: 'idx_sessao_usuario_revoked']
    device_detail_id [name: 'sessao_device_idx']
    revoked_at [name: 'sessao_revoked_at_idx', note: 'ordem: revoked_at DESC']
  }
}

Table grupo [headercolor: #9B59B6, note: 'CHECK: perfil_fiscal IN (\'nao_contribuinte\', \'mei_dispensado_pf\', \'produtor_ie\', \'obrigado_sempre\'); (horario_pedidos_inicio IS NULL) OR (horario_pedidos_inicio ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_pedidos_fim IS NULL) OR (horario_pedidos_fim ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_pedidos_dias IS NULL) OR (horario_pedidos_dias ~ \'^[0-6](,[0-6]){0,6}$\'); (horario_entregas_inicio IS NULL) OR (horario_entregas_inicio ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_entregas_fim IS NULL) OR (horario_entregas_fim ~ \'^([01][0-9]|2[0-3]):[0-5][0-9]$\'); (horario_entregas_dias IS NULL) OR (horario_entregas_dias ~ \'^[0-6](,[0-6]){0,6}$\'); (horario_pedidos_inicio IS NULL) = (horario_pedidos_fim IS NULL); (horario_entregas_inicio IS NULL) = (horario_entregas_fim IS NULL); repasse_ciclo IN (\'semanal\', \'mensal\', \'nenhum\'); ((repasse_ciclo IS NULL) AND (repasse_dia IS NULL)) OR ((repasse_ciclo = \'nenhum\') AND (repasse_dia IS NULL)) OR ((repasse_ciclo = \'semanal\') AND ((repasse_dia >= 0) AND (repasse_dia <= 6))) OR ((repasse_ciclo = \'mensal\') AND ((repasse_dia >= 1) AND (repasse_dia <= 28)))'] {
  id uuid [pk]
  username_slug varchar(100) [unique]
  cnpj varchar(18)
  razao_social varchar(120) [note: 'Cadastro fiscal do grupo — mesma semântica do usuario. Compra em nome do grupo exige cnpj.']
  mei boolean
  inscricao_estadual varchar(20)
  inscricao_estadual_uf char(2)
  perfil_fiscal varchar(24) [not null, default: 'nao_contribuinte', note: 'DERIVADO: venda grupo-branded usa o perfil do grupo.']
  perfil_fiscal_em timestamp(3)
  created_by uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  pix_key varchar(255)
  pix_key_type varchar(20)
  entrega_local_valor decimal(14,2) [note: 'Taxa fixa da entrega local do grupo (0 = grátis; NULL = não oferece). Sem default: nasce NULL.']
  envio_correios boolean [not null, default: false, note: 'Grupo aceita despachar pelos Correios.']
  retirada_local boolean [not null, default: false]
  is_vendedor boolean [not null, default: false]
  perfil_publico boolean [not null, default: true]
  horario_pedidos_inicio varchar(5) [note: 'HH:MM. With _fim/_dias, the window in which the grupo accepts orders — its listings only show in the feirinha inside it. All null = always visible.']
  horario_pedidos_fim varchar(5) [note: 'HH:MM. Set/cleared together with _inicio.']
  horario_pedidos_dias varchar(13) [note: 'CSV of weekday numbers 0-6 (0 = domingo), ascending. Null = every day.']
  horario_entregas_inicio varchar(5) [note: 'HH:MM. Informational delivery window shown on the profile header.']
  horario_entregas_fim varchar(5) [note: 'HH:MM. Set/cleared together with _inicio.']
  horario_entregas_dias varchar(13) [note: 'CSV of weekday numbers 0-6 (0 = domingo), ascending. Null = every day.']
  repasse_ciclo varchar(10)
  repasse_dia smallint
  suspenso_em timestamp(3)
  suspenso_por uuid [ref: > usuario.id]
  suspenso_motivo text
  entrega_local_km_valor decimal(10,2)
  anuncios_viajam boolean [not null, default: true]
  despacho_com_seguro boolean [not null, default: true]
  indexes {
    suspenso_em [name: 'idx_grupo_suspenso', note: 'Parcial: WHERE suspenso_em IS NOT NULL']
    cnpj [unique, name: 'uq_grupo_cnpj', note: 'Parcial: WHERE cnpj IS NOT NULL']
    (inscricao_estadual_uf, inscricao_estadual) [unique, name: 'uq_grupo_ie', note: 'Parcial: WHERE inscricao_estadual IS NOT NULL']
  }
}

Table grupo_commission [headercolor: #9B59B6, note: 'Histórico append-only do percentual de comissão do grupo: a última linha por created_at vale. commission_percent = parte do GRUPO numa venda grupo-branded; 100 − x = parte do produtor.'] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  commission_percent decimal(5,2) [not null, note: '0.00–100.00 — parte do grupo; o restante vai ao produtor']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by uuid [not null, ref: > usuario.id]
}

Table grupo_username_slug [headercolor: #9B59B6, note: 'Histórico append-only do @ do grupo (auditoria: quem era @x em tal data; por quais @ o grupo passou). — CHECK: origem IN (\'criacao\', \'alteracao\', \'backfill\')'] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  username_slug varchar(100) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  origem varchar(20) [not null, default: 'alteracao', note: 'criacao | alteracao | backfill']
  registrado_por uuid [ref: > usuario.id]
  indexes {
    (grupo_id, timestamp) [name: 'idx_grupo_username_slug_grupo', note: 'ordem: "timestamp" DESC']
    (username_slug, timestamp) [name: 'idx_grupo_username_slug_slug', note: 'ordem: "timestamp" DESC']
  }
}

Table grupo_nome [headercolor: #9B59B6] {
  grupo_id uuid [not null, ref: > grupo.id]
  nome varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (grupo_id, created_by, created_at) [pk]
  }
}

Table grupo_bio [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  bio text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (grupo_id, created_at) [name: 'idx_grupo_bio_grupo_id_fk', note: 'ordem: created_at DESC']
  }
}

Table grupo_endereco [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  endereco_id uuid [not null, ref: > endereco.id]
  publico boolean [not null, default: false]
  principal boolean [not null, default: false]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_at timestamp(3)
  deleted_by uuid [ref: > usuario.id]
  indexes {
    grupo_id [name: 'idx_grupo_endereco_grupo_id_fk']
  }
}

Table grupo_imagem [headercolor: #9B59B6] {
  grupo_id uuid [not null, ref: > grupo.id]
  imagem_id uuid [not null, ref: > imagem.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_at timestamp(3)
  deleted_by uuid [ref: > usuario.id]
  indexes {
    (grupo_id, imagem_id, created_at) [pk]
  }
}

Table grupo_usuario_funcionalidade_acesso [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  usuario_id uuid [not null, ref: > usuario.id]
  funcionalidade_id uuid [not null, ref: > funcionalidade.id]
  acesso_id uuid [not null, ref: > acesso.id]
  granted_by uuid [not null, ref: > usuario.id]
  granted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  accepted_at timestamp(3) [default: `CURRENT_TIMESTAMP`, note: 'NULL = pending invitation awaiting the invitee; set = active grant.']
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    usuario_id [name: 'idx_grupo_usuario_funcionalidade_acesso_usuario_id_fk']
    (grupo_id, usuario_id, funcionalidade_id, acesso_id) [unique, name: 'uq_grupo_grant_ativo', note: 'Parcial: WHERE deleted_at IS NULL']
  }
}

Table grupo_pessoa [headercolor: #9B59B6, note: 'D42 (2026-09-03): pessoa que produz/vende pelo grupo. Gestora cadastra pelo nome; conta opcional (usuario_id), vinculável depois. NÃO confere permissão. Alvo de responsavel_pessoa_id e favorecido de repasse. Membros com conta ganham linha vinculada ao serem listados.'] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  usuario_id uuid [ref: > usuario.id, note: 'Conta vinculada à pessoa (opcional). NULL = pessoa sem conta, gerida pela gestora.']
  nome varchar(120) [not null]
  pix_key varchar(255) [note: 'Chave Pix de quem não tem conta (dado mínimo, LGPD)']
  produtora_autorizada boolean [not null, default: false, note: 'Pode ser vinculada como produtora de um anúncio (marcado por quem gerencia). Sem isso, não entra como responsável de produto à venda.']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    grupo_id [name: 'idx_grupo_pessoa_grupo', note: 'Parcial: WHERE deleted_at IS NULL']
    usuario_id [name: 'idx_grupo_pessoa_usuario_id_fk']
    (grupo_id, usuario_id) [unique, name: 'uq_grupo_pessoa_usuario', note: 'Parcial: WHERE (usuario_id IS NOT NULL) AND (deleted_at IS NULL)']
  }
}

Table grupo_pessoa_pix_historico [headercolor: #9B59B6, note: 'Trilha de auditoria da chave Pix de uma pessoa do grupo: cada troca, quem registrou e quando.'] {
  id uuid [pk]
  pessoa_id uuid [not null, ref: > grupo_pessoa.id]
  pix_key varchar(255) [note: 'NULL = chave removida nesta troca']
  registrado_por uuid [ref: > usuario.id]
  registrado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (pessoa_id, registrado_em) [name: 'idx_grupo_pessoa_pix_historico_pessoa', note: 'ordem: registrado_em DESC']
  }
}

Table grupo_ou_usuario_fornece [headercolor: #9B59B6, note: 'Quem fornece um anúncio (grupo ou usuário). Reformada 2026-08-30 para casar com o modelo Prisma.'] {
  id uuid [pk]
  grupo_fornecedor_id uuid [ref: > grupo.id]
  usuario_fornecedor_id uuid [ref: > usuario.id]
  produto_id uuid [not null, ref: > produto_venda.id]
  modification_type varchar(20) [not null]
  modified_by uuid [ref: > usuario.id]
  modified_at timestamp(3)
  indexes {
    produto_id [name: 'idx_grupo_ou_usuario_fornece_produto_id_fk']
  }
}

Table grupo_whatsapp [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  whatsapp_number varchar(30) [not null]
  on_display boolean [not null, default: true]
  publico boolean [not null, default: false]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    grupo_id [name: 'idx_grupo_whatsapp_grupo_id_fk']
  }
}

Table atividade_financeira_imagem [headercolor: #16A085] {
  id uuid [pk]
  atividade_financeira_id uuid [not null, ref: > atividade_financeira.id]
  imagem_id uuid [not null, ref: > imagem.id]
  principal boolean [not null, default: false]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    atividade_financeira_id [name: 'idx_atividade_financeira_imagem_atividade']
  }
}

Table grupo_social_profile [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  social_profile varchar(255) [not null]
  publico boolean [not null, default: false]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    grupo_id [name: 'idx_grupo_social_profile_grupo_id_fk']
  }
}

Table funcionalidade [headercolor: #6A1B9A] {
  id uuid [pk]
  funcionalidade varchar(100) [not null, unique, note: 'Seeded: producao | pessoas | produtos | financeiro | perfil | seguranca | compliance | moderacao | revisor_botanico | entrega_local | entrega_correios | entrega_retirada | compras. Concedíveis em GRUPO (GRUPO_GRANT_MATRIX): producao, produtos, financeiro, perfil, entrega_*, compras (visualizar = ver compras do grupo; gerenciar = comprar em nome do grupo e agir no pedido) — pessoas e as de plataforma não. As entrega_* (uma por frete_metodo da compra) autorizam o hand-off das entregas do grupo daquele método.']
}

Table acesso [headercolor: #7B1FA2] {
  id uuid [pk]
  acesso varchar(50) [not null, unique, note: 'Seeded: visualizar | gerenciar | aprovar | entregar. Válidos por funcionalidade: producao/financeiro → visualizar,gerenciar; produtos → +aprovar (só um grant aprovar aprova — gerenciar não implica); perfil → só gerenciar (super-grant, concedido/removido só pelo criador); entrega_* → entregar,gerenciar (gerenciar implica entregar e abre o histórico).']
}

Table usuario_commission [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  commission_percent decimal(5,2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by uuid [not null, ref: > usuario.id]
}

Table imagem [headercolor: #000000] {
  id uuid [pk]
  imagem_url varchar(500) [not null]
  video_url text [note: 'Optional YouTube link; when set this row is a video (imagem_url = thumbnail).']
  uploaded_by uuid [not null, ref: > usuario.id]
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  file_size bigint
  mime_type varchar(100)
  auto_description text
  ai_confidence decimal(3,2)
  approved boolean [not null, default: false]
  deleted boolean [not null, default: false]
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
  horario varchar(255)
  latitude decimal(10,8)
  longitude decimal(11,8)
  created_by uuid [not null, ref: > usuario.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table clima [headercolor: #e84393, note: 'Köppen-Geiger climate classifications. Seeded reference table; not user-editable.'] {
  id uuid [pk]
  koppen_code varchar(5) [not null, unique, note: 'Standard Köppen-Geiger code: Af, Am, Aw, BWh, BSh, Cfa, Cwa, Dfa, ET, EF, etc.']
  koppen_label varchar(100) [not null]
  descricao_pt text
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table solo [headercolor: #e84393, note: 'SiBCS (EMBRAPA) soil classifications. Seeded with the 13 main orders; admins may extend with sub-orders.'] {
  id uuid [pk]
  sibcs_code varchar(20) [unique, note: 'EMBRAPA SiBCS code (1-letter for orders, 2 letters for sub-orders).']
  sibcs_label varchar(255) [not null]
  descricao_pt text
  zarc_solo_tipo smallint [note: 'ZARC textural class this soil maps to: 1=arenoso, 2=médio, 3=argiloso. NULL when unmapped — ZARC groups by texture, not SiBCS order.']
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table clima_lookup_cache [headercolor: #e84393, note: 'Optional cache of (lat, lon) -> clima_id at ~1km grid. The in-process raster lookup is fast; this just lets queries join without recomputing.'] {
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  clima_id uuid [not null, ref: > clima.id]
  looked_up_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (lat_rounded, lon_rounded) [pk]
  }
}

Table solo_lookup_cache [headercolor: #e84393, note: 'Cache of (lat, lon) -> solo_id from PronaSolos. Avoids redundant HTTP calls for the same coordinate cell.'] {
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  solo_id uuid [not null, ref: > solo.id]
  source varchar(20) [not null, default: 'pronasolos', note: 'Origin of the cached classification: pronasolos, manual, etc.']
  looked_up_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (lat_rounded, lon_rounded) [pk]
  }
}

Table solo_deteccao [headercolor: #16A085, note: 'Audit log of PronaSolos soil-detection lookups (EMBRAPA GeoServer WFS point queries).'] {
  id uuid [pk]
  latitude decimal(10,8) [not null]
  longitude decimal(11,8) [not null]
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  pronasolos_simbolos varchar(50)
  pronasolos_ordem varchar(100)
  pronasolos_subordem varchar(100)
  pronasolos_grande_grupo varchar(100)
  pronasolos_classe_dom varchar(255)
  pronasolos_leg_desc text
  resposta_bruta jsonb [note: 'Full raw "properties" object of the matched PronaSolos feature (all components: comp1..3, ordem2..3, etc.).']
  solo_id uuid [ref: > solo.id, note: 'Resolved `solo` reference row; NULL unless status = sucesso.']
  status varchar(20) [not null, note: 'sucesso | sem_dados (point outside coverage) | sem_correspondencia (polygon found but ordem maps to no solo row) | erro (WFS/network failure)']
  erro_mensagem text
  http_status int
  wfs_layer varchar(120) [not null, default: 'geonode:brasil_solos_5m_20201104']
  source varchar(20) [not null, default: 'pronasolos']
  detected_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    detected_at [name: 'idx_solo_deteccao_detected_at']
    (lat_rounded, lon_rounded) [name: 'idx_solo_deteccao_lat_lon']
    solo_id [name: 'idx_solo_deteccao_solo_id']
  }
}

Table clima_previsao_cache [headercolor: #e84393, note: 'Cache of EMBRAPA ClimAPI weather forecast (short-range GFS, +/-10 days). Ephemeral; refreshed once expired. Grid rounded to ~0.1 deg (ClimAPI native grid is ~25 km).'] {
  lat_rounded decimal(4,1) [not null]
  lon_rounded decimal(5,1) [not null]
  data_execucao date [not null, note: 'GFS model run date the cached forecast was generated from.']
  previsao jsonb [not null, note: 'Assembled ClimAPI forecast payload: per-variable time series.']
  source varchar(20) [not null, default: 'climapi']
  fetched_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  expires_at timestamp(3) [not null, note: 'ClimAPI refreshes every ~6h; row is stale after this']
  indexes {
    (lat_rounded, lon_rounded) [pk]
    expires_at [name: 'idx_clima_previsao_cache_expires_at']
  }
}

Table observacao_localizacao [headercolor: #16A085, note: 'Geographic context of a produção (atividade.localizacao_id). One row per observation; clima/solo are derived from coords.'] {
  id uuid [pk]
  city varchar(100)
  state varchar(100)
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8)
  longitude decimal(11,8)
  clima_id uuid [ref: > clima.id]
  solo_id uuid [ref: > solo.id]
  solo_source varchar(20) [note: 'Origin of solo_id: pronasolos | user | expert | unknown']
  solo_deteccao_id uuid [ref: > solo_deteccao.id, note: 'The PronaSolos detection (solo_deteccao) that produced solo_id; NULL for manual/expert overrides.']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    clima_id [name: 'idx_observacao_localizacao_clima_id']
    (latitude, longitude) [name: 'idx_observacao_localizacao_lat_lon']
    solo_deteccao_id [name: 'idx_observacao_localizacao_solo_deteccao_id']
    solo_id [name: 'idx_observacao_localizacao_solo_id']
  }
}

Table municipio_lookup_cache [headercolor: #16A085, note: 'Cache of (lat, lon) -> IBGE município. Avoids repeat reverse-geocode HTTP for the same coordinate cell; required because ZARC keys on município, not coordinates.'] {
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  municipio_ibge varchar(7) [not null, note: 'IBGE geocódigo (municipio.geocodigo)']
  municipio_nome varchar(120)
  uf varchar(2) [not null]
  looked_up_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (lat_rounded, lon_rounded) [pk]
  }
}

Table zarc_recomendacao [headercolor: #16A085, note: 'Official ZARC planting windows (MAPA/Embrapa). Reference data; populated by the open-data importer. One row per crop/município/soil/cycle/manejo/safra/risk level.'] {
  id uuid [pk]
  zarc_crop_code varchar(60) [not null]
  cultura_nome varchar(120) [note: 'Human-readable crop name, e.g. "Milho 1ª Safra"']
  municipio_ibge varchar(7) [not null, note: 'IBGE geocódigo (municipio.geocodigo)']
  uf varchar(2) [not null]
  solo_tipo smallint [not null, note: 'Raw ZARC Cod_Solo. Crop-dependent: a 3-class scheme (1=arenoso,2=médio,3=argiloso) or a finer 6-class scheme (11..16). solo.zarc_solo_tipo (1/2/3) is expanded to the matching codes at query time.']
  ciclo_grupo varchar(40) [not null, default: 'todos']
  manejo varchar(40) [not null, default: 'sequeiro', note: 'Management system: sequeiro (rainfed) or irrigado.']
  safra varchar(9) [not null]
  risco_pct smallint [not null, note: 'Climate-frustration risk threshold this window holds to: 20, 30 or 40 (%).']
  decendios jsonb [not null, note: 'JSON array of safe 10-day periods, numbered 1..36 across the year (3 per month).']
  fonte_portaria varchar(255)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    zarc_crop_code [name: 'idx_zarc_recomendacao_crop']
    municipio_ibge [name: 'idx_zarc_recomendacao_municipio']
    (zarc_crop_code, municipio_ibge, solo_tipo, ciclo_grupo, manejo, safra, risco_pct) [unique, name: 'zarc_recomendacao_chave']
  }
}

Table municipio [headercolor: #16A085, note: 'IBGE município reference (geocódigo, name, UF). Resolves a geocoded place name to a município code for ZARC lookups.'] {
  geocodigo varchar(7) [pk]
  nome varchar(120) [not null]
  nome_normalizado varchar(120) [not null, note: 'Lowercased, accent-stripped name for tolerant matching against geocoder output.']
  uf varchar(2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (nome_normalizado, uf) [name: 'idx_municipio_nome_uf']
  }
}

Table unidade [headercolor: #011B4E, note: 'Units of measurement for products (kg, unidade, muda, pacote, etc.)'] {
  id uuid [pk]
  unidade varchar(50) [not null, unique, note: 'kg, unidade, muda, pacote, etc.']
}

Table produto_titulo [headercolor: #2ECC71, note: 'Product title history'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  titulo varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_id, created_at) [name: 'idx_produto_titulo_produto_id_fk', note: 'ordem: created_at DESC']
  }
}

Table produto_descricao [headercolor: #2ECC71, note: 'Product description history'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  descricao text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_id, created_at) [name: 'idx_produto_descricao_produto_id_fk', note: 'ordem: created_at DESC']
  }
}

Table produto_preco_unitario [headercolor: #2ECC71, note: 'Per-variant price history. preco_unitario is per pack of the linked produto_unidade_tipo (not per base unit).'] {
  id uuid [pk]
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id]
  preco_unitario decimal(10,2) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_unidade_tipo_id, created_at) [name: 'idx_produto_preco_unitario_produto_unidade_tipo_id_fk', note: 'ordem: created_at DESC']
  }
}

Table produto_unidade_tipo [headercolor: #2ECC71, note: 'Variant offered for a listing (granularity + unidade + price). The buyer transacts on this, not on produto_venda directly. — CHECK: quantidade_por_unidade > (0)'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  unidade_id uuid [not null, ref: > unidade.id]
  quantidade_por_unidade decimal(14,4) [not null, note: 'Granularity in base-unit terms: 1.0 for a 1 kg pack, 0.2 for a 200 g pack, etc.']
  rotulo varchar(120) [note: 'Optional human label like "Cesto duplo"; frontend falls back to "<qtd> <unidade>" when null']
  ativo boolean [not null, default: true]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    produto_id [name: 'idx_produto_unidade_tipo_produto_ativo', note: 'Parcial: WHERE (ativo = true) AND (deleted_at IS NULL)']
  }
}

Table produto_unidade [headercolor: #2ECC71, note: 'Per-pack inventory queue. SKIP LOCKED is scoped per produto_unidade_tipo_id so concurrent buyers of different variants never block each other. — CHECK: status IN (\'disponivel\', \'reservado\', \'vendido\', \'devolvido\', \'retirado\')'] {
  id uuid [pk]
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id]
  status varchar(20) [not null, default: 'disponivel', note: 'disponivel | reservado | vendido | devolvido | retirado']
  reservado_por uuid [ref: > usuario.id]
  reservado_em timestamp(3)
  compra_produto_id uuid [ref: > compra_produto.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  retirado_em timestamp(3)
  devolvido_em timestamp(3)
  lote varchar(120) [note: 'Per-pack provenance hook (sementes crioulas lot)']
  notas text
  indexes {
    produto_unidade_tipo_id [name: 'idx_produto_unidade_claim', note: 'Parcial: WHERE status = \'disponivel\'']
    compra_produto_id [name: 'idx_produto_unidade_compra_produto', note: 'Parcial: WHERE compra_produto_id IS NOT NULL']
    reservado_em [name: 'idx_produto_unidade_reservado_ttl', note: 'Parcial: WHERE status = \'reservado\'']
  }
}

Table produto_venda [headercolor: #2ECC71, note: 'Product listings from sellers — CHECK: (NOT origem_animal) OR (registro_sanitario IS NOT NULL)'] {
  id uuid [pk]
  grupo_vendedor_id uuid [ref: > grupo.id]
  usuario_vendedor_id uuid [ref: > usuario.id]
  grupo_origem_id uuid [ref: > grupo.id]
  usuario_origem_id uuid [ref: > usuario.id]
  ativo boolean [not null, default: true]
  destaque boolean [not null, default: false, note: 'Featured/highlighted product']
  semente_crioula boolean [not null, default: false, note: 'Seller declared this listing is a semente crioula (traditional/landrace seed — Lei 11.326/2006 + Decreto 10.586/2020 family-farmer exemption from RENASEM). Gated by usuario_sementes_autorizacao.']
  is_doacao boolean [not null, default: false, note: 'Listing is a donation (no PIX); typically combined with semente_crioula for seed exchanges between farmers.']
  enviavel_correios boolean [not null, default: false, note: 'FALSE = perecível/só entrega local; TRUE = pode ir pelos Correios']
  perecivel boolean [not null, default: true, note: 'Decide a janela de arrependimento (CDC art. 49): perecível não tem; outros itens dão 7 dias do recebimento. Pergunta obrigatória ao publicar.']
  peso_gramas int [note: 'Peso por unidade p/ cotação de frete (NULL → 500 g)']
  altura_cm int [note: 'Dimensões da embalagem p/ cotação (NULL → mínimos Correios)']
  largura_cm int
  comprimento_cm int
  compliance_attested_at timestamp(3) [note: 'When the seller declared this listing complies with Lei 10.711/2003 and related regulations. Required when semente_crioula=true.']
  aprovado_por uuid [ref: > usuario.id, note: 'Lens approval flow: who approved this group-branded listing (grupo produtos/aprovar grant); NULL on personal listings']
  aprovado_em timestamp(3) [note: 'When the group listing was approved; NULL = pending, hidden from the storefront']
  reprovado_por uuid [ref: > usuario.id, note: 'Lens approval flow: who turned this group-branded listing down']
  reprovado_em timestamp(3) [note: 'When it was turned down; NOT NULL removes it from the approval queue']
  reprovado_motivo varchar(500) [note: 'Optional reason, sent as the body of the notificacao to whoever submitted the anuncio']
  responsavel_pessoa_id uuid [ref: > grupo_pessoa.id, note: 'De quem é o anúncio (grupo_pessoa); NULL = de quem publicou (dado antigo; ver do_grupo). Decide o quinhão do split. Distinto de usuario_vendedor_id (quem publicou).']
  excluido_em timestamp(3) [note: 'Anúncio excluído (some das prateleiras; linha fica para auditoria). NULL = não excluído. Distinto de ativo=FALSE (pausa).']
  excluido_por uuid [ref: > usuario.id]
  excluido_motivo varchar(200) [note: 'ex.: pessoa_removida']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  do_grupo boolean [not null, default: false, note: 'Anúncio do grupo (2026-10-20): sem produtor — a venda inteira fica com o grupo, não gera quinhão nem repasse. responsavel_pessoa_id NULL sem esta flag é dado antigo = de quem publicou.']
  origem_animal boolean [not null, default: false, note: 'D80: produto de origem animal (queijo, leite, carne, ovos, mel, embutidos) — exige registro_sanitario.']
  registro_sanitario varchar(80) [note: 'D80: registro da inspeção sanitária declarado pela vendedora (SIM/SIE/SIF/ARTE + número). A plataforma não inspeciona; mostra no anúncio.']
  indexes {
    ativo [name: 'idx_produto_ativo', note: 'Parcial: WHERE ativo = true']
    created_at [name: 'idx_produto_created_at', note: 'ordem: created_at DESC']
    (destaque, created_at) [name: 'idx_produto_destaque', note: 'Parcial: WHERE destaque = true — ordem: created_at DESC']
    grupo_vendedor_id [name: 'idx_produto_grupo_vendedor_id', note: 'Parcial: WHERE grupo_vendedor_id IS NOT NULL']
    usuario_vendedor_id [name: 'idx_produto_usuario_vendedor_id', note: 'Parcial: WHERE usuario_vendedor_id IS NOT NULL']
    (grupo_vendedor_id, excluido_em) [name: 'idx_produto_venda_excluido', note: 'Parcial: WHERE excluido_em IS NOT NULL — ordem: excluido_em DESC']
    responsavel_pessoa_id [name: 'idx_produto_venda_responsavel', note: 'Parcial: WHERE responsavel_pessoa_id IS NOT NULL']
  }
}

Table produto_imagem [headercolor: #000000, note: 'Images associated with products'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  imagem_id uuid [not null, ref: > imagem.id]
  ordem int [not null, default: 0]
  principal boolean [not null, default: false, note: 'Main/primary product image']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    (produto_id, ordem) [name: 'idx_produto_imagem_ordem']
    produto_id [name: 'idx_produto_imagem_produto_id']
  }
}

Table usuario_sementes_autorizacao [headercolor: #2ECC71, note: 'Requests + reviews for the right to list semente_crioula. Backs the seed-seller moderation queue. — CHECK: categoria IN (\'assentado\', \'indigena\', \'quilombola\', \'outro\'); status IN (\'pendente\', \'aprovada\', \'rejeitada\', \'revogada\')'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  categoria varchar(20) [note: 'assentado | indigena | quilombola | outro (Lei 11.326/2006 family-farmer categories)']
  status varchar(20) [not null, default: 'pendente', note: 'pendente → aprovada/rejeitada/revogada (revogada → aprovada ao reativar). Latest aprovada row = active authorization.']
  observacao text [note: 'Free-text note the requester attached (e.g. species being sold, source of seeds).']
  submitted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  reviewed_by uuid [ref: > usuario.id]
  reviewed_at timestamp(3)
  rejection_reason text
  indexes {
    (status, submitted_at) [name: 'idx_usuario_sementes_autorizacao_pending', note: 'Parcial: WHERE status = \'pendente\'']
    (usuario_id, status) [name: 'idx_usuario_sementes_autorizacao_user_status']
  }
}

Table documento_imagem [headercolor: #2ECC71, note: 'Image-backed verification documents attached to a usuario_sementes_autorizacao request.'] {
  id uuid [pk]
  autorizacao_id uuid [not null, ref: > usuario_sementes_autorizacao.id]
  imagem_id uuid [not null, ref: > imagem.id]
  descricao varchar(255) [note: 'Free-text label (e.g. RENASEM_2026, DAP, foto-da-lavoura)']
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    autorizacao_id [name: 'idx_documento_imagem_autorizacao']
  }
}

Table cadastro_fiscal_historico [headercolor: #8e44ad, note: 'Histórico append-only do cadastro fiscal (usuário OU grupo): o que declarou e quando. Defesa da plataforma (LC 214/2025 art. 22). snapshot = documentos crus, nunca em DTO público. | CHECK: (usuario_id IS NULL) <> (grupo_id IS NULL) — CHECK: (usuario_id IS NULL) <> (grupo_id IS NULL)'] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id, note: 'XOR com grupo_id (ck_cadastro_fiscal_alvo)']
  grupo_id uuid [ref: > grupo.id]
  de_perfil varchar(24)
  para_perfil varchar(24) [not null]
  snapshot jsonb [not null]
  alterado_por uuid [not null, ref: > usuario.id]
  ip varchar(45)
  criado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (grupo_id, criado_em) [name: 'idx_cadastro_fiscal_historico_grupo', note: 'Parcial: WHERE grupo_id IS NOT NULL — ordem: criado_em DESC']
    (usuario_id, criado_em) [name: 'idx_cadastro_fiscal_historico_usuario', note: 'Parcial: WHERE usuario_id IS NOT NULL — ordem: criado_em DESC']
  }
}

Table usuario_vendedor_autorizacao [headercolor: #2ECC71, note: 'Fila de aprovação manual de vendedores (Tier 0). Última linha aprovada = vendedor autorizado a anunciar. — CHECK: status IN (\'pendente\', \'aguardando_documento\', \'aprovada\', \'rejeitada\', \'revogada\')'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  status varchar(20) [not null, default: 'pendente', note: 'pendente → aprovada/rejeitada/revogada (revogada → aprovada ao reativar). Última linha aprovada = autorização ativa.']
  observacao text [note: 'Nota do solicitante (o que pretende vender etc.)']
  submitted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  reviewed_by uuid [ref: > usuario.id]
  reviewed_at timestamp(3)
  rejection_reason text
  documento_pedido varchar(120) [note: 'Documento que a moderação pediu (status aguardando_documento). NULL fora desse estado.']
  documento_pedido_mensagem text
  documento_pedido_em timestamp(3)
  documento_pedido_por uuid [ref: > usuario.id]
  indexes {
    (status, submitted_at) [name: 'idx_usuario_vendedor_autorizacao_pending', note: 'Parcial: WHERE status = \'pendente\'']
    (usuario_id, status) [name: 'idx_usuario_vendedor_autorizacao_user_status']
  }
}

Table usuario_sementes_autorizacao_evento [headercolor: #2ECC71, note: 'Histórico append-only das decisões (aprovada/rejeitada/revogada/reativada) de cada usuario_sementes_autorizacao. — CHECK: acao IN (\'aprovada\', \'rejeitada\', \'revogada\', \'reativada\')'] {
  id uuid [pk]
  autorizacao_id uuid [not null, ref: > usuario_sementes_autorizacao.id]
  acao varchar(20) [not null, note: 'aprovada | rejeitada | revogada | reativada']
  motivo text
  por uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (autorizacao_id, created_at) [name: 'idx_usuario_sementes_autorizacao_evento_aut']
  }
}

Table usuario_vendedor_autorizacao_evento [headercolor: #2ECC71, note: 'Histórico append-only das decisões (aprovada/rejeitada/revogada/reativada) de cada usuario_vendedor_autorizacao. — CHECK: acao IN (\'aprovada\', \'rejeitada\', \'revogada\', \'reativada\', \'documento_pedido\', \'documento_enviado\')'] {
  id uuid [pk]
  autorizacao_id uuid [not null, ref: > usuario_vendedor_autorizacao.id]
  acao varchar(20) [not null, note: 'aprovada | rejeitada | revogada | reativada']
  motivo text
  por uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (autorizacao_id, created_at) [name: 'idx_usuario_vendedor_autorizacao_evento_aut']
  }
}

Table vendedor_documento_imagem [headercolor: #2ECC71, note: 'Documentos anexados a uma solicitação de aprovação de vendedor (CPF, comprovantes etc.).'] {
  id uuid [pk]
  autorizacao_id uuid [not null, ref: > usuario_vendedor_autorizacao.id]
  imagem_id uuid [not null, ref: > imagem.id]
  descricao varchar(255)
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    autorizacao_id [name: 'idx_vendedor_documento_imagem_autorizacao']
  }
}

Table denuncia [headercolor: #E74C3C, note: 'Generic moderation reports. Exactly one target FK set; per-entity denounced state derives from rows with status pendente|procedente. — CHECK: motivo IN (\'ofensivo\', \'sementes_ilegais\', \'assedio\', \'spam\', \'golpe\', \'outro\'); status IN (\'pendente\', \'procedente\', \'improcedente\'); ((((produto_id IS NOT NULL)) + ((usuario_id IS NOT NULL))) + ((atividade_id IS NOT NULL))) = 1'] {
  id uuid [pk]
  produto_id uuid [ref: > produto_venda.id]
  usuario_id uuid [ref: > usuario.id, note: 'Reported user']
  atividade_id uuid [ref: > atividade.id]
  denunciante_id uuid [not null, ref: > usuario.id]
  compra_id uuid [ref: > compra.id]
  motivo varchar(40) [not null, note: 'ofensivo | sementes_ilegais | assedio | spam | golpe | outro']
  detalhe text
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  status varchar(20) [not null, default: 'pendente', note: 'pendente | procedente | improcedente']
  reviewed_by uuid [ref: > usuario.id]
  reviewed_at timestamp(3)
  action_taken varchar(40) [note: 'remover_produto | banir_usuario | avisar_vendedor | nenhuma']
  review_nota text
  indexes {
    (atividade_id, status) [name: 'idx_denuncia_atividade', note: 'Parcial: WHERE atividade_id IS NOT NULL']
    compra_id [name: 'idx_denuncia_compra', note: 'Parcial: WHERE compra_id IS NOT NULL']
    (produto_id, status) [name: 'idx_denuncia_produto', note: 'Parcial: WHERE produto_id IS NOT NULL']
    (status, created_at) [name: 'idx_denuncia_status']
    (usuario_id, status) [name: 'idx_denuncia_usuario', note: 'Parcial: WHERE usuario_id IS NOT NULL']
    (atividade_id, denunciante_id) [unique, name: 'uq_denuncia_atividade_user', note: 'Parcial: WHERE atividade_id IS NOT NULL']
    (produto_id, denunciante_id) [unique, name: 'uq_denuncia_produto_user', note: 'Parcial: WHERE produto_id IS NOT NULL']
    (usuario_id, denunciante_id) [unique, name: 'uq_denuncia_usuario_user', note: 'Parcial: WHERE usuario_id IS NOT NULL']
  }
}

Table atividade_avulsa [headercolor: #f1c40f, note: 'Ledger category ("atividade avulsa") of Minhas finanças — owns its name and photos; lançamentos point at it via atividade_financeira.atividade_avulsa_id.'] {
  id uuid [pk]
  nome varchar(255) [not null]
  grupo_id uuid [ref: > grupo.id, note: 'Lens: set when the category belongs to a grupo\'s shared ledger; NULL = personal ledger of created_by.']
  created_by uuid [not null, ref: > usuario.id]
  responsavel_pessoa_id uuid [ref: > grupo_pessoa.id, note: 'De quem é a atividade avulsa (grupo_pessoa); NULL = do grupo. Só com grupo_id. Lançamentos sem responsável próprio herdam este no filtro "de quem é" (2026-10-14).']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    created_by [name: 'idx_atividade_avulsa_created_by']
    grupo_id [name: 'idx_atividade_avulsa_grupo_id', note: 'Parcial: WHERE grupo_id IS NOT NULL']
    responsavel_pessoa_id [name: 'idx_atividade_avulsa_responsavel', note: 'Parcial: WHERE responsavel_pessoa_id IS NOT NULL']
    (grupo_id, lower((nome)::text)) [unique, name: 'uq_atividade_avulsa_nome_grupo', note: 'Parcial: WHERE (grupo_id IS NOT NULL) AND (NOT deleted)']
    (created_by, lower((nome)::text)) [unique, name: 'uq_atividade_avulsa_nome_pessoal', note: 'Parcial: WHERE (grupo_id IS NULL) AND (NOT deleted)']
  }
}

Table atividade_avulsa_imagem [headercolor: #16A085, note: 'Fotos da categoria (atividade avulsa) — espelha atividade_financeira_imagem.'] {
  id uuid [pk]
  atividade_avulsa_id uuid [not null, ref: > atividade_avulsa.id]
  imagem_id uuid [not null, ref: > imagem.id]
  principal boolean [not null, default: false]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    atividade_avulsa_id [name: 'idx_atividade_avulsa_imagem_avulsa_id']
  }
}

Table atividade_financeira [headercolor: #f1c40f, note: 'Unified ledger rows: manual finance entries (Minhas finanças) and production expenses (formerly the gasto table). — CHECK: tipo IN (\'gasto\', \'ganho\')'] {
  id uuid [pk]
  tipo varchar(10) [not null, note: 'gasto (expense) or ganho (income). Production-expense rows are always gasto.']
  nome varchar(255) [not null]
  processo_rotulo varchar(255) [note: 'Free-text sub-group ("processamento") label inside an atividade avulsa — display-only.']
  valor decimal(14,4) [not null]
  quantidade decimal(14,4) [note: 'Venda manual: units sold. Set together with valor_unitario (valor = quantidade × valor_unitario); NULL on plain gasto/ganho entries.']
  valor_unitario decimal(14,4) [note: 'Venda manual: unit price. See quantidade.']
  descricao text [note: 'Free-text detail (production-expense rows; formerly gasto.descricao).']
  data_atividade date [note: 'Optional date the entry refers to (separate from when it was recorded). Formerly gasto.data_gasto on production rows.']
  produto_artesanal_id uuid [ref: > produto_artesanal.id, note: 'Optional produto-artesanal attribution — set when the entry was added from a produto artesanal row; NULL otherwise. Exclusive with produto_venda_id.']
  atividade_avulsa_id uuid [ref: > atividade_avulsa.id, note: 'Ledger category (atividade avulsa) this manual entry belongs to; NULL on species/produto-attached and production rows.']
  atividade_id uuid [ref: > atividade.id, note: 'Production rows: the atividade the expense hangs on. Manual rows: optional link "counts toward this processo".']
  grupo_id uuid [ref: > grupo.id, note: 'Lens: set when the lançamento was written while acting as a grupo — it belongs to the grupo\'s shared ledger; created_by still names the human (audit trail).']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  responsavel_pessoa_id uuid [ref: > grupo_pessoa.id, note: 'De quem é o lançamento (grupo_pessoa); NULL = do grupo. Distinto de created_by.']
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  produto_venda_id uuid [ref: > produto_venda.id, note: 'Lançamento manual feito no card do anúncio (D67); exclusivo com produto_artesanal_id. SET NULL ao apagar o anúncio.']
  chave_envio uuid [note: 'Código gerado pela tela a cada formulário aberto: o mesmo envio repetido não grava duas vezes (2026-11-13).']
  indexes {
    atividade_avulsa_id [name: 'idx_atividade_financeira_atividade_avulsa_id', note: 'Parcial: WHERE atividade_avulsa_id IS NOT NULL']
    atividade_id [name: 'idx_atividade_financeira_atividade_id', note: 'Parcial: WHERE atividade_id IS NOT NULL']
    created_by [name: 'idx_atividade_financeira_created_by']
    grupo_id [name: 'idx_atividade_financeira_grupo_id', note: 'Parcial: WHERE grupo_id IS NOT NULL']
    produto_artesanal_id [name: 'idx_atividade_financeira_produto_artesanal_id', note: 'Parcial: WHERE produto_artesanal_id IS NOT NULL']
    produto_venda_id [name: 'idx_atividade_financeira_produto_venda_id', note: 'Parcial: WHERE produto_venda_id IS NOT NULL']
    responsavel_pessoa_id [name: 'idx_atividade_financeira_responsavel', note: 'Parcial: WHERE responsavel_pessoa_id IS NOT NULL']
    (created_by, chave_envio) [unique, name: 'uq_atividade_financeira_chave_envio', note: 'Parcial: WHERE chave_envio IS NOT NULL']
  }
}

Table atividade [headercolor: #e67e22, note: 'Produção (tipo único desde D60): uma entidade só; subtipo é rótulo livre. — CHECK: tipo = \'producao\'; visibility IN (\'private\', \'public\')'] {
  id uuid [pk]
  tipo varchar(20) [not null, note: 'plantio | colheita | fabricacao']
  subtipo varchar(30) [note: 'Rótulo livre da fabricação (ex-processamento.tipo): secagem, extracao, fermentacao…']
  grupo_id uuid [ref: > grupo.id, note: 'Lente: produção do grupo']
  produto_artesanal_id uuid [ref: > produto_artesanal.id, note: 'Fabricação de produto artesanal (sem espécie)']
  localizacao_id uuid [ref: > observacao_localizacao.id, note: 'Plantio: contexto ZARC']
  data date
  quantidade decimal(14,4) [note: 'Colheita']
  unidade_id uuid [ref: > unidade.id]
  lote varchar(120) [note: 'Fabricação']
  taxa_germinacao decimal(5,2) [note: 'Fabricação (sementes)']
  realizado_por uuid [ref: > usuario.id]
  responsavel_pessoa_id uuid [ref: > grupo_pessoa.id, note: 'De quem é a produção (grupo_pessoa); NULL = do grupo. Nasce herdando a dona do produto; trocável por PUT /atividades/:id/responsavel (2026-10-14).']
  descricao text
  visibility varchar(20) [not null, default: 'private', note: 'private | public']
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    created_by [name: 'idx_atividade_created_by']
    grupo_id [name: 'idx_atividade_grupo_id', note: 'Parcial: WHERE grupo_id IS NOT NULL']
    localizacao_id [name: 'idx_atividade_localizacao_id', note: 'Parcial: WHERE localizacao_id IS NOT NULL']
    produto_artesanal_id [name: 'idx_atividade_produto_artesanal_id', note: 'Parcial: WHERE produto_artesanal_id IS NOT NULL']
    created_at [name: 'idx_atividade_public_feed', note: 'Parcial: WHERE (visibility = \'public\') AND (deleted = false) — ordem: created_at DESC']
    responsavel_pessoa_id [name: 'idx_atividade_responsavel', note: 'Parcial: WHERE responsavel_pessoa_id IS NOT NULL']
  }
}

Table atividade_public [headercolor: #e67e22, note: 'Histórico de mudanças de visibilidade da atividade | CHECK: visibility IN (\'private\', \'public\') — CHECK: visibility IN (\'private\', \'public\')'] {
  id uuid [pk]
  atividade_id uuid [not null, ref: > atividade.id]
  visibility varchar(20) [not null]
  public_by uuid [not null, ref: > usuario.id]
  public_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (atividade_id, public_at) [name: 'idx_atividade_public_atividade_id', note: 'ordem: public_at DESC']
  }
}

Table atividade_imagem [headercolor: #000000, note: 'Fotos/vídeos de uma atividade (linha do tempo por data_da_imagem).'] {
  id uuid [pk]
  atividade_id uuid [not null, ref: > atividade.id]
  imagem_id uuid [not null, ref: > imagem.id]
  ordem int [not null, default: 0]
  principal boolean [not null, default: false]
  data_da_imagem date
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    atividade_id [name: 'idx_atividade_imagem_atividade_id']
    (atividade_id, ordem) [name: 'idx_atividade_imagem_ordem']
  }
}

Table atividade_comentario [headercolor: #34495E, note: 'Anotações datadas numa atividade (diário de observações).'] {
  id uuid [pk]
  atividade_id uuid [not null, ref: > atividade.id]
  comentario text [not null]
  data_do_comentario date
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    (atividade_id, data_do_comentario, created_at) [name: 'idx_atividade_comentario_atividade_id', note: 'ordem: data_do_comentario NULLS LAST DESC, created_at DESC']
  }
}

Table produto_artesanal [headercolor: #e67e22, note: 'A produção: produtos (o que a pessoa cultiva ou fabrica) — as atividades (produções) penduram aqui. Desde 2026-11-05 é a única entidade de produção (planta_ou_semente saiu). — CHECK: visibility IN (\'private\', \'public\')'] {
  id uuid [pk]
  grupo_id uuid [ref: > grupo.id, note: 'Lente: NULL = pessoal; grupo dono quando compartilhado/criado sob a lente.']
  visibility varchar(20) [not null, default: 'private', note: 'private | public']
  created_by uuid [not null, ref: > usuario.id]
  responsavel_pessoa_id uuid [ref: > grupo_pessoa.id, note: 'De quem é o produto (grupo_pessoa); NULL = do grupo. Distinto de created_by.']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_at timestamp(3) [note: 'Soft-delete marker — when set, the card is hidden but recoverable; NULL = active.']
  deleted_by uuid [ref: > usuario.id]
  indexes {
    created_by [name: 'idx_produto_artesanal_created_by']
    grupo_id [name: 'idx_produto_artesanal_grupo_id', note: 'Parcial: WHERE grupo_id IS NOT NULL']
    responsavel_pessoa_id [name: 'idx_produto_artesanal_responsavel', note: 'Parcial: WHERE responsavel_pessoa_id IS NOT NULL']
  }
}

Table produto_artesanal_public [headercolor: #e67e22, note: 'History of visibility changes for artisanal products — CHECK: visibility IN (\'private\', \'public\')'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  visibility varchar(20) [not null, note: 'private | public']
  public_by uuid [not null, ref: > usuario.id]
  public_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_artesanal_id, public_at) [name: 'idx_produto_artesanal_public_pid']
  }
}

Table produto_artesanal_nome [headercolor: #f1c40f, note: 'Names/titles for artisanal products'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  nome varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_artesanal_id, created_at) [name: 'idx_produto_artesanal_nome_pid']
  }
}

Table produto_artesanal_descricao [headercolor: #f1c40f, note: 'Descriptions for artisanal products'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  descricao text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_artesanal_id, created_at) [name: 'idx_produto_artesanal_descricao_pid']
  }
}

Table produto_artesanal_imagem [headercolor: #000000, note: 'Images associated with artisanal products'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  imagem_id uuid [not null, ref: > imagem.id]
  principal boolean [not null, default: false]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    produto_artesanal_id [name: 'idx_produto_artesanal_imagem_pid']
  }
}

Table compra [headercolor: #c0392b, note: 'Customer orders. Current state is `status` (denormalized cache); the full who/when transition history — including reverts — lives in compra_status_evento. — CHECK: frete_custo_pago_por IN (\'grupo\', \'membro\')'] {
  id uuid [pk]
  usuario_comprador_id uuid [not null, ref: > usuario.id]
  grupo_comprador_id uuid [ref: > grupo.id, note: 'Compra EM NOME do grupo (CNPJ): usuario_comprador_id é a pessoa que clicou. Exige grant compras/gerenciar + CNPJ no grupo. Só aparece sob a lente.']
  usuario_vendedor_id uuid [ref: > usuario.id]
  grupo_vendedor_id uuid [ref: > grupo.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  endereco_id uuid [ref: > endereco.id]
  status varchar(50) [not null, default: 'pending', note: 'Current order status (cache of the latest compra_status_evento): pending, pago, separado, conferido, entregue, devolucao_solicitada (arrependimento CDC art. 49 em análise), cancelado, reembolsado.']
  payment_method varchar(50)
  total_amount decimal(14,4)
  paid_at timestamp(3)
  frete_metodo varchar(20) [note: 'local (vendedor entrega, taxa fixa) | correios']
  frete_valor decimal(14,2) [note: 'Somado ao total; 100% do produtor — fora da base de comissão']
  frete_servico varchar(30) [note: 'PAC | SEDEX | estimado | local']
  frete_prazo_dias int
  frete_rastreio varchar(30) [note: 'Código de rastreio dos Correios, informado por quem posta ao dar baixa (método correios) — obrigatório na baixa, junto com o valor pago e o recibo. NULL nos outros métodos e antes da postagem.']
  frete_custo_real decimal(14,2) [note: 'O que foi PAGO no balcão dos Correios ao postar (método correios), informado na baixa. Card de Frete do Gastos + Histórico de entregas.']
  frete_custo_pago_por varchar(6)
  frete_comprovante_imagem_id uuid [ref: > imagem.id, note: 'Recibo da postagem nos Correios (imagem PRIVADA, pasta comprovantes), anexado por quem postou — junto com o valor ou depois, pelo Histórico. Um por pedido (reenviar substitui). Servido só pelo proxy autenticado.']
  frete_comprovante_em timestamp(3) [note: 'Quando o recibo da postagem foi anexado (o mais recente).']
  reembolso_comprovante_imagem_id uuid [ref: > imagem.id, note: 'Comprovante da transferência de REEMBOLSO (modo manual: Pix devolvido por fora), anexado pelo vendedor. Imagem PRIVADA, proxy autenticado. Um por pedido (reenviar substitui e zera a confirmação).']
  reembolso_comprovante_em timestamp(3) [note: 'Quando o comprovante do reembolso foi anexado.']
  reembolso_confirmado_em timestamp(3) [note: 'Quando o comprador confirmou ter recebido o reembolso. Zerado se o comprovante for reenviado.']
  reembolso_contestado_em timestamp(3) [note: 'Comprador contestou ("não recebi o reembolso"). Zerado se o comprovante for reenviado ou ao confirmar.']
  reembolso_contestado_nota varchar(500) [note: 'Nota do comprador na contestação.']
  reembolso_e2e_id varchar(32) [note: 'Identificador Pix (E2E) da transferência do reembolso, informado pelo vendedor. Único entre compras.']
  reembolso_encerrado_auto boolean [not null, default: false, note: 'Confirmação estampada pela varredura: comprador não contestou no prazo.']
  vendedor_perfil_fiscal varchar(24) [note: 'Snapshot no checkout do perfil fiscal do EMITENTE (grupo se grupo-branded, senão produtor): nao_contribuinte | mei_dispensado_pf | produtor_ie | obrigado_sempre. O que vale é o perfil DA VENDA.']
  vendedor_documento varchar(18) [note: 'Snapshot: CNPJ ou CPF (só dígitos) do emitente esperado.']
  vendedor_uf char(2) [note: 'Snapshot: UF do endereço principal do emitente (confere com a chave da nota).']
  nota_fiscal_chave char(44) [note: 'Chave de acesso da NF-e/NFC-e/NFP-e emitida FORA do site. DV + UF + emitente + modelo conferidos ao anexar.']
  nota_fiscal_modelo char(2) [note: '55 (NF-e) | 65 (NFC-e). Comprador CNPJ exige 55.']
  nota_fiscal_imagem_id uuid [ref: > imagem.id, note: 'PDF/foto da nota (imagem PRIVADA, proxy /auth/compras/:id/nota-fiscal/arquivo). Reenviar substitui.']
  nota_fiscal_anexada_em timestamp(3)
  nota_fiscal_anexada_por uuid [ref: > usuario.id]
  nota_fiscal_solicitada_em timestamp(3) [note: 'Comprador pediu nota (direito dele) — torna a nota obrigatória para MEI/produtor dispensado antes de entregue.']
  comprador_documento varchar(18) [note: 'Compra em nome do GRUPO: CNPJ do grupo comprador (snapshot). NULL = compra pessoal.']
  comprador_razao_social varchar(120) [note: 'Snapshot da razão social do grupo comprador — destinatário da nota.']
  liberacao_prevista timestamp(3) [note: 'Quando o repasse é liberado. Estampada na entrega: perecíveis → imediato; item não perecível → +7 dias (CDC art. 49). NULL = não entregue.']
  devolvido_valor decimal(14,2) [note: 'Soma reembolsada em devoluções parciais (pedido segue entregue). NULL = nenhuma.']
  frete_me_servico_id int
  frete_coleta boolean
  frete_me_ordem_id uuid
  frete_me_protocolo varchar(40)
  frete_me_status varchar(20)
  frete_me_etiqueta_em timestamp(3)
  frete_distancia_km decimal(7,2)
  frete_motoboy_nonce varchar(32)
  frete_motoboy_chamado_em timestamp(3)
  frete_motoboy_valor decimal(10,2)
  frete_motoboy_nome varchar(80)
  frete_motoboy_whatsapp varchar(20)
  frete_motoboy_aceito_em timestamp(3)
  frete_seguro boolean
  frete_motoboy_avisou_em timestamp(3)
  frete_motoboy_usuario_id uuid [ref: > usuario.id]
  frete_motoboy_pedido_em timestamp(3)
  indexes {
    (grupo_comprador_id, timestamp) [name: 'idx_compra_grupo_comprador', note: 'Parcial: WHERE grupo_comprador_id IS NOT NULL — ordem: "timestamp" DESC']
    grupo_vendedor_id [name: 'idx_compra_grupo_vendedor_id_fk']
    (usuario_vendedor_id, grupo_vendedor_id, status) [name: 'idx_compra_nota_pendente', note: 'Parcial: WHERE (nota_fiscal_chave IS NULL) AND (nota_fiscal_imagem_id IS NULL)']
    paid_at [name: 'idx_compra_paid_at', note: 'Parcial: WHERE paid_at IS NOT NULL — ordem: paid_at DESC']
    status [name: 'idx_compra_status']
    timestamp [name: 'idx_compra_timestamp', note: 'ordem: "timestamp" DESC']
    usuario_comprador_id [name: 'idx_compra_usuario_comprador_id']
    usuario_vendedor_id [name: 'idx_compra_usuario_vendedor_id_fk']
    reembolso_e2e_id [unique, name: 'uq_compra_reembolso_e2e', note: 'Parcial: WHERE reembolso_e2e_id IS NOT NULL']
  }
}

Table compra_status_evento [headercolor: #c0392b, note: 'Append-only history of compra status transitions (forward, revert, cancel, refund). Source of truth for the order audit timeline; compra.status is the cache.'] {
  id uuid [pk]
  compra_id uuid [not null, ref: > compra.id, note: 'Order this transition belongs to.']
  de_status varchar(50) [note: 'Status before the transition. NULL on the criar (creation) event.']
  para_status varchar(50) [not null, note: 'Status after the transition.']
  acao varchar(20) [not null, note: 'criar | pagar | separar | conferir | entregar | reverter | cancelar | reembolsar']
  ator_id uuid [ref: > usuario.id, note: 'Usuario who triggered it; NULL = PIX webhook/system.']
  ator_grupo_id uuid [ref: > grupo.id, note: '"por Fulano, pelo grupo X": grupo comprador quando a ação é do lado comprador de uma compra em nome do grupo.']
  nota text
  imagem_id uuid [ref: > imagem.id]
  criado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (compra_id, criado_em) [name: 'idx_compra_status_evento_compra']
  }
}

Table compra_produto [headercolor: #3498DB, note: 'Order line item — one row per (compra, variant) tuple. The specific packs fulfilling the line are produto_unidade rows with compra_produto_id=this.id.'] {
  id uuid [pk]
  compra_id uuid [not null, ref: > compra.id]
  post_id uuid [not null, ref: > produto_venda.id, note: 'Listing snapshot']
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id, note: 'Variant transacted on (ON DELETE RESTRICT)']
  quantidade int [not null, note: 'Packs of this variant']
  preco_unitario_snapshot decimal(14,4) [not null, note: 'Price per pack at time of purchase (NOT per base unit).']
  quantidade_por_unidade_snapshot decimal(14,4) [not null, note: 'Granularity of the variant at purchase time (e.g. 0.2 for a 200 g pack).']
  titulo_snapshot varchar(255) [note: 'Listing title at time of purchase']
  descricao_snapshot text [note: 'Listing description at time of purchase']
  unidade_snapshot varchar(50) [note: 'Base unit at time of purchase (kg, unidade, maço, etc.)']
  rotulo_snapshot varchar(120) [note: 'Variant label at time of purchase (e.g. "Cesto duplo"); NULL when the variant had no label.']
  nao_entregue boolean [not null, default: false, note: 'Flag indicating item was not delivered']
  nao_entregue_informado_por uuid [ref: > usuario.id, note: 'User who reported the item as not delivered']
  nao_entregue_informado_at timestamp(3) [note: 'When the non-delivery was reported']
  nao_entregue_note text [note: 'Notes or reason why the item was not delivered']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    compra_id [name: 'idx_compra_produto_compra_id']
    post_id [name: 'idx_compra_produto_post_id']
  }
}

Table compra_produto_imagem_snapshot [headercolor: #000000, note: 'Snapshot of product images at time of purchase'] {
  compra_produto_id uuid [not null, ref: > compra_produto.id]
  produto_imagem_id uuid [not null, ref: > produto_imagem.id]
  indexes {
    (compra_produto_id, produto_imagem_id) [pk]
  }
}

Table pagamento_pix [headercolor: #E74C3C, note: 'PIX payment details with webhook integration and payment splits'] {
  id uuid [pk]
  compra_id uuid [not null, unique, ref: > compra.id]
  pix_key varchar(255)
  pix_key_type varchar(20)
  qr_code_text text [note: 'Copia-e-cola (BR Code) da cobrança — artefato canônico, imutável após a criação.']
  qr_code_image_url varchar(500) [note: 'KEY (não URL) do PNG do QR no bucket PRIVADO (qrcodes/pagamentos/), arquivado na criação da cobrança para auditoria; leitura só via proxy autenticado. NULL se o bucket não estava configurado ou o upload falhou.']
  txid varchar(100) [unique, note: 'PIX transaction ID from payment provider']
  end_to_end_id varchar(100) [note: 'PIX end-to-end transaction identifier']
  pix_amount decimal(14,4) [not null]
  pix_status varchar(50) [default: 'pending']
  expires_at timestamp(3)
  paid_at timestamp(3)
  seller_amount decimal(14,4)
  splits jsonb [note: 'JSON object containing payment split details for marketplace commission']
  split_mode varchar(10) [note: 'Sempre manual: o comprador paga direto na chave do vendedor/grupo; a divisão em `splits` é informativa.']
  last_webhook_type varchar(50)
  last_webhook_payload jsonb [note: 'Last webhook payload received from payment provider']
  last_webhook_at timestamp(3)
  webhook_count int [default: 0, note: 'Total number of webhooks received for this payment']
  comprovante_imagem_id uuid [ref: > imagem.id, note: 'Comprovante do Pix anexado pelo comprador (modo manual). FK para imagem, sem relação Prisma — resolvida no service.']
  comprovante_enviado_em timestamp(3) [note: 'Quando o comprador anexou (ou substituiu) o comprovante.']
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  cobranca_banco varchar(20)
  cobranca_banco_encerrada_em timestamp(3)
  tarifa_banco decimal(14,4)
  indexes {
    created_at [name: 'idx_pagamento_pix_cobranca_banco_aberta', note: 'Parcial: WHERE (cobranca_banco IS NOT NULL) AND (cobranca_banco_encerrada_em IS NULL)']
    compra_id [name: 'idx_pagamento_pix_compra_id']
    end_to_end_id [name: 'idx_pagamento_pix_end_to_end_id', note: 'Parcial: WHERE end_to_end_id IS NOT NULL']
    pix_status [name: 'idx_pagamento_pix_status']
    txid [name: 'idx_pagamento_pix_txid', note: 'Parcial: WHERE txid IS NOT NULL']
  }
}

Table pagamento_pix_comprovante [headercolor: #E74C3C, note: 'Histórico append-only dos comprovantes Pix anexados pelo comprador (modo manual). A linha vigente na baixa é a conferida pelo vendedor.'] {
  id uuid [pk]
  pagamento_pix_id uuid [not null, ref: > pagamento_pix.id]
  imagem_id uuid [ref: > imagem.id, note: 'Imagem PRIVADA, proxy autenticado. Apagar a imagem anula a referência, a linha fica.']
  enviado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  rejeitado_em timestamp(3) [note: 'Vendedor marcou "não confere" (não achou no extrato). Pedido segue pending; comprador reenvia (linha nova).']
  rejeitado_por uuid [ref: > usuario.id]
  motivo varchar(20) [note: 'valor_diferente | favorecido_errado | nao_esta_no_extrato | ilegivel | outro (outro exige nota).']
  nota varchar(500) [note: 'Texto livre do vendedor na recusa (obrigatório em outro).']
  e2e_id varchar(32) [note: 'Identificador Pix (E2E) do pagamento, informado pelo comprador. Único entre comprovantes e reembolsos.']
  indexes {
    (pagamento_pix_id, enviado_em) [name: 'idx_pagamento_pix_comprovante_pagamento', note: 'ordem: enviado_em DESC']
    e2e_id [unique, name: 'uq_pagamento_pix_comprovante_e2e', note: 'Parcial: WHERE e2e_id IS NOT NULL']
  }
}

Table repasse [headercolor: #E74C3C, note: 'Ledger append-only dos repasses executados (um por compra × favorecido). Fila de pendências é derivada, não armazenada. — CHECK: papel IN (\'produtor\', \'entrega\'); ((grupo_id IS NOT NULL) AND (usuario_id IS NULL) AND (pessoa_id IS NULL)) OR ((grupo_id IS NULL) AND ((usuario_id IS NOT NULL) OR (pessoa_id IS NOT NULL)))'] {
  id uuid [pk]
  compra_id uuid [not null, ref: > compra.id]
  usuario_id uuid [ref: > usuario.id, note: 'Favorecido produtor (XOR com grupo_id)']
  grupo_id uuid [ref: > grupo.id, note: 'Favorecido grupo (XOR com usuario_id)']
  pessoa_id uuid [ref: > grupo_pessoa.id, note: 'D42: favorecido pessoa do grupo (com ou sem conta). ck_repasse_favorecido: grupo sozinho OU (usuario e/ou pessoa); pessoa_id entra na UNIQUE']
  valor decimal(14,2) [not null]
  pix_key varchar(255) [note: 'Snapshot da chave no momento do repasse']
  metodo varchar(20) [not null, note: 'pix_manual | efi_envio | simulado']
  e2e_id varchar(100)
  observacao text
  pago_por uuid [not null, ref: > usuario.id]
  pago_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  papel varchar(20) [not null, default: 'produtor', note: 'produtor | entrega — a que título recebe. Entra na UNIQUE (compra × favorecido × papel) porque a mesma pessoa pode ter produzido E entregado a mesma compra.']
  lote_id uuid [ref: > grupo_repasse_lote.id, note: 'Nullable — repasse pago dentro de um lote do grupo']
  indexes {
    compra_id [name: 'idx_repasse_compra']
    grupo_id [name: 'idx_repasse_grupo_id_fk']
    lote_id [name: 'idx_repasse_lote']
    pago_em [name: 'idx_repasse_pago_em', note: 'ordem: pago_em DESC']
    pessoa_id [name: 'idx_repasse_pessoa_id_fk']
    usuario_id [name: 'idx_repasse_usuario_id_fk']
    compra_id [unique, name: 'uq_repasse_entrega_unica', note: 'Parcial: WHERE papel = \'entrega\'']
  }
}

Table avaliacao_produto [headercolor: #2c3e50, note: 'Product reviews and ratings — CHECK: (nota >= 1) AND (nota <= 5)'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  usuario_id uuid [not null, ref: > usuario.id]
  nota int [not null, note: 'Rating from 1 to 5 stars']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_id, usuario_id) [unique, name: 'avaliacao_produto_produto_id_usuario_id_key']
    produto_id [name: 'idx_avaliacao_produto_produto_id']
    usuario_id [name: 'idx_avaliacao_produto_usuario_id']
  }
}

Table avaliacao_produto_comentario [headercolor: #2c3e50, note: 'Comments on product reviews'] {
  id uuid [pk]
  avaliacao_produto_id uuid [not null, ref: > avaliacao_produto.id]
  comentario text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table avaliacao_vendedor [headercolor: #2c3e50, note: 'Seller reviews and ratings — CHECK: (nota >= 1) AND (nota <= 5)'] {
  id uuid [pk]
  usuario_vendedor_id uuid [ref: > usuario.id, note: 'User seller being reviewed']
  grupo_vendedor_id uuid [ref: > grupo.id, note: 'Group seller being reviewed']
  comprador_id uuid [not null, ref: > usuario.id, note: 'Buyer leaving review']
  nota int [not null, note: 'Rating from 1 to 5 stars']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (usuario_vendedor_id, grupo_vendedor_id, comprador_id) [unique, name: 'avaliacao_vendedor_usuario_vendedor_id_grupo_vendedor_id_co_key']
    comprador_id [name: 'idx_avaliacao_vendedor_comprador_id']
    grupo_vendedor_id [name: 'idx_avaliacao_vendedor_grupo_vendedor_id', note: 'Parcial: WHERE grupo_vendedor_id IS NOT NULL']
    usuario_vendedor_id [name: 'idx_avaliacao_vendedor_usuario_vendedor_id', note: 'Parcial: WHERE usuario_vendedor_id IS NOT NULL']
  }
}

Table carrinho_item [headercolor: #3498DB, note: 'Persistent shopping cart — one row per (usuario, variant) — CHECK: quantidade > 0'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id, note: 'Cascades on variant delete so a cart never points at a removed tipo']
  quantidade int [not null, note: 'Desired pack count; actual stock re-checked at checkout']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    usuario_id [name: 'carrinho_item_usuario_id_idx']
    (usuario_id, produto_unidade_tipo_id) [unique, name: 'carrinho_item_usuario_id_produto_unidade_tipo_id_key']
  }
}

Table notificacao [headercolor: #9b59b6, note: 'Per-user notifications (order events, reviews, chat). ref_tipo/ref_id soft-link the source entity.'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id, note: 'Recipient']
  tipo varchar(40) [not null, note: 'pedido_pago | pedido_entregue | nova_avaliacao | nova_mensagem ...']
  titulo varchar(160) [not null]
  corpo text
  ref_tipo varchar(40) [note: 'compra | produto_venda | avaliacao | conversa']
  ref_id uuid [note: 'Soft link (no FK)']
  dados jsonb [note: 'Small render/deeplink payload']
  lida boolean [not null, default: false]
  lida_at timestamp(3)
  created_by uuid [ref: > usuario.id, note: 'Actor that triggered it; null for system events']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (usuario_id, lida, created_at) [name: 'idx_notificacao_usuario_unread', note: 'ordem: created_at DESC']
  }
}

Table device_detail [headercolor: #126E7A] {
  id uuid [pk]
  fingerprint_hash varchar(128)
  mac_address varchar(17)
  user_agent text
  device_type varchar(50)
  screen_resolution varchar(20)
  screen_color_depth int
  pixel_ratio decimal(3,2)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    fingerprint_hash [name: 'device_detail_fingerprint_hash_idx']
  }
}

Table forbidden_device [headercolor: #126E7A] {
  id uuid [pk]
  device_detail_id uuid [not null, ref: > device_detail.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  forbidden_by uuid [ref: > usuario.id]
  unforbidden boolean [not null, default: false]
  unforbidden_at timestamp(3)
  unforbidden_by uuid [ref: > usuario.id]
  reason varchar(255)
  detalhes jsonb
  indexes {
    unforbidden [name: 'idx_forbidden_device_unforbidden']
  }
}

Table sessao_detail [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id]
  sessao_id uuid [ref: > sessao.id]
  device_detail_id uuid [ref: > device_detail.id]
  logout_time timestamp(3)
  two_factor_attempt_id uuid [ref: > two_factor_attempt.id]
  login_attempt_id uuid [ref: > login_attempt.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  revoked boolean [not null, default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  revoked_reason varchar(100)
  suspicious_device_id uuid [ref: > device_detail.id]
  indexes {
    sessao_id [name: 'idx_sessao_detail_sessao_id_fk']
    usuario_id [name: 'idx_sessao_detail_usuario_id_fk']
    device_detail_id [name: 'sessao_detail_device_idx']
  }
}

Table sessao_ip_log [headercolor: #126E7A] {
  id uuid [pk]
  sessao_id uuid [not null, ref: > sessao.id]
  ip_address varchar(45) [not null]
  recorded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    sessao_id [name: 'idx_sessao_ip_log_sessao_id_fk']
  }
}

Table termos_de_uso [headercolor: #011B4E, note: 'Master table for terms of use document versions'] {
  id uuid [pk]
  text text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  data_limite timestamp(3)
  revoked boolean [not null, default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
}

Table usuario_termos_de_uso [headercolor: #011B4E, note: 'Terms of use acceptance records by users'] {
  id uuid [pk]
  termos_de_uso_id uuid [not null, ref: > termos_de_uso.id]
  usuario_id uuid [not null, ref: > usuario.id]
  signed boolean [not null, default: false]
  signed_at timestamp(3)
  revoked boolean [not null, default: false]
  revoked_at timestamp(3)
  signed_ip varchar(45)
  signed_user_agent varchar(255)
  signed_text_sha256 char(64)
  indexes {
    usuario_id [name: 'idx_usuario_termos_de_uso_usuario_id_fk']
  }
}

Table politica_de_privacidade [headercolor: #011B4E, note: 'Master table for privacy policy document versions'] {
  id uuid [pk]
  text text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  data_limite timestamp(3)
  revoked boolean [not null, default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
}

Table usuario_politica_de_privacidade [headercolor: #011B4E, note: 'Privacy policy acceptance records by users'] {
  id uuid [pk]
  politica_de_privacidade_id uuid [not null, ref: > politica_de_privacidade.id]
  usuario_id uuid [not null, ref: > usuario.id]
  signed boolean [not null, default: false]
  signed_at timestamp(3)
  revoked boolean [not null, default: false]
  revoked_at timestamp(3)
  signed_ip varchar(45)
  signed_user_agent varchar(255)
  signed_text_sha256 char(64)
  indexes {
    usuario_id [name: 'idx_usuario_politica_de_privacidade_usuario_id_fk']
  }
}

Table suspicious_activity_log [headercolor: #16a085, note: 'Security threat detection log'] {
  id uuid [pk]
  device_detail_id uuid [ref: > device_detail.id, note: 'Made optional to log IP spoofing from unknown devices']
  sessao_id uuid [ref: > sessao.id]
  login_attempt_id uuid [ref: > login_attempt.id]
  two_factor_attempt_id uuid [ref: > two_factor_attempt.id]
  password_reset_attempt_id uuid [ref: > password_reset_attempt.id]
  forbidden_user_activity_log_id uuid [ref: > user_activity_log.id]
  risk_score int [note: 'Risk severity: 3-10']
  reason varchar(255) [note: 'brute_force_attack, tor_network_access, credential_stuffing, etc.']
  auto_action_taken varchar(100) [note: 'session_revoked, device_blacklisted, account_locked, etc.']
  details jsonb [note: 'Snapshot do detector: em concurrent_session_anomaly, as sessões simultâneas (IP, localidade, dispositivo, criada em, último uso).']
  reviewed_by uuid [ref: > usuario.id, note: 'Admin who reviewed this threat']
  reviewed_at timestamp(3) [note: 'When admin reviewed']
  review_note text [note: 'Admin review notes']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    created_at [name: 'idx_suspicious_activity_created', note: 'ordem: created_at DESC']
    (device_detail_id, created_at) [name: 'idx_suspicious_activity_device_created', note: 'ordem: created_at DESC']
    reason [name: 'idx_suspicious_activity_reason', note: 'Parcial: WHERE reason IS NOT NULL']
    (reviewed_by, reviewed_at) [name: 'idx_suspicious_activity_reviewed', note: 'Parcial: WHERE reviewed_by IS NOT NULL — ordem: reviewed_at DESC']
    risk_score [name: 'idx_suspicious_activity_risk_score', note: 'Parcial: WHERE risk_score IS NOT NULL — ordem: risk_score DESC']
    created_at [name: 'idx_suspicious_activity_unreviewed', note: 'Parcial: WHERE reviewed_by IS NULL — ordem: created_at DESC']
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
  risk_score int [not null, note: 'Risk score: 3-10']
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
  execution_time_ms int [note: 'How long action took to execute (ms)']
  error_message text [note: 'Error details if action failed']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    action_status [name: 'idx_auto_action_log_action_status']
    action_type [name: 'idx_auto_action_log_action_type']
    device_detail_id [name: 'idx_auto_action_log_device']
    executed_at [name: 'idx_auto_action_log_executed_at', note: 'ordem: executed_at DESC']
    (reviewed_by, reviewed_at) [name: 'idx_auto_action_log_reviewed', note: 'Parcial: WHERE reviewed_by IS NOT NULL — ordem: reviewed_at DESC']
    risk_score [name: 'idx_auto_action_log_risk_score', note: 'ordem: risk_score DESC']
    (action_type, action_status, executed_at) [name: 'idx_auto_action_log_stats']
    suspicious_activity_log_id [name: 'idx_auto_action_log_suspicious_activity']
    executed_at [name: 'idx_auto_action_log_unreviewed', note: 'Parcial: WHERE reviewed_by IS NULL — ordem: executed_at DESC']
    usuario_id [name: 'idx_auto_action_log_usuario', note: 'Parcial: WHERE usuario_id IS NOT NULL']
  }
}

Table ip_block [headercolor: #16a085, note: 'Tracks blocked IP addresses with time-based expiry and manual unblock support'] {
  id uuid [pk]
  ip_address varchar(45) [not null, note: 'IPv4 or IPv6 address to block']
  blocked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  expires_at timestamp(3) [not null, note: 'When this block expires']
  reason text [not null, note: 'Why this IP was blocked']
  risk_score int [note: 'Threat severity: 1-10']
  blocked_by uuid [ref: > usuario.id, note: 'Admin who blocked (null = automatic)']
  auto_action_log_id uuid [ref: > auto_action_log.id, note: 'Auto-action that triggered this block']
  unblocked_at timestamp(3) [note: 'When this block was manually removed']
  unblocked_by uuid [ref: > usuario.id, note: 'Admin who unblocked']
  unblock_reason text [note: 'Why this block was removed']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (ip_address, expires_at) [name: 'idx_ip_block_active', note: 'Parcial: WHERE unblocked_at IS NULL']
    auto_action_log_id [name: 'idx_ip_block_auto_action']
    (ip_address, blocked_at) [name: 'idx_ip_block_lookup']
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
  indexes {
    tabela_id [name: 'idx_tabela_modificada_tabela_id']
    tabela_id [name: 'tabela_modificada_tabela_idx']
  }
}

Table user_activity_log [headercolor: #16a085] {
  id uuid [pk]
  sessao_detail_id uuid [ref: > sessao_detail.id]
  sessao_id uuid [ref: > sessao.id, note: 'Sessão que fez a requisição (desde 2026-11-03). Filtro "atividade por sessão" no painel de segurança. NULL no histórico anterior e quando a sessão expirada foi apagada.']
  usuario_id uuid [not null, ref: > usuario.id]
  device_detail_id uuid [ref: > device_detail.id]
  ip_address varchar(45) [note: 'IP address where action was performed']
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  http_method varchar(10)
  endpoint varchar(255)
  status_code int
  tabela_modificada_id uuid [ref: > tabela_modificada.id]
  usuario_termos_de_uso_id uuid [ref: > usuario_termos_de_uso.id]
  usuario_politica_de_privacidade_id uuid [ref: > usuario_politica_de_privacidade.id]
  porta_origem int
  indexes {
    (device_detail_id, timestamp) [name: 'idx_user_activity_log_device_timestamp', note: 'Parcial: WHERE device_detail_id IS NOT NULL — ordem: "timestamp" DESC']
    (sessao_id, timestamp) [name: 'idx_user_activity_log_sessao_timestamp', note: 'Parcial: WHERE sessao_id IS NOT NULL — ordem: "timestamp" DESC']
    tabela_modificada_id [name: 'idx_user_activity_log_tabela_modificada', note: 'Parcial: WHERE tabela_modificada_id IS NOT NULL']
    timestamp [name: 'idx_user_activity_log_timestamp', note: 'ordem: "timestamp" DESC']
    (usuario_id, timestamp) [name: 'idx_user_activity_log_usuario_timestamp', note: 'ordem: "timestamp" DESC']
  }
}

Table usuario_nome [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  nome varchar(255) [not null]
  indexes {
    (usuario_id, timestamp) [name: 'usuario_nome_user_ts_idx', note: 'ordem: "timestamp" DESC']
  }
}

Table usuario_username_slug [headercolor: #4B82B0, note: 'Histórico append-only do @username do usuário (auditoria: quem era @x em tal data; por quais @ a conta passou). — CHECK: origem IN (\'alteracao\', \'backfill\')'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  username_slug varchar(100) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  origem varchar(20) [not null, default: 'alteracao', note: 'alteracao | backfill']
  registrado_por uuid [ref: > usuario.id]
  indexes {
    (username_slug, timestamp) [name: 'idx_usuario_username_slug_slug', note: 'ordem: "timestamp" DESC']
    (usuario_id, timestamp) [name: 'idx_usuario_username_slug_usuario', note: 'ordem: "timestamp" DESC']
  }
}

Table login_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id]
  device_detail_id uuid [ref: > device_detail.id]
  email varchar(255)
  success boolean [not null]
  attempt_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  failure_reason varchar(255)
  ip_address varchar(45)
  ip_faixa varchar(45)
  aparelho_conhecido_id uuid [ref: > usuario_aparelho_conhecido.id]
  porta_origem int
  indexes {
    (aparelho_conhecido_id, attempt_time) [name: 'idx_login_attempt_aparelho_conhecido_time', note: 'Parcial: WHERE aparelho_conhecido_id IS NOT NULL — ordem: attempt_time DESC']
    (device_detail_id, ip_faixa, attempt_time) [name: 'idx_login_attempt_device_faixa_time', note: 'Parcial: WHERE device_detail_id IS NOT NULL — ordem: attempt_time DESC']
    (success, attempt_time) [name: 'idx_login_attempt_success_time', note: 'ordem: attempt_time DESC']
    attempt_time [name: 'idx_login_attempt_time', note: 'ordem: attempt_time DESC']
    (usuario_id, attempt_time) [name: 'idx_login_attempt_usuario_time', note: 'Parcial: WHERE usuario_id IS NOT NULL — ordem: attempt_time DESC']
  }
}

Table usuario_lockout [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  locked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  locked_until timestamp(3) [not null]
  reason varchar(255) [note: 'Why the account was locked']
  device_detail_id uuid [ref: > device_detail.id]
  locked_by uuid [ref: > usuario.id]
  unlocked_at timestamp(3)
  unlocked_by uuid [ref: > usuario.id]
  detalhes jsonb
  indexes {
    locked_until [name: 'idx_usuario_lockout_locked_until', note: 'ordem: locked_until DESC']
    (usuario_id, locked_until) [name: 'idx_usuario_lockout_usuario_locked_until', note: 'ordem: locked_until DESC']
  }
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
  indexes {
    device_detail_id [name: 'usuario_trusted_device_device_idx']
    (usuario_id, device_detail_id) [name: 'usuario_trusted_device_user_device_idx']
  }
}

Table usuario_forbidden_device [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  device_detail_id uuid [not null, ref: > device_detail.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  forbidden_by uuid [ref: > usuario.id]
  unforbidden boolean [not null, default: false]
  unforbidden_at timestamp(3)
  unforbidden_by uuid [ref: > usuario.id]
  reason varchar(255)
  detalhes jsonb
  indexes {
    (usuario_id, unforbidden) [name: 'idx_usuario_forbidden_device_usuario_unforbidden']
    device_detail_id [name: 'usuario_forbidden_device_device_idx']
  }
}

Table two_factor_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  device_detail_id uuid [ref: > device_detail.id]
  attempt_type varchar(30) [not null]
  method varchar(20)
  success boolean [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  failure_reason varchar(255)
  indexes {
    created_at [name: 'idx_two_factor_attempt_created', note: 'ordem: created_at DESC']
    (method, created_at) [name: 'idx_two_factor_attempt_method_created', note: 'Parcial: WHERE method IS NOT NULL — ordem: created_at DESC']
    (usuario_id, created_at) [name: 'idx_two_factor_attempt_usuario_created', note: 'ordem: created_at DESC']
  }
}

Table two_factor_email_otp [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  code_hash varchar(255) [not null]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    usuario_id [name: 'idx_two_factor_email_otp_usuario_id_fk']
  }
}

Table two_factor_recovery [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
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
  usuario_id uuid [not null, ref: > usuario.id]
  enabled boolean [not null]
  activated_by uuid [ref: > usuario.id]
  activated_at timestamp(3)
  cancelled_by uuid [ref: > usuario.id]
  cancelled_at timestamp(3)
  indexes {
    (usuario_id, activated_at) [name: 'idx_utfme_usuario_id', note: 'ordem: activated_at DESC']
  }
}

Table usuario_two_factor_mobile_required [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  required boolean [not null]
  activated_by uuid [ref: > usuario.id]
  activated_at timestamp(3)
  cancelled_by uuid [ref: > usuario.id]
  cancelled_at timestamp(3)
  indexes {
    (usuario_id, activated_at) [name: 'idx_utfmr_usuario_id', note: 'ordem: activated_at DESC']
  }
}

Table usuario_two_factor_email_enabled [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  enabled boolean [not null]
  activated_by uuid [ref: > usuario.id]
  activated_at timestamp(3)
  cancelled_by uuid [ref: > usuario.id]
  cancelled_at timestamp(3)
  indexes {
    (usuario_id, activated_at) [name: 'idx_utfee_usuario_id', note: 'ordem: activated_at DESC']
  }
}

Table password_reset_token [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  token varchar(128) [not null, unique]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  revoked boolean [not null, default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    usuario_id [name: 'idx_password_reset_token_usuario_id_fk']
  }
}

Table password_reset_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id]
  email varchar(100) [not null]
  success boolean [not null]
  ip_address varchar(45)
  failure_reason varchar(255)
  attempted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  device_detail_asking_id uuid [ref: > device_detail.id]
  device_detail_confirmation_id uuid [ref: > device_detail.id]
  indexes {
    device_detail_asking_id [name: 'password_reset_attempt_asking_device_idx']
    attempted_at [name: 'password_reset_attempt_attempted_at_idx', note: 'ordem: attempted_at DESC']
  }
}

Table usuario_password [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  senha_hash varchar(128) [not null]
  device_detail_id uuid [ref: > device_detail.id]
  created_by uuid [not null, ref: > usuario.id]
  is_one_time boolean [not null, default: false]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (usuario_id, created_at) [name: 'idx_usuario_password_usuario_id_fk', note: 'ordem: created_at DESC']
  }
}

Table usuario_endereco [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  endereco_id uuid [not null, ref: > endereco.id]
  modified_by uuid [not null, ref: > usuario.id]
  modification_type varchar(20) [not null]
  publico boolean [not null, default: false, note: '"Visible on the person\'s public profile when TRUE. Event-sourced like modification_type: the latest non-DELETE row for an endereco_id carries the current value."']
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    usuario_id [name: 'idx_usuario_endereco_usuario_id_fk']
  }
}

Table usuario_imagem [headercolor: #000000] {
  usuario_id uuid [not null, ref: > usuario.id]
  imagem_id uuid [not null, ref: > imagem.id]
  modified_by uuid [not null, ref: > usuario.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: false]
  indexes {
    (usuario_id, imagem_id, timestamp) [pk]
  }
}

Table usuario_funcionalidade_acesso [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  funcionalidade_id uuid [not null, ref: > funcionalidade.id]
  acesso_id uuid [not null, ref: > acesso.id]
  granted_by uuid [not null, ref: > usuario.id]
  granted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  indexes {
    usuario_id [name: 'idx_usuario_funcionalidade_acesso_usuario_id_fk']
  }
}

Table usuario_follow [headercolor: #4B82B0, note: 'One-way follow relationships. Mutual = friendship for visibility purposes. — CHECK: follower_id <> followed_id'] {
  id uuid [pk]
  follower_id uuid [not null, ref: > usuario.id, note: 'The user doing the following.']
  followed_id uuid [not null, ref: > usuario.id, note: 'The user being followed.']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    followed_id [name: 'idx_usuario_follow_followed']
    follower_id [name: 'idx_usuario_follow_follower']
    (follower_id, followed_id) [unique, name: 'usuario_follow_follower_id_followed_id_key']
  }
}

Table usuario_block [headercolor: #4B82B0, note: 'User blocks. blocker_id has hidden their content from blocked_id. — CHECK: blocker_id <> blocked_id'] {
  id uuid [pk]
  blocker_id uuid [not null, ref: > usuario.id]
  blocked_id uuid [not null, ref: > usuario.id]
  reason text [note: 'Optional free-text reason captured at block time (for the blockers own records).']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    blocked_id [name: 'idx_usuario_block_blocked']
    blocker_id [name: 'idx_usuario_block_blocker']
    (blocker_id, blocked_id) [unique, name: 'usuario_block_blocker_id_blocked_id_key']
  }
}

Table trabalho_registro [headercolor: #2ECC71, note: 'Hours of own work logged on a produto artesanal or anúncio from Minhas finanças ("+ hr trabalhada"). Time only, no money: the finance panel derives R$/h as (earned − spent) ÷ hours. Never part of the ledger totals. — CHECK: horas > (0); ((hora_inicio_min IS NULL) AND (hora_fim_min IS NULL)) OR (((hora_inicio_min >= 0) AND (hora_inicio_min <= 1439)) AND ((hora_fim_min >= 1) AND (hora_fim_min <= 1440)) AND (hora_fim_min > hora_inicio_min)); (( CASE     WHEN (produto_artesanal_id IS NOT NULL) THEN 1     ELSE 0 END + CASE     WHEN (produto_venda_id IS NOT NULL) THEN 1     ELSE 0 END) <= 1) AND ((produto_artesanal_id IS NOT NULL) OR (produto_venda_id IS NOT NULL) OR (atividade_id IS NOT NULL))'] {
  id uuid [pk]
  horas decimal(10,2) [not null, note: 'Hours worked (> 0, half-hour steps in the UI).']
  nota varchar(255) [note: 'Optional free-text note ("capina", "embalar").']
  data_trabalho date [note: 'Optional date the work happened (period filter falls back to created_at).']
  produto_artesanal_id uuid [ref: > produto_artesanal.id, note: 'Target produto artesanal (personal ledger only — produtos artesanais have no grupo axis).']
  atividade_id uuid [ref: > atividade.id, note: 'Opcional — a atividade em que as horas foram gastas']
  grupo_id uuid [ref: > grupo.id, note: 'Lens: set when logged while acting as a grupo — belongs to the grupo\'s ledger; created_by still names the human.']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  produto_venda_id uuid [ref: > produto_venda.id, note: 'Target anúncio (2026-10-23): the Finanças card is the anúncio (D67); under the grupo lens these are the MEMBER\'s own hours (created_by) on the grupo\'s anúncio — the "Minhas finanças" face derives R$/h from their quinhão.']
  hora_inicio_min smallint [note: 'Start of the work, minutes since midnight (0..1439); NULL when only the duration was given. Paired with hora_fim_min.']
  hora_fim_min smallint [note: 'End of the work, minutes since midnight (1..1440, > start); horas = (fim − início) ÷ 60.']
  chave_envio uuid [note: 'Código gerado pela tela a cada formulário aberto: o mesmo envio repetido não grava duas vezes (2026-11-13).']
  indexes {
    atividade_id [name: 'idx_trabalho_registro_atividade_id', note: 'Parcial: WHERE atividade_id IS NOT NULL']
    created_by [name: 'idx_trabalho_registro_created_by']
    grupo_id [name: 'idx_trabalho_registro_grupo_id', note: 'Parcial: WHERE grupo_id IS NOT NULL']
    produto_artesanal_id [name: 'idx_trabalho_registro_produto_artesanal_id', note: 'Parcial: WHERE produto_artesanal_id IS NOT NULL']
    produto_venda_id [name: 'idx_trabalho_registro_produto_venda_id', note: 'Parcial: WHERE produto_venda_id IS NOT NULL']
    (created_by, chave_envio) [unique, name: 'uq_trabalho_registro_chave_envio', note: 'Parcial: WHERE chave_envio IS NOT NULL']
  }
}

Table entrega_local_cidade [headercolor: #2ECC71, note: 'Cidades onde o vendedor (ou grupo) faz entrega LOCAL além do próprio município. Exatamente um de usuario_id/grupo_id (CHECK). FreteService casa o destino por ibge_code, senão por (cidade, uf). | CHECK: (usuario_id IS NULL) <> (grupo_id IS NULL) — CHECK: (usuario_id IS NULL) <> (grupo_id IS NULL)'] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id, note: 'XOR com grupo_id']
  grupo_id uuid [ref: > grupo.id]
  cidade varchar(120) [not null]
  uf varchar(2) [not null]
  ibge_code varchar(10)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    grupo_id [name: 'idx_entrega_local_cidade_grupo']
    usuario_id [name: 'idx_entrega_local_cidade_usuario']
  }
}

Table grupo_repasse_lote [headercolor: #E74C3C, note: 'Pagamento em LOTE do grupo a um favorecido: soma vários repasses (repasse.lote_id aponta para cá). papel=entrega → o favorecido é quem entregou. Guarda auditoria do Pix (copia-e-cola + KEY do QR no bucket privado). | CHECK: (produtor_id IS NOT NULL) OR (pessoa_id IS NOT NULL); papel IN (\'produtor\', \'entrega\') — CHECK: papel IN (\'produtor\', \'entrega\'); (produtor_id IS NOT NULL) OR (pessoa_id IS NOT NULL)'] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  produtor_id uuid [ref: > usuario.id, note: 'Favorecido (nome histórico; com papel=entrega é o entregador)']
  pessoa_id uuid [ref: > grupo_pessoa.id]
  valor decimal(14,2) [not null]
  observacao text
  pago_por uuid [not null]
  pago_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  confirmado_em timestamp(3) [note: 'Quando o favorecido confirmou o recebimento']
  papel varchar(20) [not null, default: 'produtor', note: 'produtor | entrega']
  qr_code_text text [note: 'Copia-e-cola Pix gerado para este lote no ato do pagamento (auditoria).']
  qr_code_key varchar(500) [note: 'KEY do PNG do QR no bucket PRIVADO (qrcodes/repasses/); leitura só via proxy autenticado.']
  substituido_por uuid [ref: > grupo_repasse_lote.id, note: 'Lote que substituiu este (pago de novo após contestação). Não nulo = histórico, fora das listas.']
  contestado_em timestamp(3) [note: 'Favorecido disse "não recebi" num lote sem comprovante próprio; comprovante posterior não recusado levanta.']
  contestado_motivo varchar(500)
  indexes {
    (grupo_id, pago_em) [name: 'idx_grupo_repasse_lote_grupo', note: 'ordem: pago_em DESC']
    (pessoa_id, confirmado_em) [name: 'idx_grupo_repasse_lote_pessoa', note: 'Parcial: WHERE pessoa_id IS NOT NULL']
    (produtor_id, confirmado_em) [name: 'idx_grupo_repasse_lote_produtor']
    substituido_por [name: 'idx_grupo_repasse_lote_substituido', note: 'Parcial: WHERE substituido_por IS NOT NULL']
  }
}

Table grupo_repasse_comprovante [headercolor: #E74C3C, note: 'Comprovante (imagem) enviado pelo pagador do lote; o favorecido pode rejeitar com motivo — histórico append-only por lote.'] {
  id uuid [pk]
  lote_id uuid [not null, ref: > grupo_repasse_lote.id]
  imagem_id uuid [not null]
  enviado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  rejeitado_em timestamp(3)
  rejeitado_por uuid
  motivo varchar(500)
  indexes {
    (lote_id, enviado_em) [name: 'idx_grupo_repasse_comprovante_lote', note: 'ordem: enviado_em DESC']
  }
}

Table grupo_vendedor_autorizacao [headercolor: #2ECC71, note: 'Fila de aprovação de venda dos GRUPOS: o dono solicita, admin da plataforma aprova. Última linha aprovada = grupo autorizado a anunciar. — CHECK: status IN (\'pendente\', \'aguardando_documento\', \'aprovada\', \'rejeitada\', \'revogada\')'] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  requested_by uuid [not null, ref: > usuario.id]
  status varchar(20) [not null, default: 'pendente', note: 'pendente | aprovada | rejeitada | revogada']
  observacao text
  submitted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  reviewed_by uuid [ref: > usuario.id]
  reviewed_at timestamp(3)
  rejection_reason text
  documento_pedido varchar(120)
  documento_pedido_mensagem text
  documento_pedido_em timestamp(3)
  documento_pedido_por uuid [ref: > usuario.id]
  indexes {
    (grupo_id, status) [name: 'idx_grupo_vendedor_autorizacao_grupo_status']
    (status, submitted_at) [name: 'idx_grupo_vendedor_autorizacao_pending', note: 'Parcial: WHERE status = \'pendente\'']
  }
}

Table grupo_vendedor_autorizacao_evento [headercolor: #2ECC71, note: 'Histórico append-only das decisões (aprovada/rejeitada/revogada/reativada) de cada grupo_vendedor_autorizacao. — CHECK: acao IN (\'aprovada\', \'rejeitada\', \'revogada\', \'reativada\', \'documento_pedido\', \'documento_enviado\')'] {
  id uuid [pk]
  autorizacao_id uuid [not null, ref: > grupo_vendedor_autorizacao.id]
  acao varchar(20) [not null, note: 'aprovada | rejeitada | revogada | reativada']
  motivo text
  por uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (autorizacao_id, created_at) [name: 'idx_grupo_vendedor_autorizacao_evento_aut']
  }
}

Table produto_evento [headercolor: #2ECC71, note: 'Append-only audit trail of listing edits'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  tipo varchar(60) [not null, note: 'Event kind, e.g. titulo_alterado / aprovado / enviado_para_aprovacao']
  detalhe text [note: 'Human-readable detail for display; not parsed']
  created_by uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_id, created_at) [name: 'idx_produto_evento_produto_id']
  }
}

Table produto_venda_responsavel_historico [headercolor: #2ECC71, note: 'Trilha de auditoria do responsável ("de quem é") de um anúncio do grupo: cada definição/troca, nome na época, quem registrou e quando.'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  responsavel_pessoa_id uuid [ref: > grupo_pessoa.id, note: 'NULL = passou a ser do grupo']
  pessoa_nome varchar(120) [note: 'nome na hora do registro']
  origem varchar(20) [not null, note: 'criacao | herdado | edicao']
  registrado_por uuid [ref: > usuario.id]
  registrado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    responsavel_pessoa_id [name: 'idx_produto_venda_responsavel_historico_pessoa', note: 'Parcial: WHERE responsavel_pessoa_id IS NOT NULL']
    (produto_id, registrado_em) [name: 'idx_produto_venda_responsavel_historico_produto', note: 'ordem: registrado_em DESC']
  }
}

Table produto_venda_atividade [headercolor: #2ECC71, note: 'Proveniência N:N do anúncio: cada atividade (plantio/colheita/fabricação) vinculada, quem vinculou e quando.'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  atividade_id uuid [not null, ref: > atividade.id]
  vinculado_por uuid [ref: > usuario.id]
  vinculado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    atividade_id [name: 'idx_produto_venda_atividade_atividade']
    (produto_id, atividade_id) [unique, name: 'uq_produto_venda_atividade']
  }
}

Table push_subscription [headercolor: #9b59b6, note: 'Inscrições Web Push do navegador (endpoint + chaves VAPID do cliente). Uma por endpoint; usuário pode ter várias (dispositivos).'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  endpoint varchar(500) [not null, unique]
  p256dh varchar(255) [not null]
  auth varchar(255) [not null]
  user_agent varchar(255)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    usuario_id [name: 'idx_push_subscription_usuario']
  }
}

Table usuario_identidade [headercolor: #4B82B0, note: 'Documento de identidade do usuário (bucket privado) — exigido para a lente de grupo; aprovado pela moderação. Fica após a aprovação (é identificação, não papelada de revisão). — CHECK: status IN (\'pendente\', \'aprovada\', \'rejeitada\')'] {
  id uuid [pk]
  usuario_id uuid [not null, unique, ref: > usuario.id]
  imagem_id uuid [not null, ref: > imagem.id]
  status varchar(20) [not null, default: 'pendente', note: 'pendente | aprovada | rejeitada']
  enviado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  reviewed_by uuid [ref: > usuario.id]
  reviewed_at timestamp(3)
  rejection_reason varchar(500)
  indexes {
    (status, enviado_em) [name: 'idx_usuario_identidade_pending', note: 'Parcial: WHERE status = \'pendente\'']
  }
}

Table admin_action_log [headercolor: #126E7A] {
  id uuid [pk]
  admin_id uuid [not null, ref: > usuario.id]
  action varchar(64) [not null]
  target_type varchar(64)
  target_id varchar(255)
  reason varchar(500)
  metadata jsonb
  ip_address varchar(64)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (admin_id, created_at) [name: 'admin_action_log_admin_created_idx', note: 'ordem: created_at DESC']
    created_at [name: 'admin_action_log_created_idx', note: 'ordem: created_at DESC']
    (target_type, target_id) [name: 'admin_action_log_target_idx']
  }
}

Table usuario_email_opt_out [headercolor: #4B82B0, note: 'Descadastro de e-mail por categoria de aviso (linha presente = não enviar).'] {
  usuario_id uuid [not null, ref: > usuario.id]
  categoria varchar(40) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (usuario_id, categoria) [pk]
  }
}

Table vitrine_visita [headercolor: #2ECC71, note: 'Origem de cada visita a uma vitrine pública (/u, /g): instagram, whatsapp, facebook, telegram, tiktok, google, interno, direto, outro. Sem IP nem visitante; só para medir canal. — CHECK: vitrine_tipo IN (\'usuario\', \'grupo\')'] {
  id uuid [pk]
  vitrine_tipo varchar(10) [not null]
  vitrine_slug varchar(100) [not null]
  produto_id uuid [note: 'Anúncio marcado no link (?produto=) quando a visita veio do "Compartilhar" de um card.']
  origem varchar(20) [not null]
  origem_detalhe varchar(200) [note: 'Host do referrer ou utm_source bruto quando a origem é "outro"; ajuda a descobrir canais novos.']
  navegador_embutido varchar(20) [note: 'App cujo navegador interno abriu a página (instagram, facebook, whatsapp, tiktok, telegram), pelo User-Agent.']
  utm_source varchar(100)
  utm_medium varchar(100)
  utm_campaign varchar(100)
  visitante_logado boolean [not null, default: false]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (origem, created_at) [name: 'vitrine_visita_origem_created_idx', note: 'ordem: created_at DESC']
    (vitrine_tipo, vitrine_slug, created_at) [name: 'vitrine_visita_vitrine_created_idx', note: 'ordem: created_at DESC']
  }
}

Table compra_bloqueio_comprador [headercolor: #c0392b, note: 'D56: vendedor/grupo que não aceita mais pedidos de um comprador (nasce da recusa de comprovante). Escopo: a relação dos dois. Reversível. — CHECK: (((usuario_vendedor_id IS NOT NULL)) + ((grupo_vendedor_id IS NOT NULL))) = 1; comprador_id <> usuario_vendedor_id'] {
  id uuid [pk]
  comprador_id uuid [not null, ref: > usuario.id]
  usuario_vendedor_id uuid [ref: > usuario.id]
  grupo_vendedor_id uuid [ref: > grupo.id]
  criado_por uuid [not null, ref: > usuario.id]
  compra_id uuid [ref: > compra.id]
  motivo text
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  revogado_em timestamp(3)
  revogado_por uuid [ref: > usuario.id]
  indexes {
    comprador_id [name: 'idx_compra_bloqueio_comprador', note: 'Parcial: WHERE revogado_em IS NULL']
    grupo_vendedor_id [name: 'idx_compra_bloqueio_grupo', note: 'Parcial: WHERE revogado_em IS NULL']
    usuario_vendedor_id [name: 'idx_compra_bloqueio_vendedor', note: 'Parcial: WHERE revogado_em IS NULL']
    (comprador_id, grupo_vendedor_id) [unique, name: 'uq_compra_bloqueio_grupo', note: 'Parcial: WHERE (revogado_em IS NULL) AND (grupo_vendedor_id IS NOT NULL)']
    (comprador_id, usuario_vendedor_id) [unique, name: 'uq_compra_bloqueio_vendedor', note: 'Parcial: WHERE (revogado_em IS NULL) AND (usuario_vendedor_id IS NOT NULL)']
  }
}

Table compra_reembolso_comprovante [headercolor: #c0392b, note: 'Histórico append-only dos comprovantes do reembolso anexados pelo vendedor (Pix devolvido por fora). A linha mais recente é a vigente.'] {
  id uuid [pk]
  compra_id uuid [not null, ref: > compra.id]
  imagem_id uuid [ref: > imagem.id]
  enviado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  enviado_por uuid [ref: > usuario.id]
  e2e_id varchar(32)
  indexes {
    (compra_id, enviado_em) [name: 'idx_compra_reembolso_comprovante_compra', note: 'ordem: enviado_em DESC']
  }
}

Table security_alert_historico [headercolor: #126E7A, note: 'Episódios dos alertas de segurança calculados (aba Alertas): nasce ao aparecer, atualiza enquanto aparece, encerra ao sumir (revisado/condição passou). Append-only, sem FK: auditoria sobrevive à retenção dos logs. — CHECK: severidade IN (\'critical\', \'warning\', \'info\'); (encerrado_motivo IS NULL) OR (encerrado_motivo IN (\'revisado\', \'condicao_passou\'))'] {
  id uuid [pk]
  chave varchar(300) [not null, note: 'Identidade do alerta: tipo + referência (razão+usuário/aparelho, id da ação, id do bloqueio, usuário+data da quarentena, IP+fingerprint). Única entre os episódios abertos.']
  tipo varchar(40) [not null]
  severidade varchar(10) [not null]
  titulo varchar(300) [not null]
  descricao text [not null]
  related_table varchar(64)
  related_id varchar(255)
  metadata jsonb
  primeira_vez_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  ultima_vez_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  vezes_visto int [not null, default: 1]
  encerrado_em timestamp(3)
  encerrado_motivo varchar(40) [note: 'revisado = alguém marcou a atividade como revisada; condicao_passou = o alerta deixou de ser calculado (bloqueio venceu/estendido, quarentena liberada, janela de tempo passou, ação re-executada).']
  indexes {
    chave [unique, name: 'security_alert_historico_aberto_uidx', note: 'Parcial: WHERE encerrado_em IS NULL']
    (primeira_vez_em, ultima_vez_em) [name: 'security_alert_historico_periodo_idx', note: 'ordem: primeira_vez_em DESC, ultima_vez_em DESC']
    (tipo, primeira_vez_em) [name: 'security_alert_historico_tipo_idx', note: 'ordem: primeira_vez_em DESC']
  }
}

Table conta_exclusao_historico [headercolor: #4B82B0, note: 'CHECK: evento IN (\'exclusao_solicitada\', \'exclusao_cancelada\', \'exclusao_executada\', \'fiscal_retido\', \'conta_anterior_vinculada\', \'historico_recuperado_por\', \'fiscal_purgado\')'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  evento varchar(40) [not null]
  ator_id uuid [ref: > usuario.id]
  conta_relacionada_id uuid [ref: > usuario.id]
  ip varchar(45)
  detalhe text
  metadata jsonb
  criado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    conta_relacionada_id [name: 'idx_conta_exclusao_historico_relacionada']
    (usuario_id, criado_em) [name: 'idx_conta_exclusao_historico_usuario', note: 'ordem: criado_em DESC']
  }
}

Table card_historico [headercolor: #34495E, note: 'Edit history behind the "i" on each production / Finanças card: what changed, who, when. Partitioned like the ledger (grupo_id XOR usuario_id); area hides money events from members without financeiro access. — CHECK: entidade_tipo IN (\'anuncio\', \'produto_artesanal\', \'atividade_avulsa\'); area IN (\'producao\', \'financeiro\'); (grupo_id IS NULL) <> (usuario_id IS NULL)'] {
  id uuid [pk]
  entidade_tipo varchar(20) [not null]
  entidade_id uuid [not null]
  grupo_id uuid [ref: > grupo.id]
  usuario_id uuid [ref: > usuario.id]
  area varchar(12) [not null]
  acao varchar(40) [not null]
  descricao varchar(500) [not null, note: 'Human-readable pt-BR line shown as is ("Gasto “Soda” editado: valor R$ 12,00 → R$ 15,00").']
  registrado_por uuid [ref: > usuario.id]
  registrado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (entidade_tipo, entidade_id, registrado_em) [name: 'idx_card_historico_entidade', note: 'ordem: registrado_em DESC']
    grupo_id [name: 'idx_card_historico_grupo_id_fk']
    usuario_id [name: 'idx_card_historico_usuario_id_fk']
  }
}

Table produto_tag [headercolor: #2ECC71, note: 'Etiquetas (categorias livres) de anúncios, por dono da venda (pessoa ou grupo). — CHECK: (usuario_id IS NULL) <> (grupo_id IS NULL)'] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id]
  grupo_id uuid [ref: > grupo.id]
  nome varchar(40) [not null]
  nome_chave varchar(40) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (grupo_id, nome_chave) [unique, name: 'produto_tag_grupo_id_nome_chave_key']
    (usuario_id, nome_chave) [unique, name: 'produto_tag_usuario_id_nome_chave_key']
  }
}

Table produto_venda_tag [headercolor: #2ECC71] {
  produto_id uuid [not null, ref: > produto_venda.id]
  tag_id uuid [not null, ref: > produto_tag.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_id, tag_id) [pk]
    tag_id [name: 'produto_venda_tag_tag_id_idx']
  }
}

Table produto_artesanal_tag [headercolor: #2ECC71] {
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  tag_id uuid [not null, ref: > produto_tag.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (produto_artesanal_id, tag_id) [pk]
    tag_id [name: 'produto_artesanal_tag_tag_id_idx']
  }
}

Table moderacao_evento [headercolor: #7F8C8D, note: 'D81: trilha de moderação append-only (decisões sobre anúncios, contas e documentos) — base da linha do tempo por alvo.'] {
  id uuid [pk]
  alvo_tipo varchar(20) [not null]
  alvo_id uuid [not null]
  acao varchar(40) [not null]
  motivo text
  denuncia_id uuid [ref: > denuncia.id]
  usuario_id uuid [ref: > usuario.id]
  produto_id uuid [ref: > produto_venda.id]
  registrado_por uuid [ref: > usuario.id]
  registrado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (alvo_tipo, alvo_id, registrado_em) [name: 'idx_moderacao_evento_alvo', note: 'ordem: registrado_em DESC']
    (produto_id, registrado_em) [name: 'idx_moderacao_evento_produto', note: 'ordem: registrado_em DESC']
    (usuario_id, registrado_em) [name: 'idx_moderacao_evento_usuario', note: 'ordem: registrado_em DESC']
  }
}

Table mensalidade [headercolor: #7F8C8D, note: 'D93: períodos da mensalidade de quem vende (pessoa ou grupo). Append-only: teste (1º mês), paga (Pix conferido pela operadora) ou cortesia. A situação é derivada da linha de maior valido_ate. — CHECK: (usuario_id IS NOT NULL) <> (grupo_id IS NOT NULL); tipo IN (\'teste\', \'paga\', \'cortesia\'); (meses >= 1) AND (meses <= 12); valido_ate > valido_de'] {
  id uuid [pk]
  usuario_id uuid
  grupo_id uuid
  tipo varchar(10) [not null]
  meses int [not null, default: 1]
  valor_centavos int [not null, default: 0]
  valor_tabela_centavos int
  valido_de timestamp(3) [not null]
  valido_ate timestamp(3) [not null]
  motivo varchar(300)
  marcado_por uuid
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (grupo_id, valido_ate) [name: 'idx_mensalidade_grupo', note: 'Parcial: WHERE grupo_id IS NOT NULL — ordem: valido_ate DESC']
    (usuario_id, valido_ate) [name: 'idx_mensalidade_usuario', note: 'Parcial: WHERE usuario_id IS NOT NULL — ordem: valido_ate DESC']
    grupo_id [unique, name: 'uq_mensalidade_teste_grupo', note: 'Parcial: WHERE (tipo = \'teste\') AND (grupo_id IS NOT NULL)']
    usuario_id [unique, name: 'uq_mensalidade_teste_usuario', note: 'Parcial: WHERE (tipo = \'teste\') AND (usuario_id IS NOT NULL)']
  }
}

Table mensalidade_comprovante [headercolor: #7F8C8D, note: 'D93: comprovante do Pix da mensalidade. pendente → confirmado (gera a linha em mensalidade) ou recusado (com motivo). Arquivo no bucket privado, lido pelo proxy autenticado. — CHECK: (usuario_id IS NOT NULL) <> (grupo_id IS NOT NULL); status IN (\'pendente\', \'confirmado\', \'recusado\')'] {
  id uuid [pk]
  usuario_id uuid
  grupo_id uuid
  valor_centavos int [not null, default: 0]
  observacao varchar(300)
  imagem_id uuid [not null]
  enviado_por uuid [not null]
  status varchar(12) [not null, default: 'pendente']
  mensalidade_id uuid
  decidido_por uuid
  decidido_em timestamp(3)
  motivo_recusa varchar(300)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (grupo_id, created_at) [name: 'idx_mensalidade_comprovante_grupo', note: 'Parcial: WHERE grupo_id IS NOT NULL — ordem: created_at DESC']
    (status, created_at) [name: 'idx_mensalidade_comprovante_status', note: 'ordem: created_at DESC']
    (usuario_id, created_at) [name: 'idx_mensalidade_comprovante_usuario', note: 'Parcial: WHERE usuario_id IS NOT NULL — ordem: created_at DESC']
    grupo_id [unique, name: 'uq_mensalidade_comprovante_pendente_grupo', note: 'Parcial: WHERE (status = \'pendente\') AND (grupo_id IS NOT NULL)']
    usuario_id [unique, name: 'uq_mensalidade_comprovante_pendente_usuario', note: 'Parcial: WHERE (status = \'pendente\') AND (usuario_id IS NOT NULL)']
  }
}

Table mensalidade_preco [headercolor: #7F8C8D, note: 'D93: tabela de preços da mensalidade, append-only. Vale a linha mais nova de cada alvo; sem linha, o preço ainda não foi definido. — CHECK: alvo IN (\'usuario\', \'grupo\'); valor_centavos >= 0'] {
  id uuid [pk]
  alvo varchar(8) [not null]
  valor_centavos int [not null]
  created_by uuid [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    (alvo, created_at) [name: 'idx_mensalidade_preco_alvo', note: 'ordem: created_at DESC']
  }
}

Table compra_devolucao_item [headercolor: #c0392b, note: 'Itens (e quantidades) escolhidos por quem compra em cada pedido de devolução. reembolsada_em NULL = pendente. — CHECK: quantidade > 0'] {
  id uuid [pk]
  compra_id uuid [not null, ref: > compra.id]
  compra_produto_id uuid [not null, ref: > compra_produto.id]
  quantidade int [not null]
  valor decimal(14,2) [not null]
  solicitada_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  reembolsada_em timestamp(3)
  indexes {
    compra_id [name: 'idx_compra_devolucao_item_compra']
    compra_produto_id [name: 'idx_compra_devolucao_item_compra_produto']
  }
}

Table convite_teste [headercolor: #7F8C8D, note: 'Teste fechado (MODO_TESTE_FECHADO): quem a moderação convidou a pedir autorização de venda — pessoa por e-mail, grupo por id. removido_em NULL = convite valendo. — CHECK: tipo IN (\'pessoa\', \'grupo\'); ((tipo = \'pessoa\') AND (email IS NOT NULL) AND (grupo_id IS NULL)) OR ((tipo = \'grupo\') AND (grupo_id IS NOT NULL) AND (email IS NULL))'] {
  id uuid [pk]
  tipo varchar(10) [not null]
  email varchar(100)
  grupo_id uuid [ref: > grupo.id]
  convidado_por uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  removido_em timestamp(3)
  removido_por uuid [ref: > usuario.id]
  indexes {
    email [unique, name: 'uq_convite_teste_email_ativo', note: 'Parcial: WHERE (removido_em IS NULL) AND (email IS NOT NULL)']
    grupo_id [unique, name: 'uq_convite_teste_grupo_ativo', note: 'Parcial: WHERE (removido_em IS NULL) AND (grupo_id IS NOT NULL)']
  }
}

Table vendedor_contato [headercolor: #2ECC71, note: 'Conhecer quem vende antes de aprovar (D102): conversa por WhatsApp, chamada de vídeo ou visita que a moderação fez com a pessoa ou o grupo. Só a moderação vê. removido_em NULL = registro valendo. — CHECK: tipo IN (\'conversa\', \'video\', \'visita\'); ((usuario_id IS NOT NULL) AND (grupo_id IS NULL)) OR ((usuario_id IS NULL) AND (grupo_id IS NOT NULL))'] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id]
  grupo_id uuid [ref: > grupo.id]
  tipo varchar(10) [not null]
  feito_em date [not null]
  nota text
  registrado_por uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  removido_em timestamp(3)
  removido_por uuid [ref: > usuario.id]
  indexes {
    grupo_id [name: 'idx_vendedor_contato_grupo', note: 'Parcial: WHERE grupo_id IS NOT NULL']
    usuario_id [name: 'idx_vendedor_contato_usuario', note: 'Parcial: WHERE usuario_id IS NOT NULL']
  }
}

Table usuario_cpf_correcao [headercolor: #4B82B0, note: 'Correção de CPF de quem vende (D106): com pedido de venda em análise ou aprovado, o CPF não muda direto; a pessoa pede e a moderação aprova ou recusa. Um pedido pendente por conta. Apagada junto com a conta. — CHECK: status IN (\'pendente\', \'aprovada\', \'recusada\', \'cancelada\')'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  cpf_anterior varchar(11)
  cpf_novo varchar(11) [not null]
  motivo text
  status varchar(12) [not null, default: 'pendente']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  decidido_por uuid [ref: > usuario.id]
  decidido_em timestamp(3)
  motivo_recusa text
  indexes {
    (status, created_at) [name: 'idx_usuario_cpf_correcao_status']
    usuario_id [unique, name: 'uq_usuario_cpf_correcao_pendente', note: 'Parcial: WHERE status = \'pendente\'']
  }
}

Table usuario_aparelho_conhecido [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  token_hash varchar(64) [not null]
  device_detail_id uuid [ref: > device_detail.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  last_used_at timestamp(3)
  expires_at timestamp(3) [not null]
  bloqueado_ate timestamp(3)
  revoked_at timestamp(3)
  revoked_reason varchar(60)
  bloqueado_em timestamp(3)
  bloqueado_motivo varchar(255)
  bloqueado_detalhes jsonb
  indexes {
    token_hash [name: 'idx_usuario_aparelho_conhecido_token']
    (usuario_id, token_hash) [unique, name: 'uq_usuario_aparelho_conhecido']
  }
}

Table melhor_envio_conta [headercolor: #7F8C8D, note: 'Conta do Melhor Envio conectada por um vendedor (pessoa) ou grupo, via OAuth. Tokens cifrados com MELHOR_ENVIO_TOKEN_KEY. — CHECK: ((usuario_id IS NOT NULL) AND (grupo_id IS NULL)) OR ((usuario_id IS NULL) AND (grupo_id IS NOT NULL))'] {
  id uuid [pk]
  usuario_id uuid [ref: > usuario.id]
  grupo_id uuid [ref: > grupo.id]
  access_token_cifrado text [not null]
  refresh_token_cifrado text [not null]
  access_expira_em timestamp(3) [not null]
  refresh_expira_em timestamp(3) [not null]
  conectado_por uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  me_conta_id varchar(64)
  me_email varchar(255)
  me_nome varchar(255)
  indexes {
    me_conta_id [name: 'idx_melhor_envio_conta_me_conta', note: 'Parcial: WHERE me_conta_id IS NOT NULL']
    grupo_id [unique, name: 'uq_melhor_envio_conta_grupo', note: 'Parcial: WHERE grupo_id IS NOT NULL']
    usuario_id [unique, name: 'uq_melhor_envio_conta_usuario', note: 'Parcial: WHERE usuario_id IS NOT NULL']
  }
}

Table feirinha_confiada [headercolor: #7F8C8D, note: 'Federação (D116): outras instalações da Feirinha cujo catálogo público esta busca. Lista de confiança manual. — CHECK: (teto_anuncios >= 1) AND (teto_anuncios <= 2000)'] {
  id uuid [pk]
  nome varchar(80) [not null]
  url_site varchar(200) [not null, unique]
  url_catalogo varchar(300) [not null]
  teto_anuncios int [not null, default: 200]
  ativa boolean [not null, default: true]
  cortada_em timestamp(3)
  cortada_por uuid [ref: > usuario.id]
  cortada_motivo varchar(300)
  created_by uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  ultima_busca_em timestamp(3)
  ultimo_sucesso_em timestamp(3)
  ultimo_erro varchar(300)
  ultima_contagem int
}

Table anuncio_federado [headercolor: #7F8C8D, note: 'Federação (D116): cópia local dos anúncios do catálogo de uma feirinha da lista de confiança. A venda fica na origem. — CHECK: vendedor_tipo IN (\'pessoa\', \'grupo\')'] {
  id uuid [pk]
  feirinha_id uuid [not null, ref: > feirinha_confiada.id]
  id_origem uuid [not null]
  titulo varchar(200) [not null]
  descricao text
  preco_min decimal(12,2)
  preco_max decimal(12,2)
  unidade varchar(40)
  imagens jsonb [not null, default: '[]']
  etiquetas jsonb [not null, default: '[]']
  vendedor_tipo varchar(10) [not null]
  vendedor_nome varchar(120) [not null]
  vendedor_slug varchar(80)
  entrega jsonb [not null, default: '{}']
  criado_em_origem timestamp(3) [not null]
  visto_primeiro_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  data_ordenacao timestamp(3) [not null]
  confirmado_em timestamp(3) [not null]
  oculto_em timestamp(3)
  oculto_por uuid [ref: > usuario.id]
  oculto_motivo varchar(300)
  indexes {
    (feirinha_id, id_origem) [unique, name: 'anuncio_federado_origem_key']
    (feirinha_id, confirmado_em) [name: 'idx_anuncio_federado_feirinha_confirmado']
  }
}

Table grupo_vendedor_documento_imagem [headercolor: #9B59B6, note: 'Documentos que a moderação pediu ao grupo antes de aprovar a venda (D136). Arquivo no bucket privado.'] {
  id uuid [pk]
  autorizacao_id uuid [not null, ref: > grupo_vendedor_autorizacao.id]
  imagem_id uuid [not null, ref: > imagem.id]
  descricao varchar(255)
  enviado_por uuid [ref: > usuario.id]
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    autorizacao_id [name: 'idx_grupo_vendedor_documento_imagem_autorizacao']
  }
}

Table pix_e2e_usado [headercolor: #7F8C8D, note: 'Registro único de identificadores Pix (E2E) informados: um E2E vale para UM pedido e UMA perna (pagamento do comprador ou reembolso do vendedor). A chave primária é quem garante, no banco, que o mesmo E2E não aparece num pagamento e num reembolso de pedidos diferentes (2026-11-13). — CHECK: perna IN (\'pagamento\', \'reembolso\')'] {
  e2e_id varchar(32) [pk]
  compra_id uuid [not null, ref: > compra.id]
  perna varchar(10) [not null]
  criado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  indexes {
    compra_id [name: 'idx_pix_e2e_usado_compra']
  }
}
