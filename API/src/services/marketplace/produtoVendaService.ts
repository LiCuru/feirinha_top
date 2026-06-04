import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, resolveUnidadeId, decToNum } from './marketplaceUtils';
import { AvaliacaoVendedorService } from './avaliacaoVendedorService';
import { SementesAutorizacaoService } from './sementesAutorizacaoService';

interface CreateProdutoInput {
    titulo: string;
    descricao?: string | null;
    preco: number;
    unidade?: string | null;
    quantidade_disponivel?: number | null;
    especie_id?: string | null;
    variedade_id?: string | null;
    destaque?: boolean | null;
    semente_crioula?: boolean | null;
    is_doacao?: boolean | null;
    /**
     * Self-attestation that the listing complies with Lei 10.711/2003. The
     * create-produto modal in Mercado.vue forces the tick when `semente_crioula`
     * is true; the service rejects `semente_crioula=true` listings that arrive
     * without this set (defence in depth — clients can't sidestep the rule).
     */
    compliance_attested?: boolean | null;
    /** ids of already-uploaded `imagem` rows to link, in display order. */
    imagem_ids?: string[] | null;
}

type UpdateProdutoInput = Partial<CreateProdutoInput> & { ativo?: boolean | null };

// Select the listing + the latest title/description/price (history tables) and
// its (non-deleted) images. The "current" value is the most recent history row.
const listingSelect = {
    id: true,
    usuario_vendedor_id: true,
    grupo_vendedor_id: true,
    especie_id: true,
    variedade_id: true,
    quantidade_disponivel: true,
    ativo: true,
    destaque: true,
    semente_crioula: true,
    is_doacao: true,
    compliance_attested_at: true,
    denunciado: true,
    created_at: true,
    unidade: { select: { unidade: true } },
    titulos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { titulo: true } },
    descricoes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { descricao: true } },
    precos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { preco_unitario: true } },
    imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' as const }, { ordem: 'asc' as const }],
        select: { id: true, principal: true, ordem: true, imagem: { select: { id: true, imagem_url: true } } },
    },
    avaliacoes: { select: { nota: true } },
};

async function toSummary(p: any, forUserId: string | null | undefined = null) {
    const map = await fetchUserProfiles([p.usuario_vendedor_id]);
    const [item] = await attachVendedorRatings([summarize(p, map)]);
    await attachMinhaNota([item], forUserId);
    return item;
}

function summarize(p: any, vendedores: Map<string, any>) {
    const notas: number[] = (p.avaliacoes ?? []).map((a: any) => a.nota);
    return {
        id: p.id,
        titulo: p.titulos?.[0]?.titulo ?? null,
        descricao: p.descricoes?.[0]?.descricao ?? null,
        preco: decToNum(p.precos?.[0]?.preco_unitario),
        unidade: p.unidade?.unidade ?? null,
        quantidade_disponivel: p.quantidade_disponivel,
        ativo: p.ativo,
        destaque: p.destaque,
        semente_crioula: p.semente_crioula,
        is_doacao: p.is_doacao,
        compliance_attested_at: p.compliance_attested_at,
        denunciado: p.denunciado,
        especie_id: p.especie_id,
        variedade_id: p.variedade_id,
        created_at: p.created_at,
        usuario_vendedor_id: p.usuario_vendedor_id,
        vendedor: p.usuario_vendedor_id ? vendedores.get(p.usuario_vendedor_id) ?? null : null,
        vendedor_avaliacao_media: null as number | null,
        vendedor_avaliacao_count: 0,
        imagens: (p.imagens ?? []).map((i: any) => ({
            id: i.id,
            imagem_url: i.imagem?.imagem_url ?? null,
            principal: i.principal,
        })),
        avaliacao_media: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null,
        avaliacao_count: notas.length,
    };
}

/** Fill in each item's seller-rating aggregate (Phase 2). Mutates + returns. */
async function attachVendedorRatings(items: any[]): Promise<any[]> {
    const map = await AvaliacaoVendedorService.getAggregatesMap(items.map((i) => i.usuario_vendedor_id));
    for (const it of items) {
        const agg = it.usuario_vendedor_id ? map.get(it.usuario_vendedor_id) : null;
        if (agg) {
            it.vendedor_avaliacao_media = agg.media;
            it.vendedor_avaliacao_count = agg.total;
        }
    }
    return items;
}

/**
 * For a signed-in viewer, attach `minha_nota` (the viewer's own rating) to each
 * item. The Mercado card uses this to pre-fill the "Sua nota" stars so the
 * upsert behavior of `AvaliacaoService.rate` is obvious to the user — without
 * it, re-rating a produto you already evaluated looks like a no-op because
 * the total count doesn't increment. One round-trip per page: a single query
 * fetches every nota this viewer has across the visible produto ids.
 */
async function attachMinhaNota(items: any[], forUserId: string | null | undefined): Promise<any[]> {
    // Initialise the field even for anonymous viewers so the client shape is
    // stable; null means "not rated / no viewer" and the UI treats both the
    // same (no pre-filled stars).
    for (const it of items) it.minha_nota = null;
    if (!forUserId || items.length === 0) return items;
    const rows = await prisma.avaliacaoProduto.findMany({
        where: { usuario_id: forUserId, produto_id: { in: items.map((i) => i.id) } },
        select: { produto_id: true, nota: true },
    });
    const byProduto = new Map(rows.map((r) => [r.produto_id, r.nota]));
    for (const it of items) it.minha_nota = byProduto.get(it.id) ?? null;
    return items;
}

export class ProdutoVendaService {
    /** Create a listing owned by `userId` (vendedor) + its first title/desc/price rows. */
    static async create(userId: string, input: CreateProdutoInput) {
        const titulo = (input.titulo ?? '').trim();
        if (titulo.length < 2) throw new ValidationError('Título do produto é obrigatório');
        const isSementeCrioula = input.semente_crioula === true;
        const isDoacao = input.is_doacao === true;
        // Doação skips the PIX flow, so preço may be 0 in that case. Non-doação
        // listings must still carry a positive price.
        if (!isDoacao && (typeof input.preco !== 'number' || !(input.preco > 0))) {
            throw new ValidationError('Preço inválido');
        }
        if (isDoacao && typeof input.preco !== 'number') {
            // Doação accepts preço = 0 / null; coerce to 0 so the history table stays consistent.
            input.preco = 0;
        }
        const quantidade = input.quantidade_disponivel ?? 1;
        if (!Number.isInteger(quantidade) || quantidade < 0) throw new ValidationError('Quantidade inválida');

        // Lei 11.326/2006 + Decreto 10.586/2020 carve out the sementes-crioulas
        // exemption from RENASEM (Lei 10.711/2003). Only sellers with an
        // `aprovada` row in usuario_sementes_autorizacao (DAP/CAF or equivalent
        // proof of family-farmer status) may publish `semente_crioula = true`
        // listings.
        if (isSementeCrioula) {
            const ok = await SementesAutorizacaoService.isAuthorized(userId);
            if (!ok) {
                throw new ForbiddenError(
                    'Você precisa solicitar autorização para vender sementes crioulas antes de publicar este anúncio.',
                );
            }
            // Second compliance layer — the per-listing attestation. The
            // modal checkbox in Mercado.vue must be ticked; refusing the
            // create here closes the obvious bypass (a client posting the
            // raw JSON without going through the modal).
            if (input.compliance_attested !== true) {
                throw new ValidationError(
                    'Você precisa declarar conformidade com a Lei 10.711/2003 para publicar uma semente crioula.',
                );
            }
        }
        // Only stamp the attestation timestamp when it was actually given —
        // attestation only carries legal meaning on semente-crioula listings,
        // so a non-semente listing leaves `compliance_attested_at` null.
        const complianceAttestedAt = isSementeCrioula && input.compliance_attested === true ? new Date() : null;

        const unidade_id = await resolveUnidadeId(input.unidade);

        const created = await prisma.$transaction(async (tx) => {
            const produto = await tx.produtoVenda.create({
                data: {
                    usuario_vendedor_id: userId,
                    especie_id: input.especie_id || null,
                    variedade_id: input.variedade_id || null,
                    quantidade_disponivel: quantidade,
                    unidade_id,
                    ativo: true,
                    destaque: false,
                    semente_crioula: isSementeCrioula,
                    is_doacao: isDoacao,
                    compliance_attested_at: complianceAttestedAt,
                },
                select: { id: true },
            });
            await tx.produtoTitulo.create({ data: { produto_id: produto.id, titulo, created_by: userId } });
            if (input.descricao?.trim()) {
                await tx.produtoDescricao.create({
                    data: { produto_id: produto.id, descricao: input.descricao.trim(), created_by: userId },
                });
            }
            await tx.produtoPrecoUnitario.create({
                data: { produto_id: produto.id, preco_unitario: input.preco, created_by: userId },
            });
            const ids = (input.imagem_ids ?? []).filter(Boolean);
            if (ids.length) {
                await tx.produtoImagem.createMany({
                    data: ids.map((imagem_id, i) => ({
                        produto_id: produto.id,
                        imagem_id,
                        ordem: i,
                        principal: i === 0,
                        created_by: userId,
                    })),
                });
            }
            return produto;
        });
        return this.getById(created.id);
    }

    /** Listings owned by the current user (their "Anúncios"), active or not. */
    static async listMine(userId: string) {
        const rows = await prisma.produtoVenda.findMany({
            where: { usuario_vendedor_id: userId },
            orderBy: { created_at: 'desc' },
            select: listingSelect,
        });
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        const items = await attachVendedorRatings(rows.map((r) => summarize(r, map)));
        // Owner viewing their own anúncios — no `minha_nota` (you can't rate
        // your own produto). attachMinhaNota will still set the field to null
        // so the response shape stays uniform with `search`.
        return attachMinhaNota(items, userId);
    }

    /**
     * Public catalog with filters, sorting and pagination. Price lives in a
     * history table, so price filters/sort are applied after hydration; results
     * are capped at 500 candidate rows before in-memory filtering (MVP scale).
     */
    static async search(args: {
        q?: string | null;
        especieId?: string | null;
        unidade?: string | null;
        precoMin?: number | null;
        precoMax?: number | null;
        ordenar?: string | null;
        page?: number | null;
        pageSize?: number | null;
        vendedorSlug?: string | null;
        /** Viewer id — used to attach the viewer's own `minha_nota` per item. */
        forUserId?: string | null;
    }) {
        // Seller-filter via slug — used by the seller profile page to show "all
        // listings by Maria". Slug → id is resolved here (single query) instead
        // of adding a separate route; a missing slug returns an empty page so
        // the UI degrades to "no listings" rather than 404.
        let vendedorId: string | null = null;
        if (args.vendedorSlug) {
            const v = await prisma.usuario.findUnique({
                where: { username_slug: args.vendedorSlug },
                select: { id: true },
            });
            if (!v) {
                return { items: [], total: 0, page: args.page ?? 1, pageSize: args.pageSize ?? 24 };
            }
            vendedorId = v.id;
        }

        const rows = await prisma.produtoVenda.findMany({
            where: {
                ativo: true,
                quantidade_disponivel: { gt: 0 },
                ...(vendedorId ? { usuario_vendedor_id: vendedorId } : {}),
                ...(args.especieId ? { especie_id: args.especieId } : {}),
                ...(args.unidade ? { unidade: { unidade: args.unidade } } : {}),
            },
            orderBy: [{ destaque: 'desc' }, { created_at: 'desc' }],
            take: 500,
            select: listingSelect,
        });
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        let items = rows.map((r) => summarize(r, map));

        const q = (args.q ?? '').trim().toLowerCase();
        if (q.length >= 2) {
            items = items.filter(
                (p) => (p.titulo ?? '').toLowerCase().includes(q) || (p.descricao ?? '').toLowerCase().includes(q),
            );
        }
        if (args.precoMin != null) items = items.filter((p) => (p.preco ?? 0) >= args.precoMin!);
        if (args.precoMax != null) items = items.filter((p) => (p.preco ?? Infinity) <= args.precoMax!);

        if (args.ordenar === 'preco_asc') items.sort((a, b) => (a.preco ?? Infinity) - (b.preco ?? Infinity));
        else if (args.ordenar === 'preco_desc') items.sort((a, b) => (b.preco ?? -1) - (a.preco ?? -1));
        // default: keep the DB order (destaque, then most recent)

        const total = items.length;
        const page = Math.max(1, args.page ?? 1);
        const pageSize = Math.min(Math.max(args.pageSize ?? 24, 1), 60);
        const start = (page - 1) * pageSize;
        const pageItems = await attachVendedorRatings(items.slice(start, start + pageSize));
        await attachMinhaNota(pageItems, args.forUserId ?? null);
        return { items: pageItems, total, page, pageSize };
    }

    static async getById(id: string, forUserId: string | null = null) {
        const row = await prisma.produtoVenda.findUnique({ where: { id }, select: listingSelect });
        if (!row) throw new NotFoundError('Produto');
        return toSummary(row, forUserId);
    }

    private static async assertOwner(id: string, userId: string) {
        const row = await prisma.produtoVenda.findUnique({
            where: { id },
            select: { usuario_vendedor_id: true },
        });
        if (!row) throw new NotFoundError('Produto');
        if (row.usuario_vendedor_id !== userId) throw new ForbiddenError('Você não é o vendedor deste produto');
    }

    /** Update a listing — title/desc/price append history rows; the rest patch in place. */
    static async update(id: string, userId: string, input: UpdateProdutoInput) {
        await this.assertOwner(id, userId);
        if (input.preco != null && !(input.preco > 0)) throw new ValidationError('Preço inválido');

        await prisma.$transaction(async (tx) => {
            if (input.titulo != null && input.titulo.trim()) {
                await tx.produtoTitulo.create({
                    data: { produto_id: id, titulo: input.titulo.trim(), created_by: userId },
                });
            }
            if (input.descricao != null) {
                await tx.produtoDescricao.create({
                    data: { produto_id: id, descricao: input.descricao.trim(), created_by: userId },
                });
            }
            if (input.preco != null) {
                await tx.produtoPrecoUnitario.create({
                    data: { produto_id: id, preco_unitario: input.preco, created_by: userId },
                });
            }
            const patch: Record<string, unknown> = { updated_at: new Date() };
            if (input.quantidade_disponivel != null) patch.quantidade_disponivel = input.quantidade_disponivel;
            if (input.ativo != null) patch.ativo = input.ativo;
            if (input.destaque != null) patch.destaque = input.destaque;
            if (input.unidade != null) patch.unidade_id = await resolveUnidadeId(input.unidade);
            await tx.produtoVenda.update({ where: { id }, data: patch });
        });
        return this.getById(id);
    }

    /** "Remove" a listing = mark inactive (produto_venda has no soft-delete column). */
    static async remove(id: string, userId: string) {
        await this.assertOwner(id, userId);
        await prisma.produtoVenda.update({ where: { id }, data: { ativo: false, updated_at: new Date() } });
        return { ok: true };
    }

    // ── Images (Phase 4) — link/unlink already-uploaded `imagem` rows ──────────

    /** Link an uploaded image to the listing. First image (or principal=true) is principal. */
    static async addImagem(produtoId: string, userId: string, imagemId: string, principal = false) {
        await this.assertOwner(produtoId, userId);
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { id: true } });
        if (!img) throw new NotFoundError('Imagem');
        const count = await prisma.produtoImagem.count({ where: { produto_id: produtoId, deleted: false } });
        await prisma.$transaction(async (tx) => {
            if (principal) {
                await tx.produtoImagem.updateMany({ where: { produto_id: produtoId, deleted: false }, data: { principal: false } });
            }
            await tx.produtoImagem.create({
                data: {
                    produto_id: produtoId,
                    imagem_id: imagemId,
                    ordem: count,
                    principal: principal || count === 0,
                    created_by: userId,
                },
            });
        });
        return this.getById(produtoId);
    }

    /** Soft-delete a listing image link. */
    static async removeImagem(produtoId: string, userId: string, produtoImagemId: string) {
        await this.assertOwner(produtoId, userId);
        const pi = await prisma.produtoImagem.findFirst({
            where: { id: produtoImagemId, produto_id: produtoId, deleted: false },
            select: { id: true },
        });
        if (!pi) throw new NotFoundError('Imagem do produto');
        await prisma.produtoImagem.update({
            where: { id: pi.id },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        return this.getById(produtoId);
    }

    /** Make one image the principal (cover) — unsets the others. */
    static async setImagemPrincipal(produtoId: string, userId: string, produtoImagemId: string) {
        await this.assertOwner(produtoId, userId);
        const pi = await prisma.produtoImagem.findFirst({
            where: { id: produtoImagemId, produto_id: produtoId, deleted: false },
            select: { id: true },
        });
        if (!pi) throw new NotFoundError('Imagem do produto');
        await prisma.$transaction(async (tx) => {
            await tx.produtoImagem.updateMany({ where: { produto_id: produtoId, deleted: false }, data: { principal: false } });
            await tx.produtoImagem.update({ where: { id: pi.id }, data: { principal: true } });
        });
        return this.getById(produtoId);
    }
}
