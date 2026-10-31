"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ufDoCep = ufDoCep;
exports.ufsVizinhas = ufsVizinhas;
/**
 * CEP → UF e vizinhança entre estados (2026-10-26), para a estimativa de
 * frete classificar a distância como os Correios cobram: dentro da cidade,
 * dentro do estado, estado vizinho, resto do país. Antes a regra era por
 * prefixo de CEP (1º dígito = "estado"), o que punha São Paulo capital (0…) e
 * Campinas (13…) em faixas diferentes e Guarujá → Londrina como "nacional".
 *
 * Faixas oficiais dos Correios (primeiros 5 dígitos, início e fim).
 */
const FAIXAS_UF = [
    [1000, 19999, 'SP'], [20000, 28999, 'RJ'], [29000, 29999, 'ES'], [30000, 39999, 'MG'],
    [40000, 48999, 'BA'], [49000, 49999, 'SE'], [50000, 56999, 'PE'], [57000, 57999, 'AL'],
    [58000, 58999, 'PB'], [59000, 59999, 'RN'], [60000, 63999, 'CE'], [64000, 64999, 'PI'],
    [65000, 65999, 'MA'], [66000, 68899, 'PA'], [68900, 68999, 'AP'], [69000, 69299, 'AM'],
    [69300, 69399, 'RR'], [69400, 69899, 'AM'], [69900, 69999, 'AC'], [70000, 72799, 'DF'],
    [72800, 72999, 'GO'], [73000, 73699, 'DF'], [73700, 76799, 'GO'], [76800, 76999, 'RO'],
    [77000, 77999, 'TO'], [78000, 78899, 'MT'], [79000, 79999, 'MS'], [80000, 87999, 'PR'],
    [88000, 89999, 'SC'], [90000, 99999, 'RS'],
];
/** UF de um CEP (com ou sem máscara), ou null se não cair em faixa nenhuma. */
function ufDoCep(cep) {
    const d = (cep ?? '').replace(/\D/g, '');
    if (d.length < 5)
        return null;
    const n = Number(d.slice(0, 5));
    const f = FAIXAS_UF.find(([ini, fim]) => n >= ini && n <= fim);
    return f ? f[2] : null;
}
/** Estados que fazem fronteira (IBGE). */
const VIZINHOS = {
    AC: ['AM', 'RO'], AL: ['PE', 'SE', 'BA'], AP: ['PA'], AM: ['RR', 'PA', 'MT', 'RO', 'AC'],
    BA: ['SE', 'AL', 'PE', 'PI', 'TO', 'GO', 'MG', 'ES'], CE: ['PI', 'RN', 'PB', 'PE'], DF: ['GO', 'MG'],
    ES: ['BA', 'MG', 'RJ'], GO: ['DF', 'MG', 'MS', 'MT', 'TO', 'BA'], MA: ['PI', 'TO', 'PA'],
    MT: ['AM', 'PA', 'TO', 'GO', 'MS', 'RO'], MS: ['MT', 'GO', 'MG', 'SP', 'PR'],
    MG: ['SP', 'RJ', 'ES', 'BA', 'GO', 'DF', 'MS'], PA: ['AP', 'MA', 'TO', 'MT', 'AM', 'RR'],
    PB: ['RN', 'CE', 'PE'], PR: ['SP', 'SC', 'MS'], PE: ['PB', 'CE', 'PI', 'BA', 'AL'],
    PI: ['MA', 'CE', 'PE', 'BA', 'TO'], RJ: ['ES', 'MG', 'SP'], RN: ['CE', 'PB'], RS: ['SC'],
    RO: ['AC', 'AM', 'MT'], RR: ['AM', 'PA'], SC: ['PR', 'RS'], SE: ['BA', 'AL'],
    SP: ['MG', 'RJ', 'PR', 'MS'], TO: ['PA', 'MA', 'PI', 'BA', 'GO', 'MT'],
};
function ufsVizinhas(a, b) {
    return (VIZINHOS[a] ?? []).includes(b);
}
//# sourceMappingURL=cepUf.js.map