"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setPlantaPublicBody = exports.updatePlantaVariedadeBody = exports.updatePlantaEspecieBody = exports.updatePlantaDescricaoBody = exports.updatePlantaNomeBody = exports.koppenCodeParams = exports.localizacaoIdParams = exports.createLocalizacaoBody = exports.unificacaoIdParams = exports.mergeEspeciesBody = exports.createVariedadeBody = exports.especieIdParams = exports.createEspecieBody = exports.createPlantaBody = exports.plantaImagemParams = exports.plantaIdParams = exports.grantAccessBody = exports.grupoGrantParams = exports.grupoPessoaVincularBody = exports.grupoPessoaUpdateBody = exports.grupoPessoaBody = exports.grupoPessoaParams = exports.grupoMembroParams = exports.responsavelBody = exports.setGrupoComissaoBody = exports.updateGrupoBody = exports.updateGrupoBioBody = exports.createGrupoBody = exports.notaFiscalBody = exports.comprovanteAssinaturaIdParams = exports.recusarComprovanteAssinaturaBody = exports.confirmarComprovanteAssinaturaBody = exports.registrarAssinaturaBody = exports.cadastroFiscalBody = exports.updateRecebimentoBody = exports.whatsappBody = exports.socialProfileBody = exports.addEnderecoBody = exports.cepPreviewBody = exports.setAvatarBody = exports.updateHorariosBody = exports.updateSlugBody = exports.updateNomeBody = exports.whatsappIdParams = exports.socialProfileIdParams = exports.enderecoIdParams = exports.grupoWhatsappParams = exports.grupoSocialParams = exports.grupoEnderecoParams = exports.grupoIdParams = void 0;
exports.produtoIdParams = exports.plantaGastoParams = exports.atividadeGastoParams = exports.gastoRestoreParams = exports.updateAtividadeFinanceiraBody = exports.moverGastosBody = exports.cardHistoricoParams = exports.cupomAtivoBody = exports.cupomIdParams = exports.aplicarCupomBody = exports.updateGastoBody = exports.horasTrabalhadasParams = exports.updateHorasTrabalhadasBody = exports.addHorasTrabalhadasBody = exports.atividadeAvulsaParams = exports.atividadeAvulsaRenameBody = exports.atividadeAvulsaResponsavelBody = exports.atividadeAvulsaBody = exports.atividadeFinanceiraParams = exports.gastoAlvoAtividadeBody = exports.addAtividadeFinanceiraBody = exports.addGastoBody = exports.addPlantaImagemBody = exports.addProdutoArtesanalImagemBody = exports.setProdutoArtesanalVisibilityBody = exports.setProdutoArtesanalPublicBody = exports.updateProdutoArtesanalDescricaoBody = exports.updateProdutoArtesanalNomeBody = exports.createProdutoArtesanalBody = exports.produtoArtesanalImagemParams = exports.produtoArtesanalIdParams = exports.addAtividadeHorasBody = exports.addAtividadeComentarioBody = exports.addAtividadeImagemBody = exports.linkAtividadeProdutoArtesanalBody = exports.setAtividadeVisibilityBody = exports.setAtividadePublicBody = exports.updateAtividadeBody = exports.createAtividadeBody = exports.atividadeComentarioParams = exports.atividadeImagemParams = exports.atividadeIdParams = exports.blockUserBody = exports.moderacaoMotivoBody = exports.usuarioIdParams = exports.targetUserIdParams = exports.plantaVisibilityVoteBody = exports.plantaVisibilityProposalParams = exports.proposePlantaVisibilityBody = exports.setPlantaVisibilityBody = void 0;
exports.produtoResponsavelBody = exports.migracaoGrupoBody = exports.reviewDenunciaUsuarioBody = exports.denunciaUsuarioIdParams = exports.reportUserBody = exports.comentarAvaliacaoBody = exports.setCarrinhoItemBody = exports.avaliarProdutoBody = exports.updateEntregaBody = exports.solicitarDevolucaoBody = exports.avaliarFreteBody = exports.createCarrinhoBody = exports.createCompraBody = exports.updateProdutoBody = exports.createProdutoBody = exports.produtoTagsBody = exports.cancelarCompraBody = exports.bloqueioIdParams = exports.recusarComprovanteBody = exports.comprovantePixParams = exports.comprovantePixBody = exports.contestarReembolsoBody = exports.naoEntregueBody = exports.addProdutoImagemBody = exports.produtoImagemParams = exports.compraItemParams = exports.notificacaoIdParams = exports.vendedorIdParams = exports.avaliacaoIdParams = exports.comprovanteArquivoParams = exports.compraIdParams = exports.reprovarProdutoBody = void 0;
// Joi validation schemas for the /auth/profile and /auth/grupos endpoints.
const joi_1 = __importDefault(require("joi"));
const SLUG_REGEX = /^[a-z0-9-]+$/;
// ── Path params ─────────────────────────────────────────────────────────────
exports.grupoIdParams = joi_1.default.object({
    grupoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'string.guid': 'grupoId deve ser um UUID válido',
        'any.required': 'grupoId é obrigatório',
    }),
}).unknown(true);
exports.grupoEnderecoParams = joi_1.default.object({
    grupoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    enderecoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.grupoSocialParams = joi_1.default.object({
    grupoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    socialProfileId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.grupoWhatsappParams = joi_1.default.object({
    grupoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    whatsappId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.enderecoIdParams = joi_1.default.object({
    enderecoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.socialProfileIdParams = joi_1.default.object({
    socialProfileId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.whatsappIdParams = joi_1.default.object({
    whatsappId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
// ── Bodies — user profile ───────────────────────────────────────────────────
exports.updateNomeBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(2).max(255).required().messages({
        'string.min': 'Nome deve ter ao menos 2 caracteres',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome é obrigatório',
    }),
});
exports.updateSlugBody = joi_1.default.object({
    slug: joi_1.default.string().trim().lowercase().min(2).max(100).pattern(SLUG_REGEX).required().messages({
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
const horaCampo = joi_1.default.string().trim().pattern(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).allow(null).messages({
    'string.pattern.base': 'Horário deve estar no formato HH:MM (00:00–23:59)',
});
const diasCampo = joi_1.default.array().items(joi_1.default.number().integer().min(0).max(6)).max(7).allow(null).messages({
    'number.base': 'Dias devem ser números de 0 (domingo) a 6 (sábado)',
    'number.min': 'Dias devem ser números de 0 (domingo) a 6 (sábado)',
    'number.max': 'Dias devem ser números de 0 (domingo) a 6 (sábado)',
});
exports.updateHorariosBody = joi_1.default.object({
    horario_pedidos_inicio: horaCampo,
    horario_pedidos_fim: horaCampo,
    horario_pedidos_dias: diasCampo,
    horario_entregas_inicio: horaCampo,
    horario_entregas_fim: horaCampo,
    horario_entregas_dias: diasCampo,
})
    .and('horario_pedidos_inicio', 'horario_pedidos_fim')
    .and('horario_entregas_inicio', 'horario_entregas_fim')
    .min(1)
    .messages({
    'object.min': 'Informe ao menos um horário para atualizar',
    'object.and': 'Envie início e fim do horário juntos',
});
exports.setAvatarBody = joi_1.default.object({
    imagem_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'imagem_id é obrigatório',
        'string.guid': 'imagem_id deve ser um UUID válido',
    }),
});
exports.cepPreviewBody = joi_1.default.object({
    cep: joi_1.default.string().trim().pattern(/^\d{5}-?\d{3}$/).required().messages({
        'string.pattern.base': 'CEP deve ter 8 dígitos (com ou sem hífen)',
        'any.required': 'CEP é obrigatório',
    }),
});
exports.addEnderecoBody = joi_1.default.object({
    cep: joi_1.default.string().trim().pattern(/^\d{5}-?\d{3}$/).required().messages({
        'string.pattern.base': 'CEP deve ter 8 dígitos (com ou sem hífen)',
        'any.required': 'CEP é obrigatório',
    }),
    complemento: joi_1.default.string().trim().max(255).allow('', null).optional(),
    nome: joi_1.default.string().trim().max(255).allow('', null).optional(),
    // Visible on the public profile (grupo contact surfaces); ignored elsewhere.
    publico: joi_1.default.boolean().optional(),
    // Free-text schedule ("Sáb, 6h às 12h").
    horario: joi_1.default.string().trim().max(255).allow('', null).optional(),
});
exports.socialProfileBody = joi_1.default.object({
    social_profile: joi_1.default.string().trim().min(1).max(255).required().messages({
        'string.min': 'Perfil social não pode ser vazio',
        'string.max': 'Perfil social muito longo (máximo 255 caracteres)',
        'any.required': 'social_profile é obrigatório',
    }),
    publico: joi_1.default.boolean().optional(),
});
exports.whatsappBody = joi_1.default.object({
    whatsapp_number: joi_1.default.string()
        .trim()
        // accepts any input that yields 10-13 digits after stripping non-digits
        .custom((value, helpers) => {
        const digits = String(value ?? '').replace(/\D/g, '');
        if (digits.length < 10)
            return helpers.error('any.invalid', { reason: 'short' });
        if (digits.length > 13)
            return helpers.error('any.invalid', { reason: 'long' });
        return value;
    })
        .required()
        .messages({
        'any.invalid': 'WhatsApp deve ter entre 10 e 13 dígitos',
        'any.required': 'whatsapp_number é obrigatório',
    }),
    publico: joi_1.default.boolean().optional(),
});
// Dados de recebimento do vendedor (CPF + chave Pix).
exports.updateRecebimentoBody = joi_1.default.object({
    cpf: joi_1.default.string().trim().max(18).allow('', null).optional(),
    pix_key: joi_1.default.string().trim().max(255).allow('', null).optional(),
    pix_key_type: joi_1.default.string().trim().lowercase().valid('cpf', 'cnpj', 'email', 'telefone', 'aleatoria').allow('', null).optional(),
}).min(1).messages({
    'object.min': 'Ao menos um campo deve ser informado',
});
// Cadastro fiscal ("qual destes você tem?") — usuário e grupo compartilham o
// mesmo body. Validação de DV e de combinação fica no FiscalService.
exports.cadastroFiscalBody = joi_1.default.object({
    cnpj: joi_1.default.string().trim().max(18).allow('', null).optional(),
    razao_social: joi_1.default.string().trim().max(120).allow('', null).optional(),
    mei: joi_1.default.boolean().allow(null).optional(),
    inscricao_estadual: joi_1.default.string().trim().max(20).allow('', null).optional(),
    inscricao_estadual_uf: joi_1.default.string().trim().uppercase().length(2).allow('', null).optional(),
});
// Assinatura (D35): o operador registra pagamento ou cortesia.
exports.registrarAssinaturaBody = joi_1.default.object({
    usuario_id: joi_1.default.string().guid({ version: ['uuidv4'] }),
    grupo_id: joi_1.default.string().guid({ version: ['uuidv4'] }),
    plano: joi_1.default.string().valid('individual', 'grupo_ate_10', 'grupo_ate_25', 'grupo_acima').required(),
    tipo: joi_1.default.string().valid('paga', 'cortesia').required(),
    meses: joi_1.default.number().integer().min(1).max(12).required(),
    valor_centavos: joi_1.default.number().integer().min(0).max(10000000).allow(null),
    pix_e2e: joi_1.default.string().trim().max(32).allow('', null),
    motivo: joi_1.default.string().trim().max(300).allow('', null),
}).xor('usuario_id', 'grupo_id');
// Comprovante da mensalidade: o operador confirma (pode ajustar o que conferiu) ou recusa.
exports.confirmarComprovanteAssinaturaBody = joi_1.default.object({
    plano: joi_1.default.string().valid('individual', 'grupo_ate_10', 'grupo_ate_25', 'grupo_acima').allow(null),
    meses: joi_1.default.number().integer().min(1).max(12).allow(null),
    valor_centavos: joi_1.default.number().integer().min(0).max(10000000).allow(null),
    pix_e2e: joi_1.default.string().trim().max(32).allow('', null),
    motivo: joi_1.default.string().trim().max(300).allow('', null),
});
exports.recusarComprovanteAssinaturaBody = joi_1.default.object({
    motivo: joi_1.default.string().trim().min(3).max(300).required().messages({ 'any.required': 'Diga o motivo da recusa', 'string.min': 'Diga o motivo da recusa' }),
});
exports.comprovanteAssinaturaIdParams = joi_1.default.object({
    id: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
});
// Nota fiscal no pedido: chave de acesso (44 dígitos, com ou sem pontuação).
exports.notaFiscalBody = joi_1.default.object({
    chave: joi_1.default.string().trim().max(60).allow('', null).optional(),
});
// ── Bodies — grupo ──────────────────────────────────────────────────────────
const PIX_TYPES = ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'];
exports.createGrupoBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(2).max(255).required(),
    slug: joi_1.default.string().trim().lowercase().min(2).max(100).pattern(SLUG_REGEX).optional().allow('', null),
    cnpj: joi_1.default.string().trim().max(18).optional().allow('', null),
    pix_key: joi_1.default.string().trim().max(255).optional().allow('', null),
    pix_key_type: joi_1.default.string().trim().lowercase().valid(...PIX_TYPES).optional().allow('', null),
    is_vendedor: joi_1.default.boolean().optional(),
    // Afiliação (2026-10-23): @ de quem indicou pelo link (?v=@slug). Opcional; ignorado se não existir.
    indicacao_slug: joi_1.default.string().trim().max(101).allow('', null).optional(),
});
// Grupo description (append-only GrupoBio history; empty string clears it).
exports.updateGrupoBioBody = joi_1.default.object({
    bio: joi_1.default.string().trim().max(2000).required().allow('').messages({
        'string.max': 'Descrição muito longa (máximo 2000 caracteres)',
        'any.required': 'Campo "bio" é obrigatório',
    }),
});
// Uma cidade atendida na entrega local (replace-all no PUT — a lista enviada
// é o estado final; vazia = entrega só no próprio município). Compartilhado
// pelo updateGrupoBody e pelo updateEntregaBody do perfil pessoal.
const entregaCidadeItem = joi_1.default.object({
    cidade: joi_1.default.string().trim().min(2).max(120).required(),
    uf: joi_1.default.string().trim().uppercase().length(2).pattern(/^[A-Z]{2}$/).required(),
    ibge_code: joi_1.default.string().trim().max(10).allow('', null).optional(),
});
exports.updateGrupoBody = joi_1.default.object({
    slug: joi_1.default.string().trim().lowercase().min(2).max(100).pattern(SLUG_REGEX).allow('', null).optional(),
    cnpj: joi_1.default.string().trim().max(18).allow('', null).optional(),
    pix_key: joi_1.default.string().trim().max(255).allow('', null).optional(),
    pix_key_type: joi_1.default.string().trim().lowercase().valid(...PIX_TYPES).allow('', null).optional(),
    is_vendedor: joi_1.default.boolean().optional(),
    // Vitrine pública em /g/<slug> (opt-out: o grupo nasce visível).
    perfil_publico: joi_1.default.boolean().optional(),
    // Entrega: taxa fixa da entrega local (null = não oferece; 0 = grátis) e
    // opt-in de despacho pelos Correios.
    entrega_local_valor: joi_1.default.number().min(0).max(999999).allow(null).optional(),
    envio_correios: joi_1.default.boolean().optional(),
    retirada_local: joi_1.default.boolean().optional(),
    entrega_cidades: joi_1.default.array().items(entregaCidadeItem).max(100).optional(),
    // D53: dia do repasse — 'semanal' (0-6, 0 = domingo) ou 'mensal' (1-28).
    repasse_ciclo: joi_1.default.string().valid('semanal', 'mensal', 'nenhum').allow(null).optional(),
    repasse_dia: joi_1.default.number().integer().min(0).max(28).allow(null).optional(),
}).min(1).messages({
    'object.min': 'Ao menos um campo deve ser informado',
});
// Split de pagamento do grupo: % que fica com o grupo numa venda grupo-branded.
exports.setGrupoComissaoBody = joi_1.default.object({
    percentual_grupo: joi_1.default.number().min(0).max(100).required().messages({
        'any.required': 'percentual_grupo é obrigatório',
        'number.min': 'Percentual do grupo deve estar entre 0 e 100',
        'number.max': 'Percentual do grupo deve estar entre 0 e 100',
    }),
});
// ── Pessoas do grupo (D42) ──────────────────────────────────────────────────
/** PUT …/responsavel — troca "de quem é" (planta / produto artesanal). */
exports.responsavelBody = joi_1.default.object({
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null).required(),
});
exports.grupoMembroParams = joi_1.default.object({
    grupoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    usuarioId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.grupoPessoaParams = joi_1.default.object({
    grupoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    pessoaId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.grupoPessoaBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(2).max(120).required().messages({
        'any.required': 'nome é obrigatório',
        'string.min': 'nome deve ter pelo menos 2 caracteres',
        'string.max': 'nome deve ter no máximo 120 caracteres',
    }),
    pix_key: joi_1.default.string().trim().max(255).allow('', null).optional(),
});
exports.grupoPessoaUpdateBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(2).max(120).optional(),
    pix_key: joi_1.default.string().trim().max(255).allow('', null).optional(),
    // 2026-10-26: pode ser vinculada como produtora de um anúncio.
    produtora_autorizada: joi_1.default.boolean().optional(),
}).min(1);
exports.grupoPessoaVincularBody = joi_1.default.object({
    usuario_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'usuario_id é obrigatório',
        'string.guid': 'usuario_id deve ser um UUID válido',
    }),
});
// ── Grupo member access ─────────────────────────────────────────────────────
exports.grupoGrantParams = joi_1.default.object({
    grupoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    grantId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.grantAccessBody = joi_1.default.object({
    targetUserId: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'targetUserId é obrigatório',
        'string.guid': 'targetUserId deve ser um UUID válido',
    }),
    funcionalidadeId: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'funcionalidadeId é obrigatório',
        'string.guid': 'funcionalidadeId deve ser um UUID válido',
    }),
    acessoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'acessoId é obrigatório',
        'string.guid': 'acessoId deve ser um UUID válido',
    }),
});
// ── Plantas (Stage 1) ───────────────────────────────────────────────────────
exports.plantaIdParams = joi_1.default.object({
    plantaId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.plantaImagemParams = joi_1.default.object({
    plantaId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    plantaImagemId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.createPlantaBody = joi_1.default.object({
    especie_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional(),
    variedade_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional(),
    especie_nome_cientifico: joi_1.default.string().trim().min(2).max(255).optional().allow('', null),
    grupo_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    // D42: de quem é (pessoa do grupo) — só vale com lente; validado no serviço.
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    nome: joi_1.default.string().trim().min(2).max(255).required().messages({
        'string.min': 'Nome deve ter ao menos 2 caracteres',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome é obrigatório',
    }),
    descricao: joi_1.default.string().trim().max(5000).optional().allow('', null),
    imagem_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional(),
    imagem_ids: joi_1.default.array()
        .items(joi_1.default.string().guid({ version: ['uuidv4'] }))
        .max(20)
        .optional()
        .messages({ 'array.max': 'Máximo 20 imagens por planta na criação' }),
});
// ── Espécie / Variedade ─────────────────────────────────────────────────────
exports.createEspecieBody = joi_1.default.object({
    nome_cientifico: joi_1.default.string().trim().min(3).max(255).required().messages({
        'string.min': 'Nome científico deve ter ao menos 3 caracteres',
        'string.max': 'Nome científico muito longo (máximo 255 caracteres)',
        'any.required': 'Nome científico é obrigatório',
    }),
    nome_popular: joi_1.default.string().trim().min(2).max(255).required().messages({
        'string.min': 'Nome popular deve ter ao menos 2 caracteres',
        'string.max': 'Nome popular muito longo (máximo 255 caracteres)',
        'any.required': 'Nome popular é obrigatório',
    }),
    familia: joi_1.default.string().trim().max(100).optional().allow('', null),
    genero: joi_1.default.string().trim().max(100).optional().allow('', null),
});
exports.especieIdParams = joi_1.default.object({
    especieId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.createVariedadeBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(1).max(255).required().messages({
        'string.min': 'Nome da variedade é obrigatório',
        'string.max': 'Nome da variedade muito longo (máximo 255 caracteres)',
        'any.required': 'Nome da variedade é obrigatório',
    }),
    is_crioula: joi_1.default.boolean().optional(),
});
exports.mergeEspeciesBody = joi_1.default.object({
    especie_duplicada_id: joi_1.default.string().guid().required().messages({
        'string.guid': 'especie_duplicada_id deve ser um UUID válido',
        'any.required': 'especie_duplicada_id é obrigatório',
    }),
    especie_canonica_id: joi_1.default.string().guid().required().messages({
        'string.guid': 'especie_canonica_id deve ser um UUID válido',
        'any.required': 'especie_canonica_id é obrigatório',
    }),
    motivo: joi_1.default.string().trim().max(2000).optional().allow('', null),
});
exports.unificacaoIdParams = joi_1.default.object({
    unificacaoId: joi_1.default.string().guid().required().messages({
        'string.guid': 'unificacaoId deve ser um UUID válido',
        'any.required': 'unificacaoId é obrigatório',
    }),
}).unknown(true);
// ── Contexto geográfico (clima / solo / localização) ────────────────────────
exports.createLocalizacaoBody = joi_1.default.object({
    city: joi_1.default.string().trim().max(100).optional().allow('', null),
    state: joi_1.default.string().trim().max(100).optional().allow('', null),
    country: joi_1.default.string().trim().max(100).optional().allow('', null),
    // latitude/longitude must be sent together; the service rejects a lone one.
    latitude: joi_1.default.number().min(-90).max(90).optional().allow(null).messages({
        'number.min': 'Latitude fora do intervalo (-90 a 90)',
        'number.max': 'Latitude fora do intervalo (-90 a 90)',
    }),
    longitude: joi_1.default.number().min(-180).max(180).optional().allow(null).messages({
        'number.min': 'Longitude fora do intervalo (-180 a 180)',
        'number.max': 'Longitude fora do intervalo (-180 a 180)',
    }),
    solo_id: joi_1.default.string().guid().optional().allow(null),
    solo_source: joi_1.default.string().valid('pronasolos', 'user', 'expert', 'unknown').optional().allow(null),
    koppen_code: joi_1.default.string().trim().max(5).optional().allow('', null),
});
exports.localizacaoIdParams = joi_1.default.object({
    localizacaoId: joi_1.default.string().guid().required().messages({
        'string.guid': 'localizacaoId deve ser um UUID válido',
        'any.required': 'localizacaoId é obrigatório',
    }),
}).unknown(true);
exports.koppenCodeParams = joi_1.default.object({
    koppenCode: joi_1.default.string().trim().min(1).max(5).required().messages({
        'any.required': 'koppenCode é obrigatório',
    }),
}).unknown(true);
exports.updatePlantaNomeBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(2).max(255).required().messages({
        'string.min': 'Nome deve ter ao menos 2 caracteres',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
    }),
});
exports.updatePlantaDescricaoBody = joi_1.default.object({
    descricao: joi_1.default.string().trim().max(5000).required().allow('').messages({
        'string.max': 'Descrição muito longa (máximo 5000 caracteres)',
    }),
});
exports.updatePlantaEspecieBody = joi_1.default.object({
    especie_nome_cientifico: joi_1.default.string().trim().max(255).required().allow('').messages({
        'string.max': 'Nome científico muito longo (máximo 255 caracteres)',
        'any.required': 'especie_nome_cientifico é obrigatório',
    }),
});
exports.updatePlantaVariedadeBody = joi_1.default.object({
    // Pass a uuid to link the plant to that variedade, or null to clear it.
    variedade_id: joi_1.default.string().uuid().allow(null).required().messages({
        'string.guid': 'variedade_id deve ser um uuid válido',
        'any.required': 'variedade_id é obrigatório (use null para remover)',
    }),
});
exports.setPlantaPublicBody = joi_1.default.object({
    public: joi_1.default.boolean().required().messages({
        'any.required': 'public (boolean) é obrigatório',
    }),
});
// 'super_public' segue aceito por compatibilidade — o serviço normaliza para
// 'public' (o degrau intermediário "amigos" foi colapsado).
exports.setPlantaVisibilityBody = joi_1.default.object({
    visibility: joi_1.default.string()
        .valid('private', 'public', 'super_public')
        .required()
        .messages({
        'any.required': 'visibility é obrigatório',
        'any.only': 'visibility deve ser private | public',
    }),
});
// ── Planta visibility-consent voting (LGPD / Marco Civil) ──────────────────
exports.proposePlantaVisibilityBody = joi_1.default.object({
    visibility: joi_1.default.string().valid('public', 'super_public').required().messages({
        'any.required': 'visibility é obrigatório',
        'any.only': 'visibility deve ser public (privada não precisa de proposta)',
    }),
});
exports.plantaVisibilityProposalParams = joi_1.default.object({
    plantaId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    proposalId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.plantaVisibilityVoteBody = joi_1.default.object({
    vote: joi_1.default.string().valid('yes', 'no').required().messages({
        'any.required': 'vote é obrigatório',
        'any.only': 'vote deve ser yes | no',
    }),
});
// ── Follow / Block ──────────────────────────────────────────────────────────
exports.targetUserIdParams = joi_1.default.object({
    targetUserId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
/** `:usuarioId` das rotas de suspensão (moderação). */
exports.usuarioIdParams = joi_1.default.object({
    usuarioId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.moderacaoMotivoBody = joi_1.default.object({
    motivo: joi_1.default.string().trim().max(2000).allow('', null),
});
exports.blockUserBody = joi_1.default.object({
    reason: joi_1.default.string().trim().max(5000).optional().allow('', null),
});
// ── Atividades (produção numa entidade só) ────────────
const uuid = () => joi_1.default.string().guid({ version: ['uuidv4'] });
const isoDate = (field) => joi_1.default.string().isoDate().optional().allow('', null).messages({
    'string.isoDate': `${field} deve estar no formato ISO (YYYY-MM-DD)`,
});
const decimalField = (max) => joi_1.default.alternatives()
    .try(max == null ? joi_1.default.number().min(0) : joi_1.default.number().min(0).max(max), joi_1.default.string().pattern(/^\d+(\.\d+)?$/))
    .optional()
    .allow('', null);
exports.atividadeIdParams = joi_1.default.object({
    atividadeId: uuid().required(),
}).unknown(true);
exports.atividadeImagemParams = joi_1.default.object({
    atividadeId: uuid().required(),
    atividadeImagemId: uuid().required(),
}).unknown(true);
exports.atividadeComentarioParams = joi_1.default.object({
    atividadeId: uuid().required(),
    atividadeComentarioId: uuid().required(),
}).unknown(true);
exports.createAtividadeBody = joi_1.default.object({
    // Tipo único desde 2026-10-11 (D60): toda atividade é 'producao'.
    tipo: joi_1.default.string().valid('producao').required().messages({
        'any.only': 'tipo deve ser producao',
        'any.required': 'tipo é obrigatório',
    }),
    subtipo: joi_1.default.string().trim().max(30).optional().allow('', null).messages({
        'string.max': 'subtipo muito longo (máximo 30 caracteres)',
    }),
    planta_ou_semente_id: uuid().optional().allow(null),
    produto_artesanal_id: uuid().optional().allow(null),
    // D65 (2026-10-16): produção criada a partir do anúncio — nasce vinculada
    // (e pública), pendurada no produto artesanal do anúncio.
    produto_venda_id: uuid().optional().allow(null),
    especie_id: uuid().optional().allow(null),
    especie_nome_cientifico: joi_1.default.string().trim().min(2).max(255).optional().allow('', null),
    grupo_id: uuid().optional().allow(null),
    localizacao_id: uuid().optional().allow(null),
    data: isoDate('data'),
    quantidade: decimalField(),
    unidade_id: uuid().optional().allow('', null),
    lote: joi_1.default.string().trim().max(120).optional().allow('', null),
    taxa_germinacao: decimalField(100),
    descricao: joi_1.default.string().trim().max(5000).optional().allow('', null).messages({
        'string.max': 'Descrição muito longa (máximo 5000 caracteres)',
    }),
    imagem_id: uuid().optional(),
    imagem_ids: joi_1.default.array().items(uuid()).max(20).optional()
        .messages({ 'array.max': 'Máximo 20 imagens por atividade na criação' }),
    // D42 (2026-10-14): de quem é a produção (só sob a lente; sem valor herda da planta/produto).
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    horas: joi_1.default.number().positive().less(1e6).optional().allow(null).messages({
        'number.positive': 'Horas deve ser maior que zero',
    }),
});
exports.updateAtividadeBody = joi_1.default.object({
    subtipo: joi_1.default.string().trim().max(30).optional().allow('', null),
    data: isoDate('data'),
    quantidade: decimalField(),
    unidade_id: uuid().optional().allow('', null),
    lote: joi_1.default.string().trim().max(120).optional().allow('', null),
    taxa_germinacao: decimalField(100),
    descricao: joi_1.default.string().trim().max(5000).optional().allow('', null),
    localizacao_id: uuid().optional().allow(null),
}).min(1).messages({ 'object.min': 'Informe ao menos um campo para atualizar' });
exports.setAtividadePublicBody = joi_1.default.object({
    public: joi_1.default.boolean().required().messages({ 'any.required': 'public (boolean) é obrigatório' }),
});
exports.setAtividadeVisibilityBody = joi_1.default.object({
    visibility: joi_1.default.string().valid('private', 'public', 'super_public').required(),
});
exports.linkAtividadeProdutoArtesanalBody = joi_1.default.object({
    produto_artesanal_id: uuid().required(),
});
exports.addAtividadeImagemBody = joi_1.default.object({
    imagem_id: uuid().required().messages({
        'any.required': 'imagem_id é obrigatório',
        'string.guid': 'imagem_id deve ser um UUID válido',
    }),
    principal: joi_1.default.boolean().optional(),
    data_da_imagem: isoDate('data_da_imagem'),
});
exports.addAtividadeComentarioBody = joi_1.default.object({
    comentario: joi_1.default.string().trim().min(1).max(5000).required().messages({
        'string.empty': 'Comentário não pode ser vazio',
        'string.max': 'Comentário muito longo (máximo 5000 caracteres)',
        'any.required': 'Comentário é obrigatório',
    }),
    data_do_comentario: isoDate('data_do_comentario'),
});
exports.addAtividadeHorasBody = joi_1.default.object({
    horas: joi_1.default.number().positive().less(1e6).optional().messages({
        'number.base': 'Horas deve ser um número',
        'number.positive': 'Horas deve ser maior que zero',
        'number.less': 'Horas muito alto',
    }),
    // 2026-10-23: horário do trabalho ("HH:MM"); com os dois, a duração sai deles.
    hora_inicio: joi_1.default.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Início deve estar no formato HH:MM' }),
    hora_fim: joi_1.default.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Fim deve estar no formato HH:MM' }),
    nota: joi_1.default.string().trim().max(255).optional().allow('', null),
    data_trabalho: isoDate('data_trabalho'),
}).or('horas', 'hora_inicio').messages({ 'object.missing': 'Informe as horas ou o início e o fim' });
// ── Produto artesanal (handmade/processed products) ─────────────────────────
exports.produtoArtesanalIdParams = joi_1.default.object({
    produtoArtesanalId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.produtoArtesanalImagemParams = joi_1.default.object({
    produtoArtesanalId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    produtoArtesanalImagemId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.createProdutoArtesanalBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(2).max(255).required(),
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    descricao: joi_1.default.string().trim().max(5000).optional().allow('', null),
    imagem_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional(),
    imagem_ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).max(20).optional(),
});
exports.updateProdutoArtesanalNomeBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(2).max(255).required(),
});
exports.updateProdutoArtesanalDescricaoBody = joi_1.default.object({
    descricao: joi_1.default.string().trim().max(5000).required().allow(''),
});
exports.setProdutoArtesanalPublicBody = joi_1.default.object({
    public: joi_1.default.boolean().required(),
});
exports.setProdutoArtesanalVisibilityBody = joi_1.default.object({
    visibility: joi_1.default.string().valid('private', 'public', 'super_public').required(),
});
exports.addProdutoArtesanalImagemBody = joi_1.default.object({
    imagem_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'imagem_id é obrigatório',
        'string.guid': 'imagem_id deve ser um UUID válido',
    }),
    principal: joi_1.default.boolean().optional(),
});
exports.addPlantaImagemBody = joi_1.default.object({
    imagem_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required().messages({
        'any.required': 'imagem_id é obrigatório',
        'string.guid': 'imagem_id deve ser um UUID válido',
    }),
    principal: joi_1.default.boolean().optional(),
});
// ── Gastos (expenses on atividade / planta) ──────────────────────────────────
exports.addGastoBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(1).max(255).required().messages({
        'string.empty': 'Nome do gasto não pode ser vazio',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome do gasto é obrigatório',
    }),
    valor: joi_1.default.number().positive().less(1e10).required().messages({
        'number.base': 'Valor deve ser um número',
        'number.positive': 'Valor deve ser maior que zero',
        'number.less': 'Valor muito alto',
        'any.required': 'Valor é obrigatório',
    }),
    descricao: joi_1.default.string().trim().max(2000).optional().allow('', null).messages({
        'string.max': 'Descrição muito longa (máximo 2000 caracteres)',
    }),
    data_gasto: joi_1.default.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_gasto deve estar no formato ISO (YYYY-MM-DD)',
    }),
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    // Comprovante (2026-10-13): fotos já enviadas, vinculadas na criação. Opcional.
    imagem_ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).max(10).optional(),
});
// Manual finance entry ("+ Atividade" on Minhas finanças): gasto or ganho.
exports.addAtividadeFinanceiraBody = joi_1.default.object({
    tipo: joi_1.default.string().valid('gasto', 'ganho').required().messages({
        'any.only': "tipo deve ser 'gasto' ou 'ganho'",
        'any.required': 'tipo é obrigatório',
    }),
    nome: joi_1.default.string().trim().min(1).max(255).required().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome da atividade é obrigatório',
    }),
    valor: joi_1.default.number().positive().less(1e10).required().messages({
        'number.base': 'Valor deve ser um número',
        'number.positive': 'Valor deve ser maior que zero',
        'number.less': 'Valor muito alto',
        'any.required': 'Valor é obrigatório',
    }),
    quantidade: joi_1.default.number().positive().less(1e10).optional().allow(null).messages({
        'number.base': 'Quantidade deve ser um número',
        'number.positive': 'Quantidade deve ser maior que zero',
        'number.less': 'Quantidade muito alta',
    }),
    valor_unitario: joi_1.default.number().positive().less(1e10).optional().allow(null).messages({
        'number.base': 'Preço deve ser um número',
        'number.positive': 'Preço deve ser maior que zero',
        'number.less': 'Preço muito alto',
    }),
    data_atividade: joi_1.default.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_atividade deve estar no formato ISO (YYYY-MM-DD)',
    }),
    categoria: joi_1.default.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Categoria muito longa (máximo 255 caracteres)',
    }),
    processo_rotulo: joi_1.default.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Rótulo do processo muito longo (máximo 255 caracteres)',
    }),
    especie_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'especie_id deve ser um UUID válido',
    }),
    produto_artesanal_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_artesanal_id deve ser um UUID válido',
    }),
    atividade_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'atividade_id deve ser um UUID válido',
    }),
    // D67: lançamento no card do anúncio.
    produto_venda_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_venda_id deve ser um UUID válido',
    }),
    // Photos-first create flow: pre-uploaded imagem rows to link to the entry.
    imagem_ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).max(12).optional().allow(null).messages({
        'array.max': 'Máximo de 12 fotos por lançamento',
    }),
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
});
// Inline "add a new one" on the alvo dropdown (bare atividade, title only).
exports.gastoAlvoAtividadeBody = joi_1.default.object({
    tipo: joi_1.default.string().valid('producao').optional().default('producao'),
    titulo: joi_1.default.string().trim().min(1).max(30).required().messages({
        'string.empty': 'Título da atividade não pode ser vazio',
        'string.max': 'Título muito longo (máximo 30 caracteres)',
        'any.required': 'Título é obrigatório',
    }),
    especie_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'especie_id deve ser um UUID válido',
    }),
    produto_artesanal_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_artesanal_id deve ser um UUID válido',
    }),
    // D67: nova produção a partir do card do anúncio (nasce vinculada, caminho da D65).
    produto_venda_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null).messages({
        'string.guid': 'produto_venda_id deve ser um UUID válido',
    }),
});
exports.atividadeFinanceiraParams = joi_1.default.object({
    atividadeId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
// Atividade avulsa (categoria do ledger com vida própria) — nasce no
// "+ atividade econômica", renomeia num UPDATE só, exclui junto com os
// lançamentos.
exports.atividadeAvulsaBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(1).max(255).required().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome da atividade é obrigatório',
    }),
    imagem_ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).max(12).optional().allow(null).messages({
        'array.max': 'Máximo de 12 fotos por atividade',
    }),
    // D42 (2026-10-14): de quem é a categoria (só sob a lente).
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
});
// PUT …/atividades-avulsas/:id/responsavel — null volta a "do grupo".
exports.atividadeAvulsaResponsavelBody = joi_1.default.object({
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
});
exports.atividadeAvulsaRenameBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(1).max(255).required().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
        'any.required': 'Nome da atividade é obrigatório',
    }),
});
exports.atividadeAvulsaParams = joi_1.default.object({
    avulsaId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
// Horas trabalhadas ("+ hr trabalhada") — só tempo, sem valor.
const horasField = joi_1.default.number().positive().less(1e6).messages({
    'number.base': 'Horas deve ser um número',
    'number.positive': 'Horas deve ser maior que zero',
    'number.less': 'Horas muito alto',
});
exports.addHorasTrabalhadasBody = joi_1.default.object({
    horas: horasField.optional(),
    // 2026-10-23: horário do trabalho ("HH:MM"); com os dois, a duração sai deles.
    hora_inicio: joi_1.default.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Início deve estar no formato HH:MM' }),
    hora_fim: joi_1.default.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Fim deve estar no formato HH:MM' }),
    nota: joi_1.default.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Nota muito longa (máximo 255 caracteres)',
    }),
    data_trabalho: joi_1.default.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_trabalho deve estar no formato ISO (YYYY-MM-DD)',
    }),
    especie_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    produto_artesanal_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    // 2026-10-23: o anúncio como alvo (o card de Finanças é o anúncio).
    produto_venda_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    // Com atividade_id, espécie/produto são derivados da atividade.
    atividade_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
}).or('especie_id', 'produto_artesanal_id', 'produto_venda_id', 'atividade_id').or('horas', 'hora_inicio').messages({
    'object.missing': 'Informe as horas (ou o início e o fim) e um alvo: especie_id, produto_artesanal_id, produto_venda_id ou atividade_id',
});
exports.updateHorasTrabalhadasBody = joi_1.default.object({
    horas: horasField.optional(),
    // 2026-10-23: horário do trabalho ("HH:MM"); com os dois, a duração sai deles.
    hora_inicio: joi_1.default.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Início deve estar no formato HH:MM' }),
    hora_fim: joi_1.default.string().trim().pattern(/^\d{1,2}:\d{2}$/).optional().allow('', null).messages({ 'string.pattern.base': 'Fim deve estar no formato HH:MM' }),
    atividade_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
    nota: joi_1.default.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Nota muito longa (máximo 255 caracteres)',
    }),
    data_trabalho: joi_1.default.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_trabalho deve estar no formato ISO (YYYY-MM-DD)',
    }),
}).min(1).messages({ 'object.min': 'Informe ao menos um campo para atualizar' });
exports.horasTrabalhadasParams = joi_1.default.object({
    registroId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
// Partial updates: every field optional, but at least one must be present.
exports.updateGastoBody = joi_1.default.object({
    nome: joi_1.default.string().trim().min(1).max(255).optional().messages({
        'string.empty': 'Nome do gasto não pode ser vazio',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
    }),
    valor: joi_1.default.number().positive().less(1e10).optional().messages({
        'number.base': 'Valor deve ser um número',
        'number.positive': 'Valor deve ser maior que zero',
        'number.less': 'Valor muito alto',
    }),
    descricao: joi_1.default.string().trim().max(2000).optional().allow('', null).messages({
        'string.max': 'Descrição muito longa (máximo 2000 caracteres)',
    }),
    data_gasto: joi_1.default.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_gasto deve estar no formato ISO (YYYY-MM-DD)',
    }),
}).min(1).messages({ 'object.min': 'Informe ao menos um campo para atualizar' });
// Cupom (D71, 2026-10-24).
exports.aplicarCupomBody = joi_1.default.object({
    codigo: joi_1.default.string().trim().min(2).max(41).required().messages({ 'any.required': 'Digite o cupom', 'string.empty': 'Digite o cupom' }),
    grupo_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null, ''),
});
exports.cupomIdParams = joi_1.default.object({ cupomId: joi_1.default.string().guid({ version: ['uuidv4'] }).required() }).unknown(true);
exports.cupomAtivoBody = joi_1.default.object({ ativo: joi_1.default.boolean().required() });
// Histórico do card (2026-10-23).
exports.cardHistoricoParams = joi_1.default.object({
    tipo: joi_1.default.string().valid('anuncio', 'produto_artesanal', 'especie', 'atividade_avulsa').required(),
    id: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
// Mover despesas para outro card (2026-10-23): exatamente um destino.
const uuidOpt = () => joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null);
exports.moverGastosBody = joi_1.default.object({
    ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).min(1).max(500).unique().required().messages({
        'array.min': 'Selecione ao menos uma despesa',
        'array.max': 'Selecione no máximo 500 despesas por vez',
        'any.required': 'Selecione ao menos uma despesa',
    }),
    destino: joi_1.default.object({
        especie_id: uuidOpt(),
        produto_artesanal_id: uuidOpt(),
        produto_venda_id: uuidOpt(),
        categoria: joi_1.default.string().trim().max(255).optional().allow('', null),
    }).required().messages({ 'any.required': 'Escolha um card de destino' }),
    atividade_id: uuidOpt(),
    processo_rotulo: joi_1.default.string().trim().max(255).optional().allow('', null),
});
exports.updateAtividadeFinanceiraBody = joi_1.default.object({
    tipo: joi_1.default.string().valid('gasto', 'ganho').optional().messages({
        'any.only': "tipo deve ser 'gasto' ou 'ganho'",
    }),
    nome: joi_1.default.string().trim().min(1).max(255).optional().messages({
        'string.empty': 'Nome da atividade não pode ser vazio',
        'string.max': 'Nome muito longo (máximo 255 caracteres)',
    }),
    valor: joi_1.default.number().positive().less(1e10).optional().messages({
        'number.base': 'Valor deve ser um número',
        'number.positive': 'Valor deve ser maior que zero',
        'number.less': 'Valor muito alto',
    }),
    quantidade: joi_1.default.number().positive().less(1e10).optional().allow(null).messages({
        'number.base': 'Quantidade deve ser um número',
        'number.positive': 'Quantidade deve ser maior que zero',
        'number.less': 'Quantidade muito alta',
    }),
    valor_unitario: joi_1.default.number().positive().less(1e10).optional().allow(null).messages({
        'number.base': 'Preço deve ser um número',
        'number.positive': 'Preço deve ser maior que zero',
        'number.less': 'Preço muito alto',
    }),
    data_atividade: joi_1.default.string().isoDate().optional().allow('', null).messages({
        'string.isoDate': 'data_atividade deve estar no formato ISO (YYYY-MM-DD)',
    }),
    categoria: joi_1.default.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Categoria muito longa (máximo 255 caracteres)',
    }),
    processo_rotulo: joi_1.default.string().trim().max(255).optional().allow('', null).messages({
        'string.max': 'Rótulo do processo muito longo (máximo 255 caracteres)',
    }),
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
}).min(1).messages({ 'object.min': 'Informe ao menos um campo para atualizar' });
// Restore route carries only the gasto id (no target segment).
exports.gastoRestoreParams = joi_1.default.object({
    gastoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.atividadeGastoParams = joi_1.default.object({
    atividadeId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    gastoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.plantaGastoParams = joi_1.default.object({
    plantaId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    gastoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
// ── Marketplace (produto_venda + compra + avaliação) ─────────────────────────
exports.produtoIdParams = joi_1.default.object({
    produtoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
/**
 * Turning a pending grupo listing down. The reason is OPTIONAL — an approver
 * who just wants it off the queue should not be blocked — but when given it is
 * what the submitter reads in their notificacao, so it is length-capped to
 * match produto_venda.reprovado_motivo.
 */
exports.reprovarProdutoBody = joi_1.default.object({
    motivo: joi_1.default.string().trim().max(500).allow('', null).optional().messages({
        'string.max': 'Motivo muito longo (máximo 500 caracteres)',
    }),
});
exports.compraIdParams = joi_1.default.object({
    compraId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.comprovanteArquivoParams = joi_1.default.object({
    compraId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    imagemId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.avaliacaoIdParams = joi_1.default.object({
    avaliacaoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.vendedorIdParams = joi_1.default.object({
    vendedorId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.notificacaoIdParams = joi_1.default.object({
    notificacaoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.compraItemParams = joi_1.default.object({
    compraId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    itemId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.produtoImagemParams = joi_1.default.object({
    produtoId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    imagemId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.addProdutoImagemBody = joi_1.default.object({
    imagem_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    principal: joi_1.default.boolean(),
});
exports.naoEntregueBody = joi_1.default.object({
    note: joi_1.default.string().trim().max(2000).allow('', null),
});
// Contestação do reembolso por fora ("não recebi") — nota opcional.
exports.contestarReembolsoBody = joi_1.default.object({
    nota: joi_1.default.string().trim().max(500).allow('', null),
});
// Comprovante do Pix (modo PAGAMENTO_MANUAL): vínculo de uma imagem já
// enviada (POST /imagens) à compra do próprio comprador.
exports.comprovantePixBody = joi_1.default.object({
    imagem_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    // E2E opcional (formato e ineditismo conferidos no service).
    e2e_id: joi_1.default.string().trim().max(32).allow('', null),
});
// Recusa de comprovante pelo vendedor ("não confere", D37).
exports.comprovantePixParams = joi_1.default.object({
    compraId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    comprovanteId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.recusarComprovanteBody = joi_1.default.object({
    motivo: joi_1.default.string().valid('valor_diferente', 'favorecido_errado', 'nao_esta_no_extrato', 'ilegivel', 'outro').required(),
    nota: joi_1.default.string().trim().max(500).allow('', null),
    // D56: denunciar à moderação e/ou bloquear o comprador (bloquear implica denunciar).
    denunciar: joi_1.default.boolean(),
    bloquear: joi_1.default.boolean(),
});
exports.bloqueioIdParams = joi_1.default.object({
    bloqueioId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
});
// Cancelamento com motivo (D37) — opcional para não quebrar clientes antigos.
exports.cancelarCompraBody = joi_1.default.object({
    motivo: joi_1.default.string().valid('comprovante_nao_conferido', 'desistencia', 'sem_estoque', 'outro').allow(null),
    nota: joi_1.default.string().trim().max(500).allow('', null),
});
// One variant in the multi-variant create shape (mirrors VariantInput on the
// service). preco allows 0 because doação listings coerce every price to 0.
const produtoVarianteItem = joi_1.default.object({
    unidade: joi_1.default.string().trim().max(50).required(),
    quantidade_por_unidade: joi_1.default.number().positive().required(),
    rotulo: joi_1.default.string().trim().max(120).allow('', null),
    preco: joi_1.default.number().min(0).precision(2).required(),
    quantidade_inicial: joi_1.default.number().integer().min(0).required(),
});
/** Etiquetas de produto (2026-10-26): até 10 nomes livres de até 40 letras. */
const produtoTagsItem = joi_1.default.array().items(joi_1.default.string().trim().min(1).max(40)).max(10);
exports.produtoTagsBody = joi_1.default.object({ tags: produtoTagsItem.required() });
exports.createProdutoBody = joi_1.default.object({
    titulo: joi_1.default.string().trim().min(2).max(255).required(),
    tags: produtoTagsItem,
    descricao: joi_1.default.string().trim().allow('', null).max(5000),
    especie_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    variedade_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    // Multi-variant shape (preferred) — N packs in one request.
    unidades_tipo: joi_1.default.array().items(produtoVarianteItem).min(1).max(20),
    // Legacy single-variant top-level fields (controller folds these into one
    // default variant when `unidades_tipo` is absent).
    preco: joi_1.default.number().positive().precision(2),
    unidade: joi_1.default.string().trim().max(50),
    quantidade_por_unidade: joi_1.default.number().positive(),
    rotulo: joi_1.default.string().trim().max(120).allow('', null),
    quantidade_disponivel: joi_1.default.number().integer().min(0),
    // Crioula-seed flags (MVP marketplace).
    semente_crioula: joi_1.default.boolean(),
    is_doacao: joi_1.default.boolean(),
    compliance_attested: joi_1.default.boolean(),
    // Frete: enviável pelos Correios (não perecível) + dados de cotação POR
    // UNIDADE. Ausentes → defaults na cotação (500 g / caixa mínima).
    enviavel_correios: joi_1.default.boolean(),
    // Perecível: obrigatório ao publicar — decide a janela de arrependimento
    // (CDC art. 49); não é mais inferido do Correios.
    perecivel: joi_1.default.boolean().required().messages({ 'any.required': 'Informe se o produto é perecível' }),
    peso_gramas: joi_1.default.number().integer().min(1).max(30000).allow(null),
    altura_cm: joi_1.default.number().integer().min(1).max(150).allow(null),
    largura_cm: joi_1.default.number().integer().min(1).max(150).allow(null),
    comprimento_cm: joi_1.default.number().integer().min(1).max(150).allow(null),
    imagem_ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).max(10),
    // Optional provenance links to the seller's plantio/colheita/processamento.
    // Proveniência N:N (2026-09-06): lista completa; `atividade_id` (um só) segue aceito por compatibilidade.
    atividade_ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).max(10).allow(null),
    atividade_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    // D42: de quem é o anúncio (pessoa do grupo); ausente → herda da produção vinculada.
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
}).or('unidades_tipo', 'preco');
exports.updateProdutoBody = joi_1.default.object({
    titulo: joi_1.default.string().trim().min(2).max(255),
    tags: produtoTagsItem,
    descricao: joi_1.default.string().trim().allow('', null).max(5000),
    preco: joi_1.default.number().positive().precision(2),
    unidade: joi_1.default.string().trim().max(50),
    quantidade_disponivel: joi_1.default.number().integer().min(0),
    ativo: joi_1.default.boolean(),
    destaque: joi_1.default.boolean(),
    enviavel_correios: joi_1.default.boolean(),
    perecivel: joi_1.default.boolean(),
    peso_gramas: joi_1.default.number().integer().min(1).max(30000).allow(null),
    altura_cm: joi_1.default.number().integer().min(1).max(150).allow(null),
    largura_cm: joi_1.default.number().integer().min(1).max(150).allow(null),
    comprimento_cm: joi_1.default.number().integer().min(1).max(150).allow(null),
    // Variant-level edits. Each entry maps to one variant by `id` (edit existing)
    // or creates a new one when `id` is omitted. `preco` writes a new price-history
    // row; `quantidade_inicial` mints additional stock; `ativo:false` deactivates.
    unidades_tipo_patch: joi_1.default.array().items(joi_1.default.object({
        id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
        unidade: joi_1.default.string().trim().max(50).optional().allow(null),
        quantidade_por_unidade: joi_1.default.number().positive().optional().allow(null),
        rotulo: joi_1.default.string().trim().max(120).optional().allow('', null),
        preco: joi_1.default.number().min(0).precision(2).optional().allow(null),
        quantidade_inicial: joi_1.default.number().integer().min(0).optional().allow(null),
        quantidade_disponivel: joi_1.default.number().integer().min(0).optional().allow(null),
        ativo: joi_1.default.boolean().optional().allow(null),
    })).max(50).optional(),
    // Provenance links — null clears, a uuid links (and publishes the record).
    // Proveniência N:N (2026-09-06): lista completa; `atividade_id` (um só) segue aceito por compatibilidade.
    atividade_ids: joi_1.default.array().items(joi_1.default.string().guid({ version: ['uuidv4'] })).max(10).allow(null),
    atividade_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).optional().allow(null),
}).min(1);
exports.createCompraBody = joi_1.default.object({
    // Phase A shape (preferred): the buyer transacts on a variant. The legacy
    // produto_id shape stays accepted — the controller resolves the default
    // variant. Exactly one of the two is required.
    produto_unidade_tipo_id: joi_1.default.string().guid({ version: ['uuidv4'] }),
    produto_id: joi_1.default.string().guid({ version: ['uuidv4'] }),
    // Teto igual ao do carrinho (CompraService.QUANTIDADE_MAX_POR_ITEM).
    quantidade: joi_1.default.number().integer().min(1).max(9999),
    endereco_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    // Entrega escolhida (opcional): 'local' (taxa fixa do vendedor),
    // 'correios' ou 'retirada' (o comprador busca no endereço do vendedor —
    // frete 0). Exige endereco_id; o valor é recalculado no servidor.
    frete_metodo: joi_1.default.string().valid('local', 'correios', 'retirada').allow(null),
}).xor('produto_unidade_tipo_id', 'produto_id');
// Uma escolha de frete por grupo de venda (vendedor × grupo) do carrinho.
const freteEscolhaItem = joi_1.default.object({
    usuario_vendedor_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    grupo_vendedor_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    metodo: joi_1.default.string().valid('local', 'correios', 'retirada').required(),
});
exports.createCarrinhoBody = joi_1.default.object({
    // Phase A: cart lines transact on variants (produto_unidade_tipo_id) —
    // this schema previously still required the pre-variant `produto_id`,
    // which stripUnknown turned into a guaranteed 400 on checkout.
    itens: joi_1.default.array().items(joi_1.default.object({
        produto_unidade_tipo_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
        quantidade: joi_1.default.number().integer().min(1).max(9999),
    })).min(1).max(50).required(),
    endereco_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    fretes: joi_1.default.array().items(freteEscolhaItem).max(50),
    // Compra EM NOME do grupo (CNPJ): o id vem do BODY (ato explícito), nunca
    // do header de lente. Com ele, `endereco_id` é um endereço DO GRUPO.
    grupo_comprador_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
});
// POST /auth/compras/frete — avaliação de entrega do carrinho: quais métodos
// existem por vendedor, cotação dos Correios e itens sem opção de entrega.
exports.avaliarFreteBody = joi_1.default.object({
    itens: joi_1.default.array().items(joi_1.default.object({
        produto_unidade_tipo_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
        quantidade: joi_1.default.number().integer().min(1).max(9999),
    })).min(1).max(50).required(),
    endereco_id: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
    // Compra em nome do grupo: o endereço avaliado é do grupo.
    grupo_comprador_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
});
// Arrependimento (CDC art. 49): motivo é opcional (a lei não exige
// justificativa). Não há recusa — o direito é potestativo; abuso vira
// denúncia de usuário, não bloqueio do reembolso.
exports.solicitarDevolucaoBody = joi_1.default.object({
    motivo: joi_1.default.string().trim().max(2000).allow('', null),
});
// Configuração de entrega do vendedor (perfil pessoal). null em
// entrega_local_valor = não oferece entrega local; 0 = grátis.
exports.updateEntregaBody = joi_1.default.object({
    entrega_local_valor: joi_1.default.number().min(0).max(999999).allow(null),
    envio_correios: joi_1.default.boolean(),
    // Retirada no local: o comprador busca no endereço do vendedor.
    retirada_local: joi_1.default.boolean(),
    entrega_cidades: joi_1.default.array().items(entregaCidadeItem).max(100),
}).min(1).messages({
    'object.min': 'Ao menos um campo deve ser informado',
});
exports.avaliarProdutoBody = joi_1.default.object({
    nota: joi_1.default.number().integer().min(1).max(5).required(),
});
// PUT /auth/carrinho/itens/:produtoId — set the absolute quantity for one
// cart line. 0 isn't accepted here (the route translates "set to 0" into
// DELETE on the client); allowing it would mean a successful PUT could
// silently remove an item, which makes the API contract muddier.
exports.setCarrinhoItemBody = joi_1.default.object({
    quantidade: joi_1.default.number().integer().min(1).max(9999).required(),
});
exports.comentarAvaliacaoBody = joi_1.default.object({
    comentario: joi_1.default.string().trim().min(1).max(2000).required(),
});
// ── Report an abusive user (denúncia de usuário) ─────────────────────────────
exports.reportUserBody = joi_1.default.object({
    motivo: joi_1.default.string().valid('ofensivo', 'assedio', 'spam', 'golpe', 'outro').required(),
    detalhe: joi_1.default.string().trim().max(2000).allow('', null),
    compra_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
});
exports.denunciaUsuarioIdParams = joi_1.default.object({
    denunciaId: joi_1.default.string().guid({ version: ['uuidv4'] }).required(),
}).unknown(true);
exports.reviewDenunciaUsuarioBody = joi_1.default.object({
    status: joi_1.default.string().valid('procedente', 'improcedente').required(),
    action_taken: joi_1.default.string().trim().max(40).allow('', null),
    nota: joi_1.default.string().trim().min(1).max(2000).required(),
});
// ── Migrar produção / anúncios pessoais para o grupo (2026-10-23) ───────────
// Exatamente um alvo: tudo, um anúncio, uma planta ou um produto artesanal.
exports.migracaoGrupoBody = joi_1.default.object({
    tudo: joi_1.default.boolean().valid(true),
    anuncio_id: joi_1.default.string().guid({ version: ['uuidv4'] }),
    planta_id: joi_1.default.string().guid({ version: ['uuidv4'] }),
    produto_artesanal_id: joi_1.default.string().guid({ version: ['uuidv4'] }),
}).xor('tudo', 'anuncio_id', 'planta_id', 'produto_artesanal_id');
// "De quem é" do anúncio do grupo, sem voltar à fila: uma pessoa, ou do grupo.
exports.produtoResponsavelBody = joi_1.default.object({
    responsavel_pessoa_id: joi_1.default.string().guid({ version: ['uuidv4'] }).allow(null),
    do_grupo: joi_1.default.boolean(),
}).or('responsavel_pessoa_id', 'do_grupo');
//# sourceMappingURL=validationPerfil.js.map