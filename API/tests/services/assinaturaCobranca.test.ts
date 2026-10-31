import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { app } from '../test-app';
import { TestSetup } from '../setup';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ContaBancariaApiService } from '../../src/services/marketplace/pixBanco/contaBancariaApiService';
import { registrarPerfilParaTestes } from '../../src/services/marketplace/pixBanco/perfisBanco';
import type { Transporte } from '../../src/services/marketplace/pixBanco/clienteApiPix';
import { AssinaturaService, PLANOS } from '../../src/services/marketplace/assinaturaService';
import { AssinaturaCobrancaService } from '../../src/services/marketplace/assinaturaCobrancaService';
import { GrupoService } from '../../src/services/grupo/grupoService';

/**
 * Cobrança Pix da MENSALIDADE pelo banco da plataforma (2026-10-22) — o mesmo
 * caminho do pagamento de um pedido, com a plataforma como favorecida.
 *
 * O que se prova aqui:
 *   - só quem tem o grant financeiro/gerenciar liga a conta da plataforma
 *     (a única conta com API desde D73);
 *   - sem conta da plataforma ativa, pedir a cobrança é 400 com o motivo, e
 *     a caixa da assinatura diz que o pagamento está indisponível;
 *   - a cob nasce no banco da plataforma com o nosso txid e o valor do plano
 *     × meses; pedir de novo os mesmos meses reaproveita a aberta; mudar de
 *     meses cancela a anterior no banco e cria outra;
 *   - o webhook é só gatilho: sem CONCLUIDA no banco nada acontece; com, a
 *     assinatura nasce (plano, meses, valor, E2E), a cobrança fica paga e
 *     repetir não duplica;
 *   - varredura e consulta sob demanda ("já caiu?") confirmam sem webhook;
 *   - grupo: só quem gerencia; a faixa é a dos membros de hoje;
 *   - cancelar remove a cob no banco.
 */

const SENHA = 'Senha123!';
const DEVICE_HEADER = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'x-device-info': DEVICE_HEADER });
const P12 = Buffer.from('0\x82\x03\x00certificado-de-mentira-p12', 'latin1');

// 2026-10-26: a Efí saiu do produto; o motor da API Pix do BC fica coberto por
// um "banco falso" registrado só em teste, com certificado e escopos como um
// banco de verdade.
registrarPerfilParaTestes({
    id: 'bancofalso' as any, rotulo: 'Banco Falso (API Pix do BC)', api: 'bacen', credenciais: 'client_id_secret',
    base: { producao: 'https://pix.banco.falso', homologacao: 'https://pix-h.banco.falso' },
    tokenPath: '/oauth/token', certificado: 'p12',
    escoposNecessarios: ['cob.write', 'cob.read', 'pix.read', 'webhook.write', 'webhook.read'],
    escoposProibidos: ['pix.send', 'pix.write'],
    cabecalhosWebhook: { 'x-skip-mtls-checking': 'true' }, sufixoWebhookPix: '/pix', exigeWebhookHttps: true, somenteForaDeProducao: false,
    guia: { urlPainel: null, passos: ['Banco falso dos testes.', 'Client ID começa com Client_Id_.', 'Certificado qualquer.', 'Chave plataforma@banco.teste.'] },
});

const CHAVE_PLATAFORMA = 'plataforma@banco.teste';

/** Banco falso: a API Pix do BC em memória (o mesmo de contaBancariaApi.test.ts). */
class BancoFalso {
    escopo = 'cob.write cob.read pix.read webhook.write webhook.read';
    fora = false;
    cobs = new Map<string, any>();
    webhooks = new Map<string, string>();

    pagar(txid: string, valor?: string) {
        const cob = this.cobs.get(txid);
        if (!cob) throw new Error(`cob ${txid} não existe no banco falso`);
        cob.status = 'CONCLUIDA';
        cob.pix = [{ endToEndId: `E18236120${Date.now()}${Math.floor(Math.random() * 1e6)}`.slice(0, 32).padEnd(32, '0'), txid, valor: valor ?? cob.valor.original, horario: new Date().toISOString() }];
    }

    transporte: Transporte = async ({ method, url, headers, body }) => {
        if (this.fora) throw new Error('ECONNREFUSED banco falso fora do ar');
        const p = new URL(url).pathname;
        if (method === 'POST' && p === '/oauth/token') {
            const basic = Buffer.from(String(headers.Authorization).replace(/^Basic /, ''), 'base64').toString();
            const [id] = basic.split(':');
            if (!id.startsWith('Client_Id_')) return { status: 401, data: { error: 'invalid_client' } };
            return { status: 200, data: { access_token: `tk-${id}`, token_type: 'Bearer', expires_in: 3600, scope: this.escopo } };
        }
        if (!/^Bearer tk-/.test(String(headers.Authorization))) return { status: 401, data: { nome: 'nao_autorizado' } };
        let m: RegExpMatchArray | null;
        if ((m = p.match(/^\/v2\/cob\/([^/]+)$/))) {
            const txid = decodeURIComponent(m[1]);
            if (method === 'PUT') {
                const b: any = body;
                if (this.cobs.has(txid)) return { status: 400, data: { nome: 'txid_duplicado' } };
                if (b.chave !== CHAVE_PLATAFORMA) return { status: 400, data: { nome: 'chave_invalida', mensagem: 'A chave informada não pertence a esta conta' } };
                const cob = { txid, status: 'ATIVA', calendario: b.calendario, valor: b.valor, chave: b.chave, solicitacaoPagador: b.solicitacaoPagador, loc: { id: this.cobs.size + 1 }, pixCopiaECola: `00020126BANCOFALSO${txid}5204000053039865802BR6304ABCD`, pix: [] };
                this.cobs.set(txid, cob);
                return { status: 201, data: cob };
            }
            if (method === 'GET') return this.cobs.has(txid) ? { status: 200, data: this.cobs.get(txid) } : { status: 404, data: { nome: 'cob_nao_encontrada' } };
            if (method === 'PATCH') {
                const cob = this.cobs.get(txid);
                if (!cob) return { status: 404, data: {} };
                cob.status = 'REMOVIDA_PELO_USUARIO_RECEBEDOR';
                return { status: 200, data: cob };
            }
        }
        if ((m = p.match(/^\/v2\/webhook\/([^/]+)$/))) {
            const chave = decodeURIComponent(m[1]);
            if (method === 'PUT') { this.webhooks.set(chave, (body as any).webhookUrl); return { status: 201, data: { webhookUrl: (body as any).webhookUrl } }; }
            if (method === 'GET') return this.webhooks.has(chave) ? { status: 200, data: { webhookUrl: this.webhooks.get(chave), chave } } : { status: 404, data: {} };
            if (method === 'DELETE') { this.webhooks.delete(chave); return { status: 204, data: null }; }
        }
        return { status: 404, data: { nome: 'rota_desconhecida', mensagem: p } };
    };
}

const banco = new BancoFalso();
let operadora: any; let vendedora: any; let outra: any;
let tokenOperadora = ''; let tokenVendedora = ''; let tokenOutra = '';
let grupoId = '';
const envAntes = { ...process.env };

async function grantGlobal(userId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirstOrThrow({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirstOrThrow({ where: { acesso }, select: { id: true } }),
    ]);
    await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: userId, funcionalidade_id: f.id, acesso_id: a.id, granted_by: userId } as any });
}
function formConta() {
    return { banco: 'bancofalso', ambiente: 'homologacao', chave_pix: CHAVE_PLATAFORMA, client_id: 'Client_Id_plataforma01', client_secret: 'Client_Secret_plataforma', senha: SENHA };
}
function salvarConta(token: string, base: string) {
    let r = request(app).put(base).set(auth(token));
    for (const [k, v] of Object.entries(formConta())) r = r.field(k, v);
    return r.attach('certificado', P12, 'producao.p12');
}
async function ligarContaDaPlataforma() {
    await salvarConta(tokenOperadora, '/auth/financeiro/conta-bancaria').expect(200);
    const r = await request(app).post('/auth/financeiro/conta-bancaria/ativar').set(auth(tokenOperadora)).send({ senha: SENHA }).expect(200);
    expect(r.body.ok).toBe(true);
    return prisma.contaBancariaApi.findFirstOrThrow({ where: { plataforma: true } });
}
function webhookCorpo(txid: string) {
    return { pix: [{ endToEndId: 'E00000000202610221200ABCDEFGHIJK', txid, chave: CHAVE_PLATAFORMA, valor: '75.00', horario: new Date().toISOString() }] };
}

beforeAll(async () => {
    process.env.PIX_BANCO_ATIVO = 'true';
    process.env.COFRE_CHAVE = Buffer.alloc(32, 9).toString('base64');
    process.env.API_BASE_URL = 'https://api.feirinha.teste';
    ContaBancariaApiService.transporteParaTestes = banco.transporte;
    operadora = await createUserWithPassword({ email: `ac-op-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    vendedora = await createUserWithPassword({ email: `ac-vend-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    outra = await createUserWithPassword({ email: `ac-outra-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    tokenOperadora = await TestSetup.createTestSession(operadora.id);
    tokenVendedora = await TestSetup.createTestSession(vendedora.id);
    tokenOutra = await TestSetup.createTestSession(outra.id);
    await grantGlobal(operadora.id, 'financeiro', 'gerenciar');
    const g = await GrupoService.create(vendedora.id, { nome: 'Grupo Mensalidade', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
});
afterAll(async () => {
    ContaBancariaApiService.transporteParaTestes = null;
    await prisma.contaBancariaApi.deleteMany({ where: { plataforma: true } });
    await prisma.assinaturaCobranca.deleteMany({ where: { OR: [{ usuario_id: { in: [vendedora.id, outra.id] } }, { grupo_id: grupoId }] } });
    await prisma.assinatura.deleteMany({ where: { OR: [{ usuario_id: { in: [vendedora.id, outra.id] } }, { grupo_id: grupoId }] } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await TestSetup.clearDatabase();
    process.env = envAntes;
});
beforeEach(() => { banco.fora = false; });

describe('Conta da plataforma', () => {
    it('sem conta da plataforma: a caixa diz indisponível e pedir cobrança é 400 com o motivo', async () => {
        const minha = await request(app).get('/auth/assinatura/minha').set(auth(tokenVendedora)).expect(200);
        expect(minha.body.pessoa.pagamento.disponivel).toBe(false);
        expect(minha.body.pessoa.pagamento.motivo).toMatch(/ainda não ligou a conta/);
        expect(minha.body.pessoa.pix).toBeUndefined();
        const r = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenVendedora)).send({ meses: 1 }).expect(400);
        expect(r.body.error).toMatch(/ainda não ligou a conta/);
    });

    it('só o grant financeiro/gerenciar liga a conta da plataforma (desde D73 não existe conta de vendedora)', async () => {
        await salvarConta(tokenVendedora, '/auth/financeiro/conta-bancaria').expect(403);
        await request(app).get('/auth/financeiro/conta-bancaria').set(auth(tokenVendedora)).expect(403);
        expect(await ContaBancariaApiService.contaDaPlataforma()).toBeNull();

        const linha = await ligarContaDaPlataforma();
        expect(linha.plataforma).toBe(true);
        const sit = await request(app).get('/auth/financeiro/conta-bancaria').set(auth(tokenOperadora)).expect(200);
        expect(sit.body.conta.plataforma).toBe(true);
        expect(sit.body.conta.status).toBe('ativa');
        expect(JSON.stringify(sit.body)).not.toContain('Client_Secret_');
        expect(banco.webhooks.get(CHAVE_PLATAFORMA)).toBe(`https://api.feirinha.teste/webhooks/pix/${linha.webhook_token}`);
        // Só pode existir UMA: a constraint do banco segura.
        await expect(prisma.contaBancariaApi.create({ data: { plataforma: true, banco: 'bancofalso', chave_pix: 'x', client_id_cifrado: 'a', client_secret_cifrado: 'b', certificado_cifrado: 'c', webhook_token: 'f'.repeat(64), criado_por: operadora.id } })).rejects.toThrow();
    });
});

describe('Cobrança da mensalidade', () => {
    it('a cob nasce no banco da plataforma com o nosso txid e o valor do plano × meses; a caixa mostra o QR', async () => {
        const r = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenVendedora)).send({ meses: 2 }).expect(201);
        expect(r.body.status).toBe('pendente');
        expect(r.body.plano).toBe('individual');
        expect(r.body.valor_centavos).toBe(PLANOS.individual.valor_centavos * 2);
        expect(r.body.copia_cola).toContain('BANCOFALSO');
        expect(r.body.qr_code_base64).toMatch(/^data:image\/png;base64,/);
        const cob = banco.cobs.get(r.body.txid);
        expect(cob).toBeTruthy();
        expect(cob.valor.original).toBe((PLANOS.individual.valor_centavos * 2 / 100).toFixed(2));
        expect(cob.chave).toBe(CHAVE_PLATAFORMA);
        expect(cob.solicitacaoPagador).toMatch(/mensalidade/);
        const linha = await prisma.assinaturaCobranca.findUniqueOrThrow({ where: { txid: r.body.txid } });
        expect(linha.conta_bancaria_api_id).toBe((await ContaBancariaApiService.contaDaPlataforma())!.id);

        // Pedir de novo os mesmos meses reaproveita; mudar de meses cancela a anterior no banco.
        const r2 = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenVendedora)).send({ meses: 2 }).expect(201);
        expect(r2.body.id).toBe(r.body.id);
        const r3 = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenVendedora)).send({ meses: 1 }).expect(201);
        expect(r3.body.id).not.toBe(r.body.id);
        expect(banco.cobs.get(r.body.txid).status).toBe('REMOVIDA_PELO_USUARIO_RECEBEDOR');
        expect((await prisma.assinaturaCobranca.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe('cancelada');

        const lista = await request(app).get('/auth/assinatura/cobrancas').set(auth(tokenVendedora)).expect(200);
        expect(lista.body[0].id).toBe(r3.body.id);
        expect(lista.body.find((c: any) => c.id === r.body.id).status).toBe('cancelada');
        expect(lista.body.find((c: any) => c.id === r.body.id).copia_cola).toBeNull();
        // Outra pessoa não vê nem cancela a minha.
        await request(app).get(`/auth/assinatura/cobrancas/${r3.body.id}/situacao`).set(auth(tokenOutra)).expect(403);
        await request(app).post(`/auth/assinatura/cobrancas/${r3.body.id}/cancelar`).set(auth(tokenOutra)).expect(403);
    });

    it('webhook: o corpo é só gatilho; CONCLUIDA no banco registra a assinatura com o E2E, e repetir não duplica', async () => {
        const conta = await ContaBancariaApiService.contaDaPlataforma();
        const aberta = await prisma.assinaturaCobranca.findFirstOrThrow({ where: { usuario_id: vendedora.id, status: 'pendente' } });
        expect((await AssinaturaService.statusDe({ usuarioId: vendedora.id })).situacao).toBe('nenhuma');

        await request(app).post(`/webhooks/pix/${'0'.repeat(64)}/pix`).send(webhookCorpo(aberta.txid)).expect(404);
        const r1 = await request(app).post(`/webhooks/pix/${conta!.webhook_token}/pix`).send(webhookCorpo(aberta.txid)).expect(200);
        expect(r1.body).toMatchObject({ ok: true, conferidos: 1, confirmados: 0 });
        expect((await prisma.assinaturaCobranca.findUniqueOrThrow({ where: { id: aberta.id } })).status).toBe('pendente');

        banco.pagar(aberta.txid);
        const r2 = await request(app).post(`/webhooks/pix/${conta!.webhook_token}`).send(webhookCorpo(aberta.txid)).expect(200);
        expect(r2.body.confirmados).toBe(1);
        const paga = await prisma.assinaturaCobranca.findUniqueOrThrow({ where: { id: aberta.id } });
        expect(paga.status).toBe('paga');
        expect(paga.pix_e2e).toBe(banco.cobs.get(aberta.txid).pix[0].endToEndId);
        expect(paga.assinatura_id).toBeTruthy();
        expect((paga.ultimo_payload as any).origem).toBe('banco_webhook');
        const ass = await prisma.assinatura.findUniqueOrThrow({ where: { id: paga.assinatura_id! } });
        expect(ass).toMatchObject({ usuario_id: vendedora.id, plano: 'individual', tipo: 'paga', valor_centavos: PLANOS.individual.valor_centavos, pix_e2e: paga.pix_e2e, marcado_por: vendedora.id });
        const st = await AssinaturaService.statusDe({ usuarioId: vendedora.id });
        expect(st.situacao).toBe('ativa');
        expect(st.dias_restantes).toBeGreaterThan(27);
        // A pessoa foi avisada.
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedora.id, tipo: 'assinatura_registrada' } })).toBe(1);

        // Repetir o aviso não duplica nada.
        await request(app).post(`/webhooks/pix/${conta!.webhook_token}/pix`).send(webhookCorpo(aberta.txid)).expect(200);
        expect(await prisma.assinatura.count({ where: { usuario_id: vendedora.id } })).toBe(1);
    });

    it('varredura e "já caiu?" confirmam sem webhook; a situação devolve a cobrança paga', async () => {
        const r = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenVendedora)).send({ meses: 1 }).expect(201);
        banco.pagar(r.body.txid);
        const v = await ContaBancariaApiService.varrer();
        expect(v.confirmados).toBe(1);
        expect((await prisma.assinaturaCobranca.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe('paga');
        // Renovar soma ao período vigente: agora são ~2 meses.
        const st = await AssinaturaService.statusDe({ usuarioId: vendedora.id });
        expect(st.dias_restantes).toBeGreaterThan(55);

        const r2 = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenVendedora)).send({ meses: 1 }).expect(201);
        let sit = await request(app).get(`/auth/assinatura/cobrancas/${r2.body.id}/situacao`).set(auth(tokenVendedora)).expect(200);
        expect(sit.body.status).toBe('pendente');
        banco.pagar(r2.body.txid);
        // O freio de 10 s por txid: força uma janela nova limpando o mapa.
        (ContaBancariaApiService as any).ultimaConsulta.clear();
        sit = await request(app).get(`/auth/assinatura/cobrancas/${r2.body.id}/situacao`).set(auth(tokenVendedora)).expect(200);
        expect(sit.body.status).toBe('paga');
        expect(sit.body.copia_cola).toBeNull();
        expect(await prisma.assinatura.count({ where: { usuario_id: vendedora.id } })).toBe(3);
    });

    it('valor pago menor que o cobrado não confirma', async () => {
        const r = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenOutra)).send({ meses: 1 }).expect(201);
        banco.pagar(r.body.txid, '1.00');
        const v = await ContaBancariaApiService.varrer();
        expect(v.confirmados).toBe(0);
        expect((await prisma.assinaturaCobranca.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe('pendente');
        await request(app).post(`/auth/assinatura/cobrancas/${r.body.id}/cancelar`).set(auth(tokenOutra)).expect(200);
        expect(banco.cobs.get(r.body.txid).status).toBe('REMOVIDA_PELO_USUARIO_RECEBEDOR');
    });

    it('grupo: só quem gerencia pede; a faixa é a dos membros de hoje; pagar registra no grupo', async () => {
        await request(app).post('/auth/assinatura/cobranca').set(auth(tokenOutra)).send({ grupo_id: grupoId, meses: 1 }).expect(403);
        const r = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenVendedora)).send({ grupo_id: grupoId, meses: 1 }).expect(201);
        expect(r.body.plano).toBe('grupo_ate_10');
        expect(r.body.valor_centavos).toBe(PLANOS.grupo_ate_10.valor_centavos);
        banco.pagar(r.body.txid);
        const conta = await ContaBancariaApiService.contaDaPlataforma();
        await request(app).post(`/webhooks/pix/${conta!.webhook_token}/pix`).send(webhookCorpo(r.body.txid)).expect(200);
        const st = await AssinaturaService.statusDe({ grupoId });
        expect(st.situacao).toBe('ativa');
        expect(st.plano).toBe('grupo_ate_10');
        const lista = await request(app).get(`/auth/assinatura/cobrancas?grupo_id=${grupoId}`).set(auth(tokenVendedora)).expect(200);
        expect(lista.body[0].status).toBe('paga');
    });

    it('banco fora do ar ao pedir a cobrança: 400 pedindo para tentar depois (não há QR estático para cair)', async () => {
        banco.fora = true;
        const r = await request(app).post('/auth/assinatura/cobranca').set(auth(tokenOutra)).send({ meses: 1 }).expect(400);
        expect(r.body.error).toMatch(/não respondeu agora/);
    });

    it('expirarVencidas marca as pendentes antigas; a formatação já as lia como expiradas', async () => {
        const velha = await prisma.assinaturaCobranca.create({ data: {
            usuario_id: outra.id, plano: 'individual', meses: 1, valor_centavos: 7500, txid: randomUUID().replace(/-/g, ''),
            qr_code_text: '000201velha', status: 'pendente', expires_at: new Date(Date.now() - 3 * 3600_000), criado_por: outra.id,
        } });
        const lista = await request(app).get('/auth/assinatura/cobrancas').set(auth(tokenOutra)).expect(200);
        expect(lista.body.find((c: any) => c.id === velha.id).status).toBe('expirada');
        expect(await AssinaturaCobrancaService.expirarVencidas()).toBeGreaterThanOrEqual(1);
        expect((await prisma.assinaturaCobranca.findUniqueOrThrow({ where: { id: velha.id } })).status).toBe('expirada');
    });
});
