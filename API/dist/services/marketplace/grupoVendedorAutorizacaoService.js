"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoVendedorAutorizacaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const notificacaoService_1 = require("./notificacaoService");
const vendedorAutorizacaoService_1 = require("./vendedorAutorizacaoService");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const fiscalService_1 = require("../fiscal/fiscalService");
const identidadeService_1 = require("../user/identidadeService");
const documentos_1 = require("../fiscal/documentos");
/**
 * Autorização de venda do GRUPO — o análogo grupo-level da fila de vendedores
 * (usuario_vendedor_autorizacao), com o mesmo ciclo request → listPending →
 * approve/reject → (revoke):
 *
 *   • Só o DONO do grupo (created_by) solicita — é com essa pessoa que a
 *     plataforma fala, e é ela quem responde pelo grupo.
 *   • Um admin da plataforma (grant moderacao/gerenciar) aprova/rejeita/
 *     revoga na aba Grupos do /moderacao.
 *   • Só com o grupo APROVADO anúncios grupo-branded podem ser criados — e
 *     quem anuncia continua precisando da própria aprovação pessoal: as duas
 *     filas se compõem, não se substituem.
 *   • Quem solicita precisa ser uma pessoa IDENTIFICADA (2026-10-26): CPF
 *     válido no perfil + documento de identidade aprovado pela moderação (a
 *     mesma fila da lente, usuario_identidade). Checado ao solicitar E ao
 *     aprovar — a moderação vê quem pediu, o CPF mascarado, o documento e os
 *     dados fiscais do grupo antes de decidir (`solicitante_dados`,
 *     `grupo_fiscal` no hydrate).
 *
 * "Está aprovado?" = última linha por submitted_at com status='aprovada' —
 * mesmo critério da fila pessoal. Kill-switch de dev compartilhado
 * (MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=false desliga os dois gates).
 */
const OBSERVACAO_MAX = 2000;
const REJECTION_MAX = 2000;
const ALL_STATUS = ['pendente', 'aprovada', 'rejeitada', 'revogada'];
function isStatus(s) {
    return ALL_STATUS.includes(s);
}
const fullSelect = {
    id: true,
    grupo_id: true,
    requested_by: true,
    status: true,
    observacao: true,
    submitted_at: true,
    reviewed_by: true,
    reviewed_at: true,
    rejection_reason: true,
    eventos: {
        orderBy: { created_at: 'asc' },
        select: { id: true, acao: true, motivo: true, por: true, created_at: true },
    },
};
/** Uma linha no histórico da autorização. Append-only: nunca se edita. */
async function registrarEvento(autorizacaoId, acao, por, motivo) {
    await prismaClient_1.prisma.grupoVendedorAutorizacaoEvento.create({
        data: { autorizacao_id: autorizacaoId, acao, por, motivo },
    });
}
async function dadosDoSolicitante(userId) {
    const [u, ident, vendedorAprovado] = await Promise.all([
        prismaClient_1.prisma.usuario.findUnique({ where: { id: userId }, select: { cpf: true } }),
        prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { usuario_id: userId }, select: { id: true, status: true, enviado_em: true, reviewed_at: true } }),
        vendedorAutorizacaoService_1.VendedorAutorizacaoService.isApproved(userId),
    ]);
    return {
        cpf_mascarado: (0, documentos_1.mascararCpf)(u?.cpf),
        cpf_valido: (0, marketplaceUtils_1.isValidCpf)(u?.cpf),
        identidade: {
            id: ident?.id ?? null,
            status: ident?.status ?? 'nenhum',
            enviado_em: ident?.enviado_em ?? null,
            reviewed_at: ident?.reviewed_at ?? null,
            arquivo_url: ident ? `/auth/moderacao/identidades/${ident.id}/arquivo` : null,
        },
        vendedor_aprovado: vendedorAprovado,
    };
}
async function hydrate(rows) {
    const userIds = new Set();
    const grupoIds = new Set();
    for (const r of rows) {
        userIds.add(r.requested_by);
        if (r.reviewed_by)
            userIds.add(r.reviewed_by);
        for (const e of r.eventos ?? [])
            if (e.por)
                userIds.add(e.por);
        grupoIds.add(r.grupo_id);
    }
    const [profiles, grupos] = await Promise.all([
        (0, marketplaceUtils_1.fetchUserProfiles)([...userIds]),
        (0, marketplaceUtils_1.fetchGrupoRefs)([...grupoIds]),
    ]);
    // Dados fiscais do grupo (IE mascarada) e de quem pediu — um por grupo /
    // solicitante, não por linha.
    const fiscais = new Map();
    for (const id of grupoIds) {
        try {
            fiscais.set(id, await fiscalService_1.FiscalService.getCadastro({ grupoId: id }));
        }
        catch {
            fiscais.set(id, null);
        }
    }
    const solicitantes = new Map();
    for (const id of new Set(rows.map((r) => r.requested_by)))
        solicitantes.set(id, await dadosDoSolicitante(id));
    return rows.map((r) => ({
        id: r.id,
        grupo: grupos.get(r.grupo_id) ?? { id: r.grupo_id, nome: null },
        grupo_fiscal: fiscais.get(r.grupo_id) ?? null,
        solicitante: profiles.get(r.requested_by) ?? null,
        solicitante_dados: solicitantes.get(r.requested_by) ?? null,
        status: r.status,
        observacao: r.observacao,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        reviewer: r.reviewed_by ? (profiles.get(r.reviewed_by) ?? null) : null,
        rejection_reason: r.rejection_reason,
        // Trilha completa de decisões (mais antiga primeiro).
        historico: (r.eventos ?? []).map((e) => ({
            id: e.id,
            acao: e.acao,
            motivo: e.motivo,
            por: e.por ? profiles.get(e.por) ?? null : null,
            em: e.created_at,
        })),
    }));
}
class GrupoVendedorAutorizacaoService {
    /** Mesmo kill-switch da fila pessoal — os dois gates ligam/desligam juntos. */
    static aprovacaoExigida() {
        return vendedorAutorizacaoService_1.VendedorAutorizacaoService.aprovacaoExigida();
    }
    /**
     * Quem pede pelo grupo precisa estar identificado: CPF válido no perfil e
     * documento de identidade aprovado pela moderação (gate desligável só
     * junto com o da lente, IDENTIDADE_EXIGIR=false). Vale ao solicitar e ao
     * aprovar — a identidade pode ter sido rejeitada no meio do caminho.
     */
    static async exigirSolicitanteIdentificado(userId, momento) {
        const d = await dadosDoSolicitante(userId);
        const quem = momento === 'aprovar' ? 'Quem solicitou' : 'Você';
        if (!d.cpf_valido) {
            throw new errorHandler_1.ValidationError(momento === 'aprovar'
                ? 'Quem solicitou ainda não tem CPF válido no perfil — não dá para aprovar a venda pelo grupo'
                : 'Informe seu CPF nas Configurações do perfil antes de solicitar a venda pelo grupo');
        }
        if (!identidadeService_1.IdentidadeService.exigida())
            return;
        if (d.identidade.status === 'aprovada')
            return;
        throw new errorHandler_1.ValidationError(d.identidade.status === 'pendente'
            ? `${quem} ainda tem o documento de identidade em análise pela moderação — aprove a identidade primeiro`
            : `${quem} precisa enviar o documento de identidade e ter a identidade aprovada pela moderação antes da venda pelo grupo`);
    }
    /** Última linha decide: grupo autorizado a vender? */
    static async isApproved(grupoId) {
        const ultima = await prismaClient_1.prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        return ultima?.status === 'aprovada';
    }
    /** Status corrente (última solicitação) — alimenta a tela do grupo. */
    static async statusDoGrupo(grupoId, viewerId) {
        // Members only — the review trail (who asked, rejection reasons) is the
        // grupo's business, not a public fact keyed by id.
        await grupoAuthService_1.GrupoAuthService.assertCanView(viewerId, grupoId);
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
            where: { id: grupoId },
            select: { id: true, created_by: true },
        });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        const ultima = await prismaClient_1.prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { submitted_at: 'desc' },
            select: fullSelect,
        });
        const podeSolicitar = await grupoAuthService_1.GrupoAuthService.canManage(viewerId, grupoId);
        // O que falta a QUEM ESTÁ VENDO para poder pedir (CPF + identidade):
        // a tela do grupo mostra os passos em vez de só o erro.
        const meus = podeSolicitar ? await dadosDoSolicitante(viewerId) : null;
        return {
            grupo_id: grupoId,
            // 2026-10-22: quem administra o grupo pede, não só quem o criou.
            pode_solicitar: podeSolicitar,
            requisitos_solicitante: meus ? {
                cpf_valido: meus.cpf_valido,
                identidade: meus.identidade.status,
                identidade_exigida: identidadeService_1.IdentidadeService.exigida(),
                identidade_motivo: meus.identidade.status === 'rejeitada' ? (await identidadeService_1.IdentidadeService.status(viewerId)).motivo : null,
            } : null,
            autorizado: ultima?.status === 'aprovada',
            ultima: ultima ? (await hydrate([ultima]))[0] : null,
        };
    }
    /**
     * O DONO do grupo solicita a autorização de venda. Sem documentos: o dono
     * já passa (ou passará) pela fila pessoal com documentos — aqui o que se
     * avalia é o grupo (nome, propósito, quem responde por ele).
     */
    static async request(grupoId, userId, observacao) {
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
            where: { id: grupoId },
            select: { id: true, created_by: true },
        });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        if (!(await grupoAuthService_1.GrupoAuthService.canManage(userId, grupoId))) {
            throw new errorHandler_1.ForbiddenError('Só quem administra o grupo pode solicitar a autorização de venda');
        }
        if (observacao && observacao.length > OBSERVACAO_MAX) {
            throw new errorHandler_1.ValidationError(`Observação muito longa (máximo ${OBSERVACAO_MAX} caracteres)`);
        }
        // Cadastro fiscal do grupo respondido — venda grupo-branded usa o perfil do grupo.
        await fiscalService_1.FiscalService.exigirCadastro({ grupoId });
        // Quem pede responde pelo grupo: CPF + identidade aprovada (2026-10-26).
        await this.exigirSolicitanteIdentificado(userId, 'solicitar');
        const atual = await prismaClient_1.prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId, status: { in: ['pendente', 'aprovada'] } },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        if (atual?.status === 'pendente') {
            throw new errorHandler_1.ValidationError('O grupo já tem uma solicitação aguardando revisão');
        }
        if (atual?.status === 'aprovada') {
            throw new errorHandler_1.ValidationError('O grupo já está autorizado a vender');
        }
        const row = await prismaClient_1.prisma.grupoVendedorAutorizacao.create({
            data: { grupo_id: grupoId, requested_by: userId, observacao: observacao ?? null },
            select: fullSelect,
        });
        return (await hydrate([row]))[0];
    }
    static async list(opts) {
        const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
        const where = {};
        if (opts.status && isStatus(opts.status))
            where.status = opts.status;
        const rows = await prismaClient_1.prisma.grupoVendedorAutorizacao.findMany({
            where,
            orderBy: { submitted_at: 'desc' },
            take: limit,
            select: fullSelect,
        });
        return hydrate(rows);
    }
    static async getRaw(id) {
        const row = await prismaClient_1.prisma.grupoVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, grupo_id: true, requested_by: true, status: true },
        });
        if (!row)
            throw new errorHandler_1.NotFoundError('Solicitação');
        return row;
    }
    /** Admin aprova; o dono do grupo é notificado. */
    static async approve(id, moderatorId) {
        const existing = await this.getRaw(id);
        if (existing.status !== 'pendente') {
            throw new errorHandler_1.ValidationError(`Solicitação já está ${existing.status}`);
        }
        // Só se aprova grupo pedido por pessoa identificada (2026-10-26).
        await this.exigirSolicitanteIdentificado(existing.requested_by, 'aprovar');
        await prismaClient_1.prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderatorId, reviewed_at: new Date() },
        });
        await registrarEvento(id, 'aprovada', moderatorId, null);
        // An authorized grupo IS a seller: keep the self-declared profile flag
        // in step, so "Não vendedor" can never sit next to "autorizado a vender".
        await prismaClient_1.prisma.grupo.update({ where: { id: existing.grupo_id }, data: { is_vendedor: true } });
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.requested_by,
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'Venda pelo grupo aprovada',
            corpo: 'O grupo já pode publicar anúncios na feirinha. Configure a chave Pix do grupo para receber pagamentos.',
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            grupoId: existing.grupo_id,
            createdBy: moderatorId,
        });
        return (await hydrate([await prismaClient_1.prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }
    static async reject(id, moderatorId, reason) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Motivo da rejeição é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new errorHandler_1.ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await this.getRaw(id);
        if (existing.status !== 'pendente') {
            throw new errorHandler_1.ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prismaClient_1.prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'rejeitada', reviewed_by: moderatorId, reviewed_at: new Date(), rejection_reason: trimmed },
        });
        await registrarEvento(id, 'rejeitada', moderatorId, trimmed);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.requested_by,
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'A solicitação de venda do grupo foi rejeitada',
            corpo: trimmed,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            grupoId: existing.grupo_id,
            createdBy: moderatorId,
        });
        return (await hydrate([await prismaClient_1.prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }
    /** Revoga uma aprovação anterior (violação encontrada depois). */
    static async revoke(id, moderatorId, reason) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Motivo da revogação é obrigatório');
        const existing = await this.getRaw(id);
        if (existing.status !== 'aprovada') {
            throw new errorHandler_1.ValidationError('Apenas autorizações aprovadas podem ser revogadas');
        }
        await prismaClient_1.prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'revogada', reviewed_by: moderatorId, reviewed_at: new Date(), rejection_reason: trimmed },
        });
        await registrarEvento(id, 'revogada', moderatorId, trimmed);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.requested_by,
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'A autorização de venda do grupo foi revogada',
            corpo: trimmed,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            grupoId: existing.grupo_id,
            createdBy: moderatorId,
        });
        return (await hydrate([await prismaClient_1.prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }
    /**
     * Reverte uma revogação: revogada → aprovada de novo, na MESMA linha (o
     * dono não precisa pedir de novo). O motivo da revogação sai da linha
     * mas fica no histórico; a reativação entra lá com o motivo dela. A flag
     * is_vendedor do grupo volta a true, como em approve.
     */
    static async reactivate(id, moderatorId, reason) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed)
            throw new errorHandler_1.ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new errorHandler_1.ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await this.getRaw(id);
        if (existing.status !== 'revogada') {
            throw new errorHandler_1.ValidationError('Só uma autorização revogada pode ser reativada');
        }
        const maisNova = await prismaClient_1.prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: existing.grupo_id, status: 'aprovada' },
            select: { id: true },
        });
        if (maisNova)
            throw new errorHandler_1.ValidationError('Este grupo já tem outra autorização aprovada — nada a reverter');
        await prismaClient_1.prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderatorId, reviewed_at: new Date(), rejection_reason: null },
        });
        await registrarEvento(id, 'reativada', moderatorId, trimmed);
        await prismaClient_1.prisma.grupo.update({ where: { id: existing.grupo_id }, data: { is_vendedor: true } });
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: existing.requested_by,
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'A autorização de venda do grupo foi restabelecida',
            corpo: `A revogação foi revertida pela moderação: ${trimmed}. O grupo já pode publicar anúncios de novo.`,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            grupoId: existing.grupo_id,
            createdBy: moderatorId,
        });
        return (await hydrate([await prismaClient_1.prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }
}
exports.GrupoVendedorAutorizacaoService = GrupoVendedorAutorizacaoService;
//# sourceMappingURL=grupoVendedorAutorizacaoService.js.map