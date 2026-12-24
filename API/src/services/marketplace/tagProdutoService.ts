import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ModeracaoEventoService } from '../security/moderacaoEventoService';

/**
 * Etiquetas de produto (2026-10-26): categorias livres que a pessoa (ou o
 * grupo, sob a lente) põe nos anúncios — "doces", "artesanato", "horta" — para
 * Finanças mostrar um card por etiqueta somando o que cada categoria vendeu
 * e gastou. São do DONO da venda: as do grupo valem só no grupo; as pessoais,
 * só fora. Nome livre, sem repetição (sem diferença de maiúsculas e espaços);
 * até 4 por anúncio (2026-11-28: o card mostra duas por linha; o
 * produto da Produção segue com até 10). Editáveis no cadastro/edição do anúncio (Mercado) e no
 * card do anúncio em Finanças.
 */
export interface TagRef { id: string; nome: string }
export type DonoTag = { usuarioId: string; grupoId?: null } | { grupoId: string; usuarioId?: null };

const NOME_MAX = 40;
/** Anúncio: até 4 (2026-11-28) — duas linhas de duas no card. */
export const MAX_POR_ANUNCIO = 4;
/** Produto da Produção/Finanças: segue com até 10. */
export const MAX_POR_PRODUTO = 10;

/** Chave de igualdade: espaços normalizados, minúsculas. */
export function chaveDaTag(nome: string): string {
    return nome.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Chave de JUNÇÃO para quem compra (2026-12-05, D116): o filtro do Mercado e as
 * sugestões juntam "Doce", "doces" e "DOCES", "hortaliça" e "hortalicas" numa
 * categoria só — entre vendedoras e entre feirinhas. É um radical, não uma
 * palavra: nunca é mostrada (o nome exibido é a grafia mais usada).
 *
 * NÃO substitui `chaveDaTag`: aquela é a igualdade das etiquetas de CADA dona
 * (Finanças, "Por etiqueta"), e ali "doce" e "doces" continuam sendo o que a
 * pessoa digitou.
 *
 * Por palavra: plural pelas regras seguras do português, depois sem acento,
 * depois sem o "e" final (assim "doce"/"doces" e "árvore"/"árvores" caem
 * juntos sem precisar saber qual é o singular). Regra em dúvida não junta.
 */
const SINGULAR_EM_S = new Set(['lapis', 'tenis', 'pires', 'onibus', 'cactus', 'virus', 'atlas', 'bonus', 'gratis', 'simples']);
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function radicalDaPalavra(palavra: string): string {
    const plano = semAcento(palavra);
    if (plano.length <= 3 || SINGULAR_EM_S.has(plano)) return plano;
    let w = palavra;
    if (/(ões|ães|ãos)$/.test(w)) w = w.replace(/(ões|ães|ãos)$/, 'ão');
    else if (/éis$/.test(w)) w = w.replace(/éis$/, 'el');
    else if (/óis$/.test(w)) w = w.replace(/óis$/, 'ol');
    else if (/ais$/.test(w) && w.length >= 5) w = w.replace(/ais$/, 'al');
    else if (/ns$/.test(w)) w = w.replace(/ns$/, 'm');
    else if (/zes$/.test(w)) w = w.replace(/zes$/, 'z');
    else if (/es$/.test(w)) w = w.replace(/es$/, '');
    else if (/[aeiouáéíóúâêôãõ]s$/.test(w)) w = w.slice(0, -1);
    w = semAcento(w);
    if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
    return w;
}

export function chaveDeJuncao(nome: string): string {
    let chave = chaveDaTag(nome);
    // Até estabilizar: a chave volta do app como filtro e precisa cair nela mesma.
    for (let i = 0; i < 4; i++) {
        const proxima = chave.split(' ').map(radicalDaPalavra).join(' ');
        if (proxima === chave) break;
        chave = proxima;
    }
    return chave;
}

/** Etiqueta da feira: o mesmo nome (pela chave de junção) somado entre todos os donos. */
export interface EtiquetaDaFeira { chave: string; nome: string; anuncios: number }

/**
 * Junta as etiquetas de vários anúncios pelo NOME (chave de junção: sem
 * acento, singular e plural juntos), não pelo id: cada
 * dono tem a sua linha "hortaliças", mas para quem compra é uma categoria só.
 * `porAnuncio` = a lista de nomes de cada anúncio. O nome mostrado é a grafia
 * mais usada; a ordem é do mais usado para o menos, depois alfabética.
 */
export function etiquetasDaFeira(porAnuncio: string[][], limite: number): EtiquetaDaFeira[] {
    const acc = new Map<string, { anuncios: number; grafias: Map<string, number> }>();
    for (const nomes of porAnuncio) {
        const vistas = new Set<string>();
        for (const nome of nomes) {
            const chave = chaveDeJuncao(nome);
            if (!chave || vistas.has(chave)) continue;
            vistas.add(chave);
            const e = acc.get(chave) ?? { anuncios: 0, grafias: new Map<string, number>() };
            e.anuncios += 1;
            e.grafias.set(nome, (e.grafias.get(nome) ?? 0) + 1);
            acc.set(chave, e);
        }
    }
    return [...acc.entries()]
        .map(([chave, e]) => ({
            chave,
            nome: [...e.grafias.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))[0][0],
            anuncios: e.anuncios,
        }))
        .sort((a, b) => b.anuncios - a.anuncios || a.chave.localeCompare(b.chave, 'pt-BR'))
        .slice(0, limite);
}

function whereDono(dono: DonoTag) {
    return dono.grupoId ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId!, grupo_id: null };
}

export class TagProdutoService {
    /** Lista de nomes vinda do body: só texto, aparada, sem repetidos, até `max`, até 40 letras. */
    static normalizar(valor: unknown, max: number = MAX_POR_PRODUTO): string[] {
        if (valor === undefined || valor === null) return [];
        if (!Array.isArray(valor)) throw new ValidationError('tags deve ser uma lista de nomes');
        const vistos = new Set<string>();
        const out: string[] = [];
        for (const v of valor) {
            if (typeof v !== 'string') throw new ValidationError('Etiqueta inválida');
            const nome = v.trim().replace(/\s+/g, ' ');
            if (!nome) continue;
            if (nome.length > NOME_MAX) throw new ValidationError(`Etiqueta muito longa (máximo ${NOME_MAX} letras)`);
            const k = chaveDaTag(nome);
            if (vistos.has(k)) continue;
            vistos.add(k);
            out.push(nome);
        }
        if (out.length > max) throw new ValidationError(`No máximo ${max} etiquetas por ${max === MAX_POR_ANUNCIO ? 'anúncio' : 'produto'}`);
        return out;
    }

    /** As etiquetas do dono, com quantos anúncios (vivos) e produtos cada uma tem. */
    static async listar(dono: DonoTag): Promise<Array<TagRef & { anuncios: number; produtos: number }>> {
        const rows = await prisma.produtoTag.findMany({
            where: whereDono(dono),
            orderBy: { nome_chave: 'asc' },
            select: { id: true, nome: true, _count: { select: { anuncios: { where: { produto: { excluido_em: null } } }, produtos_artesanais: { where: { produto: { deleted_at: null } } } } } },
        });
        return rows.map((r) => ({ id: r.id, nome: r.nome, anuncios: r._count.anuncios, produtos: r._count.produtos_artesanais }));
    }

    /** Garante que cada nome exista para o dono (cria o que falta). Devolve na ordem pedida. */
    static async garantir(dono: DonoTag, nomes: string[], userId: string): Promise<TagRef[]> {
        if (!nomes.length) return [];
        const chaves = nomes.map(chaveDaTag);
        const existentes = await prisma.produtoTag.findMany({
            where: { ...whereDono(dono), nome_chave: { in: chaves } },
            select: { id: true, nome: true, nome_chave: true },
        });
        const porChave = new Map(existentes.map((t) => [t.nome_chave, t]));
        for (let i = 0; i < nomes.length; i++) {
            if (porChave.has(chaves[i])) continue;
            const criada = await prisma.produtoTag.create({
                data: { usuario_id: dono.grupoId ? null : dono.usuarioId!, grupo_id: dono.grupoId ?? null, nome: nomes[i], nome_chave: chaves[i], created_by: userId },
                select: { id: true, nome: true, nome_chave: true },
            });
            porChave.set(criada.nome_chave, criada);
        }
        return chaves.map((k) => { const t = porChave.get(k)!; return { id: t.id, nome: t.nome }; });
    }

    /**
     * Define o conjunto de etiquetas de um anúncio (substitui). Quem chama já
     * conferiu que pode gerenciar o anúncio; o dono das etiquetas é o dono da
     * venda (grupo ou pessoa). Etiqueta que ficou sem anúncio é apagada — a
     * lista de sugestões só tem o que está em uso.
     */
    static async definirDoAnuncio(produtoId: string, nomesCrus: unknown, userId: string): Promise<TagRef[]> {
        const pv = await prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true } });
        if (!pv) throw new NotFoundError('Produto');
        const dono: DonoTag = pv.grupo_vendedor_id ? { grupoId: pv.grupo_vendedor_id } : { usuarioId: pv.usuario_vendedor_id! };
        const antes = await prisma.produtoVendaTag.findMany({ where: { produto_id: produtoId }, select: { tag_id: true, tag: { select: { nome: true } } } });
        const atuais = antes.map((a) => a.tag_id);
        const depois = await this.substituir(dono, atuais, nomesCrus, userId, MAX_POR_ANUNCIO, {
            tirar: (tx, ids) => tx.produtoVendaTag.deleteMany({ where: { produto_id: produtoId, tag_id: { in: ids } } }),
            por: (tx, ids) => tx.produtoVendaTag.createMany({ data: ids.map((tag_id) => ({ produto_id: produtoId, tag_id, created_by: userId })) }),
        });
        // Histórico do anúncio (2026-12-20): cada etiqueta posta ou tirada vira
        // um evento, com o nome dela e quem mexeu. Vale para o cadastro, a
        // edição, a janela de etiquetas do card e a correção pela moderação.
        const idsDepois = new Set(depois.map((t) => t.id));
        const idsAntes = new Set(atuais);
        const eventos = [
            ...antes.filter((a) => !idsDepois.has(a.tag_id)).map((a) => ({ tipo: 'etiqueta_removida', detalhe: a.tag.nome })),
            ...depois.filter((t) => !idsAntes.has(t.id)).map((t) => ({ tipo: 'etiqueta_adicionada', detalhe: t.nome })),
        ];
        if (eventos.length) {
            await prisma.produtoEvento.createMany({ data: eventos.map((e) => ({ produto_id: produtoId, tipo: e.tipo, detalhe: e.detalhe, created_by: userId })) });
        }
        return depois;
    }

    /**
     * Sugestões para quem cadastra (2026-11-19): as etiquetas mais usadas na
     * feira inteira, somadas pelo nome. Só as de anúncios ativos e não
     * apagados — o que já é público nos cards. Serve para a pessoa tocar numa
     * que já existe ("hortaliças") em vez de criar uma variação ("horta").
     */
    static async sugestoes(limite = 30): Promise<EtiquetaDaFeira[]> {
        const rows = await prisma.produtoVendaTag.findMany({
            where: { produto: { ativo: true, excluido_em: null } },
            select: { produto_id: true, tag: { select: { nome: true } } },
            take: 20000,
        });
        const porAnuncio = new Map<string, string[]>();
        for (const r of rows) {
            const l = porAnuncio.get(r.produto_id) ?? [];
            l.push(r.tag.nome);
            porAnuncio.set(r.produto_id, l);
        }
        return etiquetasDaFeira([...porAnuncio.values()], limite);
    }

    /**
     * Moderação da plataforma (2026-11-19): quem tem `moderacao / gerenciar`
     * corrige as etiquetas de QUALQUER anúncio — põe a que faltou, troca a
     * errada. A etiqueta continua sendo do dono da venda (aparece nas
     * Finanças dele, em "Por etiqueta"); a troca fica na linha do tempo do
     * anúncio com o antes e o depois. A rota confere o grant.
     */
    static async definirPelaModeracao(produtoId: string, nomesCrus: unknown, moderadorId: string): Promise<TagRef[]> {
        const pv = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: { usuario_vendedor_id: true, tags: { select: { tag: { select: { nome: true } } } } },
        });
        if (!pv) throw new NotFoundError('Produto');
        const lista = (nomes: string[]) => nomes.length ? [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ') : 'nenhuma';
        const antes = pv.tags.map((t) => t.tag.nome);
        const depois = await this.definirDoAnuncio(produtoId, nomesCrus, moderadorId);
        const mudou = lista(antes.map(chaveDaTag)) !== lista(depois.map((t) => chaveDaTag(t.nome)));
        if (mudou) {
            await ModeracaoEventoService.registrar({
                alvoTipo: 'produto', alvoId: produtoId, acao: 'etiquetas_alteradas',
                motivo: `Antes: ${lista(antes)}. Depois: ${lista(depois.map((t) => t.nome))}.`,
                usuarioId: pv.usuario_vendedor_id, produtoId, por: moderadorId,
            });
        }
        return depois;
    }

    /** O mesmo para o PRODUTO (card de Produção/Finanças) — 2026-10-26. */
    static async definirDoProduto(produtoArtesanalId: string, nomesCrus: unknown, userId: string): Promise<TagRef[]> {
        const pa = await prisma.produtoArtesanal.findUnique({ where: { id: produtoArtesanalId }, select: { created_by: true, grupo_id: true } });
        if (!pa) throw new NotFoundError('Produto');
        const dono: DonoTag = pa.grupo_id ? { grupoId: pa.grupo_id } : { usuarioId: pa.created_by };
        const atuais = (await prisma.produtoArtesanalTag.findMany({ where: { produto_artesanal_id: produtoArtesanalId }, select: { tag_id: true } })).map((a) => a.tag_id);
        return this.substituir(dono, atuais, nomesCrus, userId, MAX_POR_PRODUTO, {
            tirar: (tx, ids) => tx.produtoArtesanalTag.deleteMany({ where: { produto_artesanal_id: produtoArtesanalId, tag_id: { in: ids } } }),
            por: (tx, ids) => tx.produtoArtesanalTag.createMany({ data: ids.map((tag_id) => ({ produto_artesanal_id: produtoArtesanalId, tag_id, created_by: userId })) }),
        });
    }

    /** Substitui o conjunto de um alvo; etiqueta que ficou sem anúncio E sem produto é apagada. */
    private static async substituir(
        dono: DonoTag, atuais: string[], nomesCrus: unknown, userId: string, max: number,
        ops: { tirar: (tx: any, ids: string[]) => Promise<unknown>; por: (tx: any, ids: string[]) => Promise<unknown> },
    ): Promise<TagRef[]> {
        const nomes = this.normalizar(nomesCrus, max);
        const tags = await this.garantir(dono, nomes, userId);
        const querIds = new Set(tags.map((t) => t.id));
        const temIds = new Set(atuais);
        const tirar = [...temIds].filter((id) => !querIds.has(id));
        const por = tags.filter((t) => !temIds.has(t.id)).map((t) => t.id);
        await prisma.$transaction(async (tx) => {
            if (tirar.length) await ops.tirar(tx, tirar);
            if (por.length) await ops.por(tx, por);
            if (tirar.length) await tx.produtoTag.deleteMany({ where: { id: { in: tirar }, anuncios: { none: {} }, produtos_artesanais: { none: {} } } });
        });
        return tags;
    }

    /** Etiquetas de vários produtos (artesanais) de uma vez. */
    static async porProdutoArtesanal(ids: string[]): Promise<Map<string, TagRef[]>> {
        const out = new Map<string, TagRef[]>();
        if (!ids.length) return out;
        const rows = await prisma.produtoArtesanalTag.findMany({
            where: { produto_artesanal_id: { in: ids } },
            select: { produto_artesanal_id: true, tag: { select: { id: true, nome: true } } },
        });
        for (const r of rows) {
            const lista = out.get(r.produto_artesanal_id) ?? [];
            lista.push({ id: r.tag.id, nome: r.tag.nome });
            out.set(r.produto_artesanal_id, lista);
        }
        for (const lista of out.values()) lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        return out;
    }

    /** Etiquetas de vários anúncios de uma vez, por id do anúncio. */
    static async porProduto(produtoIds: string[]): Promise<Map<string, TagRef[]>> {
        const out = new Map<string, TagRef[]>();
        if (!produtoIds.length) return out;
        const rows = await prisma.produtoVendaTag.findMany({
            where: { produto_id: { in: produtoIds } },
            select: { produto_id: true, tag: { select: { id: true, nome: true, nome_chave: true } } },
        });
        for (const r of rows) {
            const lista = out.get(r.produto_id) ?? [];
            lista.push({ id: r.tag.id, nome: r.tag.nome });
            out.set(r.produto_id, lista);
        }
        for (const lista of out.values()) lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        return out;
    }
}
