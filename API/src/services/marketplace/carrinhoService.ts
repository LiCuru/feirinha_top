import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { fetchUserProfiles, decToNum } from './marketplaceUtils';

/**
 * Persistent shopping cart (one row per (usuario, produto) in `carrinho_item`).
 * The frontend's `CartStore` hydrates from `get()` on auth + writes through to
 * `setItem` / `removeItem` / `clear` on every mutation, so the cart survives
 * reloads and re-logins. The actual checkout still goes through
 * `CompraService.createFromCart` — this service does *not* handle payment.
 *
 * Shape returned by `get()` mirrors `CartItem` on the frontend (produto +
 * quantidade), so the store can drop the response straight into `items.value`.
 */
const cartItemSelect = {
    quantidade: true,
    produto: {
        select: {
            id: true,
            ativo: true,
            quantidade_disponivel: true,
            usuario_vendedor_id: true,
            unidade: { select: { unidade: true } },
            titulos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { titulo: true } },
            precos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { preco_unitario: true } },
        },
    },
};

async function toCartItem(row: any, vendedores: Map<string, any>) {
    return {
        quantidade: row.quantidade,
        produto: {
            id: row.produto.id,
            titulo: row.produto.titulos?.[0]?.titulo ?? null,
            preco: decToNum(row.produto.precos?.[0]?.preco_unitario),
            unidade: row.produto.unidade?.unidade ?? null,
            quantidade_disponivel: row.produto.quantidade_disponivel,
            vendedor: row.produto.usuario_vendedor_id
                ? vendedores.get(row.produto.usuario_vendedor_id) ?? null
                : null,
        },
    };
}

export class CarrinhoService {
    /** All items currently in the user's cart, with hydrated produto info. */
    static async get(userId: string) {
        const rows = await prisma.carrinhoItem.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'asc' },
            select: cartItemSelect,
        });
        const sellerIds = rows
            .map((r) => r.produto.usuario_vendedor_id)
            .filter((v): v is string => !!v);
        const vendedores = await fetchUserProfiles(sellerIds);
        return Promise.all(rows.map((r) => toCartItem(r, vendedores)));
    }

    /**
     * Upsert a cart line to an absolute quantity, clamped to `[1, stock]`.
     * Quantity `<= 0` is a delete (the store calls `removeItem` for that, but
     * we accept 0 here too as a safety net). Returns the refreshed cart so the
     * client can mirror the canonical state without a follow-up GET.
     */
    static async setItem(userId: string, produtoId: string, quantidade: number) {
        const desired = Math.floor(Number(quantidade));
        if (!Number.isFinite(desired)) throw new ValidationError('Quantidade inválida');

        if (desired <= 0) {
            await prisma.carrinhoItem.deleteMany({
                where: { usuario_id: userId, produto_id: produtoId },
            });
            return this.get(userId);
        }

        const produto = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: { id: true, ativo: true, quantidade_disponivel: true, usuario_vendedor_id: true },
        });
        if (!produto) throw new NotFoundError('Produto');
        if (!produto.ativo) throw new ValidationError('Produto indisponível');
        // Mirror CompraService.create — sellers can't put their own produto in
        // their own cart (checkout would refuse self-buy anyway, so blocking
        // here keeps the cart consistent with what's actually purchaseable).
        if (produto.usuario_vendedor_id === userId) {
            throw new ValidationError('Você não pode adicionar seu próprio produto ao carrinho');
        }
        const clamped = Math.min(desired, produto.quantidade_disponivel);
        if (clamped <= 0) throw new ValidationError('Produto sem estoque');

        await prisma.carrinhoItem.upsert({
            where: { usuario_id_produto_id: { usuario_id: userId, produto_id: produtoId } },
            create: { usuario_id: userId, produto_id: produtoId, quantidade: clamped },
            update: { quantidade: clamped, updated_at: new Date() },
        });
        return this.get(userId);
    }

    /** Remove a single line. No-op if not in the cart (returns refreshed view). */
    static async removeItem(userId: string, produtoId: string) {
        await prisma.carrinhoItem.deleteMany({
            where: { usuario_id: userId, produto_id: produtoId },
        });
        return this.get(userId);
    }

    /** Empty the cart entirely (used after a successful checkout). */
    static async clear(userId: string) {
        await prisma.carrinhoItem.deleteMany({ where: { usuario_id: userId } });
        return [] as Awaited<ReturnType<typeof CarrinhoService.get>>;
    }
}
