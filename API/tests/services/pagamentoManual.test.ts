import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { CarrinhoService } from '../../src/services/marketplace/carrinhoService';
import { CompraBloqueioService } from '../../src/services/marketplace/compraBloqueioService';
import { CompraQuarentenaService } from '../../src/services/marketplace/compraQuarentenaService';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';
import { ProdutoVendaService as PVS } from '../../src/services/marketplace/produtoVendaService';

// ── About this suite ─────────────────────────────────────────────────────────
// Pix MANUAL (o único modo) — o marketplace sem PSP:
//   - checkout: cobrança é um BR Code estático para a CHAVE DO VENDEDOR
//     sem PSP nenhum;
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
    await limpar([vendedor.id, comprador.id]);
    await enderecoEm(vendedor.id, '01310-200');
    endereco = await enderecoEm(comprador.id, '01310-100');
    await prisma.usuario.update({
        where: { id: vendedor.id },
        data: { pix_key: PIX_VENDEDOR, pix_key_type: 'email', retirada_local: true },
    });
});

describe('checkout no modo manual', () => {
    it('gera BR Code estático para a chave do vendedor', async () => {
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
        // Sem pointer (bucket indisponível na criação) ⇒ o QR é regenerado do
        // copia-e-cola guardado: a auditoria sempre tem a imagem.
        await prisma.pagamentoPix.update({ where: { compra_id: c.id }, data: { qr_code_image_url: null } });
        const regenerado = await CompraService.getQrCodeArquivo(c.id, comprador.id);
        expect(regenerado.contentType).toBe('image/png');
        expect(regenerado.contentLength).toBeGreaterThan(100);
        // Sem pointer E sem código ⇒ 404, não 500.
        await prisma.pagamentoPix.update({ where: { compra_id: c.id }, data: { qr_code_text: null } });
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

    it('pedido cancelado depois do comprovante: vendedor anexa o comprovante do reembolso e o comprador confirma', async () => {
        const { c } = await pedidoComComprovante();
        const cancelado: any = await CompraService.cancelar(c.id, comprador.id, 'desistencia');
        expect(cancelado.status).toBe('cancelado');
        // Comprovante do comprador não recusado → o pedido pode dever dinheiro:
        // o bloco de reembolso já existe, ainda sem comprovante do vendedor.
        expect(cancelado.reembolso).not.toBeNull();
        expect(cancelado.reembolso.comprovante).toBeNull();

        const img = await imagemDe(vendedor.id);
        const r = await CompraService.anexarComprovanteReembolso(c.id, vendedor.id, img.id);
        expect(r.imagem_url).toContain(`/reembolso-comprovantes/${img.id}/arquivo`);
        const depois: any = await CompraService.getById(c.id, comprador.id);
        expect(depois.status).toBe('cancelado');
        expect(depois.reembolso.comprovante).not.toBeNull();
        expect(depois.reembolso.comprovantes).toHaveLength(1);

        // Errou o arquivo? Envia outro: o histórico cresce, o anterior fica
        // (os dois lados veem os dois), o vigente é o mais recente.
        const img2 = await imagemDe(vendedor.id);
        await CompraService.anexarComprovanteReembolso(c.id, vendedor.id, img2.id);
        const comDois: any = await CompraService.getById(c.id, vendedor.id);
        expect(comDois.reembolso.comprovantes).toHaveLength(2);
        expect(comDois.reembolso.comprovante.imagem_url).toContain(img2.id);
        expect(comDois.reembolso.comprovantes[1].imagem_url).toContain(img.id);
        // Só imagens do histórico DESTE pedido saem pelo proxy.
        await expect(CompraService.getComprovanteReembolsoArquivoPorImagem(c.id, randomUUID(), comprador.id)).rejects.toThrow(/Comprovante/);

        const conf: any = await CompraService.confirmarReembolsoRecebido(c.id, comprador.id);
        expect(conf.reembolso.confirmado_em).toBeTruthy();
    });

    it('pedido cancelado SEM comprovante do comprador não exibe bloco de reembolso', async () => {
        const p = await novoProdutoComum();
        const c: any = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id,
        });
        const cancelado: any = await CompraService.cancelar(c.id, comprador.id, 'desistencia');
        expect(cancelado.reembolso).toBeNull();
    });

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

    it('reembolso fecha como transferência por fora (comprovante obrigatório)', async () => {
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
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id }, select: { pix_status: true, splits: true } });
        expect(pag?.pix_status).toBe('refunded');
        expect((pag?.splits as any)?.refund?.status).toBe('MANUAL');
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

describe('ALT-5: a baixa do Pix de uma venda de grupo é de quem cuida do financeiro', () => {
    it('quem só cadastra produto não confirma, não recusa e não desfaz; quem tem financeiro/gerenciar faz os três', async () => {
        const { GrupoService } = await import('../../src/services/grupo/grupoService');
        const { GrupoMemberService } = await import('../../src/services/grupo/grupoMemberService');
        const novo = (l: string) => createUserWithPassword({ email: `${l}-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
        const [deProdutos, deFinanceiro, produtora] = await Promise.all([novo('produtos'), novo('financeiro'), novo('produtora')]);
        const grupo = await GrupoService.create(vendedor.id, { nome: `Grupo Caixa ${randomUUID().slice(0, 6)}` });
        const dar = async (alvo: string, funcionalidade: string, acesso: string) => {
            const [f, a] = await Promise.all([
                prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
                prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
            ]);
            const g = await GrupoMemberService.grantAccess({ granterId: vendedor.id, grupoId: grupo.id, targetUserId: alvo, funcionalidadeId: f!.id, acessoId: a!.id });
            if ((g as any).pending) await GrupoMemberService.acceptInvite(alvo, grupo.id);
        };
        try {
            await dar(deProdutos.id, 'produtos', 'gerenciar');
            await dar(deFinanceiro.id, 'financeiro', 'gerenciar');
            await dar(produtora.id, 'financeiro', 'visualizar');   // ver o caixa não é mexer nele
            // Venda do grupo, comprada por alguém de fora, aguardando o Pix manual.
            const compra = await prisma.compra.create({
                data: { usuario_comprador_id: comprador.id, grupo_vendedor_id: grupo.id, usuario_vendedor_id: produtora.id, status: 'pending', total_amount: 10 },
                select: { id: true },
            });
            const pag = await prisma.pagamentoPix.create({
                data: { compra_id: compra.id, txid: randomUUID().replace(/-/g, ''), pix_amount: 10, pix_status: 'pending', split_mode: 'manual' },
                select: { id: true },
            });
            const img = await prisma.imagem.create({ data: { imagem_url: `comprovantes/alt5-${randomUUID()}.jpg`, uploaded_by: comprador.id }, select: { id: true } });
            const comp = await prisma.pagamentoPixComprovante.create({ data: { pagamento_pix_id: pag.id, imagem_id: img.id }, select: { id: true } });
            const status = async () => (await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true } }))?.status;

            // Quem cadastra produto, quem só vê o caixa (e é a produtora do pedido), quem comprou e quem é de fora: todos recusados.
            for (const semCaixa of [deProdutos.id, produtora.id]) {
                await expect(CompraService.confirmarPagamento(compra.id, semCaixa)).rejects.toThrow(/financeiro/i);
                await expect(CompraService.recusarComprovantePix(compra.id, comp.id, semCaixa, 'ilegivel')).rejects.toThrow(/financeiro/i);
            }
            await expect(CompraService.confirmarPagamento(compra.id, comprador.id)).rejects.toThrow(/financeiro/i);
            expect(await status()).toBe('pending');

            // Quem cuida do financeiro confirma; quem só cadastra produto não desfaz; o financeiro desfaz.
            await CompraService.confirmarPagamento(compra.id, deFinanceiro.id);
            expect(await status()).toBe('pago');
            await expect(CompraService.reverterStatus(compra.id, deProdutos.id)).rejects.toThrow(/financeiro/i);
            expect(await status()).toBe('pago');
            await CompraService.reverterStatus(compra.id, deFinanceiro.id);
            expect(await status()).toBe('pending');
            // A criadora do grupo passa, como em todo grant.
            await CompraService.confirmarPagamento(compra.id, vendedor.id);
            expect(await status()).toBe('pago');
        } finally {
            await prisma.compra.deleteMany({ where: { grupo_vendedor_id: grupo.id } });
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupo.id } });
            const us = [deProdutos.id, deFinanceiro.id, produtora.id];
            await prisma.notificacao.deleteMany({ where: { usuario_id: { in: us } } });
            await prisma.grupo.deleteMany({ where: { id: grupo.id } });
            await prisma.usuario.deleteMany({ where: { id: { in: us } } });
        }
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

            // Desde 2026-12-12 (ALT-5 decidida) produtos/gerenciar nem chega
            // na baixa: ela é de quem cuida do financeiro do grupo.
            await expect(CompraService.confirmarPagamento(compra.id, membro.id)).rejects.toThrow(/financeiro/i);
            // Com o financeiro na mão, quem comprou continua sem confirmar o que comprou.
            const [ff, aa] = await Promise.all([
                prisma.funcionalidade.findFirst({ where: { funcionalidade: 'financeiro' }, select: { id: true } }),
                prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
            ]);
            const g2 = await GrupoMemberService.grantAccess({ granterId: vendedor.id, grupoId: grupo.id, targetUserId: membro.id, funcionalidadeId: ff!.id, acessoId: aa!.id });
            if ((g2 as any).pending) await GrupoMemberService.acceptInvite(membro.id, grupo.id);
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

describe('o carrinho segura o pedido até o comprovante (D55)', () => {
    async function imagemDe(userId: string) {
        return prisma.imagem.create({
            data: { imagem_url: `comprovantes/comprovante-${randomUUID()}.jpg`, uploaded_by: userId },
            select: { id: true },
        });
    }
    const linha = (tipoId: string, quantidade: number) => [{ produto_unidade_tipo_id: tipoId, quantidade }];
    const reservadasPara = (tipoId: string, userId: string) =>
        prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'reservado', reservado_por: userId } });
    const livres = (tipoId: string) =>
        prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'disponivel' } });

    it('gerar o Pix pelo carrinho não tira a linha; o estoque fica reservado e o comprador ainda o vê como seu', async () => {
        const p = await novoProdutoComum(); // 3 unidades
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        const compras: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 2), endereco.id);
        expect(compras).toHaveLength(1);
        expect(compras[0].status).toBe('pending');

        const cart = await CarrinhoService.get(comprador.id);
        expect(cart.map((i) => i.variante.id)).toEqual([p.default_tipo_id]);
        expect(cart[0].quantidade).toBe(2);
        // 1 livre + 2 reservadas para ele mesmo: o stepper não trava em 1.
        expect(cart[0].variante.disponivel).toBe(3);
        expect(await reservadasPara(p.default_tipo_id, comprador.id)).toBe(2);
        expect(await livres(p.default_tipo_id)).toBe(1);
        // E ele pode subir a linha para 3 (o clamp do setItem também enxerga a reserva dele).
        const subiu = await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 3);
        expect(subiu[0].quantidade).toBe(3);
    });

    it('"Finalizar com PIX" de novo com as mesmas linhas devolve a mesma reserva e o mesmo Pix', async () => {
        const p = await novoProdutoComum();
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        const [c1]: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 2), endereco.id);
        const [c2]: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 2), endereco.id);
        expect(c2.id).toBe(c1.id);
        expect(c2.pix.txid).toBe(c1.pix.txid);
        expect(await prisma.compra.count({ where: { usuario_comprador_id: comprador.id } })).toBe(1);
        expect(await reservadasPara(p.default_tipo_id, comprador.id)).toBe(2);
    });

    it('linhas mudaram: a reserva antiga é cancelada (unidades voltam), nasce um Pix novo e ninguém é avisado', async () => {
        const p = await novoProdutoComum();
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        const [c1]: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 2), endereco.id);
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 3);
        const [c2]: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 3), endereco.id);
        expect(c2.id).not.toBe(c1.id);
        expect(c2.itens[0].quantidade).toBe(3);

        const antiga = await prisma.compra.findUnique({ where: { id: c1.id }, select: { status: true } });
        expect(antiga?.status).toBe('cancelado');
        expect(await reservadasPara(p.default_tipo_id, comprador.id)).toBe(3);
        expect(await livres(p.default_tipo_id)).toBe(0);
        // Auditoria: cancelamento com ator = comprador e o porquê na nota.
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c1.id, acao: 'cancelar' } });
        expect(ev?.ator_id).toBe(comprador.id);
        expect(ev?.nota).toMatch(/carrinho/);
        // Sem aviso de "pedido cancelado" para ninguém — era só uma reserva sem comprovante.
        expect(await prisma.notificacao.count({ where: { tipo: 'pedido_cancelado', ref_id: c1.id } })).toBe(0);
        // A linha segue no carrinho (ainda sem comprovante).
        expect((await CarrinhoService.get(comprador.id)).map((i) => i.quantidade)).toEqual([3]);
    });

    it('comprovante anexado: a linha sai do carrinho', async () => {
        const p = await novoProdutoComum();
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 1);
        const [c]: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 1), endereco.id);
        const img = await imagemDe(comprador.id);
        await CompraService.anexarComprovante(c.id, comprador.id, img.id);
        expect(await CarrinhoService.get(comprador.id)).toEqual([]);
        // Com comprovante a reserva não é mais "aberta": finalizar de novo é um pedido NOVO.
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 1);
        const [outro]: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 1), endereco.id);
        expect(outro.id).not.toBe(c.id);
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('pending');
    });

    it('baixa do vendedor sem comprovante no app (veio pelo WhatsApp): a linha também sai do carrinho', async () => {
        const p = await novoProdutoComum();
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        const [c]: any[] = await CompraService.createFromCart(comprador.id, linha(p.default_tipo_id, 2), endereco.id);
        const pago: any = await CompraService.confirmarPagamento(c.id, vendedor.id);
        expect(pago.status).toBe('pago');
        expect(await CarrinhoService.get(comprador.id)).toEqual([]);
    });

    // Fora do modo manual (PSP) o checkout segue apagando as linhas na transação —
    // coberto em marketplaceService.test.ts ("checkout removes the purchased lines").
});

describe('freios contra comprovante falso que trava estoque (D56)', () => {
    async function imagemDe(userId: string) {
        return prisma.imagem.create({
            data: { imagem_url: `comprovantes/comprovante-${randomUUID()}.jpg`, uploaded_by: userId },
            select: { id: true },
        });
    }
    const linha = (tipoId: string, quantidade: number) => [{ produto_unidade_tipo_id: tipoId, quantidade }];
    const livres = (tipoId: string) => prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'disponivel' } });
    async function pedidoComComprovante(tipoId: string, quantidade = 1) {
        const [c]: any[] = await CompraService.createFromCart(comprador.id, linha(tipoId, quantidade), endereco.id);
        const img = await imagemDe(comprador.id);
        const r: any = await CompraService.anexarComprovante(c.id, comprador.id, img.id);
        return { c, comprovanteId: r.pix.comprovante.id as string };
    }
    /** Segundo vendedor, com chave Pix e retirada, para o teste da quarentena. */
    async function outroVendedor() {
        const v = await createUserWithPassword({ email: `vend2-${randomUUID()}@example.com`, senha: 'Senha123!' });
        await enderecoEm(v.id, '01310-300');
        await prisma.usuario.update({ where: { id: v.id }, data: { pix_key: 'outra@example.com', pix_key_type: 'email', retirada_local: true } });
        const p: any = await ProdutoVendaService.create(v.id, {
            titulo: 'Rúcula', descricao: 'Fresca',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 3 }],
            semente_crioula: false,
        } as any);
        return { v, tipoId: p.variantes[0].id as string };
    }
    async function limparExtra(ids: string[]) {
        await limpar(ids);
        await prisma.compraBloqueioComprador.deleteMany({ where: { OR: [{ comprador_id: { in: ids } }, { criado_por: { in: ids } }] } });
        await prisma.denuncia.deleteMany({ where: { OR: [{ denunciante_id: { in: ids } }, { usuario_id: { in: ids } }] } });
        await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: ids } } });
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
    }
    afterEach(async () => {
        await prisma.compraBloqueioComprador.deleteMany({ where: { OR: [{ comprador_id: comprador.id }, { criado_por: vendedor.id }] } });
        await prisma.denuncia.deleteMany({ where: { OR: [{ denunciante_id: vendedor.id }, { usuario_id: comprador.id }] } });
        await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [vendedor.id, comprador.id] } } });
        await prisma.usuario.update({
            where: { id: comprador.id },
            data: { banned: false, banned_by: null, banned_at: null, banned_motivo: null, compra_bloqueada_em: null, compra_bloqueada_por: null, compra_bloqueada_motivo: null },
        });
    });

    it('o teto de pedidos pendentes conta também os pedidos COM comprovante', async () => {
        process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES = '2';
        try {
            const p1 = await novoProdutoComum();
            const p2 = await novoProdutoComum();
            const p3 = await novoProdutoComum();
            await pedidoComComprovante(p1.default_tipo_id);
            await pedidoComComprovante(p2.default_tipo_id);
            // Antes, anexar qualquer imagem tirava o pedido da conta e o teto sumia.
            // Quem anexou pode ter pago: o aviso fala em confirmação pelo
            // vendedor, não em "aguardando pagamento".
            await expect(CompraService.createFromCart(comprador.id, linha(p3.default_tipo_id, 1), endereco.id))
                .rejects.toThrow(/2 pedidos com pagamento pendente de confirmação pelo vendedor/);
        } finally { delete process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES; }
    });

    it('o aviso do teto separa o que falta pagar do que falta o vendedor confirmar', async () => {
        process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES = '2';
        try {
            const p1 = await novoProdutoComum();
            const p2 = await novoProdutoComum();
            const p3 = await novoProdutoComum();
            await pedidoComComprovante(p1.default_tipo_id);
            await CompraService.createFromCart(comprador.id, linha(p2.default_tipo_id, 1), endereco.id);
            await expect(CompraService.createFromCart(comprador.id, linha(p3.default_tipo_id, 1), endereco.id))
                .rejects.toThrow(/2 pedidos em aberto: 1 aguardando pagamento e 1 com pagamento pendente de confirmação pelo vendedor/);
        } finally { delete process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES; }
    });

    it('A04-2: teto de UNIDADES em pedidos não pagos vale desde o primeiro pedido', async () => {
        process.env.MARKETPLACE_MAX_UNIDADES_EM_ABERTO = '3';
        try {
            const p1 = await novoProdutoComum();
            const p2 = await novoProdutoComum();
            // Antes, o primeiro carrinho passava inteiro (até 50 × 9.999 unidades).
            await expect(CompraService.createFromCart(comprador.id, linha(p1.default_tipo_id, 4), endereco.id))
                .rejects.toThrow(/limite de 3 unidades/);
            await CompraService.createFromCart(comprador.id, linha(p1.default_tipo_id, 2), endereco.id);
            await expect(CompraService.createFromCart(comprador.id, linha(p2.default_tipo_id, 2), endereco.id))
                .rejects.toThrow(/2 unidades reservadas/);
            // Refazer o mesmo carrinho não conta as próprias unidades duas vezes.
            await expect(CompraService.createFromCart(comprador.id, linha(p1.default_tipo_id, 2), endereco.id)).resolves.toBeTruthy();
        } finally { delete process.env.MARKETPLACE_MAX_UNIDADES_EM_ABERTO; }
    });

    it('terceira recusa cancela o pedido e devolve o estoque (o reenvio não zera mais o relógio)', async () => {
        const p = await novoProdutoComum(); // 3 unidades
        const { c, comprovanteId } = await pedidoComComprovante(p.default_tipo_id, 2);
        expect(await livres(p.default_tipo_id)).toBe(1);
        await CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'nao_esta_no_extrato');
        const img2 = await imagemDe(comprador.id);
        const r2: any = await CompraService.anexarComprovante(c.id, comprador.id, img2.id);
        await CompraService.recusarComprovantePix(c.id, r2.pix.comprovante.id, vendedor.id, 'ilegivel');
        const img3 = await imagemDe(comprador.id);
        const r3: any = await CompraService.anexarComprovante(c.id, comprador.id, img3.id);
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('pending');
        await CompraService.recusarComprovantePix(c.id, r3.pix.comprovante.id, vendedor.id, 'valor_diferente');
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('cancelado');
        expect(await livres(p.default_tipo_id)).toBe(3);
        // Um vendedor só não põe ninguém em quarentena.
        expect(await CompraQuarentenaService.estaEmQuarentena(comprador.id)).toBe(false);
        // Depois de cancelado, não entra mais comprovante.
        const img4 = await imagemDe(comprador.id);
        await expect(CompraService.anexarComprovante(c.id, comprador.id, img4.id)).rejects.toThrow(/aguarda pagamento/);
    });

    it('recusa por dois vendedores distintos põe o comprador em quarentena: pedidos presos cancelados, checkout barrado, reversível pela moderação', async () => {
        const { v: vendedor2, tipoId: tipo2 } = await outroVendedor();
        try {
            const p1 = await novoProdutoComum();
            const { c: c1, comprovanteId: cp1 } = await pedidoComComprovante(p1.default_tipo_id, 1);
            const { c: c2, comprovanteId: cp2 } = await pedidoComComprovante(tipo2, 1);
            await CompraService.recusarComprovantePix(c1.id, cp1, vendedor.id, 'nao_esta_no_extrato');
            expect(await CompraQuarentenaService.estaEmQuarentena(comprador.id)).toBe(false);
            await CompraService.recusarComprovantePix(c2.id, cp2, vendedor2.id, 'nao_esta_no_extrato');
            expect(await CompraQuarentenaService.estaEmQuarentena(comprador.id)).toBe(true);
            // Os dois pedidos presos (com recusa) foram cancelados e o estoque voltou.
            for (const id of [c1.id, c2.id]) {
                expect((await prisma.compra.findUnique({ where: { id }, select: { status: true } }))?.status).toBe('cancelado');
            }
            expect(await livres(p1.default_tipo_id)).toBe(3);
            // Aviso ao comprador, sem a palavra "golpe".
            const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: comprador.id, tipo: 'compra_quarentena' } });
            expect(aviso?.corpo).toMatch(/2 vendedores/);
            expect(aviso?.corpo).not.toMatch(/golpe/i);
            // Checkout e compra avulsa barrados; o carrinho (sem pedido) continua livre.
            const p3 = await novoProdutoComum();
            await expect(CompraService.createFromCart(comprador.id, linha(p3.default_tipo_id, 1), endereco.id)).rejects.toThrow(/suspensas temporariamente/);
            await expect(CompraService.create(comprador.id, { produto_unidade_tipo_id: p3.default_tipo_id, quantidade: 1, endereco_id: endereco.id })).rejects.toThrow(/suspensas temporariamente/);
            // A moderação libera, com motivo e rastro.
            await CompraQuarentenaService.liberar(comprador.id, vendedor2.id, 'Conferido: chave Pix digitada errada, boa fé.');
            expect(await CompraQuarentenaService.estaEmQuarentena(comprador.id)).toBe(false);
            const [c3]: any[] = await CompraService.createFromCart(comprador.id, linha(p3.default_tipo_id, 1), endereco.id);
            expect(c3.status).toBe('pending');
            expect(await prisma.adminActionLog.count({ where: { admin_id: vendedor2.id, action: 'liberar_quarentena_compra', target_id: comprador.id } })).toBe(1);
        } finally { await limparExtra([vendedor2.id]); }
    });

    it('vendedor bloqueia o comprador na recusa: pedidos pendentes do par cancelados, denúncia aberta com o pedido, vitrine/carrinho/checkout fechados, reversível', async () => {
        const pA = await novoProdutoComum();
        const pB = await novoProdutoComum();
        const { c: cA, comprovanteId } = await pedidoComComprovante(pA.default_tipo_id, 2);
        const [cB]: any[] = await CompraService.createFromCart(comprador.id, linha(pB.default_tipo_id, 1), endereco.id);
        expect(await livres(pA.default_tipo_id)).toBe(1);

        await CompraService.recusarComprovantePix(cA.id, comprovanteId, vendedor.id, 'nao_esta_no_extrato', null, { bloquear: true });

        // Os DOIS pedidos pendentes do par foram cancelados e o estoque voltou.
        for (const id of [cA.id, cB.id]) {
            expect((await prisma.compra.findUnique({ where: { id }, select: { status: true } }))?.status).toBe('cancelado');
        }
        expect(await livres(pA.default_tipo_id)).toBe(3);
        expect(await livres(pB.default_tipo_id)).toBe(3);
        // Bloqueio vigente + denúncia de golpe ligada ao pedido.
        expect(await CompraBloqueioService.estaBloqueado(comprador.id, { usuario_vendedor_id: vendedor.id, grupo_vendedor_id: null })).toBe(true);
        const den = await prisma.denuncia.findFirst({ where: { denunciante_id: vendedor.id, usuario_id: comprador.id } });
        expect(den?.motivo).toBe('golpe');
        expect(den?.compra_id).toBe(cA.id);
        // Vitrine: os anúncios deste vendedor somem para o comprador (e só para ele).
        const vitrineDele: any = await PVS.search({ forUserId: comprador.id, page: 1, pageSize: 50 });
        expect(vitrineDele.items.some((i: any) => i.id === pA.id)).toBe(false);
        const vitrineGeral: any = await PVS.search({ page: 1, pageSize: 50 });
        expect(vitrineGeral.items.some((i: any) => i.id === pA.id)).toBe(true);
        // Carrinho e checkout recusam.
        await expect(CarrinhoService.setItem(comprador.id, pA.default_tipo_id, 1)).rejects.toThrow(/não aceita mais pedidos/);
        await expect(CompraService.createFromCart(comprador.id, linha(pA.default_tipo_id, 1), endereco.id)).rejects.toThrow(/não aceita mais pedidos/);
        // Lista do vendedor e desbloqueio.
        const lista = await CompraBloqueioService.listar(vendedor.id);
        expect(lista).toHaveLength(1);
        expect(lista[0].comprador.id).toBe(comprador.id);
        await expect(CompraBloqueioService.desbloquear(lista[0].id, comprador.id)).rejects.toThrow(/não gerencia/);
        await CompraBloqueioService.desbloquear(lista[0].id, vendedor.id);
        expect(await CompraBloqueioService.estaBloqueado(comprador.id, { usuario_vendedor_id: vendedor.id, grupo_vendedor_id: null })).toBe(false);
        const [cC]: any[] = await CompraService.createFromCart(comprador.id, linha(pA.default_tipo_id, 1), endereco.id);
        expect(cC.status).toBe('pending');
    });

    it('bloqueio nunca alcança pedido pago; "denunciar" sem bloquear só abre a denúncia', async () => {
        const pA = await novoProdutoComum();
        const pB = await novoProdutoComum();
        const [pago]: any[] = await CompraService.createFromCart(comprador.id, linha(pA.default_tipo_id, 1), endereco.id);
        await CompraService.confirmarPagamento(pago.id, vendedor.id);
        const { c, comprovanteId } = await pedidoComComprovante(pB.default_tipo_id, 1);
        await CompraService.recusarComprovantePix(c.id, comprovanteId, vendedor.id, 'ilegivel', null, { denunciar: true });
        // Sem bloqueio: pedido segue pending, denúncia aberta, nada bloqueado.
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('pending');
        expect(await prisma.denuncia.count({ where: { denunciante_id: vendedor.id, usuario_id: comprador.id, compra_id: c.id } })).toBe(1);
        expect(await CompraBloqueioService.estaBloqueado(comprador.id, { usuario_vendedor_id: vendedor.id, grupo_vendedor_id: null })).toBe(false);
        // Agora bloqueia num reenvio: o pago fica pago; a segunda denúncia é silenciosa.
        const img2 = await imagemDe(comprador.id);
        const r2: any = await CompraService.anexarComprovante(c.id, comprador.id, img2.id);
        await CompraService.recusarComprovantePix(c.id, r2.pix.comprovante.id, vendedor.id, 'ilegivel', null, { bloquear: true });
        expect((await prisma.compra.findUnique({ where: { id: pago.id }, select: { status: true } }))?.status).toBe('pago');
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('cancelado');
        expect(await prisma.denuncia.count({ where: { denunciante_id: vendedor.id, usuario_id: comprador.id } })).toBe(1);
    });

    it('suspender a conta cancela os pedidos pendentes dela e devolve o estoque', async () => {
        const p = await novoProdutoComum();
        const { c } = await pedidoComComprovante(p.default_tipo_id, 3);
        expect(await livres(p.default_tipo_id)).toBe(0);
        await UsuarioSuspensaoService.suspender(comprador.id, vendedor.id, 'Comprovantes falsos em série.');
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('cancelado');
        expect(await livres(p.default_tipo_id)).toBe(3);
        await UsuarioSuspensaoService.reativar(comprador.id, vendedor.id, 'teste');
    });

    it('moderação abre o comprovante de um pedido alheio, com registro; terceiro comum não', async () => {
        const p = await novoProdutoComum();
        const { c, comprovanteId } = await pedidoComComprovante(p.default_tipo_id, 1);
        const cp = await prisma.pagamentoPixComprovante.findUnique({ where: { id: comprovanteId }, select: { imagem_id: true } });
        const imagemId = cp!.imagem_id!;
        const terceiro = await createUserWithPassword({ email: `ter-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(CompraService.getComprovanteArquivo(c.id, imagemId, terceiro.id)).rejects.toThrow(/não tem acesso/);
            // Vira moderação (grant moderacao/gerenciar) → passa, e o acesso fica no log.
            const [func, acesso] = await Promise.all([
                prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' } }),
                prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
            ]);
            await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: terceiro.id, funcionalidade_id: func!.id, acesso_id: acesso!.id, granted_by: terceiro.id } });
            // Basta passar da autorização: o que vier do storage mockado (ok ou erro) não é 403.
            let erro: any = null;
            try { await CompraService.getComprovanteArquivo(c.id, imagemId, terceiro.id); } catch (e) { erro = e; }
            expect(String(erro?.message ?? '')).not.toMatch(/não tem acesso/);
            expect(await prisma.adminActionLog.count({ where: { admin_id: terceiro.id, action: 'ver_comprovante_pix', target_id: c.id } })).toBeGreaterThanOrEqual(1);
        } finally {
            await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: terceiro.id } });
            await limparExtra([terceiro.id]);
        }
    });
});

describe('comprovante numa venda do grupo avisa quem gerencia as vendas dele (2026-10-26; produtos/gerenciar desde 2026-11-23)', () => {
    it('produtora de registro, quem criou o grupo, perfil/gerenciar e produtos/gerenciar recebem sino + push abrindo a venda na lente do grupo; produtos/visualizar não', async () => {
        const { GrupoService } = await import('../../src/services/grupo/grupoService');
        const { GrupoMemberService } = await import('../../src/services/grupo/grupoMemberService');
        const { PushService } = await import('../../src/services/infra/pushService');
        const gestora = await createUserWithPassword({ email: `gestora-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
        const total = await createUserWithPassword({ email: `total-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
        const soProdutos = await createUserWithPassword({ email: `prod-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
        const soVe = await createUserWithPassword({ email: `ve-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
        const banida = await createUserWithPassword({ email: `banida-${randomUUID()}@example.com`, senha: 'Senha123!', email_validado: true });
        const grupo = await GrupoService.create(gestora.id, { nome: `Grupo Aviso ${randomUUID().slice(0, 6)}` });
        const push = jest.spyOn(PushService, 'sendToUser').mockResolvedValue(undefined as any);
        try {
            const grant = async (alvo: string, funcionalidade: string, nivel = 'gerenciar') => {
                const [f, a] = await Promise.all([
                    prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
                    prisma.acesso.findFirst({ where: { acesso: nivel }, select: { id: true } }),
                ]);
                const g = await GrupoMemberService.grantAccess({ granterId: gestora.id, grupoId: grupo.id, targetUserId: alvo, funcionalidadeId: f!.id, acessoId: a!.id });
                if (g.pending) await GrupoMemberService.acceptInvite(alvo, grupo.id);
            };
            await grant(total.id, 'perfil');       // acesso total
            await grant(soProdutos.id, 'produtos'); // gerencia as vendas do grupo
            await grant(soVe.id, 'produtos', 'visualizar'); // só vê: não age no pedido
            await grant(banida.id, 'produtos');     // gerenciava, mas a conta foi banida
            await prisma.usuario.update({ where: { id: banida.id }, data: { banned: true } });

            const compra = await prisma.compra.create({
                data: { usuario_comprador_id: comprador.id, grupo_vendedor_id: grupo.id, usuario_vendedor_id: vendedor.id, status: 'pending', total_amount: 10 },
                select: { id: true },
            });
            await prisma.pagamentoPix.create({
                data: { compra_id: compra.id, txid: randomUUID().replace(/-/g, ''), pix_amount: 10, pix_status: 'pending', split_mode: 'manual' },
            });
            const img = await prisma.imagem.create({ data: { imagem_url: `comprovantes/comprovante-${randomUUID()}.jpg`, uploaded_by: comprador.id }, select: { id: true } });
            await CompraService.anexarComprovante(compra.id, comprador.id, img.id);

            const avisados = (await prisma.notificacao.findMany({ where: { tipo: 'comprovante_recebido', ref_id: compra.id }, select: { usuario_id: true } })).map((n) => n.usuario_id).sort();
            expect(avisados).toEqual([vendedor.id, gestora.id, total.id, soProdutos.id].sort());
            expect(avisados).not.toContain(soVe.id);
            expect(avisados).not.toContain(banida.id);
            for (const quem of [gestora.id, total.id, soProdutos.id]) {
                const chamada = push.mock.calls.find((c) => c[0] === quem && (c[1] as any).tipo === 'comprovante_recebido');
                expect((chamada?.[1] as any)?.url).toBe(`/mercado?venda=${compra.id}&lente=${grupo.id}`);
            }
        } finally {
            push.mockRestore();
            await prisma.compra.deleteMany({ where: { grupo_vendedor_id: grupo.id } });
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupo.id } });
            await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [gestora.id, total.id, soProdutos.id, soVe.id, banida.id] } } });
            await prisma.grupo.deleteMany({ where: { id: grupo.id } });
            await prisma.usuario.deleteMany({ where: { id: { in: [gestora.id, total.id, soProdutos.id, soVe.id, banida.id] } } });
        }
    });
});
