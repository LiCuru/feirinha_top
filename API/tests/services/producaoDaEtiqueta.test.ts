import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { ProducaoDoAnuncioService } from '../../src/services/atividade/producaoDoAnuncioService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { TagProdutoService } from '../../src/services/marketplace/tagProdutoService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';

// 2026-11-27 — no cadastro do anúncio, "criar a produção desta etiqueta": a
// etiqueta (categoria) vira um card de Produção com o nome dela, e o anúncio
// nasce vinculado. Dois anúncios da mesma etiqueta caem no MESMO card.

let vendedor: any;

async function novoAnuncio(titulo: string, tags: string[]) {
    return ProdutoVendaService.create(vendedor.id, {
        titulo,
        descricao: 'Da roça',
        tags,
        unidades_tipo: [{ unidade: 'maço', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 3 }],
        semente_crioula: false,
        perecivel: true,
    } as any);
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `etq-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'etq@pix.test', pix_key_type: 'email', retirada_local: true } });
    const e = await prisma.endereco.create({
        data: { cep: '01310-200', logradouro: 'Av Paulista', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: vendedor.id },
    });
    await prisma.usuarioEndereco.create({ data: { usuario_id: vendedor.id, endereco_id: e.id, modified_by: vendedor.id, modification_type: 'CREATE' } });
});

afterAll(async () => {
    const ids = [vendedor.id];
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

const vinculos = (produtoId: string) =>
    prisma.produtoVendaAtividade.findMany({ where: { produto_id: produtoId }, select: { atividade_id: true, atividade: { select: { produto_artesanal_id: true, visibility: true } } } });

const foto = async () => (await prisma.imagem.create({ data: { uploaded_by: vendedor.id, imagem_url: 'https://cdn/producao.jpg' }, select: { id: true } })).id;

describe('ProducaoDoAnuncioService.criarDaEtiqueta', () => {
    it('cria o card com o nome da etiqueta e pendura a etiqueta nele; sem registro com foto, o anúncio fica sem produção (2026-11-29)', async () => {
        const anuncio = await novoAnuncio('Alface crespa', ['Hortaliças', 'orgânico']);
        const r = await ProducaoDoAnuncioService.criarDaEtiqueta(vendedor.id, anuncio.id, 'hortaliças', null);
        expect(r.produto_artesanal_criado).toBe(true);
        expect(r.vinculada).toBe(false);
        expect(r.atividade_id).toBeNull();
        // O nome é o da etiqueta como já existia (grafia do anúncio).
        expect(r.nome).toBe('Hortaliças');

        const pa = await prisma.produtoArtesanal.findUnique({
            where: { id: r.produto_artesanal_id },
            select: { grupo_id: true, created_by: true, produto_nomes: { select: { nome: true } } },
        });
        expect(pa?.grupo_id).toBeNull();
        expect(pa?.created_by).toBe(vendedor.id);
        expect(pa?.produto_nomes.map((n) => n.nome)).toEqual(['Hortaliças']);
        expect((await TagProdutoService.porProdutoArtesanal([r.produto_artesanal_id])).get(r.produto_artesanal_id)?.map((t) => t.nome)).toEqual(['Hortaliças']);

        // Produção sem foto não entra na vitrine: nada vinculado, nenhum registro em branco criado.
        expect(await vinculos(anuncio.id)).toHaveLength(0);
        expect(await prisma.atividade.count({ where: { produto_artesanal_id: r.produto_artesanal_id } })).toBe(0);

        // A lista de Produção devolve as etiquetas do card.
        const lista = await ProdutoArtesanalService.listMine(vendedor.id);
        expect(lista.find((p: any) => p.id === r.produto_artesanal_id)?.tags).toEqual(['Hortaliças']);
    });

    it('segundo anúncio da mesma etiqueta reaproveita o card e vincula o registro de produção com foto', async () => {
        const total = () => prisma.produtoArtesanal.count({ where: { created_by: vendedor.id } });
        const antes = await total();
        const card = await prisma.produtoArtesanal.findFirstOrThrow({ where: { created_by: vendedor.id, produto_nomes: { some: { nome: 'Hortaliças' } } }, select: { id: true } });
        // Um registro sem foto (mais recente) e um com foto: vale o que tem foto.
        const comFoto = await AtividadeService.create(vendedor.id, { tipo: 'producao', produto_artesanal_id: card.id, imagem_ids: [await foto()] } as any, null);
        await AtividadeService.create(vendedor.id, { tipo: 'producao', produto_artesanal_id: card.id } as any, null);

        const anuncio = await novoAnuncio('Couve manteiga', ['hortaliças']);
        const r = await ProducaoDoAnuncioService.criarDaEtiqueta(vendedor.id, anuncio.id, 'Hortaliças', null);
        expect(r.produto_artesanal_criado).toBe(false);
        expect(r.vinculada).toBe(true);
        expect(r.atividade_id).toBe(comFoto.id);
        expect(await total()).toBe(antes);
        const v = await vinculos(anuncio.id);
        expect(v).toHaveLength(1);
        expect(v[0].atividade.produto_artesanal_id).toBe(card.id);
        expect(v[0].atividade.visibility).toBe('public');
        // Repetir no mesmo anúncio não duplica o vínculo.
        await ProducaoDoAnuncioService.criarDaEtiqueta(vendedor.id, anuncio.id, 'Hortaliças', null);
        expect(await vinculos(anuncio.id)).toHaveLength(1);
    });

    it('mantém a produção que o anúncio já tinha; recusa etiqueta de 1 letra e anúncio de outra pessoa', async () => {
        const anuncio = await novoAnuncio('Geleia de pitanga', ['doces']);
        await ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao', imagem_ids: [await foto()] } as any, null);
        const r = await ProducaoDoAnuncioService.criarDaEtiqueta(vendedor.id, anuncio.id, 'doces', null);
        const card = await AtividadeService.create(vendedor.id, { tipo: 'producao', produto_artesanal_id: r.produto_artesanal_id, imagem_ids: [await foto()] } as any, null);
        expect(card.id).toBeDefined();
        await ProducaoDoAnuncioService.criarDaEtiqueta(vendedor.id, anuncio.id, 'doces', null);
        expect(await vinculos(anuncio.id)).toHaveLength(2);

        await expect(ProducaoDoAnuncioService.criarDaEtiqueta(vendedor.id, anuncio.id, 'x', null)).rejects.toThrow('ao menos 2 letras');
        const intrusa = await createUserWithPassword({ email: `etq-x-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(ProducaoDoAnuncioService.criarDaEtiqueta(intrusa.id, anuncio.id, 'doces', null)).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: intrusa.id } });
        }
    });
});
