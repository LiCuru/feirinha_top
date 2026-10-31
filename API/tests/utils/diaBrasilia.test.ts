import { diaCalendario, diaEmBrasilia, janelaDeDias } from '../../src/utils/diaBrasilia';

/**
 * O recorte de período de Finanças conta dias no calendário do Brasil
 * (2026-10-27). O bug: `Date.parse('2026-10-27')` era a meia-noite UTC —
 * 21:00 do dia 26 aqui — e uma venda das 22:00 caía no dia seguinte.
 */
describe('diaBrasilia', () => {
    it('um instante às 22:00 do Brasil é do mesmo dia, não do seguinte', () => {
        // 22:00 de 26/10 em Brasília = 01:00Z de 27/10
        expect(diaEmBrasilia(new Date('2026-10-27T01:00:00.000Z'))).toBe('2026-10-26');
        expect(diaEmBrasilia(new Date('2026-10-27T03:00:00.000Z'))).toBe('2026-10-27');
    });

    it('data de calendário (@db.Date) é o dia escrito, sem fuso', () => {
        expect(diaCalendario(new Date('2026-10-27T00:00:00.000Z'))).toBe('2026-10-27');
    });

    it('janela inclusiva nas duas pontas, por tipo de data', () => {
        const j = janelaDeDias('2026-10-27', '2026-10-27');
        expect(j.contemInstante(new Date('2026-10-27T01:00:00.000Z'))).toBe(false); // 22:00 de 26/10
        expect(j.contemInstante(new Date('2026-10-27T03:00:00.000Z'))).toBe(true);  // 00:00 de 27/10
        expect(j.contemInstante(new Date('2026-10-28T02:59:59.999Z'))).toBe(true);  // 23:59 de 27/10
        expect(j.contemInstante(new Date('2026-10-28T03:00:00.000Z'))).toBe(false); // 00:00 de 28/10
        expect(j.contemCalendario(new Date('2026-10-27T00:00:00.000Z'))).toBe(true);
        expect(j.contemCalendario(new Date('2026-10-26T00:00:00.000Z'))).toBe(false);
    });

    it('ponta ausente ou mal formada fica aberta', () => {
        expect(janelaDeDias(null, null).contem('1999-01-01')).toBe(true);
        expect(janelaDeDias('2026-10-01', null).contem('2026-12-31')).toBe(true);
        expect(janelaDeDias('2026-10-01', null).contem('2026-09-30')).toBe(false);
        expect(janelaDeDias('lixo', '2026-10-05').contem('2026-10-05')).toBe(true);
        expect(janelaDeDias('lixo', '2026-10-05').contem('2026-10-06')).toBe(false);
    });
});
