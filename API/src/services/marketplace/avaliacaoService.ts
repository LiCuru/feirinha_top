import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from './marketplaceUtils';
import { NotificacaoService } from './notificacaoService';
import { GrupoAuthService } from '../grupo/grupoAuthService';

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

        // "Must have bought" gate. Mirrors the Mercado UI's `comprouProduto`
        // guard so the rule is authoritative server-side too. The proof of
        // purchase is a PAID, non-cancelled `compra` carrying this produto.
        // A `pending` order no longer qualifies: placing an order costs
        // nothing, so "pedir e não pagar" bought the right to rate anything.
        // `cancelado` orders are excluded so
        // a buy-then-cancel cycle never grants rating rights. As a side
        // effect this also blocks the seller from rating their own product:
        // CompraService.create refuses self-buys, so no qualifying compra
        // can ever exist for the owner.
        // The buyer must have purchased *some* variant of this listing.
        // Variant ↔ listing is established via produto_unidade_tipo.produto_id.
        const bought = await prisma.compraProduto.findFirst({
            where: {
                tipo: { produto_id: input.produto_id },
                compra: {
                    usuario_comprador_id: userId,
                    paid_at: { not: null },
                    status: { not: 'cancelado' },
                },
            },
            select: { id: true },
        });
        if (!bought) throw new ForbiddenError('Você só pode avaliar produtos que comprou');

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
        const avaliacao = await prisma.avaliacaoProduto.findUnique({
            where: { id: avaliacaoId },
            select: { id: true, usuario_id: true, produto_id: true, produto: { select: { usuario_vendedor_id: true, grupo_vendedor_id: true } } },
        });
        if (!avaliacao) throw new NotFoundError('Avaliação');
        // Comenta quem tem relação com a avaliação: quem a escreveu, quem
        // vende o produto (resposta do vendedor) ou quem também o comprou.
        const ehAutor = avaliacao.usuario_id === userId;
        const ehVendedor = avaliacao.produto?.usuario_vendedor_id === userId
            || (!!avaliacao.produto?.grupo_vendedor_id
                && await GrupoAuthService.hasGrupoGrant(userId, avaliacao.produto.grupo_vendedor_id, 'produtos', 'gerenciar'));
        if (!ehAutor && !ehVendedor) {
            const comprou = await prisma.compraProduto.findFirst({
                where: {
                    tipo: { produto_id: avaliacao.produto_id },
                    compra: { usuario_comprador_id: userId, paid_at: { not: null }, status: { not: 'cancelado' } },
                },
                select: { id: true },
            });
            if (!comprou) throw new ForbiddenError('Só comenta quem avaliou, vende ou comprou este produto');
        }
        await prisma.avaliacaoProdutoComentario.create({
            data: { avaliacao_produto_id: avaliacaoId, comentario: texto, created_by: userId },
        });
        return { ok: true };
    }

    /** All reviews for a product, with reviewer profiles, comments, and the average. */
    static async listForProduto(produtoId: string) {
        // Média e total saem do banco (todas as avaliações); a lista traz as
        // 200 mais recentes — teto de segurança de uma rota pública.
        const resumo = await prisma.avaliacaoProduto.aggregate({ where: { produto_id: produtoId }, _avg: { nota: true }, _count: { _all: true } });
        const rows = await prisma.avaliacaoProduto.findMany({
            where: { produto_id: produtoId },
            orderBy: { created_at: 'desc' },
            take: 200,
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
        const media = resumo._count._all ? Number(resumo._avg.nota) : null;
        return {
            media,
            total: resumo._count._all,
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
