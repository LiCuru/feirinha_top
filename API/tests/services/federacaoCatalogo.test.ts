import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CatalogoService, MAX_ETIQUETAS, MAX_IMAGENS } from '../../src/services/federacao/catalogoService';
import { FORMATO_CATALOGO, VERSAO_CATALOGO } from '../../src/services/federacao/federacaoConfig';

// Catálogo público lido por outras feirinhas (D116, 2026-12-05).
//
// O que esta suíte prova:
//   1. o anúncio público entra, com só os campos do contrato;
//   2. NADA privado sai: estoque, destaque, avaliações, WhatsApp, ids de pessoa;
//   3. vitrine privada → o anúncio viaja sem `slug` (o nome fica sem link);
//   4. chave "outras feirinhas" desligada → o anúncio não viaja.

const MUNICIPIO = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };
let vendedora: any;
let anuncioId: string;
const slug = `fed-${randomUUID().slice(0, 8)}`;

async function doCatalogo(id: string) {
    return (await CatalogoService.montar()).anuncios.find((a) => a.id === id);
}

beforeAll(async () => {
    vendedora = await createUserWithPassword({ email: `fed-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({
        where: { id: vendedora.id },
        data: { pix_key: 'fed@pix.test', pix_key_type: 'email', username_slug: slug, perfil_publico: true, retirada_local: true },
    });
    const e = await prisma.endereco.create({ data: { cep: '80010-000', ...MUNICIPIO, created_by: vendedora.id }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: vendedora.id, endereco_id: e.id, modified_by: vendedora.id, modification_type: 'CREATE' } });
    const criado: any = await ProdutoVendaService.create(vendedora.id, {
        titulo: 'Geleia de amora',
        descricao: 'Feita em casa',
        tags: ['Doces', 'Geleias'],
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 18, quantidade_inicial: 3 }],
    } as any);
    anuncioId = criado.id;
});

afterAll(async () => {
    await prisma.produtoUnidade.deleteMany({ where: { created_by: vendedora.id } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: vendedora.id } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: vendedora.id } });
    await prisma.endereco.deleteMany({ where: { created_by: vendedora.id } });
    await prisma.usuario.delete({ where: { id: vendedora.id } }).catch(() => undefined);
});

describe('Catálogo federado', () => {
    it('traz o envelope do contrato e o anúncio público, só com os campos combinados', async () => {
        const c = await CatalogoService.montar();
        expect(c.formato).toBe(FORMATO_CATALOGO);
        expect(c.versao).toBe(VERSAO_CATALOGO);
        expect(typeof c.feirinha.nome).toBe('string');

        const a = c.anuncios.find((x) => x.id === anuncioId)!;
        expect(a).toBeDefined();
        expect(Object.keys(a).sort()).toEqual(
            ['criado_em', 'descricao', 'entrega', 'etiquetas', 'id', 'imagens', 'preco_max', 'preco_min', 'producoes', 'titulo', 'unidade', 'vendedor'],
        );
        expect(a.titulo).toBe('Geleia de amora');
        expect(a.preco_min).toBe(18);
        expect(a.vendedor).toEqual({ tipo: 'pessoa', nome: expect.any(String), slug });
        expect(Object.keys(a.vendedor).sort()).toEqual(['nome', 'slug', 'tipo']);
        expect(a.entrega.retirada).toBe(true);
        expect(a.entrega.origem).toEqual({ cidade: 'Curitiba', uf: 'PR', ibge: '4106902' });
        expect(a.etiquetas.length).toBeLessThanOrEqual(MAX_ETIQUETAS);
        expect(a.imagens.length).toBeLessThanOrEqual(MAX_IMAGENS);
        expect(new Date(a.criado_em).toString()).not.toBe('Invalid Date');
    });

    it('não deixa sair estoque, destaque, avaliação, contato nem id de pessoa', async () => {
        const texto = JSON.stringify(await CatalogoService.montar());
        for (const proibido of ['quantidade_disponivel', 'destaque', 'avaliacao', 'whatsapp', 'usuario_vendedor_id', 'email', 'cpf', 'pix']) {
            expect(texto).not.toContain(proibido);
        }
        expect(texto).not.toContain(vendedora.id);
    });

    it('vitrine privada: o anúncio viaja sem slug', async () => {
        await prisma.usuario.update({ where: { id: vendedora.id }, data: { perfil_publico: false } });
        try {
            const a = await doCatalogo(anuncioId);
            expect(a).toBeDefined();
            expect(a!.vendedor.slug).toBeNull();
        } finally {
            await prisma.usuario.update({ where: { id: vendedora.id }, data: { perfil_publico: true } });
        }
    });

    it('chave "outras feirinhas" desligada: o anúncio não viaja', async () => {
        await prisma.usuario.update({ where: { id: vendedora.id }, data: { anuncios_viajam: false } });
        try {
            expect(await doCatalogo(anuncioId)).toBeUndefined();
        } finally {
            await prisma.usuario.update({ where: { id: vendedora.id }, data: { anuncios_viajam: true } });
        }
        expect(await doCatalogo(anuncioId)).toBeDefined();
    });
});
