import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { app } from '../test-app';
import { TestSetup } from '../setup';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { Cofre } from '../../src/utils/cofre';
import { ContaBancariaApiService } from '../../src/services/marketplace/pixBanco/contaBancariaApiService';
import type { Transporte } from '../../src/services/marketplace/pixBanco/clienteApiPix';
import { AssinaturaCobrancaService } from '../../src/services/marketplace/assinaturaCobrancaService';
import { problemasDeConfiguracao } from '../../src/utils/configGuard';
import { BancoSimulador } from '../../src/services/marketplace/pixBanco/bancoSimulador';
import { registrarPerfilParaTestes } from '../../src/services/marketplace/pixBanco/perfisBanco';

/**
 * Conta da PLATAFORMA com API Pix (2026-10-22; só ela desde D73, 2026-10-26 —
 * a conta da própria vendedora/do grupo saiu).
 *
 * Um "banco falso" em memória responde a API Pix do BC (token, cob, webhook)
 * e um Mercado Pago falso responde a API dele. O que se prova aqui:
 *   - só o grant financeiro/gerenciar lê e mexe; credenciais ficam cifradas;
 *     a tela nunca recebe segredo; senha obrigatória;
 *   - a ativação recusa aplicação com permissão de enviar Pix (onde há escopos);
 *   - o Banco de Mentira só existe fora de produção;
 *   - Mercado Pago: só o Access Token, apelido da conta, token de teste
 *     recusado em produção, aviso só confirma depois de approved lá.
 * A cobrança da mensalidade em si (txid, webhook, varredura, "já caiu?") está
 * em assinaturaCobranca.test.ts.
 */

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
    guia: { urlPainel: null, passos: ['Banco falso dos testes.', 'Client ID começa com Client_Id_.', 'Certificado qualquer.', 'Chave conta@banco.teste.'] },
});

const SENHA = 'Senha123!';
const DEVICE_HEADER = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'x-device-info': DEVICE_HEADER });
const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };
const P12 = Buffer.from('0\x82\x03\x00certificado-de-mentira-p12', 'latin1');

/** Banco falso: a API Pix do BC em memória. */
class BancoFalso {
    escopo = 'cob.write cob.read pix.read webhook.write webhook.read';
    aceitaCredencial = (clientId: string, _secret: string) => clientId.startsWith('Client_Id_');
    fora = false;
    cobs = new Map<string, any>();
    webhooks = new Map<string, string>();
    chamadas: { method: string; url: string; headers: Record<string, string>; body?: unknown }[] = [];

    pagar(txid: string, valor?: string) {
        const cob = this.cobs.get(txid);
        if (!cob) throw new Error(`cob ${txid} não existe no banco falso`);
        cob.status = 'CONCLUIDA';
        cob.pix = [{ endToEndId: `E18236120${Date.now()}`.slice(0, 32).padEnd(32, '0'), txid, valor: valor ?? cob.valor.original, horario: new Date().toISOString() }];
    }

    transporte: Transporte = async ({ method, url, headers, body }) => {
        this.chamadas.push({ method, url, headers, body });
        if (this.fora) throw new Error('ECONNREFUSED banco falso fora do ar');
        const u = new URL(url);
        const p = u.pathname;
        if (method === 'POST' && p === '/oauth/token') {
            const basic = Buffer.from(String(headers.Authorization).replace(/^Basic /, ''), 'base64').toString();
            const [id, secret] = basic.split(':');
            if (!this.aceitaCredencial(id, secret)) return { status: 401, data: { error: 'invalid_client' } };
            return { status: 200, data: { access_token: `tk-${id}`, token_type: 'Bearer', expires_in: 3600, scope: this.escopo } };
        }
        if (!/^Bearer tk-/.test(String(headers.Authorization))) return { status: 401, data: { nome: 'nao_autorizado' } };
        let m: RegExpMatchArray | null;
        if ((m = p.match(/^\/v2\/cob\/([^/]+)$/))) {
            const txid = decodeURIComponent(m[1]);
            if (method === 'PUT') {
                const b: any = body;
                if (this.cobs.has(txid)) return { status: 400, data: { nome: 'txid_duplicado', mensagem: 'txid já existe' } };
                if (b.chave !== 'conta@banco.teste') return { status: 400, data: { nome: 'chave_invalida', mensagem: 'A chave informada não pertence a esta conta' } };
                const cob = { txid, status: 'ATIVA', calendario: b.calendario, valor: b.valor, chave: b.chave, loc: { id: this.cobs.size + 1, location: `pix.banco.falso/qr/${txid}` }, pixCopiaECola: `00020126BANCOFALSO${txid}5204000053039865802BR6304ABCD`, pix: [] };
                this.cobs.set(txid, cob);
                return { status: 201, data: cob };
            }
            if (method === 'GET') return this.cobs.has(txid) ? { status: 200, data: this.cobs.get(txid) } : { status: 404, data: { nome: 'cob_nao_encontrada' } };
            if (method === 'PATCH') {
                const cob = this.cobs.get(txid);
                if (!cob) return { status: 404, data: {} };
                if (cob.status !== 'ATIVA') return { status: 400, data: { nome: 'status_cobranca_invalido' } };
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
let operadora: any; let outra: any;
let tokenOperadora = ''; let tokenOutra = '';
const envAntes = { ...process.env };
const BASE = '/auth/financeiro/conta-bancaria';

async function grantGlobal(userId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirstOrThrow({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirstOrThrow({ where: { acesso }, select: { id: true } }),
    ]);
    await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: userId, funcionalidade_id: f.id, acesso_id: a.id, granted_by: userId } as any });
}
function formConta(extra: Record<string, string> = {}) {
    return { banco: 'bancofalso', ambiente: 'homologacao', chave_pix: 'conta@banco.teste', client_id: 'Client_Id_abcdef1234', client_secret: 'Client_Secret_zyxwvu9876', senha: SENHA, ...extra };
}
function salvarConta(token: string, extra: Record<string, string> = {}) {
    let r = request(app).put(BASE).set(auth(token));
    for (const [k, v] of Object.entries(formConta(extra))) r = r.field(k, v);
    return r.attach('certificado', P12, 'producao.p12');
}
function salvarMercadoPago(token: string, accessToken: string) {
    let r = request(app).put(BASE).set(auth(token));
    for (const [k, v] of Object.entries({ banco: 'mercadopago', ambiente: 'producao', chave_pix: '', client_id: '', client_secret: accessToken, certificado_senha: '', senha: SENHA })) r = r.field(k, v);
    return r;
}
const ativar = (token: string) => request(app).post(`${BASE}/ativar`).set(auth(token)).send({ senha: SENHA });
const contaDaPlataforma = () => prisma.contaBancariaApi.findFirstOrThrow({ where: { plataforma: true } });

beforeAll(async () => {
    process.env.PIX_BANCO_ATIVO = 'true';
    process.env.COFRE_CHAVE = Buffer.alloc(32, 7).toString('base64');
    process.env.API_BASE_URL = 'https://api.feirinha.teste';
    ContaBancariaApiService.transporteParaTestes = banco.transporte;
    operadora = await createUserWithPassword({ email: `cb-op-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    outra = await createUserWithPassword({ email: `cb-outra-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    tokenOperadora = await TestSetup.createTestSession(operadora.id);
    tokenOutra = await TestSetup.createTestSession(outra.id);
    await grantGlobal(operadora.id, 'financeiro', 'gerenciar');
});
afterAll(async () => {
    ContaBancariaApiService.transporteParaTestes = null;
    await prisma.contaBancariaApi.deleteMany({ where: { plataforma: true } });
    await TestSetup.clearDatabase();
    process.env = envAntes;
});
beforeEach(() => { banco.fora = false; banco.escopo = 'cob.write cob.read pix.read webhook.write webhook.read'; });

describe('Cofre', () => {
    it('cifra e decifra; AAD diferente ou blob adulterado não decifram; chave fraca é apontada', () => {
        const blob = Cofre.cifrar('segredo-do-banco', 'conta:1');
        expect(blob.startsWith('v1.')).toBe(true);
        expect(blob).not.toContain('segredo');
        expect(Cofre.decifrar(blob, 'conta:1')).toBe('segredo-do-banco');
        expect(() => Cofre.decifrar(blob, 'conta:2')).toThrow();
        const partes = blob.split('.');
        partes[3] = Buffer.from('xx').toString('base64') + partes[3].slice(4);
        expect(() => Cofre.decifrar(partes.join('.'), 'conta:1')).toThrow();
        expect(Cofre.problema({ COFRE_CHAVE: 'troque-isto' } as any)).toMatch(/exemplo/);
        expect(Cofre.problema({ COFRE_CHAVE: 'curta' } as any)).toMatch(/32 bytes/);
        expect(Cofre.problema({ COFRE_CHAVE: process.env.COFRE_CHAVE } as any)).toBeNull();
    });
    it('boot em produção com PIX_BANCO_ATIVO exige cofre e API https', () => {
        const base = { NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'x', FRONTEND_BASE_URL: 'https://f', EMAIL_VERIFY_SECRET: 'x', PIX_BANCO_ATIVO: 'true' };
        const p1 = problemasDeConfiguracao({ ...base, API_BASE_URL: 'http://api' } as any);
        expect(p1.some((m) => /COFRE_CHAVE/.test(m))).toBe(true);
        expect(p1.some((m) => /https/.test(m))).toBe(true);
        const p2 = problemasDeConfiguracao({ ...base, COFRE_CHAVE: process.env.COFRE_CHAVE, API_BASE_URL: 'https://api' } as any);
        expect(p2.filter((m) => /COFRE|https/.test(m))).toEqual([]);
    });
});

describe('Salvar e ativar a conta da plataforma', () => {
    it('só o grant financeiro/gerenciar lê e salva; sem senha é 400; senha errada é 401; salva cifrado, sem devolver segredos', async () => {
        await request(app).get(BASE).set(auth(tokenOutra)).expect(403);
        await salvarConta(tokenOutra).expect(403);

        let r = request(app).put(BASE).set(auth(tokenOperadora));
        for (const [k, v] of Object.entries(formConta())) if (k !== 'senha') r = r.field(k, v);
        await r.attach('certificado', P12, 'producao.p12').expect(400);
        await salvarConta(tokenOperadora, { senha: 'errada' }).expect(401);

        const ok = await salvarConta(tokenOperadora).expect(200);
        expect(ok.body.conta.status).toBe('pendente');
        expect(ok.body.conta.plataforma).toBe(true);
        expect(ok.body.conta.client_id_final).toBe('1234');
        expect(JSON.stringify(ok.body)).not.toContain('Client_Secret_');
        expect(JSON.stringify(ok.body)).not.toContain('Client_Id_abcdef');

        const linha = await contaDaPlataforma();
        expect(linha.client_id_cifrado).not.toContain('Client_Id');
        expect(linha.client_secret_cifrado).not.toContain('Client_Secret');
        expect(linha.certificado_cifrado).not.toContain(P12.toString('base64'));
        expect(linha.webhook_token).toMatch(/^[a-f0-9]{64}$/);

        const sit = await request(app).get(BASE).set(auth(tokenOperadora)).expect(200);
        expect(sit.body.disponivel).toBe(true);
        expect(sit.body.conta.status).toBe('pendente');
        expect(sit.body.bancos[0].id).toBe('mercadopago'); // 2026-10-26: o recomendado vem primeiro
        expect(sit.body.bancos.map((b: any) => b.id)).toContain('bancofalso');
        expect(sit.body.bancos[0].guia.passos.length).toBeGreaterThan(3);
        expect(JSON.stringify(sit.body)).not.toContain('cifrado');
    });

    it('aplicação com permissão de ENVIAR Pix é recusada; com as certas ativa e registra o webhook', async () => {
        banco.escopo = 'cob.write cob.read pix.read pix.send webhook.write webhook.read';
        const ruim = await ativar(tokenOperadora).expect(422);
        expect(ruim.body.ok).toBe(false);
        expect(ruim.body.etapas.find((e: any) => /Permiss/.test(e.etapa)).ok).toBe(false);
        expect(ruim.body.conta.status).toBe('pendente');
        expect(ruim.body.conta.ultimo_erro).toMatch(/pix\.send/);

        banco.escopo = 'cob.write cob.read pix.read webhook.write webhook.read';
        const bom = await ativar(tokenOperadora).expect(200);
        expect(bom.body.ok).toBe(true);
        expect(bom.body.etapas.every((e: any) => e.ok)).toBe(true);
        expect(bom.body.conta.status).toBe('ativa');
        const linha = await contaDaPlataforma();
        expect(banco.webhooks.get('conta@banco.teste')).toBe(`https://api.feirinha.teste/webhooks/pix/${linha.webhook_token}`);
        // A cobrança de teste foi criada e cancelada, e o registro do webhook pediu para pular o mTLS (perfil da API do BC).
        const teste = [...banco.cobs.values()].find((c) => c.valor.original === '0.01');
        expect(teste?.status).toBe('REMOVIDA_PELO_USUARIO_RECEBEDOR');
        const reg = banco.chamadas.find((c) => c.method === 'PUT' && /\/v2\/webhook\//.test(c.url));
        expect(reg?.headers['x-skip-mtls-checking']).toBe('true');
        expect(await ContaBancariaApiService.contaDaPlataforma()).not.toBeNull();
    });

    it('chave Pix que não é da conta derruba a cobrança de teste com explicação; trocar credenciais volta a pendente', async () => {
        await salvarConta(tokenOperadora, { chave_pix: 'outra@banco.errado' }).expect(200);
        const r = await ativar(tokenOperadora).expect(422);
        const etapa = r.body.etapas.find((e: any) => /Cobrança de teste/.test(e.etapa));
        expect(etapa.ok).toBe(false);
        expect(etapa.detalhe).toMatch(/chave Pix informada/);
        expect(await ContaBancariaApiService.contaDaPlataforma()).toBeNull();
        // Só existe UMA linha, seja qual for a credencial.
        expect(await prisma.contaBancariaApi.count()).toBe(1);
    });

    it('o webhook da conta só olha mensalidades criadas por ela: txid desconhecido não confere nada; token errado é 404', async () => {
        await salvarConta(tokenOperadora).expect(200);
        await ativar(tokenOperadora).expect(200);
        const linha = await contaDaPlataforma();
        await request(app).post(`/webhooks/pix/${'0'.repeat(64)}`).send({ pix: [] }).expect(404);
        const r = await request(app).post(`/webhooks/pix/${linha.webhook_token}/pix`).send({ pix: [{ txid: 'a'.repeat(30), endToEndId: 'E1', valor: '10.00', horario: new Date().toISOString() }] }).expect(200);
        expect(r.body).toMatchObject({ conferidos: 0, confirmados: 0 });
    });
});

describe('Desligar', () => {
    it('remover apaga as credenciais e tira o webhook do banco; pedir a mensalidade passa a ser 400', async () => {
        await request(app).delete(BASE).set(auth(tokenOutra)).send({ senha: SENHA }).expect(403);
        await request(app).delete(BASE).set(auth(tokenOperadora)).send({ senha: SENHA }).expect(200);
        expect(await prisma.contaBancariaApi.findFirst({ where: { plataforma: true } })).toBeNull();
        expect(banco.webhooks.has('conta@banco.teste')).toBe(false);
        await expect(AssinaturaCobrancaService.criar({ alvo: { usuarioId: outra.id }, atorId: outra.id, meses: 1 })).rejects.toThrow(/conta do banco/);
    });
    it('com a função desligada no servidor, a situação explica e salvar recusa', async () => {
        process.env.PIX_BANCO_ATIVO = 'false';
        const sit = await request(app).get(BASE).set(auth(tokenOperadora)).expect(200);
        expect(sit.body.disponivel).toBe(false);
        expect(sit.body.motivo).toMatch(/PIX_BANCO_ATIVO/);
        await salvarConta(tokenOperadora).expect(400);
        process.env.PIX_BANCO_ATIVO = 'true';
    });
});

describe('Banco de Mentira (segundo perfil, só fora de produção)', () => {
    beforeAll(() => { BancoSimulador.arquivo = null; BancoSimulador.limpar(); });
    afterAll(() => { BancoSimulador.limpar(); });

    it('aparece na lista fora de produção e some em produção', async () => {
        const fora = await request(app).get(BASE).set(auth(tokenOperadora)).expect(200);
        expect(fora.body.bancos.map((b: any) => b.id)).toEqual(['mercadopago', 'simulador', 'bancofalso']);
        expect(fora.body.bancos.find((b: any) => b.id === 'simulador')).toMatchObject({ certificado: 'nenhum', simulador: true });
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            const dentro = await request(app).get(BASE).set(auth(tokenOperadora)).expect(200);
            expect(dentro.body.bancos.map((b: any) => b.id)).toEqual(['mercadopago', 'bancofalso']);
        } finally { process.env.NODE_ENV = antes; }
    });

    it('liga sem certificado; Client ID terminado em -send é recusado; com credencial comum ativa e registra o webhook', async () => {
        const sem = { banco: 'simulador', ambiente: 'producao', chave_pix: 'plataforma@mentira', client_id: 'cliente-de-mentira-send', client_secret: 'segredo-de-mentira', senha: SENHA };
        let r = request(app).put(BASE).set(auth(tokenOperadora));
        for (const [k, v] of Object.entries(sem)) r = r.field(k, v);
        const salvo = await r.expect(200);
        expect(salvo.body.conta.certificado_nome).toBeNull();
        const ruim = await ativar(tokenOperadora).expect(422);
        expect(ruim.body.etapas.find((e: any) => /Permiss/.test(e.etapa)).ok).toBe(false);

        r = request(app).put(BASE).set(auth(tokenOperadora));
        for (const [k, v] of Object.entries({ ...sem, client_id: 'cliente-de-mentira' })) r = r.field(k, v);
        await r.expect(200);
        const bom = await ativar(tokenOperadora).expect(200);
        expect(bom.body.ok).toBe(true);
        const linha = await contaDaPlataforma();
        expect(linha.webhook_url).toBe(`https://api.feirinha.teste/webhooks/pix/${linha.webhook_token}`);
    });

    it('jornada inteira: a mensalidade nasce no banco de mentira, o QR leva à página de pagar, pagar lá avisa o webhook e a assinatura nasce sozinha', async () => {
        await AssinaturaCobrancaService.criar({ alvo: { usuarioId: outra.id }, atorId: outra.id, meses: 1 });
        const cob = await prisma.assinaturaCobranca.findFirstOrThrow({ where: { usuario_id: outra.id, status: 'pendente' } });
        expect(cob.qr_code_text).toBe(`https://api.feirinha.teste/pix-simulador/pagar/${cob.txid}`);
        const pagina = await request(app).get(`/pix-simulador/pagar/${cob.txid}`).expect(200);
        expect(pagina.text).toContain('Banco de Mentira');
        await request(app).post(`/pix-simulador/pagar/${cob.txid}`).expect(200);
        const paga = await prisma.assinaturaCobranca.findFirstOrThrow({ where: { txid: cob.txid } });
        expect(paga.status).toBe('paga');
        expect(await prisma.assinatura.count({ where: { usuario_id: outra.id } })).toBe(1);
    });

    it('em produção o simulador não responde e uma conta "simulador" ativa é ignorada', async () => {
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            await request(app).get('/pix-simulador/pagar/abcdefghijklmnopqrstuvwxyz1234').expect(404);
            expect(await ContaBancariaApiService.contaDaPlataforma()).toBeNull();
            await ativar(tokenOperadora).expect(400);
        } finally { process.env.NODE_ENV = antes; }
    });
});

/** Mercado Pago falso: a API de pagamentos em memória (users/me, payments, search, cancel). */
class MercadoPagoFalso {
    pagamentos = new Map<string, any>();
    chamadas: { method: string; url: string; headers: Record<string, string>; body?: unknown }[] = [];
    seq = 1000;
    aprovar(txid: string) {
        const p = [...this.pagamentos.values()].find((x) => x.external_reference === txid);
        if (!p) throw new Error(`pagamento ${txid} não existe no MP falso`);
        p.status = 'approved'; p.date_approved = new Date().toISOString();
        return p;
    }
    transporte: Transporte = async ({ method, url, headers, body }) => {
        this.chamadas.push({ method, url, headers, body });
        const u = new URL(url);
        const p = u.pathname;
        const tk = String(headers.Authorization ?? '').replace(/^Bearer /, '');
        if (!/^(APP_USR|TEST)-ok/.test(tk)) return { status: 401, data: { message: 'invalid access token' } };
        if (method === 'GET' && p === '/users/me') return { status: 200, data: { id: 12345678, nickname: 'LOJA_DA_OUTRA', email: 'outra@mp.teste' } };
        if (method === 'POST' && p === '/v1/payments') {
            const b: any = body;
            if (b.payment_method_id !== 'pix' || !b.payer?.email) return { status: 400, data: { message: 'payer.email required' } };
            const id = this.seq++;
            const pg = { id, status: 'pending', transaction_amount: b.transaction_amount, external_reference: b.external_reference, description: b.description, notification_url: b.notification_url, date_approved: null, point_of_interaction: { transaction_data: { qr_code: `00020126MPFALSO${b.external_reference}5204000053039865802BR6304ABCD`, qr_code_base64: 'QUJD' } } };
            this.pagamentos.set(String(id), pg);
            return { status: 201, data: pg };
        }
        if (method === 'GET' && p === '/v1/payments/search') {
            const ref = u.searchParams.get('external_reference');
            return { status: 200, data: { results: [...this.pagamentos.values()].filter((x) => x.external_reference === ref) } };
        }
        let m: RegExpMatchArray | null;
        if ((m = p.match(/^\/v1\/payments\/(\d+)$/))) {
            const pg = this.pagamentos.get(m[1]);
            if (!pg) return { status: 404, data: { message: 'not found' } };
            if (method === 'GET') return { status: 200, data: pg };
            if (method === 'PUT') { pg.status = (body as any).status; return { status: 200, data: pg }; }
        }
        return { status: 404, data: { message: `rota desconhecida ${p}` } };
    };
}

describe('Mercado Pago (provedor recomendado, 2026-10-26)', () => {
    const mp = new MercadoPagoFalso();
    beforeAll(() => { ContaBancariaApiService.transporteParaTestes = mp.transporte; });
    afterAll(() => { ContaBancariaApiService.transporteParaTestes = banco.transporte; });

    it('aparece primeiro na lista, com credencial por Access Token e sem certificado', async () => {
        const r = await request(app).get(BASE).set(auth(tokenOperadora)).expect(200);
        expect(r.body.bancos[0]).toMatchObject({ id: 'mercadopago', api: 'mercadopago', credenciais: 'access_token', certificado: 'nenhum' });
    });

    it('salva só com o Access Token (sem chave, sem Client ID); token sem APP_USR-/TEST- é recusado; ativa com as quatro etapas e guarda o apelido da conta', async () => {
        await salvarMercadoPago(tokenOperadora, 'token-qualquer-sem-prefixo-123').expect(400);
        const salvo = await salvarMercadoPago(tokenOperadora, 'APP_USR-ok-1234567890-abcdef').expect(200);
        expect(salvo.body.conta).toMatchObject({ banco: 'mercadopago', status: 'pendente', client_id_final: 'cdef', certificado_nome: null });
        expect(JSON.stringify(salvo.body)).not.toContain('APP_USR-ok');
        const ok = await ativar(tokenOperadora).expect(200);
        expect(ok.body.ok).toBe(true);
        expect(ok.body.etapas.map((e: any) => e.ok)).toEqual([true, true, true, true]);
        expect(ok.body.etapas[1].detalhe).toContain('nunca estorna');
        expect(ok.body.conta.chave_pix).toBe('LOJA_DA_OUTRA #12345678');
        // A cobrança de teste foi criada e cancelada no MP.
        const teste = [...mp.pagamentos.values()][0];
        expect(teste).toMatchObject({ transaction_amount: 0.01, status: 'cancelled' });
        expect(teste.notification_url).toMatch(/^https:\/\/api\.feirinha\.teste\/webhooks\/pix\/[a-f0-9]{64}$/);
    });

    it('em produção, token de TESTE é recusado na ativação', async () => {
        await salvarMercadoPago(tokenOperadora, 'TEST-ok-1234567890-abcdef').expect(200);
        const nao = await ativar(tokenOperadora).expect(422);
        expect(nao.body.etapas[0].detalhe).toMatch(/token de TESTE/);
        await salvarMercadoPago(tokenOperadora, 'APP_USR-ok-1234567890-abcdef').expect(200);
        await ativar(tokenOperadora).expect(200);
    });

    it('a mensalidade nasce como pagamento Pix no Mercado Pago (external_reference = txid, e-mail de quem paga, aviso por cobrança); o aviso só confirma depois de approved lá', async () => {
        await AssinaturaCobrancaService.criar({ alvo: { usuarioId: outra.id }, atorId: outra.id, meses: 1 });
        const cob = await prisma.assinaturaCobranca.findFirstOrThrow({ where: { usuario_id: outra.id, status: 'pendente' } });
        expect(cob.qr_code_text).toContain(`MPFALSO${cob.txid}`);
        const pg = [...mp.pagamentos.values()].find((x) => x.external_reference === cob.txid);
        expect(pg).toMatchObject({ transaction_amount: cob.valor_centavos / 100, status: 'pending' });
        expect((mp.chamadas.find((ch) => ch.method === 'POST' && ch.url.endsWith('/v1/payments') && (ch.body as any).external_reference === cob.txid)!.body as any).payer.email).toBe(outra.email);
        const linha = await contaDaPlataforma();
        const aviso = { action: 'payment.updated', type: 'payment', data: { id: pg.id } };
        // Ainda pendente no MP: o aviso não confirma.
        const r1 = await request(app).post(`/webhooks/pix/${linha.webhook_token}`).send(aviso).expect(200);
        expect(r1.body).toMatchObject({ conferidos: 1, confirmados: 0 });
        expect((await prisma.assinaturaCobranca.findFirstOrThrow({ where: { txid: cob.txid } })).status).toBe('pendente');
        // Aprovado lá: confirma, com o id do pagamento como E2E; e só pela URL (data.id na query) também vale.
        mp.aprovar(cob.txid);
        const r2 = await request(app).post(`/webhooks/pix/${linha.webhook_token}?type=payment&data.id=${pg.id}`).send({}).expect(200);
        expect(r2.body).toMatchObject({ conferidos: 1, confirmados: 1 });
        const paga = await prisma.assinaturaCobranca.findFirstOrThrow({ where: { txid: cob.txid } });
        expect(paga.status).toBe('paga');
        // Aviso de outro tipo é ignorado.
        const r3 = await request(app).post(`/webhooks/pix/${linha.webhook_token}`).send({ type: 'merchant_order', data: { id: 1 } }).expect(200);
        expect(r3.body).toMatchObject({ conferidos: 0, confirmados: 0 });
    });
});
