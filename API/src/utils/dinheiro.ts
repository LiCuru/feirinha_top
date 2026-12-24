// Contas de dinheiro em CENTAVOS INTEIROS (2026-12-23).
//
// O banco e as telas falam em reais com duas casas (12.34). Somar, dividir e
// tirar porcentagem direto nesses números usa ponto flutuante, que não
// representa a maioria dos centavos exatamente: 0.1 + 0.2 dá
// 0.30000000000000004, e 1.005 × 100 dá 100.49999999999999 — arredondado,
// vira 100 em vez de 101. Um centavo que some assim faz a divisão de uma
// venda deixar de fechar com o valor do Pix.
//
// A regra daqui: converte para centavos (inteiro) na ENTRADA, faz toda a conta
// com inteiros, e só volta para reais na SAÍDA. Inteiro soma e subtrai sem
// erro; o único arredondamento que sobra é o da porcentagem e o do rateio, e
// os dois ficam num lugar só, com regra escrita.

/** Reais (número, texto ou Decimal do Prisma) → centavos inteiros, meio para cima. */
export function paraCentavos(reais: unknown): number {
    const n = Number(reais ?? 0);
    if (!Number.isFinite(n)) return 0;
    // toFixed(4) desfaz o resíduo do ponto flutuante antes de arredondar
    // (100.49999999999999 → "100.5000" → 101).
    const abs = Math.round(Number((Math.abs(n) * 100).toFixed(4)));
    return n < 0 ? -abs : abs;
}

/** Centavos inteiros → reais com duas casas (número, para JSON e Decimal). */
export function deCentavos(centavos: number): number {
    return Math.round(centavos) / 100;
}

/** Arredonda um valor em reais a duas casas, passando por centavos. */
export function reais(valor: unknown): number {
    return deCentavos(paraCentavos(valor));
}

/**
 * `pct` por cento de um valor em centavos, arredondado ao centavo (meio para
 * cima). A porcentagem tem até duas casas (12.5, 7.25): vira um inteiro de
 * centésimos para a multiplicação ser exata.
 */
export function porcentoDe(centavos: number, pct: unknown): number {
    const centesimos = paraCentavos(pct);
    return Math.round((centavos * centesimos) / 10000);
}

/**
 * Divide `totalCentavos` na proporção dos `pesos` (qualquer unidade, desde que
 * a mesma). Cada parte é arredondada ao centavo e a ÚLTIMA leva o que sobrar,
 * de modo que as partes sempre somam o total exato. Sem peso nenhum (soma
 * zero), divide em partes iguais.
 */
export function ratear(totalCentavos: number, pesos: number[]): number[] {
    const soma = pesos.reduce((s, p) => s + p, 0);
    const partes: number[] = [];
    let acumulado = 0;
    for (let i = 0; i < pesos.length; i++) {
        const parte = i === pesos.length - 1
            ? totalCentavos - acumulado
            : Math.round(totalCentavos * (soma > 0 ? pesos[i] / soma : 1 / pesos.length));
        partes.push(parte);
        acumulado += parte;
    }
    return partes;
}
