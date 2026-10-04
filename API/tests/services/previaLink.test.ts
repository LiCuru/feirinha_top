import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { app } from '../test-app';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { PreviaLinkService, textoDePreco } from '../../src/services/social/previaLinkService';
import { renderPrevia, logoDeReserva } from '../../src/controllers/previaLink.controllers';
import { PreviaImagemService } from '../../src/services/social/previaImagemService';
import sharp from 'sharp';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// Prévia de link (Open Graph) das páginas compartilháveis: /previa/produto/:id,
// /previa/u/:slug e /previa/g/:slug. Garante que
//   • a prévia do anúncio traz título, preço, quem vende e a foto principal;
//   • o portão é o MESMO da vitrine pública: anúncio excluído, anúncio de
//     grupo sem aprovação e vendedor suspenso viram 404;
//   • perfil privado gera prévia genérica (só o @), sem nome nem foto;
//   • o HTML escapa o que veio do banco;
//   • og:url + redirecionamento vêm de FRONTEND_BASE_URL (a base dos links de e-mail).

const uid = () => randomUUID().slice(0, 8);

let vendedora: any; let privada: any; let suspensa: any;
let slugVendedora: string; let slugPrivada: string; let slugGrupo: string;
let grupoId: string;
let produtoId: string;
let appUrlOriginal: string | undefined;
let cdnOriginal: string | undefined;
const CDN_TESTE = 'https://cdn.example.test';

const MUNICIPIO = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };

/** Anunciar exige endereço com cidade/UF (define a região atendida). */
async function enderecoDe(userId: string, cep = '80010-001') {
    const e = await prisma.endereco.create({ data: { cep, ...MUNICIPIO, created_by: userId }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}

async function nomear(userId: string, nome: string, slug: string, perfilPublico: boolean) {
    await prisma.usuario.update({ where: { id: userId }, data: { username_slug: slug, perfil_publico: perfilPublico } });
    await prisma.usuarioNome.create({ data: { usuario_id: userId, nome } });
    await enderecoDe(userId);
}

async function novoProduto(dona: any, titulo: string, extra: Record<string, unknown> = {}, grupo: string | null = null) {
    const created: any = await ProdutoVendaService.create(dona.id, {
        titulo, descricao: 'Colhido hoje de manhã, sem veneno.', perecivel: true,
        unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 5 }],
        ...extra,
    } as any, grupo);
    return created.id as string;
}

beforeAll(async () => {
    appUrlOriginal = process.env.FRONTEND_BASE_URL;
    delete process.env.FRONTEND_BASE_URL;
    // Por padrão a foto de teste NÃO está no bucket permitido (og:image sai
    // como está); os testes do carimbo ligam o CDN de propósito.
    cdnOriginal = process.env.SPACES_CDN_URL;
    delete process.env.SPACES_CDN_URL;

    const mk = (tag: string) => createUserWithPassword({ email: `previa-${tag}-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
    [vendedora, privada, suspensa] = await Promise.all([mk('vend'), mk('priv'), mk('susp')]);
    slugVendedora = `dona-maria-${uid()}`;
    slugPrivada = `reservada-${uid()}`;
    await nomear(vendedora.id, 'Dona Maria', slugVendedora, true);
    await nomear(privada.id, 'Pessoa Reservada', slugPrivada, false);
    await nomear(suspensa.id, 'Vendedora Suspensa', `suspensa-${uid()}`, true);

    produtoId = await novoProduto(vendedora, 'Tomate <b>cereja</b>');
    const img = await prisma.imagem.create({
        data: { imagem_url: 'https://cdn.example.test/tomate.jpg', mime_type: 'image/jpeg', uploaded_by: vendedora.id },
        select: { id: true },
    });
    await ProdutoVendaService.addImagem(produtoId, vendedora.id, img.id, true);

    slugGrupo = `grupo-da-feira-${uid()}`;
    const g = await GrupoService.create(vendedora.id, { nome: 'Grupo da Feira', slug: slugGrupo, repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
    const eg = await prisma.endereco.create({ data: { cep: '80010-003', ...MUNICIPIO, created_by: vendedora.id }, select: { id: true } });
    await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: eg.id, principal: true, created_by: vendedora.id } });
});

afterEach(() => { delete process.env.FRONTEND_BASE_URL; delete process.env.SPACES_CDN_URL; PreviaImagemService.limparCache(); jest.restoreAllMocks(); });

afterAll(async () => {
    if (appUrlOriginal !== undefined) process.env.FRONTEND_BASE_URL = appUrlOriginal;
    if (cdnOriginal !== undefined) process.env.SPACES_CDN_URL = cdnOriginal;
    const ids = [vendedora.id, privada.id, suspensa.id];
    await prisma.produtoVenda.deleteMany({ where: { OR: [{ usuario_vendedor_id: { in: ids } }, { grupo_vendedor_id: grupoId }] } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('Prévia de link — anúncio', () => {
    it('traz título, preço, quem vende e a foto principal', async () => {
        const r = await request(app).get(`/previa/produto/${produtoId}`);
        expect(r.status).toBe(200);
        expect(r.headers['content-type']).toMatch(/text\/html/);
        expect(r.text).toContain('<meta property="og:title" content="Tomate &lt;b&gt;cereja&lt;/b&gt;">');
        expect(r.text).not.toContain('<b>cereja</b>');
        expect(r.text).toMatch(/og:description" content="R\$\s8,00 por kg · de Dona Maria · Colhido hoje/);
        expect(r.text).toContain('<meta property="og:image" content="https://cdn.example.test/tomate.jpg">');
        expect(r.text).toContain('twitter:card" content="summary_large_image"');
        // Sem FRONTEND_BASE_URL não há redirecionamento nem og:url.
        expect(r.text).not.toContain('og:url');
        expect(r.text).not.toContain('http-equiv="refresh"');
    });

    it('com FRONTEND_BASE_URL, aponta og:url e redireciona a pessoa para a página real', async () => {
        process.env.FRONTEND_BASE_URL = 'https://feirinhatop.com/';
        const r = await request(app).get(`/previa/produto/${produtoId}`);
        expect(r.status).toBe(200);
        expect(r.text).toContain(`<meta property="og:url" content="https://feirinhatop.com/produto/${produtoId}">`);
        expect(r.text).toContain(`<meta http-equiv="refresh" content="0; url=https://feirinhatop.com/produto/${produtoId}">`);
    });

    it('anúncio pausado ainda gera prévia, avisando', async () => {
        await ProdutoVendaService.update(produtoId, vendedora.id, { ativo: false } as any);
        try {
            const r = await request(app).get(`/previa/produto/${produtoId}`);
            expect(r.status).toBe(200);
            expect(r.text).toContain('Anúncio pausado');
        } finally {
            await ProdutoVendaService.update(produtoId, vendedora.id, { ativo: true } as any);
        }
    });

    it('anúncio excluído vira 404', async () => {
        const id = await novoProduto(vendedora, 'Alface');
        await ProdutoVendaService.remove(id, vendedora.id);
        const r = await request(app).get(`/previa/produto/${id}`);
        expect(r.status).toBe(404);
        expect(r.text).not.toContain('Alface');
    });

    it('anúncio de grupo sem aprovação vira 404; aprovado, aparece com o nome do grupo', async () => {
        const id = await novoProduto(vendedora, 'Queijo do grupo', {}, grupoId);
        expect((await request(app).get(`/previa/produto/${id}`)).status).toBe(404);
        await ProdutoVendaService.aprovar(vendedora.id, grupoId, id);
        const r = await request(app).get(`/previa/produto/${id}`);
        expect(r.status).toBe(200);
        expect(r.text).toContain('de Grupo da Feira');
    });

    it('anúncio de vendedora suspensa vira 404', async () => {
        const id = await novoProduto(suspensa, 'Doce de leite');
        await prisma.usuario.update({ where: { id: suspensa.id }, data: { banned: true } });
        const r = await request(app).get(`/previa/produto/${id}`);
        expect(r.status).toBe(404);
    });

    it('id inexistente vira 404 sem vazar nada', async () => {
        const r = await request(app).get(`/previa/produto/${randomUUID()}`);
        expect(r.status).toBe(404);
        expect(r.text).toContain('Página não encontrada');
    });
});

describe('Prévia de link — vitrine da pessoa e do grupo', () => {
    it('perfil público mostra nome e bio', async () => {
        const r = await request(app).get(`/previa/u/${slugVendedora}`);
        expect(r.status).toBe(200);
        expect(r.text).toContain('<meta property="og:title" content="Dona Maria">');
        expect(r.text).toContain(`Vitrine de @${slugVendedora}`);
    });

    it('perfil privado gera prévia genérica: só o @, sem nome', async () => {
        const r = await request(app).get(`/previa/u/${slugPrivada}`);
        expect(r.status).toBe(200);
        expect(r.text).toContain(`<meta property="og:title" content="@${slugPrivada}">`);
        expect(r.text).toContain('Perfil privado');
        expect(r.text).not.toContain('Pessoa Reservada');
        // A foto da pessoa NUNCA sai num perfil privado, nem como og:image.
        expect(r.text).not.toContain('og:image');
    });

    it('grupo com vitrine pública mostra o nome; privado, só o @', async () => {
        let r = await request(app).get(`/previa/g/${slugGrupo}`);
        expect(r.status).toBe(200);
        expect(r.text).toContain('<meta property="og:title" content="Grupo da Feira">');

        await prisma.grupo.update({ where: { id: grupoId }, data: { perfil_publico: false } });
        try {
            r = await request(app).get(`/previa/g/${slugGrupo}`);
            expect(r.status).toBe(200);
            expect(r.text).not.toContain('Grupo da Feira');
            expect(r.text).toContain('vitrine privada');
        } finally {
            await prisma.grupo.update({ where: { id: grupoId }, data: { perfil_publico: true } });
        }
    });

    it('slug inexistente vira 404', async () => {
        expect((await request(app).get('/previa/u/ninguem-por-aqui')).status).toBe(404);
        expect((await request(app).get('/previa/g/ninguem-por-aqui')).status).toBe(404);
    });
});

describe('Prévia de link — formatação', () => {
    it('textoDePreco: menor preço, medida da variante e "a partir de" quando há mais de um', () => {
        expect(textoDePreco({ variantes: [] })).toBeNull();
        expect(textoDePreco({ variantes: [{ preco: 8, unidade: 'kg', quantidade_por_unidade: 1, rotulo: null }] }))
            .toMatch(/^R\$\s8,00 por kg$/);
        expect(textoDePreco({ variantes: [{ preco: 5, unidade: 'g', quantidade_por_unidade: 500, rotulo: null }] }))
            .toMatch(/^R\$\s5,00 por 500 g$/);
        expect(textoDePreco({ variantes: [{ preco: 12, unidade: 'unidade', quantidade_por_unidade: 1, rotulo: 'pote de 300 g' }] }))
            .toMatch(/^R\$\s12,00 por pote de 300 g$/);
        expect(textoDePreco({ variantes: [
            { preco: 8, unidade: 'kg', quantidade_por_unidade: 1, rotulo: null },
            { preco: 3, unidade: 'unidade', quantidade_por_unidade: 1, rotulo: null },
        ] })).toMatch(/^a partir de R\$\s3,00 por unidade$/);
    });

    it('renderPrevia escapa aspas e ignora imagem que não é URL absoluta', () => {
        const html = renderPrevia({ titulo: 'Mel "puro"', descricao: "Do sítio d'água", imagem: '/uploads/x.jpg', caminho: '/produto/x' });
        expect(html).toContain('og:title" content="Mel &quot;puro&quot;"');
        expect(html).toContain('og:description" content="Do sítio d&#39;água"');
        expect(html).not.toContain('og:image');
        expect(html).toContain('twitter:card" content="summary"');
    });

    it('sem foto, usa a logo do app como imagem de reserva (só com FRONTEND_BASE_URL)', () => {
        expect(logoDeReserva()).toBeNull();
        process.env.FRONTEND_BASE_URL = 'https://feirinhatop.com';
        expect(logoDeReserva()).toBe('https://feirinhatop.com/icons/icon-512.png');
        const html = renderPrevia({ titulo: 'Sem foto', descricao: 'x', imagem: null, caminho: '/u/alguem' });
        expect(html).toContain('<meta property="og:image" content="https://feirinhatop.com/icons/icon-512.png">');
        expect(html).toContain('og:image:alt" content="Feirinha Top"');
        expect(html).toContain('twitter:card" content="summary"');
        // Com foto de verdade: card grande e alt = título.
        const comFoto = renderPrevia({ titulo: 'Com foto', descricao: 'x', imagem: 'https://cdn.example.test/a.jpg', caminho: '/u/a' });
        expect(comFoto).toContain('og:image" content="https://cdn.example.test/a.jpg"');
        expect(comFoto).toContain('og:image:alt" content="Com foto"');
        expect(comFoto).toContain('twitter:card" content="summary_large_image"');
    });

    it('PreviaLinkService.usuario devolve null para slug que não existe', async () => {
        expect(await PreviaLinkService.usuario('nao-existe-mesmo')).toBeNull();
    });
});

// ── Foto da prévia com a logo no canto ───────────────────────────────────────
async function fotoVermelha(w = 800, h = 600): Promise<Buffer> {
    return sharp({ create: { width: w, height: h, channels: 3, background: '#d40000' } }).png().toBuffer();
}
async function pixel(buf: Buffer, x: number, y: number): Promise<[number, number, number]> {
    const { data } = await sharp(buf).extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    return [data[0], data[1], data[2]];
}

describe('Prévia de link — foto com a logo no canto', () => {
    it('carimbavel: só o nosso bucket público ou /uploads/ local', () => {
        expect(PreviaImagemService.carimbavel(`${CDN_TESTE}/imagens/a.jpg`)).toBe(false); // CDN desligado
        process.env.SPACES_CDN_URL = CDN_TESTE + '/';
        expect(PreviaImagemService.carimbavel(`${CDN_TESTE}/imagens/a.jpg`)).toBe(true);
        expect(PreviaImagemService.carimbavel('/uploads/imagens/a.jpg')).toBe(true);
        expect(PreviaImagemService.carimbavel('https://outro.example.test/a.jpg')).toBe(false);
        expect(PreviaImagemService.carimbavel('data:image/png;base64,iVBORw0KGgo=')).toBe(false);
        expect(PreviaImagemService.carimbavel(null)).toBe(false);
    });

    it('compor: reduz a 1200 px e põe a logo no canto inferior direito', async () => {
        const saida = await PreviaImagemService.compor(await fotoVermelha(2400, 1800));
        const meta = await sharp(saida).metadata();
        expect(meta.format).toBe('jpeg');
        expect(meta.width).toBe(1200);
        expect(meta.height).toBe(900);
        // Canto superior esquerdo continua vermelho; o centro do carimbo, não.
        const [r0, g0] = await pixel(saida, 20, 20);
        expect(r0).toBeGreaterThan(180); expect(g0).toBeLessThan(60);
        const lado = 900, disco = Math.round(lado * 0.18) + 2 * Math.max(3, Math.round(lado * 0.18 * 0.06));
        const cx = 1200 - Math.round(lado * 0.035) - Math.round(disco / 2);
        const cy = 900 - Math.round(lado * 0.035) - Math.round(disco / 2);
        const [r1, g1] = await pixel(saida, cx, cy);
        expect(r1).toBeLessThan(120); // preto do polegar ou verde da logo, nunca o vermelho da foto
        expect(g1 < 60 || g1 > 150).toBe(true);
    });

    it('og:image aponta para a foto carimbada quando ela está no bucket; senão, sai como está', async () => {
        process.env.FRONTEND_BASE_URL = 'https://feirinhatop.com';
        let r = await request(app).get(`/previa/produto/${produtoId}`);
        expect(r.text).toContain('<meta property="og:image" content="https://cdn.example.test/tomate.jpg">');
        process.env.SPACES_CDN_URL = CDN_TESTE;
        r = await request(app).get(`/previa/produto/${produtoId}`);
        expect(r.text).toContain(`<meta property="og:image" content="https://feirinhatop.com/previa/imagem/produto/${produtoId}.jpg">`);
        expect(r.text).toContain('og:image:type" content="image/jpeg"');
        expect(r.text).toContain('twitter:card" content="summary_large_image"');
    });

    it('rota /previa/imagem devolve JPEG carimbado, com o mesmo portão público', async () => {
        process.env.SPACES_CDN_URL = CDN_TESTE;
        const png = await fotoVermelha();
        const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            new Response(new Uint8Array(png), { status: 200, headers: { 'content-type': 'image/png', 'content-length': String(png.length) } }));

        const r = await request(app).get(`/previa/imagem/produto/${produtoId}.jpg`);
        expect(r.status).toBe(200);
        expect(r.headers['content-type']).toMatch(/image\/jpeg/);
        expect(fetchMock).toHaveBeenCalledWith('https://cdn.example.test/tomate.jpg', expect.anything());
        const meta = await sharp(r.body as Buffer).metadata();
        expect(meta.width).toBe(800);

        // Segunda chamada sai do cache: sem novo fetch.
        await request(app).get(`/previa/imagem/produto/${produtoId}.jpg`);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        // Perfil privado, tipo inválido, chave inválida: nada de imagem.
        expect((await request(app).get(`/previa/imagem/u/${slugPrivada}.jpg`)).status).toBe(404);
        expect((await request(app).get(`/previa/imagem/x/${produtoId}.jpg`)).status).toBe(404);
        expect((await request(app).get('/previa/imagem/produto/nao-e-uuid.jpg')).status).toBe(404);
    });

    it('se a foto não puder ser buscada, redireciona para a original', async () => {
        process.env.SPACES_CDN_URL = CDN_TESTE;
        jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 500 }));
        const r = await request(app).get(`/previa/imagem/produto/${produtoId}.jpg`);
        expect(r.status).toBe(302);
        expect(r.headers['location']).toBe('https://cdn.example.test/tomate.jpg');
    });
});
