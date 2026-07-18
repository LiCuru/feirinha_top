import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, resolveUnidadeId, decToNum } from './marketplaceUtils';
import { AvaliacaoVendedorService } from './avaliacaoVendedorService';
import { SementesAutorizacaoService } from './sementesAutorizacaoService';
import { PlantioService } from '../plantio/plantioService';
import { ColheitaService } from '../colheita/colheitaService';
import { ProcessamentoService } from '../processamento/processamentoService';
import { DENUNCIA_ATIVA } from '../social/denunciaService';

// One variant offered for a listing — granularity + unit + price + initial
// stock. The seller defines N of these when creating the listing; each becomes
// a produto_unidade_tipo row with N produto_unidade inventory rows beneath it.
interface VariantInput {
    unidade: string;                  // 'kg' | 'maço' | 'unidade' | …
    quantidade_por_unidade: number;   // 1.0 for 1 kg pack, 0.2 for 200 g
    rotulo?: string | null;           // optional human label
    preco: number;                    // R$ per pack (NOT per base unit)
    quantidade_inicial: number;       // packs of this variant to mint as 'disponivel'
}

interface CreateProdutoInput {
    titulo: string;
    descricao?: string | null;
    especie_id?: string | null;
    variedade_id?: string | null;
    destaque?: boolean | null;
    semente_crioula?: boolean | null;
    is_doacao?: boolean | null;
    /**
     * Self-attestation that the listing complies with Lei 10.711/2003. Forced
     * when `semente_crioula` is true; the service rejects un-attested ones.
     */
    compliance_attested?: boolean | null;
    /** Variants offered for sale. Must contain at least one element. */
    unidades_tipo: VariantInput[];
    /** ids of already-uploaded `imagem` rows to link, in display order. */
    imagem_ids?: string[] | null;
    /**
     * Optional provenance links. Each must be a plantio/colheita/processamento
     * created by the seller; linking promotes the record to super_public so
     * buyers can open it.
     */
    plantio_id?: string | null;
    colheita_id?: string | null;
    processamento_id?: string | null;
}

interface UpdateProdutoInput {
    titulo?: string | null;
    descricao?: string | null;
    ativo?: boolean | null;
    destaque?: boolean | null;
    /** Variant-level mutations. Each entry maps to one tipo by id (existing)
     * or creates a new tipo when `id` is omitted. `preco` writes a new
     * price-history row; `quantidade_inicial` only takes effect on create. */
    unidades_tipo_patch?: Array<{
        id?: string | null;
        unidade?: string | null;
        quantidade_por_unidade?: number | null;
        rotulo?: string | null;
        preco?: number | null;
        quantidade_inicial?: number | null;
        /** Absolute available-stock target for an existing variant (id set):
         *  the count of 'disponivel' units is reconciled to this number. */
        quantidade_disponivel?: number | null;
        ativo?: boolean | null;
    }>;
    /**
     * Provenance links. `undefined` leaves the current link untouched; a string
     * links (and promotes the record to super_public); `null` clears the link.
     */
    plantio_id?: string | null;
    colheita_id?: string | null;
    processamento_id?: string | null;
}

/**
 * Validate + normalize a variant input. Throws on bad shape so the
 * transaction never opens.
 */
function parseVariant(v: VariantInput, label: string): VariantInput {
    if (typeof v?.unidade !== 'string' || !v.unidade.trim()) {
        throw new ValidationError(`${label}: unidade obrigatória`);
    }
    const q = Number(v.quantidade_por_unidade);
    if (!Number.isFinite(q) || q <= 0) {
        throw new ValidationError(`${label}: quantidade_por_unidade deve ser > 0`);
    }
    const p = Number(v.preco);
    if (!Number.isFinite(p) || p < 0) {
        throw new ValidationError(`${label}: preço inválido`);
    }
    const qi = Number(v.quantidade_inicial ?? 0);
    if (!Number.isInteger(qi) || qi < 0) {
        throw new ValidationError(`${label}: quantidade inicial inválida`);
    }
    return {
        unidade: v.unidade.trim(),
        quantidade_por_unidade: q,
        rotulo: typeof v.rotulo === 'string' && v.rotulo.trim() ? v.rotulo.trim().slice(0, 120) : null,
        preco: p,
        quantidade_inicial: qi,
    };
}

// What we select to summarize a listing — includes ALL variants with their
// latest price + counts of disponivel/total units. The `_count` shape used in
// the projection lets Prisma derive stock figures without a separate query.
const variantSelect = {
    id: true,
    unidade_id: true,
    quantidade_por_unidade: true,
    rotulo: true,
    ativo: true,
    created_at: true,
    unidade: { select: { unidade: true } },
    precos: {
        orderBy: { created_at: 'desc' as const },
        take: 1,
        select: { preco_unitario: true },
    },
};

const listingSelect = {
    id: true,
    usuario_vendedor_id: true,
    grupo_vendedor_id: true,
    aprovado_por: true,
    aprovado_em: true,
    especie_id: true,
    variedade_id: true,
    ativo: true,
    destaque: true,
    semente_crioula: true,
    is_doacao: true,
    compliance_attested_at: true,
    denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
    created_at: true,
    // Provenance links — id + date + species name so the card can render a
    // readable "Ver plantio/colheita" label without a second query.
    plantio_id: true,
    colheita_id: true,
    processamento_id: true,
    plantio: {
        select: {
            id: true, data_plantio: true, especie: { select: { nome_cientifico: true } },
            plantio_imagens: {
                where: { deleted: false },
                orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                take: 1, select: { imagem: { select: { imagem_url: true } } },
            },
        },
    },
    colheita: {
        select: {
            id: true, data_colheita: true, especie: { select: { nome_cientifico: true } },
            colheita_imagens: {
                where: { deleted: false },
                orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                take: 1, select: { imagem: { select: { imagem_url: true } } },
            },
        },
    },
    processamento: {
        select: {
            id: true, tipo: true, data_processamento: true, taxa_germinacao: true, lote: true,
            especie: { select: { nome_cientifico: true } },
            processamento_imagens: {
                where: { deleted: false },
                orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                take: 1, select: { imagem: { select: { imagem_url: true } } },
            },
        },
    },
    titulos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { titulo: true } },
    descricoes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { descricao: true } },
    imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' as const }, { ordem: 'asc' as const }],
        select: { id: true, principal: true, ordem: true, imagem: { select: { id: true, imagem_url: true } } },
    },
    avaliacoes: { select: { nota: true } },
    unidades_tipo: {
        where: { deleted_at: null },
        orderBy: { created_at: 'asc' as const },
        select: variantSelect,
    },
};

/**
 * Per-listing per-variant available-stock counter. Single batched
 * COUNT(*)…GROUP BY query so a list of 24 listings with 3 variants each costs
 * one query, not 72.
 */
async function countDisponivelPerTipo(tipoIds: string[]): Promise<Map<string, number>> {
    if (tipoIds.length === 0) return new Map();
    const rows = await prisma.produtoUnidade.groupBy({
        by: ['produto_unidade_tipo_id'],
        where: { produto_unidade_tipo_id: { in: tipoIds }, status: 'disponivel' },
        _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.produto_unidade_tipo_id, r._count._all]));
}

function summarizeVariant(t: any, disponivel: number) {
    return {
        id: t.id,
        unidade: t.unidade?.unidade ?? null,
        quantidade_por_unidade: decToNum(t.quantidade_por_unidade),
        rotulo: t.rotulo,
        preco: decToNum(t.precos?.[0]?.preco_unitario),
        disponivel,
        ativo: t.ativo,
    };
}

async function toSummary(p: any, forUserId: string | null | undefined = null) {
    const map = await fetchUserProfiles([p.usuario_vendedor_id]);
    const counts = await countDisponivelPerTipo((p.unidades_tipo ?? []).map((t: any) => t.id));
    const [item] = await attachVendedorRatings([summarize(p, map, counts)]);
    await attachMinhaNota([item], forUserId);
    return item;
}

function summarize(p: any, vendedores: Map<string, any>, counts: Map<string, number>) {
    const notas: number[] = (p.avaliacoes ?? []).map((a: any) => a.nota);
    const variantes = (p.unidades_tipo ?? []).map((t: any) =>
        summarizeVariant(t, counts.get(t.id) ?? 0),
    );
    const precos = variantes.map((v: any) => v.preco).filter((x: number | null) => x != null) as number[];
    const totalDisponivel = variantes.reduce((sum: number, v: any) => sum + (v.disponivel ?? 0), 0);
    const precoMin = precos.length ? Math.min(...precos) : null;
    const precoMax = precos.length ? Math.max(...precos) : null;
    // Compat snapshot of the first variant — the existing single-price UI in
    // Mercado.vue still reads `produto.preco / .unidade / .quantidade_disponivel`
    // for the simple display path. Populating them avoids a sweep of the
    // template; the multi-variant picker uses `variantes` directly.
    const defaultVariant = variantes[0];
    return {
        id: p.id,
        titulo: p.titulos?.[0]?.titulo ?? null,
        descricao: p.descricoes?.[0]?.descricao ?? null,
        variantes,
        preco_min: precoMin,
        preco_max: precoMax,
        quantidade_disponivel_total: totalDisponivel,
        preco: precoMin,
        unidade: defaultVariant?.unidade ?? null,
        quantidade_disponivel: totalDisponivel,
        ativo: p.ativo,
        destaque: p.destaque,
        semente_crioula: p.semente_crioula,
        is_doacao: p.is_doacao,
        compliance_attested_at: p.compliance_attested_at,
        denunciado: (p.denuncias?.length ?? 0) > 0,
        especie_id: p.especie_id,
        variedade_id: p.variedade_id,
        // Provenance links for the produto card / detail page.
        plantio_id: p.plantio_id,
        colheita_id: p.colheita_id,
        plantio: p.plantio
            ? {
                id: p.plantio.id, data_plantio: p.plantio.data_plantio,
                especie_nome: p.plantio.especie?.nome_cientifico ?? null,
                imagem_url: p.plantio.plantio_imagens?.[0]?.imagem?.imagem_url ?? null,
            }
            : null,
        colheita: p.colheita
            ? {
                id: p.colheita.id, data_colheita: p.colheita.data_colheita,
                especie_nome: p.colheita.especie?.nome_cientifico ?? null,
                imagem_url: p.colheita.colheita_imagens?.[0]?.imagem?.imagem_url ?? null,
            }
            : null,
        processamento_id: p.processamento_id,
        processamento: p.processamento
            ? {
                id: p.processamento.id,
                tipo: p.processamento.tipo,
                data_processamento: p.processamento.data_processamento,
                taxa_germinacao: p.processamento.taxa_germinacao,
                lote: p.processamento.lote,
                especie_nome: p.processamento.especie?.nome_cientifico ?? null,
                imagem_url: p.processamento.processamento_imagens?.[0]?.imagem?.imagem_url ?? null,
            }
            : null,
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

async function attachMinhaNota(items: any[], forUserId: string | null | undefined): Promise<any[]> {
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
    /**
     * Create a listing owned by `userId` + its variants (produto_unidade_tipo
     * rows) + each variant's initial inventory queue (produto_unidade rows in
     * 'disponivel' status) + its first title/descrição. Single transaction.
     */
    static async create(userId: string, input: CreateProdutoInput, grupoId: string | null = null) {
        const titulo = (input.titulo ?? '').trim();
        if (titulo.length < 2) throw new ValidationError('Título do produto é obrigatório');
        // Whether this listing is a semente crioula is the seller's choice. Only
        // crioula listings go through the family-farmer authorization + Lei
        // 10.711/2003 compliance gate below; ordinary listings skip it.
        // `is_doacao` stays caller-controlled — sale and donation/troca are both
        // supported.
        const isSementeCrioula = input.semente_crioula === true;
        const isDoacao = input.is_doacao === true;

        if (!Array.isArray(input.unidades_tipo) || input.unidades_tipo.length === 0) {
            throw new ValidationError('Defina ao menos uma variante (unidade + quantidade + preço).');
        }
        const variants = input.unidades_tipo.map((v, i) => parseVariant(v, `variante #${i + 1}`));
        if (!isDoacao && variants.every((v) => v.preco <= 0)) {
            throw new ValidationError('Nenhuma variante com preço positivo.');
        }

        if (isSementeCrioula) {
            const ok = await SementesAutorizacaoService.isAuthorized(userId);
            if (!ok) {
                throw new ForbiddenError(
                    'Você precisa solicitar autorização para vender sementes crioulas antes de publicar este anúncio.',
                );
            }
            if (input.compliance_attested !== true) {
                throw new ValidationError(
                    'Você precisa declarar conformidade com a Lei 10.711/2003 para publicar uma semente crioula.',
                );
            }
        }
        const complianceAttestedAt = isSementeCrioula && input.compliance_attested === true ? new Date() : null;

        // Validate ownership of any provenance links and promote those records
        // to super_public (so buyers can open them) *before* the transaction —
        // setVisibility runs its own transaction and asserts ownership.
        const plantioId = input.plantio_id || null;
        const colheitaId = input.colheita_id || null;
        const processamentoId = input.processamento_id || null;
        await this.linkProvenance(userId, plantioId, colheitaId, processamentoId);

        // Resolve each variant's unidade label to its id ahead of the
        // transaction so the tx body stays short.
        const unidadeIds = await Promise.all(variants.map((v) => resolveUnidadeId(v.unidade)));

        const created = await prisma.$transaction(async (tx) => {
            const produto = await tx.produtoVenda.create({
                data: {
                    usuario_vendedor_id: userId,
                    // Lens: listings created in grupo context are group-branded
                    // (they surface in the grupo's "meus produtos" and count in
                    // the grupo's earnings); the human lister stays the seller
                    // of record for order handling and audit.
                    grupo_vendedor_id: grupoId,
                    especie_id: input.especie_id || null,
                    variedade_id: input.variedade_id || null,
                    plantio_id: plantioId,
                    colheita_id: colheitaId,
                    processamento_id: processamentoId,
                    ativo: true,
                    destaque: false,
                    semente_crioula: isSementeCrioula,
                    is_doacao: isDoacao,
                    compliance_attested_at: complianceAttestedAt,
                    // History: creating with produção already linked stamps
                    // the creator as the linker.
                    ...(plantioId || colheitaId || processamentoId
                        ? { vinculado_por: userId, vinculado_em: new Date() }
                        : {}),
                },
                select: { id: true },
            });
            await tx.produtoTitulo.create({ data: { produto_id: produto.id, titulo, created_by: userId } });
            if (input.descricao?.trim()) {
                await tx.produtoDescricao.create({
                    data: { produto_id: produto.id, descricao: input.descricao.trim(), created_by: userId },
                });
            }

            // Variants + their initial price + initial inventory.
            for (let i = 0; i < variants.length; i++) {
                const v = variants[i];
                const tipo = await tx.produtoUnidadeTipo.create({
                    data: {
                        produto_id: produto.id,
                        unidade_id: unidadeIds[i],
                        quantidade_por_unidade: v.quantidade_por_unidade,
                        rotulo: v.rotulo,
                        ativo: true,
                        created_by: userId,
                    },
                    select: { id: true },
                });
                await tx.produtoPrecoUnitario.create({
                    data: {
                        produto_unidade_tipo_id: tipo.id,
                        preco_unitario: v.preco,
                        created_by: userId,
                    },
                });
                if (v.quantidade_inicial > 0) {
                    await tx.produtoUnidade.createMany({
                        data: Array.from({ length: v.quantidade_inicial }, () => ({
                            produto_unidade_tipo_id: tipo.id,
                            status: 'disponivel',
                            created_by: userId,
                        })),
                    });
                }
            }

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
        }, {
            // A listing mints one inventory row per pack across all variants, so a
            // high-stock listing runs many sequential INSERTs. Prisma's default 5s
            // interactive-transaction timeout is fine locally but trips against a
            // remote DB (e.g. seeding staging) where round-trip latency adds up.
            timeout: 30000,
            maxWait: 15000,
        });
        return this.getById(created.id);
    }

    /** Listings owned by the current user (their "Anúncios"), active or not. */
    static async listMine(userId: string, grupoId: string | null = null) {
        const rows = await prisma.produtoVenda.findMany({
            // Lens: grupo context lists the grupo's APPROVED listings (any
            // member's — pending ones live in the Aprovar Anúncios queue);
            // personal context lists the user's own, excluding group-branded
            // ones (those live on the grupo's shelf, not the personal one).
            where: grupoId
                ? { grupo_vendedor_id: grupoId, aprovado_em: { not: null } }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: null },
            orderBy: { created_at: 'desc' },
            select: listingSelect,
        });
        const counts = await countDisponivelPerTipo(
            rows.flatMap((r) => r.unidades_tipo.map((t) => t.id)),
        );
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        const items = await attachVendedorRatings(rows.map((r) => summarize(r, map, counts)));
        return attachMinhaNota(items, userId);
    }

    /**
     * Lens approval queue: the grupo's listings still awaiting approval.
     * Authorization (grupo `produtos / aprovar` grant) happens in the
     * controller via resolveGrupoContexto.
     */
    static async listPendentesAprovacao(userId: string, grupoId: string) {
        const rows = await prisma.produtoVenda.findMany({
            where: { grupo_vendedor_id: grupoId, aprovado_em: null },
            orderBy: { created_at: 'asc' },
            select: listingSelect,
        });
        const counts = await countDisponivelPerTipo(
            rows.flatMap((r) => r.unidades_tipo.map((t) => t.id)),
        );
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        const items = await attachVendedorRatings(rows.map((r) => summarize(r, map, counts)));
        return attachMinhaNota(items, userId);
    }

    /** Lens approval: stamp a pending group listing as approved by the caller. */
    static async aprovar(userId: string, grupoId: string, produtoId: string) {
        const produto = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: { grupo_vendedor_id: true, aprovado_em: true },
        });
        if (!produto || produto.grupo_vendedor_id !== grupoId) throw new NotFoundError('Anúncio');
        if (produto.aprovado_em) throw new ValidationError('Este anúncio já foi aprovado');
        await prisma.produtoVenda.update({
            where: { id: produtoId },
            data: { aprovado_por: userId, aprovado_em: new Date() },
        });
        return { id: produtoId, aprovado: true };
    }

    /**
     * Product history log: who created the listing, every título/descrição/
     * preço/variant change (the history tables are append-only, so each row IS
     * an event), and the approval stamp for group listings. Readable by the
     * lister; for group-branded listings, also by anyone the controller let
     * through via a grupo `produtos` grant.
     */
    static async historico(userId: string, produtoId: string, grupoAutorizado: string | null) {
        const p = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: {
                id: true,
                usuario_vendedor_id: true,
                grupo_vendedor_id: true,
                aprovado_por: true,
                aprovado_em: true,
                vinculado_por: true,
                vinculado_em: true,
                plantio_id: true,
                colheita_id: true,
                processamento_id: true,
                created_at: true,
                titulos: { orderBy: { created_at: 'asc' }, select: { titulo: true, created_by: true, created_at: true } },
                descricoes: { orderBy: { created_at: 'asc' }, select: { created_by: true, created_at: true } },
                unidades_tipo: {
                    select: {
                        rotulo: true, created_by: true, created_at: true,
                        precos: { orderBy: { created_at: 'asc' as const }, select: { preco_unitario: true, created_by: true, created_at: true } },
                    },
                },
            },
        });
        if (!p) throw new NotFoundError('Anúncio');
        const isOwner = p.usuario_vendedor_id === userId;
        const isGroupReader = p.grupo_vendedor_id != null && p.grupo_vendedor_id === grupoAutorizado;
        if (!isOwner && !isGroupReader) throw new ForbiddenError('Você não tem acesso ao histórico deste anúncio');

        type Evento = { tipo: string; detalhe: string | null; usuario_id: string | null; em: Date };
        const eventos: Evento[] = [
            { tipo: 'criado', detalhe: null, usuario_id: p.usuario_vendedor_id, em: p.created_at },
        ];
        // The first título/descrição/preço rows land together with creation —
        // list them as edits only from the second row on.
        for (const t of p.titulos.slice(1)) eventos.push({ tipo: 'titulo_alterado', detalhe: t.titulo, usuario_id: t.created_by, em: t.created_at });
        for (const d of p.descricoes.slice(1)) eventos.push({ tipo: 'descricao_alterada', detalhe: null, usuario_id: d.created_by, em: d.created_at });
        for (const v of p.unidades_tipo) {
            if (v.created_at.getTime() - p.created_at.getTime() > 60_000) {
                eventos.push({ tipo: 'variante_adicionada', detalhe: v.rotulo, usuario_id: v.created_by, em: v.created_at });
            }
            for (const pr of v.precos.slice(1)) {
                eventos.push({ tipo: 'preco_alterado', detalhe: String(Number(pr.preco_unitario)), usuario_id: pr.created_by, em: pr.created_at });
            }
        }
        if (p.vinculado_em) {
            const kinds = [
                p.plantio_id ? 'plantio' : null,
                p.colheita_id ? 'colheita' : null,
                p.processamento_id ? 'processamento' : null,
            ].filter(Boolean);
            eventos.push({
                tipo: 'producao_vinculada',
                detalhe: kinds.length ? kinds.join(', ') : null,
                usuario_id: p.vinculado_por,
                em: p.vinculado_em,
            });
        }
        if (p.aprovado_em) eventos.push({ tipo: 'aprovado', detalhe: null, usuario_id: p.aprovado_por, em: p.aprovado_em });
        eventos.sort((a, b) => a.em.getTime() - b.em.getTime());

        const perfil = await fetchUserProfiles(eventos.map((e) => e.usuario_id));
        return eventos.map((e) => ({
            tipo: e.tipo,
            detalhe: e.detalhe,
            em: e.em,
            usuario: e.usuario_id ? perfil.get(e.usuario_id) ?? null : null,
        }));
    }

    /**
     * Public catalog with filters, sorting and pagination. Prices are now
     * per-variant; the listing's `preco_min` (cheapest variant price) drives
     * price filters and sort.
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
        forUserId?: string | null;
    }) {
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
                // Both semente-crioula and ordinary listings are shown in the
                // storefront (the seller chooses the type at creation).
                // A listing is "available" when at least one of its variants
                // has at least one disponivel unit. Cheap subquery via the
                // variant-tipo relation.
                unidades_tipo: { some: { deleted_at: null, ativo: true } },
                // Lens approval flow: group-branded listings only reach the
                // storefront after approval; personal listings need none.
                OR: [{ grupo_vendedor_id: null }, { aprovado_em: { not: null } }],
                ...(vendedorId ? { usuario_vendedor_id: vendedorId } : {}),
                ...(args.especieId ? { especie_id: args.especieId } : {}),
                ...(args.unidade
                    ? { unidades_tipo: { some: { unidade: { unidade: args.unidade }, deleted_at: null } } }
                    : {}),
            },
            orderBy: [{ destaque: 'desc' }, { created_at: 'desc' }],
            take: 500,
            select: listingSelect,
        });
        const counts = await countDisponivelPerTipo(
            rows.flatMap((r) => r.unidades_tipo.map((t) => t.id)),
        );
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        let items = rows.map((r) => summarize(r, map, counts));

        // Drop listings with zero stock across all variants.
        items = items.filter((i) => (i.quantidade_disponivel_total ?? 0) > 0);

        const q = (args.q ?? '').trim().toLowerCase();
        if (q.length >= 2) {
            items = items.filter(
                (p) => (p.titulo ?? '').toLowerCase().includes(q) || (p.descricao ?? '').toLowerCase().includes(q),
            );
        }
        if (args.precoMin != null) items = items.filter((p) => (p.preco_min ?? 0) >= args.precoMin!);
        if (args.precoMax != null) items = items.filter((p) => (p.preco_min ?? Infinity) <= args.precoMax!);

        if (args.ordenar === 'preco_asc') items.sort((a, b) => (a.preco_min ?? Infinity) - (b.preco_min ?? Infinity));
        else if (args.ordenar === 'preco_desc') items.sort((a, b) => (b.preco_min ?? -1) - (a.preco_min ?? -1));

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

    /**
     * Validate that the seller owns the linked plantio/colheita and promote each
     * to super_public so buyers viewing the listing can open the record
     * (ResourceAuthService.canView only grants non-owners access to super_public).
     * Reuses the setVisibility services, which assert ownership (ForbiddenError
     * if the record isn't the seller's), write the visibility audit row, and are
     * idempotent when the record is already super_public.
     */
    private static async linkProvenance(
        userId: string,
        plantioId?: string | null,
        colheitaId?: string | null,
        processamentoId?: string | null,
    ): Promise<void> {
        if (plantioId) await PlantioService.setVisibility(plantioId, userId, 'super_public');
        if (colheitaId) await ColheitaService.setVisibility(colheitaId, userId, 'super_public');
        if (processamentoId) await ProcessamentoService.setVisibility(processamentoId, userId, 'super_public');
    }

    /**
     * Update a listing — title/desc append history rows; ativo/destaque patch
     * in place; variants are mutated through `unidades_tipo_patch` (each entry
     * is one variant to create/update by id).
     */
    static async update(id: string, userId: string, input: UpdateProdutoInput) {
        await this.assertOwner(id, userId);

        // Provenance links — `undefined` leaves the link untouched, a string
        // links (promoting the record to super_public), `null` clears it.
        // Validate + promote outside the transaction (setVisibility owns its own).
        const linkPatch: Record<string, unknown> = {};
        if (input.plantio_id !== undefined) {
            await this.linkProvenance(userId, input.plantio_id || null, null);
            linkPatch.plantio_id = input.plantio_id || null;
        }
        if (input.colheita_id !== undefined) {
            await this.linkProvenance(userId, null, input.colheita_id || null);
            linkPatch.colheita_id = input.colheita_id || null;
        }
        if (input.processamento_id !== undefined) {
            await this.linkProvenance(userId, null, null, input.processamento_id || null);
            linkPatch.processamento_id = input.processamento_id || null;
        }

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
            const patch: Record<string, unknown> = { updated_at: new Date(), ...linkPatch };
            // History: adding/changing a produção link stamps who did it.
            if (Object.values(linkPatch).some((v) => v != null)) {
                patch.vinculado_por = userId;
                patch.vinculado_em = new Date();
            }
            if (input.ativo != null) patch.ativo = input.ativo;
            if (input.destaque != null) patch.destaque = input.destaque;
            await tx.produtoVenda.update({ where: { id }, data: patch });

            for (const v of input.unidades_tipo_patch ?? []) {
                if (v.id) {
                    // Update existing variant — verify it belongs to this listing.
                    const found = await tx.produtoUnidadeTipo.findFirst({
                        where: { id: v.id, produto_id: id, deleted_at: null },
                        select: { id: true },
                    });
                    if (!found) throw new NotFoundError('Variante');
                    const patchT: Record<string, unknown> = {};
                    if (v.quantidade_por_unidade != null) patchT.quantidade_por_unidade = v.quantidade_por_unidade;
                    if (v.rotulo !== undefined) patchT.rotulo = v.rotulo;
                    if (v.ativo != null) patchT.ativo = v.ativo;
                    if (v.unidade) patchT.unidade_id = await resolveUnidadeId(v.unidade);
                    if (Object.keys(patchT).length > 0) {
                        await tx.produtoUnidadeTipo.update({ where: { id: v.id }, data: patchT });
                    }
                    if (v.preco != null && v.preco >= 0) {
                        await tx.produtoPrecoUnitario.create({
                            data: { produto_unidade_tipo_id: v.id, preco_unitario: v.preco, created_by: userId },
                        });
                    }
                    if (v.quantidade_inicial != null && v.quantidade_inicial > 0) {
                        await tx.produtoUnidade.createMany({
                            data: Array.from({ length: v.quantidade_inicial }, () => ({
                                produto_unidade_tipo_id: v.id!,
                                status: 'disponivel',
                                created_by: userId,
                            })),
                        });
                    }
                    // Absolute stock set: reconcile the count of *available* units to
                    // the requested target — mint the shortfall, or delete surplus
                    // 'disponivel' units (never touching reserved/sold/returned ones).
                    if (v.quantidade_disponivel != null && v.quantidade_disponivel >= 0) {
                        const current = await tx.produtoUnidade.count({
                            where: { produto_unidade_tipo_id: v.id, status: 'disponivel' },
                        });
                        const target = Math.trunc(v.quantidade_disponivel);
                        if (target > current) {
                            await tx.produtoUnidade.createMany({
                                data: Array.from({ length: target - current }, () => ({
                                    produto_unidade_tipo_id: v.id!,
                                    status: 'disponivel',
                                    created_by: userId,
                                })),
                            });
                        } else if (target < current) {
                            const surplus = await tx.produtoUnidade.findMany({
                                where: { produto_unidade_tipo_id: v.id, status: 'disponivel' },
                                select: { id: true },
                                take: current - target,
                            });
                            await tx.produtoUnidade.deleteMany({ where: { id: { in: surplus.map((u) => u.id) } } });
                        }
                    }
                } else {
                    // Create new variant.
                    const parsed = parseVariant(v as VariantInput, 'nova variante');
                    const unidadeId = await resolveUnidadeId(parsed.unidade);
                    const tipo = await tx.produtoUnidadeTipo.create({
                        data: {
                            produto_id: id,
                            unidade_id: unidadeId,
                            quantidade_por_unidade: parsed.quantidade_por_unidade,
                            rotulo: parsed.rotulo,
                            ativo: true,
                            created_by: userId,
                        },
                        select: { id: true },
                    });
                    await tx.produtoPrecoUnitario.create({
                        data: { produto_unidade_tipo_id: tipo.id, preco_unitario: parsed.preco, created_by: userId },
                    });
                    if (parsed.quantidade_inicial > 0) {
                        await tx.produtoUnidade.createMany({
                            data: Array.from({ length: parsed.quantidade_inicial }, () => ({
                                produto_unidade_tipo_id: tipo.id,
                                status: 'disponivel',
                                created_by: userId,
                            })),
                        });
                    }
                }
            }
        });
        return this.getById(id);
    }

    /**
     * Add N more 'disponivel' units to a variant (restocking). Verifies the
     * variant belongs to the user's listing. Returns the new disponivel count.
     */
    static async addUnits(produtoId: string, userId: string, tipoId: string, n: number) {
        await this.assertOwner(produtoId, userId);
        if (!Number.isInteger(n) || n < 1) throw new ValidationError('Quantidade inválida');
        const tipo = await prisma.produtoUnidadeTipo.findFirst({
            where: { id: tipoId, produto_id: produtoId, deleted_at: null },
            select: { id: true },
        });
        if (!tipo) throw new NotFoundError('Variante');
        await prisma.produtoUnidade.createMany({
            data: Array.from({ length: n }, () => ({
                produto_unidade_tipo_id: tipo.id,
                status: 'disponivel',
                created_by: userId,
            })),
        });
        const disponivel = await prisma.produtoUnidade.count({
            where: { produto_unidade_tipo_id: tipo.id, status: 'disponivel' },
        });
        return { tipo_id: tipo.id, disponivel };
    }

    /**
     * Mark up to N 'disponivel' units as 'retirado' (seller pulling stock back).
     * Uses SKIP LOCKED so concurrent buyer claims don't fight with the seller's
     * withdrawal.
     */
    static async removeUnits(produtoId: string, userId: string, tipoId: string, n: number) {
        await this.assertOwner(produtoId, userId);
        if (!Number.isInteger(n) || n < 1) throw new ValidationError('Quantidade inválida');
        const updated = await prisma.$transaction(async (tx) => {
            // Kept as raw SQL on purpose: `FOR UPDATE SKIP LOCKED` has no Prisma
            // query-builder equivalent and is what keeps this seller withdrawal
            // from racing concurrent buyer claims.
            const picked = await tx.$queryRawUnsafe<{ id: string }[]>(
                `WITH picked AS (
                     SELECT id FROM produto_unidade
                      WHERE produto_unidade_tipo_id = $1::uuid
                        AND status = 'disponivel'
                      LIMIT $2::int
                      FOR UPDATE SKIP LOCKED
                 )
                 UPDATE produto_unidade pu
                    SET status = 'retirado', retirado_em = NOW()
                   FROM picked p
                  WHERE pu.id = p.id
                 RETURNING pu.id`,
                tipoId, n,
            );
            return picked.length;
        });
        return { tipo_id: tipoId, retirados: updated };
    }

    /** "Remove" a listing = mark inactive. Variants stay; stock isn't reaped. */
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
