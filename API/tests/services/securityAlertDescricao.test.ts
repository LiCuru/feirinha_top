import { describe, it, expect, beforeEach } from '@jest/globals';
import { SecurityAlertService } from '../../src/services/security/securityAlertService';
import { IpLocalidadeService } from '../../src/services/security/ipLocalidadeService';

/**
 * Alerta de sessões simultâneas: a descrição traz IP + localidade + dispositivo
 * de CADA sessão aberta, e o detalhe da ameaça é extraído do JSON gravado
 * ({ count, threats: [{ reason, details }] }) — antes o modal lia o nível
 * errado e a tabela de sessões nunca aparecia.
 */
describe('SecurityAlertService — descrição de sessões simultâneas', () => {
    beforeEach(() => { delete process.env.IP_GEO_LOOKUP; IpLocalidadeService._limparCache(); });

    const bruto = {
        count: 1,
        threats: [{
            type: 'concurrent_session_anomaly', reason: 'concurrent_session_anomaly', riskScore: 7,
            details: {
                detected: true, activeSessions: 2, locations: ['191.5', '172.26'],
                sessoes: [
                    { id: 'a', ip: '191.5.160.132', localidade: 'Londrina/PR (BR)', dispositivo: 'mobile · Firefox · Android', atual: true },
                    { id: 'b', ip: '172.26.0.1', localidade: null, dispositivo: 'desktop · navegador', atual: false },
                ],
            },
        }],
    };

    it('extrai o detalhe da ameaça e completa a localidade que faltava (IP privado)', async () => {
        const det = await (SecurityAlertService as any).detalheDaAmeaca(bruto, 'concurrent_session_anomaly');
        expect(det.sessoes).toHaveLength(2);
        expect(det.sessoes[0].localidade).toBe('Londrina/PR (BR)');
        expect(det.sessoes[1].localidade).toBe('rede privada (LAN/Docker)');
        expect(det.locations).toEqual(['191.5', '172.26']);
    });

    it('descreve cada sessão com IP, localidade, dispositivo e a marca "atual"', async () => {
        const det = await (SecurityAlertService as any).detalheDaAmeaca(bruto, 'concurrent_session_anomaly');
        const txt = (SecurityAlertService as any).descreverAtividade('concurrent_session_anomaly', 'Maria Vendedora', '191.5.160.132', det);
        expect(txt).toBe(
            'Sessões simultâneas de Maria Vendedora — 2 abertas: '
            + '191.5.160.132 (Londrina/PR (BR) · mobile · Firefox · Android · atual); '
            + '172.26.0.1 (rede privada (LAN/Docker) · desktop · navegador)',
        );
    });

    it('outras razões mantêm a descrição curta; formato antigo (detalhe solto) também é lido', async () => {
        expect((SecurityAlertService as any).descreverAtividade('brute_force_attack', null, '1.2.3.4', null))
            .toBe('brute_force_attack de Usuário desconhecido (IP: 1.2.3.4)');
        const det = await (SecurityAlertService as any).detalheDaAmeaca({ detected: true, sessoes: [{ id: 'x', ip: '10.0.0.5', localidade: null }] }, 'concurrent_session_anomaly');
        expect(det.sessoes[0].localidade).toBe('rede privada (LAN/Docker)');
        expect(await (SecurityAlertService as any).detalheDaAmeaca(null, 'x')).toBeNull();
    });
});
