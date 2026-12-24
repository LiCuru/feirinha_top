import { describe, it, expect } from '@jest/globals';
import { paraCentavos, deCentavos, reais, porcentoDe, ratear } from '../../src/utils/dinheiro';
import { itemLiquido, ratearReais } from '../../src/services/gasto/vendasDoResumo';

describe('dinheiro em centavos', () => {
    it('converte sem perder o centavo que o ponto flutuante esconde', () => {
        expect(paraCentavos(1.005)).toBe(101);      // 1.005 × 100 = 100.4999… na conta direta
        expect(paraCentavos(0.1 + 0.2)).toBe(30);
        expect(paraCentavos('12.34')).toBe(1234);
        expect(paraCentavos(null)).toBe(0);
        expect(paraCentavos(-1.005)).toBe(-101);
        expect(deCentavos(1234)).toBe(12.34);
        expect(reais(19.999)).toBe(20);
    });

    it('porcentagem arredonda ao centavo, meio para cima', () => {
        expect(porcentoDe(3000, 10)).toBe(300);
        expect(porcentoDe(1005, 10)).toBe(101);     // 100,5 centavos
        expect(porcentoDe(999, 12.5)).toBe(125);    // 124,875
        expect(porcentoDe(1000, 0)).toBe(0);
    });

    it('rateio: as partes sempre somam o total e a última leva o resíduo', () => {
        expect(ratear(1000, [1, 1, 1])).toEqual([333, 333, 334]);
        expect(ratear(2700, [1000, 2000])).toEqual([900, 1800]);
        expect(ratear(500, [0, 0])).toEqual([250, 250]);
        expect(ratear(0, [5, 5])).toEqual([0, 0]);
        for (const total of [1, 99, 1001, 123457]) {
            const partes = ratear(total, [3, 7, 11, 13]);
            expect(partes.reduce((s, x) => s + x, 0)).toBe(total);
        }
        expect(ratearReais(10, [1, 1, 1])).toEqual([3.33, 3.33, 3.34]);
    });

    it('item líquido: desconta só o que voltou', () => {
        expect(itemLiquido({ quantidade: 3, preco_unitario_snapshot: 10, devolucao_itens: [{ quantidade: 1, valor: 10 }] }))
            .toEqual({ quantidade: 2, valor: 20, devolvidas: 1 });
        expect(itemLiquido({ quantidade: 2, preco_unitario_snapshot: '7.50' })).toEqual({ quantidade: 2, valor: 15, devolvidas: 0 });
        expect(itemLiquido({ quantidade: 1, preco_unitario_snapshot: 9.9, devolucao_itens: [{ quantidade: 1, valor: 9.9 }] }))
            .toEqual({ quantidade: 0, valor: 0, devolvidas: 1 });
    });
});
