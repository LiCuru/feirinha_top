import { prisma } from '../../prismaClient';
import { MelhorEnvioService } from './melhorEnvioService';
import { ValidationError } from '../../middleware/errorHandler';
import { userProfileSelect, toUserProfile, PublicUserProfile } from '../user/userProfileSelect';

/**
 * Batch-hydrate {id -> public profile} for a set of user ids. Used to attach
 * vendedor/comprador profiles to marketplace rows without putting a Prisma
 * relation on every FK (the same approach as especieProfileService.attachCreators).
 */
export async function fetchUserProfiles(ids: (string | null | undefined)[]): Promise<Map<string, PublicUserProfile>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (unique.length === 0) return new Map();
    const rows = await prisma.usuario.findMany({
        where: { id: { in: unique } },
        select: userProfileSelect,
    });
    const map = new Map<string, PublicUserProfile>();
    for (const r of rows) {
        const p = toUserProfile(r);
        if (p) map.set(p.id, p);
    }
    return map;
}

/** Public identity of a grupo as it appears credited on a listing. */
export interface PublicGrupoRef {
    id: string;
    nome: string | null;
    username_slug: string | null;
    /** Logo atual do grupo (o carrinho e os cards mostram a foto em vez das iniciais). */
    logo_url: string | null;
}

/**
 * Batch-resolve grupo ids to their public identity, mirroring
 * `fetchUserProfiles`. ProdutoVenda holds `grupo_vendedor_id` as a bare scalar
 * (no Prisma relation to Grupo), so the name has to come from a second query
 * rather than an `include` — same shape the seller lookup already uses.
 */
export async function fetchGrupoRefs(ids: (string | null | undefined)[]): Promise<Map<string, PublicGrupoRef>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (unique.length === 0) return new Map();
    const rows = await prisma.grupo.findMany({
        where: { id: { in: unique } },
        select: {
            id: true,
            username_slug: true,
            grupo_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
            // Mesma regra do GrupoService: a logo "atual" é a imagem mais recente não apagada.
            grupo_imagens: {
                where: { deleted: false, imagem: { deleted: false } },
                orderBy: { created_at: 'desc' as const },
                take: 1,
                select: { imagem: { select: { imagem_url: true } } },
            },
        },
    });
    const map = new Map<string, PublicGrupoRef>();
    for (const r of rows) {
        map.set(r.id, {
            id: r.id,
            nome: r.grupo_nomes[0]?.nome ?? null,
            username_slug: r.username_slug,
            logo_url: r.grupo_imagens?.[0]?.imagem?.imagem_url ?? null,
        });
    }
    return map;
}

/**
 * One seller's horário-dos-pedidos window: 'HH:MM' pair (null = whole day)
 * plus a weekday CSV '0-6' (null = every day).
 */
export interface JanelaPedidos {
    inicio: string | null;
    fim: string | null;
    dias: string | null;
}

/**
 * Batch-fetch the horário-dos-pedidos windows for a set of sellers (users and
 * grupos), mirroring fetchUserProfiles/fetchGrupoRefs. Used by the storefront
 * search to hide listings whose seller is outside their order window; sellers
 * absent from the maps (or with null ends) have no window and are always open.
 */
export async function fetchJanelasPedidos(
    userIds: (string | null | undefined)[],
    grupoIds: (string | null | undefined)[],
): Promise<{ usuarios: Map<string, JanelaPedidos>; grupos: Map<string, JanelaPedidos> }> {
    const uIds = [...new Set(userIds.filter((x): x is string => !!x))];
    const gIds = [...new Set(grupoIds.filter((x): x is string => !!x))];
    const [usuarios, grupos] = await Promise.all([
        uIds.length
            ? prisma.usuario.findMany({
                where: { id: { in: uIds } },
                select: { id: true, horario_pedidos_inicio: true, horario_pedidos_fim: true, horario_pedidos_dias: true },
            })
            : Promise.resolve([]),
        gIds.length
            ? prisma.grupo.findMany({
                where: { id: { in: gIds } },
                select: { id: true, horario_pedidos_inicio: true, horario_pedidos_fim: true, horario_pedidos_dias: true },
            })
            : Promise.resolve([]),
    ]);
    return {
        usuarios: new Map(usuarios.map((u) => [u.id, { inicio: u.horario_pedidos_inicio, fim: u.horario_pedidos_fim, dias: u.horario_pedidos_dias }])),
        grupos: new Map(grupos.map((g) => [g.id, { inicio: g.horario_pedidos_inicio, fim: g.horario_pedidos_fim, dias: g.horario_pedidos_dias }])),
    };
}

/** Resolve a unit name (e.g. "kg") to its `unidade` row id, defaulting to "unidade". */
export async function resolveUnidadeId(unidade?: string | null): Promise<string> {
    const nome = (unidade ?? '').trim() || 'unidade';
    const row =
        (await prisma.postUnidade.findUnique({ where: { unidade: nome } })) ??
        (await prisma.postUnidade.findUnique({ where: { unidade: 'unidade' } }));
    if (!row) throw new Error('Tabela `unidade` não semeada (rode criacao_das_tabelas.sql)');
    return row.id;
}

/** Prisma Decimal | null -> number | null. */
export function decToNum(v: unknown): number | null {
    if (v == null) return null;
    return Number(v as any);
}

/**
 * CPF check-digit validation (mod-11 on both verification digits). This only
 * proves the number is well-formed — NOT that it belongs to the person; real
 * identity verification happens at the PSP when the seller onboards to
 * receive money (Tier 1). Accepts punctuated ("123.456.789-09") or bare input.
 */
export function isValidCpf(cpf: string | null | undefined): boolean {
    const digits = (cpf ?? '').replace(/\D/g, '');
    if (digits.length !== 11) return false;
    if (/^(\d)\1{10}$/.test(digits)) return false; // 000…, 111…, etc.
    const dv = (len: number): number => {
        let sum = 0;
        for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i);
        const rest = (sum * 10) % 11;
        return rest === 10 ? 0 : rest;
    };
    return dv(9) === Number(digits[9]) && dv(10) === Number(digits[10]);
}

// ─── Área atendida: município do vendedor + cidades declaradas ───────────────
// Os DOIS métodos presenciais — entrega local (o vendedor leva) e retirada no
// local (o comprador busca) — valem para a MESMA área: o município de origem
// do dono da venda mais as cidades que ele declarou em `entrega_local_cidade`.
// Retirada não é irrestrita: quem está fora da região que o vendedor atende
// não a vê. Estes helpers são a definição única dessa regra — o FreteService
// (checkout) e o selo do card (browse) importam daqui para não divergirem.

/** Município de um lado da comparação (origem do vendedor ou destino do comprador). */
export interface LocalRef {
    localidade: string | null;
    uf: string | null;
    ibge_code: string | null;
}

/** Uma cidade declarada na área de entrega. */
export interface CidadeCobertura {
    cidade: string;
    uf: string;
    ibge_code: string | null;
}

/**
 * Dá para situar este município? Precisa de ibge_code OU do par (cidade, UF)
 * — é o mínimo que `mesmoMunicipio` consegue casar. Vale para os dois lados:
 * sem isso no DESTINO não se afirma nem se nega cobertura (a vitrine não
 * esconde nada), e sem isso na ORIGEM o vendedor não tem área atendida
 * nenhuma (por isso anunciar exige endereço — ver ProdutoVendaService.create).
 */
export function municipioResolvivel(local: LocalRef | null | undefined): boolean {
    if (!local) return false;
    return !!local.ibge_code || (!!local.localidade && !!local.uf);
}

/** Mesmo município? Casa por ibge_code quando os dois lados têm; senão (cidade, UF). */
export function mesmoMunicipio(a: LocalRef | null, b: LocalRef | null): boolean {
    if (!a || !b) return false;
    if (a.ibge_code && b.ibge_code) return a.ibge_code === b.ibge_code;
    if (a.localidade && b.localidade && a.uf && b.uf) {
        return (
            a.localidade.trim().toLowerCase() === b.localidade.trim().toLowerCase() &&
            a.uf.trim().toUpperCase() === b.uf.trim().toUpperCase()
        );
    }
    return false;
}

/** Destino do comprador ∈ cidades declaradas? Mesma regra de casamento. */
export function destinoNasCidades(cidades: CidadeCobertura[], destino: LocalRef | null): boolean {
    if (!destino || cidades.length === 0) return false;
    return cidades.some((c) =>
        mesmoMunicipio({ localidade: c.cidade, uf: c.uf, ibge_code: c.ibge_code }, destino),
    );
}

/**
 * A área atendida (origem + cidades declaradas) cobre este destino? É o gate
 * único de entrega local E de retirada no local.
 */
export function areaCobreDestino(
    origem: LocalRef | null,
    cidades: CidadeCobertura[],
    destino: LocalRef | null,
): boolean {
    if (!destino) return false;
    return mesmoMunicipio(origem, destino) || destinoNasCidades(cidades, destino);
}

/** Config de entrega do dono de uma venda (usuário ou grupo), para o selo do card. */
export interface EntregaOwnerConfig {
    entrega_local: boolean;   // entrega_local_valor != null
    envio_correios: boolean;
    retirada_local: boolean;
    /** Município de origem — o endereço pinado do vendedor / o principal do grupo. */
    origem: LocalRef | null;
    /** Cidades declaradas além do próprio município. */
    cidades: CidadeCobertura[];
}

/** Endereço "atual" de cada usuário: último evento não-DELETE por endereço. */
export async function fetchOrigensUsuarios(ids: string[]): Promise<Map<string, LocalRef>> {
    if (ids.length === 0) return new Map();
    const events = await prisma.usuarioEndereco.findMany({
        where: { usuario_id: { in: ids } },
        orderBy: { timestamp: 'desc' },
        select: {
            usuario_id: true,
            endereco_id: true,
            modification_type: true,
            endereco: { select: { localidade: true, uf: true, ibge_code: true } },
        },
    });
    const out = new Map<string, LocalRef>();
    const vistos = new Set<string>();
    for (const ev of events) {
        const chave = `${ev.usuario_id}|${ev.endereco_id}`;
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        if (ev.modification_type === 'DELETE') continue;
        if (!out.has(ev.usuario_id)) out.set(ev.usuario_id, ev.endereco);
    }
    return out;
}

/** Endereço principal de cada grupo (fallback: o mais recente não-deletado). */
async function fetchOrigensGrupos(ids: string[]): Promise<Map<string, LocalRef>> {
    if (ids.length === 0) return new Map();
    const rows = await prisma.grupoEndereco.findMany({
        where: { grupo_id: { in: ids }, deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        select: {
            grupo_id: true,
            endereco: { select: { localidade: true, uf: true, ibge_code: true } },
        },
    });
    const out = new Map<string, LocalRef>();
    for (const r of rows) if (!out.has(r.grupo_id)) out.set(r.grupo_id, r.endereco);
    return out;
}

/**
 * Município de origem do DONO de uma venda — o grupo num anúncio
 * grupo-branded, senão o usuário. É o centro da área atendida: entrega local
 * e retirada no local são aferidas contra ele.
 */
export async function origemDoDono(usuarioId: string | null, grupoId: string | null): Promise<LocalRef | null> {
    if (grupoId) return (await fetchOrigensGrupos([grupoId])).get(grupoId) ?? null;
    if (usuarioId) return (await fetchOrigensUsuarios([usuarioId])).get(usuarioId) ?? null;
    return null;
}

/** Cidades declaradas, agrupadas por dono. */
async function fetchCidadesCobertura(
    uIds: string[],
    gIds: string[],
): Promise<{ usuarios: Map<string, CidadeCobertura[]>; grupos: Map<string, CidadeCobertura[]> }> {
    const usuarios = new Map<string, CidadeCobertura[]>();
    const grupos = new Map<string, CidadeCobertura[]>();
    if (uIds.length === 0 && gIds.length === 0) return { usuarios, grupos };
    const rows = await prisma.entregaLocalCidade.findMany({
        where: {
            OR: [
                ...(uIds.length ? [{ usuario_id: { in: uIds } }] : []),
                ...(gIds.length ? [{ grupo_id: { in: gIds } }] : []),
            ],
        },
        select: { usuario_id: true, grupo_id: true, cidade: true, uf: true, ibge_code: true },
    });
    for (const r of rows) {
        const alvo = r.grupo_id ? grupos : usuarios;
        const chave = r.grupo_id ?? r.usuario_id;
        if (!chave) continue;
        const lista = alvo.get(chave) ?? [];
        lista.push({ cidade: r.cidade, uf: r.uf, ibge_code: r.ibge_code });
        alvo.set(chave, lista);
    }
    return { usuarios, grupos };
}

/**
 * Batch-fetch da config de entrega dos donos das vendas (usuários e grupos),
 * no mesmo padrão de fetchUserProfiles/fetchJanelasPedidos. Alimenta o selo
 * de entrega dos cards: um produto só "vai pelos Correios" se o PRODUTO é
 * enviável E o dono (grupo num anúncio grupo-branded, senão o usuário) fez o
 * opt-in `envio_correios`. Traz também a ÁREA ATENDIDA (município de origem +
 * cidades declaradas), para o selo de entrega local / retirada só aparecer
 * para quem está dentro dela.
 */
/**
 * Forma de entrega de quem vende (2026-12-13): sem nenhuma, não vende.
 * `configurada` usa a régua do card (fetchEntregaConfigs): o despacho por
 * transportadora só conta com a conta do Melhor Envio conectada AGORA.
 * `despacho_sem_conta`: a chave de despacho está ligada, mas a conta não
 * está conectada, então ele não vale como forma de entrega.
 */
export async function estadoDaEntrega(usuarioId: string | null, grupoId: string | null): Promise<{ configurada: boolean; despacho_sem_conta: boolean }> {
    const configs = await fetchEntregaConfigs(grupoId ? [] : [usuarioId], grupoId ? [grupoId] : []);
    const c = grupoId ? configs.grupos.get(grupoId) : (usuarioId ? configs.usuarios.get(usuarioId) : undefined);
    if (!c) return { configurada: false, despacho_sem_conta: false };
    const bruto = grupoId
        ? await prisma.grupo.findUnique({ where: { id: grupoId }, select: { envio_correios: true } })
        : await prisma.usuario.findUnique({ where: { id: usuarioId! }, select: { envio_correios: true } });
    return {
        configurada: c.entrega_local || c.retirada_local || c.envio_correios,
        despacho_sem_conta: Boolean(bruto?.envio_correios) && !c.envio_correios,
    };
}

/** A trava da forma de entrega está ligada? Padrão: sim. `false` só em dev e
 *  nos testes antigos, que criam anúncio sem montar a entrega. */
export function formaDeEntregaExigida(): boolean {
    return process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA !== 'false';
}

/** Recusa a publicação de anúncio de quem não tem forma de entrega valendo. */
export async function exigirFormaDeEntrega(usuarioId: string | null, grupoId: string | null): Promise<void> {
    if (!formaDeEntregaExigida()) return;
    const e = await estadoDaEntrega(usuarioId, grupoId);
    if (e.configurada) return;
    const onde = grupoId ? 'nas Configurações do grupo' : 'em Configurações do perfil';
    throw new ValidationError(
        e.despacho_sem_conta
            ? `O despacho por transportadora só vale com a conta do Melhor Envio conectada. Conecte a conta ${onde} (ou escolha outra forma de entrega) antes de anunciar.`
            : `Escolha ao menos uma forma de entrega ${onde} antes de anunciar: retirada, entrega na cidade ou despacho pelo Melhor Envio.`,
    );
}

export async function fetchEntregaConfigs(
    userIds: (string | null | undefined)[],
    grupoIds: (string | null | undefined)[],
): Promise<{ usuarios: Map<string, EntregaOwnerConfig>; grupos: Map<string, EntregaOwnerConfig> }> {
    const uIds = [...new Set(userIds.filter((x): x is string => !!x))];
    const gIds = [...new Set(grupoIds.filter((x): x is string => !!x))];
    const [usuarios, grupos, origensU, origensG, cidades] = await Promise.all([
        uIds.length
            ? prisma.usuario.findMany({
                  where: { id: { in: uIds } },
                  select: { id: true, entrega_local_valor: true, envio_correios: true, retirada_local: true },
              })
            : Promise.resolve([]),
        gIds.length
            ? prisma.grupo.findMany({
                  where: { id: { in: gIds } },
                  select: { id: true, entrega_local_valor: true, envio_correios: true, retirada_local: true },
              })
            : Promise.resolve([]),
        fetchOrigensUsuarios(uIds),
        fetchOrigensGrupos(gIds),
        fetchCidadesCobertura(uIds, gIds),
    ]);
    // D117 (2026-12-05): o despacho só existe pela conta do Melhor Envio de
    // quem vende. O selo do card (e o catálogo federado) só promete despacho
    // de quem ligou a chave E está com a conta conectada agora.
    const comMelhorEnvio = await MelhorEnvioService.donosConectados(uIds, gIds);
    return {
        usuarios: new Map(usuarios.map((u) => [u.id, {
            entrega_local: u.entrega_local_valor != null,
            envio_correios: u.envio_correios && comMelhorEnvio.usuarios.has(u.id),
            retirada_local: u.retirada_local,
            origem: origensU.get(u.id) ?? null,
            cidades: cidades.usuarios.get(u.id) ?? [],
        }])),
        grupos: new Map(grupos.map((g) => [g.id, {
            entrega_local: g.entrega_local_valor != null,
            envio_correios: g.envio_correios && comMelhorEnvio.grupos.has(g.id),
            retirada_local: g.retirada_local,
            origem: origensG.get(g.id) ?? null,
            cidades: cidades.grupos.get(g.id) ?? [],
        }])),
    };
}

/** Uma cidade de entrega local declarada pelo vendedor (usuário ou grupo). */
export interface EntregaCidadeInput {
    cidade: string;
    uf: string;
    ibge_code?: string | null;
}

/**
 * Valida e normaliza a lista de cidades de entrega local vinda do cliente.
 * Deduplica por (cidade minúscula, UF); lança em cidade vazia ou UF inválida.
 */
export function parseEntregaCidades(raw: unknown): EntregaCidadeInput[] {
    if (!Array.isArray(raw)) return [];
    const vistas = new Set<string>();
    const out: EntregaCidadeInput[] = [];
    for (const item of raw.slice(0, 100)) {
        const cidade = String((item as any)?.cidade ?? '').trim().slice(0, 120);
        const uf = String((item as any)?.uf ?? '').trim().toUpperCase().slice(0, 2);
        const ibgeRaw = String((item as any)?.ibge_code ?? '').replace(/\D/g, '');
        if (cidade.length < 2) throw new ValidationError('Cidade de entrega inválida');
        if (!/^[A-Z]{2}$/.test(uf)) throw new ValidationError(`UF inválida para a cidade "${cidade}"`);
        const chave = `${cidade.toLowerCase()}|${uf}`;
        if (vistas.has(chave)) continue;
        vistas.add(chave);
        out.push({ cidade, uf, ibge_code: ibgeRaw ? ibgeRaw.slice(0, 10) : null });
    }
    return out;
}

/**
 * Substitui (replace-all) as cidades de entrega local do dono — usuário XOR
 * grupo. A lista enviada é o estado final; vazia = só o próprio município.
 */
export async function replaceEntregaCidades(
    dono: { usuarioId?: string | null; grupoId?: string | null },
    cidades: EntregaCidadeInput[],
): Promise<EntregaCidadeInput[]> {
    const where = dono.grupoId ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId ?? undefined };
    await prisma.$transaction(async (tx) => {
        await tx.entregaLocalCidade.deleteMany({ where });
        if (cidades.length > 0) {
            await tx.entregaLocalCidade.createMany({
                data: cidades.map((c) => ({
                    usuario_id: dono.grupoId ? null : dono.usuarioId ?? null,
                    grupo_id: dono.grupoId ?? null,
                    cidade: c.cidade,
                    uf: c.uf,
                    ibge_code: c.ibge_code ?? null,
                })),
            });
        }
    });
    return cidades;
}
