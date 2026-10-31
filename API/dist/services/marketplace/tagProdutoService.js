"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TagProdutoService = void 0;
exports.chaveDaTag = chaveDaTag;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const NOME_MAX = 40;
const MAX_POR_ANUNCIO = 10;
/** Chave de igualdade: espaços normalizados, minúsculas. */
function chaveDaTag(nome) {
    return nome.trim().replace(/\s+/g, ' ').toLowerCase();
}
function whereDono(dono) {
    return dono.grupoId ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId, grupo_id: null };
}
class TagProdutoService {
    /** Lista de nomes vinda do body: só texto, aparada, sem repetidos, até 10, até 40 letras. */
    static normalizar(valor) {
        if (valor === undefined || valor === null)
            return [];
        if (!Array.isArray(valor))
            throw new errorHandler_1.ValidationError('tags deve ser uma lista de nomes');
        const vistos = new Set();
        const out = [];
        for (const v of valor) {
            if (typeof v !== 'string')
                throw new errorHandler_1.ValidationError('Etiqueta inválida');
            const nome = v.trim().replace(/\s+/g, ' ');
            if (!nome)
                continue;
            if (nome.length > NOME_MAX)
                throw new errorHandler_1.ValidationError(`Etiqueta muito longa (máximo ${NOME_MAX} letras)`);
            const k = chaveDaTag(nome);
            if (vistos.has(k))
                continue;
            vistos.add(k);
            out.push(nome);
        }
        if (out.length > MAX_POR_ANUNCIO)
            throw new errorHandler_1.ValidationError(`No máximo ${MAX_POR_ANUNCIO} etiquetas por anúncio`);
        return out;
    }
    /** As etiquetas do dono, com quantos anúncios (vivos) e produtos cada uma tem. */
    static async listar(dono) {
        const rows = await prismaClient_1.prisma.produtoTag.findMany({
            where: whereDono(dono),
            orderBy: { nome_chave: 'asc' },
            select: { id: true, nome: true, _count: { select: { anuncios: { where: { produto: { excluido_em: null } } }, produtos_artesanais: { where: { produto: { deleted_at: null } } } } } },
        });
        return rows.map((r) => ({ id: r.id, nome: r.nome, anuncios: r._count.anuncios, produtos: r._count.produtos_artesanais }));
    }
    /** Garante que cada nome exista para o dono (cria o que falta). Devolve na ordem pedida. */
    static async garantir(dono, nomes, userId) {
        if (!nomes.length)
            return [];
        const chaves = nomes.map(chaveDaTag);
        const existentes = await prismaClient_1.prisma.produtoTag.findMany({
            where: { ...whereDono(dono), nome_chave: { in: chaves } },
            select: { id: true, nome: true, nome_chave: true },
        });
        const porChave = new Map(existentes.map((t) => [t.nome_chave, t]));
        for (let i = 0; i < nomes.length; i++) {
            if (porChave.has(chaves[i]))
                continue;
            const criada = await prismaClient_1.prisma.produtoTag.create({
                data: { usuario_id: dono.grupoId ? null : dono.usuarioId, grupo_id: dono.grupoId ?? null, nome: nomes[i], nome_chave: chaves[i], created_by: userId },
                select: { id: true, nome: true, nome_chave: true },
            });
            porChave.set(criada.nome_chave, criada);
        }
        return chaves.map((k) => { const t = porChave.get(k); return { id: t.id, nome: t.nome }; });
    }
    /**
     * Define o conjunto de etiquetas de um anúncio (substitui). Quem chama já
     * conferiu que pode gerenciar o anúncio; o dono das etiquetas é o dono da
     * venda (grupo ou pessoa). Etiqueta que ficou sem anúncio é apagada — a
     * lista de sugestões só tem o que está em uso.
     */
    static async definirDoAnuncio(produtoId, nomesCrus, userId) {
        const pv = await prismaClient_1.prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true } });
        if (!pv)
            throw new errorHandler_1.NotFoundError('Produto');
        const dono = pv.grupo_vendedor_id ? { grupoId: pv.grupo_vendedor_id } : { usuarioId: pv.usuario_vendedor_id };
        const atuais = (await prismaClient_1.prisma.produtoVendaTag.findMany({ where: { produto_id: produtoId }, select: { tag_id: true } })).map((a) => a.tag_id);
        return this.substituir(dono, atuais, nomesCrus, userId, {
            tirar: (tx, ids) => tx.produtoVendaTag.deleteMany({ where: { produto_id: produtoId, tag_id: { in: ids } } }),
            por: (tx, ids) => tx.produtoVendaTag.createMany({ data: ids.map((tag_id) => ({ produto_id: produtoId, tag_id, created_by: userId })) }),
        });
    }
    /** O mesmo para o PRODUTO (card de Produção/Finanças) — 2026-10-26. */
    static async definirDoProduto(produtoArtesanalId, nomesCrus, userId) {
        const pa = await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: produtoArtesanalId }, select: { created_by: true, grupo_id: true } });
        if (!pa)
            throw new errorHandler_1.NotFoundError('Produto');
        const dono = pa.grupo_id ? { grupoId: pa.grupo_id } : { usuarioId: pa.created_by };
        const atuais = (await prismaClient_1.prisma.produtoArtesanalTag.findMany({ where: { produto_artesanal_id: produtoArtesanalId }, select: { tag_id: true } })).map((a) => a.tag_id);
        return this.substituir(dono, atuais, nomesCrus, userId, {
            tirar: (tx, ids) => tx.produtoArtesanalTag.deleteMany({ where: { produto_artesanal_id: produtoArtesanalId, tag_id: { in: ids } } }),
            por: (tx, ids) => tx.produtoArtesanalTag.createMany({ data: ids.map((tag_id) => ({ produto_artesanal_id: produtoArtesanalId, tag_id, created_by: userId })) }),
        });
    }
    /** Substitui o conjunto de um alvo; etiqueta que ficou sem anúncio E sem produto é apagada. */
    static async substituir(dono, atuais, nomesCrus, userId, ops) {
        const nomes = this.normalizar(nomesCrus);
        const tags = await this.garantir(dono, nomes, userId);
        const querIds = new Set(tags.map((t) => t.id));
        const temIds = new Set(atuais);
        const tirar = [...temIds].filter((id) => !querIds.has(id));
        const por = tags.filter((t) => !temIds.has(t.id)).map((t) => t.id);
        await prismaClient_1.prisma.$transaction(async (tx) => {
            if (tirar.length)
                await ops.tirar(tx, tirar);
            if (por.length)
                await ops.por(tx, por);
            if (tirar.length)
                await tx.produtoTag.deleteMany({ where: { id: { in: tirar }, anuncios: { none: {} }, produtos_artesanais: { none: {} } } });
        });
        return tags;
    }
    /** Etiquetas de vários produtos (artesanais) de uma vez. */
    static async porProdutoArtesanal(ids) {
        const out = new Map();
        if (!ids.length)
            return out;
        const rows = await prismaClient_1.prisma.produtoArtesanalTag.findMany({
            where: { produto_artesanal_id: { in: ids } },
            select: { produto_artesanal_id: true, tag: { select: { id: true, nome: true } } },
        });
        for (const r of rows) {
            const lista = out.get(r.produto_artesanal_id) ?? [];
            lista.push({ id: r.tag.id, nome: r.tag.nome });
            out.set(r.produto_artesanal_id, lista);
        }
        for (const lista of out.values())
            lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        return out;
    }
    /** Etiquetas de vários anúncios de uma vez, por id do anúncio. */
    static async porProduto(produtoIds) {
        const out = new Map();
        if (!produtoIds.length)
            return out;
        const rows = await prismaClient_1.prisma.produtoVendaTag.findMany({
            where: { produto_id: { in: produtoIds } },
            select: { produto_id: true, tag: { select: { id: true, nome: true, nome_chave: true } } },
        });
        for (const r of rows) {
            const lista = out.get(r.produto_id) ?? [];
            lista.push({ id: r.tag.id, nome: r.tag.nome });
            out.set(r.produto_id, lista);
        }
        for (const lista of out.values())
            lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        return out;
    }
}
exports.TagProdutoService = TagProdutoService;
//# sourceMappingURL=tagProdutoService.js.map