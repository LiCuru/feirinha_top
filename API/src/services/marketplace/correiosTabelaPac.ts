/**
 * Tabela PAC balcão (varejo) — a fonte da estimativa local de frete.
 *
 * NENHUM dado sai do servidor por causa dela: a cotação é aritmética pura
 * sobre estes números (CorreiosFreteService.estimar). A forma espelha a
 * tabela oficial dos Correios: degraus de peso × faixas de distância.
 *
 * Como manter: rode `npm run calibrar:frete` (scripts/calibrar-frete-
 * correios.ts). A rotina guia a coleta MANUAL dos valores na calculadora
 * pública dos Correios (nada de scraping — meia dúzia de consultas de
 * navegador) e reescreve este arquivo. Editar à mão também vale.
 *
 * Semente atual: âncoras conservadoras da vigência 2026 (reajuste IPCA de
 * 4,2643% em 12/04/2026), arredondadas PARA CIMA — a folga fica com quem
 * posta no balcão, nunca a falta. REVISAR a cada reajuste anual (abril).
 */

export type FaixaDistancia = 'local' | 'regional' | 'estadual' | 'nacional';

export interface TabelaPac {
    /** Data da tabela oficial (ou da calibração) que ancorou os valores. */
    vigencia: string;
    /** De onde os números vieram — aparece em logs/auditoria, não no front. */
    fonte: string;
    /** Tetos dos degraus de peso, em gramas, em ordem crescente. */
    degrausGramas: number[];
    /** R$ por degrau (mesmo comprimento de degrausGramas), por faixa. */
    valores: Record<FaixaDistancia, number[]>;
    /** R$ por kg (ou fração) acima do último degrau, por faixa. */
    adicionalPorKg: Record<FaixaDistancia, number>;
    /** Prazo estimado em dias úteis, por faixa. */
    prazoDias: Record<FaixaDistancia, number>;
}

export const TABELA_PAC: TabelaPac = {
    vigencia: '2026-04-12',
    fonte: 'âncoras vigência 2026 — semente conservadora; refinar com npm run calibrar:frete',
    degrausGramas: [300, 500, 1000, 2000, 5000, 10000],
    valores: {
        local: [18, 18, 18, 21, 28, 41],
        regional: [24, 24, 24, 28, 38, 56],
        estadual: [31, 31, 31, 36, 51, 76],
        nacional: [43, 43, 43, 51, 73, 111],
    },
    adicionalPorKg: { local: 2.5, regional: 3.5, estadual: 5, nacional: 7.5 },
    prazoDias: { local: 3, regional: 5, estadual: 8, nacional: 12 },
};
