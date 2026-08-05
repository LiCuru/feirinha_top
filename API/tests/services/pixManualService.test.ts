import { describe, it, expect, afterEach } from '@jest/globals';
import { PixManualService } from '../../src/services/marketplace/pixManualService';

// ── About this suite ─────────────────────────────────────────────────────────
// BR Code Pix estático do modo manual (PAGAMENTO_MANUAL). Puro — sem DB, sem
// rede. Valida a estrutura EMV (TLV navegável), o CRC16-CCITT do campo 63 e a
// sanitização dos campos de texto — um BR Code malformado falharia no app do
// banco do comprador, longe de qualquer stack trace nosso.

/** Percorre o TLV do payload e devolve um mapa id → valor (nível raiz). */
function parseTlv(payload: string): Map<string, string> {
    const out = new Map<string, string>();
    let i = 0;
    while (i < payload.length) {
        const id = payload.slice(i, i + 2);
        const len = Number(payload.slice(i + 2, i + 4));
        out.set(id, payload.slice(i + 4, i + 4 + len));
        i += 4 + len;
    }
    return out;
}

/** Reimplementação independente do CRC16-CCITT para conferir o campo 63. */
function crc16Ref(s: string): string {
    let crc = 0xffff;
    for (let i = 0; i < s.length; i++) {
        crc ^= s.charCodeAt(i) << 8;
        for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}

describe('PixManualService.montarCopiaCola', () => {
    it('monta um payload EMV navegável com os campos obrigatórios', () => {
        const code = PixManualService.montarCopiaCola({
            chave: 'maria@example.com',
            valor: 123.45,
            nome: 'Maria da Silva',
            ref: 'PEDIDO123',
        });
        const tlv = parseTlv(code);
        expect(tlv.get('00')).toBe('01');
        expect(tlv.get('01')).toBe('11'); // estático
        expect(tlv.get('52')).toBe('0000');
        expect(tlv.get('53')).toBe('986');
        expect(tlv.get('54')).toBe('123.45');
        expect(tlv.get('58')).toBe('BR');
        // Conta: GUI do Pix + a chave, aninhados no campo 26.
        const conta = parseTlv(tlv.get('26')!);
        expect(conta.get('00')).toBe('br.gov.bcb.pix');
        expect(conta.get('01')).toBe('maria@example.com');
        // Referência (62-05) — casa comprovante × pedido no extrato.
        expect(parseTlv(tlv.get('62')!).get('05')).toBe('PEDIDO123');
    });

    it('fecha o CRC16 do campo 63', () => {
        const code = PixManualService.montarCopiaCola({ chave: '+5543999998888', valor: 10, ref: 'abc' });
        expect(code.slice(-8, -4)).toBe('6304');
        expect(code.slice(-4)).toBe(crc16Ref(code.slice(0, -4)));
    });

    it('sanitiza nome (acentos/limite EMV) e cai no fallback quando vazio', () => {
        const comNome = PixManualService.montarCopiaCola({
            chave: 'k', valor: 1, nome: 'João & Cia Çãõ com um nome exageradamente longo',
        });
        const nome = parseTlv(comNome).get('59')!;
        expect(nome.length).toBeLessThanOrEqual(25);
        expect(nome).toMatch(/^[A-Za-z0-9 .-]+$/);
        expect(nome.startsWith('Joao')).toBe(true);

        const semNome = PixManualService.montarCopiaCola({ chave: 'k', valor: 1, nome: '♥♥♥' });
        expect(parseTlv(semNome).get('59')).toBe('FEIRINHA DA ESQUINA');
    });

    it('ref inválida/vazia vira "***" (BR Code estático padrão)', () => {
        const code = PixManualService.montarCopiaCola({ chave: 'k', valor: 1 });
        expect(parseTlv(parseTlv(code).get('62')!).get('05')).toBe('***');
    });
});

describe('PixManualService.criarCobranca', () => {
    it('devolve a mesma forma da cobrança Efí, com txid embutido como ref', () => {
        const c = PixManualService.criarCobranca({ valorCentavos: 2550, chave: 'maria@example.com', nome: 'Maria' });
        expect(c.txid).toMatch(/^[A-Za-z0-9]{26,35}$/);
        expect(c.expiracaoSegundos).toBe(24 * 3600);
        const tlv = parseTlv(c.pixCopiaCola);
        expect(tlv.get('54')).toBe('25.50');
        expect(parseTlv(tlv.get('62')!).get('05')).toBe(c.txid.slice(0, 25));
    });
});

describe('PixManualService.isEnabled', () => {
    const original = process.env.PAGAMENTO_MANUAL;
    afterEach(() => {
        if (original === undefined) delete process.env.PAGAMENTO_MANUAL;
        else process.env.PAGAMENTO_MANUAL = original;
    });

    it('liga só com PAGAMENTO_MANUAL=true', () => {
        process.env.PAGAMENTO_MANUAL = 'true';
        expect(PixManualService.isEnabled()).toBe(true);
        process.env.PAGAMENTO_MANUAL = 'false';
        expect(PixManualService.isEnabled()).toBe(false);
        delete process.env.PAGAMENTO_MANUAL;
        expect(PixManualService.isEnabled()).toBe(false);
    });
});
