import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { LocalRef, CidadeCobertura, areaCobreDestino, municipioResolvivel } from '../marketplace/marketplaceUtils';
import { federacaoAtiva, VALIDADE_MS } from './federacaoConfig';

/**
 * Anúncios de outras feirinhas no feed daqui (D116).
 *
 * Entram na MESMA lista do Mercado, com os mesmos filtros e a mesma ordem
 * dos de casa. O que muda é só o que o cartão faz: não tem carrinho, e o
 * toque leva à feirinha de origem.
 *
 * Os links são montados AQUI, com o endereço que a operadora cadastrou na
 * lista de confiança + o identificador (já conferido na entrada). Nada que
 * veio do catálogo é usado como link.
 */
export interface ItemFederado {
    id: string;
    federado: { feirinha_id: string; feirinha_nome: string; url_anuncio: string; url_vendedor: string | null };
    titulo: string;
    descricao: string | null;
    preco_min: number | null;
    preco_max: number | null;
    preco: number | null;
    unidade: string | null;
    imagens: Array<{ id: string; imagem_url: string; principal: boolean }>;
    /** Produções vinculadas: a foto (cópia nossa) e o link da página dela na feirinha de origem. */
    producoes: Array<{ id: string; imagem_url: string; url: string }>;
    tags: Array<{ id: string; nome: string }>;
    created_at: Date;
    /** Destaque não viaja: anúncio de fora nunca entra destacado. */
    destaque: false;
    vendedor_nome: string;
    vendedor_tipo: 'pessoa' | 'grupo';
    entrega_local_disponivel: boolean;
    entrega_retirada_disponivel: boolean;
    entrega_correios_disponivel: boolean;
    entrega_local_confirmada: boolean;
}

/**
 * Vai no fim dos links do anúncio e da produção. A feirinha de origem lê a
 * marca e mostra a quem chega um "Voltar" que leva ao feed DELA (a pessoa
 * abriu a página numa aba nova, sem nada para onde voltar). Par de
 * frontend/src/utils/chegadaDeOutraFeirinha.ts. Feirinha que não conhece a
 * marca só a ignora.
 */
export const MARCA_DE_CHEGADA = '?de=feirinha';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const num = (v: unknown): number | null => (v == null ? null : Number(v));

function cidadeParaLocal(c: any): LocalRef | null {
    if (!c || typeof c.cidade !== 'string' || typeof c.uf !== 'string') return null;
    return { localidade: c.cidade, uf: c.uf, ibge_code: typeof c.ibge === 'string' ? c.ibge : null };
}

/**
 * Memória do feed (2026-12-07). O Mercado é público e pede esta lista a cada
 * visita; sem memória, cada visita relia do banco TODOS os anúncios de fora
 * (até o teto de cada feirinha) — um jeito barato de derrubar o servidor. Os
 * anúncios de fora só mudam na busca dos catálogos (30 em 30 min) e na
 * moderação, e as duas limpam a memória na hora (limparCacheDoFeed). O que é
 * de cada visitante (selos de entrega pela cidade dele) é calculado depois,
 * em cima da lista lembrada.
 *
 * Nos testes a memória fica desligada (cada teste mexe no banco direto);
 * definirCacheDoFeed liga para o teste que a confere.
 */
let cacheMs = process.env.NODE_ENV === 'test' ? 0 : 60 * 1000;
type FeirinhaNoAr = { id: string; nome: string; url_site: string; linhas: any[] };
let cache: { em: number; feirinhas: FeirinhaNoAr[] } | null = null;
let carregando: Promise<FeirinhaNoAr[]> | null = null;
// Muda a cada limpeza: uma leitura que começou ANTES da limpeza não é guardada.
let geracao = 0;

export function limparCacheDoFeed(): void { cache = null; carregando = null; geracao++; }
export function definirCacheDoFeed(ms: number): void { cacheMs = ms; limparCacheDoFeed(); }

async function lerDoBanco(): Promise<FeirinhaNoAr[]> {
    const limite = new Date(Date.now() - VALIDADE_MS);
    const feirinhas = await prisma.feirinhaConfiada.findMany({
        where: { ativa: true, ultimo_sucesso_em: { gte: limite } },
        select: { id: true, nome: true, url_site: true, ultimo_sucesso_em: true, teto_anuncios: true },
    });
    const out: FeirinhaNoAr[] = [];
    for (const f of feirinhas) {
        const linhas = await prisma.anuncioFederado.findMany({
            where: { feirinha_id: f.id, oculto_em: null, confirmado_em: { gte: f.ultimo_sucesso_em! } },
            orderBy: { data_ordenacao: 'desc' },
            take: f.teto_anuncios,
        });
        out.push({ id: f.id, nome: f.nome, url_site: f.url_site, linhas });
    }
    return out;
}

/** A lista lembrada; várias visitas ao mesmo tempo esperam UMA leitura só. */
async function noAr(): Promise<FeirinhaNoAr[]> {
    if (cacheMs <= 0) return lerDoBanco();
    if (cache && Date.now() - cache.em < cacheMs) return cache.feirinhas;
    if (!carregando) {
        const minha = geracao;
        const leitura: Promise<FeirinhaNoAr[]> = lerDoBanco()
            .then((feirinhas) => { if (minha === geracao) cache = { em: Date.now(), feirinhas }; return feirinhas; })
            .finally(() => { if (carregando === leitura) carregando = null; });
        carregando = leitura;
    }
    return carregando;
}

export class AnuncioFederadoService {
    /**
     * O que está no ar agora: feirinha ativa, última busca boa dentro da
     * validade, anúncio confirmado nessa busca e não escondido pela moderação.
     * `comprador` (o pin de quem navega) decide os selos de entrega, pela mesma
     * regra dos anúncios de casa: município de origem + cidades declaradas.
     */
    static async paraOFeed(comprador: LocalRef | null = null): Promise<ItemFederado[]> {
        if (!federacaoAtiva()) return [];
        const feirinhas = await noAr();
        const temPin = municipioResolvivel(comprador);
        const out: ItemFederado[] = [];
        for (const f of feirinhas) {
            const linhas = f.linhas;
            for (const l of linhas) {
                const e = (l.entrega ?? {}) as any;
                const origem = cidadeParaLocal(e.origem);
                const cidades: CidadeCobertura[] = (Array.isArray(e.cidades) ? e.cidades : [])
                    .map(cidadeParaLocal)
                    .filter((c: LocalRef | null): c is LocalRef => !!c && !!c.localidade && !!c.uf)
                    .map((c: LocalRef) => ({ cidade: c.localidade!, uf: c.uf!, ibge_code: c.ibge_code }));
                const cobre = temPin ? areaCobreDestino(origem, cidades, comprador) : true;
                const fotos = (Array.isArray(l.imagens) ? l.imagens : []) as any[];
                const precoMin = num(l.preco_min);
                out.push({
                    id: l.id,
                    federado: {
                        feirinha_id: f.id,
                        feirinha_nome: f.nome,
                        url_anuncio: `${f.url_site}/produto/${encodeURIComponent(l.id_origem)}${MARCA_DE_CHEGADA}`,
                        url_vendedor: l.vendedor_slug
                            ? `${f.url_site}/${l.vendedor_tipo === 'grupo' ? 'g' : 'u'}/${encodeURIComponent(l.vendedor_slug)}`
                            : null,
                    },
                    titulo: l.titulo,
                    descricao: l.descricao,
                    preco_min: precoMin,
                    preco_max: num(l.preco_max),
                    preco: precoMin,
                    unidade: l.unidade,
                    imagens: fotos
                        .filter((x) => x && typeof x.url === 'string' && x.url && !x.producao)
                        .map((x, i) => ({ id: `${l.id}:${i}`, imagem_url: x.url as string, principal: i === 0 })),
                    producoes: fotos
                        .filter((x) => x && typeof x.url === 'string' && x.url && typeof x.producao === 'string' && UUID.test(x.producao))
                        .map((x) => ({ id: x.producao as string, imagem_url: x.url as string, url: `${f.url_site}/atividades/${encodeURIComponent(x.producao)}${MARCA_DE_CHEGADA}` })),
                    tags: ((Array.isArray(l.etiquetas) ? l.etiquetas : []) as unknown[])
                        .filter((t): t is string => typeof t === 'string')
                        .map((nome) => ({ id: `fed:${nome}`, nome })),
                    created_at: l.data_ordenacao,
                    destaque: false,
                    vendedor_nome: l.vendedor_nome,
                    vendedor_tipo: l.vendedor_tipo === 'grupo' ? 'grupo' : 'pessoa',
                    entrega_local_disponivel: e.local === true && cobre,
                    entrega_retirada_disponivel: e.retirada === true && cobre,
                    entrega_correios_disponivel: e.correios === true,
                    entrega_local_confirmada: temPin,
                });
            }
        }
        return out;
    }

    /**
     * Junta os de fora aos de casa na ordem padrão do feed: destaques primeiro
     * (só os de casa podem ter), depois os mais recentes. Ordenação estável:
     * entre os de casa a ordem que veio do banco não muda.
     */
    static mesclar<T extends { destaque?: boolean | null; created_at: Date | string }>(deCasa: T[], deFora: ItemFederado[]): Array<T | ItemFederado> {
        const todos: Array<T | ItemFederado> = [...deCasa, ...deFora];
        const t = (x: { created_at: Date | string }) => new Date(x.created_at).getTime();
        return todos
            .map((item, i) => ({ item, i }))
            .sort((a, b) =>
                Number(b.item.destaque === true) - Number(a.item.destaque === true)
                || t(b.item) - t(a.item)
                || a.i - b.i)
            .map((x) => x.item);
    }

    /** Moderação daqui: esconder um anúncio de fora (some do feed na hora; a busca não desfaz). */
    static async ocultar(id: string, motivo: unknown, userId: string) {
        const m = typeof motivo === 'string' ? motivo.trim().slice(0, 300) : '';
        if (m.length < 3) throw new ValidationError('Escreva o motivo (pelo menos 3 letras)');
        if (!(await prisma.anuncioFederado.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError('Anúncio não encontrado');
        console.log(`[Federação] anúncio de fora escondido: ${id} por ${userId}: ${m}`);
        const r = await prisma.anuncioFederado.update({ where: { id }, data: { oculto_em: new Date(), oculto_por: userId, oculto_motivo: m }, select: { id: true, oculto_em: true } });
        limparCacheDoFeed();
        return r;
    }

    static async mostrar(id: string) {
        if (!(await prisma.anuncioFederado.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError('Anúncio não encontrado');
        const r = await prisma.anuncioFederado.update({ where: { id }, data: { oculto_em: null, oculto_por: null, oculto_motivo: null }, select: { id: true, oculto_em: true } });
        limparCacheDoFeed();
        return r;
    }

    /** Os escondidos de uma feirinha, para a moderação poder mostrar de novo. */
    static async ocultos(feirinhaId: string) {
        return prisma.anuncioFederado.findMany({
            where: { feirinha_id: feirinhaId, oculto_em: { not: null } },
            orderBy: { oculto_em: 'desc' },
            select: { id: true, titulo: true, vendedor_nome: true, oculto_em: true, oculto_motivo: true },
            take: 200,
        });
    }
}
