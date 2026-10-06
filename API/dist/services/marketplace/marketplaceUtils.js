"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchUserProfiles = fetchUserProfiles;
exports.fetchGrupoRefs = fetchGrupoRefs;
exports.fetchJanelasPedidos = fetchJanelasPedidos;
exports.resolveUnidadeId = resolveUnidadeId;
exports.decToNum = decToNum;
exports.isValidCpf = isValidCpf;
exports.municipioResolvivel = municipioResolvivel;
exports.mesmoMunicipio = mesmoMunicipio;
exports.destinoNasCidades = destinoNasCidades;
exports.areaCobreDestino = areaCobreDestino;
exports.origemDoDono = origemDoDono;
exports.fetchEntregaConfigs = fetchEntregaConfigs;
exports.parseEntregaCidades = parseEntregaCidades;
exports.replaceEntregaCidades = replaceEntregaCidades;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Batch-hydrate {id -> public profile} for a set of user ids. Used to attach
 * vendedor/comprador profiles to marketplace rows without putting a Prisma
 * relation on every FK (the same approach as especieProfileService.attachCreators).
 */
async function fetchUserProfiles(ids) {
    const unique = [...new Set(ids.filter((x) => !!x))];
    if (unique.length === 0)
        return new Map();
    const rows = await prismaClient_1.prisma.usuario.findMany({
        where: { id: { in: unique } },
        select: userProfileSelect_1.userProfileSelect,
    });
    const map = new Map();
    for (const r of rows) {
        const p = (0, userProfileSelect_1.toUserProfile)(r);
        if (p)
            map.set(p.id, p);
    }
    return map;
}
/**
 * Batch-resolve grupo ids to their public identity, mirroring
 * `fetchUserProfiles`. ProdutoVenda holds `grupo_vendedor_id` as a bare scalar
 * (no Prisma relation to Grupo), so the name has to come from a second query
 * rather than an `include` — same shape the seller lookup already uses.
 */
async function fetchGrupoRefs(ids) {
    const unique = [...new Set(ids.filter((x) => !!x))];
    if (unique.length === 0)
        return new Map();
    const rows = await prismaClient_1.prisma.grupo.findMany({
        where: { id: { in: unique } },
        select: {
            id: true,
            username_slug: true,
            grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
            // Mesma regra do GrupoService: a logo "atual" é a imagem mais recente não apagada.
            grupo_imagens: {
                where: { deleted: false, imagem: { deleted: false } },
                orderBy: { created_at: 'desc' },
                take: 1,
                select: { imagem: { select: { imagem_url: true } } },
            },
        },
    });
    const map = new Map();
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
 * Batch-fetch the horário-dos-pedidos windows for a set of sellers (users and
 * grupos), mirroring fetchUserProfiles/fetchGrupoRefs. Used by the storefront
 * search to hide listings whose seller is outside their order window; sellers
 * absent from the maps (or with null ends) have no window and are always open.
 */
async function fetchJanelasPedidos(userIds, grupoIds) {
    const uIds = [...new Set(userIds.filter((x) => !!x))];
    const gIds = [...new Set(grupoIds.filter((x) => !!x))];
    const [usuarios, grupos] = await Promise.all([
        uIds.length
            ? prismaClient_1.prisma.usuario.findMany({
                where: { id: { in: uIds } },
                select: { id: true, horario_pedidos_inicio: true, horario_pedidos_fim: true, horario_pedidos_dias: true },
            })
            : Promise.resolve([]),
        gIds.length
            ? prismaClient_1.prisma.grupo.findMany({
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
async function resolveUnidadeId(unidade) {
    const nome = (unidade ?? '').trim() || 'unidade';
    const row = (await prismaClient_1.prisma.postUnidade.findUnique({ where: { unidade: nome } })) ??
        (await prismaClient_1.prisma.postUnidade.findUnique({ where: { unidade: 'unidade' } }));
    if (!row)
        throw new Error('Tabela `unidade` não semeada (rode criacao_das_tabelas.sql)');
    return row.id;
}
/** Prisma Decimal | null -> number | null. */
function decToNum(v) {
    if (v == null)
        return null;
    return Number(v);
}
/**
 * CPF check-digit validation (mod-11 on both verification digits). This only
 * proves the number is well-formed — NOT that it belongs to the person; real
 * identity verification happens at the PSP when the seller onboards to
 * receive money (Tier 1). Accepts punctuated ("123.456.789-09") or bare input.
 */
function isValidCpf(cpf) {
    const digits = (cpf ?? '').replace(/\D/g, '');
    if (digits.length !== 11)
        return false;
    if (/^(\d)\1{10}$/.test(digits))
        return false; // 000…, 111…, etc.
    const dv = (len) => {
        let sum = 0;
        for (let i = 0; i < len; i++)
            sum += Number(digits[i]) * (len + 1 - i);
        const rest = (sum * 10) % 11;
        return rest === 10 ? 0 : rest;
    };
    return dv(9) === Number(digits[9]) && dv(10) === Number(digits[10]);
}
/**
 * Dá para situar este município? Precisa de ibge_code OU do par (cidade, UF)
 * — é o mínimo que `mesmoMunicipio` consegue casar. Vale para os dois lados:
 * sem isso no DESTINO não se afirma nem se nega cobertura (a vitrine não
 * esconde nada), e sem isso na ORIGEM o vendedor não tem área atendida
 * nenhuma (por isso anunciar exige endereço — ver ProdutoVendaService.create).
 */
function municipioResolvivel(local) {
    if (!local)
        return false;
    return !!local.ibge_code || (!!local.localidade && !!local.uf);
}
/** Mesmo município? Casa por ibge_code quando os dois lados têm; senão (cidade, UF). */
function mesmoMunicipio(a, b) {
    if (!a || !b)
        return false;
    if (a.ibge_code && b.ibge_code)
        return a.ibge_code === b.ibge_code;
    if (a.localidade && b.localidade && a.uf && b.uf) {
        return (a.localidade.trim().toLowerCase() === b.localidade.trim().toLowerCase() &&
            a.uf.trim().toUpperCase() === b.uf.trim().toUpperCase());
    }
    return false;
}
/** Destino do comprador ∈ cidades declaradas? Mesma regra de casamento. */
function destinoNasCidades(cidades, destino) {
    if (!destino || cidades.length === 0)
        return false;
    return cidades.some((c) => mesmoMunicipio({ localidade: c.cidade, uf: c.uf, ibge_code: c.ibge_code }, destino));
}
/**
 * A área atendida (origem + cidades declaradas) cobre este destino? É o gate
 * único de entrega local E de retirada no local.
 */
function areaCobreDestino(origem, cidades, destino) {
    if (!destino)
        return false;
    return mesmoMunicipio(origem, destino) || destinoNasCidades(cidades, destino);
}
/** Endereço "atual" de cada usuário: último evento não-DELETE por endereço. */
async function fetchOrigensUsuarios(ids) {
    if (ids.length === 0)
        return new Map();
    const events = await prismaClient_1.prisma.usuarioEndereco.findMany({
        where: { usuario_id: { in: ids } },
        orderBy: { timestamp: 'desc' },
        select: {
            usuario_id: true,
            endereco_id: true,
            modification_type: true,
            endereco: { select: { localidade: true, uf: true, ibge_code: true } },
        },
    });
    const out = new Map();
    const vistos = new Set();
    for (const ev of events) {
        const chave = `${ev.usuario_id}|${ev.endereco_id}`;
        if (vistos.has(chave))
            continue;
        vistos.add(chave);
        if (ev.modification_type === 'DELETE')
            continue;
        if (!out.has(ev.usuario_id))
            out.set(ev.usuario_id, ev.endereco);
    }
    return out;
}
/** Endereço principal de cada grupo (fallback: o mais recente não-deletado). */
async function fetchOrigensGrupos(ids) {
    if (ids.length === 0)
        return new Map();
    const rows = await prismaClient_1.prisma.grupoEndereco.findMany({
        where: { grupo_id: { in: ids }, deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        select: {
            grupo_id: true,
            endereco: { select: { localidade: true, uf: true, ibge_code: true } },
        },
    });
    const out = new Map();
    for (const r of rows)
        if (!out.has(r.grupo_id))
            out.set(r.grupo_id, r.endereco);
    return out;
}
/**
 * Município de origem do DONO de uma venda — o grupo num anúncio
 * grupo-branded, senão o usuário. É o centro da área atendida: entrega local
 * e retirada no local são aferidas contra ele.
 */
async function origemDoDono(usuarioId, grupoId) {
    if (grupoId)
        return (await fetchOrigensGrupos([grupoId])).get(grupoId) ?? null;
    if (usuarioId)
        return (await fetchOrigensUsuarios([usuarioId])).get(usuarioId) ?? null;
    return null;
}
/** Cidades declaradas, agrupadas por dono. */
async function fetchCidadesCobertura(uIds, gIds) {
    const usuarios = new Map();
    const grupos = new Map();
    if (uIds.length === 0 && gIds.length === 0)
        return { usuarios, grupos };
    const rows = await prismaClient_1.prisma.entregaLocalCidade.findMany({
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
        if (!chave)
            continue;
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
async function fetchEntregaConfigs(userIds, grupoIds) {
    const uIds = [...new Set(userIds.filter((x) => !!x))];
    const gIds = [...new Set(grupoIds.filter((x) => !!x))];
    const [usuarios, grupos, origensU, origensG, cidades] = await Promise.all([
        uIds.length
            ? prismaClient_1.prisma.usuario.findMany({
                where: { id: { in: uIds } },
                select: { id: true, entrega_local_valor: true, envio_correios: true, retirada_local: true },
            })
            : Promise.resolve([]),
        gIds.length
            ? prismaClient_1.prisma.grupo.findMany({
                where: { id: { in: gIds } },
                select: { id: true, entrega_local_valor: true, envio_correios: true, retirada_local: true },
            })
            : Promise.resolve([]),
        fetchOrigensUsuarios(uIds),
        fetchOrigensGrupos(gIds),
        fetchCidadesCobertura(uIds, gIds),
    ]);
    return {
        usuarios: new Map(usuarios.map((u) => [u.id, {
                entrega_local: u.entrega_local_valor != null,
                envio_correios: u.envio_correios,
                retirada_local: u.retirada_local,
                origem: origensU.get(u.id) ?? null,
                cidades: cidades.usuarios.get(u.id) ?? [],
            }])),
        grupos: new Map(grupos.map((g) => [g.id, {
                entrega_local: g.entrega_local_valor != null,
                envio_correios: g.envio_correios,
                retirada_local: g.retirada_local,
                origem: origensG.get(g.id) ?? null,
                cidades: cidades.grupos.get(g.id) ?? [],
            }])),
    };
}
/**
 * Valida e normaliza a lista de cidades de entrega local vinda do cliente.
 * Deduplica por (cidade minúscula, UF); lança em cidade vazia ou UF inválida.
 */
function parseEntregaCidades(raw) {
    if (!Array.isArray(raw))
        return [];
    const vistas = new Set();
    const out = [];
    for (const item of raw.slice(0, 100)) {
        const cidade = String(item?.cidade ?? '').trim().slice(0, 120);
        const uf = String(item?.uf ?? '').trim().toUpperCase().slice(0, 2);
        const ibgeRaw = String(item?.ibge_code ?? '').replace(/\D/g, '');
        if (cidade.length < 2)
            throw new errorHandler_1.ValidationError('Cidade de entrega inválida');
        if (!/^[A-Z]{2}$/.test(uf))
            throw new errorHandler_1.ValidationError(`UF inválida para a cidade "${cidade}"`);
        const chave = `${cidade.toLowerCase()}|${uf}`;
        if (vistas.has(chave))
            continue;
        vistas.add(chave);
        out.push({ cidade, uf, ibge_code: ibgeRaw ? ibgeRaw.slice(0, 10) : null });
    }
    return out;
}
/**
 * Substitui (replace-all) as cidades de entrega local do dono — usuário XOR
 * grupo. A lista enviada é o estado final; vazia = só o próprio município.
 */
async function replaceEntregaCidades(dono, cidades) {
    const where = dono.grupoId ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId ?? undefined };
    await prismaClient_1.prisma.$transaction(async (tx) => {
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
//# sourceMappingURL=marketplaceUtils.js.map