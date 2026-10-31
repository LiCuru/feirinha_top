"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizarChavePix = normalizarChavePix;
const errorHandler_1 = require("../middleware/errorHandler");
/**
 * Chave Pix do jeito que o Pix espera (2026-10-26). O BR Code leva a chave
 * crua: um telefone salvo como "11974468497" faz o banco do comprador
 * responder "chave não encontrada" — no Pix, telefone é "+5511974468497".
 * Cada tipo tem a sua forma:
 *   telefone  → +55 + DDD + número (10 ou 11 dígitos); aceita com ou sem +55
 *   cpf       → 11 dígitos;  cnpj → 14 dígitos
 *   email     → minúsculas
 *   aleatoria → como veio (UUID gerado pelo banco)
 * Sem tipo informado, só apara. Quem salva (pessoa e grupo) chama isto; a
 * migração 2026-10-26 arrumou o que já estava gravado.
 */
function normalizarChavePix(chave, tipo) {
    const c = (chave ?? '').trim();
    if (!c)
        return null;
    switch ((tipo ?? '').trim().toLowerCase()) {
        case 'telefone': {
            let d = c.replace(/\D/g, '');
            if ((d.length === 12 || d.length === 13) && d.startsWith('55'))
                d = d.slice(2);
            if (d.length !== 10 && d.length !== 11)
                throw new errorHandler_1.ValidationError('Chave Pix de telefone inválida: informe DDD + número (ex.: 11 91234-5678)');
            return `+55${d}`;
        }
        case 'cpf': {
            const d = c.replace(/\D/g, '');
            if (d.length !== 11)
                throw new errorHandler_1.ValidationError('Chave Pix de CPF inválida: são 11 dígitos');
            return d;
        }
        case 'cnpj': {
            const d = c.replace(/\D/g, '');
            if (d.length !== 14)
                throw new errorHandler_1.ValidationError('Chave Pix de CNPJ inválida: são 14 dígitos');
            return d;
        }
        case 'email': {
            const e = c.toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
                throw new errorHandler_1.ValidationError('Chave Pix de e-mail inválida');
            return e;
        }
        default:
            return c;
    }
}
//# sourceMappingURL=chavePix.js.map