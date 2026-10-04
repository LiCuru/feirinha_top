import { describe, it, expect } from '@jest/globals';
import { vencimentoDe, validarCiclo, descreverCiclo, proximoVencimento, diasDesde, formatarDataSP } from '../../src/utils/repasseCiclo';

// D53 — o dia do repasse: a conta do vencimento é pura e vive em São Paulo
// (UTC-3 fixo). Datas abaixo em UTC; 03:00Z = meia-noite em SP.
const SP = (iso: string) => new Date(iso);

describe('repasseCiclo — vencimento a partir da liberação', () => {
    it('semanal: a primeira sexta no dia da liberação ou depois', () => {
        const sexta = { repasse_ciclo: 'semanal', repasse_dia: 5 };
        // Quarta 2026-10-07 10:00 SP → sexta 2026-10-09 00:00 SP (03:00Z).
        expect(vencimentoDe(SP('2026-10-07T13:00:00Z'), sexta).toISOString()).toBe('2026-10-09T03:00:00.000Z');
        // Sexta 2026-10-09 23:30 SP (= 02:30Z do dia 10) → a própria sexta.
        expect(vencimentoDe(SP('2026-10-10T02:30:00Z'), sexta).toISOString()).toBe('2026-10-09T03:00:00.000Z');
        // Sábado 2026-10-10 SP → sexta seguinte, 16/10.
        expect(vencimentoDe(SP('2026-10-10T15:00:00Z'), sexta).toISOString()).toBe('2026-10-16T03:00:00.000Z');
    });

    it('mensal: o dia deste mês se ainda não passou, senão o do mês que vem (virada de ano inclusa)', () => {
        const dia10 = { repasse_ciclo: 'mensal', repasse_dia: 10 };
        expect(vencimentoDe(SP('2026-10-03T12:00:00Z'), dia10).toISOString()).toBe('2026-10-10T03:00:00.000Z');
        expect(vencimentoDe(SP('2026-10-10T12:00:00Z'), dia10).toISOString()).toBe('2026-10-10T03:00:00.000Z');
        expect(vencimentoDe(SP('2026-10-11T12:00:00Z'), dia10).toISOString()).toBe('2026-11-10T03:00:00.000Z');
        expect(vencimentoDe(SP('2026-12-20T12:00:00Z'), dia10).toISOString()).toBe('2027-01-10T03:00:00.000Z');
    });

    it('sem ciclo: vence na própria liberação (regra anterior a D53)', () => {
        const lib = SP('2026-10-07T13:00:00Z');
        expect(vencimentoDe(lib, null).getTime()).toBe(lib.getTime());
        expect(vencimentoDe(lib, { repasse_ciclo: null, repasse_dia: null }).getTime()).toBe(lib.getTime());
        expect(proximoVencimento(null)).toBeNull();
        expect(descreverCiclo(null)).toBeNull();
    });

    it('validarCiclo: pares válidos, mensagens legíveis para o resto', () => {
        expect(validarCiclo('semanal', 5)).toEqual({ repasse_ciclo: 'semanal', repasse_dia: 5 });
        expect(validarCiclo('mensal', '10')).toEqual({ repasse_ciclo: 'mensal', repasse_dia: 10 });
        expect(validarCiclo(null, null)).toEqual({ repasse_ciclo: null, repasse_dia: null });
        expect(() => validarCiclo('quinzenal', 1)).toThrow(/semanal ou mensal/);
        expect(() => validarCiclo('semanal', 7)).toThrow(/Dia da semana/);
        expect(() => validarCiclo('mensal', 31)).toThrow(/1 a 28/);
        expect(() => validarCiclo('mensal', null)).toThrow(/Informe o dia/);
        expect(() => validarCiclo(null, 3)).toThrow(/junto com o dia/);
    });

    it('descreverCiclo / diasDesde / formatarDataSP', () => {
        expect(descreverCiclo({ repasse_ciclo: 'semanal', repasse_dia: 5 })).toBe('toda sexta-feira');
        expect(descreverCiclo({ repasse_ciclo: 'mensal', repasse_dia: 10 })).toBe('todo dia 10');
        const agora = SP('2026-10-10T12:00:00Z');
        expect(diasDesde(SP('2026-10-08T12:00:00Z'), agora)).toBe(2);
        expect(diasDesde(SP('2026-10-12T12:00:00Z'), agora)).toBe(-2);
        expect(formatarDataSP(SP('2026-10-09T03:00:00Z'))).toBe('09/10/2026');
    });
});
