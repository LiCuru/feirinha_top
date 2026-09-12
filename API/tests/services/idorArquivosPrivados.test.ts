import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';
import { IdentidadeService } from '../../src/services/user/identidadeService';

// ── About this suite ─────────────────────────────────────────────────────────
// TESTE DE CONTROLE DE ACESSO (IDOR / OWASP A01) das rotas que servem arquivo do
// bucket privado. Objeto privado no R2 não tem URL: o acesso passa pelo proxy
// autenticado da API, então quem autoriza é o BACKEND. Um IDOR seria (1) servir
// o arquivo a qualquer sessão logada sem checar participação, ou (2) aceitar um
// id de arquivo na URL sem exigir que ele pertença ao objeto-pai.
//
// Cenário: comprador, vendedor e um ATACANTE sem relação nenhuma. As asserções
// são "o atacante toma 403" e "id de arquivo de outro pedido dá 404 (não vira
// leitor genérico de imagens por id)".
//
// O @aws-sdk/client-s3 é mockado em tests/setup.ts: a autorização roda ANTES da
// leitura no R2, então o que se testa aqui é exatamente a decisão do backend.

const PIX_VENDEDOR = 'maria@example.com';
const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };

let vendedor: any;
let comprador: any;
let atacante: any;

async function enderecoEm(userId: string, cep: string) {
    const e = await prisma.endereco.create({
        data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO, created_by: userId },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    return e;
}

async function novoProduto() {
    const p: any = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Alface Crespa',
        descricao: 'Colhida hoje',
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 5 }],
        semente_crioula: false,
    } as any);
    return { ...p, default_tipo_id: p.variantes[0].id };
}

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: `comprovantes/${randomUUID()}.png`, uploaded_by: userId, mime_type: 'image/png' },
        select: { id: true },
    });
    return img.id;
}

/** Cria um pedido pago, com comprovante anexado pelo comprador. Devolve ids. */
async function pedidoPagoComComprovante() {
    const p = await novoProduto();
    const endereco = await enderecoEm(comprador.id, '01310-100');
    const c: any = await CompraService.create(comprador.id, {
        produto_unidade_tipo_id: p.default_tipo_id,
        quantidade: 1,
        endereco_id: endereco.id,
    } as any);
    const img = await novaImagem(comprador.id);
    await CompraService.anexarComprovante(c.id, comprador.id, img);
    return { compraId: c.id as string, imagemId: img };
}

async function limpar(ids: string[]) {
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
}

beforeAll(async () => {
    const mk = (t: string) => createUserWithPassword({ email: `idor-${t}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [vendedor, comprador, atacante] = await Promise.all([mk('vend'), mk('comp'), mk('atk')]);
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id, atacante.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id, atacante.id] } } });
});

beforeEach(async () => {
    process.env.PAGAMENTO_MANUAL = 'true';
    await limpar([vendedor.id, comprador.id, atacante.id]);
    await enderecoEm(vendedor.id, '01310-200');
    await prisma.usuario.update({
        where: { id: vendedor.id },
        data: { pix_key: PIX_VENDEDOR, pix_key_type: 'email', retirada_local: true },
    });
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation(() => {
        throw new Error('modo manual não deveria chamar a Efí');
    });
});

afterEach(() => {
    delete process.env.PAGAMENTO_MANUAL;
});

describe('IDOR — comprovante de compra', () => {
    it('comprador e vendedor leem o comprovante do próprio pedido', async () => {
        const { compraId, imagemId } = await pedidoPagoComComprovante();
        await expect(CompraService.getComprovanteArquivo(compraId, imagemId, comprador.id)).resolves.toBeDefined();
        await expect(CompraService.getComprovanteArquivo(compraId, imagemId, vendedor.id)).resolves.toBeDefined();
    });

    it('atacante sem relação com o pedido toma 403', async () => {
        const { compraId, imagemId } = await pedidoPagoComComprovante();
        await expect(CompraService.getComprovanteArquivo(compraId, imagemId, atacante.id))
            .rejects.toThrow(/acesso/i);
    });

    it('id de comprovante de OUTRO pedido, na rota deste, dá 404 (sem leitor genérico)', async () => {
        const alvo = await pedidoPagoComComprovante();
        const outro = await pedidoPagoComComprovante();
        // comprador é participante de ambos, mas a imagem do 'outro' não pertence ao 'alvo'
        await expect(CompraService.getComprovanteArquivo(alvo.compraId, outro.imagemId, comprador.id))
            .rejects.toThrow(/comprovante/i);
    });
});

describe('IDOR — QR arquivado da compra', () => {
    it('atacante não lê o QR do pedido alheio', async () => {
        const { compraId } = await pedidoPagoComComprovante();
        await expect(CompraService.getQrCodeArquivo(compraId, atacante.id)).rejects.toThrow(/acesso/i);
    });
});

describe('IDOR — nota fiscal / frete / reembolso (imagem derivada do próprio pedido)', () => {
    it('atacante não lê a nota fiscal do pedido alheio', async () => {
        const { compraId } = await pedidoPagoComComprovante();
        const notaImg = await novaImagem(vendedor.id);
        await prisma.compra.update({ where: { id: compraId }, data: { nota_fiscal_imagem_id: notaImg } });
        await expect(CompraService.getNotaFiscalArquivo(compraId, atacante.id)).rejects.toThrow(/acesso/i);
        await expect(CompraService.getNotaFiscalArquivo(compraId, comprador.id)).resolves.toBeDefined();
    });

    it('atacante não lê o comprovante de frete do pedido alheio', async () => {
        const { compraId } = await pedidoPagoComComprovante();
        const freteImg = await novaImagem(vendedor.id);
        await prisma.compra.update({ where: { id: compraId }, data: { frete_comprovante_imagem_id: freteImg } });
        await expect(CompraService.getComprovanteFreteArquivo(compraId, atacante.id)).rejects.toThrow(/acesso/i);
        await expect(CompraService.getComprovanteFreteArquivo(compraId, vendedor.id)).resolves.toBeDefined();
    });

    it('atacante não lê o comprovante de reembolso do pedido alheio', async () => {
        const { compraId } = await pedidoPagoComComprovante();
        const reembImg = await novaImagem(vendedor.id);
        await prisma.compra.update({ where: { id: compraId }, data: { reembolso_comprovante_imagem_id: reembImg } });
        await expect(CompraService.getComprovanteReembolsoArquivo(compraId, atacante.id)).rejects.toThrow(/acesso/i);
        await expect(CompraService.getComprovanteReembolsoArquivo(compraId, comprador.id)).resolves.toBeDefined();
    });
});

describe('IDOR — documento de identidade', () => {
    it('só o dono e o moderador leem; terceiro toma 403', async () => {
        const img = await novaImagem(comprador.id);
        const ident = await prisma.usuarioIdentidade.create({
            data: { usuario_id: comprador.id, imagem_id: img },
            select: { id: true },
        });
        await expect(IdentidadeService.arquivo(ident.id, comprador.id)).resolves.toBeDefined();
        await expect(IdentidadeService.arquivo(ident.id, atacante.id)).rejects.toThrow(/pessoa|moderação|acesso/i);
    });
});
