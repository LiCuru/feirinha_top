import { sanitizeString } from '../../middleware/validation';
import { FORMATO_CATALOGO, VERSAO_CATALOGO, MAX_CIDADES, MAX_ETIQUETAS, MAX_IMAGENS, MAX_PRODUCOES } from './federacaoConfig';
import { BuscaRecusada, validarUrlExterna } from './buscaSegura';
import type { CidadeCatalogo } from './catalogoService';

/**
 * Entrada do catálogo de OUTRA feirinha (D116). Tudo aqui é dado não
 * confiável: quem escreveu o JSON é outro servidor, que pode estar errado,
 * desatualizado ou mal-intencionado. Função pura — recebe o que veio, devolve
 * só o que passa, no formato e nos limites que esta feirinha aceita.
 *
 * O que NUNCA se aproveita do catálogo, mesmo que venha: link pronto,
 * destaque, estoque, avaliação, contato. Campo desconhecido é ignorado.
 * Anúncio fora do formato é descartado, sem derrubar os outros.
 */
export interface AnuncioEntrada {
    id_origem: string;
    titulo: string;
    descricao: string | null;
    preco_min: number | null;
    preco_max: number | null;
    unidade: string | null;
    criado_em: Date;
    imagens: string[];
    /** Produções vinculadas: identificador da atividade na origem + a foto dela. */
    producoes: Array<{ id: string; imagem: string }>;
    etiquetas: string[];
    vendedor_tipo: 'pessoa' | 'grupo';
    vendedor_nome: string;
    vendedor_slug: string | null;
    entrega: { local: boolean; retirada: boolean; correios: boolean; origem: CidadeCatalogo | null; cidades: CidadeCatalogo[] };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// O mesmo formato do @ das vitrines (usernameSlugSchema): é com ele que o link é montado.
const SLUG = /^[a-z0-9_-]{3,80}$/;
const PRECO_MAX = 10_000_000;

function texto(v: unknown, max: number): string | null {
    if (typeof v !== 'string') return null;
    // Sem caracteres de controle; o mesmo saneamento dos textos digitados aqui.
    // Corta ANTES de sanear (A03-2): o texto vem de outro servidor e pode ter
    // megabytes; sanear tudo para depois aproveitar `max` caracteres era
    // trabalho que o par escolhia o tamanho.
    const limpo = sanitizeString(v.slice(0, max * 4).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')).trim();
    return limpo ? limpo.slice(0, max) : null;
}

function preco(v: unknown): number | null {
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= PRECO_MAX ? Math.round(v * 100) / 100 : null;
}

function cidade(v: any): CidadeCatalogo | null {
    if (!v || typeof v !== 'object') return null;
    const nome = texto(v.cidade, 80);
    const uf = typeof v.uf === 'string' ? v.uf.trim().toUpperCase() : '';
    if (!nome || !/^[A-Z]{2}$/.test(uf)) return null;
    const ibge = typeof v.ibge === 'string' && /^\d{7}$/.test(v.ibge) ? v.ibge : null;
    return { cidade: nome, uf, ibge };
}

function imagem(v: unknown): string | null {
    try {
        const u = validarUrlExterna(v);
        return u.toString();
    } catch (e) {
        if (e instanceof BuscaRecusada) return null;
        throw e;
    }
}

/** Uma produção só entra com identificador no formato certo E foto aceitável; repetida sai. */
function producoes(v: unknown): Array<{ id: string; imagem: string }> {
    const vistas = new Set<string>();
    const out: Array<{ id: string; imagem: string }> = [];
    for (const p of Array.isArray(v) ? v : []) {
        if (!p || typeof p !== 'object' || typeof (p as any).id !== 'string' || !UUID.test((p as any).id)) continue;
        const id = ((p as any).id as string).toLowerCase();
        const foto = imagem((p as any).imagem);
        if (!foto || vistas.has(id)) continue;
        vistas.add(id);
        out.push({ id, imagem: foto });
        if (out.length >= MAX_PRODUCOES) break;
    }
    return out;
}

export function normalizarAnuncio(bruto: any, agora: Date): AnuncioEntrada | null {
    if (!bruto || typeof bruto !== 'object') return null;
    if (typeof bruto.id !== 'string' || !UUID.test(bruto.id)) return null;
    const titulo = texto(bruto.titulo, 200);
    if (!titulo) return null;
    const v = bruto.vendedor;
    if (!v || typeof v !== 'object' || (v.tipo !== 'pessoa' && v.tipo !== 'grupo')) return null;
    const vendedorNome = texto(v.nome, 120);
    if (!vendedorNome) return null;
    const criado = new Date(typeof bruto.criado_em === 'string' ? bruto.criado_em : NaN);
    if (Number.isNaN(criado.getTime())) return null;

    const e = bruto.entrega && typeof bruto.entrega === 'object' ? bruto.entrega : {};
    const precoMin = preco(bruto.preco_min);
    const precoMax = preco(bruto.preco_max);
    return {
        id_origem: bruto.id.toLowerCase(),
        titulo,
        descricao: texto(bruto.descricao, 2000),
        preco_min: precoMin,
        preco_max: precoMax != null && precoMin != null && precoMax < precoMin ? precoMin : precoMax,
        unidade: texto(bruto.unidade, 40),
        // Data no futuro não coloca ninguém no topo: vale, no máximo, agora.
        criado_em: criado.getTime() > agora.getTime() ? agora : criado,
        imagens: (Array.isArray(bruto.imagens) ? bruto.imagens : [])
            .map(imagem).filter((u: string | null): u is string => !!u).slice(0, MAX_IMAGENS),
        producoes: producoes(bruto.producoes),
        etiquetas: [...new Set((Array.isArray(bruto.etiquetas) ? bruto.etiquetas : [])
            .map((t: unknown) => texto(t, 40)).filter((t: string | null): t is string => !!t))].slice(0, MAX_ETIQUETAS) as string[],
        vendedor_tipo: v.tipo,
        vendedor_nome: vendedorNome,
        vendedor_slug: typeof v.slug === 'string' && SLUG.test(v.slug) ? v.slug : null,
        entrega: {
            local: e.local === true,
            retirada: e.retirada === true,
            correios: e.correios === true,
            origem: cidade(e.origem),
            cidades: (Array.isArray(e.cidades) ? e.cidades : []).map(cidade).filter((c: CidadeCatalogo | null): c is CidadeCatalogo => !!c).slice(0, MAX_CIDADES),
        },
    };
}

export function normalizarCatalogo(json: unknown, teto: number, agora: Date = new Date()): { anuncios: AnuncioEntrada[]; descartados: number; alem_do_teto: number } {
    const c = json as any;
    if (!c || typeof c !== 'object' || c.formato !== FORMATO_CATALOGO) throw new BuscaRecusada('O endereço não respondeu um catálogo de feirinha');
    if (c.versao !== VERSAO_CATALOGO) throw new BuscaRecusada(`Versão de catálogo não suportada (${String(c.versao).slice(0, 10)})`);
    if (!Array.isArray(c.anuncios)) throw new BuscaRecusada('Catálogo sem a lista de anúncios');

    const vistos = new Set<string>();
    const anuncios: AnuncioEntrada[] = [];
    let descartados = 0;
    let alemDoTeto = 0;
    for (const bruto of c.anuncios) {
        const a = normalizarAnuncio(bruto, agora);
        if (!a || vistos.has(a.id_origem)) { descartados++; continue; }
        if (anuncios.length >= teto) { alemDoTeto++; continue; }
        vistos.add(a.id_origem);
        anuncios.push(a);
    }
    return { anuncios, descartados, alem_do_teto: alemDoTeto };
}
