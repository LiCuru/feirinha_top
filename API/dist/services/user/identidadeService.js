"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IdentidadeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const moderacaoEventoService_1 = require("../security/moderacaoEventoService");
const errorHandler_1 = require("../../middleware/errorHandler");
const imageService_1 = require("../content/imageService");
const notificacaoService_1 = require("../marketplace/notificacaoService");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
const contaAnteriorService_1 = require("./contaAnteriorService");
const GATE_DESLIGADO = () => process.env.IDENTIDADE_EXIGIR === 'false';
class IdentidadeService {
    /** O gate está ligado? (IDENTIDADE_EXIGIR=false desliga — dev/teste.) */
    static exigida() {
        return !GATE_DESLIGADO();
    }
    /** Envia (ou reenvia) o documento — upload já feito no bucket privado. */
    static async enviar(usuarioId, imagemId) {
        const img = await prismaClient_1.prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
        if (!img || img.deleted)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (img.uploaded_by !== usuarioId)
            throw new errorHandler_1.ForbiddenError('A imagem não é um upload seu');
        const atual = await prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        if (atual?.status === 'aprovada') {
            throw new errorHandler_1.ValidationError('Sua identidade já foi aprovada — não há o que reenviar');
        }
        const linha = await prismaClient_1.prisma.usuarioIdentidade.upsert({
            where: { usuario_id: usuarioId },
            create: { usuario_id: usuarioId, imagem_id: imagemId },
            update: { imagem_id: imagemId, status: 'pendente', enviado_em: new Date(), reviewed_by: null, reviewed_at: null, rejection_reason: null },
            select: { id: true },
        });
        // D81: o reenvio sobrescreve a linha; a trilha guarda cada envio (e cada rejeição anterior).
        await moderacaoEventoService_1.ModeracaoEventoService.registrar({ alvoTipo: 'identidade', alvoId: linha.id, acao: 'identidade_enviada', usuarioId, por: usuarioId });
        return this.status(usuarioId);
    }
    /** Estado do próprio usuário — o que o modal da lente lê. */
    static async status(usuarioId) {
        const r = await prismaClient_1.prisma.usuarioIdentidade.findUnique({
            where: { usuario_id: usuarioId },
            select: { status: true, enviado_em: true, rejection_reason: true },
        });
        if (!r)
            return { status: 'nenhum', enviado_em: null, motivo: null };
        return { status: r.status, enviado_em: r.enviado_em, motivo: r.rejection_reason };
    }
    /** Gate da lente: sem identidade aprovada, nenhuma ação em nome do grupo. */
    static async exigirAprovada(usuarioId) {
        if (GATE_DESLIGADO())
            return;
        const r = await prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        if (r?.status === 'aprovada')
            return;
        // Mensagem estável — o frontend NÃO parseia isto (ele lê GET
        // /auth/identidade), mas quem bater na API crua entende o porquê.
        throw new errorHandler_1.ForbiddenError(r?.status === 'pendente'
            ? 'Sua identidade está em análise — aguarde a aprovação para agir pelo grupo'
            : 'Envie seu documento de identidade para agir em nome de um grupo');
    }
    /** Fila da moderação: pendentes primeiro, depois decididas recentes. */
    static async listar(status = 'pendente', limit = 50) {
        const rows = await prismaClient_1.prisma.usuarioIdentidade.findMany({
            where: { status },
            orderBy: { enviado_em: status === 'pendente' ? 'asc' : 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: { id: true, usuario_id: true, status: true, enviado_em: true, reviewed_at: true, rejection_reason: true },
        });
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)(rows.map((r) => r.usuario_id));
        // Conta apagada com o mesmo CPF/CNPJ (D57): a moderação decide, depois
        // de aprovar o documento, se liga o histórico à conta nova.
        const vinculos = await prismaClient_1.prisma.usuario.findMany({
            where: { id: { in: rows.map((r) => r.usuario_id) } },
            select: { id: true, conta_anterior_id: true, conta_anterior_vinculada_em: true },
        });
        const vinculoPor = new Map(vinculos.map((v) => [v.id, v]));
        const candidatas = new Map();
        for (const r of rows) {
            if (r.status === 'rejeitada')
                continue;
            candidatas.set(r.usuario_id, await contaAnteriorService_1.ContaAnteriorService.candidata(r.usuario_id));
        }
        return rows.map((r) => ({
            id: r.id,
            usuario: perfis.get(r.usuario_id) ?? { id: r.usuario_id, nome: null },
            status: r.status,
            enviado_em: r.enviado_em,
            reviewed_at: r.reviewed_at,
            rejection_reason: r.rejection_reason,
            arquivo_url: `/auth/moderacao/identidades/${r.id}/arquivo`,
            conta_anterior_candidata: candidatas.get(r.usuario_id) ?? null,
            conta_anterior_vinculada_em: vinculoPor.get(r.usuario_id)?.conta_anterior_vinculada_em ?? null,
        }));
    }
    /** Liga a conta nova à apagada (D57). O service de conta anterior exige identidade aprovada. */
    static async vincularContaAnterior(id, moderadorId, ip) {
        const r = await prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true } });
        if (!r)
            throw new errorHandler_1.NotFoundError('Identidade');
        return contaAnteriorService_1.ContaAnteriorService.vincular(r.usuario_id, moderadorId, ip);
    }
    static async aprovar(id, moderadorId) {
        const r = await prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true, status: true } });
        if (!r)
            throw new errorHandler_1.NotFoundError('Identidade');
        if (r.status === 'aprovada')
            return { ok: true };
        await prismaClient_1.prisma.usuarioIdentidade.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderadorId, reviewed_at: new Date(), rejection_reason: null },
        });
        await moderacaoEventoService_1.ModeracaoEventoService.registrar({ alvoTipo: 'identidade', alvoId: id, acao: 'identidade_aprovada', usuarioId: r.usuario_id, por: moderadorId });
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: r.usuario_id,
            tipo: 'identidade_aprovada',
            titulo: 'Identidade aprovada',
            corpo: 'Seu documento foi aprovado — você já pode agir em nome dos seus grupos.',
            refTipo: 'usuario_identidade', refId: id, createdBy: moderadorId,
        });
        return { ok: true };
    }
    static async rejeitar(id, moderadorId, motivo) {
        const limpo = (motivo ?? '').trim();
        if (!limpo)
            throw new errorHandler_1.ValidationError('Informe o motivo da rejeição — a pessoa precisa saber o que corrigir');
        const r = await prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true } });
        if (!r)
            throw new errorHandler_1.NotFoundError('Identidade');
        await prismaClient_1.prisma.usuarioIdentidade.update({
            where: { id },
            data: { status: 'rejeitada', reviewed_by: moderadorId, reviewed_at: new Date(), rejection_reason: limpo.slice(0, 500) },
        });
        await moderacaoEventoService_1.ModeracaoEventoService.registrar({ alvoTipo: 'identidade', alvoId: id, acao: 'identidade_rejeitada', usuarioId: r.usuario_id, por: moderadorId, motivo: limpo });
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: r.usuario_id,
            tipo: 'identidade_rejeitada',
            titulo: 'Documento não aceito',
            corpo: `Seu documento de identidade não foi aceito: ${limpo.slice(0, 200)}. Envie de novo pelo aviso na lente do grupo.`,
            refTipo: 'usuario_identidade', refId: id, createdBy: moderadorId,
        });
        return { ok: true };
    }
    /**
     * Arquivo do documento (bucket privado) — dono ou moderador. `id` é a
     * linha de usuario_identidade, nunca a imagem direto: a autorização é
     * daqui.
     */
    static async arquivo(id, viewerId) {
        const r = await prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true, imagem_id: true } });
        if (!r)
            throw new errorHandler_1.NotFoundError('Identidade');
        if (r.usuario_id !== viewerId && !(await this.ehModerador(viewerId))) {
            throw new errorHandler_1.ForbiddenError('Só a própria pessoa ou a moderação vê este documento');
        }
        return imageService_1.ImageService.resolveArquivoPrivado(r.imagem_id);
    }
    /** Grant de plataforma moderacao/gerenciar (mesma régua do requireGrant). */
    static async ehModerador(userId) {
        const [f, a] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prismaClient_1.prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a)
            return false;
        const grant = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: userId, funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
            select: { id: true },
        });
        return !!grant;
    }
}
exports.IdentidadeService = IdentidadeService;
//# sourceMappingURL=identidadeService.js.map