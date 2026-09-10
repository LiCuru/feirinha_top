import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { IpLocalidadeService } from '../../src/services/security/ipLocalidadeService';

/**
 * Localidade de IP para os alertas: privado/LAN sem rede; público só consulta
 * fora quando IP_GEO_LOOKUP=ip-api (aqui desligado — sem rede nos testes).
 */
describe('IpLocalidadeService', () => {
    const env = process.env.IP_GEO_LOOKUP;
    beforeEach(() => { delete process.env.IP_GEO_LOOKUP; IpLocalidadeService._limparCache(); });
    afterEach(() => { if (env !== undefined) process.env.IP_GEO_LOOKUP = env; });

    it('reconhece IP privado, loopback e Docker sem consultar nada', async () => {
        expect(await IpLocalidadeService.localidadeDoIP('172.26.0.1')).toBe('rede privada (LAN/Docker)');
        expect(await IpLocalidadeService.localidadeDoIP('192.168.2.25')).toBe('rede privada (LAN/Docker)');
        expect(await IpLocalidadeService.localidadeDoIP('10.8.0.2')).toBe('rede privada (LAN/Docker)');
        expect(await IpLocalidadeService.localidadeDoIP('127.0.0.1')).toBe('localhost');
        expect(await IpLocalidadeService.localidadeDoIP('::1')).toBe('localhost');
        expect(await IpLocalidadeService.localidadeDoIP('::ffff:192.168.0.9')).toBe('rede privada (LAN/Docker)');
        // 172.32.x não é privado (a faixa é 172.16–172.31).
        expect(IpLocalidadeService.localidadeSincrona('172.32.0.1')).toBeNull();
    });

    it('com a consulta desligada, IP público cai no prefixo aproximado (ou nada)', async () => {
        expect(IpLocalidadeService.lookupLigado()).toBe(false);
        expect(await IpLocalidadeService.localidadeDoIP('177.10.10.10')).toBe('São Paulo, BR');
        expect(await IpLocalidadeService.localidadeDoIP('191.5.160.132')).toBeNull();
        expect(await IpLocalidadeService.localidadeDoIP(null)).toBeNull();
    });
});
