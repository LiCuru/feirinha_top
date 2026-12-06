import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { ProducaoDoAnuncioService } from '../../src/services/atividade/producaoDoAnuncioService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { GastoService } from '../../src/services/gasto/gastoService';
import { AtividadeImagemService } from '../../src/services/atividade/atividadeImagemService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';

// D65 (2026-10-16): "+ produção" direto no anúncio sem produção. A produção
// nasce pendurada num produto artesanal com o nome do anúncio (criado na hora),
// vinculada ao anúncio e pública — o mesmo resultado de cadastrar em Produção
// e depois "Vincular produção" no Mercado, num passo só.

let vendedor: any;
let outra: any;

async function novoAnuncio(titulo = 'Mel silvestre') {
    return ProdutoVendaService.create(vendedor.id, {
        titulo,
        descricao: 'Da roça',
        unidades_tipo: [{ unidade: 'pote', quantidade_por_unidade: 1, preco: 25, quantidade_inicial: 3 }],
        semente_crioula: false,
        perecivel: false,
    } as any);
}

/** Anunciar exige endereço com cidade e UF (define a região atendida). */
async function enderecoDoVendedor(userId: string) {
    const e = await prisma.endereco.create({
        data: { cep: '01310-200', logradouro: 'Av Paulista', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: userId },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    outra = await createUserWithPassword({ email: `outra-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'vend@pix.test', pix_key_type: 'email', retirada_local: true } });
    await enderecoDoVendedor(vendedor.id);
});

afterAll(async () => {
    const ids = [vendedor.id, outra.id];
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    // atividade e produto_artesanal caem em cascata com o usuário.
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

// 2026-11-29: produção de anúncio só se vincula com foto.
const foto = async () => (await prisma.imagem.create({ data: { uploaded_by: vendedor.id, imagem_url: 'https://cdn/producao.jpg' }, select: { id: true } })).id;

describe('ProducaoDoAnuncioService', () => {
    it('lista o anúncio sem produção; "+ produção" cria o produto, a produção pública e o vínculo; o anúncio sai da lista', async () => {
        const anuncio = await novoAnuncio();

        const antes = await ProducaoDoAnuncioService.listarAnuncios(vendedor.id, null);
        const linha = antes.find((a) => a.id === anuncio.id);
        expect(linha).toBeDefined();
        expect(linha!.titulo).toBe('Mel silvestre');
        expect(linha!.atividades).toEqual([]);

        const r = await ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao', descricao: 'Lote de outubro', imagem_ids: [await foto()] } as any, null);
        expect(r.produto_artesanal_criado).toBe(true);
        expect(r.atividade.visibility).toBe('public');

        const pa = await prisma.produtoArtesanal.findUnique({
            where: { id: r.produto_artesanal_id! },
            select: { grupo_id: true, created_by: true, produto_nomes: { select: { nome: true } } },
        });
        expect(pa?.grupo_id).toBeNull();
        expect(pa?.created_by).toBe(vendedor.id);
        expect(pa?.produto_nomes.map((n) => n.nome)).toEqual(['Mel silvestre']);

        const vinculo = await prisma.produtoVendaAtividade.findFirst({ where: { produto_id: anuncio.id, atividade_id: r.atividade.id } });
        expect(vinculo?.vinculado_por).toBe(vendedor.id);

        // D67: o anúncio continua sendo o card — agora com a produção dentro.
        const depois = await ProducaoDoAnuncioService.listarAnuncios(vendedor.id, null);
        const card = depois.find((a) => a.id === anuncio.id);
        expect(card?.atividades.map((a: any) => a.id)).toEqual([r.atividade.id]);

        // Segunda produção pelo mesmo anúncio: reaproveita o produto, não cria outro.
        const r2 = await ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao', imagem_ids: [await foto()] } as any, null);
        expect(r2.produto_artesanal_criado).toBe(false);
        expect(r2.produto_artesanal_id).toBe(r.produto_artesanal_id);
        const vinculos = await prisma.produtoVendaAtividade.count({ where: { produto_id: anuncio.id } });
        expect(vinculos).toBe(2);
    });

    // 2026-10-16: o produto criado pelo anúncio nasce sem foto — o card de
    // produção e a linha de Finanças mostram as fotos do anúncio ligado.
    it('o produto e a linha de Finanças herdam as fotos do anúncio ligado pela proveniência', async () => {
        const anuncio = await novoAnuncio('Doce de leite');
        const img = await prisma.imagem.create({ data: { uploaded_by: vendedor.id, imagem_url: 'https://cdn/doce.jpg' }, select: { id: true } });
        await prisma.produtoImagem.create({ data: { produto_id: anuncio.id, imagem_id: img.id, principal: true, created_by: vendedor.id } });

        const r = await ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao', imagem_ids: [await foto()] } as any, null);
        const lista: any[] = await ProdutoArtesanalService.listMine(vendedor.id);
        const pa = lista.find((p) => p.id === r.produto_artesanal_id);
        expect(pa.imagens).toEqual([]);
        expect(pa.anuncio_imagens).toEqual(['https://cdn/doce.jpg']);

        // D67: em Finanças o card é o ANÚNCIO; o produto por trás não tem linha própria.
        // (D75: o gasto é lançamento do card do anúncio, não da produção.)
        await GastoService.addAtividade(vendedor.id, { tipo: 'gasto', nome: 'Lenha', valor: 22, produto_venda_id: anuncio.id });
        await GastoService.addAtividade(vendedor.id, { tipo: 'ganho', nome: 'Feira', valor: 10, produto_venda_id: anuncio.id });
        const resumo: any = await GastoService.resumo(vendedor.id, {}, null);
        expect(resumo.por_especie.some((e: any) => e.produto_artesanal_id === r.produto_artesanal_id)).toBe(false);
        const linha = resumo.por_especie.find((e: any) => e.produto_row_id === anuncio.id);
        expect(linha).toBeDefined();
        expect(linha.especie_nome_popular).toBe('Doce de leite');
        expect(linha.imagens).toContain('https://cdn/doce.jpg');
        expect(linha.total).toBe(22);
        expect(linha.earned).toBe(10);
        expect(linha.atividades_producao.map((a: any) => a.id)).toEqual([r.atividade.id]);
        expect(linha.atividades.map((a: any) => a.nome).sort()).toEqual(['Feira', 'Lenha']);
        // O produto por trás sai da lista de cards de Produção (vive no card do anúncio).
        expect(pa.anuncio_ids).toEqual([anuncio.id]);
        // Alvos do "+ gasto" do card do anúncio: a produção vinculada.
        const alvos = await GastoService.listAlvos(vendedor.id, { produtoVendaId: anuncio.id }, null);
        expect(alvos.map((a) => a.id)).toEqual([r.atividade.id]);
    });

    it('sem foto, "+ produção" do anúncio é recusada antes de criar qualquer coisa (2026-11-29)', async () => {
        const anuncio = await novoAnuncio('Rapadura');
        await expect(ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao' } as any, null))
            .rejects.toThrow('precisa de ao menos uma foto');
        expect(await prisma.produtoVendaAtividade.count({ where: { produto_id: anuncio.id } })).toBe(0);
        expect(await prisma.produtoArtesanal.count({ where: { created_by: vendedor.id, produto_nomes: { some: { nome: 'Rapadura' } } } })).toBe(0);
    });

    it('remover a última foto desvincula a produção do anúncio e devolve o anúncio afetado (2026-11-29)', async () => {
        const anuncio = await novoAnuncio('Melado de cana');
        const r = await ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao', imagem_ids: [await foto(), await foto()] } as any, null);
        const fotos = await prisma.atividadeImagem.findMany({ where: { atividade_id: r.atividade.id }, select: { id: true } });
        expect(fotos).toHaveLength(2);

        // Ainda sobra uma: o vínculo fica.
        expect(await AtividadeImagemService.remove(vendedor.id, r.atividade.id, fotos[0].id)).toEqual({ anuncios_desvinculados: [] });
        expect(await prisma.produtoVendaAtividade.count({ where: { produto_id: anuncio.id } })).toBe(1);

        // A última: desvincula, avisa qual anúncio e grava o evento.
        const fim = await AtividadeImagemService.remove(vendedor.id, r.atividade.id, fotos[1].id);
        expect(fim.anuncios_desvinculados).toEqual([{ id: anuncio.id, titulo: 'Melado de cana' }]);
        expect(await prisma.produtoVendaAtividade.count({ where: { produto_id: anuncio.id } })).toBe(0);
        const eventos = await prisma.produtoEvento.findMany({ where: { produto_id: anuncio.id, tipo: 'producao_desvinculada' }, select: { detalhe: true } });
        expect(eventos.map((e) => e.detalhe)).toEqual(['producao — ficou sem foto']);

        // Sem foto, não volta: o "Vincular produção" recusa.
        await expect(ProdutoVendaService.update(anuncio.id, vendedor.id, { atividade_ids: [r.atividade.id] } as any))
            .rejects.toThrow('está sem foto');
    });

    // 2026-12-03: produção na lixeira seguia no card ("Clique para ver a
    // produção") e a página dela respondia 403 para quem compra.
    it('produção excluída some do card do anúncio e volta quando é recuperada (2026-12-03)', async () => {
        const anuncio = await novoAnuncio('Compota de figo');
        const r = await ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao', imagem_ids: [await foto()] } as any, null);
        const ids = async () => ((await ProdutoVendaService.getById(anuncio.id, outra.id)) as any).atividades.map((a: any) => a.id);
        expect(await ids()).toEqual([r.atividade.id]);

        await AtividadeService.remove(r.atividade.id, vendedor.id);
        expect(await ids()).toEqual([]);
        // O vínculo fica guardado: recuperar a produção devolve o slide.
        expect(await prisma.produtoVendaAtividade.count({ where: { produto_id: anuncio.id } })).toBe(1);

        await AtividadeService.restore(r.atividade.id, vendedor.id);
        expect(await ids()).toEqual([r.atividade.id]);
    });

    it('quem não gerencia o anúncio não cria produção nele; lente errada é recusada', async () => {
        const anuncio = await novoAnuncio('Geleia de amora');
        await expect(ProducaoDoAnuncioService.criar(outra.id, anuncio.id, { tipo: 'producao' } as any, null))
            .rejects.toMatchObject({ statusCode: 403 });
        // Anúncio pessoal registrado sob uma lente de grupo: recusa antes de criar qualquer coisa.
        await expect(ProducaoDoAnuncioService.criar(vendedor.id, anuncio.id, { tipo: 'producao' } as any, randomUUID()))
            .rejects.toMatchObject({ statusCode: 400 });
        expect(await prisma.produtoVendaAtividade.count({ where: { produto_id: anuncio.id } })).toBe(0);
        expect(await prisma.produtoArtesanal.count({ where: { created_by: vendedor.id, produto_nomes: { some: { nome: 'Geleia de amora' } } } })).toBe(0);
    });
});
