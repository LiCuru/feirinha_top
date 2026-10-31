"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CarrinhoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const fiscalService_1 = require("../fiscal/fiscalService");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const compraBloqueioService_1 = require("./compraBloqueioService");
const compraService_1 = require("./compraService");
/**
 * Persistent shopping cart (one row per (usuario, variant) in `carrinho_item`).
 * The frontend's `CartStore` hydrates from `get()` on auth + writes through to
 * `setItem` / `removeItem` / `clear` on every mutation, so the cart survives
 * reloads and re-logins. The actual checkout still goes through
 * `CompraService.createFromCart` — this service does *not* handle payment.
 *
 * Cart granularity is now per variant (produto_unidade_tipo), not per
 * listing. A "Tomate" listing with three variants (1 kg, 200 g, cesto) can
 * appear up to three times in the cart.
 */
const cartItemSelect = {
    quantidade: true,
    tipo: {
        select: {
            id: true,
            quantidade_por_unidade: true,
            rotulo: true,
            ativo: true,
            produto: {
                select: {
                    id: true,
                    ativo: true,
                    usuario_vendedor_id: true,
                    grupo_vendedor_id: true,
                    perecivel: true,
                    titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                },
            },
            unidade: { select: { unidade: true } },
            precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
        },
    },
};
/**
 * Estoque que ESTE comprador enxerga numa variante: as unidades livres mais as
 * que estão reservadas para ele mesmo numa reserva aberta (pedido manual
 * `pending` sem comprovante — D55). Sem isso, gerar o Pix de 3 unidades com 3
 * em estoque zerava o "disponível" da própria linha do carrinho e o stepper
 * travava em 0 para quem acabou de reservar.
 */
function estoqueVisivelWhere(userId) {
    return {
        OR: [
            { status: 'disponivel' },
            {
                status: 'reservado',
                reservado_por: userId,
                compra_produto: { compra: { status: 'pending', pagamento: { is: { comprovantes: { none: {} } } } } },
            },
        ],
    };
}
/** Count the units this buyer can still take per variant (batched). */
async function countDisponivel(userId, tipoIds) {
    if (tipoIds.length === 0)
        return new Map();
    const rows = await prismaClient_1.prisma.produtoUnidade.groupBy({
        by: ['produto_unidade_tipo_id'],
        where: { produto_unidade_tipo_id: { in: tipoIds }, ...estoqueVisivelWhere(userId) },
        _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.produto_unidade_tipo_id, r._count._all]));
}
async function toCartItem(row, vendedores, grupos, disponiveis, perfis) {
    const tipo = row.tipo;
    const perfilFiscal = tipo.produto.grupo_vendedor_id
        ? perfis.grupos.get(tipo.produto.grupo_vendedor_id)?.perfil_fiscal
        : perfis.usuarios.get(tipo.produto.usuario_vendedor_id ?? '')?.perfil_fiscal;
    return {
        quantidade: row.quantidade,
        produto: {
            id: tipo.produto.id,
            titulo: tipo.produto.titulos?.[0]?.titulo ?? null,
            // Perecível (CDC art. 49) — a linha do checkout nomeia os perecíveis.
            perecivel: tipo.produto.perecivel ?? true,
            // Perfil fiscal do dono da venda: compra em nome de grupo recusa informal.
            vendedor_perfil_fiscal: perfilFiscal ?? 'nao_contribuinte',
            vendedor: tipo.produto.usuario_vendedor_id
                ? vendedores.get(tipo.produto.usuario_vendedor_id) ?? null
                : null,
            // Anúncio grupo-branded: o checkout agrupa pelo GRUPO (itens de
            // produtores diferentes do mesmo grupo fecham num Pix só).
            grupo_vendedor: tipo.produto.grupo_vendedor_id
                ? grupos.get(tipo.produto.grupo_vendedor_id) ?? null
                : null,
        },
        variante: {
            id: tipo.id,
            unidade: tipo.unidade?.unidade ?? null,
            quantidade_por_unidade: (0, marketplaceUtils_1.decToNum)(tipo.quantidade_por_unidade),
            rotulo: tipo.rotulo,
            preco: (0, marketplaceUtils_1.decToNum)(tipo.precos?.[0]?.preco_unitario),
            disponivel: disponiveis.get(tipo.id) ?? 0,
        },
    };
}
class CarrinhoService {
    /** All items currently in the user's cart, hydrated with variant info. */
    static async get(userId) {
        const rows = await prismaClient_1.prisma.carrinhoItem.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'asc' },
            select: cartItemSelect,
        });
        const sellerIds = rows
            .map((r) => r.tipo.produto.usuario_vendedor_id)
            .filter((v) => !!v);
        const vendedores = await (0, marketplaceUtils_1.fetchUserProfiles)(sellerIds);
        const grupos = await (0, marketplaceUtils_1.fetchGrupoRefs)(rows.map((r) => r.tipo.produto.grupo_vendedor_id));
        const disponiveis = await countDisponivel(userId, rows.map((r) => r.tipo.id));
        const perfis = await fiscalService_1.FiscalService.fetchIdentidadesPublicas(sellerIds, rows.map((r) => r.tipo.produto.grupo_vendedor_id));
        return Promise.all(rows.map((r) => toCartItem(r, vendedores, grupos, disponiveis, perfis)));
    }
    /**
     * Upsert a cart line for `produto_unidade_tipo_id` to an absolute pack
     * count, clamped to [1, available stock]. Quantity <= 0 deletes the line.
     */
    static async setItem(userId, tipoId, quantidade) {
        // Same footgun guard as removeItem: a missing id would make the
        // delete-branch below clear the whole cart.
        if (!tipoId)
            throw new errorHandler_1.ValidationError('Variante inválida');
        const desired = Math.floor(Number(quantidade));
        if (!Number.isFinite(desired))
            throw new errorHandler_1.ValidationError('Quantidade inválida');
        if (desired <= 0) {
            await prismaClient_1.prisma.carrinhoItem.deleteMany({
                where: { usuario_id: userId, produto_unidade_tipo_id: tipoId },
            });
            await compraService_1.CompraService.cancelarReservasAbertasDoCarrinho(userId, [tipoId]);
            return this.get(userId);
        }
        const tipo = await prismaClient_1.prisma.produtoUnidadeTipo.findUnique({
            where: { id: tipoId },
            select: {
                id: true, ativo: true, deleted_at: true,
                produto: { select: { id: true, ativo: true, interno: true, usuario_vendedor_id: true, grupo_vendedor_id: true } },
            },
        });
        if (!tipo || tipo.deleted_at)
            throw new errorHandler_1.NotFoundError('Variante');
        if (!tipo.ativo || !tipo.produto.ativo)
            throw new errorHandler_1.ValidationError('Produto indisponível');
        if (tipo.produto.interno)
            throw new errorHandler_1.ValidationError('Este anúncio é interno e não é vendido pelo app');
        if (tipo.produto.usuario_vendedor_id === userId) {
            throw new errorHandler_1.ValidationError('Você não pode adicionar seu próprio produto ao carrinho');
        }
        // D56: vendedor/grupo que bloqueou este comprador não entra no carrinho dele.
        if (await compraBloqueioService_1.CompraBloqueioService.estaBloqueado(userId, { usuario_vendedor_id: tipo.produto.usuario_vendedor_id, grupo_vendedor_id: tipo.produto.grupo_vendedor_id })) {
            const nome = await compraBloqueioService_1.CompraBloqueioService.nomeDoLado({ usuario_vendedor_id: tipo.produto.usuario_vendedor_id, grupo_vendedor_id: tipo.produto.grupo_vendedor_id });
            throw new errorHandler_1.ValidationError(`${nome} não aceita mais pedidos seus.`);
        }
        // Count disponivel units inline (single query) and clamp the desired
        // quantity to it. The stock is re-checked at checkout under SKIP
        // LOCKED, so this is a best-effort UX clamp; concurrent buyers can
        // race past it without breaking anything.
        const disponivel = await prismaClient_1.prisma.produtoUnidade.count({
            where: { produto_unidade_tipo_id: tipoId, ...estoqueVisivelWhere(userId) },
        });
        if (disponivel <= 0)
            throw new errorHandler_1.ValidationError('Variante sem estoque');
        const clamped = Math.min(desired, disponivel);
        await prismaClient_1.prisma.carrinhoItem.upsert({
            where: { usuario_id_produto_unidade_tipo_id: { usuario_id: userId, produto_unidade_tipo_id: tipoId } },
            create: { usuario_id: userId, produto_unidade_tipo_id: tipoId, quantidade: clamped },
            update: { quantidade: clamped, updated_at: new Date() },
        });
        return this.get(userId);
    }
    /** Remove a single line. */
    static async removeItem(userId, tipoId) {
        // Guard against an empty/undefined id: Prisma treats
        // `produto_unidade_tipo_id: undefined` as "no filter on this column",
        // so a missing id would delete the user's ENTIRE cart instead of one
        // line. Refuse it outright.
        if (!tipoId)
            throw new errorHandler_1.ValidationError('Variante inválida');
        await prismaClient_1.prisma.carrinhoItem.deleteMany({
            where: { usuario_id: userId, produto_unidade_tipo_id: tipoId },
        });
        // 2026-10-26: tirar do carrinho desfaz a reserva aberta (D55) que tinha
        // esta linha — senão o pedido pendente ficava 24 h segurando estoque.
        await compraService_1.CompraService.cancelarReservasAbertasDoCarrinho(userId, [tipoId]);
        return this.get(userId);
    }
    /** Empty the cart entirely — and every open reservation that lived in it. */
    static async clear(userId) {
        await prismaClient_1.prisma.carrinhoItem.deleteMany({ where: { usuario_id: userId } });
        await compraService_1.CompraService.cancelarReservasAbertasDoCarrinho(userId, null);
        return [];
    }
}
exports.CarrinhoService = CarrinhoService;
//# sourceMappingURL=carrinhoService.js.map