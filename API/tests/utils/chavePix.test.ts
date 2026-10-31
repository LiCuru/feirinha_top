import { describe, it, expect } from '@jest/globals';
import { normalizarChavePix } from '../../src/utils/chavePix';

// 2026-10-26: a chave de telefone "11974468497" fazia o banco do comprador
// dizer "chave não encontrada" — o Pix quer "+5511974468497".
describe('normalizarChavePix', () => {
    it('telefone ganha +55 (aceita com DDI, com máscara, com +55)', () => {
        expect(normalizarChavePix('11974468497', 'telefone')).toBe('+5511974468497');
        expect(normalizarChavePix('(11) 97446-8497', 'telefone')).toBe('+5511974468497');
        expect(normalizarChavePix('+55 11 97446-8497', 'telefone')).toBe('+5511974468497');
        expect(normalizarChavePix('5511974468497', 'telefone')).toBe('+5511974468497');
        expect(normalizarChavePix('1134567890', 'telefone')).toBe('+551134567890');
        expect(() => normalizarChavePix('974468497', 'telefone')).toThrow(/DDD/);
    });
    it('cpf/cnpj só dígitos; e-mail minúsculo; aleatória e sem tipo ficam como vieram', () => {
        expect(normalizarChavePix('390.533.447-05', 'cpf')).toBe('39053344705');
        expect(() => normalizarChavePix('123', 'cpf')).toThrow(/11 dígitos/);
        expect(normalizarChavePix('12.345.678/0001-95', 'cnpj')).toBe('12345678000195');
        expect(normalizarChavePix('Maria@Nubank.com', 'email')).toBe('maria@nubank.com');
        expect(() => normalizarChavePix('maria', 'email')).toThrow(/e-mail/);
        expect(normalizarChavePix(' 123e4567-e89b-12d3-a456-426614174000 ', 'aleatoria')).toBe('123e4567-e89b-12d3-a456-426614174000');
        expect(normalizarChavePix(' 11974468497 ', null)).toBe('11974468497');
        expect(normalizarChavePix('', 'telefone')).toBeNull();
    });
});
