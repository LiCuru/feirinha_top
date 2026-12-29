// Joi validation schemas for the /auth/profile and /auth/grupos endpoints.
import Joi from 'joi';

const SLUG_REGEX = /^[a-z0-9-]+$/;

// ── Path params ─────────────────────────────────────────────────────────────
// A04-3 (2026-12-21): o serviço cria UMA linha por unidade de estoque; sem
// teto, um anúncio com 50 milhões de unidades derrubava o servidor.
export const ESTOQUE_MAX_POR_VARIANTE = 10_000;

export const grupoIdParams = Joi.object({
    grupoId: Joi.string().guid({ version: ['uuidv4'] }).required().messages({
        'string.guid': 'grupoId deve ser um UUID válido',
        'any.required': 'grupoId é obrigatório',
    }),
}).unknown(true);

export const grupoEnderecoParams = Joi.object({
    grupoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    enderecoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const grupoSocialParams = Joi.object({
    grupoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    socialProfileId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const grupoWhatsappParams = Joi.object({
    grupoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    whatsappId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const enderecoIdParams = Joi.object({
    enderecoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const socialProfileIdParams = Joi.object({
    socialProfileId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const whatsappIdParams = Joi.object({
    whatsappId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

// ── Bodies — user profile ───────────────────────────────────────────────────
export const updateNomeBody = Joi.object({
    nome: Joi.string().trim().min(2).max(255).required().messages({
        'string.min': 'Nome deve ter ao menos 2 caracteres',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome é obrigatório',
    }),
});

export const updateSlugBody = Joi.object({
    slug: Joi.string().trim().lowercase().min(2).max(100).pattern(SLUG_REGEX).required().messages({
        'string.min': 'Slug deve ter ao menos 2 caracteres',
        'string.max': 'Slug muito longo (máximo 100 caracteres)',
        'string.pattern.base': 'Slug deve conter apenas letras minúsculas, números e hifens',
        'any.required': 'Slug é obrigatório',
    }),
});

// Seller working hours ('HH:MM' + weekdays). Hours are a pair — send both
// ends of a window ('HH:MM' to set, null to clear); the service enforces
// value-level coherence (both set or both null). Days are a list of 0-6
// (0 = domingo); [] / all 7 / null mean "every day". Shared by user + grupo
// routes.
const horaCampo = Joi.string().trim().pattern(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).allow(null).messages({
    'string.pattern.base': 'Horário deve estar no formato HH:MM (00:00–23:59)',
});
const diasCampo = Joi.array().items(Joi.number().integer().min(0).max(6)).max(7).allow(null).messages({
    'number.base': 'Dias devem ser números de 0 (domingo) a 6 (sábado)',
    'number.min':  'Dias devem ser números de 0 (domingo) a 6 (sábado)',
    'number.max':  'Dias devem ser números de 0 (domingo) a 6 (sábado)',
});
export const updateHorariosBody = Joi.object({
    horario_pedidos_inicio:  horaCampo,
    horario_pedidos_fim:     horaCampo,
    horario_pedidos_dias:    diasCampo,
    horario_entregas_inicio: horaCampo,
    horario_entregas_fim:    horaCampo,
    horario_entregas_dias:   diasCampo,
})
    .and('horario_pedidos_inicio', 'horario_pedidos_fim')
    .and('horario_entregas_inicio', 'horario_entregas_fim')
    .min(1)
    .messages({
        'object.min': 'Informe ao menos um horário para atualizar',
        'object.and': 'Envie início e fim do horário juntos',
    });

export const setAvatarBody = Joi.object({
    imagem_id: Joi.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'imagem_id é obrigatório',
        'string.guid': 'imagem_id deve ser um UUID válido',
    }),
});

export const cepPreviewBody = Joi.object({
    cep: Joi.string().trim().pattern(/^\d{5}-?\d{3}$/).required().messages({
        'string.pattern.base': 'CEP deve ter 8 dígitos (com ou sem hífen)',
        'any.required': 'CEP é obrigatório',
    }),
});

export const addEnderecoBody = Joi.object({
    cep: Joi.string().trim().pattern(/^\d{5}-?\d{3}$/).required().messages({
        'string.pattern.base': 'CEP deve ter 8 dígitos (com ou sem hífen)',
        'any.required': 'CEP é obrigatório',
    }),
    complemento: Joi.string().trim().max(255).allow('', null).optional(),
    nome: Joi.string().trim().max(255).allow('', null).optional(),
    // Visible on the public profile (grupo contact surfaces); ignored elsewhere.
    publico: Joi.boolean().optional(),
    // Free-text schedule ("Sáb, 6h às 12h").
    horario: Joi.string().trim().max(255).allow('', null).optional(),
});

export const socialProfileBody = Joi.object({
    social_profile: Joi.string().trim().min(1).max(255).required().messages({
        'string.min': 'Perfil social não pode ser vazio',
        'string.max': 'Perfil social muito longo (máximo 255 caracteres)',
        'any.required': 'social_profile é obrigatório',
    }),
    publico: Joi.boolean().optional(),
});

export const whatsappBody = Joi.object({
    whatsapp_number: Joi.string()
        .trim()
        // accepts any input that yields 10-13 digits after stripping non-digits
        .custom((value, helpers) => {
            const digits = String(value ?? '').replace(/\D/g, '');
            if (digits.length < 10) return helpers.error('any.invalid', { reason: 'short' });
            if (digits.length > 13) return helpers.error('any.invalid', { reason: 'long' });
            return value;
        })
        .required()
        .messages({
            'any.invalid': 'WhatsApp deve ter entre 10 e 13 dígitos',
            'any.required': 'whatsapp_number é obrigatório',
        }),
    publico: Joi.boolean().optional(),
});

// Dados de recebimento do vendedor (CPF + chave Pix).
export const updateRecebimentoBody = Joi.object({
    cpf: Joi.string().trim().max(18).allow('', null).optional(),
    pix_key: Joi.string().trim().max(255).allow('', null).optional(),
    pix_key_type: Joi.string().trim().lowercase().valid('cpf', 'cnpj', 'email', 'telefone', 'aleatoria').allow('', null).optional(),
    // A04-1: senha para trocar uma chave Pix que já existe.
    senhaAtual: Joi.string().max(128).allow('', null).optional(),
}).min(1).messages({
    'object.min': 'Ao menos um campo deve ser informado',
});

// Cadastro fiscal ("qual destes você tem?") — usuário e grupo compartilham o
// mesmo body. Validação de DV e de combinação fica no FiscalService.
export const cadastroFiscalBody = Joi.object({
    cnpj: Joi.string().trim().max(18).allow('', null).optional(),
    razao_social: Joi.string().trim().max(120).allow('', null).optional(),
    mei: Joi.boolean().allow(null).optional(),
    inscricao_estadual: Joi.string().trim().max(20).allow('', null).optional(),
    inscricao_estadual_uf: Joi.string().trim().uppercase().length(2).allow('', null).optional(),
});

// Nota fiscal no pedido: chave de acesso (44 dígitos, com ou sem pontuação).
export const notaFiscalBody = Joi.object({
    chave: Joi.string().trim().max(60).allow('', null).optional(),
});

// ── Bodies — grupo ──────────────────────────────────────────────────────────
const PIX_TYPES = ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'];

export const createGrupoBody = Joi.object({
    nome: Joi.string().trim().min(2).max(255).required(),
    slug: Joi.string().trim().lowercase().min(2).max(100).pattern(SLUG_REGEX).optional().allow('', null),
    cnpj: Joi.string().trim().max(18).optional().allow('', null),
    pix_key: Joi.string().trim().max(255).optional().allow('', null),
    pix_key_type: Joi.string().trim().lowercase().valid(...PIX_TYPES).optional().allow('', null),
    is_vendedor: Joi.boolean().optional(),
});

// Grupo description (append-only GrupoBio history; empty string clears it).
export const updateGrupoBioBody = Joi.object({
    bio: Joi.string().trim().max(2000).required().allow('').messages({
        'string.max':   'Descrição muito longa (máximo 2000 caracteres)',
        'any.required': 'Campo "bio" é obrigatório',
    }),
});

// Uma cidade atendida na entrega local (replace-all no PUT — a lista enviada
// é o estado final; vazia = entrega só no próprio município). Compartilhado
// pelo updateGrupoBody e pelo updateEntregaBody do perfil pessoal.
const entregaCidadeItem = Joi.object({
    cidade: Joi.string().trim().min(2).max(120).required(),
    uf: Joi.string().trim().uppercase().length(2).pattern(/^[A-Z]{2}$/).required(),
    ibge_code: Joi.string().trim().max(10).allow('', null).optional(),
});

export const updateGrupoBody = Joi.object({
    slug: Joi.string().trim().lowercase().min(2).max(100).pattern(SLUG_REGEX).allow('', null).optional(),
    cnpj: Joi.string().trim().max(18).allow('', null).optional(),
    pix_key: Joi.string().trim().max(255).allow('', null).optional(),
    pix_key_type: Joi.string().trim().lowercase().valid(...PIX_TYPES).allow('', null).optional(),
    senhaAtual: Joi.string().max(128).allow('', null).optional(),
    is_vendedor: Joi.boolean().optional(),
    // Vitrine pública em /g/<slug> (opt-out: o grupo nasce visível).
    perfil_publico: Joi.boolean().optional(),
    anuncios_viajam: Joi.boolean().optional(),
    // Entrega: taxa fixa da entrega local (null = não oferece; 0 = grátis) e
    // opt-in de despacho pelos Correios.
    entrega_local_valor: Joi.number().min(0).max(999999).allow(null).optional(),
    // Delivery por km (D114): R$ por km de rota, somado à taxa (null/0 = só a taxa).
    entrega_local_km_valor: Joi.number().min(0).max(999).allow(null).optional(),
    envio_correios: Joi.boolean().optional(),
    despacho_com_seguro: Joi.boolean().optional(),
    retirada_local: Joi.boolean().optional(),
    entrega_cidades: Joi.array().items(entregaCidadeItem).max(100).optional(),
    // D53: dia do repasse — 'semanal' (0-6, 0 = domingo) ou 'mensal' (1-28).
    repasse_ciclo: Joi.string().valid('semanal', 'mensal', 'nenhum').allow(null).optional(),
    repasse_dia: Joi.number().integer().min(0).max(28).allow(null).optional(),
}).min(1).messages({
    'object.min': 'Ao menos um campo deve ser informado',
});

// Split de pagamento do grupo: % que fica com o grupo numa venda grupo-branded.
export const setGrupoComissaoBody = Joi.object({
    percentual_grupo: Joi.number().min(0).max(100).required().messages({
        'any.required': 'percentual_grupo é obrigatório',
        'number.min':   'Percentual do grupo deve estar entre 0 e 100',
        'number.max':   'Percentual do grupo deve estar entre 0 e 100',
    }),
    // D172: a comissão e o repasse são gravados juntos.
    repasse_ciclo: Joi.string().valid('semanal', 'mensal', 'nenhum').allow(null).optional(),
    repasse_dia: Joi.number().integer().min(0).max(28).allow(null).optional(),
});

// ── Pessoas do grupo (D42) ──────────────────────────────────────────────────
/** PUT …/responsavel — troca "de quem é" (produto artesanal / atividade). */
export const responsavelBody = Joi.object({
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).allow(null).required(),
});

export const grupoMembroParams = Joi.object({
    grupoId:   Joi.string().guid({ version: ['uuidv4'] }).required(),
    usuarioId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const grupoPessoaParams = Joi.object({
    grupoId:  Joi.string().guid({ version: ['uuidv4'] }).required(),
    pessoaId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const grupoPessoaBody = Joi.object({
    nome:    Joi.string().trim().min(2).max(120).required().messages({
        'any.required': 'nome é obrigatório',
        'string.min':   'nome deve ter pelo menos 2 caracteres',
        'string.max':   'nome deve ter no máximo 120 caracteres',
    }),
    pix_key: Joi.string().trim().max(255).allow('', null).optional(),
});

export const grupoPessoaUpdateBody = Joi.object({
    nome:    Joi.string().trim().min(2).max(120).optional(),
    pix_key: Joi.string().trim().max(255).allow('', null).optional(),
    // 2026-10-26: pode ser vinculada como produtora de um anúncio.
    produtora_autorizada: Joi.boolean().optional(),
}).min(1);

export const grupoPessoaVincularBody = Joi.object({
    usuario_id: Joi.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'usuario_id é obrigatório',
        'string.guid':  'usuario_id deve ser um UUID válido',
    }),
});

// ── Grupo member access ─────────────────────────────────────────────────────
export const grupoGrantParams = Joi.object({
    grupoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    grantId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const grantAccessBody = Joi.object({
    targetUserId:     Joi.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'targetUserId é obrigatório',
        'string.guid':  'targetUserId deve ser um UUID válido',
    }),
    funcionalidadeId: Joi.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'funcionalidadeId é obrigatório',
        'string.guid':  'funcionalidadeId deve ser um UUID válido',
    }),
    acessoId:         Joi.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'acessoId é obrigatório',
        'string.guid':  'acessoId deve ser um UUID válido',
    }),
});

// ── Contexto geográfico (clima / solo / localização) ────────────────────────

export const createLocalizacaoBody = Joi.object({
    city:    Joi.string().trim().max(100).optional().allow('', null),
    state:   Joi.string().trim().max(100).optional().allow('', null),
    country: Joi.string().trim().max(100).optional().allow('', null),
    // latitude/longitude must be sent together; the service rejects a lone one.
    latitude:  Joi.number().min(-90).max(90).optional().allow(null).messages({
        'number.min': 'Latitude fora do intervalo (-90 a 90)',
        'number.max': 'Latitude fora do intervalo (-90 a 90)',
    }),
    longitude: Joi.number().min(-180).max(180).optional().allow(null).messages({
        'number.min': 'Longitude fora do intervalo (-180 a 180)',
        'number.max': 'Longitude fora do intervalo (-180 a 180)',
    }),
    solo_id:     Joi.string().guid().optional().allow(null),
    solo_source: Joi.string().valid('pronasolos', 'user', 'expert', 'unknown').optional().allow(null),
    koppen_code: Joi.string().trim().max(5).optional().allow('', null),
});

export const localizacaoIdParams = Joi.object({
    localizacaoId: Joi.string().guid().required().messages({
        'string.guid': 'localizacaoId deve ser um UUID válido',
        'any.required': 'localizacaoId é obrigatório',
    }),
}).unknown(true);

export const koppenCodeParams = Joi.object({
    koppenCode: Joi.string().trim().min(1).max(5).required().messages({
        'any.required': 'koppenCode é obrigatório',
    }),
}).unknown(true);

// ── Follow / Block ──────────────────────────────────────────────────────────
export const targetUserIdParams = Joi.object({
    targetUserId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

/** `:usuarioId` das rotas de suspensão (moderação). */
export const usuarioIdParams = Joi.object({
    usuarioId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const moderacaoMotivoBody = Joi.object({
    motivo: Joi.string().trim().max(2000).allow('', null),
});

export const blockUserBody = Joi.object({
    reason: Joi.string().trim().max(5000).optional().allow('', null),
});

// ── Atividades (produção numa entidade só) ────────────
const uuid = () => Joi.string().guid({ version: ['uuidv4'] });
const isoDate = (field: string) => Joi.string().isoDate().optional().allow('', null).messages({
    'string.isoDate': `${field} deve estar no formato ISO (YYYY-MM-DD)`,
});
const decimalField = (max?: number) => Joi.alternatives()
    .try(max == null ? Joi.number().min(0) : Joi.number().min(0).max(max), Joi.string().pattern(/^\d+(\.\d+)?$/))
    .optional()
    .allow('', null);

export const atividadeIdParams = Joi.object({
    atividadeId: uuid().required(),
}).unknown(true);

export const atividadeImagemParams = Joi.object({
    atividadeId:       uuid().required(),
    atividadeImagemId: uuid().required(),
}).unknown(true);

export const atividadeComentarioParams = Joi.object({
    atividadeId:           uuid().required(),
    atividadeComentarioId: uuid().required(),
}).unknown(true);

export const createAtividadeBody = Joi.object({
    // Tipo único desde 2026-10-11 (D60): toda atividade é 'producao'.
    tipo:                     Joi.string().valid('producao').required().messages({
        'any.only':     'tipo deve ser producao',
        'any.required': 'tipo é obrigatório',
    }),
    subtipo:                  Joi.string().trim().max(30).optional().allow('', null).messages({
        'string.max': 'subtipo muito longo (máximo 30 caracteres)',
    }),
    produto_artesanal_id:     uuid().optional().allow(null),
    // D65 (2026-10-16): produção criada a partir do anúncio — nasce vinculada
    // (e pública), pendurada no produto artesanal do anúncio.
    produto_venda_id:         uuid().optional().allow(null),
    grupo_id:                 uuid().optional().allow(null),
    localizacao_id:           uuid().optional().allow(null),
    data:                     isoDate('data'),
    quantidade:               decimalField(),
    unidade_id:               uuid().optional().allow('', null),
    lote:                     Joi.string().trim().max(120).optional().allow('', null),
    taxa_germinacao:          decimalField(100),
    descricao:                Joi.string().trim().max(5000).optional().allow('', null).messages({
        'string.max': 'Descrição muito longa (máximo 5000 caracteres)',
    }),
    imagem_id:                uuid().optional(),
    imagem_ids:               Joi.array().items(uuid()).max(20).optional()
        .messages({ 'array.max': 'Máximo 20 imagens por atividade na criação' }),
    // D42 (2026-10-14): de quem é a produção (só sob a lente; sem valor herda do produto).
    responsavel_pessoa_id:    Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),

    horas:                    Joi.number().positive().less(1e6).optional().allow(null).messages({
        'number.positive': 'Horas deve ser maior que zero',
    }),
});

export const updateAtividadeBody = Joi.object({
    subtipo:         Joi.string().trim().max(30).optional().allow('', null),
    data:            isoDate('data'),
    quantidade:      decimalField(),
    unidade_id:      uuid().optional().allow('', null),
    lote:            Joi.string().trim().max(120).optional().allow('', null),
    taxa_germinacao: decimalField(100),
    descricao:       Joi.string().trim().max(5000).optional().allow('', null),
    localizacao_id:  uuid().optional().allow(null),
}).min(1).messages({ 'object.min': 'Informe ao menos um campo para atualizar' });

export const setAtividadePublicBody = Joi.object({
    public: Joi.boolean().required().messages({ 'any.required': 'public (boolean) é obrigatório' }),
});

export const setAtividadeVisibilityBody = Joi.object({
    visibility: Joi.string().valid('private', 'public', 'super_public').required(),
});

export const linkAtividadeProdutoArtesanalBody = Joi.object({
    produto_artesanal_id: uuid().required(),
});

export const addAtividadeImagemBody = Joi.object({
    imagem_id:      uuid().required().messages({
        'any.required': 'imagem_id é obrigatório',
        'string.guid':  'imagem_id deve ser um UUID válido',
    }),
    principal:      Joi.boolean().optional(),
    data_da_imagem: isoDate('data_da_imagem'),
});

export const addAtividadeComentarioBody = Joi.object({
    comentario:         Joi.string().trim().min(1).max(5000).required().messages({
        'string.empty':  'Comentário não pode ser vazio',
        'string.max':    'Comentário muito longo (máximo 5000 caracteres)',
        'any.required':  'Comentário é obrigatório',
    }),
    data_do_comentario: isoDate('data_do_comentario'),
});

// ── Produto artesanal (handmade/processed products) ─────────────────────────
export const produtoArtesanalIdParams = Joi.object({
    produtoArtesanalId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const produtoArtesanalImagemParams = Joi.object({
    produtoArtesanalId:       Joi.string().guid({ version: ['uuidv4'] }).required(),
    produtoArtesanalImagemId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const createProdutoArtesanalBody = Joi.object({
    nome:       Joi.string().trim().min(2).max(255).required(),
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    descricao:  Joi.string().trim().max(5000).optional().allow('', null),
    imagem_id:  Joi.string().guid({ version: ['uuidv4'] }).optional(),
    imagem_ids: Joi.array().items(Joi.string().guid({ version: ['uuidv4'] })).max(20).optional(),
    // Etiquetas (categorias) no cadastro da produção (2026-11-27) — as mesmas
    // do anúncio: até 10 nomes livres de até 40 letras.
    tags:       Joi.array().items(Joi.string().trim().min(1).max(40)).max(10).optional(),
});

export const updateProdutoArtesanalNomeBody = Joi.object({
    nome: Joi.string().trim().min(2).max(255).required(),
});

export const updateProdutoArtesanalDescricaoBody = Joi.object({
    descricao: Joi.string().trim().max(5000).required().allow(''),
});

export const setProdutoArtesanalPublicBody = Joi.object({
    public: Joi.boolean().required(),
});

export const setProdutoArtesanalVisibilityBody = Joi.object({
    visibility: Joi.string().valid('private', 'public', 'super_public').required(),
});

export const addProdutoArtesanalImagemBody = Joi.object({
    imagem_id: Joi.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'imagem_id é obrigatório',
        'string.guid':  'imagem_id deve ser um UUID válido',
    }),
    principal: Joi.boolean().optional(),
});

// ── Gastos por produção: saíram em 2026-10-31 (D75). O gasto é lançamento
// do card (addAtividadeFinanceiraBody) ou da categoria.

// Manual finance entry ("+ Atividade" on Minhas finanças): gasto or ganho.
export const addAtividadeFinanceiraBody = Joi.object({
    // Código da tela por formulário aberto (envio repetido não grava em dobro).
    chave_envio: Joi.string().guid().optional().allow(null),
    tipo: Joi.string().valid('gasto', 'ganho').required().messages({
        'any.only':     "tipo deve ser 'gasto' ou 'ganho'",
        'any.required': 'tipo é obrigatório',
    }),
    nome:  Joi.string().trim().min(1).max(255).required().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max':   'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome da atividade é obrigatório',
    }),
    valor: Joi.number().positive().less(1e10).required().messages({
        'number.base':     'Valor deve ser um número',
        'number.positive': 'Valor deve ser maior que zero',
        'number.less':     'Valor muito alto',
        'any.required':    'Valor é obrigatório',
    }),
    quantidade: Joi.number().positive().less(1e10).optional().allow(null).messages({
        'number.base':     'Quantidade deve ser um número',
        'number.positive': 'Quantidade deve ser maior que zero',
        'number.less':     'Quantidade muito alta',
    }),
    valor_unitario: Joi.number().positive().less(1e10).optional().allow(null).messages({
        'number.base':     'Preço deve ser um número',
        'number.positive': 'Preço deve ser maior que zero',
        'number.less':     'Preço muito alto',
    }),
    data_atividade: Joi.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_atividade deve estar no formato ISO (YYYY-MM-DD)',
    }),
    categoria: Joi.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Categoria muito longa (máximo 255 caracteres)',
    }),
    processo_rotulo: Joi.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Rótulo do processo muito longo (máximo 255 caracteres)',
    }),
    produto_artesanal_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_artesanal_id deve ser um UUID válido',
    }),
    atividade_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'atividade_id deve ser um UUID válido',
    }),
    // D67: lançamento no card do anúncio.
    produto_venda_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_venda_id deve ser um UUID válido',
    }),
    // Photos-first create flow: pre-uploaded imagem rows to link to the entry.
    imagem_ids: Joi.array().items(Joi.string().guid({ version: ['uuidv4'] })).max(12).optional().allow(null).messages({
        'array.max': 'Máximo de 12 fotos por lançamento',
    }),
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
});

// Inline "add a new one" on the alvo dropdown (bare atividade, title only).
export const gastoAlvoAtividadeBody = Joi.object({
    tipo: Joi.string().valid('producao').optional().default('producao'),
    titulo: Joi.string().trim().min(1).max(30).required().messages({
        'string.empty': 'Título da atividade não pode ser vazio',
        'string.max':   'Título muito longo (máximo 30 caracteres)',
        'any.required': 'Título é obrigatório',
    }),
    produto_artesanal_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_artesanal_id deve ser um UUID válido',
    }),
    // D67: nova produção a partir do card do anúncio (nasce vinculada, caminho da D65).
    produto_venda_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_venda_id deve ser um UUID válido',
    }),
});

export const atividadeFinanceiraParams = Joi.object({
    atividadeId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

// Atividade avulsa (categoria do ledger com vida própria) — nasce no
// "+ atividade econômica", renomeia num UPDATE só, exclui junto com os
// lançamentos.
export const atividadeAvulsaBody = Joi.object({
    nome: Joi.string().trim().min(1).max(255).required().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max':   'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome da atividade é obrigatório',
    }),
    imagem_ids: Joi.array().items(Joi.string().guid({ version: ['uuidv4'] })).max(12).optional().allow(null).messages({
        'array.max': 'Máximo de 12 fotos por atividade',
    }),
    // D42 (2026-10-14): de quem é a categoria (só sob a lente).
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
});
// PUT …/atividades-avulsas/:id/responsavel — null volta a "do grupo".
export const atividadeAvulsaResponsavelBody = Joi.object({
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
});
export const atividadeAvulsaRenameBody = Joi.object({

    nome: Joi.string().trim().min(1).max(255).required().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max':   'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome da atividade é obrigatório',
    }),
});
export const atividadeAvulsaParams = Joi.object({
    avulsaId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

// Horas trabalhadas ("+ hr trabalhada") — só tempo, sem valor.
const horasField = Joi.number().positive().less(1e6).messages({
    'number.base':     'Horas deve ser um número',
    'number.positive': 'Horas deve ser maior que zero',
    'number.less':     'Horas muito alto',
});
export const addHorasTrabalhadasBody = Joi.object({
    // Código da tela por formulário aberto (envio repetido não grava em dobro).
    chave_envio: Joi.string().guid().optional().allow(null),
    horas: horasField.optional(),
    // 2026-10-23: horário do trabalho ("HH:MM"); com os dois, a duração sai deles.
    hora_inicio: Joi.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Início deve estar no formato HH:MM' }),
    hora_fim: Joi.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Fim deve estar no formato HH:MM' }),
    nota: Joi.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Nota muito longa (máximo 255 caracteres)',
    }),
    data_trabalho: Joi.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_trabalho deve estar no formato ISO (YYYY-MM-DD)',
    }),
    produto_artesanal_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    // 2026-10-23: o anúncio como alvo (o card de Finanças é o anúncio).
    produto_venda_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    // 2026-10-31 (D77): sem atividade_id — hora não se liga a produção; o
    // alvo é o card (anúncio ou produto artesanal).
}).or('produto_artesanal_id', 'produto_venda_id').or('horas', 'hora_inicio').messages({
    'object.missing': 'Informe as horas (ou o início e o fim) e um alvo: produto_artesanal_id ou produto_venda_id',
});
export const updateHorasTrabalhadasBody = Joi.object({
    horas: horasField.optional(),
    // 2026-10-23: horário do trabalho ("HH:MM"); com os dois, a duração sai deles.
    hora_inicio: Joi.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Início deve estar no formato HH:MM' }),
    hora_fim: Joi.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Fim deve estar no formato HH:MM' }),
    nota: Joi.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Nota muito longa (máximo 255 caracteres)',
    }),
    data_trabalho: Joi.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_trabalho deve estar no formato ISO (YYYY-MM-DD)',
    }),
}).min(1).messages({ 'object.min': 'Informe ao menos um campo para atualizar' });
export const horasTrabalhadasParams = Joi.object({
    registroId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

// Histórico do card (2026-10-23).
export const cardHistoricoParams = Joi.object({
    tipo: Joi.string().valid('anuncio', 'produto_artesanal', 'atividade_avulsa').required(),
    id: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

// Mover despesas para outro card (2026-10-23): exatamente um destino.
const uuidOpt = () => Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null);
export const moverGastosBody = Joi.object({
    ids: Joi.array().items(Joi.string().guid({ version: ['uuidv4'] })).min(1).max(500).unique().required().messages({
        'array.min':    'Selecione ao menos uma despesa',
        'array.max':    'Selecione no máximo 500 despesas por vez',
        'any.required': 'Selecione ao menos uma despesa',
    }),
    destino: Joi.object({
        produto_artesanal_id: uuidOpt(),
        produto_venda_id: uuidOpt(),
        categoria: Joi.string().trim().max(255).optional().allow('', null),
    }).required().messages({ 'any.required': 'Escolha um card de destino' }),
    processo_rotulo: Joi.string().trim().max(255).optional().allow('', null),
});

export const updateAtividadeFinanceiraBody = Joi.object({
    tipo: Joi.string().valid('gasto', 'ganho').optional().messages({
        'any.only': "tipo deve ser 'gasto' ou 'ganho'",
    }),
    nome:  Joi.string().trim().min(1).max(255).optional().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max':   'Nome muito longo (máximo 255 caracteres)',
    }),
    valor: Joi.number().positive().less(1e10).optional().messages({
        'number.base':     'Valor deve ser um número',
        'number.positive': 'Valor deve ser maior que zero',
        'number.less':     'Valor muito alto',
    }),
    quantidade: Joi.number().positive().less(1e10).optional().allow(null).messages({
        'number.base':     'Quantidade deve ser um número',
        'number.positive': 'Quantidade deve ser maior que zero',
        'number.less':     'Quantidade muito alta',
    }),
    valor_unitario: Joi.number().positive().less(1e10).optional().allow(null).messages({
        'number.base':     'Preço deve ser um número',
        'number.positive': 'Preço deve ser maior que zero',
        'number.less':     'Preço muito alto',
    }),
    data_atividade: Joi.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_atividade deve estar no formato ISO (YYYY-MM-DD)',
    }),
    categoria: Joi.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Categoria muito longa (máximo 255 caracteres)',
    }),
    processo_rotulo: Joi.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Rótulo do processo muito longo (máximo 255 caracteres)',
    }),
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
}).min(1).messages({ 'object.min': 'Informe ao menos um campo para atualizar' });

// ── Marketplace (produto_venda + compra + avaliação) ─────────────────────────
export const produtoIdParams = Joi.object({
    produtoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

/**
 * Turning a pending grupo listing down. The reason is OPTIONAL — an approver
 * who just wants it off the queue should not be blocked — but when given it is
 * what the submitter reads in their notificacao, so it is length-capped to
 * match produto_venda.reprovado_motivo.
 */
export const reprovarProdutoBody = Joi.object({
    motivo: Joi.string().trim().max(500).allow('', null).optional().messages({
        'string.max': 'Motivo muito longo (máximo 500 caracteres)',
    }),
});

export const liberacaoIdParams = Joi.object({
    liberacaoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const tetoVendasBody = Joi.object({
    tipo: Joi.string().valid('usuario', 'grupo').required(),
    id: Joi.string().guid().required(),
    sem_teto: Joi.boolean().required(),
});

export const compraIdParams = Joi.object({
    compraId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const comprovanteArquivoParams = Joi.object({
    compraId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    imagemId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const avaliacaoIdParams = Joi.object({
    avaliacaoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const vendedorIdParams = Joi.object({
    vendedorId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const notificacaoIdParams = Joi.object({
    notificacaoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const compraItemParams = Joi.object({
    compraId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    itemId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const produtoImagemParams = Joi.object({
    produtoId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    imagemId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const addProdutoImagemBody = Joi.object({
    imagem_id: Joi.string().guid({ version: ['uuidv4'] }).required(),
    principal: Joi.boolean(),
});

// Entrega que não foi feita (quem foi entregar diz por quê).
export const entregaNaoRealizadaBody = Joi.object({
    motivo: Joi.string().valid('ausente', 'endereco_nao_encontrado', 'recusou', 'remarcar', 'nao_retirou', 'nao_postado', 'outro').required()
        .messages({ 'any.only': 'Motivo inválido', 'any.required': 'Escolha o motivo' }),
    nota: Joi.string().trim().max(500).allow('', null),
});

// Produto de uma devolução recebido de volta por quem vende.
export const devolucaoRecebidaBody = Joi.object({
    imagem_id: Joi.string().guid({ version: ['uuidv4'] }).required()
        .messages({ 'any.required': 'Tire uma foto do produto devolvido para registrar' }),
    volta_a_venda: Joi.boolean().required()
        .messages({ 'any.required': 'Diga se o produto pode voltar à venda' }),
    observacao: Joi.string().trim().max(500).allow('', null),
});

export const naoEntregueBody = Joi.object({
    note: Joi.string().trim().max(2000).allow('', null),
});

// Contestação do reembolso por fora ("não recebi") — nota opcional.
export const contestarReembolsoBody = Joi.object({
    nota: Joi.string().trim().max(500).allow('', null),
});

// Comprovante do Pix (modo PAGAMENTO_MANUAL): vínculo de uma imagem já
// enviada (POST /imagens) à compra do próprio comprador.
export const comprovantePixBody = Joi.object({
    imagem_id: Joi.string().guid({ version: ['uuidv4'] }).required(),
    // E2E opcional (formato e ineditismo conferidos no service).
    e2e_id: Joi.string().trim().max(32).allow('', null),
});

// Recusa de comprovante pelo vendedor ("não confere", D37).
export const comprovantePixParams = Joi.object({
    compraId: Joi.string().guid({ version: ['uuidv4'] }).required(),
    comprovanteId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const recusarComprovanteBody = Joi.object({
    motivo: Joi.string().valid('valor_diferente', 'favorecido_errado', 'nao_esta_no_extrato', 'ilegivel', 'outro').required(),
    nota: Joi.string().trim().max(500).allow('', null),
    // D56: denunciar à moderação e/ou bloquear o comprador (bloquear implica denunciar).
    denunciar: Joi.boolean(),
    bloquear: Joi.boolean(),
});

export const bloqueioIdParams = Joi.object({
    bloqueioId: Joi.string().guid({ version: ['uuidv4'] }).required(),
});

// Repasse do grupo (2026-11-13): estas três rotas não tinham schema — o valor
// sempre foi recalculado no servidor, mas ids e textos entravam sem tipo nem
// tamanho. `papel` fora da lista cai em 'produtor' no controller.
export const pagarGrupoRepasseBody = Joi.object({
    produtor_id: Joi.string().guid().allow(null),
    pessoa_id: Joi.string().guid().allow(null),
    papel: Joi.string().max(20).allow(null),
    compra_ids: Joi.array().items(Joi.string().guid()).min(1).max(500).required(),
    observacao: Joi.string().trim().max(500).allow('', null),
});
export const motivoRepasseBody = Joi.object({
    motivo: Joi.string().trim().max(500).allow('', null),
});

// Cancelamento com motivo (D37) — opcional para não quebrar clientes antigos.
export const cancelarCompraBody = Joi.object({
    motivo: Joi.string().valid('comprovante_nao_conferido', 'desistencia', 'sem_estoque', 'outro').allow(null),
    nota: Joi.string().trim().max(500).allow('', null),
});

// One variant in the multi-variant create shape (mirrors VariantInput on the
// service). preco allows 0 because doação listings coerce every price to 0.
const produtoVarianteItem = Joi.object({
    unidade:                Joi.string().trim().max(50).required(),
    quantidade_por_unidade: Joi.number().positive().required(),
    rotulo:                 Joi.string().trim().max(120).allow('', null),
    preco:                  Joi.number().min(0).precision(2).required(),
    quantidade_inicial:     Joi.number().integer().min(0).max(ESTOQUE_MAX_POR_VARIANTE).required(),
});

/** Etiquetas (2026-10-26): nomes livres de até 40 letras. Anúncio: até 4
 *  (2026-11-28); produto da Produção: até 10. */
const produtoTagsItem = Joi.array().items(Joi.string().trim().min(1).max(40)).max(4)
    .messages({ 'array.max': 'No máximo 4 etiquetas por anúncio' });
export const produtoTagsBody = Joi.object({ tags: produtoTagsItem.required() });
export const produtoArtesanalTagsBody = Joi.object({ tags: Joi.array().items(Joi.string().trim().min(1).max(40)).max(10).required() });

export const createProdutoBody = Joi.object({
    titulo:                Joi.string().trim().min(2).max(255).required(),
    tags:                  produtoTagsItem,
    // 2026-11-27: cria (ou reaproveita) a produção com o nome desta etiqueta
    // — uma das `tags` — e já vincula ao anúncio.
    producao_da_etiqueta:  Joi.string().trim().min(2).max(40).allow('', null),
    descricao:             Joi.string().trim().allow('', null).max(5000),
    // Multi-variant shape (preferred) — N packs in one request.
    unidades_tipo:         Joi.array().items(produtoVarianteItem).min(1).max(20),
    // Legacy single-variant top-level fields (controller folds these into one
    // default variant when `unidades_tipo` is absent).
    preco:                 Joi.number().positive().precision(2),
    unidade:               Joi.string().trim().max(50),
    quantidade_por_unidade: Joi.number().positive(),
    rotulo:                Joi.string().trim().max(120).allow('', null),
    quantidade_disponivel: Joi.number().integer().min(0).max(ESTOQUE_MAX_POR_VARIANTE),
    // Aceitos de app antigo e ignorados (D177): semente_crioula, compliance_attested.
    semente_crioula:       Joi.boolean(),
    is_doacao:             Joi.boolean(),
    compliance_attested:   Joi.boolean(),
    // D80: origem animal exige o registro da inspeção (a regra "um sem o outro" é do serviço).
    origem_animal:         Joi.boolean(),
    registro_sanitario:    Joi.string().trim().min(3).max(80).allow('', null),
    // Frete: enviável pelos Correios (não perecível) + dados de cotação POR
    // UNIDADE. Ausentes → defaults na cotação (500 g / caixa mínima).
    enviavel_correios:     Joi.boolean(),
    // Perecível: obrigatório ao publicar — decide a janela de arrependimento
    // (CDC art. 49); não é mais inferido do Correios.
    perecivel:             Joi.boolean().required().messages({ 'any.required': 'Informe se o produto é perecível' }),
    peso_gramas:           Joi.number().integer().min(1).max(30000).allow(null),
    altura_cm:             Joi.number().integer().min(1).max(150).allow(null),
    largura_cm:            Joi.number().integer().min(1).max(150).allow(null),
    comprimento_cm:        Joi.number().integer().min(1).max(150).allow(null),
    imagem_ids:            Joi.array().items(Joi.string().guid({ version: ['uuidv4'] })).max(10),
    // Optional provenance links to the seller's plantio/colheita/processamento.
    // Proveniência N:N (2026-09-06): lista completa; `atividade_id` (um só) segue aceito por compatibilidade.
    atividade_ids:         Joi.array().items(Joi.string().guid({ version: ['uuidv4'] })).max(10).allow(null),
    atividade_id:          Joi.string().guid({ version: ['uuidv4'] }).allow(null),
    // D42: de quem é o anúncio (pessoa do grupo); ausente → herda da produção vinculada.
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
}).or('unidades_tipo', 'preco');

export const updateProdutoBody = Joi.object({
    titulo:                Joi.string().trim().min(2).max(255),
    tags:                  produtoTagsItem,
    descricao:             Joi.string().trim().allow('', null).max(5000),
    preco:                 Joi.number().positive().precision(2),
    unidade:               Joi.string().trim().max(50),
    quantidade_disponivel: Joi.number().integer().min(0).max(ESTOQUE_MAX_POR_VARIANTE),
    ativo:                 Joi.boolean(),
    // `destaque` NÃO entra aqui de propósito: a vitrine ordena por ele, e
    // qualquer vendedor que montasse o PUT à mão fixava o próprio anúncio no
    // topo do Mercado. A tela nunca enviou este campo; o stripUnknown o descarta.
    // D80: origem animal + registro da inspeção sanitária.
    origem_animal:         Joi.boolean(),
    registro_sanitario:    Joi.string().trim().min(3).max(80).allow('', null),
    enviavel_correios:     Joi.boolean(),
    perecivel:             Joi.boolean(),
    peso_gramas:           Joi.number().integer().min(1).max(30000).allow(null),
    altura_cm:             Joi.number().integer().min(1).max(150).allow(null),
    largura_cm:            Joi.number().integer().min(1).max(150).allow(null),
    comprimento_cm:        Joi.number().integer().min(1).max(150).allow(null),
    // Variant-level edits. Each entry maps to one variant by `id` (edit existing)
    // or creates a new one when `id` is omitted. `preco` writes a new price-history
    // row; `quantidade_inicial` mints additional stock; `ativo:false` deactivates.
    unidades_tipo_patch:   Joi.array().items(Joi.object({
        id:                     Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
        unidade:                Joi.string().trim().max(50).optional().allow(null),
        quantidade_por_unidade: Joi.number().positive().optional().allow(null),
        rotulo:                 Joi.string().trim().max(120).optional().allow('', null),
        preco:                  Joi.number().min(0).precision(2).optional().allow(null),
        quantidade_inicial:     Joi.number().integer().min(0).max(ESTOQUE_MAX_POR_VARIANTE).optional().allow(null),
        quantidade_disponivel:  Joi.number().integer().min(0).max(ESTOQUE_MAX_POR_VARIANTE).optional().allow(null),
        ativo:                  Joi.boolean().optional().allow(null),
    })).max(50).optional(),
    // Provenance links — null clears, a uuid links (and publishes the record).
    // Proveniência N:N (2026-09-06): lista completa; `atividade_id` (um só) segue aceito por compatibilidade.
    atividade_ids:         Joi.array().items(Joi.string().guid({ version: ['uuidv4'] })).max(10).allow(null),
    atividade_id:          Joi.string().guid({ version: ['uuidv4'] }).allow(null),
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
}).min(1);

// Uma escolha de frete por grupo de venda (vendedor × grupo) do carrinho.
const freteEscolhaItem = Joi.object({
    usuario_vendedor_id: Joi.string().guid({ version: ['uuidv4'] }).allow(null),
    grupo_vendedor_id: Joi.string().guid({ version: ['uuidv4'] }).allow(null),
    metodo: Joi.string().valid('local', 'correios', 'retirada').required(),
});

export const createCarrinhoBody = Joi.object({
    // Phase A: cart lines transact on variants (produto_unidade_tipo_id) —
    // this schema previously still required the pre-variant `produto_id`,
    // which stripUnknown turned into a guaranteed 400 on checkout.
    itens: Joi.array().items(Joi.object({
        produto_unidade_tipo_id: Joi.string().guid({ version: ['uuidv4'] }).required(),
        quantidade: Joi.number().integer().min(1).max(9999),
    })).min(1).max(50).required(),
    endereco_id: Joi.string().guid({ version: ['uuidv4'] }).allow(null),
    fretes: Joi.array().items(freteEscolhaItem).max(50),
    // Compra EM NOME do grupo (CNPJ): o id vem do BODY (ato explícito), nunca
    // do header de lente. Com ele, `endereco_id` é um endereço DO GRUPO.
    grupo_comprador_id: Joi.string().guid({ version: ['uuidv4'] }).allow(null),
});

// POST /auth/compras/frete — avaliação de entrega do carrinho: quais métodos
// existem por vendedor, cotação dos Correios e itens sem opção de entrega.
export const avaliarFreteBody = Joi.object({
    itens: Joi.array().items(Joi.object({
        produto_unidade_tipo_id: Joi.string().guid({ version: ['uuidv4'] }).required(),
        quantidade: Joi.number().integer().min(1).max(9999),
    })).min(1).max(50).required(),
    endereco_id: Joi.string().guid({ version: ['uuidv4'] }).required(),
    // Compra em nome do grupo: o endereço avaliado é do grupo.
    grupo_comprador_id: Joi.string().guid({ version: ['uuidv4'] }).allow(null),
});

// Arrependimento (CDC art. 49): motivo é opcional (a lei não exige
// justificativa). Não há recusa — o direito é potestativo; abuso vira
// denúncia de usuário, não bloqueio do reembolso.
export const solicitarDevolucaoBody = Joi.object({
    motivo: Joi.string().trim().max(2000).allow('', null),
    // Devolução por item (2026-11-24): quais itens e quantas unidades de cada.
    // Sem a lista, volta tudo o que pode voltar.
    itens: Joi.array().max(200).items(Joi.object({
        compra_produto_id: Joi.string().uuid().required(),
        quantidade: Joi.number().integer().min(1).max(100000).required(),
    })).allow(null),
});

// Configuração de entrega do vendedor (perfil pessoal). null em
// entrega_local_valor = não oferece entrega local; 0 = grátis.
export const updateEntregaBody = Joi.object({
    entrega_local_valor: Joi.number().min(0).max(999999).allow(null),
    // Delivery por km (D114): R$ por km de rota, somado à taxa (null/0 = só a taxa).
    entrega_local_km_valor: Joi.number().min(0).max(999).allow(null),
    envio_correios: Joi.boolean(),
    // Despacho com seguro no valor dos produtos (2026-12-07).
    despacho_com_seguro: Joi.boolean(),
    // Retirada no local: o comprador busca no endereço do vendedor.
    retirada_local: Joi.boolean(),
    entrega_cidades: Joi.array().items(entregaCidadeItem).max(100),
}).min(1).messages({
    'object.min': 'Ao menos um campo deve ser informado',
});

export const avaliarProdutoBody = Joi.object({
    nota: Joi.number().integer().min(1).max(5).required(),
});

// PUT /auth/carrinho/itens/:produtoId — set the absolute quantity for one
// cart line. 0 isn't accepted here (the route translates "set to 0" into
// DELETE on the client); allowing it would mean a successful PUT could
// silently remove an item, which makes the API contract muddier.
export const setCarrinhoItemBody = Joi.object({
    quantidade: Joi.number().integer().min(1).max(9999).required(),
});

export const comentarAvaliacaoBody = Joi.object({
    comentario: Joi.string().trim().min(1).max(2000).required(),
});

// ── Report an abusive user (denúncia de usuário) ─────────────────────────────
export const reportUserBody = Joi.object({
    motivo:      Joi.string().valid('ofensivo', 'assedio', 'spam', 'golpe', 'outro').required(),
    detalhe:     Joi.string().trim().max(2000).allow('', null),
    compra_id:   Joi.string().guid({ version: ['uuidv4'] }).allow(null),
});

export const denunciaUsuarioIdParams = Joi.object({
    denunciaId: Joi.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);

export const reviewDenunciaUsuarioBody = Joi.object({
    status:       Joi.string().valid('procedente', 'improcedente').required(),
    action_taken: Joi.string().trim().max(40).allow('', null),
    nota:         Joi.string().trim().min(1).max(2000).required(),
});

// ── Migrar produção / anúncios pessoais para o grupo (2026-10-23) ───────────
// Exatamente um alvo: tudo, um anúncio ou um produto artesanal.
export const migracaoGrupoBody = Joi.object({
    tudo:                 Joi.boolean().valid(true),
    anuncio_id:           Joi.string().guid({ version: ['uuidv4'] }),
    produto_artesanal_id: Joi.string().guid({ version: ['uuidv4'] }),
}).xor('tudo', 'anuncio_id', 'produto_artesanal_id');

// "De quem é" do anúncio do grupo, sem voltar à fila: uma pessoa, ou do grupo.
export const produtoResponsavelBody = Joi.object({
    responsavel_pessoa_id: Joi.string().guid({ version: ['uuidv4'] }).allow(null),
    do_grupo:              Joi.boolean(),
}).or('responsavel_pessoa_id', 'do_grupo');

// ── Mensalidade (D93, 2026-11-18) ────────────────────────────────────────────
export const comprovanteGastoParams = Joi.object({
    imagemId: Joi.string().uuid().required(),
});
export const mensalidadeComprovanteIdParams = Joi.object({
    id: Joi.string().uuid().required(),
});
export const mensalidadeAlvoQuery = Joi.object({
    grupo_id: Joi.string().uuid().optional(),
});
export const mensalidadeHistoricoQuery = Joi.object({
    usuario_id: Joi.string().uuid().optional(),
    grupo_id: Joi.string().uuid().optional(),
}).xor('usuario_id', 'grupo_id');
export const mensalidadePrecosBody = Joi.object({
    usuario_centavos: Joi.number().integer().min(0).max(1_000_000).required(),
    grupo_centavos: Joi.number().integer().min(0).max(1_000_000).required(),
});
export const mensalidadeCortesiaBody = Joi.object({
    usuario_id: Joi.string().uuid().allow(null).optional(),
    grupo_id: Joi.string().uuid().allow(null).optional(),
    meses: Joi.number().integer().min(1).max(12).required(),
    motivo: Joi.string().trim().max(300).allow('', null).optional(),
});
export const mensalidadeRecusaBody = Joi.object({
    motivo: Joi.string().trim().min(1).max(300).required(),
});

// ── Vendedor: documento pedido pela moderação (D95, 2026-11-18) ─────────────
export const vendedorAutorizacaoIdParams = Joi.object({
    autorizacaoId: Joi.string().uuid().required(),
});
/** Arquivo de um documento do pedido de venda do grupo (D136). */
export const grupoDocumentoArquivoParams = Joi.object({
    id: Joi.string().uuid().required(),
    docId: Joi.string().uuid().required(),
});

export const pedirDocumentoVendedorBody = Joi.object({
    documento: Joi.string().trim().min(1).max(120).required(),
    mensagem: Joi.string().trim().min(1).max(1000).required(),
});

// ── Teste fechado (D100, 2026-11-25): convites da moderação ─────────────────
export const conviteTesteIdParams = Joi.object({
    conviteId: Joi.string().uuid().required(),
});
// D102: registro de conversa/vídeo/visita com quem pede para vender.
// Tornar um contato (WhatsApp, rede social, endereço) público ou privado.
export const contatoPublicoBody = Joi.object({
    publico: Joi.boolean().strict().required(),
});
// D106 — correção de CPF de quem vende.
export const cpfCorrecaoBody = Joi.object({
    cpf: Joi.string().trim().max(18).required(),
    motivo: Joi.string().trim().max(500).allow('', null),
});
export const cpfCorrecaoIdParams = Joi.object({
    correcaoId: Joi.string().uuid().required(),
});
export const cpfCorrecaoRecusaBody = Joi.object({
    motivo: Joi.string().trim().min(1).max(500).required(),
});
export const vendedorContatoIdParams = Joi.object({
    contatoId: Joi.string().uuid().required(),
});
export const vendedorContatoBody = Joi.object({
    usuario_id: Joi.string().uuid(),
    grupo_id: Joi.string().uuid(),
    tipo: Joi.string().valid('conversa', 'video', 'visita').required(),
    feito_em: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    nota: Joi.string().trim().max(1000).allow('', null),
}).xor('usuario_id', 'grupo_id');
export const conviteTesteBody = Joi.object({
    tipo: Joi.string().valid('pessoa', 'grupo').required(),
    email: Joi.when('tipo', { is: 'pessoa', then: Joi.string().trim().email({ tlds: false }).max(100).required(), otherwise: Joi.forbidden() }),
    grupo: Joi.when('tipo', { is: 'grupo', then: Joi.string().trim().min(1).max(200).required(), otherwise: Joi.forbidden() }),
});

// Federação (D116, 2026-12-05): lista de confiança. A forma fina dos
// endereços (https, sem porta, sem rede interna) é conferida no serviço.
export const feirinhaConfiadaIdParams = Joi.object({
    feirinhaId: Joi.string().uuid().required(),
});
export const anuncioDeForaIdParams = Joi.object({
    anuncioId: Joi.string().uuid().required(),
});
export const feirinhaConfiadaBody = Joi.object({
    nome: Joi.string().trim().min(2).max(80).required(),
    url_site: Joi.string().trim().max(200).required(),
    url_catalogo: Joi.string().trim().max(300).allow('', null).optional(),
    teto_anuncios: Joi.number().integer().min(1).max(2000).optional(),
});
export const feirinhaConfiadaPatchBody = Joi.object({
    nome: Joi.string().trim().min(2).max(80).optional(),
    teto_anuncios: Joi.number().integer().min(1).max(2000).optional(),
}).min(1);
export const feirinhaConfiadaCorteBody = Joi.object({
    motivo: Joi.string().trim().min(3).max(300).required(),
});

// Melhor Envio (2026-11-29): conectar a conta (da pessoa, ou do grupo com
// `grupo_id`) e a volta do OAuth (`code` + `state` assinado).
export const melhorEnvioConectarBody = Joi.object({
    grupo_id: Joi.string().guid({ version: ['uuidv4'] }).optional().allow(null),
});
export const melhorEnvioRetornoBody = Joi.object({
    code: Joi.string().min(10).max(4000).required(),
    state: Joi.string().min(20).max(1000).required(),
});

// Motoboy pelo WhatsApp (2026-11-30). `ref` = <id do pedido>.<assinatura>.
export const chamarMotoboyBody = Joi.object({
    valor: Joi.number().min(0).max(9999).precision(2).optional().allow(null),
});
export const corridaRefParams = Joi.object({
    ref: Joi.string().pattern(/^[0-9a-fA-F-]{36}\.[A-Za-z0-9_-]{43}$/).required(),
});
// D125: o nome vem da conta; o entregador só confirma o WhatsApp.
export const pedirCorridaBody = Joi.object({
    whatsapp: Joi.string().trim().min(10).max(20).required(),
});
