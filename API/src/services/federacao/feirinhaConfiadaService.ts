import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { SpacesService } from '../infra/spacesService';
import { ImageService } from '../content/imageService';
import { BuscaRecusada, buscarSeguro, validarUrlExterna } from './buscaSegura';
import { AnuncioEntrada, normalizarCatalogo } from './catalogoEntrada';
import { federacaoAtiva, VALIDADE_MS } from './federacaoConfig';

export { VALIDADE_MS };

/**
 * Lista de confiança e busca dos catálogos (D116).
 *
 * Esta feirinha PUXA; ninguém empurra. A operadora cadastra o endereço do
 * site de outra feirinha; de tempos em tempos (FederacaoBuscaService) o
 * catálogo dela é buscado, conferido e copiado para `anuncio_federado`.
 *
 * Validade: um anúncio de fora só aparece se veio na ÚLTIMA busca boa da
 * feirinha dele e se essa busca tem menos de VALIDADE_MS. Feirinha que sai
 * do ar, ou anúncio que sumiu do catálogo (vendeu, foi suspenso, fora do
 * horário), some daqui sozinho, sem ninguém apagar nada.
 */
const CATALOGO_MAX_BYTES = 3 * 1024 * 1024;
const CATALOGO_TIMEOUT_MS = 12_000;
const FOTO_MAX_BYTES = 6 * 1024 * 1024;
const FOTO_TIMEOUT_MS = 8_000;
/** Fotos novas copiadas por busca: o resto fica para a próxima (limita tempo e banda). */
const FOTOS_NOVAS_POR_BUSCA = 120;
/** Linha que não é confirmada há tanto tempo é apagada, com as fotos. */
const ESQUECER_APOS_MS = 30 * 24 * 60 * 60 * 1000;
const PASTA_FOTOS = 'federacao';

/**
 * Uma foto copiada para o nosso acervo. `producao` (o identificador da
 * atividade na feirinha de origem) marca a foto que é o slide de uma
 * produção; sem ele, é foto do anúncio. As duas moram na mesma coluna
 * `imagens`, para que toda limpeza de fotos (troca, corte, remoção,
 * esquecimento) as alcance sem saber da diferença.
 */
interface FotoCopiada { origem: string; url: string; key: string; producao?: string }

export interface FeirinhaInput { nome?: unknown; url_site?: unknown; url_catalogo?: unknown; teto_anuncios?: unknown }

const emBusca = new Set<string>();

function origemDoSite(bruta: unknown): string {
    let u: URL;
    try { u = validarUrlExterna(bruta); } catch (e) { throw new ValidationError(`Endereço do site: ${(e as Error).message}`); }
    if (u.pathname !== '/' && u.pathname !== '') throw new ValidationError('Endereço do site: informe só o endereço principal, sem caminho (ex.: https://feirinha.exemplo.org)');
    if (u.search || u.hash) throw new ValidationError('Endereço do site: sem "?" nem "#"');
    return u.origin;
}

function estaFeirinha(): string | null {
    try { return new URL((process.env.FRONTEND_BASE_URL ?? '').trim()).origin; } catch { return null; }
}

function nomeValido(v: unknown): string {
    const nome = typeof v === 'string' ? v.replace(/[<>\u0000-\u001f]/g, '').trim() : '';
    if (nome.length < 2 || nome.length > 80) throw new ValidationError('Dê um nome à feirinha (2 a 80 letras): é ele que aparece no cartão dos anúncios');
    return nome;
}

function tetoValido(v: unknown): number {
    const n = v === undefined || v === null || v === '' ? 200 : Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 2000) throw new ValidationError('O teto de anúncios vai de 1 a 2000');
    return n;
}

async function apagarFotos(fotos: FotoCopiada[]): Promise<void> {
    for (const f of fotos) {
        if (!f?.key) continue;
        try { await SpacesService.deleteFile(f.key); } catch (e) { console.warn('[Federação] foto não apagada do acervo:', f.key, (e as Error).message); }
    }
}

const fotosDe = (v: unknown): FotoCopiada[] =>
    Array.isArray(v) ? (v as any[]).filter((f) => f && typeof f.origem === 'string' && typeof f.url === 'string' && typeof f.key === 'string') : [];

export class FeirinhaConfiadaService {
    /** A lista, para a moderação: cada feirinha com quantos anúncios estão no ar agora. */
    static async listar() {
        const feirinhas = await prisma.feirinhaConfiada.findMany({ orderBy: { created_at: 'asc' } });
        const agora = Date.now();
        const out = [];
        for (const f of feirinhas) {
            const valida = f.ativa && !!f.ultimo_sucesso_em && agora - f.ultimo_sucesso_em.getTime() < VALIDADE_MS;
            const [noAr, ocultos] = valida
                ? await Promise.all([
                    prisma.anuncioFederado.count({ where: { feirinha_id: f.id, oculto_em: null, confirmado_em: { gte: f.ultimo_sucesso_em! } } }),
                    prisma.anuncioFederado.count({ where: { feirinha_id: f.id, oculto_em: { not: null }, confirmado_em: { gte: f.ultimo_sucesso_em! } } }),
                ])
                : [0, 0];
            out.push({ ...f, anuncios_no_ar: noAr, anuncios_ocultos: ocultos, no_ar: valida });
        }
        return out;
    }

    static async adicionar(input: FeirinhaInput, userId: string) {
        const nome = nomeValido(input.nome);
        const urlSite = origemDoSite(input.url_site);
        if (urlSite === estaFeirinha()) throw new ValidationError('Este é o endereço desta feirinha');
        let urlCatalogo = `${urlSite}/federacao/catalogo`;
        if (typeof input.url_catalogo === 'string' && input.url_catalogo.trim()) {
            try { urlCatalogo = validarUrlExterna(input.url_catalogo).toString(); } catch (e) { throw new ValidationError(`Endereço do catálogo: ${(e as Error).message}`); }
        }
        const teto = tetoValido(input.teto_anuncios);
        if (await prisma.feirinhaConfiada.findUnique({ where: { url_site: urlSite }, select: { id: true } })) {
            throw new ValidationError('Esta feirinha já está na lista');
        }
        const criada = await prisma.feirinhaConfiada.create({
            data: { nome, url_site: urlSite, url_catalogo: urlCatalogo, teto_anuncios: teto, created_by: userId },
        });
        console.log(`[Federação] feirinha adicionada à lista de confiança: ${urlSite} por ${userId}`);
        return criada;
    }

    static async atualizar(id: string, input: FeirinhaInput) {
        const atual = await prisma.feirinhaConfiada.findUnique({ where: { id } });
        if (!atual) throw new NotFoundError('Feirinha não encontrada');
        const data: Prisma.FeirinhaConfiadaUpdateInput = {};
        if (input.nome !== undefined) data.nome = nomeValido(input.nome);
        if (input.teto_anuncios !== undefined) data.teto_anuncios = tetoValido(input.teto_anuncios);
        return prisma.feirinhaConfiada.update({ where: { id }, data });
    }

    /** Cortar: fica na lista, deixa de ser buscada e nada dela aparece. Religar desfaz. */
    static async cortar(id: string, motivo: unknown, userId: string) {
        const m = typeof motivo === 'string' ? motivo.trim().slice(0, 300) : '';
        if (m.length < 3) throw new ValidationError('Escreva o motivo do corte (pelo menos 3 letras)');
        if (!(await prisma.feirinhaConfiada.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError('Feirinha não encontrada');
        console.log(`[Federação] feirinha cortada: ${id} por ${userId}: ${m}`);
        return prisma.feirinhaConfiada.update({ where: { id }, data: { ativa: false, cortada_em: new Date(), cortada_por: userId, cortada_motivo: m } });
    }

    static async religar(id: string) {
        if (!(await prisma.feirinhaConfiada.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError('Feirinha não encontrada');
        return prisma.feirinhaConfiada.update({ where: { id }, data: { ativa: true, cortada_em: null, cortada_por: null, cortada_motivo: null } });
    }

    /** Tira da lista: apaga os anúncios copiados e as fotos deles. */
    static async remover(id: string) {
        if (!(await prisma.feirinhaConfiada.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError('Feirinha não encontrada');
        const linhas = await prisma.anuncioFederado.findMany({ where: { feirinha_id: id }, select: { imagens: true } });
        await apagarFotos(linhas.flatMap((l) => fotosDe(l.imagens)));
        await prisma.feirinhaConfiada.delete({ where: { id } });
    }

    /** Busca o catálogo de TODAS as feirinhas ativas. Uma que falha não atrapalha as outras. */
    static async buscarTodas(): Promise<{ feirinhas: number; ok: number }> {
        if (!federacaoAtiva()) return { feirinhas: 0, ok: 0 };
        const ativas = await prisma.feirinhaConfiada.findMany({ where: { ativa: true }, select: { id: true } });
        let ok = 0;
        for (const f of ativas) {
            const r = await FeirinhaConfiadaService.buscar(f.id);
            if (r.ok) ok++;
        }
        return { feirinhas: ativas.length, ok };
    }

    /** Busca, confere e copia o catálogo de uma feirinha. Nunca lança: o erro fica gravado na linha. */
    static async buscar(id: string): Promise<{ ok: boolean; erro?: string; anuncios?: number; descartados?: number; alem_do_teto?: number }> {
        if (!federacaoAtiva()) return { ok: false, erro: 'A federação está desligada neste servidor' };
        const feirinha = await prisma.feirinhaConfiada.findUnique({ where: { id } });
        if (!feirinha) return { ok: false, erro: 'Feirinha não encontrada' };
        if (!feirinha.ativa) return { ok: false, erro: 'Feirinha cortada' };
        if (emBusca.has(id)) return { ok: false, erro: 'Já há uma busca em andamento' };
        emBusca.add(id);
        const agora = new Date();
        try {
            const { buffer } = await buscarSeguro(feirinha.url_catalogo, { maxBytes: CATALOGO_MAX_BYTES, timeoutMs: CATALOGO_TIMEOUT_MS, tipos: ['application/json'] });
            let json: unknown;
            try { json = JSON.parse(buffer.toString('utf8')); } catch { throw new BuscaRecusada('O endereço não respondeu um JSON válido'); }
            const { anuncios, descartados, alem_do_teto } = normalizarCatalogo(json, feirinha.teto_anuncios, agora);

            await FeirinhaConfiadaService.gravar(feirinha.id, anuncios, agora);
            await prisma.feirinhaConfiada.update({
                where: { id },
                data: { ultima_busca_em: agora, ultimo_sucesso_em: agora, ultimo_erro: null, ultima_contagem: anuncios.length },
            });
            await FeirinhaConfiadaService.esquecerAntigos(feirinha.id, agora);
            return { ok: true, anuncios: anuncios.length, descartados, alem_do_teto };
        } catch (e) {
            const erro = (e instanceof BuscaRecusada ? e.message : 'Falha ao gravar o catálogo').slice(0, 300);
            if (!(e instanceof BuscaRecusada)) console.error('[Federação] busca falhou:', feirinha.url_site, (e as Error)?.message);
            await prisma.feirinhaConfiada.update({ where: { id }, data: { ultima_busca_em: agora, ultimo_erro: erro } }).catch(() => undefined);
            return { ok: false, erro };
        } finally {
            emBusca.delete(id);
        }
    }

    /** Grava o que veio: cria os novos, atualiza os que já existiam (sem mexer na data de ordenação). */
    private static async gravar(feirinhaId: string, anuncios: AnuncioEntrada[], agora: Date): Promise<void> {
        const existentes = await prisma.anuncioFederado.findMany({
            where: { feirinha_id: feirinhaId, id_origem: { in: anuncios.map((a) => a.id_origem) } },
            select: { id: true, id_origem: true, imagens: true },
        });
        const porOrigem = new Map(existentes.map((e) => [e.id_origem, e]));
        let fotosNovas = 0;

        for (const a of anuncios) {
            const antes = porOrigem.get(a.id_origem);
            const fotosAntes = fotosDe(antes?.imagens);
            const fotos: FotoCopiada[] = [];
            const pedidas: Array<{ origem: string; producao?: string }> = [
                ...a.imagens.map((origem) => ({ origem })),
                ...a.producoes.map((p) => ({ origem: p.imagem, producao: p.id })),
            ];
            for (const pedida of pedidas) {
                const ja = fotosAntes.find((f) => f.origem === pedida.origem && (f.producao ?? null) === (pedida.producao ?? null));
                if (ja) { fotos.push(ja); continue; }
                if (fotosNovas >= FOTOS_NOVAS_POR_BUSCA) continue;
                fotosNovas++;
                const copia = await FeirinhaConfiadaService.copiarFoto(feirinhaId, pedida.origem);
                if (copia) fotos.push(pedida.producao ? { ...copia, producao: pedida.producao } : copia);
            }
            await apagarFotos(fotosAntes.filter((f) => !fotos.some((n) => n.key === f.key)));

            const conteudo = {
                titulo: a.titulo,
                descricao: a.descricao,
                preco_min: a.preco_min,
                preco_max: a.preco_max,
                unidade: a.unidade,
                imagens: fotos as unknown as Prisma.InputJsonValue,
                etiquetas: a.etiquetas as unknown as Prisma.InputJsonValue,
                vendedor_tipo: a.vendedor_tipo,
                vendedor_nome: a.vendedor_nome,
                vendedor_slug: a.vendedor_slug,
                entrega: a.entrega as unknown as Prisma.InputJsonValue,
                criado_em_origem: a.criado_em,
                confirmado_em: agora,
            };
            if (antes) {
                await prisma.anuncioFederado.update({ where: { id: antes.id }, data: conteudo });
            } else {
                await prisma.anuncioFederado.create({
                    data: {
                        ...conteudo,
                        feirinha_id: feirinhaId,
                        id_origem: a.id_origem,
                        visto_primeiro_em: agora,
                        // A data da origem, nunca depois de agora — e daqui em diante não muda.
                        data_ordenacao: a.criado_em.getTime() > agora.getTime() ? agora : a.criado_em,
                    },
                });
            }
        }
    }

    /** Busca a foto, reencoda (o que não é imagem morre aqui) e guarda no NOSSO acervo. */
    private static async copiarFoto(feirinhaId: string, origem: string): Promise<FotoCopiada | null> {
        if (!SpacesService.isConfigured()) return null;
        try {
            const { buffer } = await buscarSeguro(origem, { maxBytes: FOTO_MAX_BYTES, timeoutMs: FOTO_TIMEOUT_MS, tipos: ['image/'] });
            const foto = await ImageService.normalizarFoto(buffer);
            const info = await SpacesService.uploadFile({ buffer: foto.buffer, filename: `${feirinhaId}-${randomUUID()}.jpg`, mimetype: 'image/jpeg', folder: PASTA_FOTOS });
            return { origem, url: info.cdnUrl ?? info.url, key: info.key };
        } catch (e) {
            console.warn('[Federação] foto não copiada:', (e as Error).message);
            return null;
        }
    }

    private static async esquecerAntigos(feirinhaId: string, agora: Date): Promise<void> {
        const limite = new Date(agora.getTime() - ESQUECER_APOS_MS);
        const velhos = await prisma.anuncioFederado.findMany({ where: { feirinha_id: feirinhaId, confirmado_em: { lt: limite } }, select: { id: true, imagens: true } });
        if (velhos.length === 0) return;
        await apagarFotos(velhos.flatMap((v) => fotosDe(v.imagens)));
        await prisma.anuncioFederado.deleteMany({ where: { id: { in: velhos.map((v) => v.id) } } });
    }
}
