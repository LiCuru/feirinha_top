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
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { problemasDeConfiguracao } from '../../src/utils/configGuard';
import { BancoSimulador } from '../../src/services/marketplace/pixBanco/bancoSimulador';

/**
 * Confirmação automática de Pix pela API do banco de quem vende (2026-10-21).
 *
 * Um "banco falso" em memória responde a API Pix do BC (token, cob, webhook).
 * O que se prova aqui:
 *   - credenciais ficam cifradas; a tela nunca recebe segredo;
 *   - a ativação recusa aplicação com permissão de enviar Pix;
 *   - o checkout cria a cobrança no banco da favorecida com o MESMO txid;
 *   - o webhook é só gatilho: sem CONCLUIDA no banco não há baixa; com, há —
 *     ator sistema, E2E gravado, idempotente; token errado = 404; o webhook
 *     de uma conta não confirma a cobrança de outra;
 *   - a varredura e a consulta sob demanda confirmam sem webhook;
 *   - banco fora do ar no checkout = cai no BR Code estático, venda segue;
 *   - senha obrigatória; grupo só por quem gerencia.
 */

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
                if (b.chave !== 'conta@efi.teste' && b.chave !== 'grupo@efi.teste') return { status: 400, data: { nome: 'chave_invalida', mensagem: 'A chave informada não pertence a esta conta' } };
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
let vendedora: any; let compradora: any; let outra: any;
let tokenVendedora = ''; let tokenOutra = ''; let tokenCompradora = '';
let endereco: any;
const envAntes = { ...process.env };

async function enderecoEm(userId: string, cep: string) {
    const e = await prisma.endereco.create({ data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO, created_by: userId } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e;
}
async function novoProduto() {
    const p: any = await ProdutoVendaService.create(vendedora.id, {
        titulo: 'Alface Crespa', descricao: 'Colhida hoje',
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 10 }],
        semente_crioula: false,
    } as any);
    return { ...p, default_tipo_id: p.variantes[0].id };
}
async function comprar(quantidade = 2) {
    const p = await novoProduto();
    const c: any = await CompraService.create(compradora.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade, endereco_id: endereco.id });
    return c;
}
function formConta(extra: Record<string, string> = {}) {
    return { banco: 'efi', ambiente: 'homologacao', chave_pix: 'conta@efi.teste', client_id: 'Client_Id_abcdef1234', client_secret: 'Client_Secret_zyxwvu9876', senha: SENHA, ...extra };
}
function salvarConta(token: string, base = '/auth/conta-bancaria', extra: Record<string, string> = {}) {
    let r = request(app).put(base).set(auth(token));
    for (const [k, v] of Object.entries(formConta(extra))) r = r.field(k, v);
    return r.attach('certificado', P12, 'producao.p12');
}

beforeAll(async () => {
    process.env.PIX_BANCO_ATIVO = 'true';
    process.env.COFRE_CHAVE = Buffer.alloc(32, 7).toString('base64');
    process.env.API_BASE_URL = 'https://api.feirinha.teste';
    ContaBancariaApiService.transporteParaTestes = banco.transporte;
    vendedora = await createUserWithPassword({ email: `cb-vend-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    compradora = await createUserWithPassword({ email: `cb-comp-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    outra = await createUserWithPassword({ email: `cb-outra-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    tokenVendedora = await TestSetup.createTestSession(vendedora.id);
    tokenOutra = await TestSetup.createTestSession(outra.id);
    tokenCompradora = await TestSetup.createTestSession(compradora.id);
    await enderecoEm(vendedora.id, '01310-200');
    endereco = await enderecoEm(compradora.id, '01310-100');
    await prisma.usuario.update({ where: { id: vendedora.id }, data: { pix_key: 'maria@nubank', pix_key_type: 'email', retirada_local: true } });
});
afterAll(async () => {
    ContaBancariaApiService.transporteParaTestes = null;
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

describe('Salvar e ativar a conta', () => {
    it('salva cifrado, sem devolver segredos; sem senha é 400; senha errada é 401', async () => {
        let r = request(app).put('/auth/conta-bancaria').set(auth(tokenVendedora));
        for (const [k, v] of Object.entries(formConta())) if (k !== 'senha') r = r.field(k, v);
        await r.attach('certificado', P12, 'producao.p12').expect(400);
        await salvarConta(tokenVendedora, '/auth/conta-bancaria', { senha: 'errada' }).expect(401);

        const ok = await salvarConta(tokenVendedora).expect(200);
        expect(ok.body.conta.status).toBe('pendente');
        expect(ok.body.conta.client_id_final).toBe('1234');
        expect(JSON.stringify(ok.body)).not.toContain('Client_Secret_');
        expect(JSON.stringify(ok.body)).not.toContain('Client_Id_abcdef');

        const linha = await prisma.contaBancariaApi.findFirstOrThrow({ where: { usuario_id: vendedora.id } });
        expect(linha.client_id_cifrado).not.toContain('Client_Id');
        expect(linha.client_secret_cifrado).not.toContain('Client_Secret');
        expect(linha.certificado_cifrado).not.toContain(P12.toString('base64'));
        expect(linha.webhook_token).toMatch(/^[a-f0-9]{64}$/);

        const sit = await request(app).get('/auth/conta-bancaria').set(auth(tokenVendedora)).expect(200);
        expect(sit.body.disponivel).toBe(true);
        expect(sit.body.conta.status).toBe('pendente');
        expect(sit.body.bancos[0].id).toBe('efi');
        expect(sit.body.bancos[0].guia.passos.length).toBeGreaterThan(3);
        expect(JSON.stringify(sit.body)).not.toContain('cifrado');
    });

    it('aplicação com permissão de ENVIAR Pix é recusada; com as certas ativa e registra o webhook', async () => {
        banco.escopo = 'cob.write cob.read pix.read pix.send webhook.write webhook.read';
        const ruim = await request(app).post('/auth/conta-bancaria/ativar').set(auth(tokenVendedora)).send({ senha: SENHA }).expect(422);
        expect(ruim.body.ok).toBe(false);
        expect(ruim.body.etapas.find((e: any) => /Permiss/.test(e.etapa)).ok).toBe(false);
        expect(ruim.body.conta.status).toBe('pendente');
        expect(ruim.body.conta.ultimo_erro).toMatch(/pix\.send/);

        banco.escopo = 'cob.write cob.read pix.read webhook.write webhook.read';
        const bom = await request(app).post('/auth/conta-bancaria/ativar').set(auth(tokenVendedora)).send({ senha: SENHA }).expect(200);
        expect(bom.body.ok).toBe(true);
        expect(bom.body.etapas.every((e: any) => e.ok)).toBe(true);
        expect(bom.body.conta.status).toBe('ativa');
        const linha = await prisma.contaBancariaApi.findFirstOrThrow({ where: { usuario_id: vendedora.id } });
        expect(banco.webhooks.get('conta@efi.teste')).toBe(`https://api.feirinha.teste/webhooks/pix/${linha.webhook_token}`);
        // A cobrança de teste foi criada e cancelada, e o registro do webhook pediu para pular o mTLS (perfil Efí).
        const teste = [...banco.cobs.values()].find((c) => c.valor.original === '0.01');
        expect(teste?.status).toBe('REMOVIDA_PELO_USUARIO_RECEBEDOR');
        const reg = banco.chamadas.find((c) => c.method === 'PUT' && /\/v2\/webhook\//.test(c.url));
        expect(reg?.headers['x-skip-mtls-checking']).toBe('true');
    });

    it('chave Pix que não é da conta derruba a cobrança de teste com explicação', async () => {
        await salvarConta(tokenOutra, '/auth/conta-bancaria', { chave_pix: 'outra@banco.errado' }).expect(200);
        const r = await request(app).post('/auth/conta-bancaria/ativar').set(auth(tokenOutra)).send({ senha: SENHA }).expect(422);
        const etapa = r.body.etapas.find((e: any) => /Cobrança de teste/.test(e.etapa));
        expect(etapa.ok).toBe(false);
        expect(etapa.detalhe).toMatch(/chave Pix informada/);
        await request(app).delete('/auth/conta-bancaria').set(auth(tokenOutra)).send({ senha: SENHA }).expect(200);
    });
});

describe('Checkout, webhook, varredura e consulta', () => {
    it('a cobrança do pedido nasce no banco da vendedora com o mesmo txid e a chave do banco', async () => {
        const c = await comprar(2);
        expect(c.pix.confirmacao_automatica).toBe(true);
        expect(c.pix.chave).toBe('conta@efi.teste');
        expect(c.pix.copia_cola).toContain('BANCOFALSO');
        const pag = await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c.id } });
        expect(pag.conta_bancaria_api_id).not.toBeNull();
        expect(banco.cobs.get(pag.txid!)?.valor.original).toBe('16.00');
        expect(banco.cobs.get(pag.txid!)?.chave).toBe('conta@efi.teste');
    });

    it('webhook: token errado 404; sem CONCLUIDA no banco não paga; CONCLUIDA paga (ator sistema, E2E) e é idempotente', async () => {
        const c = await comprar(1);
        const pag = await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c.id } });
        const linha = await prisma.contaBancariaApi.findFirstOrThrow({ where: { usuario_id: vendedora.id } });
        const corpo = { pix: [{ endToEndId: 'E00000000202610211200ABCDEFGHIJK', txid: pag.txid, chave: 'conta@efi.teste', valor: '8.00', horario: new Date().toISOString() }] };

        await request(app).post(`/webhooks/pix/${'0'.repeat(64)}/pix`).send(corpo).expect(404);
        // O corpo diz "pago" mas o banco ainda diz ATIVA: nada acontece.
        const r1 = await request(app).post(`/webhooks/pix/${linha.webhook_token}/pix`).send(corpo).expect(200);
        expect(r1.body).toMatchObject({ ok: true, conferidos: 1, confirmados: 0 });
        expect((await prisma.compra.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('pending');

        banco.pagar(pag.txid!);
        const r2 = await request(app).post(`/webhooks/pix/${linha.webhook_token}`).send(corpo).expect(200);
        expect(r2.body.confirmados).toBe(1);
        const depois = await prisma.compra.findUniqueOrThrow({ where: { id: c.id }, select: { status: true, pagamento: { select: { pix_status: true, end_to_end_id: true, last_webhook_type: true, last_webhook_payload: true, webhook_count: true } } } });
        expect(depois.status).toBe('pago');
        expect(depois.pagamento?.pix_status).toBe('paid');
        expect(depois.pagamento?.end_to_end_id).toBe(banco.cobs.get(pag.txid!).pix[0].endToEndId);
        expect(depois.pagamento?.last_webhook_type).toBe('pix');
        expect((depois.pagamento?.last_webhook_payload as any).origem).toBe('banco_webhook');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c.id, acao: 'pagar' } });
        expect(ev?.ator_id).toBeNull();
        // Repetir não duplica.
        await request(app).post(`/webhooks/pix/${linha.webhook_token}/pix`).send(corpo).expect(200);
        expect((await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c.id } })).webhook_count).toBe(1);
        // Unidades viraram 'vendido'.
        const vendidas = await prisma.produtoUnidade.count({ where: { compra_produto: { compra_id: c.id }, status: 'vendido' } });
        expect(vendidas).toBe(1);
    });

    it('o webhook de OUTRA conta não confirma a cobrança desta, mesmo com o banco CONCLUIDA', async () => {
        const c = await comprar(1);
        const pag = await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c.id } });
        banco.pagar(pag.txid!);
        await salvarConta(tokenOutra).expect(200);
        const outraLinha = await prisma.contaBancariaApi.findFirstOrThrow({ where: { usuario_id: outra.id } });
        const r = await request(app).post(`/webhooks/pix/${outraLinha.webhook_token}/pix`).send({ pix: [{ txid: pag.txid, endToEndId: 'E1', valor: '8.00' }] }).expect(200);
        expect(r.body).toMatchObject({ conferidos: 0, confirmados: 0 });
        expect((await prisma.compra.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('pending');
        await request(app).delete('/auth/conta-bancaria').set(auth(tokenOutra)).send({ senha: SENHA }).expect(200);
        // A varredura, essa confirma — com as credenciais certas.
        const v = await ContaBancariaApiService.varrer();
        expect(v.confirmados).toBeGreaterThanOrEqual(1);
        expect((await prisma.compra.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('pago');
    });

    it('valor pago menor que o pedido não confirma', async () => {
        const c = await comprar(2);
        const pag = await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c.id } });
        banco.pagar(pag.txid!, '1.00');
        expect((await ContaBancariaApiService.varrer()).confirmados).toBe(0);
        expect((await prisma.compra.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('pending');
        await prisma.compra.delete({ where: { id: c.id } });
    });

    it('a tela do comprador pergunta "já caiu?" e a consulta no banco confirma na hora; só quem compra pergunta', async () => {
        const c = await comprar(1);
        const pag = await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c.id } });
        await request(app).get(`/auth/compras/${c.id}/pagamento/situacao`).set(auth(tokenOutra)).expect(404);
        const antes = await request(app).get(`/auth/compras/${c.id}/pagamento/situacao`).set(auth(tokenCompradora)).expect(200);
        expect(antes.body).toMatchObject({ status: 'pending', confirmacao_automatica: true, compra_status: 'pending' });
        banco.pagar(pag.txid!);
        // Freio de 10 s por cobrança: zera para o teste.
        (ContaBancariaApiService as any).ultimaConsulta.clear();
        const depois = await request(app).get(`/auth/compras/${c.id}/pagamento/situacao`).set(auth(tokenCompradora)).expect(200);
        expect(depois.body).toMatchObject({ status: 'paid', compra_status: 'pago' });
        expect(depois.body.pago_em).toBeTruthy();
    });

    it('banco fora do ar no checkout: cai no BR Code estático, a venda segue, o erro fica registrado na conta', async () => {
        banco.fora = true;
        const c = await comprar(1);
        expect(c.pix.confirmacao_automatica).toBe(false);
        expect(c.pix.chave).toBe('maria@nubank');
        expect(c.pix.copia_cola).toContain('br.gov.bcb.pix');
        const linha = await prisma.contaBancariaApi.findFirstOrThrow({ where: { usuario_id: vendedora.id } });
        expect(linha.ultimo_erro).toMatch(/Cobrança/);
        expect(linha.status).toBe('ativa');
    });
});

describe('Grupo', () => {
    it('só quem gerencia o grupo salva; quem só vê o financeiro lê a situação; a venda do grupo usa a conta do grupo', async () => {
        const grupo: any = await GrupoService.create(vendedora.id, { nome: 'Grupo da Conta' } as any);
        await prisma.grupo.update({ where: { id: grupo.id }, data: { pix_key: 'grupo@nubank', pix_key_type: 'email' } });
        const base = `/auth/grupos/${grupo.id}/conta-bancaria`;
        await salvarConta(tokenOutra, base, { chave_pix: 'grupo@efi.teste' }).expect(403);
        await request(app).get(base).set(auth(tokenOutra)).expect(403);
        await salvarConta(tokenVendedora, base, { chave_pix: 'grupo@efi.teste' }).expect(200);
        const at = await request(app).post(`${base}/ativar`).set(auth(tokenVendedora)).send({ senha: SENHA }).expect(200);
        expect(at.body.conta.status).toBe('ativa');
        const sit = await request(app).get(base).set(auth(tokenVendedora)).expect(200);
        expect(sit.body.conta.chave_pix).toBe('grupo@efi.teste');
        const conta = await ContaBancariaApiService.contaAtivaDoFavorecido({ grupoId: grupo.id });
        expect(conta?.chave_pix).toBe('grupo@efi.teste');
        expect(await ContaBancariaApiService.contaAtivaDoFavorecido({ grupoId: randomUUID() })).toBeNull();
        await request(app).delete(base).set(auth(tokenVendedora)).send({ senha: SENHA }).expect(200);
        expect(await prisma.contaBancariaApi.findFirst({ where: { grupo_id: grupo.id } })).toBeNull();
        expect(banco.webhooks.has('grupo@efi.teste')).toBe(false);
    });
});

describe('Desligar', () => {
    it('remover apaga as credenciais e tira o webhook do banco; depois o checkout volta ao estático', async () => {
        await request(app).delete('/auth/conta-bancaria').set(auth(tokenVendedora)).send({ senha: SENHA }).expect(200);
        expect(await prisma.contaBancariaApi.findFirst({ where: { usuario_id: vendedora.id } })).toBeNull();
        expect(banco.webhooks.has('conta@efi.teste')).toBe(false);
        const c = await comprar(1);
        expect(c.pix.confirmacao_automatica).toBe(false);
        expect(c.pix.chave).toBe('maria@nubank');
    });
    it('com a função desligada no servidor, a situação explica e salvar recusa', async () => {
        process.env.PIX_BANCO_ATIVO = 'false';
        const sit = await request(app).get('/auth/conta-bancaria').set(auth(tokenVendedora)).expect(200);
        expect(sit.body.disponivel).toBe(false);
        expect(sit.body.motivo).toMatch(/PIX_BANCO_ATIVO/);
        await salvarConta(tokenVendedora).expect(400);
        process.env.PIX_BANCO_ATIVO = 'true';
    });
});

describe('Banco de Mentira (segundo perfil, só fora de produção)', () => {
    beforeAll(() => { BancoSimulador.arquivo = null; BancoSimulador.limpar(); });
    afterAll(() => { BancoSimulador.limpar(); });

    it('aparece na lista fora de produção e some em produção', async () => {
        const fora = await request(app).get('/auth/conta-bancaria').set(auth(tokenOutra)).expect(200);
        expect(fora.body.bancos.map((b: any) => b.id)).toEqual(['efi', 'simulador']);
        expect(fora.body.bancos.find((b: any) => b.id === 'simulador')).toMatchObject({ certificado: 'nenhum', simulador: true });
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            const dentro = await request(app).get('/auth/conta-bancaria').set(auth(tokenOutra)).expect(200);
            expect(dentro.body.bancos.map((b: any) => b.id)).toEqual(['efi']);
        } finally { process.env.NODE_ENV = antes; }
    });

    it('liga sem certificado; Client ID terminado em -send é recusado; com credencial comum ativa e registra o webhook', async () => {
        const sem = { banco: 'simulador', ambiente: 'producao', chave_pix: 'outra@mentira', client_id: 'cliente-de-mentira-send', client_secret: 'segredo-de-mentira', senha: SENHA };
        let r = request(app).put('/auth/conta-bancaria').set(auth(tokenOutra));
        for (const [k, v] of Object.entries(sem)) r = r.field(k, v);
        const salvo = await r.expect(200);
        expect(salvo.body.conta).toMatchObject({ banco: 'simulador', status: 'pendente', certificado_nome: null });

        const recusa = await request(app).post('/auth/conta-bancaria/ativar').set(auth(tokenOutra)).send({ senha: SENHA }).expect(422);
        expect(recusa.body.etapas.find((e: any) => e.etapa === 'Permissões da aplicação')).toMatchObject({ ok: false });
        expect(recusa.body.etapas.find((e: any) => e.etapa === 'Permissões da aplicação').detalhe).toContain('pix.send');

        r = request(app).put('/auth/conta-bancaria').set(auth(tokenOutra));
        for (const [k, v] of Object.entries({ ...sem, client_id: 'cliente-de-mentira' })) r = r.field(k, v);
        await r.expect(200);
        const ok = await request(app).post('/auth/conta-bancaria/ativar').set(auth(tokenOutra)).send({ senha: SENHA }).expect(200);
        expect(ok.body.ok).toBe(true);
        expect(ok.body.etapas.map((e: any) => e.ok)).toEqual([true, true, true, true]);
        const linha = await prisma.contaBancariaApi.findFirstOrThrow({ where: { usuario_id: outra.id } });
        expect(linha.status).toBe('ativa');
        expect(linha.webhook_url).toBe(`https://api.feirinha.teste/webhooks/pix/${linha.webhook_token}`);
    });

    it('jornada inteira: a cobrança nasce no banco de mentira, o QR leva à página de pagar, pagar lá avisa o webhook e o pedido fecha sozinho', async () => {
        // "outra" vende; a compradora compra.
        await prisma.usuario.update({ where: { id: outra.id }, data: { pix_key: 'outra@nubank', pix_key_type: 'email', retirada_local: true } });
        await enderecoEm(outra.id, '01310-300');
        const p: any = await ProdutoVendaService.create(outra.id, {
            titulo: 'Tomate', descricao: 'Do quintal',
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 12.5, quantidade_inicial: 5 }],
            semente_crioula: false,
        } as any);
        const c: any = await CompraService.create(compradora.id, { produto_unidade_tipo_id: p.variantes[0].id, quantidade: 2, endereco_id: endereco.id });
        expect(c.pix.confirmacao_automatica).toBe(true);
        expect(c.pix.chave).toBe('outra@mentira');
        expect(c.pix.simulador_url).toBe(`https://api.feirinha.teste/pix-simulador/pagar/${c.pix.txid}`);
        expect(c.pix.copia_cola).toBe(c.pix.simulador_url);
        expect(BancoSimulador.cob(c.pix.txid)).toMatchObject({ status: 'ATIVA', valor: { original: '25.00' }, chave: 'outra@mentira' });

        const pagina = await request(app).get(`/pix-simulador/pagar/${c.pix.txid}`).expect(200);
        expect(pagina.text).toContain('Banco de Mentira');
        expect(pagina.text).toContain('R$');
        expect(pagina.text).toContain('Pagar com biometria');
        await request(app).get('/pix-simulador/pagar/naoexiste').expect(404);

        const pago = await request(app).post(`/pix-simulador/pagar/${c.pix.txid}`).send({}).expect(200);
        expect(pago.body.ok).toBe(true);
        expect(pago.body.e2e).toMatch(/^E[0-9A-F]{31}$/);
        // O webhook foi entregue em processo e a reconsulta no banco de mentira disse CONCLUIDA.
        const compra = await prisma.compra.findUniqueOrThrow({ where: { id: c.id } });
        expect(compra.status).toBe('pago');
        const pag = await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c.id } });
        expect(pag.pix_status).toBe('paid');
        expect(pag.end_to_end_id).toBe(pago.body.e2e);
        expect((pag.last_webhook_payload as any)?.origem).toBe('banco_webhook');
        // Pagar de novo não faz nada; a página passa a dizer que já foi paga.
        await request(app).post(`/pix-simulador/pagar/${c.pix.txid}`).send({}).expect(400);
        expect((await request(app).get(`/pix-simulador/pagar/${c.pix.txid}`).expect(200)).text).toContain('já foi paga');
    });

    it('em produção o simulador não responde e uma conta "simulador" ativa é ignorada no checkout', async () => {
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            await request(app).get('/pix-simulador/pagar/abcdefghijklmnopqrstuvwxyz1234').expect(404);
            const conta = await ContaBancariaApiService.contaAtivaDoFavorecido({ usuarioId: outra.id });
            expect(conta).toBeNull();
            await request(app).post('/auth/conta-bancaria/ativar').set(auth(tokenOutra)).send({ senha: SENHA }).expect(400);
        } finally { process.env.NODE_ENV = antes; }
    });
});
