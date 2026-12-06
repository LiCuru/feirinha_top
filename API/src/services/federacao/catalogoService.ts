import { prisma } from '../../prismaClient';
import { ProdutoVendaService } from '../marketplace/produtoVendaService';
import { fetchEntregaConfigs, EntregaOwnerConfig } from '../marketplace/marketplaceUtils';
import { FORMATO_CATALOGO, VERSAO_CATALOGO, nomeDestaFeirinha, MAX_IMAGENS, MAX_ETIQUETAS, MAX_CIDADES, MAX_ANUNCIOS_CATALOGO, MAX_PRODUCOES } from './federacaoConfig';

export { MAX_IMAGENS, MAX_ETIQUETAS, MAX_CIDADES, MAX_ANUNCIOS_CATALOGO };

/**
 * Catálogo público desta feirinha, para outras feirinhas lerem (D116).
 *
 * Regra de ouro (a mesma da prévia de link): NADA aqui mostra mais do que a
 * vitrine pública já mostra a um visitante deslogado. Por isso o catálogo é
 * montado em cima de `ProdutoVendaService.search` sem comprador e sem
 * usuária — os mesmos portões (estoque, aprovação, suspensão, mensalidade,
 * horário dos pedidos) valem aqui sem serem reescritos.
 *
 * O que NÃO viaja, de propósito:
 *   · estoque (envelhece entre uma busca e outra);
 *   · destaque (quem recebe decide o que destaca, senão uma feirinha
 *     marcaria tudo e tomaria o topo do feed das outras);
 *   · avaliações (nota declarada por outra feirinha não é verificável);
 *   · WhatsApp, e-mail, endereço e qualquer id de pessoa;
 *   · anúncios de quem desligou "aparecer em outras feirinhas".
 *
 * De quem vende vai o nome de exibição, se é pessoa ou grupo, e o `slug` da
 * vitrine — só quando a vitrine é pública. Quem recebe monta o link sozinho
 * (endereço cadastrado + slug); o catálogo nunca carrega link pronto.
 */

export interface CidadeCatalogo { cidade: string; uf: string; ibge: string | null }

export interface AnuncioCatalogo {
    id: string;
    titulo: string;
    descricao: string | null;
    preco_min: number | null;
    preco_max: number | null;
    unidade: string | null;
    criado_em: string;
    imagens: string[];
    /**
     * Produções de que o anúncio veio (o slide "Clique para ver a produção" do
     * cartão): o identificador da atividade e a foto dela. Só as que têm foto
     * com endereço https. Campo opcional, acrescentado em 2026-12-06 sem mudar
     * a versão: quem não o conhece ignora. A página da produção é pública na
     * feirinha de origem, e o link é montado por quem recebe.
     */
    producoes?: Array<{ id: string; imagem: string }>;
    etiquetas: string[];
    vendedor: { tipo: 'pessoa' | 'grupo'; nome: string; slug: string | null };
    entrega: {
        local: boolean;
        retirada: boolean;
        correios: boolean;
        origem: CidadeCatalogo | null;
        cidades: CidadeCatalogo[];
    };
}

export interface Catalogo {
    formato: typeof FORMATO_CATALOGO;
    versao: number;
    feirinha: { nome: string };
    gerado_em: string;
    anuncios: AnuncioCatalogo[];
}

const CACHE_MS = 5 * 60 * 1000;
let cache: { em: number; catalogo: Catalogo } | null = null;

/** Só para os testes: a próxima leitura monta de novo. */
export function limparCacheDoCatalogo(): void { cache = null; }

function cidadeDe(o: { localidade?: string | null; cidade?: string | null; uf?: string | null; ibge_code?: string | null } | null | undefined): CidadeCatalogo | null {
    const cidade = (o?.localidade ?? o?.cidade ?? '').trim();
    const uf = (o?.uf ?? '').trim().toUpperCase();
    if (!cidade || !uf) return null;
    return { cidade, uf, ibge: o?.ibge_code ?? null };
}

export class CatalogoService {
    static async catalogo(): Promise<Catalogo> {
        if (cache && Date.now() - cache.em < CACHE_MS) return cache.catalogo;
        const catalogo = await CatalogoService.montar();
        cache = { em: Date.now(), catalogo };
        return catalogo;
    }

    static async montar(): Promise<Catalogo> {
        // Todas as páginas da vitrine pública, na ordem padrão dela.
        const itens: any[] = [];
        for (let page = 1; itens.length < MAX_ANUNCIOS_CATALOGO; page++) {
            const r = await ProdutoVendaService.search({ page, pageSize: 60, forUserId: null, comprador: null });
            itens.push(...r.items);
            if (r.items.length === 0 || page * r.pageSize >= r.total) break;
        }

        const grupoIds = [...new Set(itens.map((i) => i.grupo_vendedor?.id).filter((x): x is string => !!x))];
        const userIds = [...new Set(itens.filter((i) => !i.grupo_vendedor?.id).map((i) => i.usuario_vendedor_id).filter((x): x is string => !!x))];
        const [usuarios, grupos, entrega] = await Promise.all([
            userIds.length
                ? prisma.usuario.findMany({ where: { id: { in: userIds } }, select: { id: true, perfil_publico: true, anuncios_viajam: true } })
                : Promise.resolve([]),
            grupoIds.length
                ? prisma.grupo.findMany({ where: { id: { in: grupoIds } }, select: { id: true, perfil_publico: true, anuncios_viajam: true } })
                : Promise.resolve([]),
            fetchEntregaConfigs(userIds, grupoIds),
        ]);
        const uInfo = new Map(usuarios.map((u) => [u.id, u]));
        const gInfo = new Map(grupos.map((g) => [g.id, g]));

        const anuncios: AnuncioCatalogo[] = [];
        for (const it of itens) {
            const titulo = (it.titulo ?? '').trim();
            if (!titulo) continue;
            const grupoId: string | undefined = it.grupo_vendedor?.id;
            const dono = grupoId ? gInfo.get(grupoId) : (it.usuario_vendedor_id ? uInfo.get(it.usuario_vendedor_id) : undefined);
            // Sem dono resolvido ou com a chave desligada: não viaja.
            if (!dono || dono.anuncios_viajam === false) continue;
            const cfg: EntregaOwnerConfig | undefined = grupoId
                ? entrega.grupos.get(grupoId)
                : entrega.usuarios.get(it.usuario_vendedor_id);
            const ref = grupoId ? it.grupo_vendedor : it.vendedor;
            const cidades = (cfg?.cidades ?? [])
                .map((c) => cidadeDe(c))
                .filter((c): c is CidadeCatalogo => !!c)
                .slice(0, MAX_CIDADES);
            anuncios.push({
                id: it.id,
                titulo: titulo.slice(0, 200),
                descricao: it.descricao ? String(it.descricao).slice(0, 2000) : null,
                preco_min: it.preco_min ?? null,
                preco_max: it.preco_max ?? null,
                unidade: it.unidade ?? null,
                criado_em: new Date(it.created_at).toISOString(),
                imagens: (it.imagens ?? [])
                    .slice()
                    .sort((a: any, b: any) => Number(b.principal === true) - Number(a.principal === true))
                    .map((i: any) => i.imagem_url)
                    .filter((u: unknown): u is string => typeof u === 'string' && u.startsWith('https://'))
                    .slice(0, MAX_IMAGENS),
                producoes: (it.atividades ?? [])
                    .filter((a: any) => a && typeof a.id === 'string' && typeof a.imagem_url === 'string' && a.imagem_url.startsWith('https://'))
                    .map((a: any) => ({ id: a.id as string, imagem: a.imagem_url as string }))
                    .slice(0, MAX_PRODUCOES),
                etiquetas: (it.tags ?? []).map((t: any) => String(t.nome)).slice(0, MAX_ETIQUETAS),
                vendedor: {
                    tipo: grupoId ? 'grupo' : 'pessoa',
                    nome: String(ref?.nome ?? (grupoId ? 'Grupo' : 'Vendedora')).slice(0, 120),
                    slug: dono.perfil_publico === true ? (ref?.username_slug ?? null) : null,
                },
                entrega: {
                    local: cfg?.entrega_local ?? false,
                    retirada: cfg?.retirada_local ?? false,
                    correios: !!it.enviavel_correios && !!cfg?.envio_correios,
                    origem: cidadeDe(cfg?.origem),
                    cidades,
                },
            });
        }

        return {
            formato: FORMATO_CATALOGO,
            versao: VERSAO_CATALOGO,
            feirinha: { nome: nomeDestaFeirinha() },
            gerado_em: new Date().toISOString(),
            anuncios,
        };
    }
}
