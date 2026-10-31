import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { TagProdutoService, chaveDaTag } from '../../src/services/marketplace/tagProdutoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';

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
    it('normaliza: apara, junta espaços, ignora repetidas (sem diferença de caixa), limita 10 e 40 letras', () => {
        expect(TagProdutoService.normalizar(['  Doces ', 'doces', 'DOCES  finos', 'doces finos', ''])).toEqual(['Doces', 'DOCES finos']);
        expect(TagProdutoService.normalizar(undefined)).toEqual([]);
        expect(() => TagProdutoService.normalizar('doces')).toThrow(/lista/);
        expect(() => TagProdutoService.normalizar(['x'.repeat(41)])).toThrow(/40/);
        expect(() => TagProdutoService.normalizar(Array.from({ length: 11 }, (_, i) => `t${i}`))).toThrow(/10/);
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
});
