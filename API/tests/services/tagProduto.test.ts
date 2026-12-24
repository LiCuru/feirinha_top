import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { TagProdutoService, chaveDaTag, chaveDeJuncao, etiquetasDaFeira, MAX_POR_ANUNCIO } from '../../src/services/marketplace/tagProdutoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { createProduto } from '../../src/controllers/marketplace.controllers';

// Etiquetas de produto (2026-10-26): nomes livres por dono da venda, sem
// repetição (caixa/espaços), até 10 por anúncio; substituir o conjunto apaga
// a etiqueta que ficou sem anúncio; a lista do anúncio (Mercado) traz as suas.

let dona: { id: string }; let grupoId: string;
let anuncioA: string; let anuncioB: string; let anuncioGrupo: string;

async function anuncio(donoUsuario: string, grupo: string | null, titulo: string): Promise<string> {
    const row = await prisma.produtoVenda.create({
        data: {
            usuario_vendedor_id: donoUsuario, grupo_vendedor_id: grupo, ativo: true,
            ...(grupo ? { aprovado_por: donoUsuario, aprovado_em: new Date() } : {}),
            titulos: { create: { titulo, created_by: donoUsuario } },
        },
        select: { id: true },
    });
    return row.id;
}

beforeAll(async () => {
    dona = await createUserWithPassword({ email: `tag-${randomUUID()}@example.com`, senha: 'Senha123!' });
    grupoId = (await GrupoService.create(dona.id, { nome: 'Ateliê Tag' })).id;
    anuncioA = await anuncio(dona.id, null, 'Brigadeiro');
    anuncioB = await anuncio(dona.id, null, 'Beijinho');
    anuncioGrupo = await anuncio(dona.id, grupoId, 'Mandala');
});

afterAll(async () => {
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: dona.id } });
    await prisma.grupo.deleteMany({ where: { created_by: dona.id } });
    await prisma.usuario.deleteMany({ where: { id: dona.id } });
});

describe('TagProdutoService', () => {
    it('normaliza: apara, junta espaços, ignora repetidas (sem diferença de caixa), limita 10 (produto) ou 4 (anúncio) e 40 letras', () => {
        expect(TagProdutoService.normalizar(['  Doces ', 'doces', 'DOCES  finos', 'doces finos', ''])).toEqual(['Doces', 'DOCES finos']);
        expect(TagProdutoService.normalizar(undefined)).toEqual([]);
        expect(() => TagProdutoService.normalizar('doces')).toThrow(/lista/);
        expect(() => TagProdutoService.normalizar(['x'.repeat(41)])).toThrow(/40/);
        expect(() => TagProdutoService.normalizar(Array.from({ length: 11 }, (_, i) => `t${i}`))).toThrow(/10/);
        // Anúncio (2026-11-28): até 4, duas por linha no card.
        expect(TagProdutoService.normalizar(['a', 'b', 'c', 'd'], MAX_POR_ANUNCIO)).toEqual(['a', 'b', 'c', 'd']);
        expect(() => TagProdutoService.normalizar(['a', 'b', 'c', 'd', 'e'], MAX_POR_ANUNCIO)).toThrow(/4 etiquetas por anúncio/);
        expect(chaveDaTag('  Doces   Finos ')).toBe('doces finos');
    });

    it('define o conjunto do anúncio: cria o que falta, reaproveita pela chave, substitui, e apaga a etiqueta que ficou órfã', async () => {
        const a = await TagProdutoService.definirDoAnuncio(anuncioA, ['Doces', 'Festa'], dona.id);
        expect(a.map((t) => t.nome)).toEqual(['Doces', 'Festa']);
        // "doces" no outro anúncio é a MESMA etiqueta (chave), com o nome de quem criou.
        const b = await TagProdutoService.definirDoAnuncio(anuncioB, ['doces'], dona.id);
        expect(b[0].id).toBe(a[0].id);
        expect(b[0].nome).toBe('Doces');
        let lista = await TagProdutoService.listar({ usuarioId: dona.id });
        expect(lista.map((t) => `${t.nome}:${t.anuncios}`)).toEqual(['Doces:2', 'Festa:1']);
        // Tirar "Festa" do único anúncio que a tinha: ela some da lista.
        await TagProdutoService.definirDoAnuncio(anuncioA, ['Doces'], dona.id);
        lista = await TagProdutoService.listar({ usuarioId: dona.id });
        expect(lista.map((t) => t.nome)).toEqual(['Doces']);
        const por = await TagProdutoService.porProduto([anuncioA, anuncioB, anuncioGrupo]);
        expect(por.get(anuncioA)!.map((t) => t.nome)).toEqual(['Doces']);
        expect(por.get(anuncioGrupo)).toBeUndefined();
    });

    it('a etiqueta do grupo é do grupo: mesma palavra, outra etiqueta; a lista da lente é a do dono', async () => {
        const g = await TagProdutoService.definirDoAnuncio(anuncioGrupo, ['Doces'], dona.id);
        const pessoais = await TagProdutoService.listar({ usuarioId: dona.id });
        expect(g[0].id).not.toBe(pessoais[0].id);
        expect((await TagProdutoService.listar({ grupoId })).map((t) => t.nome)).toEqual(['Doces']);
    });

    // 2026-12-20: o cadastro do anúncio recebia as etiquetas e não as gravava
    // (só entravam ao editar depois). O teste passa pela rota, que era onde
    // elas se perdiam.
    it('anunciar já com etiquetas: o anúncio nasce com elas e o histórico registra cada uma', async () => {
        // Quem anuncia precisa de endereço (é ele que define a região atendida).
        const end = await prisma.endereco.create({ data: { cep: '11410000', localidade: 'Guarujá', uf: 'SP', ibge_code: '3518701', logradouro: 'Rua A', complemento: 'nº 1', bairro: 'Centro', created_by: dona.id }, select: { id: true } });
        await prisma.usuarioEndereco.create({ data: { usuario_id: dona.id, endereco_id: end.id, modified_by: dona.id, modification_type: 'CREATE' } });
        await prisma.usuario.update({ where: { id: dona.id }, data: { retirada_local: true } });
        let status = 0; let corpo: any = null;
        const res: any = { status(c: number) { status = c; return res; }, json(b: unknown) { corpo = b; return res; } };
        const req: any = {
            user: { id: dona.id }, headers: {}, query: {}, params: {},
            body: { titulo: 'Brinco de semente', tags: ['Brincos', 'Artesanato'], perecivel: false, unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 25, quantidade_inicial: 2 }] },
        };
        await createProduto(req, res);
        expect(status).toBe(201);
        expect((corpo.tags as Array<{ nome: string }>).map((t) => t.nome)).toEqual(['Artesanato', 'Brincos']);
        const eventos = await prisma.produtoEvento.findMany({ where: { produto_id: corpo.id, tipo: { startsWith: 'etiqueta_' } }, select: { tipo: true, detalhe: true, created_by: true } });
        expect(eventos.map((e) => `${e.tipo}:${e.detalhe}`).sort()).toEqual(['etiqueta_adicionada:Artesanato', 'etiqueta_adicionada:Brincos']);
        expect(eventos.every((e) => e.created_by === dona.id)).toBe(true);
        // Não deixa etiqueta sobrando para os testes seguintes.
        await prisma.produtoVenda.delete({ where: { id: corpo.id } });
        await prisma.produtoTag.deleteMany({ where: { usuario_id: dona.id, anuncios: { none: {} }, produtos_artesanais: { none: {} } } });
    });

    it('histórico: tirar e pôr etiqueta registram o nome de cada uma; salvar igual não registra nada', async () => {
        const id = await anuncio(dona.id, null, 'Cocada');
        const tipos = async () => (await prisma.produtoEvento.findMany({ where: { produto_id: id }, orderBy: { created_at: 'asc' }, select: { tipo: true, detalhe: true } })).map((e) => `${e.tipo}:${e.detalhe}`);
        await TagProdutoService.definirDoAnuncio(id, ['Coco', 'Festa junina'], dona.id);
        expect((await tipos()).sort()).toEqual(['etiqueta_adicionada:Coco', 'etiqueta_adicionada:Festa junina']);
        await TagProdutoService.definirDoAnuncio(id, ['coco', 'Festa junina'], dona.id); // o mesmo conjunto
        expect(await tipos()).toHaveLength(2);
        await TagProdutoService.definirDoAnuncio(id, ['Coco', 'Natal'], dona.id);
        expect((await tipos()).slice(2).sort()).toEqual(['etiqueta_adicionada:Natal', 'etiqueta_removida:Festa junina']);
        // A linha do tempo do anúncio mostra os eventos a quem é dono.
        const hist: any = await ProdutoVendaService.historico(dona.id, id, null);
        const linhas = (hist.eventos ?? hist) as Array<{ tipo: string; detalhe: string | null }>;
        expect(linhas.filter((e) => e.tipo === 'etiqueta_removida').map((e) => e.detalhe)).toEqual(['Festa junina']);
        await TagProdutoService.definirDoAnuncio(id, [], dona.id);
        await prisma.produtoVenda.delete({ where: { id } });
    });

    it('setTags exige gerenciar o anúncio; a lista do Mercado traz as etiquetas', async () => {
        const outro = await createUserWithPassword({ email: `tag-outro-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(ProdutoVendaService.setTags(anuncioA, outro.id, ['x'])).rejects.toThrow();
            const r = await ProdutoVendaService.setTags(anuncioA, dona.id, ['Doces', 'Natal']);
            expect(r.map((t) => t.nome)).toEqual(['Doces', 'Natal']);
            const a: any = await ProdutoVendaService.getById(anuncioA, dona.id);
            expect(a.tags.map((t: any) => t.nome)).toEqual(['Doces', 'Natal']);
        } finally {
            await prisma.usuario.deleteMany({ where: { id: outro.id } });
        }
    });
    it('o PRODUTO (card de Produção/Finanças) também leva etiquetas; a mesma etiqueta serve aos dois; órfã só some quando sai dos dois', async () => {
        const pa = await ProdutoArtesanalService.create(dona.id, { nome: 'Pão de mel', descricao: null } as any);
        const r = await TagProdutoService.definirDoProduto(pa.id, ['Doces', 'Padaria'], dona.id);
        expect(r.map((t) => t.nome)).toEqual(['Doces', 'Padaria']);
        // "Doces" é a mesma etiqueta do anúncio A (mesma chave, mesmo dono).
        const porAnuncio = await TagProdutoService.porProduto([anuncioA]);
        expect(porAnuncio.get(anuncioA)!.find((t) => t.nome === 'Doces')!.id).toBe(r[0].id);
        expect((await TagProdutoService.porProdutoArtesanal([pa.id])).get(pa.id)!.map((t) => t.nome)).toEqual(['Doces', 'Padaria']);
        let lista = await TagProdutoService.listar({ usuarioId: dona.id });
        expect(lista.find((t) => t.nome === 'Doces')).toMatchObject({ anuncios: 2, produtos: 1 });
        // Tirar "Doces" do produto não apaga a etiqueta (o anúncio A ainda a tem); "Padaria" some.
        await TagProdutoService.definirDoProduto(pa.id, [], dona.id);
        lista = await TagProdutoService.listar({ usuarioId: dona.id });
        expect(lista.map((t) => t.nome)).toEqual(['Doces', 'Natal']);
    });
    // ── Etiquetas da feira (2026-11-19): filtro do feed, sugestões e moderação ──
    it('etiquetasDaFeira soma pelo NOME entre donos, mostra a grafia mais usada e ordena do mais usado', () => {
        const r = etiquetasDaFeira([['Hortaliças', 'Orgânico'], ['hortaliças'], ['hortaliças', 'HORTALIÇAS'], ['Doces']], 10);
        expect(r).toEqual([
            { chave: 'hortalica', nome: 'hortaliças', anuncios: 3 },
            { chave: 'doc', nome: 'Doces', anuncios: 1 },
            { chave: 'organico', nome: 'Orgânico', anuncios: 1 },
        ]);
        expect(etiquetasDaFeira([['a'], ['b'], ['b']], 1)).toEqual([{ chave: 'b', nome: 'b', anuncios: 2 }]);
    });

    // 2026-12-05 (D116): a junção para quem compra ignora acento e singular/plural.
    it('chaveDeJuncao junta acento e singular/plural, palavra por palavra', () => {
        const juntos: string[][] = [
            ['Doce', 'doces', 'DOCES'],
            ['bolo', 'Bolos'],
            ['flor', 'flores'],
            ['pão', 'pães', 'pao'],
            ['limão', 'limões'],
            ['grão', 'grãos'],
            ['raiz', 'raízes'],
            ['natural', 'naturais'],
            ['pastel', 'pastéis'],
            ['bombom', 'bombons'],
            ['hortaliça', 'hortaliças', 'hortalicas'],
            ['árvore', 'árvores'],
            ['semente', 'sementes'],
            ['legume', 'legumes'],
            ['geleia', 'geleias'],
            ['chá', 'chás', 'cha'],
            ['doce caseiro', 'Doces  caseiros'],
            ['pão de queijo', 'pães de queijo'],
            ['mês', 'meses'],
        ];
        for (const grupo of juntos) {
            const chaves = new Set(grupo.map(chaveDeJuncao));
            expect([grupo, [...chaves]]).toEqual([grupo, [chaveDeJuncao(grupo[0])]]);
        }
        // Não junta o que é diferente.
        const separados = ['doce', 'bolo', 'flor', 'pão', 'mel', 'queijo', 'artesanato', 'horta', 'hortaliça', 'lápis', 'tênis'];
        expect(new Set(separados.map(chaveDeJuncao)).size).toBe(separados.length);
        // Palavras que terminam em "s" no singular ficam inteiras.
        expect(chaveDeJuncao('Lápis')).toBe('lapis');
        expect(chaveDeJuncao('ônibus')).toBe('onibus');
        expect(chaveDeJuncao('gás')).toBe('gas');
        // A chave volta do app como filtro: tem de cair nela mesma.
        for (const nome of [...juntos.flat(), ...separados, 'países', 'país', 'cereais', 'jardins']) {
            const k = chaveDeJuncao(nome);
            expect(chaveDeJuncao(k)).toBe(k);
        }
        // O que a dona digitou continua igual nas etiquetas DELA.
        expect(chaveDaTag('Doces')).toBe('doces');
    });

    it('etiquetasDaFeira junta singular, plural e acento numa categoria só', () => {
        const r = etiquetasDaFeira([['Doces'], ['doce'], ['Doces'], ['hortalicas'], ['Hortaliças'], ['Hortaliças']], 10);
        expect(r).toEqual([
            { chave: 'doc', nome: 'Doces', anuncios: 3 },
            { chave: 'hortalica', nome: 'Hortaliças', anuncios: 3 },
        ]);
    });

    it('sugestões juntam a mesma palavra da pessoa e do grupo; anúncio inativo não conta', async () => {
        const unica = `Feira ${randomUUID().slice(0, 8)}`;
        await TagProdutoService.definirDoAnuncio(anuncioA, ['Doces', unica], dona.id);
        await TagProdutoService.definirDoAnuncio(anuncioGrupo, ['Doces', unica.toUpperCase()], dona.id);
        let s = (await TagProdutoService.sugestoes(1000)).find((e) => e.chave === chaveDeJuncao(unica));
        expect(s?.anuncios).toBe(2);
        await prisma.produtoVenda.update({ where: { id: anuncioGrupo }, data: { ativo: false } });
        s = (await TagProdutoService.sugestoes(1000)).find((e) => e.chave === chaveDeJuncao(unica));
        expect(s?.anuncios).toBe(1);
        await prisma.produtoVenda.update({ where: { id: anuncioGrupo }, data: { ativo: true } });
    });

    it('a moderação corrige as etiquetas de um anúncio alheio: a etiqueta nasce do DONO e a troca vai para a linha do tempo', async () => {
        const moderadora = await createUserWithPassword({ email: `tag-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await TagProdutoService.definirDoAnuncio(anuncioB, ['doces'], dona.id);
            const r = await TagProdutoService.definirPelaModeracao(anuncioB, ['Doces', 'Matinais'], moderadora.id);
            expect(r.map((t) => t.nome)).toEqual(['Doces', 'Matinais']);
            // "Matinais" é da dona do anúncio (aparece nas etiquetas dela), não de quem moderou.
            expect((await TagProdutoService.listar({ usuarioId: dona.id })).map((t) => t.nome)).toContain('Matinais');
            expect(await TagProdutoService.listar({ usuarioId: moderadora.id })).toEqual([]);
            const eventos = await prisma.moderacaoEvento.findMany({ where: { produto_id: anuncioB, acao: 'etiquetas_alteradas' } });
            expect(eventos).toHaveLength(1);
            expect(eventos[0]).toMatchObject({ registrado_por: moderadora.id, usuario_id: dona.id });
            expect(eventos[0].motivo).toMatch(/Antes: Doces\. Depois: Doces, Matinais\./);
            // Salvar o mesmo conjunto (só mudou a caixa) não gera outro registro.
            await TagProdutoService.definirPelaModeracao(anuncioB, ['doces', 'matinais'], moderadora.id);
            expect(await prisma.moderacaoEvento.count({ where: { produto_id: anuncioB, acao: 'etiquetas_alteradas' } })).toBe(1);
        } finally {
            await prisma.moderacaoEvento.deleteMany({ where: { produto_id: anuncioB } });
            await prisma.usuario.deleteMany({ where: { id: moderadora.id } });
        }
    });
});
