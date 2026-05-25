import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from './marketplaceUtils';
import { NotificacaoService } from './notificacaoService';

export class AvaliacaoService {
    /** Create or update the current user's 1–5 rating for a product (one per user). */
    static async rate(userId: string, input: { produto_id: string; nota: number }) {
        const nota = Number(input.nota);
        if (!Number.isInteger(nota) || nota < 1 || nota > 5) throw new ValidationError('Nota deve ser de 1 a 5');

        const produto = await prisma.produtoVenda.findUnique({
            where: { id: input.produto_id },
            select: { id: true, usuario_vendedor_id: true },
        });
        if (!produto) throw new NotFoundError('Produto');

        await prisma.avaliacaoProduto.upsert({
            where: { produto_id_usuario_id: { produto_id: input.produto_id, usuario_id: userId } },
            create: { produto_id: input.produto_id, usuario_id: userId, nota },
            update: { nota, updated_at: new Date() },
        });
        if (produto.usuario_vendedor_id && produto.usuario_vendedor_id !== userId) {
            await NotificacaoService.emit({
                usuarioId: produto.usuario_vendedor_id, tipo: 'nova_avaliacao',
                titulo: 'Nova avaliação', corpo: `Seu produto recebeu uma avaliação de ${nota}★.`,
                refTipo: 'produto_venda', refId: input.produto_id, createdBy: userId,
            });
        }
        return this.listForProduto(input.produto_id);
    }

    /** Add a comment to an existing review. */
    static async comment(userId: string, avaliacaoId: string, comentario: string) {
        const texto = (comentario ?? '').trim();
        if (texto.length < 1) throw new ValidationError('Comentário vazio');
        const avaliacao = await prisma.avaliacaoProduto.findUnique({ where: { id: avaliacaoId }, select: { id: true } });
        if (!avaliacao) throw new NotFoundError('Avaliação');
        await prisma.avaliacaoProdutoComentario.create({
            data: { avaliacao_produto_id: avaliacaoId, comentario: texto, created_by: userId },
        });
        return { ok: true };
    }

    /** All reviews for a product, with reviewer profiles, comments, and the average. */
    static async listForProduto(produtoId: string) {
        const rows = await prisma.avaliacaoProduto.findMany({
            where: { produto_id: produtoId },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                usuario_id: true,
                nota: true,
                created_at: true,
                comentarios: {
                    orderBy: { created_at: 'asc' },
                    select: { id: true, comentario: true, created_by: true, created_at: true },
                },
            },
        });
        const userIds = rows.flatMap((r) => [r.usuario_id, ...r.comentarios.map((c) => c.created_by)]);
        const map = await fetchUserProfiles(userIds);
        const media = rows.length ? rows.reduce((a, r) => a + r.nota, 0) / rows.length : null;
        return {
            media,
            total: rows.length,
            avaliacoes: rows.map((r) => ({
                id: r.id,
                nota: r.nota,
                created_at: r.created_at,
                autor: map.get(r.usuario_id) ?? null,
                comentarios: r.comentarios.map((c) => ({
                    id: c.id,
                    comentario: c.comentario,
                    created_at: c.created_at,
                    autor: map.get(c.created_by) ?? null,
                })),
            })),
        };
    }
}
