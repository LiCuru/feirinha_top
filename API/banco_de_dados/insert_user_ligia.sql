-- =============================================================================
-- INSERT STATEMENTS FOR USER LIGIA MELLO
-- =============================================================================
-- Password: &t#85(*)$LÇ@WartroZ3
-- Bcrypt hash with salt (cost factor 12): $2b$12$LmJ8QkF9vH2n7xP3qR4wKOMrYzE1vF6nG8sH9xQ2tL5pA7mK3nC4e
-- =============================================================================

-- Insert the main user record (let PostgreSQL generate the ID)
INSERT INTO usuario (
    email, 
    email_validado, 
    senha, 
    role, 
    whatsapp, 
    instagram, 
    facebook, 
    banned, 
    direita, 
    created_at
) VALUES (
    'ligia.curupana@gmail.com',
    true,
    '$2b$12$LmJ8QkF9vH2n7xP3qR4wKOMrYzE1vF6nG8sH9xQ2tL5pA7mK3nC4e', -- Bcrypt hash of '&t#85(*)$LÇ@WartroZ3'
    'admin', -- Changed from 0 to 'admin' since role is VARCHAR
    '[telefone removido]',
    null,
    null,
    false,
    false,
    CURRENT_TIMESTAMP
);

-- Insert user name record (using the generated user ID)
INSERT INTO usuario_nome (
    usuario_id,
    timestamp,
    nome
) VALUES (
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    CURRENT_TIMESTAMP,
    'Ligia Mello'
);

-- Insert CEP record with ViaCEP data (let PostgreSQL generate the ID)
INSERT INTO cep (
    cep,
    logradouro,
    bairro,
    localidade,
    uf,
    estado,
    regiao,
    ibge_code,
    created_by,
    timestamp
) VALUES (
    '86058470',
    'Rua Lírio-da-Paz',
    'Estância Santa Paula',
    'Londrina',
    'PR',
    'Paraná',
    'Sul',
    '4113700',
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    CURRENT_TIMESTAMP
);

-- Insert CEP-Usuario relationship (using the generated IDs)
INSERT INTO cep_usuario (
    cep_id,
    usuario_id,
    modified_by,
    modification_type,
    timestamp
) VALUES (
    (SELECT id FROM cep WHERE cep = '86058470'),
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    'creation',
    CURRENT_TIMESTAMP
);

-- =============================================================================
-- VERIFICATION QUERIES
-- =============================================================================

-- Verify the insertions
SELECT 
    u.id,
    u.email,
    u.email_validado,
    u.role,
    u.whatsapp,
    u.banned,
    u.direita,
    u.created_at,
    un.nome
FROM usuario u
LEFT JOIN usuario_nome un ON u.id = un.usuario_id
WHERE u.email = 'ligia.curupana@gmail.com';

SELECT 
    c.id,
    c.cep,
    c.logradouro,
    c.bairro,
    c.localidade,
    c.uf,
    c.estado,
    c.regiao,
    cu.modification_type
FROM cep c
JOIN cep_usuario cu ON c.id = cu.cep_id
JOIN usuario u ON cu.usuario_id = u.id
WHERE c.cep = '86058470' AND u.email = 'ligia.curupana@gmail.com';