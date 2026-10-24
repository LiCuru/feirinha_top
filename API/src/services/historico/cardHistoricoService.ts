import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { ProdutoVendaService } from '../marketplace/produtoVendaService';

/**
 * Histórico do card (2026-10-23) — o "i" de cada card de produção e de Finanças.
 *
 * Card = entidade: anúncio, produto artesanal, espécie (dentro de um ledger)
 * ou atividade avulsa. O mesmo anúncio é o mesmo card nas duas abas, então o
 * histórico é um só. Cada linha é particionada como o ledger — grupo_id (lente
 * do grupo) XOR usuario_id (lente pessoal) — porque a espécie é compartilhada
 * por todo mundo: o histórico da "Alface" da Maria não é o da "Alface" do grupo.
 *
 * Gravar NUNCA derruba a operação: falha aqui vira log, não erro para a pessoa.
 * O anúncio já tinha histórico próprio (produto_evento + tabelas append-only,
 * ProdutoVendaService.historico) — a leitura junta os dois.
 */
export type CardTipo = 'anuncio' | 'produto_artesanal' | 'especie' | 'atividade_avulsa';
export type CardArea = 'producao' | 'financeiro';
export interface CardRef {
    tipo: CardTipo;
    id: string;
    /** Ledger: obrigatório para espécie; resolvido da própria entidade nos demais. */
    grupoId?: string | null;
    usuarioId?: string | null;
}
export const CARD_TIPOS: readonly CardTipo[] = ['anuncio', 'produto_artesanal', 'especie', 'atividade_avulsa'];

const brl = (v: unknown) => `R$ ${Number(v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dataBr = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10).split('-').reverse().join('/') : null);

export class CardHistoricoService {
    static brl = brl;
    static dataBr = dataBr;

    /** Dono do ledger do card, lido da entidade (espécie precisa vir no ref). */
    private static async ledgerDe(ref: CardRef): Promise<{ grupoId: string | null; usuarioId: string | null } | null> {
        if (ref.grupoId !== undefined || ref.usuarioId !== undefined) {
            return ref.grupoId ? { grupoId: ref.grupoId, usuarioId: null } : ref.usuarioId ? { grupoId: null, usuarioId: ref.usuarioId } : null;
        }
        switch (ref.tipo) {
            case 'anuncio': {
                const p = await prisma.produtoVenda.findUnique({ where: { id: ref.id }, select: { grupo_vendedor_id: true, usuario_vendedor_id: true } });
                return p ? (p.grupo_vendedor_id ? { grupoId: p.grupo_vendedor_id, usuarioId: null } : { grupoId: null, usuarioId: p.usuario_vendedor_id }) : null;
            }
            case 'produto_artesanal': {
                const p = await prisma.produtoArtesanal.findUnique({ where: { id: ref.id }, select: { grupo_id: true, created_by: true } });
                return p ? (p.grupo_id ? { grupoId: p.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: p.created_by }) : null;
            }
            case 'atividade_avulsa': {
                const a = await prisma.atividadeAvulsa.findUnique({ where: { id: ref.id }, select: { grupo_id: true, created_by: true } });
                return a ? (a.grupo_id ? { grupoId: a.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: a.created_by }) : null;
            }
            default:
                return null; // espécie sem ledger explícito: não há onde gravar
        }
    }

    /** Grava a mesma linha em cada card (sem repetir). Nunca lança. */
    static async registrar(ator: string | null, cards: (CardRef | null | undefined)[], area: CardArea, acao: string, descricao: string): Promise<void> {
        try {
            const vistos = new Set<string>();
            for (const ref of cards) {
                if (!ref?.id) continue;
                const chave = `${ref.tipo}:${ref.id}`;
                if (vistos.has(chave)) continue;
                vistos.add(chave);
                const ledger = await this.ledgerDe(ref);
                if (!ledger) continue;
                await prisma.cardHistorico.create({
                    data: {
                        entidade_tipo: ref.tipo, entidade_id: ref.id,
                        grupo_id: ledger.grupoId, usuario_id: ledger.usuarioId,
                        area, acao: acao.slice(0, 40), descricao: descricao.slice(0, 500),
                        registrado_por: ator,
                    },
                });
            }
        } catch (err) {
            console.error('[CardHistorico] falha ao gravar histórico', acao, err);
        }
    }

    // ── De onde vêm os cards de um evento ────────────────────────────────────
    /** A produção aparece no card do(s) anúncio(s) dela e no do produto/espécie. */
    static async cardsDaAtividade(atividadeId: string | null | undefined): Promise<CardRef[]> {
        if (!atividadeId) return [];
        const a = await prisma.atividade.findUnique({
            where: { id: atividadeId },
            select: {
                grupo_id: true, created_by: true, especie_id: true, produto_artesanal_id: true,
                planta_ou_semente: { select: { especie_id: true } },
                produtos_vinculados: { select: { produto_id: true } },
            },
        }).catch(() => null);
        if (!a) return [];
        const ledger = a.grupo_id ? { grupoId: a.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: a.created_by };
        const refs: CardRef[] = a.produtos_vinculados.map((v) => ({ tipo: 'anuncio' as const, id: v.produto_id }));
        if (a.produto_artesanal_id) refs.push({ tipo: 'produto_artesanal', id: a.produto_artesanal_id });
        const especie = a.especie_id ?? a.planta_ou_semente?.especie_id ?? null;
        if (especie && !a.produto_artesanal_id) refs.push({ tipo: 'especie', id: especie, ...ledger });
        return refs;
    }

    static async cardsDaPlanta(plantaId: string | null | undefined): Promise<CardRef[]> {
        if (!plantaId) return [];
        const p = await prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { especie_id: true, grupo_id: true, created_by: true } }).catch(() => null);
        if (!p?.especie_id) return [];
        return [{ tipo: 'especie', id: p.especie_id, ...(p.grupo_id ? { grupoId: p.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: p.created_by }) }];
    }

    /** Card(s) de uma linha do ledger: o alvo direto, ou a produção/planta do gasto de produção. */
    static async cardsDoLancamento(row: {
        especie_id?: string | null; produto_artesanal_id?: string | null; produto_venda_id?: string | null; atividade_avulsa_id?: string | null;
        atividade_id?: string | null; planta_ou_semente_id?: string | null; grupo_id?: string | null; created_by: string;
    }): Promise<CardRef[]> {
        const ledger = row.grupo_id ? { grupoId: row.grupo_id, usuarioId: null } : { grupoId: null, usuarioId: row.created_by };
        if (row.produto_venda_id) return [{ tipo: 'anuncio', id: row.produto_venda_id }];
        if (row.produto_artesanal_id) return [{ tipo: 'produto_artesanal', id: row.produto_artesanal_id }];
        if (row.especie_id) return [{ tipo: 'especie', id: row.especie_id, ...ledger }];
        if (row.atividade_avulsa_id) return [{ tipo: 'atividade_avulsa', id: row.atividade_avulsa_id }];
        if (row.atividade_id) return this.cardsDaAtividade(row.atividade_id);
        if (row.planta_ou_semente_id) return this.cardsDaPlanta(row.planta_ou_semente_id);
        return [];
    }

    /** Nome do card como a pessoa o vê (título do anúncio, nome do produto, espécie, atividade). */
    static async nomeDoCard(ref: CardRef): Promise<string> {
        try {
            switch (ref.tipo) {
                case 'anuncio': {
                    const p = await prisma.produtoVenda.findUnique({ where: { id: ref.id }, select: { titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } } } });
                    return p?.titulos[0]?.titulo ?? 'anúncio';
                }
                case 'produto_artesanal': {
                    const p = await prisma.produtoArtesanal.findUnique({ where: { id: ref.id }, select: { produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } });
                    return p?.produto_nomes[0]?.nome ?? 'produto';
                }
                case 'especie': {
                    const e = await prisma.especie.findUnique({ where: { id: ref.id }, select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } });
                    return e?.nomes_populares[0]?.nome_popular ?? e?.nome_cientifico ?? 'espécie';
                }
                case 'atividade_avulsa': {
                    const a = await prisma.atividadeAvulsa.findUnique({ where: { id: ref.id }, select: { nome: true } });
                    return a?.nome ?? 'atividade';
                }
            }
        } catch { /* nome é enfeite: cai no genérico */ }
        return 'card';
    }

    // ── Leitura ──────────────────────────────────────────────────────────────
    /**
     * O histórico do card, mais recente primeiro. Lente pessoal: só o ledger
     * pessoal de quem pede. Lente do grupo: membro; eventos com valores só para
     * quem vê o financeiro do grupo (financeiro/visualizar). Anúncio: soma o
     * histórico próprio dele (título, preço, estoque, fotos, aprovação…).
     */
    static async listar(userId: string, tipo: string, id: string, grupoId: string | null) {
        if (!(CARD_TIPOS as readonly string[]).includes(tipo)) throw new ValidationError('Tipo de card inválido');
        let verFinanceiro = true;
        let verProdutos = true;
        if (grupoId) {
            verFinanceiro = await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', 'visualizar');
            verProdutos = await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'produtos', 'visualizar');
        }
        const rows = await prisma.cardHistorico.findMany({
            where: {
                entidade_tipo: tipo, entidade_id: id,
                ...(grupoId ? { grupo_id: grupoId } : { usuario_id: userId }),
                ...(verFinanceiro ? {} : { area: 'producao' }),
            },
            orderBy: { registrado_em: 'desc' },
            take: 300,
            select: { id: true, area: true, acao: true, descricao: true, registrado_por: true, registrado_em: true },
        });
        type Item = { id: string; area: CardArea; acao: string; descricao: string | null; tipo?: string; detalhe?: string | null; em: Date; usuario_id: string | null; usuario?: unknown };
        const itens: Item[] = rows.map((r) => ({ id: r.id, area: r.area as CardArea, acao: r.acao, descricao: r.descricao, em: r.registrado_em, usuario_id: r.registrado_por }));
        if (tipo === 'anuncio' && verProdutos) {
            // O histórico próprio do anúncio (o mesmo do Mercado), já com o perfil.
            const doAnuncio = await ProdutoVendaService.historico(userId, id, grupoId).catch(() => [] as Awaited<ReturnType<typeof ProdutoVendaService.historico>>);
            doAnuncio.forEach((e, i) => itens.push({
                id: `anuncio:${i}`, area: 'producao', acao: `anuncio_${e.tipo}`, descricao: null,
                tipo: e.tipo, detalhe: e.detalhe, em: new Date(e.em), usuario_id: null, usuario: e.usuario,
            }));
        }
        itens.sort((a, b) => b.em.getTime() - a.em.getTime());
        const perfis = await fetchUserProfiles(itens.map((i) => i.usuario_id).filter((x): x is string => !!x));
        return itens.map(({ usuario_id, ...i }) => ({
            ...i,
            usuario: i.usuario ?? (usuario_id ? perfis.get(usuario_id) ?? null : null),
        }));
    }
}
