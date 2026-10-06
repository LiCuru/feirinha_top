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
            data: { imagem_url: `comprovantes/comprovante-${randomUUID()}.jpg`, uploaded_by: userId },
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
                imagem_url: `comprovantes/comp-${randomUUID()}.pdf`,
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

    it('avisos da baixa manual: comprovante chega como "Comprovante enviado"; quem confirma não recebe "Pagamento recebido" do próprio toque', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id,
            quantidade: 1,
            endereco_id: endereco.id,
        });
        const img = await imagemDe(comprador.id);
        await CompraService.anexarComprovante(c.id, comprador.id, img.id);
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: vendedor.id, tipo: 'comprovante_recebido', ref_id: c.id } });
        // Mesmo rótulo do chip de Vendas feitas; nunca cobra nota fiscal.
        expect(aviso?.titulo).toBe('Comprovante enviado');
        expect(aviso?.titulo).not.toMatch(/nota/i);

        await CompraService.confirmarPagamento(c.id, vendedor.id);
        // O vendedor acabou de conferir o comprovante — avisá-lo de que
        // "recebeu um pagamento" é redundante. O comprador continua avisado.
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'pagamento_recebido', ref_id: c.id } })).toBe(0);
        expect(await prisma.notificacao.count({ where: { usuario_id: comprador.id, tipo: 'pedido_pago', ref_id: c.id } })).toBe(1);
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

describe('comprovante recusado pelo vendedor ("não confere", D37)', () => {
    async function imagemDe(userId: string) {
        return prisma.imagem.create({
            data: { imagem_url: `comprovantes/comprovante-${randomUUID()}.jpg`, uploaded_by: userId },
            select: { id: true },
        });
    }
    async function pedidoComComprovante(e2e: string | null = null) {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id,
        });
        const img = await imagemDe(comprador.id);
        const r: any = await CompraService.anexarComprovante(c.id, comprador.id, img.id, e2e);
        return { p, c, comprovanteId: r.pix.comprovante.id as string };
    }
    const E2E_OK = 'E12345678202608211200ABCDEFGHIJK';

    it('vendedor recusa com motivo: pedido segue pending, comprovante marcado, comprador avisado', async () => {
        const { c, comprovanteId } = await pedidoComComprovante();
        const r: any = await CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'valor_diferente', 'Caiu R$ 10, não R$ 15');
        expect(r.status).toBe('pending');
        expect(r.pix.status).toBe('pending');
        expect(r.pix.comprovante.rejeitado_em).toBeTruthy();
        expect(r.pix.comprovante.motivo).toBe('valor_diferente');
        expect(r.pix.comprovante.nota).toBe('Caiu R$ 10, não R$ 15');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c.id, acao: 'recusar_comprovante' } });
        expect(ev?.de_status).toBe('pending');
        expect(ev?.para_status).toBe('pending');
        expect(ev?.nota).toMatch(/Valor diferente/);
        const avisos = await prisma.notificacao.findMany({ where: { usuario_id: comprador.id, tipo: 'comprovante_recusado', ref_id: c.id } });
        expect(avisos).toHaveLength(1);
        expect(avisos[0].corpo).not.toMatch(/fals/i);
        // Recusar duas vezes o mesmo falha.
        await expect(CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'ilegivel')).rejects.toThrow(/já foi recusado/);
    });

    it('só seller party recusa; após a baixa não dá; "outro" exige nota', async () => {
        const { c, comprovanteId } = await pedidoComComprovante();
        await expect(CompraService.recusarComprovantePix(c.id, comprovanteId, comprador.id, 'ilegivel')).rejects.toThrow(/quem vende/);
        await expect(CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'outro')).rejects.toThrow(/Explique/);
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        await expect(CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'ilegivel')).rejects.toThrow(/baixa/);
    });

    it('reenvio depois da recusa: linha nova em avaliação, a recusada fica no histórico', async () => {
        const { c, comprovanteId } = await pedidoComComprovante();
        await CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'nao_esta_no_extrato');
        const img2 = await imagemDe(comprador.id);
        const r: any = await CompraService.anexarComprovante(c.id, comprador.id, img2.id);
        expect(r.pix.comprovantes).toHaveLength(2);
        expect(r.pix.comprovante.rejeitado_em).toBeNull();
        expect(r.pix.comprovantes[1].rejeitado_em).toBeTruthy();
    });

    it('lembrete de baixa se cala com o último comprovante recusado e volta com reenvio', async () => {
        const { c, comprovanteId } = await pedidoComComprovante();
        // Envelhece o envio para cair na janela do lembrete (2h+).
        const velho = new Date(Date.now() - 3 * 3600_000);
        await prisma.pagamentoPix.update({ where: { compra_id: c.id }, data: { comprovante_enviado_em: velho } });
        await prisma.pagamentoPixComprovante.update({ where: { id: comprovanteId }, data: { enviado_em: velho } });
        await CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'ilegivel');
        await prisma.notificacao.deleteMany({ where: { ref_id: c.id, tipo: 'baixa_lembrete' } });
        await CompraService.lembrarBaixasPendentes();
        expect(await prisma.notificacao.count({ where: { ref_id: c.id, tipo: 'baixa_lembrete' } })).toBe(0);
        // Reenvio (também envelhecido) reativa o lembrete.
        const img2 = await imagemDe(comprador.id);
        const r: any = await CompraService.anexarComprovante(c.id, comprador.id, img2.id);
        await prisma.pagamentoPix.update({ where: { compra_id: c.id }, data: { comprovante_enviado_em: velho } });
        await prisma.pagamentoPixComprovante.update({ where: { id: r.pix.comprovante.id }, data: { enviado_em: new Date(velho.getTime() + 1000) } });
        await CompraService.lembrarBaixasPendentes();
        expect(await prisma.notificacao.count({ where: { ref_id: c.id, tipo: 'baixa_lembrete' } })).toBe(1);
    });

    it('varredura cancela pedido com recusa antiga sem reenvio e libera o estoque; com reenvio, não', async () => {
        const { p, c, comprovanteId } = await pedidoComComprovante();
        await CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'nao_esta_no_extrato');
        process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS = '48';
        // Recente: não cancela.
        expect((await CompraService.encerrarPedidosComComprovanteRecusado()).encerrados).toBe(0);
        // Envelhece a recusa além do prazo.
        await prisma.pagamentoPixComprovante.update({ where: { id: comprovanteId }, data: { rejeitado_em: new Date(Date.now() - 49 * 3600_000) } });
        // Um pedido irmão que REENVIOU depois da recusa deve sobreviver.
        const outro = await pedidoComComprovante();
        await CompraService.recusarComprovantePix(outro.c.id, outro.comprovanteId, vendedor.id, 'ilegivel');
        await prisma.pagamentoPixComprovante.update({ where: { id: outro.comprovanteId }, data: { rejeitado_em: new Date(Date.now() - 49 * 3600_000) } });
        await CompraService.anexarComprovante(outro.c.id, comprador.id, (await imagemDe(comprador.id)).id);

        expect((await CompraService.encerrarPedidosComComprovanteRecusado()).encerrados).toBe(1);
        const cancelado = await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } });
        expect(cancelado?.status).toBe('cancelado');
        expect((await prisma.compra.findUnique({ where: { id: outro.c.id }, select: { status: true } }))?.status).toBe('pending');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c.id, acao: 'cancelar' } });
        expect(ev?.ator_id).toBeNull();
        expect(ev?.nota).toMatch(/Comprovante não conferido/);
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel_total).toBe(3);
        // Os dois lados recebem o motivo.
        const doComprador = await prisma.notificacao.findFirst({ where: { usuario_id: comprador.id, tipo: 'pedido_cancelado', ref_id: c.id } });
        expect(doComprador?.corpo).toMatch(/não conferido/);
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'pedido_cancelado', ref_id: c.id } })).toBe(1);
        // Desligado (0) não faz nada.
        process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS = '0';
        expect((await CompraService.encerrarPedidosComComprovanteRecusado()).encerrados).toBe(0);
        delete process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS;
    });

    it('E2E do comprador: formato, ineditismo entre comprovantes e reembolsos', async () => {
        const { c } = await pedidoComComprovante(E2E_OK);
        const lido: any = await CompraService.getById(c.id, vendedor.id);
        expect(lido.pix.comprovante.e2e_id).toBe(E2E_OK);
        // Reaproveitar em outro pedido é recusado na hora.
        await expect(pedidoComComprovante(E2E_OK)).rejects.toThrow(/já foi usado/);
        // Formato errado.
        await expect(pedidoComComprovante('E123')).rejects.toThrow(/inválido/);
    });

    it('cancelar com motivo: o vendedor recebe o porquê; "outro" exige nota', async () => {
        const { c } = await pedidoComComprovante();
        await expect(CompraService.cancelar(c.id, comprador.id, 'outro')).rejects.toThrow(/Explique/);
        await CompraService.cancelar(c.id, comprador.id, 'desistencia');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c.id, acao: 'cancelar' } });
        expect(ev?.nota).toBe('Desistência');
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: vendedor.id, tipo: 'pedido_cancelado', ref_id: c.id } });
        expect(aviso?.corpo).toMatch(/desistência/);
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
        // Sem PSP o comprovante da transferência é obrigatório (D36).
        const prova = await prisma.imagem.create({ data: { imagem_url: `/uploads/imagens/reembolso-${randomUUID()}.jpg`, uploaded_by: vendedor.id }, select: { id: true } });
        const r: any = await CompraService.refund(c.id, vendedor.id, prova.id);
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

// ── Revisão de segurança 2026-10-06 — ALT-4, ALT-5, MED-16 ───────────────────
// Cada teste é o abuso descrito no achado: passa quando o abuso deixa de
// funcionar. Ver docs/CORRECOES_SEGURANCA_2026-10-06.md.
describe('estados do pedido não pulam nem voltam (ALT-4)', () => {
    async function pedido(qtd = 1) {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: qtd, endereco_id: endereco.id });
        return { p, c };
    }
    const statusDe = async (id: string) => (await prisma.compra.findUnique({ where: { id }, select: { status: true } }))!.status;

    it('pedido pago não é cancelado — nem depois de "separar"', async () => {
        const { c } = await pedido();
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        await expect(CompraService.cancelar(c.id, vendedor.id, 'sem_estoque')).rejects.toThrow(/não pode mais ser cancelado/i);
        await CompraService.marcarSeparado(c.id, vendedor.id);
        // Era aqui: 'separado' não estava na lista de bloqueio do cancelamento.
        await expect(CompraService.cancelar(c.id, vendedor.id, 'sem_estoque')).rejects.toThrow(/pagamento confirmado/i);
        await expect(CompraService.cancelar(c.id, comprador.id, 'desistencia')).rejects.toThrow(/pagamento confirmado/i);
        expect(await statusDe(c.id)).toBe('separado');
    });

    it('pedido não pago não anda no workflow do vendedor', async () => {
        const { c } = await pedido();
        await expect(CompraService.marcarSeparado(c.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        await expect(CompraService.marcarConferido(c.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        await expect(CompraService.marcarEntregue(c.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        expect(await statusDe(c.id)).toBe('pending');
    });

    it('entregue é o fim da linha: não volta a "separado" nem é entregue de novo', async () => {
        const { c } = await pedido();
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        await CompraService.marcarEntregue(c.id, vendedor.id);
        const liberacao = (await prisma.compra.findUnique({ where: { id: c.id }, select: { liberacao_prevista: true } }))!.liberacao_prevista;
        await expect(CompraService.marcarSeparado(c.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        await expect(CompraService.marcarConferido(c.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        // Segunda "entrega": trocaria quem recebe o repasse do frete e o relógio da liberação.
        await expect(CompraService.marcarEntregue(c.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        expect(await statusDe(c.id)).toBe('entregue');
        const depois = (await prisma.compra.findUnique({ where: { id: c.id }, select: { liberacao_prevista: true } }))!.liberacao_prevista;
        expect(depois?.getTime()).toBe(liberacao?.getTime());
    });

    it('pedido reembolsado não volta a "pago" por uma segunda baixa', async () => {
        const { c } = await pedido();
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        const prova = await prisma.imagem.create({ data: { imagem_url: `comprovantes/reembolso-${randomUUID()}.jpg`, uploaded_by: vendedor.id }, select: { id: true } });
        await CompraService.refund(c.id, vendedor.id, prova.id);
        expect(await statusDe(c.id)).toBe('reembolsado');
        await expect(CompraService.confirmarPagamento(c.id, vendedor.id)).rejects.toThrow(/não está aguardando pagamento/i);
        expect(await statusDe(c.id)).toBe('reembolsado');
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id }, select: { pix_status: true } });
        expect(pag?.pix_status).toBe('refunded');
    });

    it('pedido cancelado não vira "pago" (baixa manual nem webhook repetido)', async () => {
        const { c } = await pedido();
        await CompraService.cancelar(c.id, comprador.id, 'desistencia');
        await expect(CompraService.confirmarPagamento(c.id, vendedor.id)).rejects.toThrow(/não está aguardando pagamento/i);
        // Mesmo caminho do webhook: a confirmação por txid é ignorada.
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id }, select: { txid: true } });
        const ok = await (CompraService as any).markPaidByTxid(pag!.txid, null, { replay: true });
        expect(ok).toBe(false);
        expect(await statusDe(c.id)).toBe('cancelado');
    });
});

describe('quem comprou não dá baixa no próprio pagamento, nem em venda de grupo (ALT-5)', () => {
    it('integrante com produtos/gerenciar compra do grupo: a baixa dele é recusada', async () => {
        const { GrupoService } = await import('../../src/services/grupo/grupoService');
        const { GrupoMemberService } = await import('../../src/services/grupo/grupoMemberService');
        const membro = await createUserWithPassword({ email: `membro-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
        const grupo = await GrupoService.create(vendedor.id, { nome: `Grupo Baixa ${randomUUID().slice(0, 6)}` });
        try {
            const [f, a] = await Promise.all([
                prisma.funcionalidade.findFirst({ where: { funcionalidade: 'produtos' }, select: { id: true } }),
                prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
            ]);
            const g = await GrupoMemberService.grantAccess({ granterId: vendedor.id, grupoId: grupo.id, targetUserId: membro.id, funcionalidadeId: f!.id, acessoId: a!.id });
            if (g.pending) await GrupoMemberService.acceptInvite(membro.id, grupo.id);

            // Pedido do integrante num anúncio do grupo, aguardando o Pix manual.
            const compra = await prisma.compra.create({
                data: { usuario_comprador_id: membro.id, grupo_vendedor_id: grupo.id, usuario_vendedor_id: vendedor.id, status: 'pending', total_amount: 10 },
                select: { id: true },
            });
            await prisma.pagamentoPix.create({
                data: { compra_id: compra.id, txid: randomUUID().replace(/-/g, ''), pix_amount: 10, pix_status: 'pending', split_mode: 'manual' },
            });

            // Ele É seller party (tem o grant) — e mesmo assim não confirma o que comprou.
            await expect(CompraService.confirmarPagamento(compra.id, membro.id)).rejects.toThrow(/próprio pagamento/i);
            const row = await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true } });
            expect(row?.status).toBe('pending');
        } finally {
            await prisma.compra.deleteMany({ where: { grupo_vendedor_id: grupo.id } });
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupo.id } });
            await prisma.notificacao.deleteMany({ where: { usuario_id: membro.id } });
            await prisma.grupo.deleteMany({ where: { id: grupo.id } });
            await prisma.usuario.deleteMany({ where: { id: membro.id } });
        }
    });
});

describe('comprovante é prova: privado e inapagável (MED-16)', () => {
    it('foto pública não serve de comprovante', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id });
        const publica = await prisma.imagem.create({ data: { imagem_url: `https://cdn.example/imagens/${randomUUID()}.jpg`, uploaded_by: comprador.id }, select: { id: true } });
        await expect(CompraService.anexarComprovante(c.id, comprador.id, publica.id)).rejects.toThrow(/anexar comprovante/i);
    });

    it('depois de anexado, quem enviou não apaga o comprovante', async () => {
        const { ImageService } = await import('../../src/services/content/imageService');
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id });
        const img = await prisma.imagem.create({ data: { imagem_url: `comprovantes/comprovante-${randomUUID()}.jpg`, uploaded_by: comprador.id }, select: { id: true } });
        await CompraService.anexarComprovante(c.id, comprador.id, img.id);
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        expect(await ImageService.emUsoComoProva(img.id)).toBe(true);
        await expect(ImageService.deleteImage(img.id, comprador.id)).rejects.toThrow(/comprovante/i);
        expect(await prisma.imagem.count({ where: { id: img.id } })).toBe(1);
    });
});
