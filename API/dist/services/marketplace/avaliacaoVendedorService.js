"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AvaliacaoVendedorService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const notificacaoService_1 = require("./notificacaoService");
class AvaliacaoVendedorService {
    /** Create or update the buyer's 1–5 rating of a (usuario) seller. One per pair. */
    static async rate(compradorId, input) {
        const nota = Number(input.nota);
        if (!Number.isInteger(nota) || nota < 1 || nota > 5)
            throw new errorHandler_1.ValidationError('Nota deve ser de 1 a 5');
        if (input.vendedorId === compradorId)
            throw new errorHandler_1.ValidationError('Você não pode avaliar a si mesmo');
        // Só avalia o vendedor quem COMPROU dele e pagou. Sem isto qualquer
        // conta logada dava nota a qualquer vendedor — reputação fabricada
        // (ou derrubada) por quem nunca fez um pedido.
        const comprou = await prismaClient_1.prisma.compra.findFirst({
            where: {
                usuario_comprador_id: compradorId,
                paid_at: { not: null },
                status: { not: 'cancelado' },
                OR: [
                    { usuario_vendedor_id: input.vendedorId },
                    { itens: { some: { tipo: { produto: { usuario_vendedor_id: input.vendedorId } } } } },
                ],
            },
            select: { id: true },
        });
        if (!comprou)
            throw new errorHandler_1.ForbiddenError('Você só pode avaliar vendedores de quem já comprou');
        // Manual upsert: the unique key includes a nullable grupo_vendedor_id, so
        // NULLs would be treated as distinct by Postgres — match by (vendedor, comprador).
        const existing = await prismaClient_1.prisma.avaliacaoVendedor.findFirst({
            where: { usuario_vendedor_id: input.vendedorId, grupo_vendedor_id: null, comprador_id: compradorId },
            select: { id: true },
        });
        if (existing) {
            await prismaClient_1.prisma.avaliacaoVendedor.update({ where: { id: existing.id }, data: { nota, updated_at: new Date() } });
        }
        else {
            await prismaClient_1.prisma.avaliacaoVendedor.create({
                data: { usuario_vendedor_id: input.vendedorId, comprador_id: compradorId, nota },
            });
        }
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: input.vendedorId, tipo: 'nova_avaliacao',
            titulo: 'Nova avaliação de vendedor', corpo: `Você recebeu uma avaliação de ${nota}★.`,
            refTipo: 'avaliacao', refId: input.vendedorId, createdBy: compradorId,
        });
        return this.getAggregate(input.vendedorId);
    }
    static async getAggregate(vendedorId) {
        const rows = await prismaClient_1.prisma.avaliacaoVendedor.findMany({
            where: { usuario_vendedor_id: vendedorId },
            select: { nota: true },
        });
        return {
            media: rows.length ? rows.reduce((a, r) => a + r.nota, 0) / rows.length : null,
            total: rows.length,
        };
    }
    /** Batch aggregates for many sellers — used to decorate listing summaries. */
    static async getAggregatesMap(vendedorIds) {
        const ids = [...new Set(vendedorIds.filter((x) => !!x))];
        const map = new Map();
        if (ids.length === 0)
            return map;
        const rows = await prismaClient_1.prisma.avaliacaoVendedor.findMany({
            where: { usuario_vendedor_id: { in: ids } },
            select: { usuario_vendedor_id: true, nota: true },
        });
        const acc = new Map();
        for (const r of rows) {
            if (!r.usuario_vendedor_id)
                continue;
            const a = acc.get(r.usuario_vendedor_id) ?? { sum: 0, n: 0 };
            a.sum += r.nota;
            a.n += 1;
            acc.set(r.usuario_vendedor_id, a);
        }
        for (const id of ids) {
            const a = acc.get(id);
            map.set(id, a ? { media: a.sum / a.n, total: a.n } : { media: null, total: 0 });
        }
        return map;
    }
}
exports.AvaliacaoVendedorService = AvaliacaoVendedorService;
//# sourceMappingURL=avaliacaoVendedorService.js.map