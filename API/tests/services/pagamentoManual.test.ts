import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';

// ── About this suite ─────────────────────────────────────────────────────────
// Modo de pagamento MANUAL (PAGAMENTO_MANUAL=true) — o marketplace sem PSP:
//   - checkout: cobrança é um BR Code estático para a CHAVE DO VENDEDOR
//     (nunca a EFI_PIX_KEY), sem nenhuma chamada à Efí;
//   - baixa: só um seller party confirma (é na conta dele que o dinheiro cai);
//     comprador/terceiro tomam 403. A confirmação percorre o mesmo caminho do
//     webhook (status pago + unidades vendidas), mas com ator na auditoria;
//   - fora do modo manual o endpoint de baixa não existe (403).

const PIX_VENDEDOR = 'maria@example.com';

let vendedor: any;
let comprador: any;
let endereco: any;

const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };

async function enderecoEm(userId: string, cep: string) {
    const e = await prisma.endereco.create({
        data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO, created_by: userId },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    return e;
}

async function limpar(ids: string[]) {
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    // Comprovantes de teste — o FK em pagamento_pix é SET NULL, e a compra já
    // foi apagada acima; sem isto o deleteMany dos usuários esbarra no FK.
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
}

async function novoProdutoComum() {
    const p: any = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Alface Crespa',
        descricao: 'Colhida hoje',
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 3 }],
        semente_crioula: false,
    } as any);
    return { ...p, default_tipo_id: p.variantes[0].id };
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(async () => {
    process.env.PAGAMENTO_MANUAL = 'true';
    await limpar([vendedor.id, comprador.id]);
    await enderecoEm(vendedor.id, '01310-200');
    endereco = await enderecoEm(comprador.id, '01310-100');
    await prisma.usuario.update({
        where: { id: vendedor.id },
        data: { pix_key: PIX_VENDEDOR, pix_key_type: 'email', retirada_local: true },
    });
    // Se algo escapar para a Efí, o teste deve QUEBRAR — não mascarar.
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation(() => {
        throw new Error('modo manual não deveria chamar a Efí');
    });
});

afterEach(() => {
    delete process.env.PAGAMENTO_MANUAL;
});

describe('checkout no modo manual', () => {
    it('gera BR Code estático para a chave do vendedor, sem tocar a Efí', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 2,
            endereco_id: endereco.id,
        });
        expect(c.status).toBe('pending');
        expect(c.pix.chave).toBe(PIX_VENDEDOR);
        expect(c.pix.copia_cola).toContain('br.gov.bcb.pix');
        expect(c.pix.copia_cola).toContain(PIX_VENDEDOR);
        expect(c.pix.split.modo).toBe('manual');
        expect(EfiPixService.createCharge).not.toHaveBeenCalled();

        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id } });
        expect(pag?.pix_key).toBe(PIX_VENDEDOR);
        // Auditoria: o PNG do QR foi arquivado no bucket privado (S3 mockado
        // em tests/setup.ts) e o pointer — a KEY, não URL — ficou na cobrança;
        // o payload só sinaliza que existe (a leitura é pelo proxy autenticado).
        expect(pag?.qr_code_image_url).toBe(`qrcodes/pagamentos/compra-${c.id}.png`);
        expect(c.pix.qr_code_arquivado).toBe(true);
    });

    it('carrinho ("Finalizar com PIX") passa pelo mesmo caminho manual', async () => {
        const p = await novoProdutoComum();
        const compras: any[] = await CompraService.createFromCart(
            comprador.id,
            [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2 }],
            endereco.id,
        );
        expect(compras).toHaveLength(1);
        const c = compras[0];
        expect(c.status).toBe('pending');
        expect(c.pix.chave).toBe(PIX_VENDEDOR);
        expect(c.pix.copia_cola).toContain('br.gov.bcb.pix');
        // O QR do modal de checkout é gerado deste copia-e-cola.
        expect(c.pix.qr_code_base64).toMatch(/^data:image\//);
        // E o mesmo QR fica arquivado para auditoria também no caminho do carrinho.
        expect(c.pix.qr_code_arquivado).toBe(true);
        expect(c.pix.split.modo).toBe('manual');
        expect(EfiPixService.createCharge).not.toHaveBeenCalled();
        // E a baixa do vendedor fecha o ciclo igual à compra direta.
        const pago: any = await CompraService.confirmarPagamento(c.id, vendedor.id);
        expect(pago.status).toBe('pago');
    });

    it('QR arquivado: comprador e vendedor leem pelo proxy; terceiro toma 403', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        // S3 mockado (tests/setup.ts): o que se testa é autorização + key.
        const lido = await CompraService.getQrCodeArquivo(c.id, comprador.id);
        expect(lido.contentType).toBe('image/png');
        await expect(CompraService.getQrCodeArquivo(c.id, vendedor.id)).resolves.toBeDefined();
        const outro = await createUserWithPassword({ email: `x-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(CompraService.getQrCodeArquivo(c.id, outro.id)).rejects.toThrow(/acesso/i);
        } finally {
            await prisma.usuario.delete({ where: { id: outro.id } });
        }
        // Sem pointer (bucket indisponível na criação) ⇒ 404, não 500.
        await prisma.pagamentoPix.update({ where: { compra_id: c.id }, data: { qr_code_image_url: null } });
        await expect(CompraService.getQrCodeArquivo(c.id, comprador.id)).rejects.toThrow(/QR Code/i);
    });

    it('expõe o WhatsApp público do vendedor enquanto aguarda o comprovante', async () => {
        await prisma.usuarioWhatsapp.create({
            data: { usuario_id: vendedor.id, whatsapp_number: '+55 43 99999-8888', publico: true, added_by: vendedor.id },
        });
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        expect(c.pix.contato_whatsapp).toBe('+55 43 99999-8888');
        await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: vendedor.id } });
    });
});

describe('comprovante anexado à compra', () => {
    async function imagemDe(userId: string) {
        return prisma.imagem.create({
            data: { imagem_url: `/uploads/imagens/comprovante-${randomUUID()}.jpg`, uploaded_by: userId },
            select: { id: true, imagem_url: true },
        });
    }
    // Comprovantes são servidos por proxy autenticado (não pela URL crua do storage).
    const proxyUrl = (compraId: string, imagemId: string) =>
        `/auth/compras/${compraId}/comprovantes/${imagemId}/arquivo`;

    it('comprador anexa (e "troca") o comprovante — histórico append-only; os dois lados veem', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        const img1 = await imagemDe(comprador.id);
        const r1: any = await CompraService.anexarComprovante(c.id, comprador.id, img1.id);
        expect(r1.pix.comprovante?.imagem_url).toBe(proxyUrl(c.id, img1.id));
        expect(r1.pix.comprovantes).toHaveLength(1);

        // "Trocar" enquanto pending (foto ruim → manda outra) = APPEND: o
        // mais recente vira o vigente, mas o anterior fica no histórico.
        const img2 = await imagemDe(comprador.id);
        const r2: any = await CompraService.anexarComprovante(c.id, comprador.id, img2.id);
        expect(r2.pix.comprovante?.imagem_url).toBe(proxyUrl(c.id, img2.id));
        expect(r2.pix.comprovantes).toHaveLength(2);
        expect(r2.pix.comprovantes.map((x: any) => x.imagem_url)).toEqual([proxyUrl(c.id, img2.id), proxyUrl(c.id, img1.id)]);
        // Pendente: nada foi conferido ainda.
        expect(r2.pix.comprovantes.every((x: any) => x.conferido === false)).toBe(true);

        // O vendedor vê o comprovante (e o histórico) no payload da venda.
        const doVendedor: any = await CompraService.getById(c.id, vendedor.id);
        expect(doVendedor.pix.comprovante?.imagem_url).toBe(proxyUrl(c.id, img2.id));
        expect(doVendedor.pix.comprovantes).toHaveLength(2);
    });

    it('comprovante em PDF sai com is_pdf=true (o front troca <img> por download)', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        const pdf = await prisma.imagem.create({
            data: {
                imagem_url: `/uploads/comprovantes/comp-${randomUUID()}.pdf`,
                mime_type: 'application/pdf',
                uploaded_by: comprador.id,
            },
            select: { id: true },
        });
        const r: any = await CompraService.anexarComprovante(c.id, comprador.id, pdf.id);
        expect(r.pix.comprovante?.is_pdf).toBe(true);

        // Imagem comum continua is_pdf=false.
        const img = await imagemDe(comprador.id);
        const r2: any = await CompraService.anexarComprovante(c.id, comprador.id, img.id);
        expect(r2.pix.comprovante?.is_pdf).toBe(false);
    });

    it('só o comprador anexa, só upload próprio', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        // Vendedor não anexa no lugar do comprador.
        const imgV = await imagemDe(vendedor.id);
        await expect(CompraService.anexarComprovante(c.id, vendedor.id, imgV.id)).rejects.toThrow(/comprador/i);
        // Imagem de outra pessoa não vira comprovante.
        await expect(CompraService.anexarComprovante(c.id, comprador.id, imgV.id)).rejects.toThrow(/upload seu/i);
    });

    it('a baixa sela o histórico: nada entra depois, e o conferido fica marcado', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        const antes = await imagemDe(comprador.id);
        await CompraService.anexarComprovante(c.id, comprador.id, antes.id);
        await CompraService.confirmarPagamento(c.id, vendedor.id);

        // Pedido confirmado não recebe mais comprovante — o histórico é
        // exatamente o material que respaldou a baixa.
        const depois = await imagemDe(comprador.id);
        await expect(CompraService.anexarComprovante(c.id, comprador.id, depois.id)).rejects.toThrow(/aguarda pagamento/i);

        const r: any = await CompraService.getById(c.id, comprador.id);
        expect(r.pix.comprovantes).toHaveLength(1);
        expect(r.pix.comprovantes[0].imagem_url).toBe(proxyUrl(c.id, antes.id));
        expect(r.pix.comprovantes[0].conferido).toBe(true);
    });

    it('pedido cancelado não recebe comprovante', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        await CompraService.cancelar(c.id, comprador.id);
        const img = await imagemDe(comprador.id);
        await expect(CompraService.anexarComprovante(c.id, comprador.id, img.id)).rejects.toThrow(/aguarda pagamento/i);
    });
});

describe('baixa manual', () => {
    it('vendedor confirma: pedido pago, unidades vendidas, ator na auditoria', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 2,
            endereco_id: endereco.id,
        });
        const pago: any = await CompraService.confirmarPagamento(c.id, vendedor.id);
        expect(pago.status).toBe('pago');
        expect(pago.pix.status).toBe('paid');
        const evPagar = pago.eventos.find((e: any) => e.acao === 'pagar');
        expect(evPagar?.por?.id).toBe(vendedor.id);

        const vendidas = await prisma.produtoUnidade.count({
            where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'vendido' },
        });
        expect(vendidas).toBe(2);
    });

    it('comprador (ou terceiro) não confirma o próprio pagamento', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        await expect(CompraService.confirmarPagamento(c.id, comprador.id)).rejects.toThrow(/vendedor/i);
        const outro = await createUserWithPassword({ email: `x-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(CompraService.confirmarPagamento(c.id, outro.id)).rejects.toThrow(/vendedor/i);
        } finally {
            await prisma.usuario.delete({ where: { id: outro.id } });
        }
    });

    it('confirmar duas vezes falha na segunda', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        await expect(CompraService.confirmarPagamento(c.id, vendedor.id)).rejects.toThrow(/já foi confirmado/i);
    });

    it('reembolso de pedido manual fecha sem chamar a Efí (transferência por fora)', async () => {
        jest.spyOn(EfiPixService, 'refund').mockImplementation(() => {
            throw new Error('reembolso manual não deveria chamar a Efí');
        });
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        const r: any = await CompraService.refund(c.id, vendedor.id);
        expect(r.status).toBe('reembolsado');
        expect(EfiPixService.refund).not.toHaveBeenCalled();
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id }, select: { pix_status: true, splits: true } });
        expect(pag?.pix_status).toBe('refunded');
        expect((pag?.splits as any)?.refund?.status).toBe('MANUAL');
    });

    it('fora do modo manual a baixa não existe (403)', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        delete process.env.PAGAMENTO_MANUAL;
        await expect(CompraService.confirmarPagamento(c.id, vendedor.id)).rejects.toThrow(/PAGAMENTO_MANUAL/);
    });
});
