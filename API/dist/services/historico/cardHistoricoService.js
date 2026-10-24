"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CardHistoricoService = exports.CARD_TIPOS = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
const produtoVendaService_1 = require("../marketplace/produtoVendaService");
exports.CARD_TIPOS = ['anuncio', 'produto_artesanal', 'especie', 'atividade_avulsa'];
const brl = (v) => `R$ ${Number(v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dataBr = (d) => (d ? d.toISOString().slice(0, 10).split('-').reverse().join('/') : null);
class CardHistoricoService {
    /** Dono do ledger do card, lido da entidade (espécie precisa vir no ref). */
    static async ledgerDe(ref) {
        if (ref.grupoId !== undefined || ref.usuarioId !== undefined) {
            return ref.grupoId ? { grupoId: ref.grupoId, usuarioId: null } : ref.usuarioId ? { grupoId: null, usuarioId: ref.usuarioId } : null;
        }
        switch (ref.tipo) {
            case 'anuncio': {
                const p = await prismaClient_1.prisma.produtoVenda.findUnique({ where: { id: ref.id }, select: { grupo_vendedor_id: true, usuario_vendedor_id: true } });
                return p ? (p.grupo_vendedor_id ? { grupoId: p.grupo_vendedor_id, usuarioId: null } : { grupoId: null, usuarioId: p.usuario_vendedor_id }) : null;
            }
            case 'produto_artesanal': {
                const p = await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: ref.id }, select: { grupo_id: true, created_by: true } });
                return p ? (p.grupo_id ? { grupoId: p.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: p.created_by }) : null;
            }
            case 'atividade_avulsa': {
                const a = await prismaClient_1.prisma.atividadeAvulsa.findUnique({ where: { id: ref.id }, select: { grupo_id: true, created_by: true } });
                return a ? (a.grupo_id ? { grupoId: a.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: a.created_by }) : null;
            }
            default:
                return null; // espécie sem ledger explícito: não há onde gravar
        }
    }
    /** Grava a mesma linha em cada card (sem repetir). Nunca lança. */
    static async registrar(ator, cards, area, acao, descricao) {
        try {
            const vistos = new Set();
            for (const ref of cards) {
                if (!ref?.id)
                    continue;
                const chave = `${ref.tipo}:${ref.id}`;
                if (vistos.has(chave))
                    continue;
                vistos.add(chave);
                const ledger = await this.ledgerDe(ref);
                if (!ledger)
                    continue;
                await prismaClient_1.prisma.cardHistorico.create({
                    data: {
                        entidade_tipo: ref.tipo, entidade_id: ref.id,
                        grupo_id: ledger.grupoId, usuario_id: ledger.usuarioId,
                        area, acao: acao.slice(0, 40), descricao: descricao.slice(0, 500),
                        registrado_por: ator,
                    },
                });
            }
        }
        catch (err) {
            console.error('[CardHistorico] falha ao gravar histórico', acao, err);
        }
    }
    // ── De onde vêm os cards de um evento ────────────────────────────────────
    /** A produção aparece no card do(s) anúncio(s) dela e no do produto/espécie. */
    static async cardsDaAtividade(atividadeId) {
        if (!atividadeId)
            return [];
        const a = await prismaClient_1.prisma.atividade.findUnique({
            where: { id: atividadeId },
            select: {
                grupo_id: true, created_by: true, especie_id: true, produto_artesanal_id: true,
                planta_ou_semente: { select: { especie_id: true } },
                produtos_vinculados: { select: { produto_id: true } },
            },
        }).catch(() => null);
        if (!a)
            return [];
        const ledger = a.grupo_id ? { grupoId: a.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: a.created_by };
        const refs = a.produtos_vinculados.map((v) => ({ tipo: 'anuncio', id: v.produto_id }));
        if (a.produto_artesanal_id)
            refs.push({ tipo: 'produto_artesanal', id: a.produto_artesanal_id });
        const especie = a.especie_id ?? a.planta_ou_semente?.especie_id ?? null;
        if (especie && !a.produto_artesanal_id)
            refs.push({ tipo: 'especie', id: especie, ...ledger });
        return refs;
    }
    static async cardsDaPlanta(plantaId) {
        if (!plantaId)
            return [];
        const p = await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { especie_id: true, grupo_id: true, created_by: true } }).catch(() => null);
        if (!p?.especie_id)
            return [];
        return [{ tipo: 'especie', id: p.especie_id, ...(p.grupo_id ? { grupoId: p.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: p.created_by }) }];
    }
    /** Card(s) de uma linha do ledger: o alvo direto, ou a produção/planta do gasto de produção. */
    static async cardsDoLancamento(row) {
        const ledger = row.grupo_id ? { grupoId: row.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: row.created_by };
        if (row.produto_venda_id)
            return [{ tipo: 'anuncio', id: row.produto_venda_id }];
        if (row.produto_artesanal_id)
            return [{ tipo: 'produto_artesanal', id: row.produto_artesanal_id }];
        if (row.especie_id)
            return [{ tipo: 'especie', id: row.especie_id, ...ledger }];
        if (row.atividade_avulsa_id)
            return [{ tipo: 'atividade_avulsa', id: row.atividade_avulsa_id }];
        if (row.atividade_id)
            return this.cardsDaAtividade(row.atividade_id);
        if (row.planta_ou_semente_id)
            return this.cardsDaPlanta(row.planta_ou_semente_id);
        return [];
    }
    /** Nome do card como a pessoa o vê (título do anúncio, nome do produto, espécie, atividade). */
    static async nomeDoCard(ref) {
        try {
            switch (ref.tipo) {
                case 'anuncio': {
                    const p = await prismaClient_1.prisma.produtoVenda.findUnique({ where: { id: ref.id }, select: { titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } } } });
                    return p?.titulos[0]?.titulo ?? 'anúncio';
                }
                case 'produto_artesanal': {
                    const p = await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: ref.id }, select: { produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } });
                    return p?.produto_nomes[0]?.nome ?? 'produto';
                }
                case 'especie': {
                    const e = await prismaClient_1.prisma.especie.findUnique({ where: { id: ref.id }, select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } });
                    return e?.nomes_populares[0]?.nome_popular ?? e?.nome_cientifico ?? 'espécie';
                }
                case 'atividade_avulsa': {
                    const a = await prismaClient_1.prisma.atividadeAvulsa.findUnique({ where: { id: ref.id }, select: { nome: true } });
                    return a?.nome ?? 'atividade';
                }
            }
        }
        catch { /* nome é enfeite: cai no genérico */ }
        return 'card';
    }
    // ── Leitura ──────────────────────────────────────────────────────────────
    /**
     * O histórico do card, mais recente primeiro. Lente pessoal: só o ledger
     * pessoal de quem pede. Lente do grupo: membro; eventos com valores só para
     * quem vê o financeiro do grupo (financeiro/visualizar). Anúncio: soma o
     * histórico próprio dele (título, preço, estoque, fotos, aprovação…).
     */
    static async listar(userId, tipo, id, grupoId) {
        if (!exports.CARD_TIPOS.includes(tipo))
            throw new errorHandler_1.ValidationError('Tipo de card inválido');
        let verFinanceiro = true;
        let verProdutos = true;
        if (grupoId) {
            verFinanceiro = await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', 'visualizar');
            verProdutos = await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, grupoId, 'produtos', 'visualizar');
        }
        const rows = await prismaClient_1.prisma.cardHistorico.findMany({
            where: {
                entidade_tipo: tipo, entidade_id: id,
                ...(grupoId ? { grupo_id: grupoId } : { usuario_id: userId }),
                ...(verFinanceiro ? {} : { area: 'producao' }),
            },
            orderBy: { registrado_em: 'desc' },
            take: 300,
            select: { id: true, area: true, acao: true, descricao: true, registrado_por: true, registrado_em: true },
        });
        const itens = rows.map((r) => ({ id: r.id, area: r.area, acao: r.acao, descricao: r.descricao, em: r.registrado_em, usuario_id: r.registrado_por }));
        if (tipo === 'anuncio' && verProdutos) {
            // O histórico próprio do anúncio (o mesmo do Mercado), já com o perfil.
            const doAnuncio = await produtoVendaService_1.ProdutoVendaService.historico(userId, id, grupoId).catch(() => []);
            doAnuncio.forEach((e, i) => itens.push({
                id: `anuncio:${i}`, area: 'producao', acao: `anuncio_${e.tipo}`, descricao: null,
                tipo: e.tipo, detalhe: e.detalhe, em: new Date(e.em), usuario_id: null, usuario: e.usuario,
            }));
        }
        itens.sort((a, b) => b.em.getTime() - a.em.getTime());
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)(itens.map((i) => i.usuario_id).filter((x) => !!x));
        return itens.map(({ usuario_id, ...i }) => ({
            ...i,
            usuario: i.usuario ?? (usuario_id ? perfis.get(usuario_id) ?? null : null),
        }));
    }
}
exports.CardHistoricoService = CardHistoricoService;
CardHistoricoService.brl = brl;
CardHistoricoService.dataBr = dataBr;
//# sourceMappingURL=cardHistoricoService.js.map