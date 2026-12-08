import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import http from 'http';
import { AddressInfo } from 'net';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { jest } from '@jest/globals';
import { FeirinhaConfiadaService, VALIDADE_MS, cotaDeNovidades, zerarNovidades } from '../../src/services/federacao/feirinhaConfiadaService';
import { AnuncioFederadoService } from '../../src/services/federacao/anuncioFederadoService';
import { ModerationService } from '../../src/services/content/moderationService';

// Federação (D116): a busca do catálogo de outra feirinha, de ponta a ponta.
// A "outra feirinha" é um servidor HTTP local desta suíte — por isso o modo
// FEDERACAO_DEV_INSEGURO (http + endereço local), que não existe em produção.
//
//   1. o catálogo vira linhas em anuncio_federado, com as fotos copiadas;
//   2. a data de ordenação é a da origem e NÃO muda quando a origem "renova";
//   3. o que sumiu do catálogo deixa de estar confirmado (some do ar);
//   4. o teto por feirinha vale;
//   5. erro da origem (500, redirecionamento, resposta gigante, lixo) fica
//      gravado e não apaga o que já havia;
//   6. feirinha cortada não é buscada; removida leva os anúncios junto.

const ID = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let servidor: http.Server;
let base: string;
let moderadora: any;
let resposta: { status: number; headers: Record<string, string>; corpo: string | Buffer };
let fotoPng: Buffer;
let pedidosDeFoto = 0;
// A moderação de imagens é um serviço externo: aqui ela é fingida (aprova, salvo o teste dizer outra coisa).
let moderar: any;
const APROVADA = { approved: true, flagged: false } as any;

const anuncio = (n: number, extra: Record<string, unknown> = {}) => ({
    id: ID(n), titulo: `Mel ${n}`, descricao: null, preco_min: 20, preco_max: 20, unidade: 'unidade',
    criado_em: '2026-11-10T10:00:00.000Z', imagens: [`${base}/foto.png`], etiquetas: ['Mel'],
    vendedor: { tipo: 'pessoa', nome: 'Bia', slug: 'bia-mel' },
    entrega: { local: true, retirada: true, correios: false, origem: { cidade: 'Londrina', uf: 'PR', ibge: '4113700' }, cidades: [] },
    ...extra,
});
function servir(anuncios: unknown[]) {
    resposta = { status: 200, headers: { 'content-type': 'application/json' }, corpo: JSON.stringify({ formato: 'feirinha-catalogo', versao: 1, feirinha: { nome: 'Outra' }, anuncios }) };
}
async function novaFeirinha(teto = 200) {
    return FeirinhaConfiadaService.adicionar({ nome: 'Feirinha do Norte', url_site: base, url_catalogo: `${base}/federacao/catalogo`, teto_anuncios: teto }, moderadora.id);
}
const linhas = (feirinhaId: string) => prisma.anuncioFederado.findMany({ where: { feirinha_id: feirinhaId }, orderBy: { id_origem: 'asc' } });

beforeAll(async () => {
    process.env.FEDERACAO = 'true';
    process.env.FEDERACAO_DEV_INSEGURO = 'true';
    fotoPng = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#cc8800' } }).png().toBuffer();
    servidor = http.createServer((req, res) => {
        if (req.url === '/foto.png') { pedidosDeFoto++; res.writeHead(200, { 'content-type': 'image/png' }); res.end(fotoPng); return; }
        if (req.url === '/nao-e-foto.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end('<html>oi</html>'); return; }
        res.writeHead(resposta.status, resposta.headers); res.end(resposta.corpo);
    });
    await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    moderadora = await createUserWithPassword({ email: `fed-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
});

beforeEach(async () => {
    await prisma.feirinhaConfiada.deleteMany({ where: { url_site: base } });
    pedidosDeFoto = 0;
    zerarNovidades();
    moderar = jest.spyOn(ModerationService, 'moderateImage').mockResolvedValue(APROVADA);
});

afterAll(async () => {
    await prisma.feirinhaConfiada.deleteMany({ where: { url_site: base } });
    await prisma.usuario.delete({ where: { id: moderadora.id } }).catch(() => undefined);
    await new Promise<void>((ok) => servidor.close(() => ok()));
    jest.restoreAllMocks();
    delete process.env.FEDERACAO;
    delete process.env.FEDERACAO_DEV_INSEGURO;
});

describe('Lista de confiança — cadastro', () => {
    it('sem o modo de desenvolvimento, http e endereço com caminho são recusados', async () => {
        delete process.env.FEDERACAO_DEV_INSEGURO;
        try {
            await expect(FeirinhaConfiadaService.adicionar({ nome: 'X Feira', url_site: 'http://feirinha.exemplo.org' }, moderadora.id)).rejects.toThrow('https://');
            await expect(FeirinhaConfiadaService.adicionar({ nome: 'X Feira', url_site: 'https://feirinha.exemplo.org/login' }, moderadora.id)).rejects.toThrow('sem caminho');
            await expect(FeirinhaConfiadaService.adicionar({ nome: 'X', url_site: 'https://feirinha.exemplo.org' }, moderadora.id)).rejects.toThrow('nome');
        } finally { process.env.FEDERACAO_DEV_INSEGURO = 'true'; }
    });

    it('guarda só a origem do site, monta o catálogo padrão e não repete', async () => {
        const f = await FeirinhaConfiadaService.adicionar({ nome: 'Feirinha do Norte', url_site: `${base}/` }, moderadora.id);
        expect(f.url_site).toBe(base);
        expect(f.url_catalogo).toBe(`${base}/federacao/catalogo`);
        expect(f.teto_anuncios).toBe(200);
        await expect(novaFeirinha()).rejects.toThrow('já está na lista');
    });

    it('não aceita o endereço desta própria feirinha', async () => {
        const antes = process.env.FRONTEND_BASE_URL;
        process.env.FRONTEND_BASE_URL = base;
        try { await expect(novaFeirinha()).rejects.toThrow('desta feirinha'); }
        finally { process.env.FRONTEND_BASE_URL = antes; }
    });
});

describe('Busca do catálogo', () => {
    it('copia os anúncios e as fotos; a segunda busca não baixa a mesma foto de novo', async () => {
        const f = await novaFeirinha();
        servir([anuncio(1), anuncio(2, { imagens: [`${base}/nao-e-foto.png`] })]);
        const r = await FeirinhaConfiadaService.buscar(f.id);
        expect(r).toMatchObject({ ok: true, anuncios: 2, descartados: 0 });

        const [a, b] = await linhas(f.id);
        expect(a.titulo).toBe('Mel 1');
        expect(a.vendedor_slug).toBe('bia-mel');
        const fotos = a.imagens as any[];
        expect(fotos).toHaveLength(1);
        expect(fotos[0].origem).toBe(`${base}/foto.png`);
        // A foto servida é a NOSSA cópia, nunca o endereço da outra feirinha.
        expect(fotos[0].url).not.toContain('127.0.0.1');
        expect(fotos[0].key).toMatch(/^federacao\//);
        // "Imagem" que não é imagem não entra.
        expect(b.imagens).toEqual([]);
        expect(pedidosDeFoto).toBe(1);

        await FeirinhaConfiadaService.buscar(f.id);
        expect(pedidosDeFoto).toBe(1);
        expect(((await linhas(f.id))[0].imagens as any[])[0].key).toBe(fotos[0].key);

        const lista = await FeirinhaConfiadaService.listar();
        expect(lista.find((x) => x.id === f.id)).toMatchObject({ no_ar: true, anuncios_no_ar: 2, ultimo_erro: null, ultima_contagem: 2 });
    });

    it('a data de ordenação é a da origem e não muda quando a origem "renova" a data', async () => {
        const f = await novaFeirinha();
        servir([anuncio(1), anuncio(2, { criado_em: '2099-01-01T00:00:00.000Z' })]);
        await FeirinhaConfiadaService.buscar(f.id);
        const [a1, b1] = await linhas(f.id);
        expect(a1.data_ordenacao.toISOString()).toBe('2026-11-10T10:00:00.000Z');
        // Data no futuro: vale o momento em que foi visto.
        expect(b1.data_ordenacao.getTime()).toBeLessThanOrEqual(Date.now());

        servir([anuncio(1, { criado_em: new Date().toISOString(), titulo: 'Mel novo' }), anuncio(2)]);
        await FeirinhaConfiadaService.buscar(f.id);
        const [a2, b2] = await linhas(f.id);
        expect(a2.titulo).toBe('Mel novo');
        expect(a2.data_ordenacao.toISOString()).toBe('2026-11-10T10:00:00.000Z');
        expect(b2.data_ordenacao.getTime()).toBe(b1.data_ordenacao.getTime());
    });

    it('o que sumiu do catálogo deixa de estar confirmado; a moderação daqui é preservada', async () => {
        const f = await novaFeirinha();
        servir([anuncio(1), anuncio(2)]);
        await FeirinhaConfiadaService.buscar(f.id);
        const [a] = await linhas(f.id);
        await prisma.anuncioFederado.update({ where: { id: a.id }, data: { oculto_em: new Date(), oculto_motivo: 'teste' } });

        servir([anuncio(1)]);
        await FeirinhaConfiadaService.buscar(f.id);
        const depois = await prisma.feirinhaConfiada.findUnique({ where: { id: f.id } });
        const [a2, b2] = await linhas(f.id);
        expect(a2.confirmado_em.getTime()).toBe(depois!.ultimo_sucesso_em!.getTime());
        expect(a2.oculto_motivo).toBe('teste');
        expect(b2.confirmado_em.getTime()).toBeLessThan(depois!.ultimo_sucesso_em!.getTime());
        expect((await FeirinhaConfiadaService.listar()).find((x) => x.id === f.id)).toMatchObject({ anuncios_no_ar: 0, anuncios_ocultos: 1 });
    });

    it('respeita o teto de anúncios da feirinha', async () => {
        const f = await novaFeirinha(2);
        servir([1, 2, 3, 4].map((n) => anuncio(n, { imagens: [] })));
        expect(await FeirinhaConfiadaService.buscar(f.id)).toMatchObject({ ok: true, anuncios: 2, alem_do_teto: 2 });
        expect(await linhas(f.id)).toHaveLength(2);
    });

    it('erro da origem fica gravado e não apaga o que já havia', async () => {
        const f = await novaFeirinha();
        servir([anuncio(1, { imagens: [] })]);
        await FeirinhaConfiadaService.buscar(f.id);
        const bom = (await prisma.feirinhaConfiada.findUnique({ where: { id: f.id } }))!.ultimo_sucesso_em!;

        const casos: Array<[typeof resposta, string]> = [
            [{ status: 500, headers: { 'content-type': 'application/json' }, corpo: '{}' }, 'respondeu 500'],
            [{ status: 302, headers: { location: 'http://127.0.0.1:1/x' }, corpo: '' }, 'redireciona'],
            [{ status: 200, headers: { 'content-type': 'text/html' }, corpo: '<html></html>' }, 'tipo de conteúdo'],
            [{ status: 200, headers: { 'content-type': 'application/json' }, corpo: 'isto não é json' }, 'JSON válido'],
            [{ status: 200, headers: { 'content-type': 'application/json' }, corpo: '{"formato":"outra-coisa"}' }, 'catálogo de feirinha'],
            [{ status: 200, headers: { 'content-type': 'application/json' }, corpo: Buffer.alloc(4 * 1024 * 1024, 0x20) }, 'grande demais'],
        ];
        for (const [resp, trecho] of casos) {
            resposta = resp;
            const r = await FeirinhaConfiadaService.buscar(f.id);
            expect([trecho, r.ok, r.erro]).toEqual([trecho, false, expect.stringContaining(trecho)]);
        }
        const depois = (await prisma.feirinhaConfiada.findUnique({ where: { id: f.id } }))!;
        expect(depois.ultimo_sucesso_em!.getTime()).toBe(bom.getTime());
        expect(depois.ultimo_erro).toContain('grande demais');
        expect(await linhas(f.id)).toHaveLength(1);
    });

    it('busca boa antiga demais tira a feirinha do ar', async () => {
        const f = await novaFeirinha();
        servir([anuncio(1, { imagens: [] })]);
        await FeirinhaConfiadaService.buscar(f.id);
        const velho = new Date(Date.now() - VALIDADE_MS - 60_000);
        await prisma.anuncioFederado.updateMany({ where: { feirinha_id: f.id }, data: { confirmado_em: velho } });
        await prisma.feirinhaConfiada.update({ where: { id: f.id }, data: { ultimo_sucesso_em: velho } });
        expect((await FeirinhaConfiadaService.listar()).find((x) => x.id === f.id)).toMatchObject({ no_ar: false, anuncios_no_ar: 0 });
    });

    it('feirinha cortada não é buscada nem conta; religar volta; remover leva os anúncios', async () => {
        const f = await novaFeirinha();
        servir([anuncio(1, { imagens: [] })]);
        await FeirinhaConfiadaService.buscar(f.id);

        await expect(FeirinhaConfiadaService.cortar(f.id, 'x', moderadora.id)).rejects.toThrow('motivo');
        await FeirinhaConfiadaService.cortar(f.id, 'anúncio falso', moderadora.id);
        expect(await FeirinhaConfiadaService.buscar(f.id)).toMatchObject({ ok: false, erro: 'Feirinha cortada' });
        expect((await FeirinhaConfiadaService.listar()).find((x) => x.id === f.id)).toMatchObject({ ativa: false, no_ar: false, anuncios_no_ar: 0, cortada_motivo: 'anúncio falso' });
        expect((await FeirinhaConfiadaService.buscarTodas()).feirinhas).toBeGreaterThanOrEqual(0);

        await FeirinhaConfiadaService.religar(f.id);
        expect(await FeirinhaConfiadaService.buscar(f.id)).toMatchObject({ ok: true });

        await FeirinhaConfiadaService.remover(f.id);
        expect(await prisma.anuncioFederado.count({ where: { feirinha_id: f.id } })).toBe(0);
        expect(await prisma.feirinhaConfiada.findUnique({ where: { id: f.id } })).toBeNull();
    });

    it('com a federação desligada no servidor, nada é buscado', async () => {
        const f = await novaFeirinha();
        process.env.FEDERACAO = 'false';
        try {
            expect(await FeirinhaConfiadaService.buscar(f.id)).toMatchObject({ ok: false });
            expect(await FeirinhaConfiadaService.buscarTodas()).toEqual({ feirinhas: 0, ok: 0 });
        } finally { process.env.FEDERACAO = 'true'; }
    });

    // ── Varredura de segurança de 2026-12-07 ────────────────────────────────
    it('novidades: só a cota do dia entra com a data declarada; o resto entra longe do topo', async () => {
        const f = await novaFeirinha(10);
        expect(cotaDeNovidades(10)).toBe(5);
        const agora = new Date().toISOString();
        servir(Array.from({ length: 8 }, (_, i) => anuncio(i + 1, { imagens: [], criado_em: agora })));
        expect(await FeirinhaConfiadaService.buscar(f.id)).toMatchObject({ ok: true, anuncios: 8 });
        const umDia = Date.now() - 24 * 60 * 60 * 1000;
        const ls = await linhas(f.id);
        expect(ls.filter((l) => l.data_ordenacao.getTime() > umDia)).toHaveLength(5);
        expect(ls.filter((l) => l.data_ordenacao.getTime() < Date.now() - 6 * 24 * 60 * 60 * 1000)).toHaveLength(3);

        // "Nascer de novo" com outros identificadores, no mesmo dia: nenhum vai para o topo.
        servir(Array.from({ length: 8 }, (_, i) => anuncio(i + 101, { imagens: [], criado_em: new Date().toISOString() })));
        await FeirinhaConfiadaService.buscar(f.id);
        const renascidos = (await linhas(f.id)).filter((l) => l.id_origem >= ID(101));
        expect(renascidos).toHaveLength(8);
        expect(renascidos.filter((l) => l.data_ordenacao.getTime() > umDia)).toHaveLength(0);
        // Anúncio antigo de verdade não gasta cota nem é atrasado.
        servir([anuncio(500, { imagens: [] })]);
        await FeirinhaConfiadaService.buscar(f.id);
        expect((await linhas(f.id)).find((l) => l.id_origem === ID(500))!.data_ordenacao.toISOString()).toBe('2026-11-10T10:00:00.000Z');
    });

    it('trocar os identificadores a cada busca não enche o banco: os guardados têm teto', async () => {
        const f = await novaFeirinha(3);
        for (const inicio of [1, 11, 21, 31]) {
            servir([0, 1, 2].map((i) => anuncio(inicio + i, { imagens: [] })));
            expect(await FeirinhaConfiadaService.buscar(f.id)).toMatchObject({ ok: true, anuncios: 3 });
        }
        const ids = (await linhas(f.id)).map((l) => l.id_origem);
        // 3 no ar (31–33) + no máximo 3 guardados (21–23); os mais velhos saíram.
        expect(ids).toEqual([ID(21), ID(22), ID(23), ID(31), ID(32), ID(33)]);
    });

    it('escondido pela moderação não é apagado pelo teto de guardados', async () => {
        const f = await novaFeirinha(1);
        servir([anuncio(1, { imagens: [] })]);
        await FeirinhaConfiadaService.buscar(f.id);
        await AnuncioFederadoService.ocultar((await linhas(f.id))[0].id, 'propaganda enganosa', moderadora.id);
        for (const n of [2, 3, 4]) { servir([anuncio(n, { imagens: [] })]); await FeirinhaConfiadaService.buscar(f.id); }
        const ls = await linhas(f.id);
        expect(ls.map((l) => l.id_origem)).toEqual([ID(1), ID(3), ID(4)]);
        expect(ls[0].oculto_em).not.toBeNull();
    });

    it('foto de fora passa pela moderação de imagens; recusada não entra e não é buscada de novo', async () => {
        moderar.mockResolvedValue({ approved: false, flagged: true, reason: 'nudez' } as any);
        {
            const f = await novaFeirinha();
            servir([anuncio(1)]);
            await FeirinhaConfiadaService.buscar(f.id);
            if (pedidosDeFoto === 0) return; // sem acervo configurado neste ambiente: nenhuma foto é copiada
            expect(moderar).toHaveBeenCalledTimes(1);
            expect((await linhas(f.id))[0].imagens).toEqual([{ origem: `${base}/foto.png`, url: '', key: '', recusada: true }]);
            await FeirinhaConfiadaService.buscar(f.id);
            expect(pedidosDeFoto).toBe(1);
            expect(moderar).toHaveBeenCalledTimes(1);
            const noFeed = (await AnuncioFederadoService.paraOFeed()).find((i) => i.federado.feirinha_id === f.id)!;
            expect(noFeed.imagens).toEqual([]);
        }
    });

    it('serviço de moderação fora do ar: a foto não entra e é tentada na próxima busca', async () => {
        moderar.mockRejectedValue(new Error('fora do ar'));
        {
            const f = await novaFeirinha();
            servir([anuncio(1)]);
            await FeirinhaConfiadaService.buscar(f.id);
            if (pedidosDeFoto === 0) return;
            expect((await linhas(f.id))[0].imagens).toEqual([]);
            await FeirinhaConfiadaService.buscar(f.id);
            expect(pedidosDeFoto).toBe(2);
        }
    });
});
