import { Request, Response } from 'express';
import { sanitizeBody, sanitizeText } from '../src/middleware/validation';

// Regressão: o whitelist 'name' em todo campo `nome` e o 'general' sem vírgula
// engoliam números e preços em silêncio — "Geleia 500g" virava "Geleia g" e
// "Feira 12/08, R$ 5,50" virava "Feira 1208 R 550" (Minhas finanças).
describe('sanitizeBody — texto de venda sobrevive', () => {
    function run(body: Record<string, unknown>) {
        const req = { body, url: '/auth/gastos', method: 'POST' } as unknown as Request;
        sanitizeBody(req, {} as Response, () => {});
        return req.body;
    }

    it('nome/titulo/nota/categoria mantêm números, vírgula, R$, /, %, +', () => {
        const out = run({
            nome: 'Geleia 500g',
            titulo: 'Feira 12/08, R$ 5,50',
            nota: '3 un. + frete — 50% off',
            categoria: 'Lote nº 2',
        });
        expect(out.nome).toBe('Geleia 500g');
        expect(out.titulo).toBe('Feira 12/08, R$ 5,50');
        expect(out.nota).toBe('3 un. + frete — 50% off');
        expect(out.categoria).toBe('Lote nº 2');
    });

    it('ainda remove tags, javascript: e handlers', () => {
        const out = run({ nome: '<script>alert(1)</script>Doce <b>2</b>', titulo: 'javascript:x onclick=y' });
        expect(out.nome).toBe('Doce 2');
        expect(out.titulo).not.toMatch(/javascript:|onclick=/);
        expect(out.titulo).not.toMatch(/[<>]/);
    });

    it("tipo 'name' continua estrito para quem o pede explicitamente", () => {
        expect(sanitizeText('Ana 123', 'name')).toBe('Ana');
    });
});
