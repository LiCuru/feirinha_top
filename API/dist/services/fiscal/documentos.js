"use strict";
// src/services/fiscal/documentos.ts
//
// Validadores OFFLINE de documentos fiscais — dígito verificador e formato,
// nunca consulta a Receita/SEFAZ. O objetivo é só impedir erro de digitação e
// documento inventado; quem garante que o documento é de quem diz é o
// processo de moderação (e, em última instância, o próprio vendedor, que
// responde pelos seus tributos — D30).
//
// - isValidCpf: re-exportado de marketplaceUtils (uma implementação só).
// - isValidCnpj: DV módulo 11 (pesos 5..2,9..2 / 6..2,9..2).
// - isValidIE(uf, ie): PR com DV (algoritmo SEFAZ-PR); outras UFs só
//   comprimento — TODO DV por UF quando houver vendedor fora do Paraná.
// - parseChaveNFe: decompõe a chave de acesso de 44 dígitos (NF-e 55 / NFC-e
//   65 / NFP-e) e confere o DV — é o "número da nota" em versão longa.
Object.defineProperty(exports, "__esModule", { value: true });
exports.UFS = exports.isValidCpf = void 0;
exports.somenteDigitos = somenteDigitos;
exports.isValidCnpj = isValidCnpj;
exports.formatarCnpj = formatarCnpj;
exports.mascararCpf = mascararCpf;
exports.documentoExibicao = documentoExibicao;
exports.isUF = isUF;
exports.isValidIE = isValidIE;
exports.parseChaveNFe = parseChaveNFe;
exports.montarChaveNFe = montarChaveNFe;
var marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
Object.defineProperty(exports, "isValidCpf", { enumerable: true, get: function () { return marketplaceUtils_1.isValidCpf; } });
function somenteDigitos(s) {
    return (s ?? '').replace(/\D/g, '');
}
function isValidCnpj(cnpj) {
    const d = somenteDigitos(cnpj);
    if (d.length !== 14)
        return false;
    if (/^(\d)\1{13}$/.test(d))
        return false;
    const dv = (len) => {
        const pesos = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
        let sum = 0;
        for (let i = 0; i < len; i++)
            sum += Number(d[i]) * pesos[i];
        const rest = sum % 11;
        return rest < 2 ? 0 : 11 - rest;
    };
    return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}
function formatarCnpj(cnpj) {
    const d = somenteDigitos(cnpj);
    if (d.length !== 14)
        return cnpj;
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}
/** `***.456.789-**` — nunca o CPF inteiro em JSON público (LGPD). */
function mascararCpf(cpf) {
    const d = somenteDigitos(cpf);
    if (d.length !== 11)
        return null;
    return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}
/**
 * Documento de quem vendeu, para o PEDIDO (comprador e vendedor): CNPJ
 * formatado inteiro ou CPF mascarado, a partir do snapshot da venda.
 */
function documentoExibicao(doc) {
    const d = somenteDigitos(doc);
    if (d.length === 14)
        return `CNPJ ${formatarCnpj(d)}`;
    const cpf = mascararCpf(d);
    return cpf ? `CPF ${cpf}` : null;
}
exports.UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
function isUF(uf) {
    return exports.UFS.includes((uf ?? '').toUpperCase());
}
/** Código IBGE (2 dígitos) → sigla — posições 1–2 da chave de acesso. */
const IBGE_UF = {
    '12': 'AC', '27': 'AL', '16': 'AP', '13': 'AM', '29': 'BA', '23': 'CE', '53': 'DF', '32': 'ES', '52': 'GO',
    '21': 'MA', '51': 'MT', '50': 'MS', '31': 'MG', '15': 'PA', '25': 'PB', '41': 'PR', '26': 'PE', '22': 'PI',
    '33': 'RJ', '24': 'RN', '43': 'RS', '11': 'RO', '14': 'RR', '42': 'SC', '35': 'SP', '28': 'SE', '17': 'TO',
};
/** Inscrição Estadual de produtor rural / contribuinte. PR com DV; demais UFs só comprimento. */
function isValidIE(uf, ie) {
    if (!isUF(uf))
        return false;
    const d = somenteDigitos(ie);
    if (uf.toUpperCase() === 'PR') {
        if (d.length !== 10)
            return false;
        if (/^(\d)\1{9}$/.test(d))
            return false;
        const calc = (base, pesos) => {
            let sum = 0;
            for (let i = 0; i < base.length; i++)
                sum += Number(base[i]) * pesos[i];
            const rest = sum % 11;
            return rest < 2 ? 0 : 11 - rest;
        };
        const dv1 = calc(d.slice(0, 8), [3, 2, 7, 6, 5, 4, 3, 2]);
        const dv2 = calc(d.slice(0, 8) + String(dv1), [4, 3, 2, 7, 6, 5, 4, 3, 2]);
        return dv1 === Number(d[8]) && dv2 === Number(d[9]);
    }
    // TODO DV por UF — hoje só o comprimento típico (8 a 14 dígitos).
    return d.length >= 8 && d.length <= 14;
}
/** Decompõe e confere o DV (módulo 11, pesos 2..9 da direita para a esquerda). Null se não tem 44 dígitos. */
function parseChaveNFe(raw) {
    const chave = somenteDigitos(raw);
    if (chave.length !== 44)
        return null;
    let peso = 2, sum = 0;
    for (let i = 42; i >= 0; i--) {
        sum += Number(chave[i]) * peso;
        peso = peso === 9 ? 2 : peso + 1;
    }
    const rest = sum % 11;
    const dvCalc = rest < 2 ? 0 : 11 - rest;
    const ufCodigo = chave.slice(0, 2);
    return {
        chave,
        ufCodigo,
        uf: IBGE_UF[ufCodigo] ?? null,
        anoMes: chave.slice(2, 6),
        emitente: chave.slice(6, 20),
        modelo: chave.slice(20, 22),
        serie: chave.slice(22, 25),
        numero: chave.slice(25, 34),
        tipoEmissao: chave.slice(34, 35),
        codigo: chave.slice(35, 43),
        dv: chave.slice(43, 44),
        dvValido: dvCalc === Number(chave[43]),
    };
}
/** Monta uma chave válida a partir das partes — usado em testes/seeds, nunca em produção. */
function montarChaveNFe(p) {
    const base = p.ufCodigo + p.anoMes + p.emitente.padStart(14, '0') + p.modelo + (p.serie ?? '001') + (p.numero ?? '000000001') + (p.tipoEmissao ?? '1') + (p.codigo ?? '12345678');
    if (base.length !== 43)
        throw new Error(`base da chave com ${base.length} dígitos (esperado 43)`);
    let peso = 2, sum = 0;
    for (let i = 42; i >= 0; i--) {
        sum += Number(base[i]) * peso;
        peso = peso === 9 ? 2 : peso + 1;
    }
    const rest = sum % 11;
    return base + String(rest < 2 ? 0 : 11 - rest);
}
//# sourceMappingURL=documentos.js.map