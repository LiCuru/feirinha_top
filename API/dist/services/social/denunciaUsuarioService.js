"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DenunciaUsuarioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
/**
 * Reports against abusive users (offensive chat, harassment, scams). Mirrors the
 * denúncia_produto flow: any user can file one report per target; moderators
 * (grant: moderacao/gerenciar) list and review them. `mensagem_id` optionally
 * cites the specific offending chat message.
 */
const MOTIVOS = ['ofensivo', 'assedio', 'spam', 'golpe', 'outro'];
const STATUSES = ['pendente', 'procedente', 'improcedente'];
const DETALHE_MAX = 2000;
class DenunciaUsuarioService {
    static async report(denuncianteId, denunciadoId, input) {
        if (!denunciadoId)
            throw new errorHandler_1.ValidationError('Usuário inválido');
        if (denuncianteId === denunciadoId)
            throw new errorHandler_1.ValidationError('Você não pode denunciar a si mesmo');
        if (!MOTIVOS.includes(input.motivo)) {
            throw new errorHandler_1.ValidationError(`Motivo inválido (use: ${MOTIVOS.join(', ')})`);
        }
        const detalhe = (input.detalhe ?? '').trim();
        if (detalhe.length > DETALHE_MAX)
            throw new errorHandler_1.ValidationError(`Detalhe muito longo (máximo ${DETALHE_MAX} caracteres)`);
        const alvo = await prismaClient_1.prisma.usuario.findUnique({ where: { id: denunciadoId }, select: { id: true, deleted: true } });
        if (!alvo || alvo.deleted)
            throw new errorHandler_1.NotFoundError('Usuário');
        // If a message is cited, keep it only when it's genuinely the target's
        // message in a thread the reporter takes part in — otherwise drop the
        // reference rather than failing the whole report.
        let mensagemId = null;
        let conversaId = input.conversaId ?? null;
        if (input.mensagemId) {
            const m = await prismaClient_1.prisma.mensagem.findUnique({
                where: { id: input.mensagemId },
                select: {
                    id: true, remetente_id: true, conversa_id: true,
                    conversa: { select: { usuario_comprador_id: true, usuario_vendedor_id: true } },
                },
            });
            const participates = m?.conversa
                && (m.conversa.usuario_comprador_id === denuncianteId || m.conversa.usuario_vendedor_id === denuncianteId);
            if (m && participates && m.remetente_id === denunciadoId) {
                mensagemId = m.id;
                conversaId = m.conversa_id;
            }
        }
        try {
            const row = await prismaClient_1.prisma.denunciaUsuario.create({
                data: {
                    denunciado_id: denunciadoId,
                    denunciante_id: denuncianteId,
                    mensagem_id: mensagemId,
                    conversa_id: conversaId,
                    motivo: input.motivo,
                    detalhe: detalhe || null,
                },
                select: { id: true, status: true },
            });
            return row;
        }
        catch {
            // uq_denuncia_usuario_pair — already reported by this user.
            throw new errorHandler_1.ValidationError('Você já denunciou este usuário');
        }
    }
    /** Moderation queue. */
    static async list(opts = {}) {
        const where = opts.status && STATUSES.includes(opts.status)
            ? { status: opts.status }
            : {};
        const rows = await prismaClient_1.prisma.denunciaUsuario.findMany({
            where,
            orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
            take: Math.min(Math.max(opts.limit ?? 100, 1), 200),
        });
        const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)([
            ...rows.map((r) => r.denunciado_id),
            ...rows.map((r) => r.denunciante_id),
        ]);
        return rows.map((r) => ({
            ...r,
            denunciado: profiles.get(r.denunciado_id) ?? null,
            denunciante: profiles.get(r.denunciante_id) ?? null,
        }));
    }
    static async review(id, moderatorId, status, actionTaken) {
        if (!STATUSES.includes(status) || status === 'pendente') {
            throw new errorHandler_1.ValidationError('Status inválido (procedente | improcedente)');
        }
        const existing = await prismaClient_1.prisma.denunciaUsuario.findUnique({ where: { id }, select: { id: true } });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Denúncia');
        await prismaClient_1.prisma.denunciaUsuario.update({
            where: { id },
            data: { status, reviewed_by: moderatorId, reviewed_at: new Date(), action_taken: actionTaken ?? null },
        });
        return { ok: true };
    }
}
exports.DenunciaUsuarioService = DenunciaUsuarioService;
//# sourceMappingURL=denunciaUsuarioService.js.map