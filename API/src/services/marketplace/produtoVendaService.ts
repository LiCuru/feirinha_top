import { Prisma } from '@prisma/client';
import { responsavelEmbedSelect, toResponsavelEmbed } from '../grupo/responsavelEmbed';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { GrupoPessoaService } from '../grupo/grupoPessoaService';
import { TagProdutoService, chaveDeJuncao, etiquetasDaFeira } from './tagProdutoService';
import { AnuncioFederadoService } from '../federacao/anuncioFederadoService';
import { MelhorEnvioService } from './melhorEnvioService';
import { UsuarioSuspensaoService } from '../user/usuarioSuspensaoService';
import { GrupoSuspensaoService } from '../grupo/grupoSuspensaoService';
import { prisma } from '../../prismaClient';
import { ImageService } from '../content/imageService';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs, fetchJanelasPedidos, fetchEntregaConfigs, exigirFormaDeEntrega, resolveUnidadeId, decToNum, areaCobreDestino, municipioResolvivel, origemDoDono, LocalRef } from './marketplaceUtils';
import { horaAtualBrasil, diaAtualBrasil, dentroDaJanela } from '../../utils/horarioComercial';
import { AvaliacaoVendedorService } from './avaliacaoVendedorService';
import { SementesAutorizacaoService } from './sementesAutorizacaoService';
import { VendedorAutorizacaoService } from './vendedorAutorizacaoService';
import { GrupoVendedorAutorizacaoService } from './grupoVendedorAutorizacaoService';
import { IdentidadeService } from '../user/identidadeService';
import { AtividadeService } from '../atividade/atividadeService';
import { rotuloAtividade } from '../atividade/atividadeRotulo';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { NotificacaoService } from './notificacaoService';
import { FiscalService } from '../fiscal/fiscalService';
import { GrupoRepasseService } from './grupoRepasseService';
import { MensalidadeService } from './mensalidadeService';
import { CompraBloqueioService } from './compraBloqueioService';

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
    /** Etiquetas (2026-10-26): nomes livres; o conjunto do anúncio. */
    tags?: string[] | null;
    descricao?: string | null;
    destaque?: boolean | null;
    semente_crioula?: boolean | null;
    is_doacao?: boolean | null;
    /**
     * Self-attestation that the listing complies with Lei 10.711/2003. Forced
     * when `semente_crioula` is true; the service rejects un-attested ones.
     */
    compliance_attested?: boolean | null;
    /** D80: produto de origem animal exige o registro da inspeção sanitária. */
    origem_animal?: boolean | null;
    registro_sanitario?: string | null;
    /** Frete: enviável pelos Correios (não perecível) + dados de cotação. */
    enviavel_correios?: boolean | null;
    peso_gramas?: number | null;
    altura_cm?: number | null;
    largura_cm?: number | null;
    comprimento_cm?: number | null;
    /**
     * Perecível decide a janela de arrependimento (CDC art. 49): perecível
     * não tem; qualquer outro item dá 7 dias do recebimento. Pergunta
     * obrigatória na publicação (Joi); ausente aqui → inferido de
     * enviavel_correios (compatibilidade com chamadas antigas).
     */
    perecivel?: boolean | null;
    /** Variants offered for sale. Must contain at least one element. */
    unidades_tipo: VariantInput[];
    /** ids of already-uploaded `imagem` rows to link, in display order. */
    imagem_ids?: string[] | null;
    /** D42: pessoa do grupo de quem é o anúncio. Vazio → automático (produção vinculada; senão quem anuncia). */
    responsavel_pessoa_id?: string | null;
    /** 2026-10-20: anúncio DO GRUPO — sem produtor; a venda não gera repasse. Só sob a lente. */
    do_grupo?: boolean;
    /**
     * Optional provenance link: an atividade (produção) the
     * seller manages; linking promotes the record to public so buyers
     * can open it.
     */
    /** Proveniência N:N (2026-09-06): conjunto completo de atividades. `atividade_id` (legado) = um item. */
    atividade_ids?: string[] | null;
    atividade_id?: string | null;
}

interface UpdateProdutoInput {
    /** Etiquetas (2026-10-26): substitui o conjunto; ausente = não mexer. */
    tags?: string[] | null;
    titulo?: string | null;
    descricao?: string | null;
    ativo?: boolean | null;
    destaque?: boolean | null;
    /** D80 — `undefined` deixa como está. */
    origem_animal?: boolean | null;
    registro_sanitario?: string | null;
    /** Frete — `undefined` leaves untouched; null clears peso/dimensões. */
    enviavel_correios?: boolean | null;
    perecivel?: boolean | null;
    peso_gramas?: number | null;
    altura_cm?: number | null;
    largura_cm?: number | null;
    comprimento_cm?: number | null;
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
     * links (and promotes the record to public); `null` clears the link.
     */
    /** Proveniência N:N (2026-09-06): conjunto completo de atividades. `atividade_id` (legado) = um item. */
    atividade_ids?: string[] | null;
    atividade_id?: string | null;
    /** D42: pessoa do grupo de quem é o anúncio; null → volta para quem publicou. */
    responsavel_pessoa_id?: string | null;
    /** 2026-10-20: true → anúncio do grupo (sem produtor); false → volta a ter produtor. */
    do_grupo?: boolean;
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

/** `excluido_motivo` de quem exclui pelo Mercado (o outro é 'pessoa_removida'). */
const MOTIVO_EXCLUSAO_MANUAL = 'removido';

const listingSelect = {
    id: true,
    usuario_vendedor_id: true,
    grupo_vendedor_id: true,
    // D42: de quem é o anúncio (pessoa do grupo).
    responsavel_pessoa_id: true,
    responsavel: { select: responsavelEmbedSelect },
    do_grupo: true,
    // Etiquetas (2026-10-26): categorias livres do dono da venda.
    tags: { select: { tag: { select: { id: true, nome: true } } } },
    aprovado_por: true,
    aprovado_em: true,
    ativo: true,
    destaque: true,
    semente_crioula: true,
    is_doacao: true,
    compliance_attested_at: true,
    origem_animal: true,
    registro_sanitario: true,
    enviavel_correios: true,
    perecivel: true,
    peso_gramas: true,
    altura_cm: true,
    largura_cm: true,
    comprimento_cm: true,
    denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
    created_at: true,
    // Provenance links (N:N) — id + tipo + date so the card can render
    // readable "Ver produção" slides without a second query.
    atividades: {
        // Produção excluída (lixeira) não vai para o card (2026-12-03): o
        // vínculo fica guardado, mas o "Clique para ver a produção" abria um
        // registro que a API recusa (403) — o link parecia quebrado. Se a
        // produção for recuperada, o slide volta sozinho.
        where: { atividade: { deleted: false } },
        orderBy: { vinculado_em: 'asc' as const },
        select: {
            atividade: {
                select: {
                    id: true, tipo: true, subtipo: true, data: true, taxa_germinacao: true, lote: true,
                    imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                        take: 1, select: { imagem: { select: { imagem_url: true } } },
                    },
                },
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

async function toSummary(p: any, forUserId: string | null | undefined = null, comprador: LocalRef | null = null) {
    const map = await fetchUserProfiles([p.usuario_vendedor_id]);
    const grupos = await fetchGrupoRefs([p.grupo_vendedor_id]);
    const counts = await countDisponivelPerTipo((p.unidades_tipo ?? []).map((t: any) => t.id));
    const [item] = await attachVendedorRatings([summarize(p, map, counts, grupos)]);
    await attachEntregaDisponivel([item], comprador);
    await attachContatoWhatsapp([item]);
    await attachMinhaNota([item], forUserId);
    return item;
}

/**
 * Contato de PRÉ-VENDA pelo WhatsApp (`contato_whatsapp`): o número público
 * de quem vende — do grupo quando o anúncio é do grupo, senão da pessoa — e
 * só com o perfil público ligado (a mesma porta das vitrines /u e /g, onde
 * esses números já aparecem). O card usa para o "Falar no WhatsApp"; sem
 * número, o botão cai no chat interno. A conversa DO PEDIDO continua no chat
 * interno sempre: é o registro que a moderação lê em contestação e denúncia.
 */
async function attachContatoWhatsapp(items: any[]): Promise<any[]> {
    const grupoIds = [...new Set(items.map((i) => i.grupo_vendedor?.id).filter((x): x is string => !!x))];
    const userIds = [...new Set(items.filter((i) => !i.grupo_vendedor?.id).map((i) => i.vendedor?.id).filter((x): x is string => !!x))];
    if (grupoIds.length === 0 && userIds.length === 0) { for (const i of items) i.contato_whatsapp = null; return items; }
    const [gPub, uPub, gWs, uWs] = await Promise.all([
        grupoIds.length ? prisma.grupo.findMany({ where: { id: { in: grupoIds }, perfil_publico: true }, select: { id: true } }) : [],
        userIds.length ? prisma.usuario.findMany({ where: { id: { in: userIds }, perfil_publico: true }, select: { id: true } }) : [],
        grupoIds.length ? prisma.grupoWhatsapp.findMany({ where: { grupo_id: { in: grupoIds }, deleted_at: null, publico: true }, orderBy: { added_at: 'desc' }, select: { grupo_id: true, whatsapp_number: true } }) : [],
        userIds.length ? prisma.usuarioWhatsapp.findMany({ where: { usuario_id: { in: userIds }, deleted_at: null, publico: true }, orderBy: { added_at: 'desc' }, select: { usuario_id: true, whatsapp_number: true } }) : [],
    ]);
    const grupoPublico = new Set(gPub.map((g) => g.id));
    const userPublico = new Set(uPub.map((u) => u.id));
    // Mais recente primeiro (orderBy acima): o primeiro de cada dono vence.
    const porGrupo = new Map<string, string>();
    for (const w of gWs) if (!porGrupo.has(w.grupo_id)) porGrupo.set(w.grupo_id, w.whatsapp_number);
    const porUser = new Map<string, string>();
    for (const w of uWs) if (!porUser.has(w.usuario_id)) porUser.set(w.usuario_id, w.whatsapp_number);
    for (const i of items) {
        const g = i.grupo_vendedor?.id as string | undefined;
        const u = i.vendedor?.id as string | undefined;
        i.contato_whatsapp = g
            ? (grupoPublico.has(g) ? porGrupo.get(g) ?? null : null)
            : (u && userPublico.has(u) ? porUser.get(u) ?? null : null);
    }
    return items;
}

function summarize(p: any, vendedores: Map<string, any>, counts: Map<string, number>, grupos: Map<string, any> = new Map()) {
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
        responsavel_pessoa_id: p.responsavel_pessoa_id ?? null,
        responsavel: toResponsavelEmbed(p.responsavel),
        do_grupo: p.do_grupo === true,
        tags: ((p.tags ?? []) as Array<{ tag: { id: string; nome: string } }>).map((t) => ({ id: t.tag.id, nome: t.tag.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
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
        // D80: declaração sanitária — pública, é o que o comprador confere.
        origem_animal: p.origem_animal === true,
        registro_sanitario: p.registro_sanitario ?? null,
        enviavel_correios: p.enviavel_correios,
        perecivel: p.perecivel,
        peso_gramas: p.peso_gramas,
        altura_cm: p.altura_cm,
        largura_cm: p.largura_cm,
        comprimento_cm: p.comprimento_cm,
        denunciado: (p.denuncias?.length ?? 0) > 0,
        // Provenance links for the produto card / detail page (N:N, 2026-09-06).
        atividade_ids: (p.atividades ?? []).map((v: any) => v.atividade.id),
        atividades: (p.atividades ?? []).map((v: any) => ({
            id: v.atividade.id,
            tipo: v.atividade.tipo,
            subtipo: v.atividade.subtipo,
            rotulo: rotuloAtividade(v.atividade.tipo, v.atividade.subtipo),
            data: v.atividade.data,
            taxa_germinacao: v.atividade.taxa_germinacao,
            lote: v.atividade.lote,
            imagem_url: v.atividade.imagens?.[0]?.imagem?.imagem_url ?? null,
        })),
        created_at: p.created_at,
        usuario_vendedor_id: p.usuario_vendedor_id,
        vendedor: p.usuario_vendedor_id ? vendedores.get(p.usuario_vendedor_id) ?? null : null,
        // The grupo a listing was published under, when there is one. The card
        // credits it beneath the seller and links to its public profile.
        grupo_vendedor: p.grupo_vendedor_id ? grupos.get(p.grupo_vendedor_id) ?? null : null,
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

/**
 * Identidade fiscal pública do dono da venda (grupo se grupo-branded, senão o
 * produtor): `vendedor_fiscal = { documento_exibicao, perfil_fiscal, razao_social,
 * municipio }` — CNPJ formatado completo de empresa; CPF e CNPJ de MEI
 * nunca (LGPD, 2026-10-31: aparecem só no pedido). Alimenta a linha "Vendido por
 * {nome} · {documento} · {município}".
 */
async function attachIdentidadeFiscal(items: any[]): Promise<any[]> {
    if (items.length === 0) return items;
    const uIds = items.filter((i) => !i.grupo_vendedor?.id).map((i) => i.usuario_vendedor_id);
    const gIds = items.map((i) => i.grupo_vendedor?.id);
    const [ident, entrega] = await Promise.all([
        FiscalService.fetchIdentidadesPublicas(uIds, gIds),
        fetchEntregaConfigs(uIds, gIds),
    ]);
    for (const it of items) {
        const gid = it.grupo_vendedor?.id as string | undefined;
        const id = gid ? ident.grupos.get(gid) : (it.usuario_vendedor_id ? ident.usuarios.get(it.usuario_vendedor_id) : undefined);
        const cfg = gid ? entrega.grupos.get(gid) : (it.usuario_vendedor_id ? entrega.usuarios.get(it.usuario_vendedor_id) : undefined);
        const o = cfg?.origem ?? null;
        it.vendedor_fiscal = {
            perfil_fiscal: id?.perfil_fiscal ?? 'nao_contribuinte',
            documento_exibicao: id?.documento_exibicao ?? null,
            razao_social: id?.razao_social ?? null,
            municipio: o?.localidade ? `${o.localidade}${o.uf ? ` - ${o.uf}` : ''}` : null,
        };
    }
    return items;
}

async function attachVendedorRatings(items: any[]): Promise<any[]> {
    await attachIdentidadeFiscal(items);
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
 * Selo de entrega do card — a disponibilidade REAL, combinando o produto com
 * a config do dono da venda (o grupo num anúncio grupo-branded, senão o
 * usuário): Correios só quando o produto é enviável E o dono fez o opt-in;
 * entrega local só quando o dono a oferece (entrega_local_valor != null).
 *
 * Os dois métodos PRESENCIAIS — entrega local e retirada no local — dependem
 * ainda da LOCALIZAÇÃO do comprador: só aparecem quando ele está na área que
 * o vendedor/grupo atende (município de origem + cidades declaradas). É a
 * mesma regra que o FreteService aplica no checkout (areaCobreDestino), então
 * o selo da vitrine não promete um método que o checkout depois recusa.
 *
 * `comprador` = localização pinada do comprador (device/endereço/seleção
 * manual). Sem pin não dá para decidir: os selos presenciais caem para o
 * opt-in do dono e o card marca `entrega_local_confirmada = false`, para o
 * frontend mostrar "a confirmar" em vez de afirmar disponibilidade.
 */
async function attachEntregaDisponivel(items: any[], comprador: LocalRef | null = null): Promise<any[]> {
    const { usuarios, grupos } = await fetchEntregaConfigs(
        items.filter((i) => !i.grupo_vendedor?.id).map((i) => i.usuario_vendedor_id),
        items.map((i) => i.grupo_vendedor?.id),
    );
    const temPin = municipioResolvivel(comprador);
    for (const it of items) {
        const cfg = it.grupo_vendedor?.id
            ? grupos.get(it.grupo_vendedor.id)
            : (it.usuario_vendedor_id ? usuarios.get(it.usuario_vendedor_id) : undefined);
        // Sem pin: não filtra (só sinaliza que não está confirmado). Com pin:
        // o comprador precisa estar dentro da área atendida.
        const cobre = temPin ? areaCobreDestino(cfg?.origem ?? null, cfg?.cidades ?? [], comprador) : true;
        it.entrega_local_disponivel = (cfg?.entrega_local ?? false) && cobre;
        it.entrega_correios_disponivel = !!it.enviavel_correios && !!cfg?.envio_correios;
        it.entrega_retirada_disponivel = (cfg?.retirada_local ?? false) && cobre;
        it.entrega_local_confirmada = temPin;
    }
    return items;
}

/**
 * Algum método de entrega chega neste comprador? Roda DEPOIS de
 * attachEntregaDisponivel, sobre os flags que ela calculou. Só é decidível com
 * o pin do comprador — sem pin `entrega_local_confirmada` vem false e a
 * vitrine não esconde nada (ver `search`).
 */
function alcancaComprador(item: any): boolean {
    return (
        item.entrega_local_disponivel === true ||
        item.entrega_retirada_disponivel === true ||
        item.entrega_correios_disponivel === true
    );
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

/** Max length of the optional reason attached to a reprovação. */
const REPROVACAO_MOTIVO_MAX = 500;

export class ProdutoVendaService {
    /**
     * Create a listing owned by `userId` + its variants (produto_unidade_tipo
     * rows) + each variant's initial inventory queue (produto_unidade rows in
     * 'disponivel' status) + its first title/descrição. Single transaction.
     */
    static async create(userId: string, input: CreateProdutoInput, grupoId: string | null = null) {
        // D103: grupo suspenso pela moderação não publica anúncio novo.
        if (grupoId && (await GrupoSuspensaoService.estaSuspenso(grupoId))) {
            throw new ForbiddenError('O grupo está suspenso pela moderação e não pode publicar anúncios no momento.');
        }
        // Tier 0 do onboarding de vendedor: todo anúncio exige a aprovação
        // manual na fila usuario_vendedor_autorizacao (documentos + revisão de
        // moderador). Desligável em dev via MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=false.
        //
        // D152 (2026-12-20): anúncio PELO GRUPO deixou de exigir também a
        // aprovação da pessoa como vendedora. Quem pede a venda do grupo já
        // informa nome, CPF e documento, e a moderação já aprova o grupo;
        // pedir "Quero vender" em seguida repetia endereço, Pix, cadastro
        // fiscal e forma de entrega, agora os da pessoa, para um anúncio que
        // usa só os do grupo. Pelo grupo vale: venda do grupo aprovada +
        // identidade aprovada de quem anuncia (a mesma trava da lente, D137).
        if (VendedorAutorizacaoService.aprovacaoExigida()) {
            if (grupoId) {
                if (!(await GrupoVendedorAutorizacaoService.isApproved(grupoId))) {
                    throw new ForbiddenError(
                        'O grupo ainda não tem autorização de venda. Quem criou o grupo precisa solicitá-la na página do grupo e aguardar a aprovação da plataforma.',
                    );
                }
                await IdentidadeService.exigirAprovada(userId, grupoId);
            } else if (!(await VendedorAutorizacaoService.isApproved(userId))) {
                throw new ForbiddenError(
                    'Seu cadastro de vendedor ainda não foi aprovado. Envie sua solicitação com documentos em "Quero vender".',
                );
            }
        }
        // Endereço do dono da venda: sem município de origem não existe área
        // atendida. Entrega local e retirada no local são as duas aferidas
        // contra ele, então um anúncio assim não alcançaria comprador nenhum —
        // sairia da vitrine para todo mundo com localização definida e, se
        // alguém chegasse por link, o checkout recusaria. Barrar na publicação
        // é mais honesto do que publicar um anúncio invisível.
        // Cadastro fiscal do DONO da venda (grupo se grupo-branded, senão o
        // produtor): sem ele não se sabe se a venda exige nota. Gate
        // desligável em dev (FISCAL_EXIGIR_CADASTRO=false).
        await FiscalService.exigirCadastro(grupoId ? { grupoId } : { usuarioId: userId });
        // D93: mensalidade do dono da venda. O primeiro anúncio começa o mês
        // de teste; suspenso (vencida há mais que a tolerância) não publica.
        await MensalidadeService.exigirLiberada(grupoId ? { grupoId } : { usuarioId: userId });
        // D53: anunciar pelo grupo exige o dia do repasse definido. Grupo com
        // quinhão vencido há mais de ATRASO_DIAS sem repasse não anuncia de
        // novo até pagar quem já produziu (a obrigação por trás do alerta).
        if (grupoId) {
            await GrupoRepasseService.exigirCicloDefinido(grupoId);
            await GrupoRepasseService.exigirSemAtraso(grupoId);
        }
        const origem = await origemDoDono(grupoId ? null : userId, grupoId);
        if (!municipioResolvivel(origem)) {
            throw new ValidationError(
                grupoId
                    ? 'Cadastre o endereço do grupo (com cidade e UF) antes de anunciar — é ele que define a região atendida.'
                    : 'Cadastre seu endereço (com cidade e UF) no perfil antes de anunciar — é ele que define a região que você atende.',
            );
        }
        // 2026-12-13: sem forma de entrega valendo (retirada, entrega na
        // cidade ou despacho com a conta do Melhor Envio conectada) o anúncio
        // não teria como chegar a quem compra. Vale para pessoa e para grupo.
        await exigirFormaDeEntrega(grupoId ? null : userId, grupoId);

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

        // Correios exige peso declarado: o frete é cotado pelo peso, e sem
        // declaração o cálculo cai no default de 500 g — um pacote de 3 kg
        // cotado como meio quilo sai do bolso de quem posta.
        if (input.enviavel_correios === true && !input.peso_gramas) {
            throw new ValidationError('Para envio pelos Correios, informe o peso do produto (em gramas) — o frete é calculado por ele');
        }
        // D80: origem animal sem registro de inspeção não publica.
        const registroSanitario = this.registroSanitarioDe(input.origem_animal === true, input.registro_sanitario);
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
        // to public (so buyers can open them) *before* the transaction —
        // setVisibility runs its own transaction and asserts ownership.
        const atividadeIds = this.atividadeIdsDe(input) ?? [];
        await this.linkProvenance(userId, atividadeIds, grupoId);
        // D42: "de quem é" — explícito no body (validado contra a lente) ou
        // herdado do produto da produção vinculada; sem produção com
        // dona, é de quem anuncia (2026-10-20). Um anúncio de grupo é sempre
        // de alguém: null/vazio no body vale como "automático", não "do grupo".
        // Exceção: anúncio DO GRUPO (do_grupo) — sem produtor; a venda não gera repasse.
        let doGrupo = !!grupoId && input.do_grupo === true;
        const responsavelEscolhido = !doGrupo && !!input.responsavel_pessoa_id;
        let responsavelId = doGrupo ? null
            : responsavelEscolhido
                ? await GrupoPessoaService.resolverResponsavel(grupoId, input.responsavel_pessoa_id)
                : await this.responsavelHerdado(grupoId, atividadeIds, userId);
        // 2026-10-26: a produtora de um anúncio precisa estar marcada por quem
        // gerencia. Escolhida à mão e sem a marca → erro. Herdada ("automático":
        // a produção ou quem anuncia) e sem a marca → o anúncio fica DO GRUPO
        // (a gestora publica em nome do grupo; não vira dona por acidente).
        if (grupoId && responsavelId) {
            if (responsavelEscolhido) await GrupoPessoaService.exigirProdutoraAutorizada(grupoId, responsavelId);
            else if (!(await GrupoPessoaService.ehProdutoraAutorizada(grupoId, responsavelId))) { doGrupo = true; responsavelId = null; }
        }

        // Resolve each variant's unidade label to its id ahead of the
        // transaction so the tx body stays short.
        const unidadeIds = await Promise.all(variants.map((v) => resolveUnidadeId(v.unidade)));

        // Só fotos enviadas por quem anuncia, e nunca arquivo privado. Conferido
        // antes da transação: é só leitura, e lá dentro disputaria a conexão
        // com a própria transação.
        const imagemIds = [...new Set((input.imagem_ids ?? []).filter(Boolean))];
        await ImageService.assertPublicaveisPor(imagemIds, userId);

        const created = await prisma.$transaction(async (tx) => {
            const produto = await tx.produtoVenda.create({
                data: {
                    usuario_vendedor_id: userId,
                    // Lens: listings created in grupo context are group-branded
                    // (they surface in the grupo's "meus produtos" and count in
                    // the grupo's earnings); the human lister stays the seller
                    // of record for order handling and audit.
                    grupo_vendedor_id: grupoId,
                    responsavel_pessoa_id: responsavelId,
                    do_grupo: doGrupo,
                    ativo: true,
                    destaque: false,
                    semente_crioula: isSementeCrioula,
                    is_doacao: isDoacao,
                    compliance_attested_at: complianceAttestedAt,
                    origem_animal: input.origem_animal === true,
                    registro_sanitario: registroSanitario,
                    // Frete: perecível (default) não vai pelos Correios.
                    enviavel_correios: input.enviavel_correios === true,
                    perecivel: input.perecivel != null ? input.perecivel : input.enviavel_correios !== true,
                    peso_gramas: input.peso_gramas ?? null,
                    altura_cm: input.altura_cm ?? null,
                    largura_cm: input.largura_cm ?? null,
                    comprimento_cm: input.comprimento_cm ?? null,
                },
                select: { id: true },
            });
            // Proveniência (N:N): uma linha por atividade, carimbada com quem
            // vinculou, + um evento por vínculo — o evento é o que sobrevive
            // quando o vínculo é desfeito depois (a linha some).
            if (atividadeIds.length) {
                await tx.produtoVendaAtividade.createMany({
                    data: atividadeIds.map((atividade_id) => ({ produto_id: produto.id, atividade_id, vinculado_por: userId })),
                });
                const tipos = await tx.atividade.findMany({ where: { id: { in: atividadeIds } }, select: { tipo: true } });
                for (const a of tipos) await this.registrarEvento(tx, produto.id, 'producao_vinculada', userId, a.tipo);
            }
            // Histórico do "de quem é": anúncio do grupo sempre abre a trilha
            // (mesmo "do grupo"), marcando se veio do formulário ou herdado.
            if (grupoId) {
                await this.registrarResponsavel(
                    tx, produto.id, responsavelId, responsavelEscolhido || doGrupo ? 'criacao' : 'herdado', userId,
                );
            }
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

            const ids = imagemIds;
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

        // Grupo listing → it just entered the approval queue. Tell the people
        // who can approve it (creator, perfil/gerenciar, produtos/aprovar),
        // minus the submitter. Only on CREATE: edits also re-queue, but a
        // notification per photo added would drown the signal — the queue
        // itself is the source of truth for "what needs a look".
        if (grupoId) {
            const aprovadores = (await GrupoAuthService.usuariosComGrant(grupoId, 'produtos', 'aprovar'))
                .filter((id) => id !== userId);
            if (aprovadores.length) {
                const [titulo, grupoNome] = await Promise.all([
                    this.tituloAtual(created.id),
                    prisma.grupoNome.findFirst({ where: { grupo_id: grupoId }, orderBy: { created_at: 'desc' }, select: { nome: true } }),
                ]);
                for (const id of aprovadores) {
                    await NotificacaoService.emit({
                        usuarioId: id,
                        tipo: 'anuncio_aguardando_aprovacao',
                        titulo: `Anúncio aguardando aprovação em ${grupoNome?.nome ?? 'seu grupo'}`,
                        corpo: `“${titulo}” foi enviado e espera a aprovação do grupo.`,
                        refTipo: 'produto_venda',
                        refId: created.id,
                        grupoId: grupoId,
                        createdBy: userId,
                    });
                }
            }
        }
        if (input.enviavel_correios === true) await this.ligarCorreiosDoDono(userId, grupoId ?? null);
        // Etiquetas (2026-10-26): fora da transação — a tabela de etiquetas é do dono da venda.
        if (input.tags !== undefined && input.tags !== null) await TagProdutoService.definirDoAnuncio(created.id, input.tags, userId);
        return this.getById(created.id);
    }

    /**
     * Marcar o anúncio como enviável LIGA o envio pelos Correios do dono
     * (2026-10-23). Declarar no anúncio é a intenção; com a "Forma de entrega"
     * do vendedor/grupo desligada, o anúncio sumia da vitrine fora da área e o
     * checkout recusava — um produto que vai pelos Correios tem de aparecer
     * para o Brasil inteiro. A Forma de entrega continua sendo onde se
     * desliga, se for o caso.
     *
     * D117 (2026-12-05): o despacho só existe pela conta do Melhor Envio. Sem
     * a conta conectada a chave NÃO liga sozinha — o anúncio fica marcado
     * como enviável e passa a ser despachado quando o dono conectar a conta
     * e ligar o despacho nas Configurações.
     */
    private static async ligarCorreiosDoDono(usuarioId: string | null, grupoId: string | null): Promise<void> {
        const dono = grupoId ? { grupoId } : usuarioId ? { usuarioId } : null;
        if (!dono || !(await MelhorEnvioService.conectada(dono))) return;
        if (grupoId) {
            await prisma.grupo.updateMany({ where: { id: grupoId, NOT: { envio_correios: true } }, data: { envio_correios: true } });
        } else if (usuarioId) {
            await prisma.usuario.updateMany({ where: { id: usuarioId, NOT: { envio_correios: true } }, data: { envio_correios: true } });
        }
    }

    /** Listings owned by the current user (their "Anúncios"), active or not. */
    static async listMine(userId: string, grupoId: string | null = null) {
        const rows = await prisma.produtoVenda.findMany({
            // Lens: grupo context lists the grupo's APPROVED listings (any
            // member's — pending ones live in the Aprovar Anúncios queue);
            // personal context lists the user's own, excluding group-branded
            // ones (those live on the grupo's shelf, not the personal one).
            // Excluídos (excluido_em) saem da prateleira — ficam só na
            // auditoria do grupo (GrupoPessoaService.listarAnunciosExcluidos).
            where: grupoId
                ? { grupo_vendedor_id: grupoId, aprovado_em: { not: null }, excluido_em: null }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: null, excluido_em: null },
            orderBy: { created_at: 'desc' },
            select: listingSelect,
        });
        const counts = await countDisponivelPerTipo(
            rows.flatMap((r) => r.unidades_tipo.map((t) => t.id)),
        );
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        const grupos = await fetchGrupoRefs(rows.map((r) => r.grupo_vendedor_id));
        // 2026-10-20: estoque esgotado sai da prateleira e vai para "Anúncios
        // excluídos" (listExcluidos, motivo 'esgotado'), onde se edita o
        // estoque para voltar — a prateleira mostra só o que pode vender.
        const comEstoque = rows.filter((r) => r.unidades_tipo.reduce((s, t) => s + (counts.get(t.id) ?? 0), 0) > 0);
        const items = await attachVendedorRatings(comEstoque.map((r) => summarize(r, map, counts, grupos)));
        await attachEntregaDisponivel(items);
        return attachMinhaNota(items, userId);
    }

    /**
     * A prateleira de quem vende tem algum anúncio com estoque? (2026-12-07)
     * Mesmo recorte de Meus anúncios (listMine), sem montar os cartões. Usado
     * para decidir em que tela o aplicativo abre.
     */
    static async temAnuncioNaPrateleira(userId: string, grupoId: string | null = null): Promise<boolean> {
        const rows = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId, aprovado_em: { not: null }, excluido_em: null }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: null, excluido_em: null },
            select: { unidades_tipo: { select: { id: true } } },
        });
        const ids = rows.flatMap((r) => r.unidades_tipo.map((t) => t.id));
        if (ids.length === 0) return false;
        const counts = await countDisponivelPerTipo(ids);
        return ids.some((id) => (counts.get(id) ?? 0) > 0);
    }

    /**
     * Lens approval queue: the grupo's listings still awaiting approval.
     * Authorization (grupo `produtos / aprovar` grant) happens in the
     * controller via resolveGrupoContexto.
     */
    static async listPendentesAprovacao(userId: string, grupoId: string) {
        const rows = await prisma.produtoVenda.findMany({
            // Rejected listings leave the queue: reprovado_em is what stops a
            // turned-down anúncio sitting here forever. An edit clears the stamp
            // (aprovacaoResetPatch), which is how a fixed one comes back.
            where: { grupo_vendedor_id: grupoId, aprovado_em: null, reprovado_em: null, excluido_em: null },
            orderBy: { created_at: 'asc' },
            select: listingSelect,
        });
        const counts = await countDisponivelPerTipo(
            rows.flatMap((r) => r.unidades_tipo.map((t) => t.id)),
        );
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        const grupos = await fetchGrupoRefs(rows.map((r) => r.grupo_vendedor_id));
        const items = await attachVendedorRatings(rows.map((r) => summarize(r, map, counts, grupos)));
        await attachEntregaDisponivel(items);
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
        await this.exigirPodeIrAoAr(produtoId);
        // D48: aprovar é o que põe o anúncio à venda — passa pela mesma trava
        // do anunciar. Sem isso, editar + re-aprovar contornava o atraso.
        await GrupoRepasseService.exigirCicloDefinido(grupoId);
        await GrupoRepasseService.exigirSemAtraso(grupoId);
        // D93: mesma trava do anunciar — aprovar é o que põe à venda.
        await MensalidadeService.exigirLiberada({ grupoId });
        await prisma.$transaction(async (tx) => {
            await tx.produtoVenda.update({
                where: { id: produtoId },
                // Clearing the rejection matters when an approver overturns an
                // earlier reprovação: leaving the stamp would keep the listing
                // out of the queue AND mark it rejected while it is live.
                data: {
                    aprovado_por: userId,
                    aprovado_em: new Date(),
                    reprovado_por: null,
                    reprovado_em: null,
                    reprovado_motivo: null,
                },
            });
            // Recorded as an event too: a later edit clears aprovado_em, and
            // that stamp is otherwise the only trace the listing was approved.
            await this.registrarEvento(tx, produtoId, 'aprovado', userId);
        });
        // Mirror of the reprovar notification: the submitter learns the good
        // news too, instead of inferring it from the anúncio showing up on the
        // shelf. Best-effort, outside the transaction (see reprovar).
        const submitter = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: { usuario_vendedor_id: true },
        });
        if (submitter?.usuario_vendedor_id && submitter.usuario_vendedor_id !== userId) {
            const titulo = await this.tituloAtual(produtoId);
            await NotificacaoService.emit({
                usuarioId: submitter.usuario_vendedor_id,
                tipo: 'anuncio_aprovado',
                titulo: 'Seu anúncio foi aprovado pelo grupo',
                corpo: `“${titulo}” já está na feirinha.`,
                refTipo: 'produto_venda',
                refId: produtoId,
                grupoId: grupoId,
                createdBy: userId,
            });
        }
        return { id: produtoId, aprovado: true };
    }

    /**
     * Lens approval, the other outcome: turn a pending grupo listing down.
     *
     * Takes it out of the queue and notifies whoever submitted it, with the
     * optional `motivo` as the notification body — a rejection the seller never
     * hears about is indistinguishable from the queue being ignored.
     *
     * The listing is NOT delisted (`ativo` is left alone): rejection only
     * withholds the grupo's endorsement, and `aprovado_em: null` already keeps
     * it off the storefront. Editing it clears the stamp and returns it to the
     * queue, which is the seller's route to a second decision.
     */
    static async reprovar(userId: string, grupoId: string, produtoId: string, motivo?: string | null) {
        const trimmed = (motivo ?? '').trim();
        if (trimmed.length > REPROVACAO_MOTIVO_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REPROVACAO_MOTIVO_MAX} caracteres)`);
        }
        const produto = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: {
                grupo_vendedor_id: true,
                usuario_vendedor_id: true,
                aprovado_em: true,
                reprovado_em: true,
            },
        });
        if (!produto || produto.grupo_vendedor_id !== grupoId) throw new NotFoundError('Anúncio');
        if (produto.aprovado_em) throw new ValidationError('Este anúncio já foi aprovado');
        if (produto.reprovado_em) throw new ValidationError('Este anúncio já foi reprovado');

        await prisma.$transaction(async (tx) => {
            await tx.produtoVenda.update({
                where: { id: produtoId },
                data: {
                    reprovado_por: userId,
                    reprovado_em: new Date(),
                    reprovado_motivo: trimmed || null,
                },
            });
            await this.registrarEvento(tx, produtoId, 'reprovado', userId, trimmed || null);
        });

        // Best-effort, and deliberately outside the transaction: the decision is
        // already committed, so a notification failure must not roll it back.
        //
        // usuario_vendedor_id is nullable — a listing posted purely under the
        // grupo has no individual submitter, and then there is simply nobody to
        // tell. The rejection itself still stands.
        if (produto.usuario_vendedor_id) {
            const titulo = await this.tituloAtual(produtoId);
            await NotificacaoService.emit({
                usuarioId: produto.usuario_vendedor_id,
                tipo: 'anuncio_reprovado',
                titulo: 'Seu anúncio não foi aprovado pelo grupo',
                corpo: trimmed
                    ? `“${titulo}”: ${trimmed}`
                    : `“${titulo}” não foi aprovado. Edite o anúncio para enviá-lo de novo.`,
                refTipo: 'produto_venda',
                refId: produtoId,
                grupoId: grupoId,
                createdBy: userId,
            });
        }

        return { id: produtoId, reprovado: true };
    }

    /** Current título of a listing, for notification copy. */
    private static async tituloAtual(produtoId: string): Promise<string> {
        const row = await prisma.produtoTitulo.findFirst({
            where: { produto_id: produtoId },
            orderBy: { created_at: 'desc' },
            select: { titulo: true },
        });
        return row?.titulo ?? 'Seu anúncio';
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
                atividades: { select: { vinculado_por: true, vinculado_em: true, atividade: { select: { tipo: true } } } },
                created_at: true,
                titulos: { orderBy: { created_at: 'asc' }, select: { titulo: true, created_by: true, created_at: true } },
                descricoes: { orderBy: { created_at: 'asc' }, select: { created_by: true, created_at: true } },
                unidades_tipo: {
                    select: {
                        rotulo: true, created_by: true, created_at: true,
                        deleted_by: true, deleted_at: true,
                        precos: { orderBy: { created_at: 'asc' as const }, select: { preco_unitario: true, created_by: true, created_at: true } },
                        // Stock is minted one row per unit, so a restock shows up
                        // as a burst of rows sharing a created_at/created_by.
                        unidades: { select: { created_by: true, created_at: true } },
                    },
                },
                // Photos carry both sides of their lifecycle (created_by/at and
                // deleted_by/at), so add + remove are both recoverable.
                imagens: {
                    select: { created_by: true, created_at: true, deleted: true, deleted_by: true, deleted_at: true },
                },
                eventos: {
                    orderBy: { created_at: 'asc' as const },
                    select: { tipo: true, detalhe: true, created_by: true, created_at: true },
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
            if (v.deleted_at) {
                eventos.push({ tipo: 'variante_removida', detalhe: v.rotulo, usuario_id: v.deleted_by, em: v.deleted_at });
            }
            for (const pr of v.precos.slice(1)) {
                eventos.push({ tipo: 'preco_alterado', detalhe: String(Number(pr.preco_unitario)), usuario_id: pr.created_by, em: pr.created_at });
            }
            // Restocks: inventory rows are minted one per unit, so collapse each
            // burst that shares a second + author into a single "+N" event.
            // Units created with the variant itself are part of creation, not an
            // edit, so they are skipped by the same 60s window used above.
            const lotes = new Map<string, { em: Date; usuario_id: string | null; n: number }>();
            for (const u of v.unidades) {
                if (Math.abs(u.created_at.getTime() - v.created_at.getTime()) <= 60_000) continue;
                const chave = `${u.created_by}:${Math.floor(u.created_at.getTime() / 1000)}`;
                const lote = lotes.get(chave);
                if (lote) lote.n += 1;
                else lotes.set(chave, { em: u.created_at, usuario_id: u.created_by, n: 1 });
            }
            for (const lote of lotes.values()) {
                eventos.push({
                    tipo: 'estoque_adicionado',
                    detalhe: v.rotulo ? `${v.rotulo} +${lote.n}` : `+${lote.n}`,
                    usuario_id: lote.usuario_id,
                    em: lote.em,
                });
            }
        }
        for (const img of p.imagens) {
            if (img.created_at.getTime() - p.created_at.getTime() > 60_000) {
                eventos.push({ tipo: 'foto_adicionada', detalhe: null, usuario_id: img.created_by, em: img.created_at });
            }
            if (img.deleted && img.deleted_at) {
                eventos.push({ tipo: 'foto_removida', detalhe: null, usuario_id: img.deleted_by, em: img.deleted_at });
            }
        }
        // Each current link carries its own stamp (N:N) — the derived event
        // matters for links made before events were stored at creation; the
        // dedupe below folds it into the stored one otherwise.
        for (const v of p.atividades) {
            eventos.push({ tipo: 'producao_vinculada', detalhe: v.atividade.tipo, usuario_id: v.vinculado_por, em: v.vinculado_em });
        }
        if (p.aprovado_em) eventos.push({ tipo: 'aprovado', detalhe: null, usuario_id: p.aprovado_por, em: p.aprovado_em });
        // Stored audit rows (produto_evento) are the authoritative record from
        // the day the table shipped. Derived events above still matter: they
        // reconstruct everything that happened BEFORE it existed, so old
        // listings keep their history. Where both describe the same change the
        // stored row wins — same tipo within a second of a derived one is the
        // same event seen twice.
        const derivados = eventos.splice(0, eventos.length);
        const gravados: Evento[] = p.eventos.map((e) => ({
            tipo: e.tipo, detalhe: e.detalhe, usuario_id: e.created_by, em: e.created_at,
        }));
        const chave = (e: Evento) => `${e.tipo}:${Math.floor(e.em.getTime() / 1000)}`;
        const vistos = new Set(gravados.map(chave));
        eventos.push(...gravados, ...derivados.filter((d) => !vistos.has(chave(d))));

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
        unidade?: string | null;
        precoMin?: number | null;
        precoMax?: number | null;
        ordenar?: string | null;
        page?: number | null;
        pageSize?: number | null;
        vendedorSlug?: string | null;
        grupoSlug?: string | null;
        /** Prateleira de um grupo pelo id (perfil do grupo sob a lente — o grupo pode ainda não ter @). */
        grupoId?: string | null;
        forUserId?: string | null;
        /**
         * Localização pinada do comprador (device, endereço salvo ou seleção
         * manual do município). Decide se os selos de entrega local / retirada
         * no local aparecem — os dois só valem dentro da área que o vendedor
         * atende. Ausente = selos não confirmados (ver attachEntregaDisponivel).
         */
        comprador?: LocalRef | null;
        /** Filtro do topo do feed (2026-11-19): só anúncios com esta etiqueta, pelo nome (qualquer grafia). */
        etiqueta?: string | null;
        /**
         * Federação (D116): junta à lista os anúncios das feirinhas da lista
         * de confiança, com os mesmos filtros e a mesma ordem. Só o FEED geral
         * pede (as duas rotas de busca); prateleira de vendedora ou de grupo
         * nunca recebe, e o catálogo que esta feirinha publica também não —
         * senão ela repassaria adiante os anúncios das outras.
         */
        comFederados?: boolean;
    }) {
        let vendedorId: string | null = null;
        let grupoId: string | null = null;
        // Perfil pessoal (2026-10-31): os anúncios que a pessoa faz PELO GRUPO
        // só entram na prateleira dela com a autorização `perfil_mostra_grupos`;
        // sem ela, só os anúncios pessoais. O vendedor de direito do anúncio do
        // grupo é o grupo — ele mora na vitrine do grupo.
        let soPessoais = false;
        if (args.vendedorSlug) {
            const v = await prisma.usuario.findUnique({
                where: { username_slug: args.vendedorSlug },
                select: { id: true, perfil_mostra_grupos: true },
            });
            if (!v) {
                return { items: [], total: 0, page: args.page ?? 1, pageSize: args.pageSize ?? 24, ocultos_fora_da_area: 0, etiquetas: [] };
            }
            vendedorId = v.id;
            soPessoais = !v.perfil_mostra_grupos;
        }
        // Public grupo storefront: the shelf of a single grupo, by slug.
        if (args.grupoSlug) {
            const g = await prisma.grupo.findUnique({
                where: { username_slug: args.grupoSlug },
                select: { id: true },
            });
            if (!g) {
                return { items: [], total: 0, page: args.page ?? 1, pageSize: args.pageSize ?? 24, ocultos_fora_da_area: 0, etiquetas: [] };
            }
            grupoId = g.id;
        }
        if (args.grupoId) grupoId = args.grupoId;

        // Vendedor suspenso pela moderação: os anúncios dele saem da vitrine.
        const suspensos = await UsuarioSuspensaoService.bannedSellerIds();
        // D103: grupo suspenso pela moderação — os anúncios do grupo também saem.
        const gruposSuspensos = await GrupoSuspensaoService.idsSuspensos();
        // D56: vendedor/grupo que bloqueou ESTE visitante também some para ele.
        const bloqueadores = args.forUserId ? await CompraBloqueioService.bloqueadoresDe(args.forUserId) : { vendedores: [], grupos: [] };
        // D93: dono da venda com a mensalidade suspensa sai da vitrine até
        // pagar (pedidos já feitos não são tocados). Anúncio pessoal responde
        // pela pessoa; anúncio de grupo, pelo grupo.
        const semMensalidade = await MensalidadeService.suspensos();
        // Busca por texto, já no banco: qualquer título ou descrição do anúncio
        // que contenha o termo (inclusive versões antigas — o filtro exato,
        // sobre o título e a descrição ATUAIS, continua em memória logo
        // abaixo; aqui é só para o banco não devolver o que com certeza não
        // serve).
        const termo = (args.q ?? '').trim();
        const TETO_VITRINE = 500;
        const where: Prisma.ProdutoVendaWhereInput = {
                ativo: true,
                // Both semente-crioula and ordinary listings are shown in the
                // storefront (the seller chooses the type at creation).
                // A listing is "available" when at least one of its variants
                // has at least one disponivel unit. Cheap subquery via the
                // variant-tipo relation.
                unidades_tipo: { some: { deleted_at: null, ativo: true } },
                // Lens approval flow: group-branded listings only reach the
                // storefront after approval; personal listings need none.
                // Dentro de AND junto com o filtro de suspensos: dois `OR` no
                // mesmo objeto se sobrescrevem (o spread de baixo apagava este
                // sempre que havia algum vendedor suspenso).
                AND: [
                    // Só anúncio COM estoque (alguma variante não apagada com
                    // unidade disponível): é a mesma conta que tirava o anúncio
                    // da lista em memória, feita agora pelo banco. Sem isto os
                    // esgotados ocupavam lugar no teto de anúncios lidos.
                    { unidades_tipo: { some: { deleted_at: null, unidades: { some: { status: 'disponivel' } } } } },
                    ...(termo.length >= 2 ? [{ OR: [
                        { titulos: { some: { titulo: { contains: termo, mode: 'insensitive' as const } } } },
                        { descricoes: { some: { descricao: { contains: termo, mode: 'insensitive' as const } } } },
                    ] }] : []),
                    { OR: [{ grupo_vendedor_id: null }, { aprovado_em: { not: null } }] },
                    ...(suspensos.length ? [{ OR: [{ usuario_vendedor_id: null }, { usuario_vendedor_id: { notIn: suspensos } }] }] : []),
                    ...(gruposSuspensos.length ? [{ OR: [{ grupo_vendedor_id: null }, { grupo_vendedor_id: { notIn: gruposSuspensos } }] }] : []),
                    ...(bloqueadores.vendedores.length ? [{ OR: [{ grupo_vendedor_id: { not: null } }, { usuario_vendedor_id: null }, { usuario_vendedor_id: { notIn: bloqueadores.vendedores } }] }] : []),
                    ...(bloqueadores.grupos.length ? [{ OR: [{ grupo_vendedor_id: null }, { grupo_vendedor_id: { notIn: bloqueadores.grupos } }] }] : []),
                    ...(semMensalidade.usuarios.length ? [{ OR: [{ grupo_vendedor_id: { not: null } }, { usuario_vendedor_id: null }, { usuario_vendedor_id: { notIn: semMensalidade.usuarios } }] }] : []),
                    ...(semMensalidade.grupos.length ? [{ OR: [{ grupo_vendedor_id: null }, { grupo_vendedor_id: { notIn: semMensalidade.grupos } }] }] : []),
                ],
                ...(vendedorId ? { usuario_vendedor_id: vendedorId } : {}),
                ...(vendedorId && soPessoais ? { grupo_vendedor_id: null } : {}),
                ...(grupoId ? { grupo_vendedor_id: grupoId } : {}),
                ...(args.unidade
                    ? { unidades_tipo: { some: { unidade: { unidade: args.unidade }, deleted_at: null } } }
                    : {}),
        };
        const rowsAll = await prisma.produtoVenda.findMany({
            where,
            orderBy: [{ destaque: 'desc' }, { created_at: 'desc' }],
            take: TETO_VITRINE,
            select: listingSelect,
        });
        // O teto deixou de ser silencioso: se há mais anúncios com estoque do
        // que o teto, fica registrado (é o sinal de que chegou a hora de
        // paginar a vitrine no banco — ver PENDENCIAS_FUNDAMENTOS).
        if (rowsAll.length === TETO_VITRINE) {
            const existentes = await prisma.produtoVenda.count({ where });
            if (existentes > TETO_VITRINE) {
                console.warn(`[Vitrine] ${existentes} anúncios com estoque para este filtro; só os ${TETO_VITRINE} mais recentes foram considerados`);
            }
        }

        // Horário dos pedidos: a listing is only shown while its seller's order
        // window (weekdays + hours, São Paulo) contains the current moment.
        // Group-branded listings follow the grupo's window, personal ones the
        // user's; sellers with no window set are always open.
        const janelas = await fetchJanelasPedidos(
            rowsAll.filter((r) => !r.grupo_vendedor_id).map((r) => r.usuario_vendedor_id),
            rowsAll.map((r) => r.grupo_vendedor_id),
        );
        const agora = horaAtualBrasil();
        const hoje = diaAtualBrasil();
        // D48: grupo com repasse atrasado sai da vitrine inteiro (o checkout
        // recusa também — isto evita o comprador só descobrir na hora de pagar).
        const gruposAtrasados = await GrupoRepasseService.gruposEmAtraso(rowsAll.map((r) => r.grupo_vendedor_id));
        const rows = rowsAll.filter((r) => {
            if (r.grupo_vendedor_id && gruposAtrasados.has(r.grupo_vendedor_id)) return false;
            const janela = r.grupo_vendedor_id
                ? janelas.grupos.get(r.grupo_vendedor_id)
                : (r.usuario_vendedor_id ? janelas.usuarios.get(r.usuario_vendedor_id) : null);
            return dentroDaJanela(janela, agora, hoje);
        });

        const counts = await countDisponivelPerTipo(
            rows.flatMap((r) => r.unidades_tipo.map((t) => t.id)),
        );
        const map = await fetchUserProfiles(rows.map((r) => r.usuario_vendedor_id));
        const grupos = await fetchGrupoRefs(rows.map((r) => r.grupo_vendedor_id));
        let items = rows.map((r) => summarize(r, map, counts, grupos));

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

        if (args.comFederados && !vendedorId && !grupoId) {
            let deFora = await AnuncioFederadoService.paraOFeed(args.comprador ?? null);
            if (args.unidade) deFora = deFora.filter((p) => p.unidade === args.unidade);
            if (q.length >= 2) {
                deFora = deFora.filter((p) => p.titulo.toLowerCase().includes(q) || (p.descricao ?? '').toLowerCase().includes(q));
            }
            if (args.precoMin != null) deFora = deFora.filter((p) => (p.preco_min ?? 0) >= args.precoMin!);
            if (args.precoMax != null) deFora = deFora.filter((p) => (p.preco_min ?? Infinity) <= args.precoMax!);
            // Os de fora entram como itens do feed; o que só existe nos de
            // casa (variantes, estoque, avaliação) eles simplesmente não têm.
            if (deFora.length) items = AnuncioFederadoService.mesclar(items, deFora) as unknown as typeof items;
        }
        const ehDeFora = (i: unknown): boolean => !!(i as { federado?: unknown }).federado;

        if (args.ordenar === 'preco_asc') items.sort((a, b) => (a.preco_min ?? Infinity) - (b.preco_min ?? Infinity));
        else if (args.ordenar === 'preco_desc') items.sort((a, b) => (b.preco_min ?? -1) - (a.preco_min ?? -1));

        // Área atendida: com o pin do comprador, um anúncio que NENHUM método
        // alcança (nem entrega local, nem retirada, nem Correios) sai da
        // vitrine — vê-lo só levaria a um carrinho que o checkout recusa em
        // `itens_sem_entrega`. Entrega local e retirada valem na mesma área
        // (município de origem + cidades declaradas), então quem está em outra
        // cidade não vê os anúncios que só existem presencialmente.
        //
        // Roda ANTES da paginação: é o que mantém `total` e o número de páginas
        // coerentes com o que a vitrine de fato exibe. Custa as mesmas queries
        // — fetchEntregaConfigs é batch por dono, não por anúncio.
        // Os de fora já chegam com os selos calculados pela mesma regra.
        await attachEntregaDisponivel(items.filter((i) => !ehDeFora(i)), args.comprador ?? null);
        let ocultos_fora_da_area = 0;
        if (municipioResolvivel(args.comprador)) {
            const visiveis = items.filter(alcancaComprador);
            ocultos_fora_da_area = items.length - visiveis.length;
            items = visiveis;
        }

        // Etiquetas do feed (2026-11-19): os botões do topo. Contadas sobre o
        // que ESTE comprador de fato vê (depois de busca, preço e área) e ANTES
        // do filtro de etiqueta — escolher uma não faz as outras sumirem.
        const todasEtiquetas = etiquetasDaFeira(items.map((i) => (i.tags ?? []).map((t) => t.nome)), Number.MAX_SAFE_INTEGER);
        const etiquetas = todasEtiquetas.slice(0, 20);
        const etiquetaChave = chaveDeJuncao(args.etiqueta ?? '');
        // 2026-11-28: a etiqueta escolhida pode ter vindo de um toque no card e
        // não estar entre as 20 mais usadas — entra na lista mesmo assim, senão
        // a tela não acha o botão dela e desfaz o filtro.
        const escolhida = etiquetaChave ? todasEtiquetas.find((e) => e.chave === etiquetaChave) : undefined;
        if (escolhida && !etiquetas.includes(escolhida)) etiquetas.push(escolhida);
        if (etiquetaChave) items = items.filter((i) => (i.tags ?? []).some((t) => chaveDeJuncao(t.nome) === etiquetaChave));

        const total = items.length;
        const page = Math.max(1, args.page ?? 1);
        const pageSize = Math.min(Math.max(args.pageSize ?? 24, 1), 60);
        const start = (page - 1) * pageSize;
        const pageItems = items.slice(start, start + pageSize);
        // Avaliação, contato e "minha nota" são dos anúncios de casa.
        const daCasaNaPagina = pageItems.filter((i) => !ehDeFora(i));
        await attachVendedorRatings(daCasaNaPagina);
        await attachContatoWhatsapp(daCasaNaPagina);
        await attachMinhaNota(daCasaNaPagina, args.forUserId ?? null);
        // `etiqueta_chave`: a chave de junção do filtro pedido — o app marca o
        // botão por ela (o toque num card manda o nome como foi escrito).
        return { items: pageItems, total, page, pageSize, ocultos_fora_da_area, etiquetas, etiqueta_chave: etiquetaChave || null };
    }

    /**
     * A página do anúncio para quem visita (link direto, F9 — 2026-11-25): a
     * vitrine já escondia o anúncio de vendedor suspenso pela moderação, mas o
     * link compartilhado continuava abrindo. Aqui ele some como o apagado.
     */
    static async getParaVisitante(id: string, forUserId: string | null = null, comprador: LocalRef | null = null) {
        const dono = await prisma.produtoVenda.findUnique({ where: { id }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true } });
        if (dono && (await UsuarioSuspensaoService.estaSuspenso(dono.usuario_vendedor_id))) throw new NotFoundError('Produto');
        // D103: o mesmo para anúncio de grupo suspenso.
        if (dono && (await GrupoSuspensaoService.estaSuspenso(dono.grupo_vendedor_id))) throw new NotFoundError('Produto');
        return this.getById(id, forUserId, comprador);
    }

    static async getById(id: string, forUserId: string | null = null, comprador: LocalRef | null = null) {
        const row = await prisma.produtoVenda.findUnique({ where: { id }, select: listingSelect });
        if (!row) throw new NotFoundError('Produto');
        const item = await toSummary(row, forUserId, comprador);
        // Disponibilidade AGORA, para a página do produto (links de "Compras
        // feitas" podem apontar para anúncios pausados/fora do horário — a
        // página mostra o status e trava o carrinho em vez de sumir):
        //   fora_da_janela  : vendedor fora do horário de pedidos
        //   aprovacao_pendente: anúncio de grupo ainda sem aprovação
        const janelas = await fetchJanelasPedidos(
            row.grupo_vendedor_id ? [] : [row.usuario_vendedor_id],
            [row.grupo_vendedor_id],
        );
        const janela = row.grupo_vendedor_id
            ? janelas.grupos.get(row.grupo_vendedor_id)
            : (row.usuario_vendedor_id ? janelas.usuarios.get(row.usuario_vendedor_id) : null);
        item.fora_da_janela = !dentroDaJanela(janela, horaAtualBrasil(), diaAtualBrasil());
        item.aprovacao_pendente = !!row.grupo_vendedor_id && !row.aprovado_em;
        return item;
    }

    /**
     * Gate for every mutation on a listing.
     *
     * Personal listing: only its seller may touch it. Grupo-branded listing:
     * managed COLLECTIVELY — any member holding the grupo's `produtos /
     * gerenciar` grant qualifies, regardless of who happened to list it. That
     * mirrors ResourceAuthService.canManageRow's rule for grupo-owned plantas,
     * and closes the gap this used to have: `create` is lens-aware (the
     * controller resolves a grupoId and stamps grupo_vendedor_id), but the
     * mutations compared only `usuario_vendedor_id`, so a co-member editing the
     * grupo's own anúncio — or adding a photo to it — got a 403.
     *
     * `usuario_vendedor_id` stays the seller of record for order handling and
     * audit; it just no longer doubles as the permission check.
     */
    /** Público desde 2026-10-16: a produção criada a partir do anúncio (ProducaoDoAnuncioService) confere o mesmo direito. */
    /**
     * Troca só o "de quem é" de um anúncio do grupo (2026-10-23): aponta uma
     * pessoa do grupo (o quinhão e o repasse das próximas vendas seguem ela)
     * ou devolve ao grupo (`do_grupo`, sem produtor, sem repasse). Diferente
     * do `update`, NÃO manda o anúncio de volta à fila de aprovação — o que o
     * grupo aprovou (o conteúdo público) não mudou. Mesma porta do update:
     * `produtos / gerenciar` no grupo do anúncio. Vendas passadas não mudam
     * (split congelado).
     */
    /** Etiquetas do anúncio (2026-10-26): substitui o conjunto. Quem gerencia o anúncio. */
    static async setTags(id: string, userId: string, tags: unknown) {
        await this.assertCanManage(id, userId);
        return TagProdutoService.definirDoAnuncio(id, tags, userId);
    }

    static async setResponsavel(id: string, userId: string, input: { responsavel_pessoa_id?: string | null; do_grupo?: boolean }) {
        const { grupoVendedorId } = await this.assertCanManage(id, userId);
        if (!grupoVendedorId) throw new ValidationError('Só anúncio de grupo tem responsável');
        const antes = await prisma.produtoVenda.findUnique({ where: { id }, select: { responsavel_pessoa_id: true, do_grupo: true, usuario_vendedor_id: true } });
        if (!antes) throw new NotFoundError('Produto');
        let doGrupo: boolean;
        let responsavel: string | null;
        if (input.do_grupo === true) {
            doGrupo = true; responsavel = null;
        } else {
            doGrupo = false;
            responsavel = await GrupoPessoaService.resolverResponsavel(grupoVendedorId, input.responsavel_pessoa_id ?? null);
            if (responsavel) {
                // 2026-10-26: escolhida à mão, precisa estar marcada como produtora.
                await GrupoPessoaService.exigirProdutoraAutorizada(grupoVendedorId, responsavel);
            } else {
                // Sem pessoa: quem publicou, SE for produtora marcada; senão o
                // anúncio fica do grupo (2026-10-26 — antes caía em quem publicou
                // mesmo sem a marca, e a gestora virava dona sem querer).
                const dona = antes.usuario_vendedor_id ? await GrupoPessoaService.pessoaIdDoUsuario(grupoVendedorId, antes.usuario_vendedor_id) : null;
                if (dona && (await GrupoPessoaService.ehProdutoraAutorizada(grupoVendedorId, dona))) responsavel = dona;
                else { doGrupo = true; responsavel = null; }
            }
        }
        const mudou = doGrupo !== antes.do_grupo || responsavel !== (antes.responsavel_pessoa_id ?? null);
        if (mudou) {
            await prisma.$transaction(async (tx) => {
                await tx.produtoVenda.update({ where: { id }, data: { do_grupo: doGrupo, responsavel_pessoa_id: responsavel, updated_at: new Date() } });
                await this.registrarResponsavel(tx, id, responsavel, 'edicao', userId);
            });
        }
        const row = await prisma.produtoVenda.findUnique({ where: { id }, select: { do_grupo: true, responsavel: { select: responsavelEmbedSelect } } });
        return { id, do_grupo: row?.do_grupo ?? doGrupo, responsavel: toResponsavelEmbed(row?.responsavel ?? null) };
    }

    static async assertCanManage(id: string, userId: string): Promise<{ grupoVendedorId: string | null }> {
        const row = await prisma.produtoVenda.findUnique({
            where: { id },
            select: { usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        if (!row) throw new NotFoundError('Produto');
        if (row.grupo_vendedor_id) {
            if (await GrupoAuthService.hasGrupoGrant(userId, row.grupo_vendedor_id, 'produtos', 'gerenciar')) {
                return { grupoVendedorId: row.grupo_vendedor_id };
            }
            throw new ForbiddenError('Você não tem permissão para gerenciar os anúncios deste grupo');
        }
        if (row.usuario_vendedor_id !== userId) throw new ForbiddenError('Você não é o vendedor deste produto');
        return { grupoVendedorId: null };
    }

    /**
     * Any edit to a grupo-branded listing sends it back to the approval queue:
     * what the grupo signed off on is no longer what would be public. Personal
     * listings have no approval flow, so this is a no-op for them.
     *
     * Clears the REJECTION stamp for the same reason, and this is the seller's
     * only way back: a reprovado listing is out of the queue until an edit puts
     * it back, so "fix what they complained about and resubmit" is just "edit".
     *
     * Applies to the approver's own edits too — the stamp records "this exact
     * content was approved", so an edit invalidates it regardless of who made
     * it. Note this OVERWRITES the previous aprovado_por/em, which is the only
     * record that the listing was ever approved; see the note in `historico`.
     */
    private static aprovacaoResetPatch(grupoVendedorId: string | null): Record<string, unknown> {
        return grupoVendedorId
            ? { aprovado_em: null, aprovado_por: null, reprovado_em: null, reprovado_por: null, reprovado_motivo: null }
            : {};
    }

    /**
     * Append one audit row. `db` accepts a transaction client so the event
     * commits atomically with the change it describes — an event for a rolled
     * back edit would be worse than no event at all.
     */
    private static async registrarEvento(
        db: { produtoEvento: { create: (a: any) => Promise<unknown> } },
        produtoId: string,
        tipo: string,
        usuarioId: string | null,
        detalhe: string | null = null,
    ): Promise<void> {
        await db.produtoEvento.create({
            data: { produto_id: produtoId, tipo, detalhe, created_by: usuarioId },
        });
    }

    /**
     * D42: grava uma linha em `produto_venda_responsavel_historico` (pessoa,
     * nome na época, origem, quem registrou) e o evento correspondente no
     * histórico do anúncio. `pessoaId` null = passou a ser "do grupo".
     */
    private static async registrarResponsavel(
        tx: Prisma.TransactionClient,
        produtoId: string,
        pessoaId: string | null,
        origem: 'criacao' | 'herdado' | 'edicao',
        usuarioId: string,
    ): Promise<void> {
        const pessoa = pessoaId
            ? await tx.grupoPessoa.findUnique({ where: { id: pessoaId }, select: { nome: true, usuario: { select: userProfileSelect } } })
            : null;
        const nome = pessoa ? (toUserProfile(pessoa.usuario)?.nome ?? pessoa.nome) : null;
        await tx.produtoVendaResponsavelHistorico.create({
            data: { produto_id: produtoId, responsavel_pessoa_id: pessoaId, pessoa_nome: nome, origem, registrado_por: usuarioId },
        });
        // Na criação, "do grupo" é o estado inicial e não merece evento; só
        // vale registrar quando alguém foi apontada ou quando houve troca.
        if (origem === 'edicao') {
            await this.registrarEvento(tx, produtoId, 'responsavel_alterado', usuarioId, nome ?? 'Do grupo');
        } else if (pessoaId) {
            await this.registrarEvento(tx, produtoId, origem === 'herdado' ? 'responsavel_herdado' : 'responsavel_definido', usuarioId, nome);
        }
    }

    /**
     * Trilha do "de quem é" de um anúncio do grupo, da mais recente para a
     * mais antiga. Mesma porta do `historico`: quem publicou ou quem a lente
     * (`produtos / visualizar`) autorizou para o grupo do anúncio.
     */
    static async responsavelHistorico(userId: string, produtoId: string, grupoAutorizado: string | null) {
        const p = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: { usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        if (!p) throw new NotFoundError('Anúncio');
        const isOwner = p.usuario_vendedor_id === userId;
        const isGroupReader = p.grupo_vendedor_id != null && p.grupo_vendedor_id === grupoAutorizado;
        if (!isOwner && !isGroupReader) throw new ForbiddenError('Você não tem acesso ao histórico deste anúncio');
        const rows = await prisma.produtoVendaResponsavelHistorico.findMany({
            where: { produto_id: produtoId },
            orderBy: { registrado_em: 'desc' },
            select: {
                id: true, responsavel_pessoa_id: true, pessoa_nome: true, origem: true, registrado_em: true,
                pessoa: { select: responsavelEmbedSelect },
                registrador: { select: userProfileSelect },
            },
        });
        return rows.map((r) => ({
            id: r.id,
            origem: r.origem as 'criacao' | 'herdado' | 'edicao',
            registrado_em: r.registrado_em,
            // Nome da época, com a pessoa atual embutida quando a linha ainda existe.
            pessoa_nome: r.pessoa_nome,
            responsavel: toResponsavelEmbed(r.pessoa),
            registrado_por: toUserProfile(r.registrador),
        }));
    }

    /** Standalone form of the reset, for edit paths that own no other patch. */
    private static async aplicarResetAprovacao(produtoId: string, grupoVendedorId: string | null): Promise<void> {
        if (!grupoVendedorId) return;
        await prisma.produtoVenda.update({
            where: { id: produtoId },
            data: {
                aprovado_em: null, aprovado_por: null,
                reprovado_em: null, reprovado_por: null, reprovado_motivo: null,
                updated_at: new Date(),
            },
        });
    }

    /**
     * Validate that the seller manages the linked atividade and promote it to
     * public so buyers viewing the listing can open the record
     * (ResourceAuthService.canView only grants non-owners access to public).
     * Reuses AtividadeService.setVisibility, which asserts ownership
     * (ForbiddenError if the record isn't the seller's), writes the visibility
     * audit row, and is idempotent when already public.
     */
    /**
     * Vincula produções ao anúncio: cada uma precisa ser do MESMO dono da venda
     * (2026-10-26) — anúncio do grupo só vincula produção daquele grupo;
     * anúncio pessoal só produção pessoal (fora de grupo). A lista da tela já
     * vem particionada pela lente; aqui é a trava de verdade. Depois, promove
     * os registros a públicos (o comprador pode abri-los).
     */
    private static async linkProvenance(userId: string, atividadeIds: string[], grupoId: string | null, jaVinculadas: string[] = []): Promise<void> {
        if (atividadeIds.length) {
            const rows = await prisma.atividade.findMany({
                where: { id: { in: atividadeIds }, deleted: false },
                select: {
                    id: true, grupo_id: true,
                    imagens: { where: { deleted: false }, take: 1, select: { id: true } },
                    produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
                },
            });
            if (rows.length !== atividadeIds.length) throw new NotFoundError('Atividade');
            const fora = rows.filter((a) => (a.grupo_id ?? null) !== (grupoId ?? null));
            if (fora.length) {
                throw new ValidationError(
                    grupoId
                        ? 'Só produções deste grupo podem ser vinculadas a um anúncio do grupo'
                        : 'Só produções suas, fora de grupo, podem ser vinculadas a um anúncio pessoal',
                );
            }
            // 2026-11-29: produção sem foto não entra na vitrine — o slide
            // "Clique para ver a produção" do anúncio ficaria vazio. Vale para
            // cada vínculo NOVO; as que o anúncio já tinha não travam a edição
            // (perder a última foto desfaz o vínculo — ver
            // `desvincularProducaoSemFoto`).
            const isentas = new Set(jaVinculadas);
            const semFoto = rows.find((a) => !isentas.has(a.id) && a.imagens.length === 0);
            if (semFoto) {
                const nome = semFoto.produto_artesanal?.produto_nomes[0]?.nome?.trim();
                throw new ValidationError(
                    `A produção${nome ? ` “${nome}”` : ''} está sem foto e não pode ser vinculada ao anúncio. Adicione uma foto dos produtos nela primeiro.`,
                );
            }
        }
        for (const id of atividadeIds) await AtividadeService.setVisibility(id, userId, 'public');
    }

    /**
     * Produção que ficou sem foto sai da vitrine (2026-11-29): chamada depois
     * de uma foto ser removida da produção. Se não sobrou nenhuma, desfaz o
     * vínculo com TODO anúncio em que ela estava e grava o evento
     * `producao_desvinculada` no histórico de cada um. Devolve os anúncios
     * afetados (id + título) para a tela avisar; lista vazia = nada mudou.
     *
     * Não mexe na aprovação do anúncio de grupo: só tira conteúdo, não põe
     * nada novo para a gestão conferir. A visibilidade da produção continua
     * pública, como em qualquer desvínculo.
     */
    static async desvincularProducaoSemFoto(atividadeId: string, userId: string): Promise<{ id: string; titulo: string | null }[]> {
        const fotos = await prisma.atividadeImagem.count({ where: { atividade_id: atividadeId, deleted: false } });
        if (fotos > 0) return [];
        return prisma.$transaction(async (tx) => {
            const vinculos = await tx.produtoVendaAtividade.findMany({
                where: { atividade_id: atividadeId },
                select: {
                    produto_id: true,
                    atividade: { select: { tipo: true } },
                    produto: { select: { excluido_em: true, titulos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { titulo: true } } } },
                },
            });
            if (!vinculos.length) return [];
            await tx.produtoVendaAtividade.deleteMany({ where: { atividade_id: atividadeId } });
            for (const v of vinculos) {
                await this.registrarEvento(tx, v.produto_id, 'producao_desvinculada', userId, `${v.atividade.tipo} — ficou sem foto`);
            }
            return vinculos
                .filter((v) => !v.produto.excluido_em)
                .map((v) => ({ id: v.produto_id, titulo: v.produto.titulos[0]?.titulo ?? null }));
        });
    }

    /**
     * Proveniência N:N (2026-09-06): `atividade_ids` é o conjunto completo;
     * `atividade_id` (legado, um só) ainda é aceito — null limpa. `undefined`
     * (nenhum dos dois) = não mexer. Sem repetidos, sem vazios.
     */
    private static atividadeIdsDe(input: { atividade_ids?: string[] | null; atividade_id?: string | null }): string[] | undefined {
        if (input.atividade_ids !== undefined) {
            if (input.atividade_ids === null) return [];
            if (!Array.isArray(input.atividade_ids)) throw new ValidationError('atividade_ids deve ser uma lista');
            return [...new Set(input.atividade_ids.filter((x): x is string => typeof x === 'string' && x.length > 0))];
        }
        if (input.atividade_id !== undefined) return input.atividade_id ? [input.atividade_id] : [];
        return undefined;
    }

    /**
     * D42: responsável herdado da proveniência (atividade → planta ou
     * produto artesanal). Só faz sentido sob a lente.
     */
    /**
     * "De quem é" quando o formulário não escolheu ninguém ("Automático"):
     * a dona da planta/produto da produção vinculada; sem produção com dona,
     * a pessoa do grupo de quem está anunciando. Antes (até 2026-10-20) caía
     * em "do grupo", e a farinha que a Maria anunciou aparecia como do grupo
     * nas Finanças. Todo anúncio tem quem o produziu; "do grupo" não existe
     * para anúncio (só para planta, produto artesanal e lançamento).
     */
    private static async responsavelHerdado(grupoId: string | null, atividadeIds: string[], anuncianteId: string): Promise<string | null> {
        if (!grupoId) return null;
        return (await this.responsavelDaProducao(grupoId, atividadeIds))
            ?? (await GrupoPessoaService.pessoaIdsDoUsuario(grupoId, anuncianteId))[0]
            ?? null;
    }

    private static async responsavelDaProducao(grupoId: string, atividadeIds: string[]): Promise<string | null> {
        if (atividadeIds.length === 0) return null;
        const sel = { produto_artesanal: { select: { responsavel_pessoa_id: true } } } as const;
        const de = (x: { produto_artesanal: { responsavel_pessoa_id: string | null } | null } | null | undefined) =>
            x?.produto_artesanal?.responsavel_pessoa_id ?? null;
        // Várias atividades: vale a primeira (na ordem escolhida) que tenha dona.
        for (const atividadeId of atividadeIds) {
            const a = await prisma.atividade.findUnique({
                where: { id: atividadeId },
                select: { grupo_id: true, ...sel },
            });
            if (!a || a.grupo_id !== grupoId) continue;
            const id = de(a);
            if (!id) continue;
            const ativa = await prisma.grupoPessoa.findFirst({ where: { id, grupo_id: grupoId, deleted_at: null }, select: { id: true } });
            if (ativa) return id;
        }
        return null;
    }

    /**
     * Update a listing — title/desc append history rows; ativo/destaque patch
     * in place; variants are mutated through `unidades_tipo_patch` (each entry
     * is one variant to create/update by id).
     */
    /**
     * D80 (2026-11-01): produto de origem animal (queijo, leite, carne, ovos,
     * mel, embutidos…) só se anuncia com o registro da inspeção sanitária —
     * SIM, SIE, SIF ou o selo ARTE (Lei 13.680/2018). A plataforma não
     * inspeciona: guarda a declaração e a mostra no anúncio; quem declara
     * errado responde por isso. Sem origem animal o registro é descartado.
     */
    static registroSanitarioDe(origemAnimal: boolean, registro: unknown): string | null {
        const limpo = typeof registro === 'string' ? registro.trim() : '';
        if (!origemAnimal) return null;
        if (limpo.length < 3) {
            throw new ValidationError('Produto de origem animal exige o registro da inspeção sanitária (SIM, SIE, SIF ou selo ARTE) — informe o número');
        }
        return limpo.slice(0, 80);
    }

    /**
     * O anúncio foi tirado do ar pela MODERAÇÃO e ainda não foi devolvido?
     * (A01-1, revisão de 2026-12-21.) A retirada grava `ativo: false` e o
     * evento `retirado_moderacao`; antes, nada lia esse evento, e a dona
     * religava o anúncio com um PUT {ativo: true}. Vale o evento mais recente
     * entre "retirado" e "devolvido".
     */
    static async retiradoPelaModeracao(produtoId: string): Promise<boolean> {
        const ultimo = await prisma.produtoEvento.findFirst({
            where: { produto_id: produtoId, tipo: { in: ['retirado_moderacao', 'devolvido_moderacao'] } },
            orderBy: { created_at: 'desc' },
            select: { tipo: true },
        });
        return ultimo?.tipo === 'retirado_moderacao';
    }

    /** Trava de quem quer pôr o anúncio à venda (ligar ou aprovar). */
    private static async exigirPodeIrAoAr(produtoId: string): Promise<void> {
        const row = await prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { excluido_em: true, usuario_vendedor_id: true, grupo_vendedor_id: true } });
        if (!row) throw new NotFoundError('Produto');
        // Lixeira: só "restaurar" tira de lá (e devolve pausado).
        if (row.excluido_em) throw new ValidationError('Este anúncio está na lixeira. Restaure-o antes de colocá-lo à venda.');
        if (await this.retiradoPelaModeracao(produtoId)) {
            throw new ForbiddenError('Este anúncio foi retirado pela moderação e não pode ser reativado. Fale com a moderação.');
        }
        // A01-5: a autorização de venda tem de estar valendo AGORA, não só no
        // dia em que o anúncio nasceu (uma revogação pausa os anúncios; sem
        // isto, religar desfazia a revogação).
        if (VendedorAutorizacaoService.aprovacaoExigida()) {
            const autorizado = row.grupo_vendedor_id
                ? await GrupoVendedorAutorizacaoService.isApproved(row.grupo_vendedor_id)
                : !!row.usuario_vendedor_id && (await VendedorAutorizacaoService.isApproved(row.usuario_vendedor_id));
            if (!autorizado) throw new ForbiddenError('A autorização de venda não está aprovada; o anúncio não pode ir ao ar.');
        }
    }

    /** Moderação devolve o anúncio à dona: ele continua pausado, mas ela pode religar. */
    static async devolverPelaModeracao(produtoId: string, moderadorId: string, motivo: string | null) {
        const produto = await prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { id: true } });
        if (!produto) throw new NotFoundError('Produto');
        if (!(await this.retiradoPelaModeracao(produtoId))) throw new ValidationError('Este anúncio não está retirado pela moderação');
        await this.registrarEvento(prisma, produtoId, 'devolvido_moderacao', moderadorId, (motivo ?? '').trim() || null);
        return { ok: true };
    }

    static async update(id: string, userId: string, input: UpdateProdutoInput) {
        const { grupoVendedorId } = await this.assertCanManage(id, userId);
        if (input.ativo === true) await this.exigirPodeIrAoAr(id);
        // D42: responsável só em anúncio do grupo; pessoa do grupo do anúncio.
        // Limpar (null) não deixa o anúncio "do grupo": volta para quem o
        // publicou (2026-10-20) — todo anúncio tem quem o produziu.
        // 2026-10-20: `do_grupo: true` → anúncio DO GRUPO (sem produtor; a venda
        // não gera repasse). Apontar uma pessoa desfaz isso.
        if (input.do_grupo !== undefined && typeof input.do_grupo !== 'boolean') throw new ValidationError('do_grupo inválido');
        if (input.do_grupo === true && !grupoVendedorId) throw new ValidationError('Só anúncio de grupo pode ser do grupo');
        let doGrupoPatch: boolean | undefined = grupoVendedorId && input.do_grupo !== undefined ? input.do_grupo : undefined;
        let responsavelPatch = doGrupoPatch === true
            ? null
            : input.responsavel_pessoa_id !== undefined
                ? await GrupoPessoaService.resolverResponsavel(grupoVendedorId ?? null, input.responsavel_pessoa_id)
                : undefined;
        if (responsavelPatch && grupoVendedorId) {
            doGrupoPatch = false;
            // 2026-10-26: escolhida à mão, precisa estar marcada como produtora.
            await GrupoPessoaService.exigirProdutoraAutorizada(grupoVendedorId, responsavelPatch);
        }
        if (responsavelPatch === null && grupoVendedorId && doGrupoPatch !== true) {
            // Sem pessoa: quem publicou, SE for produtora marcada; senão fica do
            // grupo (2026-10-26 — era aqui que a gestora virava dona sem querer).
            const dono = await prisma.produtoVenda.findUnique({ where: { id }, select: { usuario_vendedor_id: true } });
            const pessoa = dono?.usuario_vendedor_id
                ? await GrupoPessoaService.pessoaIdDoUsuario(grupoVendedorId, dono.usuario_vendedor_id)
                : null;
            if (pessoa && (await GrupoPessoaService.ehProdutoraAutorizada(grupoVendedorId, pessoa))) { doGrupoPatch = false; responsavelPatch = pessoa; }
            else { doGrupoPatch = true; responsavelPatch = null; }
        }

        // Provenance links (N:N) — `undefined` leaves them untouched; a list is
        // the complete new set (added ones get promoted to public, removed ones
        // just lose the link). Validate + promote outside the transaction
        // (setVisibility owns its own).
        const atividadeIdsNovos = this.atividadeIdsDe(input);
        if (atividadeIdsNovos !== undefined) {
            // As que o anúncio já tinha não passam de novo pela trava da foto.
            const jaVinculadas = await prisma.produtoVendaAtividade.findMany({ where: { produto_id: id }, select: { atividade_id: true } });
            await this.linkProvenance(userId, atividadeIdsNovos, grupoVendedorId, jaVinculadas.map((v) => v.atividade_id));
        }

        // Pre-edit snapshot: in-place patches (ativo/destaque, variant fields,
        // unlinking a produção) overwrite the old value, so the only chance to
        // record what changed is before the write.
        const antes = await prisma.produtoVenda.findUnique({
            where: { id },
            select: {
                ativo: true, destaque: true, aprovado_em: true,
                responsavel_pessoa_id: true, do_grupo: true,
                atividades: { select: { atividade_id: true } },
                enviavel_correios: true, peso_gramas: true, perecivel: true,
                origem_animal: true, registro_sanitario: true,
            },
        });

        // "Perecível" decide dois direitos de pedidos JÁ FEITOS: o
        // arrependimento do comprador (CDC art. 49 não alcança perecíveis) e a
        // data em que o repasse é liberado (na hora × entrega + 7 dias). As
        // duas contas leem a marca do anúncio, então mudá-la com pedido em
        // andamento reescreveria a regra de uma venda já fechada — marcar
        // "perecível" depois de vender tirava a desistência do comprador e
        // liberava o dinheiro no ato. Só muda quando não há pedido aberto nem
        // janela de arrependimento correndo.
        if (input.perecivel != null && antes && input.perecivel !== antes.perecivel) {
            const emAndamento = await prisma.compraProduto.count({
                where: {
                    post_id: id,
                    compra: {
                        OR: [
                            { status: { in: ['pending', 'pago', 'separado', 'conferido', 'devolucao_solicitada'] } },
                            { status: 'entregue', liberacao_prevista: { gt: new Date() } },
                        ],
                    },
                },
            });
            if (emAndamento > 0) {
                throw new ValidationError('Não dá para mudar "perecível" enquanto há pedido em andamento deste anúncio (ou dentro dos 7 dias de arrependimento). Tente de novo quando os pedidos estiverem concluídos.');
            }
        }

        // Correios exige peso declarado: o frete é cotado pelo peso, e sem
        // declaração o cálculo cai no default de 500 g — um pacote de 3 kg
        // cotado como meio quilo sai do bolso de quem posta. Vale o estado
        // FINAL do anúncio (patch sobre o snapshot), pegando tanto ligar o
        // envio sem peso quanto limpar o peso de um anúncio já enviável.
        const enviavelFinal = input.enviavel_correios != null ? input.enviavel_correios : (antes?.enviavel_correios ?? false);
        const pesoFinal = input.peso_gramas !== undefined ? input.peso_gramas : (antes?.peso_gramas ?? null);
        if (enviavelFinal && !pesoFinal) {
            throw new ValidationError('Para envio pelos Correios, informe o peso do produto (em gramas) — o frete é calculado por ele');
        }
        // D80: mesmo critério do estado final para origem animal × registro.
        const origemAnimalFinal = input.origem_animal != null ? input.origem_animal : (antes?.origem_animal ?? false);
        const registroFinal = input.registro_sanitario !== undefined ? input.registro_sanitario : (antes?.registro_sanitario ?? null);
        const registroSanitarioPatch = (input.origem_animal != null || input.registro_sanitario !== undefined)
            ? this.registroSanitarioDe(origemAnimalFinal, registroFinal)
            : undefined;

        await prisma.$transaction(async (tx) => {
            if (input.titulo != null && input.titulo.trim()) {
                await tx.produtoTitulo.create({
                    data: { produto_id: id, titulo: input.titulo.trim(), created_by: userId },
                });
                await this.registrarEvento(tx, id, 'titulo_alterado', userId, input.titulo.trim());
            }
            if (input.descricao != null) {
                await tx.produtoDescricao.create({
                    data: { produto_id: id, descricao: input.descricao.trim(), created_by: userId },
                });
                await this.registrarEvento(tx, id, 'descricao_alterada', userId);
            }
            const patch: Record<string, unknown> = { updated_at: new Date() };
            if (input.ativo != null) patch.ativo = input.ativo;
            if (input.destaque != null) patch.destaque = input.destaque;
            if (input.origem_animal != null) patch.origem_animal = input.origem_animal;
            if (registroSanitarioPatch !== undefined) patch.registro_sanitario = registroSanitarioPatch;
            if (responsavelPatch !== undefined) patch.responsavel_pessoa_id = responsavelPatch;
            if (doGrupoPatch !== undefined) patch.do_grupo = doGrupoPatch;
            // Frete — undefined deixa como está; null limpa peso/dimensões.
            if (input.enviavel_correios != null) patch.enviavel_correios = input.enviavel_correios;
            if (input.perecivel != null) patch.perecivel = input.perecivel;
            if (input.peso_gramas !== undefined) patch.peso_gramas = input.peso_gramas;
            if (input.altura_cm !== undefined) patch.altura_cm = input.altura_cm;
            if (input.largura_cm !== undefined) patch.largura_cm = input.largura_cm;
            if (input.comprimento_cm !== undefined) patch.comprimento_cm = input.comprimento_cm;
            // Grupo listing edited → back to the approval queue.
            Object.assign(patch, this.aprovacaoResetPatch(grupoVendedorId));
            await tx.produtoVenda.update({ where: { id }, data: patch });

            // ── Audit the changes that leave no trace in the row itself ──────
            if (input.ativo != null && antes && input.ativo !== antes.ativo) {
                await this.registrarEvento(tx, id, input.ativo ? 'ativado' : 'desativado', userId);
            }
            if (input.destaque != null && antes && input.destaque !== antes.destaque) {
                await this.registrarEvento(tx, id, input.destaque ? 'destacado' : 'destaque_removido', userId);
            }
            // Provenance diff (N:N): one row + one event per link added or
            // removed. The row carries the link stamp; the unlink only lives here.
            if (atividadeIdsNovos !== undefined && antes) {
                const velhos = new Set(antes.atividades.map((v) => v.atividade_id));
                const novos = new Set(atividadeIdsNovos);
                const adicionados = atividadeIdsNovos.filter((x) => !velhos.has(x));
                const removidos = [...velhos].filter((x) => !novos.has(x));
                if (removidos.length) {
                    await tx.produtoVendaAtividade.deleteMany({ where: { produto_id: id, atividade_id: { in: removidos } } });
                }
                if (adicionados.length) {
                    await tx.produtoVendaAtividade.createMany({
                        data: adicionados.map((atividade_id) => ({ produto_id: id, atividade_id, vinculado_por: userId })),
                    });
                }
                const tiposDe = async (ids: string[]) => ids.length
                    ? await tx.atividade.findMany({ where: { id: { in: ids } }, select: { tipo: true } })
                    : [];
                for (const a of await tiposDe(adicionados)) await this.registrarEvento(tx, id, 'producao_vinculada', userId, a.tipo);
                for (const a of await tiposDe(removidos)) await this.registrarEvento(tx, id, 'producao_desvinculada', userId, a.tipo);
            }
            // D42: troca do responsável ("de quem é") — trilha própria + evento
            // legível no histórico do anúncio. Só quando muda de fato.
            const mudouResponsavel = responsavelPatch !== undefined && antes && responsavelPatch !== (antes.responsavel_pessoa_id ?? null);
            const mudouDoGrupo = doGrupoPatch !== undefined && antes && doGrupoPatch !== antes.do_grupo;
            if (mudouResponsavel || mudouDoGrupo) {
                await this.registrarResponsavel(tx, id, responsavelPatch !== undefined ? responsavelPatch : antes?.responsavel_pessoa_id ?? null, 'edicao', userId);
            }
            if (grupoVendedorId && antes?.aprovado_em) {
                await this.registrarEvento(tx, id, 'enviado_para_aprovacao', userId);
            }

            for (const v of input.unidades_tipo_patch ?? []) {
                if (v.id) {
                    // Update existing variant — verify it belongs to this listing.
                    const found = await tx.produtoUnidadeTipo.findFirst({
                        where: { id: v.id, produto_id: id, deleted_at: null },
                        select: { id: true, rotulo: true },
                    });
                    if (!found) throw new NotFoundError('Variante');
                    // Toda mudança de estoque vira evento gravado (2026-09-16):
                    // a redução não deixava rastro nenhum, e a reposição só
                    // aparecia por dedução das unidades criadas.
                    const estoqueEvento = (delta: number) => this.registrarEvento(
                        tx, id, delta > 0 ? 'estoque_adicionado' : 'estoque_removido', userId,
                        `${found.rotulo ? `${found.rotulo} ` : ''}${delta > 0 ? '+' : '-'}${Math.abs(delta)}`,
                    );
                    const patchT: Record<string, unknown> = {};
                    if (v.quantidade_por_unidade != null) patchT.quantidade_por_unidade = v.quantidade_por_unidade;
                    if (v.rotulo !== undefined) patchT.rotulo = v.rotulo;
                    if (v.ativo != null) patchT.ativo = v.ativo;
                    if (v.unidade) patchT.unidade_id = await resolveUnidadeId(v.unidade);
                    if (Object.keys(patchT).length > 0) {
                        await tx.produtoUnidadeTipo.update({ where: { id: v.id }, data: patchT });
                        const campos = Object.keys(patchT)
                            .map((k) => (k === 'unidade_id' ? 'unidade' : k))
                            .join(', ');
                        await this.registrarEvento(tx, id, 'variante_alterada', userId, campos);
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
                        await estoqueEvento(v.quantidade_inicial);
                    }
                    // Absolute stock set: reconcile the count of *available* units to
                    // the requested target — mint the shortfall, or delete surplus
                    // 'disponivel' units (never touching reserved/sold/returned ones).
                    if (v.quantidade_disponivel != null && v.quantidade_disponivel >= 0) {
                        // Trava a linha da variante até o fim da transação: dois
                        // "Salvar" simultâneos contavam o mesmo estoque e cada um
                        // criava a diferença (estoque em dobro). Agora o segundo
                        // espera o primeiro e conta de novo.
                        await tx.$queryRaw`SELECT id FROM produto_unidade_tipo WHERE id = ${v.id}::uuid FOR UPDATE`;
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
                            // `status: 'disponivel'` DE NOVO no DELETE: entre a
                            // leitura acima e aqui um comprador pode ter reservado
                            // uma destas unidades, e sem a condição a unidade
                            // reservada (já ligada a um pedido) era apagada.
                            const { count: apagadas } = await tx.produtoUnidade.deleteMany({
                                where: { id: { in: surplus.map((u) => u.id) }, status: 'disponivel' },
                            });
                            if (apagadas > 0) await estoqueEvento(-apagadas);
                        }
                        if (target > current) await estoqueEvento(target - current);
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
        if (input.enviavel_correios === true) {
            const dono = await prisma.produtoVenda.findUnique({ where: { id }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true } });
            await this.ligarCorreiosDoDono(dono?.usuario_vendedor_id ?? null, dono?.grupo_vendedor_id ?? null);
        }
        // Etiquetas (2026-10-26): substitui o conjunto quando vier no body.
        if (input.tags !== undefined && input.tags !== null) await TagProdutoService.definirDoAnuncio(id, input.tags, userId);
        return this.getById(id);
    }

    /**
     * Add N more 'disponivel' units to a variant (restocking). Verifies the
     * variant belongs to the user's listing. Returns the new disponivel count.
     */
    static async addUnits(produtoId: string, userId: string, tipoId: string, n: number) {
        await this.assertCanManage(produtoId, userId);
        if (!Number.isInteger(n) || n < 1) throw new ValidationError('Quantidade inválida');
        const tipo = await prisma.produtoUnidadeTipo.findFirst({
            where: { id: tipoId, produto_id: produtoId, deleted_at: null },
            select: { id: true, rotulo: true },
        });
        if (!tipo) throw new NotFoundError('Variante');
        await prisma.$transaction(async (tx) => {
            await tx.produtoUnidade.createMany({
                data: Array.from({ length: n }, () => ({
                    produto_unidade_tipo_id: tipo.id,
                    status: 'disponivel',
                    created_by: userId,
                })),
            });
            await this.registrarEvento(tx, produtoId, 'estoque_adicionado', userId, `${tipo.rotulo ? `${tipo.rotulo} ` : ''}+${n}`);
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
        await this.assertCanManage(produtoId, userId);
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
            if (picked.length > 0) {
                const tipo = await tx.produtoUnidadeTipo.findUnique({ where: { id: tipoId }, select: { rotulo: true } });
                await this.registrarEvento(tx, produtoId, 'estoque_removido', userId, `${tipo?.rotulo ? `${tipo.rotulo} ` : ''}-${picked.length}`);
            }
            return picked.length;
        });
        return { tipo_id: tipoId, retirados: updated };
    }

    /**
     * Excluir um anúncio (2026-09-07): sai da prateleira e das filas, mas a
     * linha fica — em "Anúncios excluídos" (Meus/Nossos anúncios), de onde
     * pode ser recuperado, e na auditoria do grupo. Mesmo carimbo que a
     * remoção de pessoa usa (`excluido_em`), com motivo próprio. `ativo=false`
     * junto, porque é o que todo filtro público já respeita (vitrine, busca,
     * carrinho). Variantes e estoque ficam como estão.
     */
    static async remove(id: string, userId: string) {
        await this.assertCanManage(id, userId);
        const row = await prisma.produtoVenda.findUnique({ where: { id }, select: { excluido_em: true } });
        if (row?.excluido_em) throw new ValidationError('Este anúncio já está excluído');
        const agora = new Date();
        await prisma.$transaction(async (tx) => {
            await tx.produtoVenda.update({
                where: { id },
                data: { ativo: false, excluido_em: agora, excluido_por: userId, excluido_motivo: MOTIVO_EXCLUSAO_MANUAL, updated_at: agora },
            });
            await this.registrarEvento(tx, id, 'excluido', userId);
        });
        return { ok: true };
    }

    /**
     * A lixeira de Meus/Nossos anúncios — o par de `listMine` com o filtro
     * invertido: mesma lente (pessoal = os meus sem grupo; grupo = os do
     * grupo, aprovados ou não — excluído é excluído), mais quem excluiu,
     * quando e por quê. Mais recente primeiro.
     */
    static async listExcluidos(userId: string, grupoId: string | null = null) {
        // 2026-10-20: a lixeira junta três saídas da prateleira — excluído
        // (carimbo), reprovado pelo grupo e estoque esgotado (anúncio
        // aprovado/pessoal sem unidade disponível). O pendente de aprovação
        // sem estoque fica na fila, não aqui. Cada item diz por que está aqui
        // (`motivo_lixeira`) e pode ser editado antes de voltar.
        const candidatos = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: null },
            select: {
                ...listingSelect, updated_at: true,
                excluido_em: true, excluido_motivo: true, excluidor: { select: userProfileSelect },
                reprovado_em: true, reprovado_motivo: true, reprovado_por: true,
            },
        });
        const counts = await countDisponivelPerTipo(candidatos.flatMap((r) => r.unidades_tipo.map((t) => t.id)));
        type Motivo = 'excluido' | 'reprovado' | 'esgotado';
        const classificados = candidatos.flatMap((r) => {
            const estoque = r.unidades_tipo.reduce((s, t) => s + (counts.get(t.id) ?? 0), 0);
            let motivo: Motivo | null = null;
            let quando: Date = r.updated_at;
            if (r.excluido_em) { motivo = 'excluido'; quando = r.excluido_em; }
            else if (grupoId && r.reprovado_em) { motivo = 'reprovado'; quando = r.reprovado_em; }
            else if (estoque === 0 && (!grupoId || r.aprovado_em)) motivo = 'esgotado';
            return motivo ? [{ r, motivo, quando }] : [];
        });
        classificados.sort((a, b) => b.quando.getTime() - a.quando.getTime());
        const rows = classificados.map((c) => c.r);
        // Sem relação Prisma para `reprovado_por` (coluna solta): o perfil de
        // quem reprovou vem pelo mesmo lote de perfis dos vendedores.
        const map = await fetchUserProfiles([...rows.map((r) => r.usuario_vendedor_id), ...rows.map((r) => r.reprovado_por)]);
        const grupos = await fetchGrupoRefs(rows.map((r) => r.grupo_vendedor_id));
        return classificados.map(({ r, motivo, quando }) => ({
            ...summarize(r, map, counts, grupos),
            motivo_lixeira: motivo,
            lixeira_em: quando,
            excluido_em: r.excluido_em,
            excluido_motivo: r.excluido_motivo,
            excluido_por: toUserProfile(r.excluidor),
            reprovado_em: r.reprovado_em,
            reprovado_motivo: r.reprovado_motivo,
            reprovado_por: r.reprovado_por ? map.get(r.reprovado_por) ?? null : null,
        }));
    }

    /**
     * Recuperar um anúncio da lixeira.
     *
     * Excluído: limpa o carimbo e o anúncio volta PAUSADO (ativo=false) —
     * quem recupera decide quando ele volta a vender. Anúncio de grupo volta
     * pela FILA DE APROVAÇÃO (2026-10-20): o carimbo de aprovado/reprovado é
     * zerado, como numa edição — ninguém mais olhou o que ficou parado.
     *
     * Reprovado pelo grupo (2026-10-20): zera a reprovação e o anúncio volta
     * à fila — o mesmo caminho que a edição já abria.
     *
     * Estoque esgotado não se "recupera": é editar e repor o estoque.
     *
     * Se a exclusão veio da remoção da pessoa responsável, ela não existe
     * mais no grupo: o anúncio volta para quem publicou (registrado no
     * histórico do responsável), e a gestora aponta outra pessoa se quiser.
     */
    static async restaurar(id: string, userId: string) {
        const { grupoVendedorId } = await this.assertCanManage(id, userId);
        const row = await prisma.produtoVenda.findUnique({
            where: { id },
            select: { excluido_em: true, reprovado_em: true, usuario_vendedor_id: true, responsavel_pessoa_id: true, responsavel: { select: { deleted_at: true } } },
        });
        if (!row) throw new NotFoundError('Produto');
        if (!row.excluido_em && !(grupoVendedorId && row.reprovado_em)) {
            throw new ValidationError('Este anúncio não está excluído nem reprovado — se o estoque acabou, edite o anúncio e reponha o estoque');
        }
        const responsavelSumiu = !!row.responsavel_pessoa_id && !!row.responsavel?.deleted_at;
        const novaDona = responsavelSumiu && grupoVendedorId && row.usuario_vendedor_id
            ? await GrupoPessoaService.pessoaIdDoUsuario(grupoVendedorId, row.usuario_vendedor_id)
            : null;
        await prisma.$transaction(async (tx) => {
            await tx.produtoVenda.update({
                where: { id },
                data: {
                    excluido_em: null, excluido_por: null, excluido_motivo: null, updated_at: new Date(),
                    ...(responsavelSumiu ? { responsavel_pessoa_id: novaDona } : {}),
                    // Volta pela fila de aprovação (só anúncio de grupo).
                    ...this.aprovacaoResetPatch(grupoVendedorId),
                },
            });
            if (row.excluido_em) await this.registrarEvento(tx, id, 'restaurado', userId);
            if (grupoVendedorId) await this.registrarEvento(tx, id, 'enviado_para_aprovacao', userId);
            if (responsavelSumiu) await this.registrarResponsavel(tx, id, novaDona, 'edicao', userId);
        });
        return this.getById(id);
    }

    // ── Images (Phase 4) — link/unlink already-uploaded `imagem` rows ──────────

    /** Link an uploaded image to the listing. First image (or principal=true) is principal. */
    static async addImagem(produtoId: string, userId: string, imagemId: string, principal = false) {
        const { grupoVendedorId } = await this.assertCanManage(produtoId, userId);
        // Mesma regra de planta/atividade/avatar: upload de quem anexa, e
        // nunca um arquivo do bucket privado (comprovante, documento).
        await ImageService.assertPublicaveisPor([imagemId], userId);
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
        await this.registrarEvento(prisma as any, produtoId, 'foto_adicionada', userId);
        // Photos are part of what the grupo approved, so changing them sends
        // the listing back to the queue (no-op for personal listings).
        await this.aplicarResetAprovacao(produtoId, grupoVendedorId);
        return this.getById(produtoId);
    }

    /** Soft-delete a listing image link. */
    static async removeImagem(produtoId: string, userId: string, produtoImagemId: string) {
        const { grupoVendedorId } = await this.assertCanManage(produtoId, userId);
        const pi = await prisma.produtoImagem.findFirst({
            where: { id: produtoImagemId, produto_id: produtoId, deleted: false },
            select: { id: true },
        });
        if (!pi) throw new NotFoundError('Imagem do produto');
        await prisma.produtoImagem.update({
            where: { id: pi.id },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        await this.registrarEvento(prisma as any, produtoId, 'foto_removida', userId);
        // Photos are part of what the grupo approved, so changing them sends
        // the listing back to the queue (no-op for personal listings).
        await this.aplicarResetAprovacao(produtoId, grupoVendedorId);
        return this.getById(produtoId);
    }

    /** Make one image the principal (cover) — unsets the others. */
    static async setImagemPrincipal(produtoId: string, userId: string, produtoImagemId: string) {
        const { grupoVendedorId } = await this.assertCanManage(produtoId, userId);
        const pi = await prisma.produtoImagem.findFirst({
            where: { id: produtoImagemId, produto_id: produtoId, deleted: false },
            select: { id: true },
        });
        if (!pi) throw new NotFoundError('Imagem do produto');
        await prisma.$transaction(async (tx) => {
            await tx.produtoImagem.updateMany({ where: { produto_id: produtoId, deleted: false }, data: { principal: false } });
            await tx.produtoImagem.update({ where: { id: pi.id }, data: { principal: true } });
            // `principal` is a bare boolean with no history of its own.
            await this.registrarEvento(tx, produtoId, 'capa_alterada', userId);
        });
        // Photos are part of what the grupo approved, so changing them sends
        // the listing back to the queue (no-op for personal listings).
        await this.aplicarResetAprovacao(produtoId, grupoVendedorId);
        return this.getById(produtoId);
    }
}
