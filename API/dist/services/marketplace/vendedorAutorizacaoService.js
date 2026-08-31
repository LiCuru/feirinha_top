"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VendedorAutorizacaoService = void 0;
const imageService_1 = require("../content/imageService");
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const notificacaoService_1 = require("./notificacaoService");
const sementesAutorizacaoService_1 = require("./sementesAutorizacaoService");
const termsService_1 = require("../user/termsService");
const fiscalService_1 = require("../fiscal/fiscalService");
const assinaturaService_1 = require("./assinaturaService");
/**
 * Fila de aprovação manual de VENDEDORES — o coração do onboarding em tiers
 * do marketplace MVP:
 *
 *   Tier 0 (anunciar)  : conta + CPF válido + termos assinados + APROVAÇÃO
 *                        MANUAL nesta fila (documentos anexados; um moderador
 *                        com grant moderacao/gerenciar aprova/rejeita/revoga).
 *   Tier 1 (receber)   : chave Pix configurada no perfil. Checada no checkout
 *                        — um vendedor aprovado sem Pix pode anunciar, mas os
 *                        compradores não conseguem fechar pedido.
 *   Tier 2 (categorias): filas específicas por categoria restrita — hoje só
 *                        sementes crioulas (UsuarioSementesAutorizacao).
 *
 * Mesmo shape/fluxo da fila de sementes: request → listPending → approve/
 * reject → (revoke). "Está aprovado?" = última linha por submitted_at com
 * status='aprovada'.
 *
 * Kill-switch para dev: MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=false desliga o
 * gate de criação de anúncio (a fila continua existindo).
 *
 * Retenção (2026-08-23): os documentos NÃO são mais descartados após a
 * decisão — identificar quem vende é o propósito da coleta (CDC art. 13 III
 * por analogia; Decreto 7.962; Marco Civil). Ficam no bucket privado, só a
 * moderação os vê (proxy autenticado). LGPD segue pela minimização (só o que
 * identifica) e pela base legal declarada, não pelo descarte.
 */
const OBSERVACAO_MAX = 2000;
const REJECTION_MAX = 2000;
const ALL_STATUS = ['pendente', 'aprovada', 'rejeitada', 'revogada'];
function isStatus(s) {
    return ALL_STATUS.includes(s);
}
async function hydrate(rows) {
    const userIds = new Set();
    for (const r of rows) {
        userIds.add(r.usuario_id);
        if (r.reviewed_by)
            userIds.add(r.reviewed_by);
        for (const e of r.eventos ?? [])
            if (e.por)
                userIds.add(e.por);
    }
    const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)([...userIds]);
    // Moderação vê o perfil fiscal + documentos MASCARADOS do solicitante.
    const fiscais = new Map();
    for (const id of new Set(rows.map((r) => r.usuario_id)))
        fiscais.set(id, await fiscalService_1.FiscalService.resumoModeracao(id));
    return rows.map((r) => ({
        id: r.id,
        usuario: profiles.get(r.usuario_id) ?? null,
        fiscal: fiscais.get(r.usuario_id) ?? null,
        status: r.status,
        observacao: r.observacao,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        rejection_reason: r.rejection_reason,
        // Trilha completa de decisões (mais antiga primeiro) — o card da
        // moderação lista; a linha só guarda a última.
        historico: (r.eventos ?? []).map((e) => ({
            id: e.id,
            acao: e.acao,
            motivo: e.motivo,
            por: e.por ? profiles.get(e.por) ?? null : null,
            em: e.created_at,
        })),
        documentos: (r.documentos ?? []).map((d) => ({
            id: d.id,
            descricao: d.descricao,
            // Documento novo mora no bucket PRIVADO (a coluna guarda a key,
            // não uma URL) → sai pelo proxy autenticado da moderação. Legado
            // (URL pública http/data) continua direto.
            imagem_url: /^(https?:|data:)/.test(d.imagem?.imagem_url ?? '')
                ? d.imagem.imagem_url
                : d.imagem?.imagem_url ? `/auth/vendedor/autorizacao/${r.id}/documentos/${d.id}/arquivo` : null,
            uploaded_at: d.uploaded_at,
        })),
    }));
}
const fullSelect = {
    id: true,
    usuario_id: true,
    status: true,
    observacao: true,
    submitted_at: true,
    reviewed_by: true,
    reviewed_at: true,
    rejection_reason: true,
    documentos: {
        select: {
            id: true,
            descricao: true,
            uploaded_at: true,
            imagem: { select: { imagem_url: true } },
        },
    },
    eventos: {
        orderBy: { created_at: 'asc' },
        select: { id: true, acao: true, motivo: true, por: true, created_at: true },
    },
};
/** Uma linha no histórico da autorização. Append-only: nunca se edita. */
async function registrarEvento(autorizacaoId, acao, por, motivo) {
    await prismaClient_1.prisma.usuarioVendedorAutorizacaoEvento.create({
        data: { autorizacao_id: autorizacaoId, acao, por, motivo },
    });
}
class VendedorAutorizacaoService {
    /** O gate de anúncio pode ser desligado em dev (default: exigido). */
    static aprovacaoExigida() {
        return process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO !== 'false';
    }
    /**
     * Submete uma solicitação de aprovação de vendedor. Pré-requisitos checados
     * AQUI (uma vez, no lugar certo) e não a cada criação de anúncio:
     *   - CPF válido no perfil (dígitos verificadores — tipográfico, não KYC;
     *     a identidade real é verificada pelo PSP no onboarding de recebimento);
     *   - termos de uso + política de privacidade assinados;
     *   - ao menos um documento anexado (imagens do próprio usuário).
     */
    static async request(userId, input) {
        const usuario = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId },
            select: { cpf: true },
        });
        if (!usuario)
            throw new errorHandler_1.NotFoundError('Usuário');
        if (!(0, marketplaceUtils_1.isValidCpf)(usuario.cpf)) {
            throw new errorHandler_1.ValidationError('Cadastre um CPF válido no seu perfil antes de solicitar aprovação como vendedor');
        }
        const consent = await termsService_1.TermsService.getUserConsentStatus(userId);
        if (consent.consentRequired) {
            throw new errorHandler_1.ValidationError('Assine os termos de uso e a política de privacidade antes de solicitar aprovação como vendedor');
        }
        // Cadastro fiscal respondido ("qual destes você tem?") — é ele que
        // decide a trava da nota no pedido. Gate desligável (FISCAL_EXIGIR_CADASTRO).
        await fiscalService_1.FiscalService.exigirCadastro({ usuarioId: userId });
        if (!input.documentos || input.documentos.length === 0) {
            throw new errorHandler_1.ValidationError('Envie ao menos um documento (ex.: foto do CPF)');
        }
        if (input.documentos.length > 10) {
            throw new errorHandler_1.ValidationError('Máximo de 10 documentos por solicitação');
        }
        if (input.observacao && input.observacao.length > OBSERVACAO_MAX) {
            throw new errorHandler_1.ValidationError(`Observação muito longa (máximo ${OBSERVACAO_MAX} caracteres)`);
        }
        const pendente = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: userId, status: 'pendente' },
            select: { id: true },
        });
        if (pendente) {
            throw new errorHandler_1.ValidationError('Você já tem uma solicitação aguardando revisão');
        }
        // Toda imagem anexada precisa ser do próprio usuário (mesmo gate da
        // fila de sementes) — impede vincular documento de terceiros.
        const ids = input.documentos.map((d) => d.imagem_id);
        const imagens = await prismaClient_1.prisma.imagem.findMany({
            where: { id: { in: ids }, uploaded_by: userId, deleted: false },
            select: { id: true },
        });
        const foundIds = new Set(imagens.map((i) => i.id));
        if (ids.some((id) => !foundIds.has(id))) {
            throw new errorHandler_1.ValidationError('Você só pode anexar imagens que você mesmo enviou');
        }
        const created = await prismaClient_1.prisma.$transaction(async (tx) => {
            const row = await tx.usuarioVendedorAutorizacao.create({
                data: { usuario_id: userId, observacao: input.observacao ?? null },
                select: { id: true },
            });
            await tx.vendedorDocumentoImagem.createMany({
                data: input.documentos.map((d) => ({
                    autorizacao_id: row.id,
                    imagem_id: d.imagem_id,
                    descricao: d.descricao ?? null,
                })),
            });
            return row.id;
        });
        return this.getById(created, userId, { allowOwner: true });
    }
    static async getById(id, viewerId, opts = {}) {
        const row = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: fullSelect,
        });
        if (!row)
            throw new errorHandler_1.NotFoundError('Solicitação');
        if (row.usuario_id !== viewerId && !opts.allowOwner) {
            throw new errorHandler_1.ForbiddenError('Sem permissão');
        }
        const [hydrated] = await hydrate([row]);
        return hydrated;
    }
    static async list(opts) {
        const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
        const where = {};
        if (opts.status && isStatus(opts.status))
            where.status = opts.status;
        if (opts.usuarioId)
            where.usuario_id = opts.usuarioId;
        const rows = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findMany({
            where,
            orderBy: { submitted_at: 'desc' },
            take: limit,
            select: fullSelect,
        });
        return hydrate(rows);
    }
    /**
     * Arquivo de um documento anexado (bucket privado). A AUTORIZAÇÃO é da
     * rota (requireGrant moderacao/gerenciar) — aqui só se resolve o vínculo
     * doc → imagem, para o proxy nunca servir imagem fora da solicitação.
     */
    static async documentoArquivo(autorizacaoId, docId) {
        const doc = await prismaClient_1.prisma.vendedorDocumentoImagem.findFirst({
            where: { id: docId, autorizacao_id: autorizacaoId },
            select: { imagem_id: true },
        });
        if (!doc)
            throw new errorHandler_1.NotFoundError('Documento');
        return imageService_1.ImageService.resolveArquivoPrivado(doc.imagem_id);
    }
    /** Moderador aprova; o solicitante recebe uma notificação. */
    static async approve(id, moderatorId) {
        const existing = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Solicitação');
        if (existing.status !== 'pendente') {
            throw new errorHandler_1.ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prismaClient_1.prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderatorId, reviewed_at: new Date() },
        });
        await registrarEvento(id, 'aprovada', moderatorId, null);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Cadastro de vendedor aprovado',
            corpo: 'Você já pode publicar anúncios na feirinha. Configure sua chave Pix no perfil para receber pagamentos.',
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }
    static async reject(id, moderatorId, reason) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Motivo da rejeição é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new errorHandler_1.ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Solicitação');
        if (existing.status !== 'pendente') {
            throw new errorHandler_1.ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prismaClient_1.prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'rejeitada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: trimmed,
            },
        });
        await registrarEvento(id, 'rejeitada', moderatorId, trimmed);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Sua solicitação de cadastro de vendedor foi rejeitada',
            corpo: trimmed,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }
    /** Revoga uma aprovação anterior (violação encontrada depois). */
    static async revoke(id, moderatorId, reason) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Motivo da revogação é obrigatório');
        const existing = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Solicitação');
        if (existing.status !== 'aprovada') {
            throw new errorHandler_1.ValidationError('Apenas autorizações aprovadas podem ser revogadas');
        }
        await prismaClient_1.prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'revogada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: trimmed,
            },
        });
        await registrarEvento(id, 'revogada', moderatorId, trimmed);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Sua autorização de vendedor foi revogada',
            corpo: trimmed,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }
    /**
     * Reverte uma revogação: revogada → aprovada de novo, na MESMA linha
     * (a pessoa não precisa reenviar documentos — a moderação mudou de ideia
     * ou a violação foi sanada). O motivo da revogação sai da linha, mas
     * continua no histórico; a reativação entra lá com o motivo dela.
     */
    static async reactivate(id, moderatorId, reason) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new errorHandler_1.ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Solicitação');
        if (existing.status !== 'revogada') {
            throw new errorHandler_1.ValidationError('Só uma autorização revogada pode ser reativada');
        }
        // Se, depois da revogação, a pessoa abriu uma solicitação nova que já
        // foi aprovada, reativar esta seria redundante e confundiria "última
        // linha aprovada" — a fila resolve isso sozinha; o moderador age lá.
        const maisNova = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: existing.usuario_id, status: 'aprovada' },
            select: { id: true },
        });
        if (maisNova)
            throw new errorHandler_1.ValidationError('Esta pessoa já tem outra autorização aprovada — nada a reverter');
        await prismaClient_1.prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'aprovada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: null,
            },
        });
        await registrarEvento(id, 'reativada', moderatorId, trimmed);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Sua autorização de vendedor foi restabelecida',
            corpo: `A revogação foi revertida pela moderação: ${trimmed}. Você já pode publicar anúncios de novo.`,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }
    /** Tier 0: o usuário está atualmente aprovado como vendedor? */
    static async isApproved(userId) {
        const row = await prismaClient_1.prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: userId },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        return row?.status === 'aprovada';
    }
    /**
     * Checklist completo de onboarding do vendedor — alimenta a tela "Quero
     * vender" do frontend. Cada tier diz o que falta em vez de só bloquear.
     */
    static async tierStatus(userId) {
        const [usuario, consent, aprovado, ultimaSolicitacao, sementes, origem] = await Promise.all([
            prismaClient_1.prisma.usuario.findUnique({
                where: { id: userId },
                select: {
                    cpf: true,
                    pix_key: true,
                    efi_conta: true,
                    // Formas de entrega (perfil → "Forma de entrega"): pelo
                    // menos uma precisa estar ativa para o checklist do
                    // onboarding marcar o item.
                    entrega_local_valor: true,
                    envio_correios: true,
                    retirada_local: true,
                    usuario_whatsapps: { where: { deleted_at: null }, take: 1, select: { id: true } },
                    perfil_fiscal: true,
                    perfil_fiscal_em: true,
                },
            }),
            termsService_1.TermsService.getUserConsentStatus(userId),
            this.isApproved(userId),
            prismaClient_1.prisma.usuarioVendedorAutorizacao.findFirst({
                where: { usuario_id: userId },
                orderBy: { submitted_at: 'desc' },
                select: { id: true, status: true, submitted_at: true, rejection_reason: true },
            }),
            sementesAutorizacaoService_1.SementesAutorizacaoService.isAuthorized(userId),
            (0, marketplaceUtils_1.origemDoDono)(userId, null),
        ]);
        if (!usuario)
            throw new errorHandler_1.NotFoundError('Usuário');
        const cpfValido = (0, marketplaceUtils_1.isValidCpf)(usuario.cpf);
        const termosAssinados = !consent.consentRequired;
        const pixConfigurado = Boolean(usuario.pix_key);
        const exigido = this.aprovacaoExigida();
        // Endereço com município: é ele que define a região atendida (entrega
        // local e retirada). Sem isso o anúncio nasceria invisível para todo
        // comprador localizado, então bloqueia Tier 0 junto com a aprovação.
        const enderecoDefinido = (0, marketplaceUtils_1.municipioResolvivel)(origem);
        // Ao menos uma forma de entrega escolhida: entrega na cidade (valor
        // definido, mesmo que 0 = grátis), Correios ou retirada no local.
        // Informativo no checklist — não bloqueia o tier hoje.
        const entregaConfigurada = usuario.entrega_local_valor != null || usuario.envio_correios || usuario.retirada_local;
        return {
            // Tier 0 — pode anunciar?
            anunciar: {
                liberado: (exigido ? aprovado : true) && enderecoDefinido,
                aprovacao_exigida: exigido,
                requisitos: {
                    cpf_valido: cpfValido,
                    termos_assinados: termosAssinados,
                    // Recomendado (contato com o comprador), não bloqueante.
                    whatsapp_cadastrado: usuario.usuario_whatsapps.length > 0,
                    aprovado_como_vendedor: aprovado,
                    // Cadastro fiscal respondido (exigido na solicitação quando o gate está ligado).
                    cadastro_fiscal_respondido: usuario.perfil_fiscal_em != null,
                    endereco_definido: enderecoDefinido,
                    entrega_configurada: entregaConfigurada,
                },
                solicitacao: ultimaSolicitacao
                    ? {
                        id: ultimaSolicitacao.id,
                        status: ultimaSolicitacao.status,
                        submitted_at: ultimaSolicitacao.submitted_at,
                        rejection_reason: ultimaSolicitacao.rejection_reason,
                    }
                    : null,
            },
            // Tier 1 — pode receber?
            receber: {
                liberado: pixConfigurado,
                pix_configurado: pixConfigurado,
                // Split nativo no PSP (opcional): precisa de conta Efí.
                efi_conta_configurada: Boolean(usuario.efi_conta),
            },
            // Cadastro fiscal: perfil derivado + grace (banner do perfil).
            fiscal: {
                perfil_fiscal: usuario.perfil_fiscal,
                respondido: usuario.perfil_fiscal_em != null,
                exigido: fiscalService_1.FiscalService.cadastroExigido(),
                grace_ate: fiscalService_1.FiscalService.graceAte(),
            },
            // Tier 2 — categorias restritas.
            categorias: {
                sementes_crioulas: sementes,
            },
            // Mensalidade (D35): a situação DESTA pessoa + como pagar.
            assinatura: await assinaturaService_1.AssinaturaService.resumoPessoa(userId),
        };
    }
}
exports.VendedorAutorizacaoService = VendedorAutorizacaoService;
//# sourceMappingURL=vendedorAutorizacaoService.js.map