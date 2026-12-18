import { describe, it, expect, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SecureSessionService, computeDeviceFingerprint, generateBindingFingerprint } from '../../src/services/auth/sessionServiceSecure';
import { DeviceDetailService } from '../../src/services/security/deviceDetailService';
import { DeviceSecurityService } from '../../src/services/security/deviceSecurityService';
import { DeviceUnificacaoService, COLUNAS_DE_APARELHO } from '../../src/services/security/deviceUnificacaoService';
import { SuspiciousActivityAutoActionService } from '../../src/services/security/suspiciousActivityAutoActionService';
import { fingerprintDoPedido } from '../../src/services/auth/sessionServiceSecure';
import { checkSecurityRestrictions } from '../../src/middleware/securityCheck';
import { AttackPatternDetector } from '../../src/services/security/threatDetection/detectors/AttackPatternDetector';

/**
 * Identificador do aparelho (2026-11-28): tipo do navegador + sistema, tipo de
 * aparelho, tela sem orientação e cor. Fica de fora a versão do navegador.
 *  • atualizar o navegador ou virar o celular não cria aparelho novo;
 *  • outro navegador, outro sistema ou outra tela são outro aparelho;
 *  • a linha guarda o navegador visto por último;
 *  • dois aparelhos iguais têm o mesmo identificador — por isso o sistema não
 *    proíbe sozinho, para todo mundo, um identificador usado por outras contas;
 *  • o histórico gravado pela regra antiga é unificado sem perder nada.
 */
const CHROME = (v: number) => `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Mobile Safari/537.36`;
const FIREFOX = 'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0';
/** Tela que não se repete entre execuções: isola as linhas deste teste. */
const semente = 3000 + Math.floor(Math.random() * 6000);
const TELA = `${semente}x${semente * 2}`;
const cel = (ua: string, tela = TELA) => ({ userAgent: ua, deviceType: 'mobile', screenResolution: tela, screenColorDepth: 24 });

const usuarios: string[] = [];
const aparelhos = new Set<string>();
async function conta(label: string) {
    const u = await prisma.usuario.create({ data: { email: `test-idap-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true } });
    usuarios.push(u.id);
    return u.id;
}

afterAll(async () => {
    const ids = [...aparelhos];
    await prisma.autoActionLog.deleteMany({ where: { device_detail_id: { in: ids } } });
    await prisma.suspiciousActivityLog.deleteMany({ where: { device_detail_id: { in: ids } } });
    await prisma.forbiddenDevice.deleteMany({ where: { device_detail_id: { in: ids } } });
    await prisma.usuarioTrustedDevice.deleteMany({ where: { device_detail_id: { in: ids } } });
    await prisma.userActivityLog.deleteMany({ where: { usuario_id: { in: usuarios } } });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: usuarios } } });
    await prisma.sessao.deleteMany({ where: { usuario_id: { in: usuarios } } });
    await prisma.loginAttempt.deleteMany({ where: { device_detail_id: { in: ids } } });
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: usuarios } } });
    await prisma.usuarioAparelhoConhecido.deleteMany({ where: { usuario_id: { in: usuarios } } });
    await prisma.deviceDetail.deleteMany({ where: { id: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: usuarios } } });
});

describe('Identificador do aparelho — o que entra e o que fica de fora', () => {
    // 2026-12-18: notebook com monitor externo — a tela muda (1920x1080 ↔ 2560x1080)
    // e a sessão caía com alerta de "outro aparelho". Na amarra da sessão, no computador,
    // a tela saiu da conta; o identificador do aparelho continua olhando a tela.
    it('no computador, ligar ou desligar o monitor externo não muda a amarra da sessão', () => {
        const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36';
        const pc = (tela: string | null, tipo: string | undefined = 'desktop') => ({ userAgent: LINUX, deviceType: tipo, screenResolution: tela, screenColorDepth: 24 });
        const noNotebook = generateBindingFingerprint(pc('1920x1080'));
        expect(generateBindingFingerprint(pc('2560x1080'))).toBe(noNotebook);
        expect(computeDeviceFingerprint(pc('2560x1080'))).not.toBe(computeDeviceFingerprint(pc('1920x1080')));
        // O resto continua amarrado: outro navegador, outro sistema ou um celular não passam.
        expect(generateBindingFingerprint({ ...pc('1920x1080'), userAgent: LINUX.replace('Chrome/155.0.0.0 Safari/537.36', 'Firefox/131.0') })).not.toBe(noNotebook);
        expect(generateBindingFingerprint({ ...pc('1920x1080'), userAgent: LINUX.replace('X11; Linux x86_64', 'Windows NT 10.0; Win64; x64') })).not.toBe(noNotebook);
        expect(generateBindingFingerprint(cel(CHROME(155)))).not.toBe(noNotebook);
        expect(generateBindingFingerprint({ ...pc('1920x1080'), screenColorDepth: 30 })).not.toBe(noNotebook);
    });
    it('no celular e no tablet a tela continua valendo', () => {
        expect(generateBindingFingerprint(cel(CHROME(130), '360x800'))).not.toBe(generateBindingFingerprint(cel(CHROME(130), '412x915')));
        const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
        const tab = (tela: string) => ({ userAgent: IPAD, deviceType: 'tablet', screenResolution: tela, screenColorDepth: 24 });
        expect(generateBindingFingerprint(tab('768x1024'))).not.toBe(generateBindingFingerprint(tab('834x1194')));
    });
    it('atualizar o navegador ou virar o celular dá o mesmo identificador', () => {
        const base = computeDeviceFingerprint(cel(CHROME(130)));
        expect(base).toBeTruthy();
        expect(computeDeviceFingerprint(cel(CHROME(131)))).toBe(base);
        expect(computeDeviceFingerprint(cel(CHROME(142), `${semente * 2}x${semente}`))).toBe(base);
        // Quem chama sem o tipo de aparelho chega ao mesmo resultado (deduzido do User-Agent).
        expect(computeDeviceFingerprint({ ...cel(CHROME(130)), deviceType: undefined })).toBe(base);
    });

    it('outro navegador, outro sistema, outra tela ou outra cor são outro aparelho', () => {
        const base = computeDeviceFingerprint(cel(CHROME(130)));
        expect(computeDeviceFingerprint(cel(FIREFOX))).not.toBe(base);
        expect(computeDeviceFingerprint(cel(CHROME(130).replace('Linux; Android 10; K', 'Windows NT 10.0; Win64; x64')))).not.toBe(base);
        expect(computeDeviceFingerprint(cel(CHROME(130), '412x915'))).not.toBe(base);
        expect(computeDeviceFingerprint({ ...cel(CHROME(130)), screenColorDepth: 30 })).not.toBe(base);
    });

    it('a mesma conta em duas versões do navegador fica num aparelho só, que guarda a versão vista por último', async () => {
        const u = await conta('versoes');
        const a = await SecureSessionService.createSession(u, cel(CHROME(130)) as any);
        const b = await SecureSessionService.createSession(u, cel(CHROME(131), `${semente * 2}x${semente}`) as any);
        aparelhos.add(a.deviceDetailId); aparelhos.add(b.deviceDetailId);
        expect(b.deviceDetailId).toBe(a.deviceDetailId);
        const linha = await prisma.deviceDetail.findUnique({ where: { id: a.deviceDetailId } });
        expect(linha!.user_agent).toContain('Chrome/131');
        // A sessão aberta na versão antiga continua válida depois da atualização.
        const v = await SecureSessionService.validateSession(a.sessionToken, cel(CHROME(131)) as any);
        expect(v.valid).toBe(true);
    });
});

describe('Identificador compartilhado — o bloqueio geral não é aplicado às cegas', () => {
    it('conta quantas contas usam o identificador; o sistema só proíbe sozinho quando ninguém mais usa', async () => {
        const [atacante, vizinha] = await Promise.all([conta('atacante'), conta('vizinha')]);
        const tela = `${semente + 1}x${(semente + 1) * 2}`;
        const sa = await SecureSessionService.createSession(atacante, cel(CHROME(130), tela) as any);
        aparelhos.add(sa.deviceDetailId);
        expect(await DeviceSecurityService.contasQueUsam(sa.deviceDetailId)).toBe(1);
        expect(await DeviceSecurityService.contasQueUsam(sa.deviceDetailId, atacante)).toBe(0);

        const sv = await SecureSessionService.createSession(vizinha, cel(CHROME(128), tela) as any);
        expect(sv.deviceDetailId).toBe(sa.deviceDetailId);
        expect(await DeviceSecurityService.contasQueUsam(sa.deviceDetailId, atacante)).toBe(1);

        const suspeita = async () => (await prisma.suspiciousActivityLog.create({
            data: { device_detail_id: sa.deviceDetailId, risk_score: 10, reason: 'credential_stuffing', auto_action_taken: 'device_blacklisted' },
        })).id;
        const acao = async () => SuspiciousActivityAutoActionService.executeAutoAction({
            suspiciousActivityId: await suspeita(), deviceDetailId: sa.deviceDetailId, usuarioId: atacante,
            ipAddress: '203.0.113.7', riskScore: 10, reason: 'credential_stuffing', action: 'device_blacklisted',
        });

        // Outra conta usa o mesmo identificador: não proíbe para todo mundo; cai só a sessão da conta envolvida.
        const r1 = await acao();
        expect(r1.details.deviceBlacklisted).toBe(false);
        expect(await DeviceSecurityService.isDeviceGloballyForbidden(sa.deviceDetailId)).toBe(false);
        expect((await prisma.sessao.findUnique({ where: { id: sa.sessionId } }))!.revoked).toBe(true);
        expect((await prisma.sessao.findUnique({ where: { id: sv.sessionId } }))!.revoked).toBe(false);

        // Sem mais ninguém no identificador, a proibição automática volta a valer.
        await prisma.sessaoDetail.deleteMany({ where: { usuario_id: vizinha } });
        await prisma.sessao.deleteMany({ where: { usuario_id: vizinha } });
        const r2 = await acao();
        expect(r2.details.deviceBlacklisted).toBe(true);
        expect(await DeviceSecurityService.isDeviceGloballyForbidden(sa.deviceDetailId)).toBe(true);
    });
});

// Até 2026-11-28 os middlewares de segurança nunca achavam o aparelho: liam os
// dados em snake_case (o cálculo lê camelCase, dava nulo) e ainda aplicavam um
// segundo resumo antes de buscar. O limite de 15 minutos por aparelho nunca
// barrava ninguém.
describe('Limite de tentativas por aparelho — volta a funcionar, sem cair sobre quem só tem um aparelho igual', () => {
    const cabecalho = (ua: string, tela: string) => JSON.stringify({ user_agent: ua, device_type: 'mobile', screen_resolution: tela, screen_color_depth: 24, pixel_ratio: 2 });
    async function bater(ua: string, tela: string, ip: string) {
        const req: any = { headers: { 'user-agent': ua, 'x-device-info': cabecalho(ua, tela) }, body: {}, ip, socket: { remoteAddress: ip }, connection: { remoteAddress: ip } };
        const res: any = { codigo: 200, corpo: null as any, status(c: number) { this.codigo = c; return this; }, json(b: any) { this.corpo = b; return this; } };
        let passou = false;
        await checkSecurityRestrictions(req, res, () => { passou = true; });
        return { passou, codigo: res.codigo };
    }

    it('os dados lidos da requisição chegam ao mesmo identificador do login', () => {
        const doLogin = computeDeviceFingerprint(cel(CHROME(130)));
        expect(fingerprintDoPedido({ user_agent: CHROME(131), device_type: 'mobile', screen_resolution: TELA, screen_color_depth: 24 })).toBe(doLogin);
        expect(fingerprintDoPedido({ user_agent: CHROME(131), device_type: 'unknown', screen_resolution: TELA, screen_color_depth: 24 })).toBe(doLogin);
        expect(fingerprintDoPedido({ user_agent: 'unknown', device_type: 'unknown' })).toBeNull();
        expect(fingerprintDoPedido(null)).toBeNull();
    });

    it('identificador de uma conta só: o aparelho espera 15 minutos; compartilhado, espera só quem vem da rede do ataque', async () => {
        const [sozinha, vizinha] = await Promise.all([conta('limite'), conta('limite-vizinha')]);
        const tela = `${semente + 3}x${(semente + 3) * 2}`;
        const s = await SecureSessionService.createSession(sozinha, cel(CHROME(130), tela) as any);
        aparelhos.add(s.deviceDetailId);

        expect(await bater(CHROME(131), tela, '198.51.100.21')).toMatchObject({ passou: true });

        const suspeita = await prisma.suspiciousActivityLog.create({
            data: { device_detail_id: s.deviceDetailId, risk_score: 7, reason: '2fa_bypass_attempt', auto_action_taken: 'rate_limited' },
        });
        const r = await SuspiciousActivityAutoActionService.executeAutoAction({
            suspiciousActivityId: suspeita.id, deviceDetailId: s.deviceDetailId, usuarioId: sozinha,
            ipAddress: '198.51.100.21', riskScore: 7, reason: '2fa_bypass_attempt', action: 'rate_limited',
        });
        expect(r.executed).toBe(true);

        // A busca acha o aparelho (em outra versão do navegador) e o limite vale.
        expect(await bater(CHROME(132), tela, '198.51.100.21')).toMatchObject({ passou: false, codigo: 429 });
        // Outro tipo de aparelho não é segurado.
        expect(await bater(FIREFOX, tela, '198.51.100.21')).toMatchObject({ passou: true });

        // De uma conta só, a espera vale de qualquer rede.
        expect(await bater(CHROME(132), tela, '203.0.113.50')).toMatchObject({ passou: false, codigo: 429 });

        // Outra conta passa a usar o mesmo identificador: a espera fica só para a
        // faixa estreita de onde partiu o ataque (198.51.100.x) — a mesma
        // operadora, em outra faixa, já não espera.
        await SecureSessionService.createSession(vizinha, cel(CHROME(129), tela) as any);
        expect(await bater(CHROME(132), tela, '198.51.100.22')).toMatchObject({ passou: false, codigo: 429 });
        expect(await bater(CHROME(132), tela, '198.51.7.7')).toMatchObject({ passou: true });
        expect(await bater(CHROME(132), tela, '203.0.113.50')).toMatchObject({ passou: true });
    });

    it('a tentativa de login guarda o IP e a faixa de rede', async () => {
        const { LoginAttemptService } = await import('../../src/services/auth/loginAttemptService');
        const u = await conta('tentativa');
        const s = await SecureSessionService.createSession(u, cel(CHROME(130), `${semente + 5}x${(semente + 5) * 2}`) as any);
        aparelhos.add(s.deviceDetailId);
        const v4 = await LoginAttemptService.recordLoginAttempt({ usuario_id: u, email: 'x@example.com', success: false, failure_reason: 'invalid_password', device_detail_id: s.deviceDetailId, ip_address: '198.51.100.77' });
        const v6 = await LoginAttemptService.recordLoginAttempt({ usuario_id: u, email: 'x@example.com', success: false, failure_reason: 'invalid_password', device_detail_id: s.deviceDetailId, logContext: { ipAddress: '2804:41b0:1234::9' } });
        const sem = await LoginAttemptService.recordLoginAttempt({ usuario_id: u, email: 'x@example.com', success: false, failure_reason: 'invalid_password', device_detail_id: s.deviceDetailId });
        const linhas = await prisma.loginAttempt.findMany({ where: { id: { in: [v4.id, v6.id, sem.id] } }, orderBy: { attempt_time: 'asc' }, select: { ip_address: true, ip_faixa: true } });
        expect(linhas).toEqual([
            { ip_address: '198.51.100.77', ip_faixa: '198.51.100' },
            { ip_address: '2804:41b0:1234::9', ip_faixa: '2804:41b0:1234' },
            { ip_address: null, ip_faixa: null },
        ]);
    });

    it('sondagem de contas: num identificador de uma conta só conta tudo; num compartilhado, só o que veio da mesma rede', async () => {
        const [dona, outra] = await Promise.all([conta('sonda'), conta('sonda-outra')]);
        const tela = `${semente + 4}x${(semente + 4) * 2}`;
        const s = await SecureSessionService.createSession(dona, cel(CHROME(130), tela) as any);
        aparelhos.add(s.deviceDetailId);
        const sondar = async (n: number, ip: string, marca: string) => {
            for (let i = 0; i < n; i++) {
                await prisma.loginAttempt.create({
                    data: { usuario_id: null, device_detail_id: s.deviceDetailId, email: `nao-existe-${semente}-${marca}-${i}@example.com`, success: false, failure_reason: 'user_not_found', ip_address: ip, ip_faixa: ip.split('.').slice(0, 3).join('.') },
                });
            }
        };
        // Três erros de uma rede e três de outra: seis no mesmo identificador.
        await sondar(3, '198.51.100.30', 'a');
        await sondar(3, '203.0.113.40', 'b');
        const daRedeA = { deviceDetailId: s.deviceDetailId, ipAddress: '198.51.100.31' } as any;
        const daRedeB = { deviceDetailId: s.deviceDetailId, ipAddress: '203.0.113.41' } as any;

        // Identificador de uma conta só: as seis contam juntas.
        expect((await AttackPatternDetector.detect(daRedeA)).threatDetected).toBe(true);

        // Outra conta passa a usar o mesmo identificador: cada rede tem só três, ninguém é acusado.
        await SecureSessionService.createSession(outra, cel(CHROME(128), tela) as any);
        expect((await AttackPatternDetector.detect(daRedeA)).threatDetected).toBe(false);
        expect((await AttackPatternDetector.detect(daRedeB)).threatDetected).toBe(false);
        // Sem IP conhecido não há como contar com segurança.
        expect((await AttackPatternDetector.detect({ deviceDetailId: s.deviceDetailId } as any)).threatDetected).toBe(false);

        // A rede A continua sondando e passa do limite sozinha: ela é detectada, a rede B não.
        await sondar(3, '198.51.100.200', 'c');
        expect((await AttackPatternDetector.detect(daRedeA)).threatDetected).toBe(true);
        expect((await AttackPatternDetector.detect(daRedeB)).threatDetected).toBe(false);
    });
});

// 2026-11-28: em CGNAT vários clientes saem pelo mesmo IPv4; a porta de origem
// é o que os distingue. Só registro — nenhuma regra usa a porta.
describe('Porta de origem do IPv4', () => {
    const pedido = (ip: string, socketIp: string, socketPorta: number, headers: Record<string, string> = {}) =>
        ({ ip, headers, socket: { remoteAddress: socketIp, remotePort: socketPorta } }) as any;

    it('conexão direta: a porta do socket; IPv6 não guarda porta', async () => {
        const { getClientPort } = await import('../../src/utils/getClientIP');
        expect(getClientPort(pedido('198.51.100.5', '198.51.100.5', 51432))).toBe(51432);
        expect(getClientPort(pedido('198.51.100.5', '::ffff:198.51.100.5', 40001))).toBe(40001);
        expect(getClientPort(pedido('2804:41b0::9', '2804:41b0::9', 51432))).toBeNull();
        // Conexão direta ignora o cabeçalho: quem conecta sem proxy não escolhe a própria porta.
        expect(getClientPort(pedido('198.51.100.5', '198.51.100.5', 51432, { 'x-client-port': '1' }))).toBe(51432);
    });

    it('atrás de proxy confiável: vale o cabeçalho do proxy, nunca a porta do socket (que é a do proxy)', async () => {
        const { getClientPort } = await import('../../src/utils/getClientIP');
        expect(getClientPort(pedido('198.51.100.5', '172.18.0.3', 38000, { 'x-client-port': '51432' }))).toBe(51432);
        expect(getClientPort(pedido('198.51.100.5', '172.18.0.3', 38000))).toBeNull();
        for (const ruim of ['0', '70000', 'abc', '-5', '']) {
            expect(getClientPort(pedido('198.51.100.5', '172.18.0.3', 38000, { 'x-client-port': ruim }))).toBeNull();
        }
        const antes = process.env.CLIENT_PORT_HEADER;
        process.env.CLIENT_PORT_HEADER = 'X-Porta-Do-Cliente';
        try { expect(getClientPort(pedido('198.51.100.5', '172.18.0.3', 38000, { 'x-porta-do-cliente': '51999' }))).toBe(51999); }
        finally { if (antes === undefined) delete process.env.CLIENT_PORT_HEADER; else process.env.CLIENT_PORT_HEADER = antes; }
    });

    it('a porta fica gravada na tentativa de login e no registro de atividade', async () => {
        const { LoginAttemptService } = await import('../../src/services/auth/loginAttemptService');
        const { default: ActivityLogService } = await import('../../src/services/security/activityLogService');
        const u = await conta('porta');
        const t = await LoginAttemptService.recordLoginAttempt({ usuario_id: u, email: 'p@example.com', success: false, failure_reason: 'Invalid password', ip_address: '198.51.100.5', porta_origem: 51432 });
        expect((await prisma.loginAttempt.findUnique({ where: { id: t.id }, select: { porta_origem: true } }))!.porta_origem).toBe(51432);
        const l: any = await ActivityLogService.logActivity({ usuarioId: u, ipAddress: '198.51.100.5', portaOrigem: 51432, httpMethod: 'GET', endpoint: '/teste-porta', statusCode: 200 });
        expect((await prisma.userActivityLog.findUnique({ where: { id: l.id }, select: { porta_origem: true } }))!.porta_origem).toBe(51432);
    });
});

describe('Faixa estreita de rede', () => {
    it('IPv4 pelo /24, IPv6 pelo /48 (com os zeros de "::"), rede interna como local', async () => {
        const { faixaEstreita } = await import('../../src/utils/faixaDeRede');
        expect(faixaEstreita('198.51.100.77')).toBe('198.51.100');
        expect(faixaEstreita('::ffff:198.51.100.77')).toBe('198.51.100');
        expect(faixaEstreita('2804:41B0:0abc:12:3::9')).toBe('2804:41b0:abc');
        expect(faixaEstreita('2804:41b0::9')).toBe('2804:41b0:0');
        expect(faixaEstreita('192.168.0.12')).toBe('local');
        expect(faixaEstreita('::1')).toBe('local');
    });
});

describe('Unificação do histórico gravado pela regra antiga', () => {
    it('a lista de colunas que apontam para o aparelho bate com o banco', async () => {
        const fks = await prisma.$queryRaw<{ tabela: string; coluna: string }[]>`
            SELECT c.conrelid::regclass::text AS tabela, a.attname::text AS coluna
            FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
            WHERE c.confrelid = 'device_detail'::regclass AND c.contype = 'f'`;
        const doBanco = fks.map((f) => `${f.tabela.replace(/"/g, '')}.${f.coluna}`).sort();
        expect(COLUNAS_DE_APARELHO.map(([t, c]) => `${t}.${c}`).sort()).toEqual(doBanco);
    });

    it('linhas do mesmo aparelho viram uma: sessões, atividade e confiança seguem para a que fica', async () => {
        const u = await conta('historico');
        const tela = `${semente + 2}x${(semente + 2) * 2}`;
        // Três linhas como a regra antiga gravava: uma por versão do navegador (e uma deitada).
        const antigas = [];
        for (const [i, [ua, res]] of ([[CHROME(128), tela], [CHROME(129), tela], [CHROME(130), `${(semente + 2) * 2}x${semente + 2}`]] as const).entries()) {
            antigas.push(await prisma.deviceDetail.create({
                data: {
                    fingerprint_hash: `regra-antiga-${semente}-${i}`, user_agent: ua, device_type: 'mobile',
                    screen_resolution: res, screen_color_depth: 24, created_at: new Date(Date.now() - (10 - i) * 86400_000),
                },
            }));
        }
        antigas.forEach((a) => aparelhos.add(a.id));
        // Outro navegador no mesmo celular: NÃO entra na unificação.
        const outro = await prisma.deviceDetail.create({
            data: { fingerprint_hash: `regra-antiga-${semente}-ff`, user_agent: FIREFOX, device_type: 'mobile', screen_resolution: tela, screen_color_depth: 24 },
        });
        aparelhos.add(outro.id);

        const log = await prisma.userActivityLog.create({ data: { usuario_id: u, device_detail_id: antigas[1].id, endpoint: '/teste' } });
        const confianca = await prisma.usuarioTrustedDevice.create({ data: { usuario_id: u, device_detail_id: antigas[2].id } });
        const proibido = await prisma.forbiddenDevice.create({ data: { device_detail_id: antigas[2].id } });
        const ids = [...antigas.map((a) => a.id), outro.id];

        // Simulação: conta, não grava.
        const simulado = await DeviceUnificacaoService.unificar({ aplicar: false, ids });
        expect(simulado).toMatchObject({ linhas_antes: 4, linhas_depois: 2, unificadas: 2, aplicado: false });
        expect(await prisma.deviceDetail.count({ where: { id: { in: ids } } })).toBe(4);

        const r = await DeviceUnificacaoService.unificar({ aplicar: true, ids });
        expect(r).toMatchObject({ linhas_antes: 4, linhas_depois: 2, unificadas: 2, recalculadas: 1, aplicado: true });

        const ficou = await prisma.deviceDetail.findUnique({ where: { id: antigas[0].id } });
        expect(ficou!.fingerprint_hash).toBe(computeDeviceFingerprint(cel(CHROME(130), tela)));
        expect(ficou!.user_agent).toContain('Chrome/130');
        expect(await prisma.deviceDetail.count({ where: { id: { in: [antigas[1].id, antigas[2].id] } } })).toBe(0);
        expect((await prisma.userActivityLog.findUnique({ where: { id: log.id } }))!.device_detail_id).toBe(antigas[0].id);
        expect((await prisma.usuarioTrustedDevice.findUnique({ where: { id: confianca.id } }))!.device_detail_id).toBe(antigas[0].id);
        expect((await prisma.forbiddenDevice.findUnique({ where: { id: proibido.id } }))!.device_detail_id).toBe(antigas[0].id);
        expect((await prisma.deviceDetail.findUnique({ where: { id: outro.id } }))!.fingerprint_hash).toBe(computeDeviceFingerprint(cel(FIREFOX, tela)));

        // Um login novo, em qualquer versão, cai na linha que ficou.
        const s = await SecureSessionService.createSession(u, cel(CHROME(133), tela) as any);
        expect(s.deviceDetailId).toBe(antigas[0].id);

        // Rodar de novo não muda nada.
        expect(await DeviceUnificacaoService.unificar({ aplicar: true, ids: [antigas[0].id, outro.id] })).toMatchObject({ unificadas: 0, recalculadas: 0 });
    });
});
