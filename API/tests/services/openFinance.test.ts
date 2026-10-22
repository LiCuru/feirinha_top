import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import crypto from 'crypto';
import request from 'supertest';
import { app } from '../test-app';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { OpenFinanceService } from '../../src/services/marketplace/openFinanceService';
import { PixManualService } from '../../src/services/marketplace/pixManualService';

/**
 * Pix pelo Open Finance (2026-10-13): o banco de mentira autoriza, a compra é
 * paga pelo mesmo caminho da baixa manual; recusa deixa o pedido pendente;
 * webhook sem assinatura válida é recusado; a consulta é só de quem compra.
 */
describe('Pix pelo Open Finance', () => {
    let comprador: any; let vendedor: any; let outro: any;
    const compras: string[] = [];
    const envAntes = { ...process.env };

    async function compraPendente(valor = 42.5) {
        const c = await prisma.compra.create({
            data: { usuario_comprador_id: comprador.id, usuario_vendedor_id: vendedor.id, status: 'pending', total_amount: valor },
            select: { id: true },
        });
        const charge = PixManualService.criarCobranca({ valorCentavos: Math.round(valor * 100), chave: 'maria@pix', nome: 'Maria' });
        await prisma.pagamentoPix.create({
            data: { compra_id: c.id, pix_key: 'maria@pix', txid: charge.txid, qr_code_text: charge.pixCopiaCola, pix_amount: valor, pix_status: 'pending', split_mode: 'manual', expires_at: new Date(Date.now() + 3600_000) },
        });
        compras.push(c.id);
        return c.id;
    }

    beforeAll(async () => {
        process.env.PAGAMENTO_OPEN_FINANCE_ATIVO = 'true';
        process.env.OPEN_FINANCE_PROVEDOR = 'fake';
        process.env.OPEN_FINANCE_WEBHOOK_SEGREDO = 'segredo-de-teste-com-32-caracteres-ou-mais-0123';
        comprador = await createUserWithPassword({ email: `of.comprador.${Date.now()}@example.com`, senha: 'Senha123!' });
        vendedor = await createUserWithPassword({ email: `of.vendedor.${Date.now()}@example.com`, senha: 'Senha123!' });
        outro = await createUserWithPassword({ email: `of.outro.${Date.now()}@example.com`, senha: 'Senha123!' });
    });
    afterAll(async () => {
        await prisma.pagamentoIniciacao.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.compra.deleteMany({ where: { id: { in: compras } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [comprador.id, vendedor.id, outro.id] } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: [comprador.id, vendedor.id, outro.id] } } }).catch(() => {});
        process.env = envAntes;
    });

    it('autorizar no banco de mentira paga o pedido (mesma baixa da manual, ator sistema)', async () => {
        const compraId = await compraPendente();
        const ini = await OpenFinanceService.iniciar(compraId, comprador.id);
        expect(ini.status).toBe('criada');
        expect(ini.url_autorizacao).toContain(`/open-finance/simulador/${ini.id}`);
        // Pedir de novo reaproveita a iniciação aberta.
        expect((await OpenFinanceService.iniciar(compraId, comprador.id)).id).toBe(ini.id);

        const pagina = await request(app).get(`/open-finance/simulador/${ini.id}`).expect(200);
        expect(pagina.text).toContain('Banco de Mentira');
        const dec = await request(app).post(`/open-finance/simulador/${ini.id}/decidir`).send({ decisao: 'autorizar' }).expect(200);
        expect(dec.body.url_retorno).toContain(`compra=${compraId}`);

        const compra = await prisma.compra.findUniqueOrThrow({ where: { id: compraId }, select: { status: true, paid_at: true, pagamento: { select: { pix_status: true, end_to_end_id: true, last_webhook_type: true } } } });
        expect(compra.status).toBe('pago');
        expect(compra.paid_at).not.toBeNull();
        expect(compra.pagamento?.pix_status).toBe('paid');
        expect(compra.pagamento?.end_to_end_id).toMatch(/^E/);
        expect(compra.pagamento?.last_webhook_type).toBe('pix');
        const situacao = await OpenFinanceService.consultar(compraId, comprador.id);
        expect(situacao?.status).toBe('concluida');
        // Evento de auditoria "pagar" com ator sistema (null).
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: compraId, acao: 'pagar' } });
        expect(ev).not.toBeNull();
        expect(ev!.ator_id).toBeNull();
    });

    it('recusar no banco deixa o pedido pendente, e a chave Pix continua valendo', async () => {
        const compraId = await compraPendente(10);
        const ini = await OpenFinanceService.iniciar(compraId, comprador.id);
        await request(app).post(`/open-finance/simulador/${ini.id}/decidir`).send({ decisao: 'recusar' }).expect(200);
        const compra = await prisma.compra.findUniqueOrThrow({ where: { id: compraId }, select: { status: true, pagamento: { select: { pix_status: true, qr_code_text: true } } } });
        expect(compra.status).toBe('pending');
        expect(compra.pagamento?.pix_status).toBe('pending');
        expect(compra.pagamento?.qr_code_text).toBeTruthy();
        expect((await OpenFinanceService.consultar(compraId, comprador.id))?.status).toBe('rejeitada');
        // Uma nova tentativa abre outra iniciação.
        const de_novo = await OpenFinanceService.iniciar(compraId, comprador.id);
        expect(de_novo.id).not.toBe(ini.id);
    });

    it('só quem compra inicia ou consulta; pedido pago não inicia', async () => {
        const compraId = await compraPendente(5);
        await expect(OpenFinanceService.iniciar(compraId, outro.id)).rejects.toThrow();
        await expect(OpenFinanceService.consultar(compraId, outro.id)).rejects.toThrow();
        const ini = await OpenFinanceService.iniciar(compraId, comprador.id);
        await OpenFinanceService.simuladorDecidir(ini.id, 'autorizar');
        await expect(OpenFinanceService.iniciar(compraId, comprador.id)).rejects.toThrow(/não está aguardando/);
    });

    it('webhook: assinatura HMAC inválida é recusada; válida conclui e é idempotente', async () => {
        const compraId = await compraPendente(7);
        const ini = await OpenFinanceService.iniciar(compraId, comprador.id);
        const corpo = JSON.stringify({ referencia: ini.id, status: 'completed', end_to_end_id: 'E00000000202610131200ABCDEFGHIJK' });
        await request(app).post('/webhooks/open-finance').set('Content-Type', 'application/json').set('X-Assinatura', 'deadbeef').send(corpo).expect(401);
        const assinatura = crypto.createHmac('sha256', process.env.OPEN_FINANCE_WEBHOOK_SEGREDO!).update(corpo).digest('hex');
        await request(app).post('/webhooks/open-finance').set('Content-Type', 'application/json').set('X-Assinatura', assinatura).send(corpo).expect(200);
        await request(app).post('/webhooks/open-finance').set('Content-Type', 'application/json').set('X-Assinatura', assinatura).send(corpo).expect(200);
        const compra = await prisma.compra.findUniqueOrThrow({ where: { id: compraId }, select: { status: true, pagamento: { select: { end_to_end_id: true, webhook_count: true } } } });
        expect(compra.status).toBe('pago');
        expect(compra.pagamento?.end_to_end_id).toBe('E00000000202610131200ABCDEFGHIJK');
        expect(compra.pagamento?.webhook_count).toBe(1);
    });

    it('desligado, iniciar recusa; a configuração diz ao front qual é a opção padrão', async () => {
        process.env.PAGAMENTO_OPEN_FINANCE_ATIVO = 'false';
        const compraId = await compraPendente(3);
        await expect(OpenFinanceService.iniciar(compraId, comprador.id)).rejects.toThrow(/não está disponível/);
        expect(OpenFinanceService.ativo()).toBe(false);
        process.env.PAGAMENTO_OPEN_FINANCE_ATIVO = 'true';
        expect(OpenFinanceService.ativo()).toBe(true);
        expect(OpenFinanceService.simuladorDisponivel()).toBe(true);
    });
});
