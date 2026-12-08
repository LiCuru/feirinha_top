import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CatalogoService } from '../../src/services/federacao/catalogoService';
import { AnuncioFederadoService, definirCacheDoFeed, limparCacheDoFeed } from '../../src/services/federacao/anuncioFederadoService';
import { VALIDADE_MS } from '../../src/services/federacao/federacaoConfig';

// Federação (D116): os anúncios de fora na MESMA lista do Mercado.
//
//   1. entram com os links montados aqui (endereço cadastrado + identificador);
//   2. mesma ordem dos de casa: por data, por preço; destaque é só de casa;
//   3. mesmos filtros: busca, preço, etiqueta (junção por radical), região;
//   4. não entram: fora do feed geral, escondidos, feirinha cortada ou
//      vencida, federação desligada — e nunca no catálogo que publicamos.

const MARCA = `zfed${randomUUID().slice(0, 6)}`;
const SITE = `https://${MARCA}.exemplo.org`;
const CURITIBA = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };
const MANAUS = { localidade: 'Manaus', uf: 'AM', ibge_code: '1302603' };
let vendedora: any;
let feirinhaId: string;
let local: { antigo: string; destaque: string };
const fora: Record<string, string> = {};
const AGORA = new Date();
const dias = (n: number) => new Date(AGORA.getTime() - n * 24 * 60 * 60 * 1000);

async function criarDeFora(chave: string, extra: Record<string, unknown>) {
    const l = await prisma.anuncioFederado.create({
        data: {
            feirinha_id: feirinhaId, id_origem: randomUUID(), titulo: `${MARCA} ${chave}`, descricao: null,
            preco_min: 10, preco_max: 10, unidade: 'unidade', imagens: [{ origem: 'https://x.org/a.jpg', url: 'https://acervo.exemplo/federacao/a.jpg', key: 'federacao/a.jpg' }],
            etiquetas: [], vendedor_tipo: 'pessoa', vendedor_nome: 'Bia de Fora', vendedor_slug: 'bia-de-fora',
            entrega: { local: true, retirada: true, correios: false, origem: { cidade: 'Curitiba', uf: 'PR', ibge: '4106902' }, cidades: [] },
            criado_em_origem: dias(5), data_ordenacao: dias(5), confirmado_em: AGORA, ...extra,
        } as any,
    });
    fora[chave] = l.id;
    return l.id;
}
const buscar = (extra: Record<string, unknown> = {}) =>
    ProdutoVendaService.search({ q: MARCA, comFederados: true, pageSize: 60, ...extra } as any);
const idsDe = async (extra: Record<string, unknown> = {}) => (await buscar(extra)).items.map((i: any) => i.id);

beforeAll(async () => {
    process.env.FEDERACAO = 'true';
    vendedora = await createUserWithPassword({ email: `fedfeed-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedora.id }, data: { pix_key: 'ff@pix.test', pix_key_type: 'email', retirada_local: true } });
    const e = await prisma.endereco.create({ data: { cep: '80010-000', ...CURITIBA, created_by: vendedora.id }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: vendedora.id, endereco_id: e.id, modified_by: vendedora.id, modification_type: 'CREATE' } });
    const novo = async (titulo: string, preco: number, tags: string[]) => ((await ProdutoVendaService.create(vendedora.id, {
        titulo: `${MARCA} ${titulo}`, tags, unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco, quantidade_inicial: 2 }],
    } as any)) as any).id as string;
    local = { antigo: await novo('casa antigo', 20, ['Doces']), destaque: await novo('casa destaque', 50, []) };
    await prisma.produtoVenda.update({ where: { id: local.antigo }, data: { created_at: dias(10) } });
    await prisma.produtoVenda.update({ where: { id: local.destaque }, data: { created_at: dias(30), destaque: true } });

    feirinhaId = (await prisma.feirinhaConfiada.create({
        data: { nome: 'Feirinha do Norte', url_site: SITE, url_catalogo: `${SITE}/federacao/catalogo`, ultima_busca_em: AGORA, ultimo_sucesso_em: AGORA, ultima_contagem: 4 },
    })).id;
    await criarDeFora('novo', { data_ordenacao: dias(1), preco_min: 30, preco_max: 30 });
    await criarDeFora('velho', { data_ordenacao: dias(20), preco_min: 5, preco_max: 8, etiquetas: ['doce'], vendedor_tipo: 'grupo', vendedor_nome: 'Grupo de Fora', vendedor_slug: 'grupo-de-fora' });
    await criarDeFora('semvitrine', { data_ordenacao: dias(15), preco_min: 40, vendedor_slug: null, entrega: { local: false, retirada: false, correios: true, origem: null, cidades: [] } });
    await criarDeFora('escondido', { oculto_em: AGORA, oculto_motivo: 'teste' });
    await criarDeFora('sumiu', { confirmado_em: dias(1) });
});

afterAll(async () => {
    await prisma.feirinhaConfiada.deleteMany({ where: { id: feirinhaId } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: vendedora.id } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: vendedora.id } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: vendedora.id } });
    await prisma.endereco.deleteMany({ where: { created_by: vendedora.id } });
    await prisma.usuario.delete({ where: { id: vendedora.id } }).catch(() => undefined);
    delete process.env.FEDERACAO;
});

describe('Anúncios de fora no feed', () => {
    it('ordem padrão: destaque (só de casa) primeiro, depois os mais recentes, de casa e de fora misturados', async () => {
        expect(await idsDe()).toEqual([local.destaque, fora.novo, local.antigo, fora.semvitrine, fora.velho]);
    });

    it('por preço, a mesma regra vale para todos', async () => {
        expect(await idsDe({ ordenar: 'preco_asc' })).toEqual([fora.velho, local.antigo, fora.novo, fora.semvitrine, local.destaque]);
        expect((await idsDe({ ordenar: 'preco_desc' }))[0]).toBe(local.destaque);
    });

    it('a produção vinculada vira slide à parte: foto nossa + link da página dela na feirinha de origem', async () => {
        const producaoId = randomUUID();
        const id = await criarDeFora('comproducao', { imagens: [
            { origem: 'https://x.org/a.jpg', url: 'https://acervo.exemplo/federacao/a.jpg', key: 'federacao/a.jpg' },
            { origem: 'https://x.org/p.jpg', url: 'https://acervo.exemplo/federacao/p.jpg', key: 'federacao/p.jpg', producao: producaoId },
            { origem: 'https://x.org/q.jpg', url: 'https://acervo.exemplo/federacao/q.jpg', key: 'federacao/q.jpg', producao: 'javascript:alert(1)' },
        ] });
        const item = ((await buscar()).items as any[]).find((i) => i.id === id);
        // A foto da produção não se mistura às fotos do anúncio; marca fora do formato é descartada.
        expect(item.imagens.map((i: any) => i.imagem_url)).toEqual(['https://acervo.exemplo/federacao/a.jpg']);
        expect(item.producoes).toEqual([{ id: producaoId, imagem_url: 'https://acervo.exemplo/federacao/p.jpg', url: `${SITE}/atividades/${producaoId}?de=feirinha` }]);
        await prisma.anuncioFederado.delete({ where: { id } });
        delete fora.comproducao;
    });

    it('os links são montados aqui: endereço cadastrado + identificador; sem vitrine pública, sem link', async () => {
        const itens = (await buscar()).items as any[];
        const novo = itens.find((i) => i.id === fora.novo);
        const linha = await prisma.anuncioFederado.findUnique({ where: { id: fora.novo } });
        expect(novo.federado).toEqual({
            feirinha_id: feirinhaId, feirinha_nome: 'Feirinha do Norte',
            url_anuncio: `${SITE}/produto/${linha!.id_origem}?de=feirinha`, url_vendedor: `${SITE}/u/bia-de-fora`,
        });
        expect(novo.imagens[0].imagem_url).toBe('https://acervo.exemplo/federacao/a.jpg');
        expect(novo.destaque).toBe(false);
        expect(itens.find((i) => i.id === fora.velho).federado.url_vendedor).toBe(`${SITE}/g/grupo-de-fora`);
        expect(itens.find((i) => i.id === fora.semvitrine).federado.url_vendedor).toBeNull();
        // O de casa não ganha a marca.
        expect(itens.find((i) => i.id === local.antigo).federado).toBeUndefined();
    });

    it('mesmos filtros: busca, preço e etiqueta (doce = Doces)', async () => {
        expect(await idsDe({ q: `${MARCA} velho` })).toEqual([fora.velho]);
        expect(await idsDe({ precoMax: 25 })).toEqual([local.antigo, fora.velho]);
        expect(await idsDe({ precoMin: 35 })).toEqual([local.destaque, fora.semvitrine]);
        const r = await buscar({ etiqueta: 'Doces' });
        expect(r.items.map((i: any) => i.id)).toEqual([local.antigo, fora.velho]);
        expect(r.etiquetas.find((e: any) => e.chave === 'doc')).toMatchObject({ anuncios: 2 });
    });

    it('região: quem está em outra cidade só vê o de fora que chega pelos Correios', async () => {
        const perto = (await buscar({ comprador: CURITIBA })).items as any[];
        expect(perto.find((i) => i.id === fora.novo)).toMatchObject({ entrega_local_disponivel: true, entrega_retirada_disponivel: true, entrega_local_confirmada: true });
        const longe = await buscar({ comprador: MANAUS });
        expect(longe.items.map((i: any) => i.id)).toEqual([fora.semvitrine]);
        expect(longe.ocultos_fora_da_area).toBe(4);
    });

    it('a paginação conta os de fora', async () => {
        const p1 = await buscar({ pageSize: 2 });
        expect(p1.total).toBe(5);
        expect(p1.items.map((i: any) => i.id)).toEqual([local.destaque, fora.novo]);
        expect((await buscar({ pageSize: 2, page: 3 })).items.map((i: any) => i.id)).toEqual([fora.velho]);
    });

    it('não entram: sem pedir, na prateleira de uma vendedora, nem no catálogo que publicamos', async () => {
        expect(await idsDe({ comFederados: false })).toEqual([local.destaque, local.antigo]);
        const slug = `ff-${randomUUID().slice(0, 8)}`;
        await prisma.usuario.update({ where: { id: vendedora.id }, data: { username_slug: slug, perfil_publico: true } });
        expect(await idsDe({ vendedorSlug: slug })).toEqual([local.destaque, local.antigo]);
        const catalogo = await CatalogoService.montar();
        expect(catalogo.anuncios.some((a) => a.titulo.includes('Bia') || Object.values(fora).includes(a.id))).toBe(false);
        expect(catalogo.anuncios.map((a) => a.id)).toEqual(expect.arrayContaining([local.antigo]));
    });

    it('esconder um anúncio tira do feed; mostrar devolve', async () => {
        await expect(AnuncioFederadoService.ocultar(fora.novo, 'x', vendedora.id)).rejects.toThrow('motivo');
        await AnuncioFederadoService.ocultar(fora.novo, 'preço enganoso', vendedora.id);
        expect(await idsDe()).not.toContain(fora.novo);
        expect((await AnuncioFederadoService.ocultos(feirinhaId)).map((o) => o.id).sort()).toEqual([fora.novo, fora.escondido].sort());
        await AnuncioFederadoService.mostrar(fora.novo);
        expect(await idsDe()).toContain(fora.novo);
    });

    it('feirinha cortada, busca vencida ou federação desligada: nenhum de fora aparece', async () => {
        const soDeCasa = [local.destaque, local.antigo];
        await prisma.feirinhaConfiada.update({ where: { id: feirinhaId }, data: { ativa: false } });
        expect(await idsDe()).toEqual(soDeCasa);
        await prisma.feirinhaConfiada.update({ where: { id: feirinhaId }, data: { ativa: true, ultimo_sucesso_em: new Date(Date.now() - VALIDADE_MS - 60_000) } });
        expect(await idsDe()).toEqual(soDeCasa);
        await prisma.feirinhaConfiada.update({ where: { id: feirinhaId }, data: { ultimo_sucesso_em: AGORA } });
        process.env.FEDERACAO = 'false';
        try { expect(await idsDe()).toEqual(soDeCasa); } finally { process.env.FEDERACAO = 'true'; }
        expect(await idsDe()).toHaveLength(5);
    });

    it('a lista dos de fora fica na memória entre uma visita e outra; moderar limpa na hora (2026-12-07)', async () => {
        const id = await criarDeFora('memoria', { data_ordenacao: dias(2) });
        definirCacheDoFeed(60_000);
        try {
            expect(await idsDe()).toContain(id);
            // Mudança direto no banco, por fora dos serviços: a memória ainda responde.
            await prisma.anuncioFederado.update({ where: { id }, data: { titulo: 'outro nome sem a marca' } });
            expect(await idsDe()).toContain(id);
            limparCacheDoFeed();
            expect(await idsDe()).not.toContain(id);
            // Pelo serviço (esconder/mostrar) a memória é limpa sozinha.
            await prisma.anuncioFederado.update({ where: { id }, data: { titulo: `${MARCA} memoria` } });
            limparCacheDoFeed();
            expect(await idsDe()).toContain(id);
            await AnuncioFederadoService.ocultar(id, 'teste da memória', vendedora.id);
            expect(await idsDe()).not.toContain(id);
        } finally { definirCacheDoFeed(0); await prisma.anuncioFederado.delete({ where: { id } }).catch(() => undefined); }
    });
});
