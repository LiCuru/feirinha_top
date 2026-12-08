import { describe, it, expect, afterEach } from '@jest/globals';
import { BuscaRecusada, enderecoPublico, validarUrlExterna, buscarSeguro } from '../../src/services/federacao/buscaSegura';
import { normalizarCatalogo } from '../../src/services/federacao/catalogoEntrada';

// Federação (D116): tudo que vem de OUTRA feirinha é entrada não confiável.
// Esta suíte é pura (sem banco): a forma dos endereços que o servidor aceita
// buscar e o que sobra de um catálogo depois de conferido.

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const anuncio = (n: number, extra: Record<string, unknown> = {}) => ({
    id: ID(n), titulo: `Produto ${n}`, descricao: 'bom', preco_min: 10, preco_max: 12, unidade: 'kg',
    criado_em: '2026-11-01T12:00:00.000Z', imagens: ['https://fotos.exemplo.org/a.jpg'], etiquetas: ['Doces'],
    vendedor: { tipo: 'pessoa', nome: 'Ana', slug: 'ana-doces' },
    entrega: { local: true, retirada: false, correios: true, origem: { cidade: 'Cambé', uf: 'pr', ibge: '4103701' }, cidades: [] },
    ...extra,
});
const catalogo = (anuncios: unknown[], extra: Record<string, unknown> = {}) => ({ formato: 'feirinha-catalogo', versao: 1, feirinha: { nome: 'Outra' }, anuncios, ...extra });
const AGORA = new Date('2026-12-05T12:00:00.000Z');

afterEach(() => { delete process.env.FEDERACAO_DEV_INSEGURO; });

describe('Endereços que o servidor aceita buscar', () => {
    it('rede interna, loopback, link-local e reservados não são públicos', () => {
        for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.9', '172.31.255.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1',
            '::1', '::', 'fe80::1', 'fd00::1', '::ffff:10.0.0.1', '::ffff:127.0.0.1', '224.0.0.1', 'nao-e-ip',
            // IPv6 que embrulha um IPv4 interno (2026-12-07): 6to4, Teredo, compatível, NAT64 local, mapeado em hexadecimal.
            '2002:7f00:1::', '2002:a00:1::1', '2001:0:7f00:1::', '::7f00:1', '64:ff9b::a00:1', '64:ff9b:1::a00:1', '::ffff:7f00:1',
            '2001:db8::1', '3fff::1', '100::1']) {
            expect([ip, enderecoPublico(ip)]).toEqual([ip, false]);
        }
        for (const ip of ['8.8.8.8', '200.160.2.3', '172.32.0.1', '2606:4700:4700::1111']) {
            expect([ip, enderecoPublico(ip)]).toEqual([ip, true]);
        }
    });

    it('só https, sem usuário/senha e sem porta', () => {
        expect(validarUrlExterna('https://feirinha.exemplo.org/federacao/catalogo').hostname).toBe('feirinha.exemplo.org');
        for (const ruim of ['http://feirinha.exemplo.org', 'ftp://x.org', 'javascript:alert(1)', 'file:///etc/passwd',
            'https://user:senha@x.org', 'https://x.org:8443/', 'nada', '', null, 42, `https://x.org/${'a'.repeat(400)}`]) {
            expect(() => validarUrlExterna(ruim)).toThrow(BuscaRecusada);
        }
    });

    it('nome que resolve para a própria máquina é recusado antes de conectar', async () => {
        await expect(buscarSeguro('https://localhost/federacao/catalogo', { maxBytes: 1000, timeoutMs: 2000, tipos: ['application/json'] }))
            .rejects.toThrow('rede interna');
        await expect(buscarSeguro('https://169.254.169.254/latest/meta-data', { maxBytes: 1000, timeoutMs: 2000, tipos: ['application/json'] }))
            .rejects.toThrow('rede interna');
    });

    it('o modo de desenvolvimento não vale em produção', () => {
        process.env.FEDERACAO_DEV_INSEGURO = 'true';
        expect(validarUrlExterna('http://localhost:3999/x').port).toBe('3999');
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try { expect(() => validarUrlExterna('http://localhost:3999/x')).toThrow(BuscaRecusada); }
        finally { process.env.NODE_ENV = antes; }
    });
});

describe('Catálogo recebido', () => {
    it('recusa o que não é um catálogo de feirinha, ou é de outra versão', () => {
        expect(() => normalizarCatalogo({ anuncios: [] }, 10, AGORA)).toThrow(BuscaRecusada);
        expect(() => normalizarCatalogo(catalogo([], { versao: 2 }), 10, AGORA)).toThrow('Versão');
        expect(() => normalizarCatalogo(catalogo('x' as any), 10, AGORA)).toThrow(BuscaRecusada);
        expect(() => normalizarCatalogo('<html>', 10, AGORA)).toThrow(BuscaRecusada);
    });

    it('aproveita o anúncio bom e só os campos do contrato', () => {
        const { anuncios } = normalizarCatalogo(catalogo([anuncio(1, { destaque: true, quantidade_disponivel: 99, link: 'https://golpe.exemplo', avaliacao_media: 5, whatsapp: '43999990000' })]), 10, AGORA);
        expect(anuncios).toHaveLength(1);
        expect(Object.keys(anuncios[0]).sort()).toEqual(
            ['criado_em', 'descricao', 'entrega', 'etiquetas', 'id_origem', 'imagens', 'preco_max', 'preco_min', 'producoes', 'titulo', 'unidade', 'vendedor_nome', 'vendedor_slug', 'vendedor_tipo'],
        );
        expect(anuncios[0].entrega.origem).toEqual({ cidade: 'Cambé', uf: 'PR', ibge: '4103701' });
        expect(anuncios[0].vendedor_slug).toBe('ana-doces');
    });

    it('descarta anúncio fora do formato sem derrubar os outros; repetido conta uma vez', () => {
        const r = normalizarCatalogo(catalogo([
            anuncio(1),
            anuncio(1),                                   // repetido
            anuncio(2, { id: 'nao-e-uuid' }),
            anuncio(3, { titulo: '   ' }),
            anuncio(4, { vendedor: { tipo: 'robô', nome: 'x' } }),
            anuncio(5, { criado_em: 'ontem' }),
            'texto solto', null, 7,
            anuncio(6),
        ]), 10, AGORA);
        expect(r.anuncios.map((a) => a.id_origem)).toEqual([ID(1), ID(6)]);
        expect(r.descartados).toBe(8);
    });

    it('respeita o teto de anúncios da feirinha', () => {
        const r = normalizarCatalogo(catalogo([1, 2, 3, 4, 5].map((n) => anuncio(n))), 3, AGORA);
        expect(r.anuncios).toHaveLength(3);
        expect(r.alem_do_teto).toBe(2);
    });

    it('data no futuro vale, no máximo, agora', () => {
        const { anuncios } = normalizarCatalogo(catalogo([anuncio(1, { criado_em: '2099-01-01T00:00:00.000Z' })]), 10, AGORA);
        expect(anuncios[0].criado_em.toISOString()).toBe(AGORA.toISOString());
    });

    it('limpa texto, corta excesso e não aceita link que não seja https', () => {
        const { anuncios } = normalizarCatalogo(catalogo([anuncio(1, {
            titulo: '<script>alert(1)</script>Geleia <b>boa</b>',
            descricao: 'x'.repeat(5000),
            preco_min: -5, preco_max: 'caro',
            imagens: ['javascript:alert(1)', 'http://fotos.exemplo.org/a.jpg', 'https://user:pw@x.org/a.jpg', 'https://ok.exemplo.org/1.jpg',
                'https://ok.exemplo.org/2.jpg', 'https://ok.exemplo.org/3.jpg', 'https://ok.exemplo.org/4.jpg', 'https://ok.exemplo.org/5.jpg'],
            etiquetas: ['Doces', 'Doces', '', 42, 'a'.repeat(90), 'Geleias', 'Natal', 'Extra'],
            vendedor: { tipo: 'grupo', nome: 'Grupo <i>Bom</i>', slug: '../../login?x=' },
            entrega: { local: 'sim', origem: { cidade: 'X', uf: 'Paraná' }, cidades: [{ cidade: 'Londrina', uf: 'PR', ibge: 'abc' }, { uf: 'PR' }] },
        })]), 10, AGORA);
        const a = anuncios[0];
        expect(a.titulo).not.toMatch(/[<>]/);
        expect(a.titulo).toContain('Geleia');
        expect(a.descricao!.length).toBe(2000);
        expect(a.preco_min).toBeNull();
        expect(a.preco_max).toBeNull();
        expect(a.imagens).toEqual(['https://ok.exemplo.org/1.jpg', 'https://ok.exemplo.org/2.jpg', 'https://ok.exemplo.org/3.jpg', 'https://ok.exemplo.org/4.jpg']);
        expect(a.etiquetas).toHaveLength(4);
        expect(a.etiquetas.every((t) => t.length <= 40)).toBe(true);
        expect(a.vendedor_nome).not.toMatch(/[<>]/);
        // Identificador fora do formato do @ das vitrines não vira link.
        expect(a.vendedor_slug).toBeNull();
        expect(a.entrega.local).toBe(false);
        expect(a.entrega.origem).toBeNull();
        expect(a.entrega.cidades).toEqual([{ cidade: 'Londrina', uf: 'PR', ibge: null }]);
    });
});

describe('Produções vinculadas ao anúncio (slide "Clique para ver a produção")', () => {
    it('só entra com identificador no formato certo e foto https; repetida sai; há teto', () => {
        const { anuncios } = normalizarCatalogo(catalogo([anuncio(1, { producoes: [
            { id: ID(901), imagem: 'https://fotos.exemplo.org/p1.jpg' },
            { id: ID(901), imagem: 'https://fotos.exemplo.org/repetida.jpg' },
            { id: 'nao-e-uuid', imagem: 'https://fotos.exemplo.org/p2.jpg' },
            { id: ID(902), imagem: 'http://fotos.exemplo.org/sem-https.jpg' },
            { id: ID(903), imagem: 'https://fotos.exemplo.org:8080/com-porta.jpg' },
            { id: ID(904), url: 'https://link-pronto.exemplo.org/atividades/x', imagem: 'https://fotos.exemplo.org/p4.jpg' },
            'lixo', null,
            { id: ID(905), imagem: 'https://fotos.exemplo.org/p5.jpg' },
            { id: ID(906), imagem: 'https://fotos.exemplo.org/p6.jpg' },
        ] })]), 10, AGORA);
        // Link pronto que venha junto é ignorado: só id e foto são aproveitados.
        expect(anuncios[0].producoes).toEqual([
            { id: ID(901), imagem: 'https://fotos.exemplo.org/p1.jpg' },
            { id: ID(904), imagem: 'https://fotos.exemplo.org/p4.jpg' },
            { id: ID(905), imagem: 'https://fotos.exemplo.org/p5.jpg' },
        ]);
    });

    it('catálogo sem o campo (feirinha mais antiga) continua valendo, sem produções', () => {
        const { anuncios } = normalizarCatalogo(catalogo([anuncio(1), anuncio(2, { producoes: 'texto' })]), 10, AGORA);
        expect(anuncios.map((a) => a.producoes)).toEqual([[], []]);
    });
});
