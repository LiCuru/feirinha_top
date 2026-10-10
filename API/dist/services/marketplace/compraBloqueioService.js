"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompraBloqueioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const marketplaceUtils_1 = require("./marketplaceUtils");
class CompraBloqueioService {
    /** Bloqueio vigente do comprador com este lado vendedor? */
    static async estaBloqueado(compradorId, lado) {
        if (!lado.usuario_vendedor_id && !lado.grupo_vendedor_id)
            return false;
        const n = await prismaClient_1.prisma.compraBloqueioComprador.count({
            where: {
                comprador_id: compradorId,
                revogado_em: null,
                ...(lado.grupo_vendedor_id
                    ? { grupo_vendedor_id: lado.grupo_vendedor_id }
                    : { usuario_vendedor_id: lado.usuario_vendedor_id, grupo_vendedor_id: null }),
            },
        });
        return n > 0;
    }
    /**
     * Quem bloqueou este comprador — para a vitrine esconder os anúncios de
     * uma vez só (um ids-set por lado, sem consulta por produto).
     */
    static async bloqueadoresDe(compradorId) {
        const rows = await prismaClient_1.prisma.compraBloqueioComprador.findMany({
            where: { comprador_id: compradorId, revogado_em: null },
            select: { usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        return {
            vendedores: rows.map((r) => r.usuario_vendedor_id).filter((x) => !!x),
            grupos: rows.map((r) => r.grupo_vendedor_id).filter((x) => !!x),
        };
    }
    /**
     * Cria (ou reaproveita) o bloqueio vigente. Idempotente: bloquear quem já
     * está bloqueado devolve a linha existente. `criadoPor` é quem clicou —
     * numa venda de grupo, o integrante com produtos/gerenciar.
     */
    static async bloquear(args) {
        const { compradorId, lado } = args;
        if (!lado.usuario_vendedor_id && !lado.grupo_vendedor_id)
            throw new errorHandler_1.ValidationError('Bloqueio sem vendedor');
        if (lado.usuario_vendedor_id && lado.usuario_vendedor_id === compradorId)
            throw new errorHandler_1.ValidationError('Você não pode bloquear a si mesmo');
        const where = lado.grupo_vendedor_id
            ? { comprador_id: compradorId, grupo_vendedor_id: lado.grupo_vendedor_id, revogado_em: null }
            : { comprador_id: compradorId, usuario_vendedor_id: lado.usuario_vendedor_id, grupo_vendedor_id: null, revogado_em: null };
        const existente = await prismaClient_1.prisma.compraBloqueioComprador.findFirst({ where, select: { id: true } });
        if (existente)
            return existente;
        return prismaClient_1.prisma.compraBloqueioComprador.create({
            data: {
                comprador_id: compradorId,
                usuario_vendedor_id: lado.grupo_vendedor_id ? null : lado.usuario_vendedor_id,
                grupo_vendedor_id: lado.grupo_vendedor_id ?? null,
                criado_por: args.criadoPor,
                compra_id: args.compraId ?? null,
                motivo: args.motivo?.trim() || null,
            },
            select: { id: true },
        });
    }
    /** Pode gerenciar os bloqueios deste lado vendedor? (dono, ou produtos/gerenciar no grupo) */
    static async podeGerenciar(userId, lado) {
        if (lado.grupo_vendedor_id)
            return grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, lado.grupo_vendedor_id, 'produtos', 'gerenciar');
        return lado.usuario_vendedor_id === userId;
    }
    /** Bloqueios vigentes de um lado vendedor, com o perfil do comprador. */
    static async listar(userId, grupoId = null) {
        const lado = grupoId ? { usuario_vendedor_id: null, grupo_vendedor_id: grupoId } : { usuario_vendedor_id: userId, grupo_vendedor_id: null };
        if (!(await this.podeGerenciar(userId, lado)))
            throw new errorHandler_1.ForbiddenError('Você não gerencia os bloqueios deste grupo');
        const rows = await prismaClient_1.prisma.compraBloqueioComprador.findMany({
            where: { revogado_em: null, ...(grupoId ? { grupo_vendedor_id: grupoId } : { usuario_vendedor_id: userId, grupo_vendedor_id: null }) },
            orderBy: { created_at: 'desc' },
            select: { id: true, comprador_id: true, criado_por: true, compra_id: true, motivo: true, created_at: true },
        });
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)([...new Set(rows.flatMap((r) => [r.comprador_id, r.criado_por]))]);
        return rows.map((r) => ({
            id: r.id,
            comprador: perfis.get(r.comprador_id) ?? { id: r.comprador_id },
            criado_por: perfis.get(r.criado_por) ?? null,
            compra_id: r.compra_id,
            motivo: r.motivo,
            created_at: r.created_at,
        }));
    }
    /** Desfaz um bloqueio vigente (do próprio lado). */
    static async desbloquear(bloqueioId, userId) {
        const b = await prismaClient_1.prisma.compraBloqueioComprador.findUnique({
            where: { id: bloqueioId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, revogado_em: true },
        });
        if (!b)
            throw new errorHandler_1.NotFoundError('Bloqueio');
        if (!(await this.podeGerenciar(userId, b)))
            throw new errorHandler_1.ForbiddenError('Você não gerencia este bloqueio');
        if (b.revogado_em)
            return { ok: true };
        await prismaClient_1.prisma.compraBloqueioComprador.update({ where: { id: b.id }, data: { revogado_em: new Date(), revogado_por: userId } });
        return { ok: true };
    }
    /** Rótulo do lado vendedor para mensagens ao comprador. */
    static async nomeDoLado(lado) {
        if (lado.grupo_vendedor_id)
            return (await (0, marketplaceUtils_1.fetchGrupoRefs)([lado.grupo_vendedor_id])).get(lado.grupo_vendedor_id)?.nome ?? 'o grupo vendedor';
        if (lado.usuario_vendedor_id) {
            const p = (await (0, marketplaceUtils_1.fetchUserProfiles)([lado.usuario_vendedor_id])).get(lado.usuario_vendedor_id);
            return p?.nome ?? p?.username_slug ?? 'o vendedor';
        }
        return 'o vendedor';
    }
}
exports.CompraBloqueioService = CompraBloqueioService;
//# sourceMappingURL=compraBloqueioService.js.map